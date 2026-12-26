/** Shared types for GitHub backup and multi-device sync. */

export type SyncDocKind =
  | 'profile'
  | 'gear'
  | 'race-types'
  | 'plans'
  | 'activities'
  | 'settings'
  | 'tags'
  | 'race-shortcuts'
  | 'gym'
  | 'referee-events'
  | 'chats';

export const SYNC_DOC_KINDS: SyncDocKind[] = [
  'profile',
  'gear',
  'race-types',
  'plans',
  'activities',
  'settings',
  'tags',
  'race-shortcuts',
  'gym',
  'referee-events',
  'chats',
];

/**
 * A record as it appears in a sync document. Entity fields live beside the
 * metadata, so documents stay readable on GitHub.
 */
export interface SyncRecord {
  id: string;
  updatedAt: string;
  deviceId: string;
  deletedAt?: string | null;
  [key: string]: unknown;
}

export interface SyncDocument {
  schemaVersion: number;
  kind: SyncDocKind;
  generatedAt: string;
  records: Record<string, SyncRecord>;
}

export interface SyncConfig {
  enabled: boolean;
  /** `owner/repo`; empty means local-only. */
  repo: string;
  branch: string;
  /** Optional folder inside the repository. */
  prefix: string;
}

export interface SyncTarget {
  owner: string;
  repo: string;
  branch: string;
  prefix: string;
}

export type SyncErrorCode =
  | 'disabled'
  | 'local-only'
  | 'no-token'
  | 'invalid-config'
  | 'busy'
  | 'network'
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'conflict'
  | 'too-large'
  | 'unknown';

export interface SyncStatus {
  enabled: boolean;
  localOnly: boolean;
  hasToken: boolean;
  syncing: boolean;
  lastPullAt?: string;
  lastPushAt?: string;
  error?: SyncErrorCode;
}

export type SyncOutcome =
  | { ok: true; pulled: number; pushed: number; conflicts: number }
  | { ok: false; error: SyncErrorCode };

export interface GithubRequest {
  method: 'GET' | 'PUT';
  /** API path beginning with `/repos/...`; the Rust proxy adds auth. */
  path: string;
  body?: unknown;
}

export interface GithubResponse {
  status: number;
  body: unknown;
}

/** Implemented by the Tauri proxy; tests use an in-memory fake. */
export interface GithubTransport {
  send(request: GithubRequest): Promise<GithubResponse>;
}

/**
 * Persistence boundary for the sync engine. The SQLite adapter maps tables to
 * records; tests use an in-memory store.
 */
export interface SyncStore {
  /** Every local record of a kind, including tombstones. */
  records(kind: SyncDocKind): Promise<Record<string, SyncRecord>>;
  /** Records waiting to be pushed. */
  dirty(kind: SyncDocKind): Promise<Record<string, SyncRecord>>;
  /** Upserts records pulled from the remote and clears their dirty flag. */
  apply(kind: SyncDocKind, records: SyncRecord[]): Promise<void>;
  clearDirty(kind: SyncDocKind, ids: string[]): Promise<void>;
  /** Keeps a copy of a version that lost a conflict, locally only. */
  conflict(local: SyncRecord, remote: SyncRecord): Promise<void>;
  readState(key: string): Promise<string | null>;
  writeState(key: string, value: string | null): Promise<void>;
}
