import type {
  AthleteGoal,
  AthleteProfile,
  BodyMetrics,
  GoalStatus,
  GoalTarget,
  ManualRecord,
  RecordMetric,
  SportType,
  WeekdayIndex,
} from '@/core/models/profile';

const SPORTS: readonly SportType[] = [
  'running',
  'football',
  'strength',
  'cycling',
  'hiking',
  'other',
];
const GOAL_STATUSES: readonly GoalStatus[] = ['active', 'achieved', 'abandoned'];
const RECORD_METRICS: readonly RecordMetric[] = [
  'time',
  'rating',
  'weight',
  'distance',
  'custom',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, max?: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return max ? trimmed.slice(0, max) : trimmed;
}

function numberInRange(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  if (value < min || value > max) return undefined;
  return value;
}

function sport(value: unknown): SportType | undefined {
  return typeof value === 'string' && (SPORTS as readonly string[]).includes(value)
    ? (value as SportType)
    : undefined;
}

function weekday(value: unknown): WeekdayIndex | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined;
  return value >= 0 && value <= 6 ? (value as WeekdayIndex) : undefined;
}

function dateOnly(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function isoOrUndefined(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return Number.isNaN(Date.parse(value)) ? undefined : value;
}

function uniqueDays(values: unknown): WeekdayIndex[] | undefined {
  if (!Array.isArray(values)) return undefined;
  const days = Array.from(new Set(values.map(weekday).filter((d): d is WeekdayIndex => d != null)));
  return days.length ? days.sort((a, b) => a - b) : [];
}

function uniqueSports(values: unknown, primary?: SportType): SportType[] | undefined {
  if (!Array.isArray(values)) return undefined;
  const seen = new Set<SportType>();
  for (const value of values) {
    const next = sport(value);
    if (!next || next === primary || seen.has(next)) continue;
    seen.add(next);
    if (seen.size === 3) break;
  }
  return Array.from(seen);
}

function normalizeBody(value: unknown): BodyMetrics | undefined {
  if (!isRecord(value)) return undefined;
  const body: BodyMetrics = {
    birthYear: numberInRange(value.birthYear, 1940, 2100),
    heightCm: numberInRange(value.heightCm, 100, 250),
    weightKg: numberInRange(value.weightKg, 30, 250),
    restingHr: numberInRange(value.restingHr, 30, 120),
    maxHr: numberInRange(value.maxHr, 100, 230),
  };
  const keys = Object.keys(body) as (keyof BodyMetrics)[];
  return keys.some((key) => body[key] != null) ? body : undefined;
}

function normalizeTarget(value: unknown): GoalTarget | undefined {
  if (!isRecord(value)) return undefined;
  if (value.kind === 'time') {
    const seconds = numberInRange(value.seconds, 60, 86_400);
    return seconds != null ? { kind: 'time', seconds } : undefined;
  }
  if (value.kind === 'text') {
    const content = text(value.text, 40);
    return content ? { kind: 'text', text: content } : undefined;
  }
  return undefined;
}

function normalizeGoal(
  value: unknown,
  index: number,
  fallbackDate: string,
): AthleteGoal | null {
  if (typeof value === 'string') {
    const title = text(value, 40);
    if (!title) return null;
    return {
      id: `goal-${index + 1}`,
      title,
      sport: 'running',
      target: { kind: 'text', text: title },
      status: 'active',
      createdAt: fallbackDate,
    };
  }
  if (!isRecord(value)) return null;

  const title = text(value.title, 40);
  const target = normalizeTarget(value.target);
  if (!title || !target) return null;

  const status =
    typeof value.status === 'string' && (GOAL_STATUSES as readonly string[]).includes(value.status)
      ? (value.status as GoalStatus)
      : 'active';

  return {
    id: text(value.id) ?? `goal-${index + 1}`,
    title,
    sport: sport(value.sport) ?? 'running',
    raceType: text(value.raceType),
    raceTypeLabel: text(value.raceTypeLabel, 40),
    targetDate: dateOnly(value.targetDate),
    target,
    linkedRaceId: text(value.linkedRaceId),
    note: text(value.note, 120),
    status,
    createdAt: isoOrUndefined(value.createdAt) ?? fallbackDate,
    achievedAt: isoOrUndefined(value.achievedAt),
  };
}

function normalizeManualRecord(
  value: unknown,
  index: number,
  fallbackDate: string,
): ManualRecord | null {
  if (!isRecord(value)) return null;

  const label = text(value.label, 24);
  const valueNumber = numberInRange(value.value, 0, 10_000_000);
  if (!label || valueNumber == null) return null;

  const metric: RecordMetric =
    typeof value.metric === 'string' &&
    (RECORD_METRICS as readonly string[]).includes(value.metric)
      ? (value.metric as RecordMetric)
      : 'custom';
  const metricKey = text(value.metricKey) ?? `custom:${slugifyMetricKey(label)}`;

  return {
    id: text(value.id) ?? `record-${index + 1}`,
    sport: sport(value.sport) ?? 'other',
    metricKey,
    label,
    metric,
    value: valueNumber,
    detail: text(value.detail, 20),
    unit: text(value.unit, 8),
    achievedOn: dateOnly(value.achievedOn) ?? fallbackDate,
    eventName: text(value.eventName, 40),
    note: text(value.note, 120),
    createdAt: isoOrUndefined(value.createdAt) ?? fallbackDate,
    updatedAt: isoOrUndefined(value.updatedAt) ?? fallbackDate,
  };
}

function legacyRecords(value: unknown, fallbackDate: string): ManualRecord[] {
  if (!isRecord(value)) return [];
  const records: ManualRecord[] = [];
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue;
    records.push({
      id: `legacy-${slugifyMetricKey(key)}`,
      sport: 'other',
      metricKey: `custom:${slugifyMetricKey(key)}`,
      label: key.slice(0, 24),
      metric: 'custom',
      value: raw,
      achievedOn: fallbackDate,
      note: '旧版数据',
      createdAt: fallbackDate,
      updatedAt: fallbackDate,
    });
  }
  return records;
}

export function slugifyMetricKey(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]/gu, '')
    .slice(0, 40);
  return slug || 'custom';
}

function fallbackDate(raw: Record<string, unknown>): string {
  const updated = typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 10) : '';
  if (dateOnly(updated)) return updated;
  return new Date().toISOString().slice(0, 10);
}

/** Accepts any stored JSON and returns a complete, safe v2 profile. */
export function normalizeProfile(raw: unknown): AthleteProfile {
  const empty: AthleteProfile = { schemaVersion: 2 };
  if (!isRecord(raw)) return empty;

  const updatedAt = isoOrUndefined(raw.updatedAt);
  const fallback = fallbackDate(raw);
  const primarySport = sport(raw.primarySport);
  const secondarySports = uniqueSports(raw.secondarySports, primarySport);
  const trainingDays = uniqueDays(raw.trainingDays);
  const body = normalizeBody(raw.body);

  const rawGoals = Array.isArray(raw.goals)
    ? raw.goals
    : typeof raw.goals === 'string'
      ? [raw.goals]
      : [];
  const goals = rawGoals
    .map((goal, index) => normalizeGoal(goal, index, fallback))
    .filter((goal): goal is AthleteGoal => goal != null)
    .slice(0, 5);

  const rawRecords = Array.isArray(raw.manualRecords) ? raw.manualRecords : [];
  const manualRecords = rawRecords
    .map((record, index) => normalizeManualRecord(record, index, fallback))
    .filter((record): record is ManualRecord => record != null);

  const manualKeys = new Set(
    manualRecords.map((record) => `${record.sport}:${record.metricKey}`),
  );
  const legacy = legacyRecords(raw.personalRecords, fallback).filter(
    (record) => !manualKeys.has(`${record.sport}:${record.metricKey}`),
  );

  const hiddenRecordKeys = Array.isArray(raw.hiddenRecordKeys)
    ? Array.from(new Set(raw.hiddenRecordKeys.filter((key): key is string => typeof key === 'string')))
    : [];

  return {
    schemaVersion: 2,
    nickname: text(raw.nickname, 20),
    primarySport,
    secondarySports: secondarySports?.length ? secondarySports : undefined,
    trainingDays,
    weeklyTrainingDays: numberInRange(raw.weeklyTrainingDays, 0, 7),
    constraints: text(raw.constraints, 200),
    body,
    goals: goals.length ? goals : undefined,
    manualRecords: [...manualRecords, ...legacy].slice(0, 20),
    hiddenRecordKeys: hiddenRecordKeys.length ? hiddenRecordKeys : undefined,
    updatedAt,
  };
}

/** True when nothing meaningful has been filled in yet. */
export function profileIsEmpty(profile: AthleteProfile): boolean {
  const body = profile.body;
  return !(
    profile.nickname ||
    profile.primarySport ||
    profile.secondarySports?.length ||
    profile.trainingDays?.length ||
    profile.weeklyTrainingDays ||
    profile.constraints ||
    (body && Object.values(body).some((value) => value != null)) ||
    profile.goals?.length ||
    profile.manualRecords?.length ||
    profile.hiddenRecordKeys?.length
  );
}
