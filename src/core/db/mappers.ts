import type {
  Activity,
  ActivityKind,
  ActivitySource,
  Feeling,
  RaceDossier,
  SportData,
  SportType,
} from '../models/activity';
import type {
  Plan,
  PlanGoalType,
  PlanItem,
  PlanSession,
  PlanSource,
  PlanStatus,
  SessionStatus,
  SessionTarget,
  SessionType,
} from '../models/plan';

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function boolOrUndefined(value: number | null): boolean | undefined {
  return value === null ? undefined : value === 1;
}

/* ------------------------------------------------------------------ activities --- */

export interface ActivityRow {
  id: string;
  kind: string;
  sport: string;
  race_type: string | null;
  race_type_label: string | null;
  title: string | null;
  start_at: string;
  end_at: string | null;
  duration_sec: number;
  moving_sec: number | null;
  timezone: string;
  source: string;
  source_id: string | null;
  source_meta_json: string | null;
  indoor: number | null;
  location_name: string | null;
  distance_m: number | null;
  metrics_json: string;
  perceived_exertion: number | null;
  performance_rating: number | null;
  fatigue_level: number | null;
  feeling: string | null;
  notes: string | null;
  tags_json: string;
  improvement_areas_json: string;
  gear_ids_json: string;
  sport_data_json: string;
  race_json: string | null;
  plan_session_id: string | null;
  plan_snapshot_json: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  device_id: string;
  sync_dirty: number;
  schema_version: number;
}

export function rowToActivity(row: ActivityRow): Activity {
  return {
    id: row.id,
    kind: row.kind as ActivityKind,
    sport: row.sport as SportType,
    raceType: row.race_type ?? undefined,
    raceTypeLabel: row.race_type_label ?? undefined,
    title: row.title ?? undefined,
    startAt: row.start_at,
    endAt: row.end_at ?? undefined,
    durationSec: row.duration_sec,
    movingSec: row.moving_sec ?? undefined,
    timezone: row.timezone,
    source: row.source as ActivitySource,
    sourceId: row.source_id ?? undefined,
    sourceMeta: parseJson<Activity['sourceMeta']>(row.source_meta_json, undefined),
    indoor: boolOrUndefined(row.indoor),
    locationName: row.location_name ?? undefined,
    distanceM: row.distance_m ?? undefined,
    metrics: parseJson<Activity['metrics']>(row.metrics_json, {}),
    perceivedExertion: row.perceived_exertion ?? undefined,
    performanceRating: row.performance_rating ?? undefined,
    fatigueLevel: row.fatigue_level ?? undefined,
    feeling: (row.feeling as Feeling | null) ?? undefined,
    notes: row.notes ?? undefined,
    tags: parseJson<string[]>(row.tags_json, []),
    improvementAreas: parseJson<string[]>(row.improvement_areas_json, []),
    gearIds: parseJson<string[]>(row.gear_ids_json, []),
    sportData: parseJson<SportData>(row.sport_data_json, { sport: 'other', data: {} }),
    race: parseJson<RaceDossier | undefined>(row.race_json, undefined),
    planSessionId: row.plan_session_id ?? undefined,
    planSnapshot: parseJson<Activity['planSnapshot']>(row.plan_snapshot_json, undefined),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
    schemaVersion: row.schema_version,
  };
}

const ACTIVITY_COLUMNS = [
  'id',
  'kind',
  'sport',
  'race_type',
  'race_type_label',
  'title',
  'start_at',
  'end_at',
  'duration_sec',
  'moving_sec',
  'timezone',
  'source',
  'source_id',
  'source_meta_json',
  'indoor',
  'location_name',
  'distance_m',
  'metrics_json',
  'perceived_exertion',
  'performance_rating',
  'fatigue_level',
  'feeling',
  'notes',
  'tags_json',
  'improvement_areas_json',
  'gear_ids_json',
  'sport_data_json',
  'race_json',
  'plan_session_id',
  'plan_snapshot_json',
  'created_at',
  'updated_at',
  'deleted_at',
  'device_id',
  'sync_dirty',
  'schema_version',
] as const;

export const ACTIVITY_SELECT = `SELECT ${ACTIVITY_COLUMNS.join(', ')} FROM activities`;

export const ACTIVITY_INSERT_SQL = `INSERT INTO activities (${ACTIVITY_COLUMNS.join(', ')})
  VALUES (${ACTIVITY_COLUMNS.map(() => '?').join(', ')})`;

export const ACTIVITY_UPDATE_SQL = `UPDATE activities SET ${ACTIVITY_COLUMNS.slice(1)
  .map((column) => `${column} = ?`)
  .join(', ')} WHERE id = ?`;

export function activityValues(activity: Activity, deviceId: string): unknown[] {
  return [
    activity.id,
    activity.kind,
    activity.sport,
    activity.raceType ?? null,
    activity.raceTypeLabel ?? null,
    activity.title ?? null,
    activity.startAt,
    activity.endAt ?? null,
    activity.durationSec,
    activity.movingSec ?? null,
    activity.timezone,
    activity.source,
    activity.sourceId ?? null,
    activity.sourceMeta ? JSON.stringify(activity.sourceMeta) : null,
    activity.indoor === undefined ? null : activity.indoor ? 1 : 0,
    activity.locationName ?? null,
    activity.distanceM ?? null,
    JSON.stringify(activity.metrics ?? {}),
    activity.perceivedExertion ?? null,
    activity.performanceRating ?? null,
    activity.fatigueLevel ?? null,
    activity.feeling ?? null,
    activity.notes ?? null,
    JSON.stringify(activity.tags ?? []),
    JSON.stringify(activity.improvementAreas ?? []),
    JSON.stringify(activity.gearIds ?? []),
    JSON.stringify(activity.sportData),
    activity.race ? JSON.stringify(activity.race) : null,
    activity.planSessionId ?? null,
    activity.planSnapshot ? JSON.stringify(activity.planSnapshot) : null,
    activity.createdAt,
    activity.updatedAt,
    activity.deletedAt ?? null,
    deviceId,
    1,
    activity.schemaVersion,
  ];
}

/** Values for ACTIVITY_UPDATE_SQL: every column but id, then the id. */
export function activityUpdateValues(activity: Activity, deviceId: string): unknown[] {
  return [...activityValues(activity, deviceId).slice(1), activity.id];
}

/* ---------------------------------------------------------------------- plans --- */

export interface PlanRow {
  id: string;
  title: string;
  goal_type: string;
  goal_description: string | null;
  target_race_activity_id: string | null;
  start_date: string;
  end_date: string;
  style: string;
  source: string;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  device_id: string;
  sync_dirty: number;
  schema_version: number;
}

export function rowToPlan(row: PlanRow): Plan {
  return {
    id: row.id,
    title: row.title,
    goalType: row.goal_type as PlanGoalType,
    goalDescription: row.goal_description ?? undefined,
    targetRaceActivityId: row.target_race_activity_id ?? undefined,
    startDate: row.start_date,
    endDate: row.end_date,
    style: row.style,
    source: row.source as PlanSource,
    status: row.status as PlanStatus,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
    schemaVersion: row.schema_version,
  };
}

const PLAN_COLUMNS = [
  'id',
  'title',
  'goal_type',
  'goal_description',
  'target_race_activity_id',
  'start_date',
  'end_date',
  'style',
  'source',
  'status',
  'notes',
  'created_at',
  'updated_at',
  'deleted_at',
  'device_id',
  'sync_dirty',
  'schema_version',
] as const;

export const PLAN_SELECT = `SELECT ${PLAN_COLUMNS.join(', ')} FROM plans`;

export const PLAN_INSERT_SQL = `INSERT INTO plans (${PLAN_COLUMNS.join(', ')})
  VALUES (${PLAN_COLUMNS.map(() => '?').join(', ')})`;

export const PLAN_UPDATE_SQL = `UPDATE plans SET ${PLAN_COLUMNS.slice(1)
  .map((column) => `${column} = ?`)
  .join(', ')} WHERE id = ?`;

export function planValues(plan: Plan, deviceId: string): unknown[] {
  return [
    plan.id,
    plan.title,
    plan.goalType,
    plan.goalDescription ?? null,
    plan.targetRaceActivityId ?? null,
    plan.startDate,
    plan.endDate,
    plan.style,
    plan.source,
    plan.status,
    plan.notes ?? null,
    plan.createdAt,
    plan.updatedAt,
    plan.deletedAt ?? null,
    deviceId,
    1,
    plan.schemaVersion,
  ];
}

export function planUpdateValues(plan: Plan, deviceId: string): unknown[] {
  return [...planValues(plan, deviceId).slice(1), plan.id];
}

/* ------------------------------------------------------------------- sessions --- */

export interface PlanSessionRow {
  id: string;
  plan_id: string;
  date: string;
  sort_order: number;
  sport: string;
  session_type: string;
  title: string;
  description: string | null;
  target_json: string | null;
  items_json: string | null;
  ai_rationale: string | null;
  status: string;
  activity_id: string | null;
  rescheduled_from: string | null;
  created_at: string;
  updated_at: string;
}

export function rowToPlanSession(row: PlanSessionRow): PlanSession {
  return {
    id: row.id,
    planId: row.plan_id,
    date: row.date,
    order: row.sort_order,
    sport: row.sport as SportType,
    sessionType: row.session_type as SessionType,
    title: row.title,
    description: row.description ?? undefined,
    target: parseJson<SessionTarget | undefined>(row.target_json, undefined),
    items: parseJson<PlanItem[] | undefined>(row.items_json, undefined),
    aiRationale: row.ai_rationale ?? undefined,
    status: row.status as SessionStatus,
    activityId: row.activity_id ?? undefined,
    rescheduledFrom: row.rescheduled_from ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SESSION_COLUMNS = [
  'id',
  'plan_id',
  'date',
  'sort_order',
  'sport',
  'session_type',
  'title',
  'description',
  'target_json',
  'items_json',
  'ai_rationale',
  'status',
  'activity_id',
  'rescheduled_from',
  'created_at',
  'updated_at',
] as const;

export const SESSION_SELECT = `SELECT ${SESSION_COLUMNS.join(', ')} FROM plan_sessions`;

export const SESSION_INSERT_SQL = `INSERT INTO plan_sessions (${SESSION_COLUMNS.join(', ')})
  VALUES (${SESSION_COLUMNS.map(() => '?').join(', ')})`;

export const SESSION_UPDATE_SQL = `UPDATE plan_sessions SET ${SESSION_COLUMNS.slice(1)
  .map((column) => `${column} = ?`)
  .join(', ')} WHERE id = ?`;

export function sessionValues(session: PlanSession): unknown[] {
  return [
    session.id,
    session.planId,
    session.date,
    session.order,
    session.sport,
    session.sessionType,
    session.title,
    session.description ?? null,
    session.target ? JSON.stringify(session.target) : null,
    session.items ? JSON.stringify(session.items) : null,
    session.aiRationale ?? null,
    session.status,
    session.activityId ?? null,
    session.rescheduledFrom ?? null,
    session.createdAt,
    session.updatedAt,
  ];
}

export function sessionUpdateValues(session: PlanSession): unknown[] {
  return [...sessionValues(session).slice(1), session.id];
}
