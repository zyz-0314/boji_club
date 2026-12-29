import { v4 as uuidv4 } from 'uuid';
import {
  activitySchema,
  type Activity,
  type ActivityMetrics,
  type ExerciseSet,
  type ExerciseSetEntry,
  type Feeling,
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
        description: '分段/计圈数据，最多 50 段；每段填距离（米）与用时（或配速）',
        items: {
          type: 'object',
          properties: {
            distanceM: { type: 'number', description: '该段距离（米）' },
            duration: { type: 'string', description: '该段用时 MM:SS 或 HH:MM:SS' },
            durationSec: { type: 'integer', description: '该段用时（秒），与 duration 二选一' },
            pace: { type: 'string', description: '该段配速，如 5\'19"；没有用时时可填，App 会换算为用时' },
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

const SPORT_ALIASES: Record<string, SportType> = {
  running: 'running',
  run: 'running',
  跑步: 'running',
  慢跑: 'running',
  路跑: 'running',
  室外跑步: 'running',
  室内跑步: 'running',
  越野跑: 'running',
  football: 'football',
  soccer: 'football',
  足球: 'football',
  strength: 'strength',
  gym: 'strength',
  workout: 'strength',
  健身: 'strength',
  力量: 'strength',
  力量训练: 'strength',
  cycling: 'cycling',
  bike: 'cycling',
  骑行: 'cycling',
  自行车: 'cycling',
  hiking: 'hiking',
  徒步: 'hiking',
  登山: 'hiking',
  other: 'other',
  其他: 'other',
};

const FEELING_ALIASES: Record<string, Feeling> = {
  great: 'great',
  很好: 'great',
  good: 'good',
  好: 'good',
  不错: 'good',
  ok: 'ok',
  okay: 'ok',
  normal: 'ok',
  一般: 'ok',
  正常: 'ok',
  bad: 'bad',
  差: 'bad',
  累: 'bad',
  awful: 'awful',
  很糟: 'awful',
};

const WORKOUT_ALIASES: Record<string, NonNullable<RunningData['workoutType']>> = {
  easy: 'easy',
  easy_run: 'easy',
  轻松: 'easy',
  轻松跑: 'easy',
  long: 'long',
  long_run: 'long',
  lsd: 'long',
  长距离: 'long',
  tempo: 'tempo',
  tempo_run: 'tempo',
  threshold: 'tempo',
  节奏: 'tempo',
  节奏跑: 'tempo',
  阈值: 'tempo',
  interval: 'interval',
  intervals: 'interval',
  间歇: 'interval',
  间歇跑: 'interval',
  recovery: 'recovery',
  recovery_run: 'recovery',
  恢复: 'recovery',
  恢复跑: 'recovery',
  race_pace: 'race_pace',
  race: 'race_pace',
  比赛配速: 'race_pace',
  other: 'other',
  其他: 'other',
};

const SURFACE_ALIASES: Record<string, NonNullable<RunningData['surface']>> = {
  road: 'road',
  公路: 'road',
  马路: 'road',
  track: 'track',
  stadium: 'track',
  跑道: 'track',
  田径场: 'track',
  trail: 'trail',
  越野: 'trail',
  山路: 'trail',
  treadmill: 'treadmill',
  跑步机: 'treadmill',
  mixed: 'mixed',
  混合: 'mixed',
};

function normalizeText(value: string): string {
  return value
    .replace(/：/g, ':')
    .replace(/[′’‘]/g, "'")
    .replace(/[″”“]/g, '"')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .trim();
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/** 宽松数字：接受数字或带单位/千分位的字符串（如 "162 bpm"、"5,010 m"）。 */
function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const match = /-?\d+(?:\.\d+)?/.exec(value.replace(/,/g, ''));
  if (!match) return undefined;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : undefined;
}

function clampInt(value: number | undefined, min: number, max: number): number | undefined {
  if (value === undefined) return undefined;
  const rounded = Math.round(value);
  return rounded >= min && rounded <= max ? rounded : undefined;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface DateInfo {
  date: Date;
  dateKey: string;
  time?: { hours: number; minutes: number };
}

/** 宽松日期：接受 YYYY-MM-DD、YYYY/M/D，以及带时间/时区的 ISO 字符串。 */
function parseDateInfo(raw: string): DateInfo | null {
  const value = normalizeText(raw);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return {
        date: new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()),
        dateKey: localDateKey(parsed),
        time: { hours: parsed.getHours(), minutes: parsed.getMinutes() },
      };
    }
  }
  const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  let time: DateInfo['time'];
  if (match[4] !== undefined && match[5] !== undefined) {
    const hours = Number(match[4]);
    const minutes = Number(match[5]);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) time = { hours, minutes };
  }
  return {
    date,
    dateKey: `${year}-${pad(month)}-${pad(day)}`,
    time,
  };
}

function parseTime(value: string): { hours: number; minutes: number } | null {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?/.exec(normalizeText(value));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

/** 接受 "15:11"（MM:SS）、"1:05:00"（HH:MM:SS）、"5'19\""、"25分11秒" 或纯数字（≥3 位按秒，否则按分钟）。 */
export function parseActivityDuration(value: string): number | null {
  const normalized = normalizeText(value).replace(/\s+/g, '');
  if (!normalized) return null;
  const quoted = /^(\d{1,2})'(\d{1,2})"?$/.exec(normalized);
  if (quoted) {
    const seconds = Number(quoted[2]);
    if (seconds >= 60) return null;
    return Number(quoted[1]) * 60 + seconds;
  }
  if (/[秒分时hms]/i.test(normalized)) {
    const unit = /^(?:(\d+(?:\.\d+)?)(?:小时|时|h))?(?:(\d+(?:\.\d+)?)(?:分钟|分|min|m))?(?:(\d+(?:\.\d+)?)(?:秒|s))?$/i.exec(
      normalized,
    );
    if (unit && (unit[1] || unit[2] || unit[3])) {
      return Math.round(
        Number(unit[1] ?? 0) * 3600 + Number(unit[2] ?? 0) * 60 + Number(unit[3] ?? 0),
      );
    }
  }
  const cleaned = normalized.replace(/[^\d:]/g, '');
  if (!cleaned) return null;
  const parts = cleaned.split(':');
  if (parts.some((part) => part === '')) return null;
  const numbers = parts.map(Number);
  if (numbers.some((n) => !Number.isFinite(n) || n < 0 || !Number.isInteger(n))) return null;
  if (numbers.length === 1) {
    if (numbers[0] <= 0) return null;
    return cleaned.length >= 3 ? numbers[0] : numbers[0] * 60;
  }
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

/** 接受 5'03"、5′03″/km、5:03、5分03秒 形式的配速。 */
export function parsePaceInput(value: string): number | null {
  const normalized = normalizeText(value)
    .replace(/\/\s*(km|公里|千米)$/i, '')
    .replace(/每公里/g, '')
    .trim();
  const quoted = /^(\d{1,2})'(\d{1,2})"?$/.exec(normalized);
  if (quoted) {
    const seconds = Number(quoted[2]);
    return seconds < 60 ? Number(quoted[1]) * 60 + seconds : null;
  }
  const colon = /^(\d{1,2}):(\d{2})$/.exec(normalized);
  if (colon) {
    const seconds = Number(colon[2]);
    return seconds < 60 ? Number(colon[1]) * 60 + seconds : null;
  }
  const chinese = /^(?:(\d{1,2})分)?(?:(\d{1,2})秒)?$/.exec(normalized);
  if (chinese && (chinese[1] || chinese[2])) {
    return Number(chinese[1] ?? 0) * 60 + Number(chinese[2] ?? 0);
  }
  return null;
}

/** 距离字段：数字按米；字符串带 km/公里 时换算为米。 */
function parseDistanceMeters(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const text = normalizeText(value).toLowerCase();
  const num = asNumber(text);
  if (num === undefined) return undefined;
  if (/km|公里|千米/.test(text)) return num * 1000;
  return num;
}

function aliasLookup<T>(
  map: Record<string, T>,
  value: unknown,
): T | undefined {
  if (typeof value !== 'string') return undefined;
  const key = value.trim().toLowerCase();
  return map[key] ?? map[value.trim()];
}

function parseFeeling(value: unknown): Feeling | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value >= 8) return 'great';
    if (value >= 6) return 'good';
    if (value >= 4) return 'ok';
    if (value >= 2) return 'bad';
    return 'awful';
  }
  return aliasLookup(FEELING_ALIASES, value);
}

function parseSplits(raw: unknown): NonNullable<RunningData['splits']> {
  if (!Array.isArray(raw)) return [];
  const splits: NonNullable<RunningData['splits']> = [];
  for (const item of raw.slice(0, MAX_SPLITS)) {
    const obj = asObject(item);
    if (!obj) continue;
    let distanceM: number | undefined;
    const km = asNumber(obj.distanceKm ?? obj.km);
    if (obj.distanceKm !== undefined || obj.km !== undefined) {
      if (km !== undefined && km > 0) distanceM = Math.round(km * 1000);
    } else {
      const parsedDistance = parseDistanceMeters(obj.distanceM ?? obj.distance);
      if (parsedDistance !== undefined) distanceM = Math.round(parsedDistance);
    }
    if (!distanceM || distanceM <= 0 || distanceM > 1_000_000) continue;

    let durationSec: number | undefined;
    const durationNumber = asNumber(obj.durationSec ?? obj.seconds);
    if (durationNumber !== undefined && Number.isInteger(durationNumber) && durationNumber > 0) {
      durationSec = durationNumber;
    } else {
      const durationText = asString(obj.duration) ?? asString(obj.time) ?? asString(obj.elapsed);
      if (durationText) {
        const parsed = parseActivityDuration(durationText);
        if (parsed != null) durationSec = parsed;
      }
    }
    if (durationSec === undefined) {
      const paceText = asString(obj.pace) ?? asString(obj.avgPace);
      const paceNumber = paceText ? parsePaceInput(paceText) : asNumber(obj.paceSecPerKm);
      if (paceNumber != null && paceNumber > 0) {
        durationSec = Math.round((paceNumber * distanceM) / 1000);
      }
    }
    if (durationSec === undefined || durationSec <= 0 || durationSec > MAX_DURATION_SEC) continue;

    const hr = asNumber(obj.avgHr ?? obj.hr ?? obj.heartRate);
    const avgHr = clampInt(hr, 30, 250);
    splits.push({
      index: splits.length + 1,
      distanceM,
      durationSec: Math.round(durationSec),
      avgHr,
      avgPaceSecPerKm: Math.round(durationSec / (distanceM / 1000)),
    });
  }
  return splits;
}

function parseStrengthExercises(raw: unknown): {
  exercises: ExerciseSet[];
  totalSets: number;
  totalVolumeKg: number;
} {
  const exercises: ExerciseSet[] = [];
  let totalSets = 0;
  let totalVolumeKg = 0;
  if (!Array.isArray(raw)) return { exercises, totalSets, totalVolumeKg };
  for (const item of raw.slice(0, MAX_STRENGTH_EXERCISES)) {
    const obj = asObject(item);
    if (!obj) continue;
    const name = (asString(obj.name) ?? asString(obj.exercise) ?? '').trim().slice(0, 40);
    if (!name) continue;
    const sets: ExerciseSetEntry[] = [];
    if (Array.isArray(obj.sets)) {
      for (const rawSet of obj.sets.slice(0, 20)) {
        const set = asObject(rawSet);
        if (!set) continue;
        const reps = clampInt(asNumber(set.reps ?? set.count), 1, 1000);
        const durationSec = clampInt(asNumber(set.durationSec ?? set.seconds ?? set.duration), 1, 36_000);
        const weightNumber = asNumber(set.weightKg ?? set.weight);
        const weightKg =
          weightNumber !== undefined && weightNumber >= 0 && weightNumber <= 1000
            ? weightNumber
            : undefined;
        if (reps === undefined && durationSec === undefined && weightKg === undefined) continue;
        sets.push({ reps, durationSec, weightKg });
        totalSets += 1;
        if (reps !== undefined && weightKg !== undefined) totalVolumeKg += reps * weightKg;
      }
    } else {
      const count = clampInt(asNumber(obj.sets), 1, 20);
      if (count !== undefined) {
        for (let i = 0; i < count; i += 1) {
          sets.push({});
          totalSets += 1;
        }
      }
    }
    if (sets.length) exercises.push({ name, sets });
  }
  return { exercises, totalSets, totalVolumeKg };
}

function defaultTitle(sport: string, distanceM: number | undefined): string {
  switch (sport) {
    case 'running':
      return distanceM ? `跑步 ${(distanceM / 1000).toFixed(2)} km` : '跑步训练';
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

/**
 * 解析并校验模型给出的训练记录提案。只读：不写入任何数据。
 * 核心字段（运动项目、时长）无法确定时才失败；其余字段尽量容错或忽略，避免整份提案丢失。
 */
export function parseActivityProposal(args: unknown, now = new Date()): ActivityParseResult {
  const input = asObject(args);
  if (!input) return { error: '参数必须是对象' };

  const sport = aliasLookup(SPORT_ALIASES, asString(input.sport));
  if (!sport) return { error: 'sport 必须是有效运动项目' };

  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const today = localDateKey(now);
  let dateInfo = parseDateInfo(asString(input.date) ?? '');
  if (!dateInfo || dateInfo.dateKey > today) {
    dateInfo = { date: todayDate, dateKey: today };
  }

  let time = parseTime(asString(input.startTime) ?? '') ?? dateInfo.time;
  if (!time) {
    time =
      dateInfo.dateKey === today
        ? { hours: now.getHours(), minutes: now.getMinutes() }
        : { hours: 8, minutes: 0 };
  }

  const splits = parseSplits(input.splits);

  let durationSec: number | null = null;
  const durationNumber = asNumber(input.durationSec);
  if (durationNumber !== undefined && Number.isInteger(durationNumber) && durationNumber > 0) {
    durationSec = durationNumber;
  }
  if (durationSec == null) {
    const durationText =
      asString(input.duration) ?? asString(input.durationText) ?? asString(input.elapsed);
    if (durationText) durationSec = parseActivityDuration(durationText);
    else if (
      typeof input.duration === 'number' &&
      Number.isFinite(input.duration) &&
      input.duration > 0
    ) {
      durationSec =
        Number.isInteger(input.duration) && input.duration >= 60
          ? input.duration
          : Math.round(input.duration * 60);
    }
  }
  if (durationSec == null && splits.length) {
    durationSec = splits.reduce((sum, split) => sum + split.durationSec, 0);
  }

  const rawDistance = input.distanceM ?? input.distance;
  const parsedDistance = rawDistance != null ? parseDistanceMeters(rawDistance) : undefined;
  const distanceM =
    parsedDistance !== undefined && parsedDistance > 0 && parsedDistance <= 1_000_000
      ? Math.round(parsedDistance)
      : undefined;

  let pace: number | undefined;
  const rawPaceSec = asNumber(input.avgPaceSecPerKm);
  if (rawPaceSec !== undefined && rawPaceSec >= 120 && rawPaceSec <= 1200) {
    pace = Math.round(rawPaceSec);
  }
  if (pace === undefined) {
    const paceText = asString(input.avgPace) ?? asString(input.pace);
    if (paceText) {
      const parsed = parsePaceInput(paceText);
      if (parsed != null && parsed >= 120 && parsed <= 1200) pace = parsed;
    }
  }
  if (durationSec == null && distanceM && pace) {
    durationSec = Math.round((distanceM / 1000) * pace);
  }
  if (!durationSec || durationSec <= 0 || durationSec > MAX_DURATION_SEC) {
    return { error: '需要有效的训练时长（duration 如 15:11，或 durationSec）' };
  }
  if (pace === undefined && distanceM) {
    const derived = Math.round(durationSec / (distanceM / 1000));
    if (derived >= 120 && derived <= 1200) pace = derived;
  }

  const avgHr = clampInt(asNumber(input.avgHr), 30, 250);
  let maxHr = clampInt(asNumber(input.maxHr), 30, 250);
  if (avgHr !== undefined && maxHr !== undefined && maxHr < avgHr) maxHr = undefined;

  const rpe = clampInt(asNumber(input.perceivedExertion ?? input.rpe), 1, 10);
  const feeling = parseFeeling(input.feeling);

  const rawCalories = asNumber(input.caloriesKcal ?? input.calories);
  const caloriesKcal =
    rawCalories !== undefined && rawCalories >= 0 && rawCalories <= 20_000
      ? rawCalories
      : undefined;
  const rawElevation = asNumber(input.elevationGainM ?? input.elevationGain);
  const elevationGainM =
    rawElevation !== undefined && rawElevation >= -500 && rawElevation <= 9000
      ? rawElevation
      : undefined;
  const cadence = clampInt(asNumber(input.cadence), 40, 260);
  const rawLoad = asNumber(input.trainingLoad ?? input.load);
  const trainingLoad =
    rawLoad !== undefined && rawLoad >= 0 && rawLoad <= 5000 ? rawLoad : undefined;

  const notesText = asString(input.notes)?.trim().slice(0, 5000) || undefined;
  const locationName = asString(input.locationName)?.trim().slice(0, 80) || undefined;
  const rawTitle = asString(input.title)?.trim();
  const title = rawTitle ? rawTitle.slice(0, 80) : undefined;

  const tags: string[] = [];
  if (Array.isArray(input.tags)) {
    for (const tag of input.tags.slice(0, 5)) {
      const text = asString(tag)?.trim();
      if (text && text.length <= 20 && !tags.includes(text)) tags.push(text);
    }
  }

  let workoutType: RunningData['workoutType'];
  let surface: RunningData['surface'];
  if (sport === 'running') {
    workoutType = aliasLookup(WORKOUT_ALIASES, asString(input.workoutType));
    if (!workoutType && typeof input.workoutType === 'string') {
      const raw = input.workoutType.trim().toLowerCase();
      if ((WORKOUT_TYPES as readonly string[]).includes(raw)) {
        workoutType = raw as RunningData['workoutType'];
      }
    }
    surface = aliasLookup(SURFACE_ALIASES, asString(input.surface));
    if (!surface && typeof input.surface === 'string') {
      const raw = input.surface.trim().toLowerCase();
      if ((SURFACES as readonly string[]).includes(raw)) {
        surface = raw as RunningData['surface'];
      }
    }
  }

  const strength =
    sport === 'strength'
      ? parseStrengthExercises(input.strengthExercises)
      : { exercises: [], totalSets: 0, totalVolumeKg: 0 };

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
              exercises: strength.exercises,
              totalSets: strength.totalSets || undefined,
              totalVolumeKg: strength.totalVolumeKg || undefined,
            },
          }
        : sport === 'football'
          ? { sport: 'football', data: {} }
          : sport === 'cycling'
            ? { sport: 'cycling', data: {} }
            : sport === 'hiking'
              ? { sport: 'hiking', data: {} }
              : { sport: 'other', data: {} };

  const startDate = new Date(dateInfo.date.getTime());
  startDate.setHours(time.hours, time.minutes, 0, 0);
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
    title: title || defaultTitle(sport, distanceM),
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
    feeling,
    autoGenerated: false,
    notes: notesText,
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
