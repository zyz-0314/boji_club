import type { Activity, ActivityDraft } from '../models/activity';

export type DedupeLevel = 'L1' | 'L2' | 'L3' | 'none';

export interface DedupeResult {
  level: DedupeLevel;
  matches: Activity[];
}

/** Rules: docs/02-data/activity-model.md §6. Keep the thresholds here, not in prose. */
export const DEDUPE_RULES = {
  L2: { startSec: 180, distanceRatio: 0.03, durationRatio: 0.05 },
  L3: { startSec: 1800, distanceRatio: 0.1, durationRatio: 0.1 },
} as const;

function startDiffSec(a: string, b: string): number {
  return Math.abs(Date.parse(a) - Date.parse(b)) / 1000;
}

/** Relative difference; null when either side is missing. */
function relativeDiff(a: number | undefined, b: number | undefined): number | null {
  if (a == null || b == null) return null;
  const max = Math.max(Math.abs(a), Math.abs(b));
  return max === 0 ? 0 : Math.abs(a - b) / max;
}

function isL1(draft: ActivityDraft, existing: Activity): boolean {
  return (
    Boolean(draft.sourceId) &&
    draft.source === existing.source &&
    draft.sourceId === existing.sourceId
  );
}

function isL2(draft: ActivityDraft, existing: Activity): boolean {
  if (draft.sport !== existing.sport) return false;
  if (startDiffSec(draft.startAt, existing.startAt) > DEDUPE_RULES.L2.startSec) return false;
  const distance = relativeDiff(draft.distanceM, existing.distanceM);
  if (distance == null || distance > DEDUPE_RULES.L2.distanceRatio) return false;
  const duration = relativeDiff(draft.durationSec, existing.durationSec);
  return duration != null && duration <= DEDUPE_RULES.L2.durationRatio;
}

function isL3(draft: ActivityDraft, existing: Activity): boolean {
  if (draft.sport !== existing.sport) return false;
  if (startDiffSec(draft.startAt, existing.startAt) > DEDUPE_RULES.L3.startSec) return false;
  const distance = relativeDiff(draft.distanceM, existing.distanceM);
  if (distance != null) return distance <= DEDUPE_RULES.L3.distanceRatio;
  // No distance on one side: fall back to duration similarity.
  const duration = relativeDiff(draft.durationSec, existing.durationSec);
  return duration != null && duration <= DEDUPE_RULES.L3.durationRatio;
}

/** Compare a draft against existing activities. Returns matches at the strongest level found. */
export function findDuplicates(draft: ActivityDraft, existing: Activity[]): DedupeResult {
  const alive = existing.filter((activity) => !activity.deletedAt);
  const l1 = alive.filter((activity) => isL1(draft, activity));
  if (l1.length) return { level: 'L1', matches: l1 };

  const l2 = alive.filter((activity) => isL2(draft, activity));
  if (l2.length) return { level: 'L2', matches: l2 };

  const l3 = alive.filter((activity) => isL3(draft, activity));
  if (l3.length) return { level: 'L3', matches: l3 };

  return { level: 'none', matches: [] };
}

export async function checkDuplicate(
  draft: ActivityDraft,
  existing: Activity[],
): Promise<DedupeResult> {
  return findDuplicates(draft, existing);
}
