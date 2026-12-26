import type { SyncDocKind, SyncRecord, SyncStore } from '../../src/core/sync/types';

/** In-memory SyncStore with explicit dirty tracking, for service tests. */
export class MemoryStore implements SyncStore {
  private readonly data = new Map<SyncDocKind, Map<string, SyncRecord>>();
  private readonly dirtyIds = new Set<string>();
  private readonly state = new Map<string, string>();
  readonly conflicts: Array<{ local: SyncRecord; remote: SyncRecord }> = [];

  constructor(
    records: Partial<Record<SyncDocKind, SyncRecord[]>> = {},
    dirty: Partial<Record<SyncDocKind, string[]>> = {},
  ) {
    for (const [kind, list] of Object.entries(records)) {
      const map = this.map(kind as SyncDocKind);
      for (const record of list ?? []) map.set(record.id, record);
    }
    for (const [kind, ids] of Object.entries(dirty)) {
      for (const id of ids ?? []) this.dirtyIds.add(`${kind}:${id}`);
    }
  }

  private map(kind: SyncDocKind): Map<string, SyncRecord> {
    let map = this.data.get(kind);
    if (!map) {
      map = new Map();
      this.data.set(kind, map);
    }
    return map;
  }

  async records(kind: SyncDocKind): Promise<Record<string, SyncRecord>> {
    return Object.fromEntries(this.map(kind));
  }

  async dirty(kind: SyncDocKind): Promise<Record<string, SyncRecord>> {
    const result: Record<string, SyncRecord> = {};
    for (const key of this.dirtyIds) {
      if (!key.startsWith(`${kind}:`)) continue;
      const id = key.slice(kind.length + 1);
      const record = this.map(kind).get(id);
      if (record) result[id] = record;
    }
    return result;
  }

  async apply(kind: SyncDocKind, records: SyncRecord[]): Promise<void> {
    for (const record of records) {
      this.map(kind).set(record.id, record);
      this.dirtyIds.delete(`${kind}:${record.id}`);
    }
  }

  async clearDirty(kind: SyncDocKind, ids: string[]): Promise<void> {
    for (const id of ids) this.dirtyIds.delete(`${kind}:${id}`);
  }

  async conflict(local: SyncRecord, remote: SyncRecord): Promise<void> {
    this.conflicts.push({ local, remote });
  }

  async readState(key: string): Promise<string | null> {
    return this.state.get(key) ?? null;
  }

  async writeState(key: string, value: string | null): Promise<void> {
    if (value === null) this.state.delete(key);
    else this.state.set(key, value);
  }

  get(kind: SyncDocKind, id: string): SyncRecord | undefined {
    return this.map(kind).get(id);
  }

  isDirty(kind: SyncDocKind, id: string): boolean {
    return this.dirtyIds.has(`${kind}:${id}`);
  }
}
