import type { Activity, FootballData } from '@/core/models/activity';
import type {
  AthleteProfile,
  AutoRecordSnapshot,
  EffectiveRecord,
  ManualRecord,
  RecordMetric,
  SportType,
} from '@/core/models/profile';
import { BUILTIN_RACE_TYPES } from '@/core/models/raceTypes';

const SPORT_ORDER: SportType[] = [
  'running',
  'football',
  'strength',
  'cycling',
  'hiking',
  'other',
];

interface Candidate {
  record: EffectiveRecord;
  resultRank: number;
}

function dateOf(activity: Activity): string {
  return activity.startAt.slice(0, 10);
}

function raceLabel(activity: Activity): string {
  const key = activity.raceType ?? '';
  const builtin = BUILTIN_RACE_TYPES.find(
    (type) => type.sport === activity.sport && type.key === key,
  );
  return activity.raceTypeLabel ?? builtin?.labelZh ?? key;
}

function unitForMetric(metric: RecordMetric): EffectiveRecord['unit'] {
  switch (metric) {
    case 'time':
      return 'time';
    case 'rating':
      return 'score';
    case 'weight':
      return 'kg';
    case 'distance':
      return 'm';
    default:
      return 'custom';
  }
}

function footballResult(activity: Activity): { text?: string; rank: number } {
  const data =
    activity.sportData.sport === 'football'
      ? (activity.sportData.data as FootballData)
      : undefined;
  const result = data?.result;
  const rank = result === 'win' ? 3 : result === 'draw' ? 2 : result === 'loss' ? 1 : 0;
  const resultLabel = result === 'win' ? '胜' : result === 'draw' ? '平' : result === 'loss' ? '负' : '';
  const score = data?.score;
  const text =
    activity.race?.resultText ??
    (score ? `${score.us}:${score.them}${resultLabel ? ` ${resultLabel}` : ''}` : undefined);
  return { text, rank };
}

function runningCandidate(activity: Activity): Candidate | null {
  if (!activity.raceType) return null;
  const time =
    activity.race?.chipTimeSec ??
    activity.race?.gunTimeSec ??
    activity.durationSec;
  if (!Number.isFinite(time) || time <= 0) return null;
  return {
    resultRank: 0,
    record: {
      key: `${activity.sport}:${activity.raceType}`,
      sport: 'running',
      metricKey: activity.raceType,
      label: raceLabel(activity),
      metric: 'time',
      value: time,
      unit: 'time',
      achievedOn: dateOf(activity),
      source: 'race',
      activityId: activity.id,
      eventName: activity.race?.eventName ?? activity.title,
    },
  };
}

function footballCandidate(activity: Activity): Candidate | null {
  if (!activity.raceType || activity.performanceRating == null) return null;
  const result = footballResult(activity);
  return {
    resultRank: result.rank,
    record: {
      key: `${activity.sport}:${activity.raceType}`,
      sport: 'football',
      metricKey: activity.raceType,
      label: raceLabel(activity),
      metric: 'rating',
      value: activity.performanceRating,
      unit: 'score',
      achievedOn: dateOf(activity),
      source: 'race',
      activityId: activity.id,
      eventName: activity.race?.eventName ?? activity.title,
      detail: result.text,
    },
  };
}

function isBetter(next: Candidate, current: Candidate): boolean {
  if (next.record.value !== current.record.value) {
    return next.record.value > current.record.value;
  }
  if (next.resultRank !== current.resultRank) {
    return next.resultRank > current.resultRank;
  }
  return next.record.achievedOn < current.record.achievedOn;
}

function snapshot(record: EffectiveRecord): AutoRecordSnapshot {
  return {
    value: record.value,
    achievedOn: record.achievedOn,
    activityId: record.activityId ?? '',
    eventName: record.eventName,
    detail: record.detail,
  };
}

function fromManual(manual: ManualRecord, automatic?: EffectiveRecord): EffectiveRecord {
  return {
    key: `${manual.sport}:${manual.metricKey}`,
    sport: manual.sport,
    metricKey: manual.metricKey,
    label: manual.label,
    metric: manual.metric,
    value: manual.value,
    unit: unitForMetric(manual.metric),
    achievedOn: manual.achievedOn,
    source: 'manual',
    eventName: manual.eventName,
    detail: manual.detail,
    manual,
    automatic: automatic ? snapshot(automatic) : undefined,
  };
}

function sportRank(sport: SportType, primary?: SportType): number {
  if (primary && sport === primary) return -1;
  const index = SPORT_ORDER.indexOf(sport);
  return index < 0 ? SPORT_ORDER.length : index;
}

function metricRank(sport: SportType, key: string): number {
  const builtin = BUILTIN_RACE_TYPES.find((type) => type.sport === sport && type.key === key);
  return builtin?.defaultOrder ?? 999;
}

export function compareRecords(a: EffectiveRecord, b: EffectiveRecord, primary?: SportType): number {
  const sportDiff = sportRank(a.sport, primary) - sportRank(b.sport, primary);
  if (sportDiff !== 0) return sportDiff;
  const metricDiff = metricRank(a.sport, a.metricKey) - metricRank(b.sport, b.metricKey);
  if (metricDiff !== 0) return metricDiff;
  return a.label.localeCompare(b.label);
}

/**
 * Derives automatic records from races, then applies manual overrides and
 * hidden keys. Automatic records are never persisted; one activity edit is
 * enough to move a personal best.
 */
export function derivePersonalRecords(
  activities: Activity[],
  profile: AthleteProfile,
): EffectiveRecord[] {
  const automatic = new Map<string, Candidate>();

  for (const activity of activities) {
    if (activity.deletedAt || activity.kind !== 'race' || !activity.raceType) continue;
    let candidate: Candidate | null = null;
    if (activity.sport === 'running') candidate = runningCandidate(activity);
    else if (activity.sport === 'football') candidate = footballCandidate(activity);
    if (!candidate) continue;

    const existing = automatic.get(candidate.record.key);
    if (!existing) {
      automatic.set(candidate.record.key, candidate);
    } else if (activity.sport === 'running') {
      const next = candidate;
      const current = existing;
      const better =
        next.record.value < current.record.value ||
        (next.record.value === current.record.value &&
          next.record.achievedOn < current.record.achievedOn);
      if (better) automatic.set(candidate.record.key, candidate);
    } else if (isBetter(candidate, existing)) {
      automatic.set(candidate.record.key, candidate);
    }
  }

  const manualByKey = new Map<string, ManualRecord>();
  for (const record of profile.manualRecords ?? []) {
    manualByKey.set(`${record.sport}:${record.metricKey}`, record);
  }

  const hidden = new Set(profile.hiddenRecordKeys ?? []);
  const records: EffectiveRecord[] = [];

  for (const [key, candidate] of automatic) {
    const manual = manualByKey.get(key);
    if (manual) {
      records.push(fromManual(manual, candidate.record));
    } else {
      records.push({ ...candidate.record, hidden: hidden.has(key) });
    }
  }
  for (const [key, manual] of manualByKey) {
    if (!automatic.has(key)) records.push(fromManual(manual));
  }

  return records.sort((a, b) => compareRecords(a, b, profile.primarySport));
}

export function recordDisplayLabel(record: EffectiveRecord, language: 'zh' | 'en'): string {
  const builtin = BUILTIN_RACE_TYPES.find(
    (type) => type.sport === record.sport && type.key === record.metricKey,
  );
  if (builtin) return language === 'en' ? builtin.labelEn : builtin.labelZh;
  return record.label;
}
