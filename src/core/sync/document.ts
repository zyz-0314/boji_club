import type { SyncDocKind, SyncDocument, SyncRecord } from './types';

export const SYNC_SCHEMA_VERSION = 1;

export function emptyDocument(kind: SyncDocKind, generatedAt: string): SyncDocument {
  return { schemaVersion: SYNC_SCHEMA_VERSION, kind, generatedAt, records: {} };
}

/**
 * Reads a document written by this app. Records missing sync metadata are
 * skipped rather than trusted; a kind mismatch is a mistake worth failing on.
 */
export function parseDocument(content: string, kind: SyncDocKind): SyncDocument {
  const raw: unknown = JSON.parse(content);
  if (!raw || typeof raw !== 'object') throw new Error('Invalid sync document');

  const candidate = raw as {
    schemaVersion?: unknown;
    kind?: unknown;
    generatedAt?: unknown;
    records?: unknown;
  };

  if (candidate.kind !== undefined && candidate.kind !== kind) {
    throw new Error(`Sync document kind mismatch: ${String(candidate.kind)}`);
  }
  if (!candidate.records || typeof candidate.records !== 'object') {
    throw new Error('Invalid sync document records');
  }

  const records: Record<string, SyncRecord> = {};
  for (const [id, value] of Object.entries(candidate.records as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const record = value as Partial<SyncRecord>;
    if (typeof record.updatedAt !== 'string' || typeof record.deviceId !== 'string') continue;
    records[id] = { ...(value as SyncRecord), id };
  }

  return {
    schemaVersion:
      typeof candidate.schemaVersion === 'number' ? candidate.schemaVersion : SYNC_SCHEMA_VERSION,
    kind,
    generatedAt: typeof candidate.generatedAt === 'string' ? candidate.generatedAt : '',
    records,
  };
}

/** Stable output: records sorted by id so unchanged data produces identical text. */
export function serializeDocument(document: SyncDocument): string {
  const records: Record<string, SyncRecord> = {};
  for (const id of Object.keys(document.records).sort()) {
    const record = document.records[id];
    if (record) records[id] = record;
  }
  return JSON.stringify({ ...document, records }, null, 2);
}
