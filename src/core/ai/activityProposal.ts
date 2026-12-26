import { v4 as uuidv4 } from 'uuid';
import {
  activitySchema,
  type Activity,
  type ActivityMetrics,
  type ExerciseSet,
  type ExerciseSetEntry,
  type RunningData,
  type SportData,
  type SportType,
} from '@/core/models/activity';
import { loadSavedActivities, saveActivity } from '@/core/dev/savedActivities';
import type { ToolDefinition } from './providers/types';

export const PROPOSE_ACTIVITY_TOOL_NAME = 'propose_activity_create';

const SPORTS = ['running', 'football', 'strength', 'cycling', 'hiking', 'other'] as const;
const WORKOUT_TYPES = ['easy', 'long', 'tempo', 'interval', 'recovery', 'race_pace', 'other'] as const;
const SURFACES = ['road', 'track', 'trail', 'treadmill', 'mixed'] as const;
const FEELINGS = ['great', 'good', 'ok', 'bad', 'awful'] as const;

const MAX_DURATION_SEC = 24 * 3600;
const MAX_SPLITS = 50;
const MAX_STRENGTH_EXERCISES = 20;

export interface ActivityProposal {
  id: string;
  createdAt: string;
  activity: Activity;
  status: 'pending' | 'applied' | 'dismissed';
}

export type ActivityParseResult = { proposal: ActivityProposal } | { error: string };

export const proposeActivityTool: ToolDefinition = {
  name: PROPOSE_ACTIVITY_TOOL_NAME,
  description:
    '提交一条训练记录的添加提案（不会直接写入）。当用户要求把某次训练加入记录，或发来手表/运动 App 的训练截图并希望记录时调用。只填截图或文字里能确认的字段，看不清或没有的字段直接省略；比赛不要用这个工具。用户会在界面上确认后才会真正保存。',
  parameters: {
    type: 'object',
    properties: {
      sport: { type: 'string', enum: SPORTS, description: '运动项目' },
      date: {
        type: 'string',
        description: '训练日期 YYYY-MM-DD；以截图或用户消息为准，用户说“今天/刚才”时使用上下文里的当前日期',
      },
      startTime: { type: 'string', description: '开始时间 HH:mm，如 19:08；截图有就填，没有可省略' },
      title: { type: 'string', description: '标题，可选；如「操场跑步 3.01 km」' },
      duration: { type: 'string', description: '运动时长，格式 MM:SS 或 HH:MM:SS，如 15:11' },
      durationSec: { type: 'integer', description: '运动时长（秒）；与 duration 二选一' },
      distanceM: { type: 'number', description: '距离（米），如 3.01 km 填 3010' },
      perceivedExertion: { type: 'integer', minimum: 1, maximum: 10, description: '主观强度 RPE 1–10，用户说了才填' },
      feeling: { type: 'string', enum: FEELINGS, description: '主观感受，可选' },
      notes: { type: 'string', description: '训练日记/备注，可记录用户原话或截图里的关键信息' },
      locationName: { type: 'string', description: '地点，如 操场跑道' },
      tags: { type: 'array', items: { type: 'string' }, description: '标签，最多 5 个' },
      workoutType: { type: 'string', enum: WORKOUT_TYPES, description: '跑步训练类型，仅 running 使用' },
      surface: { type: 'string', enum: SURFACES, description: '跑步场地，仅 running 使用' },
      avgHr: { type: 'integer', description: '平均心率' },
      maxHr: { type: 'integer', description: '最大心率' },
      avgPace: { type: 'string', description: '平均配速，如 5\'03" 或 5:03；可省略，App 会按距离与时长计算' },
      avgPaceSecPerKm: { type: 'integer', description: '平均配速（秒/公里），与 avgPace 二选一' },
      caloriesKcal: { type: 'number', description: '消耗卡路里 kcal' },
      elevationGainM: { type: 'number', description: '累计爬升（米）' },
      cadence: { type: 'integer', description: '平均步频' },
      trainingLoad: { type: 'number', description: '训练负荷，如 COROS 的 TL' },
      splits: {
        type: 'array',
        description: '分段/计圈数据，最多 50 段',
        items: {
          type: 'object',
          properties: {
            distanceM: { type: 'number', description: '该段距离（米）' },
            duration: { type: 'string', description: '该段用时 MM:SS 或 HH:MM:SS' },
            durationSec: { type: 'integer', description: '该段用时（秒），与 duration 二选一' },
            avgHr: { type: 'integer', description: '该段平均心率' },
          },
          required: ['distanceM'],
        },
      },
      strengthExercises: {
        type: 'array',
        description: '力量训练动作，仅 strength 使用',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: '动作名，如 深蹲' },
            sets: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  reps: { type: 'integer', description: '次数' },
                  durationSec: { type: 'integer', description: '按时间计量的秒数' },
                  weightKg: { type: 'number', description: '重量 kg' },
                },
              },
            },
          },
          required: ['name', 'sets'],
        },
      },
    },
    required: ['sport', 'date'],
  },
};

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateKey(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function parseTime(value: string): { hours: number; minutes: number } | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

/** 接受 "15:11"（MM:SS）、"1:05:00"（HH:MM:SS）或单独数字（分钟）。 */
export function parseActivityDuration(value: string): number | null {
  const cleaned = value.trim().replace(/[^\d:]/g, '');
  if (!cleaned) return null;
  const parts = cleaned.split(':');
  if (parts.some((part) => part === '')) return null;
  const numbers = parts.map(Number);
  if (numbers.some((n) => !Number.isFinite(n) || n < 0 || !Number.isInteger(n))) return null;
  if (numbers.length === 1) return numbers[0] > 0 ? numbers[0] * 60 : null;
  if (numbers.length === 2) {
    const [minutes, seconds] = numbers;
    if (seconds >= 60) return null;
    return minutes * 60 + seconds;
  }
  if (numbers.length === 3) {
    const [hours, minutes, seconds] = numbers;
    if (minutes >= 60 || seconds >= 60) return null;
    return hours * 3600 + minutes * 60 + seconds;
  }
  return null;
}

/** 接受 "5'03\"" / "5'03\"/km" / "5:03" 形式的配速。 */
export function parsePaceInput(value: string): number | null {
  const cleaned = value.trim().replace(/\/km$/i, '').trim();
  const quoted = /^(\d{1,2})['’](\d{1,2})["”]?$/.exec(cleaned);
  if (quoted) {
    const seconds = Number(quoted[1]) * 60 + Number(quoted[2]);
    return Number(quoted[2]) < 60 ? seconds : null;
  }
  const colon = /^(\d{1,2}):(\d{2})$/.exec(cleaned);
  if (colon) {
    const seconds = Number(colon[1]) * 60 + Number(colon[2]);
    return Number(colon[2]) < 60 ? seconds : null;
  }
  return null;
}

function inRange(value: number | undefined, min: number, max: number): boolean {
  return value === undefined || (value >= min && value <= max);
}

function defaultTitle(sport: string, distanceM: number | undefined): string {
  switch (sport) {
    case 'running':
      return distanceM
        ? `跑步 ${(distanceM / 1000).toFixed(2)} km`
        : '跑步训练';
    case 'football':
      return '足球训练';
    case 'strength':
      return '力量训练';
    case 'cycling':
      return '骑行';
    case 'hiking':
      return '徒步';
    default:
      return '训练';
  }
}

/** 解析并校验模型给出的训练记录提案。只读：不写入任何数据。 */
export function parseActivityProposal(args: unknown, now = new Date()): ActivityParseResult {
  const input = asObject(args);
  if (!input) return { error: '参数必须是对象' };

  const sportInput = asString(input.sport);
  if (!sportInput || !(SPORTS as readonly string[]).includes(sportInput)) {
    return { error: 'sport 必须是有效运动项目' };
  }
  const sport = sportInput as SportType;

  const dateText = asString(input.date)?.trim() ?? '';
  const dateOnly = parseDateKey(dateText);
  if (!dateOnly) return { error: 'date 必须是有效的 YYYY-MM-DD' };
  const today = localDateKey(now);
  if (dateText > today) return { error: '训练日期不能晚于今天' };
  if (dateText < '2000-01-01') return { error: '训练日期过早' };

  const startTimeText = asString(input.startTime)?.trim();
  let hours: number;
  let minutes: number;
  if (startTimeText) {
    const parsedTime = parseTime(startTimeText);
    if (!parsedTime) return { error: 'startTime 必须是 HH:mm' };
    hours = parsedTime.hours;
    minutes = parsedTime.minutes;
  } else if (dateText === today) {
    hours = now.getHours();
    minutes = now.getMinutes();
  } else {
    hours = 8;
    minutes = 0;
  }

  let durationSec: number | null = null;
  const durationNumber = asNumber(input.durationSec);
  const durationText = asString(input.duration);
  if (durationNumber !== undefined) {
    durationSec = Number.isInteger(durationNumber) ? durationNumber : null;
  } else if (durationText) {
    durationSec = parseActivityDuration(durationText);
  }
  if (!durationSec || durationSec <= 0 || durationSec > MAX_DURATION_SEC) {
    return { error: '需要有效的训练时长（duration 如 15:11，或 durationSec）' };
  }

  const rawDistance = input.distanceM;
  let distanceM: number | undefined;
  if (rawDistance !== undefined && rawDistance !== null) {
    const value = asNumber(rawDistance);
    if (value === undefined || value <= 0 || value > 1_000_000) return { error: 'distanceM 超出范围' };
    distanceM = Math.round(value);
  }

  let pace: number | undefined;
  const rawPaceSec = asNumber(input.avgPaceSecPerKm);
  const rawPaceText = asString(input.avgPace);
  if (rawPaceSec !== undefined) {
    pace = rawPaceSec;
  } else if (rawPaceText) {
    const parsedPace = parsePaceInput(rawPaceText);
    if (parsedPace == null) return { error: 'avgPace 配速无法解析' };
    pace = parsedPace;
  } else if (distanceM && durationSec) {
    pace = Math.round(durationSec / (distanceM / 1000));
  }
  if (pace !== undefined && (pace < 120 || pace > 1200)) return { error: '配速超出合理范围' };

  const avgHr = asNumber(input.avgHr);
  const maxHr = asNumber(input.maxHr);
  if (avgHr !== undefined && (!Number.isInteger(avgHr) || avgHr < 30 || avgHr > 250)) {
    return { error: 'avgHr 超出范围' };
  }
  if (maxHr !== undefined && (!Number.isInteger(maxHr) || maxHr < 30 || maxHr > 250)) {
    return { error: 'maxHr 超出范围' };
  }
  if (avgHr !== undefined && maxHr !== undefined && maxHr < avgHr) {
    return { error: '最大心率不能低于平均心率' };
  }

  const rpe = asNumber(input.perceivedExertion);
  if (rpe !== undefined && (!Number.isInteger(rpe) || rpe < 1 || rpe > 10)) {
    return { error: 'perceivedExertion 必须是 1–10 的整数' };
  }

  const feeling = asString(input.feeling);
  if (feeling !== undefined && !(FEELINGS as readonly string[]).includes(feeling)) {
    return { error: 'feeling 无效' };
  }

  const caloriesKcal = asNumber(input.caloriesKcal);
  if (!inRange(caloriesKcal, 0, 20_000)) return { error: 'caloriesKcal 超出范围' };
  const elevationGainM = asNumber(input.elevationGainM);
  if (!inRange(elevationGainM, -500, 9000)) return { error: 'elevationGainM 超出范围' };
  const cadence = asNumber(input.cadence);
  if (!inRange(cadence, 40, 260)) return { error: 'cadence 超出范围' };
  const trainingLoad = asNumber(input.trainingLoad);
  if (!inRange(trainingLoad, 0, 5000)) return { error: 'trainingLoad 超出范围' };

  const notesText = asString(input.notes)?.trim();
  if (notesText && notesText.length > 5000) return { error: 'notes 超过 5000 字' };

  const locationName = asString(input.locationName)?.trim().slice(0, 80) || undefined;
  const rawTitle = asString(input.title)?.trim();
  if (rawTitle && rawTitle.length > 80) return { error: 'title 超过 80 字' };

  const tags: string[] = [];
  if (input.tags !== undefined) {
    if (!Array.isArray(input.tags)) return { error: 'tags 必须是数组' };
    for (const tag of input.tags.slice(0, 5)) {
      const text = asString(tag)?.trim();
      if (text && text.length <= 20 && !tags.includes(text)) tags.push(text);
    }
  }

  let workoutType: RunningData['workoutType'];
  let surface: RunningData['surface'];
  if (sport === 'running') {
    const rawWorkoutType = asString(input.workoutType);
    if (rawWorkoutType !== undefined) {
      if (!(WORKOUT_TYPES as readonly string[]).includes(rawWorkoutType)) {
        return { error: 'workoutType 无效' };
      }
      workoutType = rawWorkoutType as RunningData['workoutType'];
    }
    const rawSurface = asString(input.surface);
    if (rawSurface !== undefined) {
      if (!(SURFACES as readonly string[]).includes(rawSurface)) return { error: 'surface 无效' };
      surface = rawSurface as RunningData['surface'];
    }
  }

  const splits: NonNullable<RunningData['splits']> = [];
  if (input.splits !== undefined) {
    if (!Array.isArray(input.splits)) return { error: 'splits 必须是数组' };
    if (input.splits.length > MAX_SPLITS) return { error: `分段最多 ${MAX_SPLITS} 段` };
    for (const [index, raw] of input.splits.entries()) {
      const item = asObject(raw);
      if (!item) return { error: '分段必须是对象' };
      const splitDistance = asNumber(item.distanceM);
      if (splitDistance === undefined || splitDistance <= 0 || splitDistance > 1_000_000) {
        return { error: '分段 distanceM 无效' };
      }
      const splitDurationSec =
        asNumber(item.durationSec) ??
        (asString(item.duration) ? parseActivityDuration(asString(item.duration)!) : null);
      if (!splitDurationSec || splitDurationSec <= 0 || splitDurationSec > MAX_DURATION_SEC) {
        return { error: '分段用时无效' };
      }
      const splitHr = asNumber(item.avgHr);
      if (splitHr !== undefined && (!Number.isInteger(splitHr) || splitHr < 30 || splitHr > 250)) {
        return { error: '分段心率无效' };
      }
      splits.push({
        index: index + 1,
        distanceM: Math.round(splitDistance),
        durationSec: splitDurationSec,
        avgHr: splitHr,
        avgPaceSecPerKm: Math.round(splitDurationSec / (splitDistance / 1000)),
      });
    }
  }

  let strength: { exercises: ExerciseSet[]; totalSets: number; totalVolumeKg: number } | null = null;
  if (sport === 'strength') {
    const rawExercises = input.strengthExercises;
    const exercises: ExerciseSet[] = [];
    let totalSets = 0;
    let totalVolumeKg = 0;
    if (rawExercises !== undefined) {
      if (!Array.isArray(rawExercises)) return { error: 'strengthExercises 必须是数组' };
      if (rawExercises.length > MAX_STRENGTH_EXERCISES) {
        return { error: `力量动作最多 ${MAX_STRENGTH_EXERCISES} 个` };
      }
      for (const raw of rawExercises) {
        const item = asObject(raw);
        if (!item) return { error: '力量动作必须是对象' };
        const name = asString(item.name)?.trim();
        if (!name || name.length > 40) return { error: '力量动作名无效' };
        if (!Array.isArray(item.sets) || item.sets.length === 0 || item.sets.length > 20) {
          return { error: '力量动作需要 1–20 组' };
        }
        const sets: ExerciseSetEntry[] = [];
        for (const rawSet of item.sets) {
          const set = asObject(rawSet);
          if (!set) return { error: '组数据必须是对象' };
          const reps = asNumber(set.reps);
          const setDuration = asNumber(set.durationSec);
          const weightKg = asNumber(set.weightKg);
          if (reps !== undefined && (!Number.isInteger(reps) || reps < 1 || reps > 1000)) {
            return { error: '次数无效' };
          }
          if (
            setDuration !== undefined &&
            (!Number.isInteger(setDuration) || setDuration < 1 || setDuration > 36_000)
          ) {
            return { error: '时长无效' };
          }
          if (weightKg !== undefined && (weightKg < 0 || weightKg > 1000)) {
            return { error: '重量无效' };
          }
          if (reps === undefined && setDuration === undefined && weightKg === undefined) {
            return { error: '每组至少需要次数、时长或重量之一' };
          }
          sets.push({ reps, durationSec: setDuration, weightKg });
          totalSets += 1;
          if (reps !== undefined && weightKg !== undefined) totalVolumeKg += reps * weightKg;
        }
        exercises.push({ name, sets });
      }
    }
    strength = { exercises, totalSets, totalVolumeKg };
  }

  const sportData: SportData =
    sport === 'running'
      ? {
          sport: 'running',
          data: {
            workoutType,
            surface,
            splits: splits.length ? splits : undefined,
          },
        }
      : sport === 'strength'
        ? {
            sport: 'strength',
            data: {
              exercises: strength?.exercises ?? [],
              totalSets: strength?.totalSets || undefined,
              totalVolumeKg: strength?.totalVolumeKg || undefined,
            },
          }
        : sport === 'football'
          ? { sport: 'football', data: {} }
          : sport === 'cycling'
            ? { sport: 'cycling', data: {} }
            : sport === 'hiking'
              ? { sport: 'hiking', data: {} }
              : { sport: 'other', data: {} };

  const startDate = new Date(dateOnly.getTime());
  startDate.setHours(hours, minutes, 0, 0);
  const timestamp = now.toISOString();
  const metrics: ActivityMetrics = {
    avgHr,
    maxHr,
    avgPaceSecPerKm: pace,
    cadence,
    caloriesKcal,
    elevationGainM,
    trainingLoad,
  };

  const activity: Activity = {
    id: uuidv4(),
    kind: 'training',
    sport,
    title: rawTitle || defaultTitle(sport, distanceM),
    startAt: startDate.toISOString(),
    endAt: new Date(startDate.getTime() + durationSec * 1000).toISOString(),
    durationSec,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    source: 'manual',
    indoor: surface === 'treadmill' ? true : undefined,
    locationName,
    distanceM,
    metrics,
    perceivedExertion: rpe,
    feeling: feeling as Activity['feeling'],
    autoGenerated: false,
    notes: notesText || undefined,
    tags,
    improvementAreas: [],
    gearIds: [],
    sportData,
    createdAt: timestamp,
    updatedAt: timestamp,
    schemaVersion: 1,
  };

  const parsed = activitySchema.safeParse(activity);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: `训练数据校验失败：${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`.trim() };
  }

  return {
    proposal: {
      id: uuidv4(),
      createdAt: timestamp,
      activity,
      status: 'pending',
    },
  };
}

/** 用户确认后写入本地活动记录。返回写入的 Activity，失败时为 null。 */
export function applyActivityProposal(proposal: ActivityProposal): Activity | null {
  const parsed = activitySchema.safeParse(proposal.activity);
  if (!parsed.success) return null;
  saveActivity(proposal.activity);
  const saved = loadSavedActivities().some((item) => item.id === proposal.activity.id);
  return saved ? proposal.activity : null;
}
