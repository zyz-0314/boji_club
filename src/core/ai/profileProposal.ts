import { v4 as uuidv4 } from 'uuid';
import type {
  AthleteGoal,
  AthleteProfile,
  BodyMetrics,
  GoalTarget,
  ManualRecord,
  SportType,
} from '@/core/models/profile';
import { BUILTIN_RACE_TYPES } from '@/core/models/raceTypes';
import { slugifyMetricKey } from '@/core/profile/normalize';
import {
  hasErrors,
  parseDurationInput,
  todayKey,
  validateGoal,
  validateManualRecord,
} from '@/core/profile/validation';
import { loadProfile, saveProfile } from '@/core/profile/store';
import type { ToolDefinition } from './providers/types';

export const PROPOSE_PROFILE_TOOL_NAME = 'propose_profile_update';

const SPORTS: SportType[] = ['running', 'football', 'strength', 'cycling', 'hiking', 'other'];
const RECORD_SPORTS: SportType[] = ['running', 'strength'];
const BODY_KEYS = ['birthYear', 'heightCm', 'weightKg', 'restingHr', 'maxHr'] as const;
const MAX_RECORDS = 20;
const MAX_GOALS = 5;

export type ProfileTextField =
  | 'nickname'
  | 'primarySport'
  | 'secondarySports'
  | 'trainingDays'
  | 'constraints';

export interface ProfileFieldChange {
  field: ProfileTextField;
  before?: string | number | string[] | number[];
  after: string | number | string[] | number[];
}

export interface BodyFieldChange {
  field: keyof BodyMetrics;
  before?: number;
  after: number;
}

export interface RecordChange {
  record: ManualRecord;
  replaced?: ManualRecord;
}

export interface GoalChange {
  goal: AthleteGoal;
}

export type ProfileChange =
  | { kind: 'profile'; change: ProfileFieldChange }
  | { kind: 'body'; change: BodyFieldChange }
  | { kind: 'record'; change: RecordChange }
  | { kind: 'goal'; change: GoalChange };

export interface ProfileProposal {
  id: string;
  createdAt: string;
  changes: ProfileChange[];
  status: 'pending' | 'applied' | 'dismissed';
}

export type ParseResult = { proposal: ProfileProposal } | { error: string };

export const proposeProfileTool: ToolDefinition = {
  name: PROPOSE_PROFILE_TOOL_NAME,
  description:
    '提交一份运动档案更新提案（不会直接写入）。仅当用户明确说出长期有效的个人信息时调用：昵称、主项、兼项、训练日、身体数据、训练限制、个人纪录、训练目标。只填写用户明确说过的内容，不猜数值与日期。用户会在界面上确认后才会真正保存。',
  parameters: {
    type: 'object',
    properties: {
      nickname: { type: 'string', description: '昵称，≤20 字' },
      primarySport: {
        type: 'string',
        enum: SPORTS,
        description: '主项运动',
      },
      secondarySports: {
        type: 'array',
        items: { type: 'string', enum: SPORTS },
        description: '兼项，最多 3 项，不含主项',
      },
      trainingDays: {
        type: 'array',
        items: { type: 'integer', minimum: 0, maximum: 6 },
        description: '通常能训练的星期，0=周一 … 6=周日',
      },
      constraints: { type: 'string', description: '训练限制，如伤病、时间、场地，≤200 字' },
      body: {
        type: 'object',
        properties: {
          birthYear: { type: 'integer', description: '出生年' },
          heightCm: { type: 'integer', description: '身高 cm' },
          weightKg: { type: 'number', description: '体重 kg' },
          restingHr: { type: 'integer', description: '静息心率' },
          maxHr: { type: 'integer', description: '最大心率' },
        },
      },
      records: {
        type: 'array',
        description: '个人纪录（手动补录），跑步用 raceType，力量用 label',
        items: {
          type: 'object',
          properties: {
            sport: { type: 'string', enum: RECORD_SPORTS },
            raceType: {
              type: 'string',
              description: '跑步项目 key，如 road_5k、road_10k、half_marathon、marathon',
            },
            label: { type: 'string', description: '力量动作名，≤24 字' },
            value: {
              type: 'string',
              description: '成绩：跑步写时间（如 21:34 或 1:45:00），力量写重量 kg 数字',
            },
            achievedOn: { type: 'string', description: 'YYYY-MM-DD；用户没给日期时可省略' },
            eventName: { type: 'string', description: '赛事名称，可选，≤40 字' },
          },
          required: ['sport', 'value'],
        },
      },
      goals: {
        type: 'array',
        description: '新增训练目标',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: '目标名称，≤40 字' },
            sport: { type: 'string', enum: SPORTS },
            raceType: { type: 'string', description: '比赛项目 key，可选' },
            targetDate: { type: 'string', description: 'YYYY-MM-DD，可选' },
            targetTime: { type: 'string', description: '目标成绩，如 1:45:00，与 targetText 二选一' },
            targetText: { type: 'string', description: '文字目标，如「完成首个全马」' },
            note: { type: 'string', description: '备注，≤120 字' },
          },
          required: ['title', 'sport'],
        },
      },
    },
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

function isSport(value: unknown): value is SportType {
  return typeof value === 'string' && (SPORTS as string[]).includes(value);
}

function labelForRace(sport: SportType, key: string): string | undefined {
  return BUILTIN_RACE_TYPES.find((type) => type.sport === sport && type.key === key)?.labelZh;
}

function recordKey(sport: SportType, metricKey: string): string {
  return `${sport}:${metricKey}`;
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** 解析并校验模型给出的提案。只读：不写入任何数据。 */
export function parseProfileProposal(
  args: unknown,
  profile: AthleteProfile,
  now = new Date(),
): ParseResult {
  const input = asObject(args);
  if (!input) return { error: '参数必须是对象' };

  const changes: ProfileChange[] = [];
  const today = todayKey(now);

  const nickname = asString(input.nickname)?.trim();
  if (nickname !== undefined && nickname !== '') {
    if (nickname.length > 20) return { error: '昵称超过 20 字' };
    if (nickname !== (profile.nickname ?? '')) {
      changes.push({
        kind: 'profile',
        change: { field: 'nickname', before: profile.nickname, after: nickname },
      });
    }
  }

  if (input.primarySport !== undefined) {
    if (!isSport(input.primarySport)) return { error: '主项运动无效' };
    if (input.primarySport !== profile.primarySport) {
      changes.push({
        kind: 'profile',
        change: { field: 'primarySport', before: profile.primarySport, after: input.primarySport },
      });
    }
  }

  if (input.secondarySports !== undefined) {
    if (!Array.isArray(input.secondarySports)) return { error: '兼项必须是数组' };
    const sports = input.secondarySports.filter(isSport);
    if (sports.length !== input.secondarySports.length) return { error: '兼项运动无效' };
    const primary = (input.primarySport as SportType | undefined) ?? profile.primarySport;
    const next = [...new Set(sports)]
      .filter((sport) => sport !== primary)
      .slice(0, 3)
      .sort();
    if (!sameJson(next, [...(profile.secondarySports ?? [])].sort())) {
      changes.push({
        kind: 'profile',
        change: { field: 'secondarySports', before: profile.secondarySports, after: next },
      });
    }
  }

  if (input.trainingDays !== undefined) {
    if (!Array.isArray(input.trainingDays)) return { error: '训练日必须是数组' };
    const days = input.trainingDays.filter(
      (day): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6,
    );
    if (days.length !== input.trainingDays.length) return { error: '训练日取值必须是 0–6' };
    const next = [...new Set(days)].sort((a, b) => a - b);
    if (!sameJson(next, profile.trainingDays ?? [])) {
      changes.push({
        kind: 'profile',
        change: { field: 'trainingDays', before: profile.trainingDays, after: next },
      });
    }
  }

  const constraints = asString(input.constraints)?.trim();
  if (constraints !== undefined && constraints !== '') {
    if (constraints.length > 200) return { error: '训练限制超过 200 字' };
    if (constraints !== (profile.constraints ?? '')) {
      changes.push({
        kind: 'profile',
        change: { field: 'constraints', before: profile.constraints, after: constraints },
      });
    }
  }

  if (input.body !== undefined) {
    const body = asObject(input.body);
    if (!body) return { error: '身体数据必须是对象' };
    const merged: BodyMetrics = { ...(profile.body ?? {}) };
    for (const key of BODY_KEYS) {
      if (body[key] === undefined) continue;
      const value = asNumber(body[key]);
      if (value === undefined) return { error: `${key} 必须是数字` };
      if (key === 'weightKg') {
        if (value < 30 || value > 250) return { error: '体重需要在 30–250 kg' };
      } else if (!Number.isInteger(value)) {
        return { error: `${key} 必须是整数` };
      } else if (key === 'birthYear' && (value < 1940 || value > now.getFullYear() - 10)) {
        return { error: '出生年超出范围' };
      } else if (key === 'heightCm' && (value < 100 || value > 250)) {
        return { error: '身高需要在 100–250 cm' };
      } else if (key === 'restingHr' && (value < 30 || value > 120)) {
        return { error: '静息心率需要在 30–120' };
      } else if (key === 'maxHr' && (value < 100 || value > 230)) {
        return { error: '最大心率需要在 100–230' };
      }
      if (!sameJson(value, (profile.body ?? {})[key])) {
        changes.push({
          kind: 'body',
          change: { field: key, before: (profile.body ?? {})[key], after: value },
        });
      }
      merged[key] = value;
    }
    if (merged.restingHr != null && merged.maxHr != null && merged.maxHr <= merged.restingHr) {
      return { error: '最大心率必须大于静息心率' };
    }
  }

  const records = input.records;
  if (records !== undefined) {
    if (!Array.isArray(records)) return { error: 'records 必须是数组' };
    const existing = profile.manualRecords ?? [];
    const working = [...existing];
    for (const raw of records.slice(0, 5)) {
      const item = asObject(raw);
      if (!item) return { error: '每条纪录必须是对象' };
      const sport = item.sport;
      if (!isSport(sport) || !RECORD_SPORTS.includes(sport)) {
        return { error: '纪录仅支持跑步或力量' };
      }
      let metricKey: string;
      let label: string;
      if (sport === 'running') {
        const raceType = asString(item.raceType);
        const raceLabel = raceType ? labelForRace('running', raceType) : undefined;
        if (!raceType || !raceLabel) return { error: '跑步纪录需要有效的 raceType' };
        metricKey = raceType;
        label = raceLabel;
      } else {
        const name = asString(item.label)?.trim();
        if (!name || name.length > 24) return { error: '力量纪录需要 1–24 字的动作名' };
        metricKey = `custom:${slugifyMetricKey(name)}`;
        label = name;
      }
      const rawValue = item.value;
      const value =
        sport === 'running'
          ? typeof rawValue === 'string'
            ? parseDurationInput(rawValue)
            : asNumber(rawValue)
          : typeof rawValue === 'string'
            ? asNumber(Number(rawValue))
            : asNumber(rawValue);
      if (value == null) return { error: '纪录成绩无法解析' };
      const achievedOn = asString(item.achievedOn)?.trim() || today;
      const eventName = asString(item.eventName)?.trim() || undefined;
      const candidate: ManualRecord = {
        id: uuidv4(),
        sport,
        metricKey,
        label,
        metric: sport === 'running' ? 'time' : 'weight',
        value,
        achievedOn,
        eventName: sport === 'running' ? eventName : undefined,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      const errors = validateManualRecord(candidate, today);
      if (hasErrors(errors)) return { error: '纪录字段不合法（日期或数值超出范围）' };
      const key = recordKey(sport, metricKey);
      const replaced = working.find(
        (entry) => recordKey(entry.sport, entry.metricKey) === key,
      );
      if (sameJson(
        { value: candidate.value, achievedOn: candidate.achievedOn, eventName: candidate.eventName },
        replaced
          ? { value: replaced.value, achievedOn: replaced.achievedOn, eventName: replaced.eventName }
          : null,
      )) {
        continue;
      }
      const index = working.findIndex(
        (entry) => recordKey(entry.sport, entry.metricKey) === key,
      );
      if (index >= 0) working.splice(index, 1);
      working.push(candidate);
      changes.push({ kind: 'record', change: { record: candidate, replaced } });
    }
    if (changes.filter((change) => change.kind === 'record').length > 0 && working.length > MAX_RECORDS) {
      return { error: `个人纪录最多 ${MAX_RECORDS} 条` };
    }
  }

  const goals = input.goals;
  if (goals !== undefined) {
    if (!Array.isArray(goals)) return { error: 'goals 必须是数组' };
    if ((profile.goals?.length ?? 0) + goals.length > MAX_GOALS) {
      return { error: `训练目标最多 ${MAX_GOALS} 个` };
    }
    const proposedGoals: AthleteGoal[] = [];
    for (const raw of goals.slice(0, 3)) {
      const item = asObject(raw);
      if (!item) return { error: '每个目标必须是对象' };
      const title = asString(item.title)?.trim();
      const sport = item.sport;
      if (!title || !isSport(sport)) return { error: '目标需要标题与运动项目' };
      const targetTime = asString(item.targetTime)?.trim();
      const targetText = asString(item.targetText)?.trim();
      let target: GoalTarget;
      if (targetTime) {
        const seconds = parseDurationInput(targetTime);
        if (seconds == null) return { error: '目标成绩无法解析' };
        target = { kind: 'time', seconds };
      } else if (targetText) {
        target = { kind: 'text', text: targetText };
      } else {
        return { error: '目标需要 targetTime 或 targetText' };
      }
      const raceType = asString(item.raceType)?.trim() || undefined;
      if (raceType && !labelForRace(sport, raceType)) {
        return { error: '目标的比赛项目无效' };
      }
      const targetDate = asString(item.targetDate)?.trim() || undefined;
      const signature = (goal: AthleteGoal) =>
        `${goal.title}|${goal.sport}|${goal.raceType ?? ''}|${goal.targetDate ?? ''}|${JSON.stringify(goal.target)}`;
      const draftSignature = `${title}|${sport}|${raceType ?? ''}|${targetDate ?? ''}|${JSON.stringify(target)}`;
      const duplicate =
        proposedGoals.some((goal) => signature(goal) === draftSignature) ||
        (profile.goals ?? []).some(
          (goal) => goal.status === 'active' && signature(goal) === draftSignature,
        );
      if (duplicate) continue;
      const goal: AthleteGoal = {
        id: uuidv4(),
        title,
        sport,
        raceType,
        raceTypeLabel: raceType ? labelForRace(sport, raceType) : undefined,
        targetDate,
        target,
        note: asString(item.note)?.trim() || undefined,
        status: 'active',
        createdAt: now.toISOString(),
      };
      const errors = validateGoal(goal);
      if (hasErrors(errors)) return { error: '目标字段不合法' };
      proposedGoals.push(goal);
      changes.push({ kind: 'goal', change: { goal } });
    }
  }

  if (!changes.length) return { error: '没有检测到需要更新的档案字段' };
  return {
    proposal: {
      id: uuidv4(),
      createdAt: now.toISOString(),
      changes,
      status: 'pending',
    },
  };
}

/** 将提案应用到档案副本；不落库，便于测试与复用。 */
export function buildUpdatedProfile(profile: AthleteProfile, proposal: ProfileProposal): AthleteProfile {
  const next: AthleteProfile = {
    ...profile,
    body: { ...(profile.body ?? {}) },
    manualRecords: [...(profile.manualRecords ?? [])],
    goals: [...(profile.goals ?? [])],
  };

  for (const change of proposal.changes) {
    if (change.kind === 'profile') {
      const { field, after } = change.change;
      if (field === 'nickname') next.nickname = String(after);
      else if (field === 'primarySport') next.primarySport = after as SportType;
      else if (field === 'secondarySports') next.secondarySports = after as SportType[];
      else if (field === 'trainingDays') next.trainingDays = after as AthleteProfile['trainingDays'];
      else if (field === 'constraints') next.constraints = String(after);
    } else if (change.kind === 'body') {
      next.body = { ...(next.body ?? {}), [change.change.field]: change.change.after };
    } else if (change.kind === 'record') {
      const key = recordKey(change.change.record.sport, change.change.record.metricKey);
      next.manualRecords = (next.manualRecords ?? []).filter(
        (entry) => recordKey(entry.sport, entry.metricKey) !== key,
      );
      next.manualRecords.push(change.change.record);
      next.manualRecords = next.manualRecords.slice(-MAX_RECORDS);
    } else if (change.kind === 'goal') {
      next.goals = [...(next.goals ?? []), change.change.goal].slice(-MAX_GOALS);
    }
  }
  return next;
}

/** 用户确认后写入档案。返回保存结果，失败时为 null。 */
export function applyProfileProposal(proposal: ProfileProposal): AthleteProfile | null {
  const current = loadProfile();
  return saveProfile(buildUpdatedProfile(current, proposal));
}
