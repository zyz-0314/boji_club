import type { ToolDefinition } from '../providers/types';
import type { Activity } from '@/core/models/activity';
import type { PlanSession } from '@/core/models/plan';
import { allActivities } from '@/core/dev/savedActivities';
import { planStore, type PlanStoreData } from '@/core/plans/localStore';
import { derivePersonalRecords } from '@/core/records/personalRecords';
import { profileIsEmpty } from '@/core/profile/normalize';
import { loadProfile } from '@/core/profile/store';
import { computeLoad, formatPace } from '@/core/utils/format';
import { AI_BUDGETS } from '../budgets';

let activitySource: () => Activity[] = allActivities;
let planSource: () => PlanStoreData = () => planStore.snapshot();

/** Tests and the future Repository wiring can replace the activity source. */
export function setToolActivitySource(source: () => Activity[]): void {
  activitySource = source;
}

/** Tests can replace the plan source; defaults to the local plan store. */
export function setToolPlanSource(source: () => PlanStoreData): void {
  planSource = source;
}

/**
 * 只读数据工具。活动来自本地记录、计划来自本地计划存储，
 * 接入 SQLite Repository 后替换 activitySource / planSource 即可。
 */
export const readOnlyTools: ToolDefinition[] = [
  {
    name: 'get_athlete_profile',
    description: '获取运动员档案、目标、身体数据、训练限制、个人纪录与教练风格。',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'query_activities',
    description: '按运动、类型和时间范围查询活动摘要，按时间倒序返回。',
    parameters: {
      type: 'object',
      properties: {
        sport: {
          type: 'string',
          enum: ['running', 'football', 'strength', 'cycling', 'hiking', 'other'],
        },
        kind: { type: 'string', enum: ['training', 'race'] },
        raceType: { type: 'string', description: '比赛项目 key，如 half_marathon、football_9v9' },
        from: { type: 'string', description: 'ISO 日期，含当天' },
        to: { type: 'string', description: 'ISO 日期，含当天' },
        limit: { type: 'integer', minimum: 1, maximum: 30, default: 10 },
      },
      required: [],
    },
  },
  {
    name: 'get_activity',
    description: '获取单次活动详情，包括分段、主观感受、训练日记与赛事档案。',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'get_stats',
    description: '按周或月聚合训练量、负荷与强度分布。',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string' },
        to: { type: 'string' },
        groupBy: { type: 'string', enum: ['week', 'month'], default: 'week' },
        sport: { type: 'string' },
      },
      required: ['from', 'to'],
    },
  },
  {
    name: 'list_races',
    description: '列出赛事、比赛项目、成绩、自我评分、疲劳与赛事档案摘要。',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string' },
        to: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 20, default: 10 },
      },
      required: [],
    },
  },
  {
    name: 'get_plan',
    description: '获取当前或指定状态的训练计划与课次。',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['draft', 'active', 'completed', 'archived'] },
      },
      required: [],
    },
  },
  {
    name: 'get_plan_completion',
    description: '获取计划完成率与课次完成状态。',
    parameters: { type: 'object', properties: {}, required: [] },
  },
];

export type ToolName = (typeof readOnlyTools)[number]['name'];

const MAX_RESULT_CHARS = AI_BUDGETS.maxToolResultChars;

function dateOf(activity: Activity): string {
  const date = new Date(activity.startAt);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function noteLine(notes: string | undefined): string | undefined {
  if (!notes) return undefined;
  const line = notes.split('\n')[0].trim();
  return line ? line.slice(0, AI_BUDGETS.summaryNoteChars) : undefined;
}

function summarize(activity: Activity) {
  return {
    id: activity.id,
    date: dateOf(activity),
    title: activity.title ?? '',
    sport: activity.sport,
    kind: activity.kind,
    raceType: activity.raceTypeLabel ?? activity.raceType,
    durationMin: Math.round(activity.durationSec / 60),
    distanceKm: activity.distanceM ? round(activity.distanceM / 1000, 2) : undefined,
    pace: activity.metrics.avgPaceSecPerKm ? formatPace(activity.metrics.avgPaceSecPerKm) : undefined,
    avgHr: activity.metrics.avgHr,
    rpe: activity.perceivedExertion,
    selfRating: activity.performanceRating,
    fatigue: activity.fatigueLevel,
    load: activity.metrics.trainingLoad ?? computeLoad(activity.perceivedExertion, activity.durationSec),
    result: activity.race?.resultText,
    score: (activity.sportData as { data?: { score?: unknown } }).data?.score,
    improvementAreas: activity.improvementAreas.length ? activity.improvementAreas : undefined,
    note: noteLine(activity.notes),
  };
}

function inRange(activity: Activity, from?: string, to?: string): boolean {
  const date = dateOf(activity);
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

function asArray(value: unknown, max: number): string[] {
  return Array.isArray(value) ? value.slice(0, max).map(String) : [];
}

function splitDetail(activity: Activity) {
  if (activity.sportData.sport !== 'running') return undefined;
  return activity.sportData.data.splits?.slice(0, 10).map((split) => ({
    km: round(split.distanceM / 1000, 2),
    duration: split.durationSec,
    pace: split.avgPaceSecPerKm ? formatPace(split.avgPaceSecPerKm) : undefined,
    avgHr: split.avgHr,
  }));
}

function sportDetail(activity: Activity): Record<string, unknown> | undefined {
  const data = activity.sportData.data;
  switch (activity.sportData.sport) {
    case 'football': {
      const football = data as {
        format?: string;
        position?: string;
        minutesPlayed?: number;
        score?: { us: number; them: number };
        goals?: number;
        assists?: number;
        keyEvents?: string[];
      };
      return {
        format: football.format,
        position: football.position,
        minutesPlayed: football.minutesPlayed,
        score: football.score ? `${football.score.us}-${football.score.them}` : undefined,
        goals: football.goals,
        assists: football.assists,
        keyEvents: football.keyEvents?.slice(0, 8),
      };
    }
    case 'strength': {
      const strength = data as {
        sessionType?: string;
        bodyParts?: string[];
        totalVolumeKg?: number;
        totalSets?: number;
        exercises?: { name: string; sets: unknown[] }[];
      };
      return {
        sessionType: strength.sessionType,
        bodyParts: strength.bodyParts,
        totalVolumeKg: strength.totalVolumeKg,
        totalSets: strength.totalSets,
        exercises: strength.exercises?.slice(0, 10).map((e) => ({
          name: e.name,
          sets: e.sets.length,
        })),
      };
    }
    default:
      return undefined;
  }
}

/** 单次活动的完整详情，供 get_activity 与对话附件共用。 */
export function activityDetail(activity: Activity) {
  return {
    ...summarize(activity),
    endAt: activity.endAt,
    movingSec: activity.movingSec,
    feeling: activity.feeling,
    metrics: activity.metrics,
    notes: activity.notes?.slice(0, AI_BUDGETS.notesChars),
    splits: splitDetail(activity),
    detail: sportDetail(activity),
    race: activity.race,
    improvementAreas: asArray(activity.improvementAreas, AI_BUDGETS.improvementAreasInDetail),
  };
}

function intensityBuckets(activity: Activity): { easy: number; moderate: number; hard: number } {
  const zones = activity.metrics.hrZonesSec;
  if (zones) {
    return {
      easy: zones[0] + zones[1],
      moderate: zones[2],
      hard: zones[3] + zones[4],
    };
  }
  const seconds = activity.durationSec;
  const rpe = activity.perceivedExertion;
  if (rpe == null) return { easy: 0, moderate: 0, hard: 0 };
  if (rpe < 4) return { easy: seconds, moderate: 0, hard: 0 };
  if (rpe <= 6) return { easy: 0, moderate: seconds, hard: 0 };
  return { easy: 0, moderate: 0, hard: seconds };
}

function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function bucketKey(activity: Activity, groupBy: 'week' | 'month'): string {
  if (groupBy === 'month') return dateOf(activity).slice(0, 7);
  return isoWeekKey(new Date(activity.startAt));
}

function statsFor(activities: Activity[], groupBy: 'week' | 'month') {
  const buckets = new Map<
    string,
    { sessions: number; durationSec: number; distanceM: number; load: number; easy: number; moderate: number; hard: number; races: number }
  >();

  for (const activity of activities) {
    const key = bucketKey(activity, groupBy);
    const bucket = buckets.get(key) ?? {
      sessions: 0,
      durationSec: 0,
      distanceM: 0,
      load: 0,
      easy: 0,
      moderate: 0,
      hard: 0,
      races: 0,
    };
    bucket.sessions += 1;
    bucket.durationSec += activity.durationSec;
    bucket.distanceM += activity.distanceM ?? 0;
    bucket.load +=
      activity.metrics.trainingLoad ?? computeLoad(activity.perceivedExertion, activity.durationSec) ?? 0;
    const intensity = intensityBuckets(activity);
    bucket.easy += intensity.easy;
    bucket.moderate += intensity.moderate;
    bucket.hard += intensity.hard;
    if (activity.kind === 'race') bucket.races += 1;
    buckets.set(key, bucket);
  }

  return [...buckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, bucket]) => {
      const total = bucket.easy + bucket.moderate + bucket.hard;
      const share = (value: number) => (total ? Math.round((value / total) * 100) : 0);
      return {
        period,
        sessions: bucket.sessions,
        durationMin: Math.round(bucket.durationSec / 60),
        distanceKm: bucket.distanceM ? round(bucket.distanceM / 1000, 1) : undefined,
        load: Math.round(bucket.load),
        intensityPct: { easy: share(bucket.easy), moderate: share(bucket.moderate), hard: share(bucket.hard) },
        races: bucket.races,
      };
    });
}

function planSessionsFor(sessions: PlanSession[], planId: string): PlanSession[] {
  return sessions.filter((session) => session.planId === planId);
}

function sessionSummary(session: PlanSession) {
  return {
    id: session.id,
    date: session.date,
    sport: session.sport,
    type: session.sessionType,
    title: session.title,
    status: session.status,
    activityId: session.activityId,
    target: session.target,
  };
}

function clampLimit(value: unknown, fallback: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(Math.floor(n), max);
}

function handle(name: string, args: Record<string, unknown>): unknown {
  switch (name) {
    case 'get_athlete_profile': {
      const profile = loadProfile();
      const records = derivePersonalRecords(activitySource(), profile).filter(
        (record) => !record.hidden,
      );
      if (profileIsEmpty(profile) && !records.length) {
        return { note: '档案尚未填写，可回答通用训练问题，但无法结合个人目标与限制。' };
      }
      return { ...profile, records: records.slice(0, 10) };
    }

    case 'query_activities': {
      const sport = typeof args.sport === 'string' ? args.sport : undefined;
      const kind = typeof args.kind === 'string' ? args.kind : undefined;
      const raceType = typeof args.raceType === 'string' ? args.raceType : undefined;
      const from = typeof args.from === 'string' ? args.from : undefined;
      const to = typeof args.to === 'string' ? args.to : undefined;
      const limit = clampLimit(args.limit, 10, 30);

      return activitySource()
        .filter((activity) => !activity.deletedAt)
        .filter((activity) => (sport ? activity.sport === sport : true))
        .filter((activity) => (kind ? activity.kind === kind : true))
        .filter((activity) => (raceType ? activity.raceType === raceType : true))
        .filter((activity) => inRange(activity, from, to))
        .sort((a, b) => b.startAt.localeCompare(a.startAt))
        .slice(0, limit)
        .map(summarize);
    }

    case 'get_activity': {
      const id = typeof args.id === 'string' ? args.id : '';
      const activity = activitySource().find((item) => item.id === id);
      if (!activity) return { error: `activity ${id} not found` };
      return activityDetail(activity);
    }

    case 'get_stats': {
      const from = typeof args.from === 'string' ? args.from : undefined;
      const to = typeof args.to === 'string' ? args.to : undefined;
      const sport = typeof args.sport === 'string' ? args.sport : undefined;
      const groupBy = args.groupBy === 'month' ? 'month' : 'week';
      const activities = activitySource()
        .filter((activity) => !activity.deletedAt)
        .filter((activity) => (sport ? activity.sport === sport : true))
        .filter((activity) => inRange(activity, from, to));
      return statsFor(activities, groupBy);
    }

    case 'list_races': {
      const from = typeof args.from === 'string' ? args.from : undefined;
      const to = typeof args.to === 'string' ? args.to : undefined;
      const limit = clampLimit(args.limit, 10, 20);
      return activitySource()
        .filter((activity) => activity.kind === 'race' && !activity.deletedAt)
        .filter((activity) => inRange(activity, from, to))
        .sort((a, b) => b.startAt.localeCompare(a.startAt))
        .slice(0, limit)
        .map((activity) => ({
          ...summarize(activity),
          race: activity.race
            ? {
                name: activity.race.eventName,
                chipTimeSec: activity.race.chipTimeSec,
                overallRank: activity.race.overallRank,
                fieldSize: activity.race.fieldSize,
                importance: activity.race.importance,
                isGoalRace: activity.race.isGoalRace,
                weather: activity.race.weather,
                keyMoments: activity.race.keyMoments?.slice(0, 5),
                mistakes: activity.race.mistakes?.slice(0, 5),
              }
            : undefined,
        }));
    }

    case 'get_plan': {
      const status = typeof args.status === 'string' ? args.status : undefined;
      const { plans, sessions } = planSource();
      const filtered = plans.filter((plan) => (status ? plan.status === status : true));
      return filtered.map((plan) => ({
        id: plan.id,
        title: plan.title,
        status: plan.status,
        goalType: plan.goalType,
        goalDescription: plan.goalDescription,
        startDate: plan.startDate,
        endDate: plan.endDate,
        sessions: planSessionsFor(sessions, plan.id).slice(0, 30).map(sessionSummary),
      }));
    }

    case 'get_plan_completion': {
      const { plans, sessions } = planSource();
      const plan = plans.find((item) => item.status === 'active') ?? plans[0];
      if (!plan) {
        return {
          note: '当前没有训练计划。',
          total: 0,
          completionRate: 0,
          counts: {},
          sessions: [],
        };
      }
      const planSessions = planSessionsFor(sessions, plan.id).filter(
        (session) => session.sessionType !== 'rest',
      );
      const counts: Record<string, number> = {};
      for (const session of planSessions) {
        counts[session.status] = (counts[session.status] ?? 0) + 1;
      }
      const completed = (counts.completed ?? 0) + (counts.partial ?? 0);
      return {
        planId: plan.id,
        title: plan.title,
        total: planSessions.length,
        completionRate: planSessions.length
          ? Math.round((completed / planSessions.length) * 100)
          : 0,
        counts,
        sessions: planSessions.slice(0, 30).map(sessionSummary),
      };
    }

    default:
      return { error: `unknown tool: ${name}` };
  }
}

/** 只读工具执行入口；结果以 JSON 字符串回传给模型。 */
export async function executeTool(name: string, args: Record<string, unknown>): Promise<string> {
  let result: unknown;
  try {
    result = handle(name, args);
  } catch (error) {
    result = { error: error instanceof Error ? error.message : 'tool failed' };
  }
  const text = JSON.stringify(result);
  return text.length > MAX_RESULT_CHARS
    ? `${text.slice(0, MAX_RESULT_CHARS)}\n…（已截断）`
    : text;
}
