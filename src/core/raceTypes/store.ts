import type { SportType } from '../models/activity';
import { raceTypesForSport, type RaceTypeOption } from '../models/raceTypes';
import { sortRaceTypes } from './order';

export const RACE_TYPE_ORDER_SPORTS: SportType[] = ['running', 'football', 'referee'];

interface RaceTypeStats {
  useCount: number;
  lastUsedAt?: string;
}

interface StoredSportEntry {
  manualOrder?: string[];
  stats?: Record<string, RaceTypeStats>;
}

type StoredState = Partial<Record<SportType, StoredSportEntry>>;

const STORAGE_KEY = 'boji.raceTypeOrder.v1';

function readEntry(value: unknown): StoredSportEntry | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  const manualOrder = Array.isArray(record.manualOrder)
    ? record.manualOrder.filter((key): key is string => typeof key === 'string')
    : undefined;
  const stats: Record<string, RaceTypeStats> = {};
  if (record.stats && typeof record.stats === 'object') {
    for (const [key, raw] of Object.entries(record.stats as Record<string, unknown>)) {
      if (!raw || typeof raw !== 'object') continue;
      const entry = raw as Record<string, unknown>;
      const useCount =
        typeof entry.useCount === 'number' && Number.isFinite(entry.useCount) && entry.useCount > 0
          ? Math.floor(entry.useCount)
          : 0;
      const lastUsedAt = typeof entry.lastUsedAt === 'string' ? entry.lastUsedAt : undefined;
      if (useCount > 0 || lastUsedAt) {
        stats[key] = { useCount, ...(lastUsedAt ? { lastUsedAt } : {}) };
      }
    }
  }
  return {
    ...(manualOrder ? { manualOrder } : {}),
    ...(Object.keys(stats).length > 0 ? { stats } : {}),
  };
}

function readState(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const state: StoredState = {};
    for (const [sport, entry] of Object.entries(parsed as Record<string, unknown>)) {
      const clean = readEntry(entry);
      if (clean) state[sport as SportType] = clean;
    }
    return state;
  } catch {
    return {};
  }
}

function writeState(state: StoredState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 存储不可用时静默跳过，排序与统计只是一层便利。
  }
}

export function raceTypeOptionsFor(sport: SportType): RaceTypeOption[] {
  const entry = readState()[sport];
  const manualOrder = entry?.manualOrder ?? [];
  const options = raceTypesForSport(sport).map((base): RaceTypeOption => {
    const manualIndex = manualOrder.indexOf(base.key);
    const stats = entry?.stats?.[base.key];
    return {
      ...base,
      builtin: true,
      useCount: stats?.useCount ?? 0,
      ...(stats?.lastUsedAt ? { lastUsedAt: stats.lastUsedAt } : {}),
      ...(manualIndex >= 0 ? { manualOrder: manualIndex } : {}),
    };
  });
  return sortRaceTypes(options);
}

export function saveRaceTypeOrder(sport: SportType, keys: string[]) {
  const state = readState();
  state[sport] = { ...(state[sport] ?? {}), manualOrder: [...keys] };
  writeState(state);
}

export function recordRaceTypeSelection(sport: SportType, key: string, usedAt?: string) {
  const state = readState();
  const entry = state[sport] ?? {};
  const stats = { ...(entry.stats ?? {}) };
  const current = stats[key];
  stats[key] = {
    useCount: (current?.useCount ?? 0) + 1,
    lastUsedAt: usedAt ?? new Date().toISOString(),
  };
  state[sport] = { ...entry, stats };
  writeState(state);
}

export function resetRaceTypeOrder() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 存储不可用时静默跳过。
  }
}

export function hasRaceTypeOrderCustomization(): boolean {
  return Object.values(readState()).some(
    (entry) =>
      entry != null &&
      ((entry.manualOrder?.length ?? 0) > 0 || Object.keys(entry.stats ?? {}).length > 0),
  );
}
