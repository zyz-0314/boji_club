import { GithubClient, GithubError } from './client';
import { buildTarget, isLocalOnly } from './config';
import { emptyDocument, parseDocument, serializeDocument } from './document';
import { compareRecords, mergeRecords } from './merge';
import {
  documentLocation,
  documentPath,
  joinRepoPath,
  shardOf,
  stripRepoPath,
} from './shards';
import {
  SYNC_DOC_KINDS,
  type GithubTransport,
  type SyncConfig,
  type SyncDocKind,
  type SyncDocument,
  type SyncErrorCode,
  type SyncOutcome,
  type SyncRecord,
  type SyncStatus,
  type SyncStore,
  type SyncTarget,
} from './types';

/** GitHub's contents endpoint stops returning content above 1 MB. */
export const MAX_DOC_BYTES = 900 * 1024;

const MAX_WRITE_ATTEMPTS = 3;

export interface SyncEngineOptions {
  getConfig: () => SyncConfig;
  hasToken: () => boolean;
  store: SyncStore;
  transport: GithubTransport;
  now?: () => string;
  onStatus?: (status: SyncStatus) => void;
}

/**
 * Pull, merge and push. The engine never touches SQLite directly; the store
 * adapter decides how records are loaded and saved.
 */
export class SyncEngine {
  private syncing = false;
  private current: SyncStatus;
  private readonly now: () => string;

  constructor(private readonly options: SyncEngineOptions) {
    this.now = options.now ?? (() => new Date().toISOString());
    const config = options.getConfig();
    this.current = {
      enabled: config.enabled,
      localOnly: isLocalOnly(config),
      hasToken: options.hasToken(),
      syncing: false,
    };
  }

  getStatus(): SyncStatus {
    return { ...this.current };
  }

  async pull(): Promise<SyncOutcome> {
    if (this.syncing) return { ok: false, error: 'busy' };
    const prepared = this.prepare();
    if ('error' in prepared) return this.fail(prepared.error);

    this.begin();
    try {
      const result = await this.pullOnce(prepared.client, prepared.target);
      const at = this.now();
      await this.options.store.writeState('github.lastPullAt', at);
      this.publish({ lastPullAt: at, error: undefined });
      return { ok: true, pulled: result.pulled, pushed: 0, conflicts: result.conflicts };
    } catch (error) {
      return this.failFrom(error);
    } finally {
      this.end();
    }
  }

  async push(): Promise<SyncOutcome> {
    if (this.syncing) return { ok: false, error: 'busy' };
    const prepared = this.prepare();
    if ('error' in prepared) return this.fail(prepared.error);

    this.begin();
    try {
      const pulled = await this.pullOnce(prepared.client, prepared.target);
      let pushed = 0;
      let conflicts = pulled.conflicts;

      for (const kind of SYNC_DOC_KINDS) {
        const dirty = await this.options.store.dirty(kind);
        const groups = new Map<string, Record<string, SyncRecord>>();
        for (const [id, record] of Object.entries(dirty)) {
          const shard = shardOf(kind, record);
          let group = groups.get(shard);
          if (!group) {
            group = {};
            groups.set(shard, group);
          }
          group[id] = record;
        }

        for (const [shard, group] of groups) {
          const result = await this.pushShard(
            prepared.client,
            prepared.target,
            kind,
            shard,
            group,
          );
          pushed += result.pushed;
          conflicts += result.conflicts;
        }
      }

      const at = this.now();
      if (pushed > 0) await this.options.store.writeState('github.lastPushAt', at);
      this.publish({
        lastPullAt: at,
        ...(pushed > 0 ? { lastPushAt: at } : {}),
        error: undefined,
      });
      return { ok: true, pulled: pulled.pulled, pushed, conflicts };
    } catch (error) {
      return this.failFrom(error);
    } finally {
      this.end();
    }
  }

  /** Pull first, then push; the order is what keeps conflicts ordinary. */
  async syncNow(): Promise<SyncOutcome> {
    return this.push();
  }

  /* ------------------------------------------------------------------ internals --- */

  private prepare(): { client: GithubClient; target: SyncTarget } | { error: SyncErrorCode } {
    const config = this.options.getConfig();
    if (!config.enabled) return { error: 'disabled' };
    if (!config.repo.trim()) return { error: 'local-only' };

    const target = buildTarget(config);
    if (!target) return { error: 'invalid-config' };
    if (!this.options.hasToken()) return { error: 'no-token' };

    return { client: new GithubClient(this.options.transport, target), target };
  }

  private async pullOnce(
    client: GithubClient,
    target: SyncTarget,
  ): Promise<{ pulled: number; conflicts: number }> {
    const store = this.options.store;
    const tree = await client.listTree();
    let pulled = 0;
    let conflicts = 0;

    for (const [repoPath, sha] of tree) {
      const relative = stripRepoPath(target.prefix, repoPath);
      if (relative === null) continue;

      const location = documentLocation(relative);
      if (!location) continue;

      const stateKey = `github.docSha:${repoPath}`;
      if ((await store.readState(stateKey)) === sha) continue;

      const content = await client.readBlob(sha);
      const remote = parseDocument(content, location.kind);

      const allLocal = await store.records(location.kind);
      const local: Record<string, SyncRecord> = {};
      for (const [id, record] of Object.entries(allLocal)) {
        if (shardOf(location.kind, record) === location.shard) local[id] = record;
      }

      const dirty = await store.dirty(location.kind);
      const merged = mergeRecords(local, remote.records);
      const applied: SyncRecord[] = [];

      for (const id of merged.remoteWon) {
        const winner = remote.records[id];
        if (!winner) continue;
        const localDirty = dirty[id];
        if (localDirty) {
          await store.conflict(localDirty, winner);
          conflicts += 1;
        }
        applied.push(winner);
      }

      if (applied.length > 0) {
        await store.apply(location.kind, applied);
        pulled += applied.length;
      }
      await store.writeState(stateKey, sha);
    }

    return { pulled, conflicts };
  }

  private async pushShard(
    client: GithubClient,
    target: SyncTarget,
    kind: SyncDocKind,
    shard: string,
    dirty: Record<string, SyncRecord>,
  ): Promise<{ pushed: number; conflicts: number }> {
    const store = this.options.store;
    const repoPath = joinRepoPath(target.prefix, documentPath(kind, shard));

    for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
      const remoteFile = await client.getFile(repoPath);
      const remoteDoc = remoteFile
        ? parseDocument(remoteFile.content, kind)
        : emptyDocument(kind, this.now());

      const merged: Record<string, SyncRecord> = { ...remoteDoc.records };
      const localWins: SyncRecord[] = [];
      const remoteWins: Array<{ local: SyncRecord; remote: SyncRecord }> = [];

      for (const [id, localRecord] of Object.entries(dirty)) {
        const remoteRecord = remoteDoc.records[id];
        if (!remoteRecord) {
          merged[id] = localRecord;
          localWins.push(localRecord);
          continue;
        }
        if (compareRecords(localRecord, remoteRecord) > 0) {
          merged[id] = localRecord;
          localWins.push(localRecord);
        } else {
          remoteWins.push({ local: localRecord, remote: remoteRecord });
        }
      }

      if (localWins.length === 0) {
        await this.settleRemoteWins(kind, remoteWins);
        await store.clearDirty(kind, Object.keys(dirty));
        return { pushed: 0, conflicts: remoteWins.length };
      }

      const document: SyncDocument = {
        schemaVersion: 1,
        kind,
        generatedAt: this.now(),
        records: merged,
      };
      const json = serializeDocument(document);
      const size = new TextEncoder().encode(json).length;
      if (size > MAX_DOC_BYTES) {
        throw new GithubError(0, 'too-large', `Document ${repoPath} is ${size} bytes`);
      }

      try {
        const newSha = await client.putFile(repoPath, json, remoteFile?.sha);
        await store.writeState(`github.docSha:${repoPath}`, newSha);
        await this.settleRemoteWins(kind, remoteWins);
        await store.clearDirty(kind, Object.keys(dirty));
        return { pushed: localWins.length, conflicts: remoteWins.length };
      } catch (error) {
        if (
          error instanceof GithubError &&
          error.code === 'conflict' &&
          attempt < MAX_WRITE_ATTEMPTS - 1
        ) {
          continue;
        }
        throw error;
      }
    }

    throw new GithubError(0, 'conflict', `Could not write ${repoPath}`);
  }

  private async settleRemoteWins(
    kind: SyncDocKind,
    wins: Array<{ local: SyncRecord; remote: SyncRecord }>,
  ): Promise<void> {
    for (const { local, remote } of wins) {
      await this.options.store.apply(kind, [remote]);
      await this.options.store.conflict(local, remote);
    }
  }

  private begin(): void {
    this.syncing = true;
    this.publish({ syncing: true, error: undefined });
  }

  private end(): void {
    this.syncing = false;
    this.publish({ syncing: false });
  }

  private fail(code: SyncErrorCode): SyncOutcome {
    this.publish({ error: code });
    return { ok: false, error: code };
  }

  private failFrom(error: unknown): SyncOutcome {
    const code: SyncErrorCode = error instanceof GithubError ? error.code : 'unknown';
    return this.fail(code);
  }

  private publish(patch: Partial<SyncStatus>): void {
    const config = this.options.getConfig();
    this.current = {
      ...this.current,
      ...patch,
      enabled: config.enabled,
      localOnly: isLocalOnly(config),
      hasToken: this.options.hasToken(),
    };
    this.options.onStatus?.(this.current);
  }
}
