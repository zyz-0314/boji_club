import type { SyncRecord } from './types';

/**
 * Positive when `a` is newer. Timestamps decide first; an exact tie goes to the
 * lexicographically larger device id so both devices reach the same answer.
 */
export function compareRecords(a: SyncRecord, b: SyncRecord): number {
  const aTime = Date.parse(a.updatedAt);
  const bTime = Date.parse(b.updatedAt);

  if (!Number.isNaN(aTime) && !Number.isNaN(bTime)) {
    if (aTime !== bTime) return aTime > bTime ? 1 : -1;
  } else if (a.updatedAt !== b.updatedAt) {
    return a.updatedAt > b.updatedAt ? 1 : -1;
  }

  if (a.deviceId === b.deviceId) return 0;
  return a.deviceId > b.deviceId ? 1 : -1;
}

export interface MergeOutcome {
  /** Winner for every id present on either side. */
  records: Record<string, SyncRecord>;
  /** Ids whose remote version won or that exist only remotely. */
  remoteWon: string[];
  /** Ids whose local version won or that exist only locally. */
  localWon: string[];
}

/**
 * Record-level last-write-wins. Tombstones are ordinary records, so a later
 * delete beats an earlier edit and a later edit revives a deleted id.
 */
export function mergeRecords(
  local: Record<string, SyncRecord>,
  remote: Record<string, SyncRecord>,
): MergeOutcome {
  const records: Record<string, SyncRecord> = { ...local };
  const remoteWon: string[] = [];
  const localWon: string[] = [];

  for (const [id, remoteRecord] of Object.entries(remote)) {
    const localRecord = local[id];
    if (!localRecord) {
      records[id] = remoteRecord;
      remoteWon.push(id);
      continue;
    }

    const comparison = compareRecords(localRecord, remoteRecord);
    if (comparison < 0) {
      records[id] = remoteRecord;
      remoteWon.push(id);
    } else {
      localWon.push(id);
    }
  }

  for (const id of Object.keys(local)) {
    if (!(id in remote)) localWon.push(id);
  }

  return { records, remoteWon, localWon };
}
