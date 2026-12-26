import type { RaceTypeOption } from '../models/raceTypes';

/**
 * Ordering: manual drag position first, then usage frequency, then recency,
 * then the built-in default order. See docs/02-data/activity-model.md §3.2.
 */
export function sortRaceTypes(options: RaceTypeOption[]): RaceTypeOption[] {
  return [...options].sort((a, b) => {
    const am = a.manualOrder ?? null;
    const bm = b.manualOrder ?? null;
    if (am != null || bm != null) {
      if (am == null) return 1;
      if (bm == null) return -1;
      if (am !== bm) return am - bm;
    }
    if (a.useCount !== b.useCount) return b.useCount - a.useCount;
    const at = a.lastUsedAt ?? '';
    const bt = b.lastUsedAt ?? '';
    if (at !== bt) return bt.localeCompare(at);
    if (a.defaultOrder !== b.defaultOrder) return a.defaultOrder - b.defaultOrder;
    return a.key.localeCompare(b.key);
  });
}

/** Increment a selection count and stamp the last-used time. */
export function recordRaceTypeUse(
  options: RaceTypeOption[],
  key: string,
  usedAt: string,
): RaceTypeOption[] {
  return options.map((option) =>
    option.key === key
      ? { ...option, useCount: option.useCount + 1, lastUsedAt: usedAt }
      : option,
  );
}
