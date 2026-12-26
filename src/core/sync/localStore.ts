import { v4 as uuidv4 } from 'uuid';
import { SYNC_DOC_KINDS, type SyncDocKind, type SyncRecord, type SyncStore } from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const ACTIVITIES_KEY = 'boji.activities.v1';
export const PLANS_KEY = 'boji.plans.v1';
export const PROFILE_KEY = 'boji.profile';
export const RACE_TYPES_KEY = 'boji.raceTypeOrder.v1';
export const GEAR_KEY = 'boji.gear.v1';
export const COACH_KEY = 'boji.coach';
export const THEME_KEY = 'boji.theme';
export const LANGUAGE_KEY = 'boji.language';
export const SHOW_IMPROVEMENT_KEY = 'boji.showImprovement';
export const RACE_SHORTCUTS_KEY = 'boji.raceShortcuts.v1';
export const RECORD_TAGS_KEY = 'boji.recordTags.v1';
export const GYM_CUSTOM_KEY = 'boji.gym.customExercises.v1';
export const GYM_ORDER_KEY = 'boji.gym.exerciseOrder.v1';
export const REFEREE_EVENTS_KEY = 'boji.refereeEvents.v1';
export const CHATS_KEY = 'boji.chat.threads.v1';
export const SYNC_META_KEY = 'boji.sync.meta.v1';
export const SYNC_CONFIG_KEY = 'boji.sync.config.v1';
export const SYNC_TOKEN_KEY = 'boji.sync.token.v1';

const EPOCH = '1970-01-01T00:00:00.000Z';

interface Stamp {
  updatedAt: string;
  deviceId: string;
}

export interface SyncConflict {
  local: SyncRecord;
  remote: SyncRecord;
  at: string;
}

export interface SyncMeta {
  deviceId: string;
  state: Record<string, string>;
  dirty: Partial<Record<SyncDocKind, string[]>>;
  stamps: Partial<Record<SyncDocKind, Record<string, Stamp>>>;
  hashes: Partial<Record<SyncDocKind, Record<string, string>>>;
  tombstones: Partial<Record<SyncDocKind, Record<string, Stamp>>>;
  conflicts: SyncConflict[];
}

interface RaceTypeStats {
  useCount: number;
  lastUsedAt?: string;
}

interface RaceTypeEntry {
  manualOrder?: string[];
  stats?: Record<string, RaceTypeStats>;
}

type RaceTypeState = Record<string, RaceTypeEntry>;

type JsonObject = Record<string, unknown>;

export function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(storage: StorageLike | null, key: string, fallback: T): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(storage: StorageLike | null, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or unavailable; the UI stays functional.
  }
}

function writeRaw(storage: StorageLike | null, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Storage can be full or unavailable; the UI stays functional.
  }
}

function readRaw(storage: StorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function hashText(text: string): string {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0).toString(16);
}

/** Content hash ignoring the sync envelope so re-stamping never looks like an edit. */
export function hashRecord(record: SyncRecord): string {
  const { deviceId: _deviceId, updatedAt: _updatedAt, ...rest } = record;
  const ordered: JsonObject = {};
  for (const key of Object.keys(rest).sort()) ordered[key] = rest[key];
  return hashText(JSON.stringify(ordered));
}

export function emptySyncMeta(): SyncMeta {
  return {
    deviceId: uuidv4(),
    state: {},
    dirty: {},
    stamps: {},
    hashes: {},
    tombstones: {},
    conflicts: [],
  };
}

export function readSyncMeta(storage: StorageLike | null): SyncMeta {
  const raw = readJson<Partial<SyncMeta> | null>(storage, SYNC_META_KEY, null);
  if (!raw || typeof raw !== 'object') return emptySyncMeta();
  return {
    deviceId: typeof raw.deviceId === 'string' && raw.deviceId ? raw.deviceId : uuidv4(),
    state: raw.state && typeof raw.state === 'object' ? raw.state : {},
    dirty: raw.dirty && typeof raw.dirty === 'object' ? raw.dirty : {},
    stamps: raw.stamps && typeof raw.stamps === 'object' ? raw.stamps : {},
    hashes: raw.hashes && typeof raw.hashes === 'object' ? raw.hashes : {},
    tombstones: raw.tombstones && typeof raw.tombstones === 'object' ? raw.tombstones : {},
    conflicts: Array.isArray(raw.conflicts) ? raw.conflicts : [],
  };
}

interface StoredActivity extends JsonObject {
  id: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

interface StoredPlan extends JsonObject {
  id: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

interface StoredPlanSession extends JsonObject {
  id: string;
  planId: string;
}

interface StoredPlanData {
  plans: StoredPlan[];
  sessions: StoredPlanSession[];
}

interface StoredProfile extends JsonObject {
  updatedAt?: string;
}

interface StoredGear extends JsonObject {
  id: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

/**
 * SyncStore backed by the browser localStorage stores the app already uses.
 * Entity data stays in its original key; sync bookkeeping (device id, dirty
 * ids, stamps, last seen sha) lives in one meta key.
 */
export class LocalSyncStore implements SyncStore {
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null = browserStorage()) {
    this.storage = storage;
  }

  meta(): SyncMeta {
    return readSyncMeta(this.storage);
  }

  deviceId(): string {
    const meta = this.meta();
    writeJson(this.storage, SYNC_META_KEY, meta);
    return meta.deviceId;
  }

  private saveMeta(meta: SyncMeta): void {
    writeJson(this.storage, SYNC_META_KEY, meta);
  }

  async records(kind: SyncDocKind): Promise<Record<string, SyncRecord>> {
    const meta = this.meta();
    return this.buildRecords(kind, meta);
  }

  private buildRecords(kind: SyncDocKind, meta: SyncMeta): Record<string, SyncRecord> {
    const out = this.buildActiveRecords(kind, meta);
    const tombstones = meta.tombstones[kind] ?? {};
    for (const [id, info] of Object.entries(tombstones)) {
      if (!out[id]) {
        out[id] = {
          id,
          updatedAt: info.updatedAt,
          deviceId: info.deviceId,
          deletedAt: info.updatedAt,
        };
      }
    }
    return out;
  }

  private buildActiveRecords(kind: SyncDocKind, meta: SyncMeta): Record<string, SyncRecord> {
    const stamps = meta.stamps[kind] ?? {};
    const out: Record<string, SyncRecord> = {};

    if (kind === 'activities') {
      const list = readJson<StoredActivity[]>(this.storage, ACTIVITIES_KEY, []);
      if (!Array.isArray(list)) return out;
      for (const item of list) {
        if (!item || typeof item.id !== 'string') continue;
        const stamp = stamps[item.id];
        out[item.id] = {
          ...item,
          id: item.id,
          updatedAt: item.updatedAt ?? stamp?.updatedAt ?? EPOCH,
          deviceId: stamp?.deviceId ?? meta.deviceId,
          ...(item.deletedAt ? { deletedAt: item.deletedAt } : {}),
        };
      }
      return out;
    }

    if (kind === 'plans') {
      const data = readJson<StoredPlanData>(this.storage, PLANS_KEY, { plans: [], sessions: [] });
      const plans = Array.isArray(data.plans) ? data.plans : [];
      const sessions = Array.isArray(data.sessions) ? data.sessions : [];
      for (const plan of plans) {
        if (!plan || typeof plan.id !== 'string') continue;
        const stamp = stamps[plan.id];
        out[plan.id] = {
          ...plan,
          id: plan.id,
          sessions: sessions.filter((session) => session && session.planId === plan.id),
          updatedAt: plan.updatedAt ?? stamp?.updatedAt ?? EPOCH,
          deviceId: stamp?.deviceId ?? meta.deviceId,
          ...(plan.deletedAt ? { deletedAt: plan.deletedAt } : {}),
        };
      }
      return out;
    }

    if (kind === 'profile') {
      const profile = readJson<StoredProfile | null>(this.storage, PROFILE_KEY, null);
      if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return out;
      const stamp = stamps.self;
      out.self = {
        ...profile,
        id: 'self',
        updatedAt: profile.updatedAt ?? stamp?.updatedAt ?? EPOCH,
        deviceId: stamp?.deviceId ?? meta.deviceId,
      };
      return out;
    }

    if (kind === 'race-types') {
      const state = readJson<RaceTypeState>(this.storage, RACE_TYPES_KEY, {});
      if (!state || typeof state !== 'object') return out;
      for (const [sport, entry] of Object.entries(state)) {
        if (!entry || typeof entry !== 'object') continue;
        const manual = Array.isArray(entry.manualOrder) ? entry.manualOrder : [];
        const keys = new Set<string>([...manual, ...Object.keys(entry.stats ?? {})]);
        for (const key of keys) {
          const id = `${sport}:${key}`;
          const stamp = stamps[id];
          const stat = entry.stats?.[key];
          const manualIndex = manual.indexOf(key);
          out[id] = {
            id,
            sport,
            key,
            ...(manualIndex >= 0 ? { manualOrder: manualIndex } : {}),
            ...(stat
              ? {
                  useCount: stat.useCount,
                  ...(stat.lastUsedAt ? { lastUsedAt: stat.lastUsedAt } : {}),
                }
              : {}),
            updatedAt: stamp?.updatedAt ?? stat?.lastUsedAt ?? EPOCH,
            deviceId: stamp?.deviceId ?? meta.deviceId,
          };
        }
      }
      return out;
    }

    if (kind === 'settings') {
      const rawCoach = readJson<JsonObject | null>(this.storage, COACH_KEY, null);
      if (rawCoach && typeof rawCoach === 'object' && !Array.isArray(rawCoach)) {
        const { apiKey: _apiKey, ...safe } = rawCoach;
        out.coach = {
          id: 'coach',
          settings: safe,
          updatedAt: stamps.coach?.updatedAt ?? EPOCH,
          deviceId: stamps.coach?.deviceId ?? meta.deviceId,
        };
      }
      const theme = readRaw(this.storage, THEME_KEY);
      const language = readRaw(this.storage, LANGUAGE_KEY);
      if (theme !== null || language !== null) {
        out.appearance = {
          id: 'appearance',
          ...(theme !== null ? { theme } : {}),
          ...(language !== null ? { language } : {}),
          updatedAt: stamps.appearance?.updatedAt ?? EPOCH,
          deviceId: stamps.appearance?.deviceId ?? meta.deviceId,
        };
      }
      const improvement = readRaw(this.storage, SHOW_IMPROVEMENT_KEY);
      if (improvement !== null) {
        out.preferences = {
          id: 'preferences',
          showImprovement: improvement !== '0',
          updatedAt: stamps.preferences?.updatedAt ?? EPOCH,
          deviceId: stamps.preferences?.deviceId ?? meta.deviceId,
        };
      }
      return out;
    }

    if (kind === 'tags') {
      const raw = readJson<unknown | null>(this.storage, RECORD_TAGS_KEY, null);
      if (raw === null) return out;
      out.manual = {
        id: 'manual',
        tags: Array.isArray(raw) ? raw : [],
        updatedAt: stamps.manual?.updatedAt ?? EPOCH,
        deviceId: stamps.manual?.deviceId ?? meta.deviceId,
      };
      return out;
    }

    if (kind === 'race-shortcuts') {
      const raw = readJson<unknown | null>(this.storage, RACE_SHORTCUTS_KEY, null);
      if (raw === null) return out;
      out.shortcuts = {
        id: 'shortcuts',
        value: raw,
        updatedAt: stamps.shortcuts?.updatedAt ?? EPOCH,
        deviceId: stamps.shortcuts?.deviceId ?? meta.deviceId,
      };
      return out;
    }

    if (kind === 'gym') {
      const custom = readJson<unknown | null>(this.storage, GYM_CUSTOM_KEY, null);
      if (custom !== null) {
        out['custom-exercises'] = {
          id: 'custom-exercises',
          value: custom,
          updatedAt: stamps['custom-exercises']?.updatedAt ?? EPOCH,
          deviceId: stamps['custom-exercises']?.deviceId ?? meta.deviceId,
        };
      }
      const order = readJson<unknown | null>(this.storage, GYM_ORDER_KEY, null);
      if (order !== null) {
        out['exercise-order'] = {
          id: 'exercise-order',
          value: order,
          updatedAt: stamps['exercise-order']?.updatedAt ?? EPOCH,
          deviceId: stamps['exercise-order']?.deviceId ?? meta.deviceId,
        };
      }
      return out;
    }

    if (kind === 'referee-events') {
      const events = readJson<JsonObject[]>(this.storage, REFEREE_EVENTS_KEY, []);
      if (!Array.isArray(events)) return out;
      for (const event of events) {
        if (!event || typeof event.id !== 'string') continue;
        const stamp = stamps[event.id];
        const updatedAt = typeof event.updatedAt === 'string' ? event.updatedAt : stamp?.updatedAt;
        out[event.id] = {
          ...event,
          id: event.id,
          updatedAt: updatedAt ?? EPOCH,
          deviceId: stamp?.deviceId ?? meta.deviceId,
          ...(typeof event.deletedAt === 'string' && event.deletedAt
            ? { deletedAt: event.deletedAt }
            : {}),
        };
      }
      return out;
    }

    if (kind === 'chats') {
      const threads = readJson<JsonObject[]>(this.storage, CHATS_KEY, []);
      if (!Array.isArray(threads)) return out;
      for (const thread of threads) {
        if (!thread || typeof thread.id !== 'string') continue;
        const stamp = stamps[thread.id];
        out[thread.id] = {
          ...thread,
          id: thread.id,
          updatedAt:
            typeof thread.updatedAt === 'string' ? thread.updatedAt : (stamp?.updatedAt ?? EPOCH),
          deviceId: stamp?.deviceId ?? meta.deviceId,
        };
      }
      return out;
    }

    const gear = readJson<StoredGear[]>(this.storage, GEAR_KEY, []);
    if (!Array.isArray(gear)) return out;
    for (const item of gear) {
      if (!item || typeof item.id !== 'string') continue;
      const stamp = stamps[item.id];
      out[item.id] = {
        ...item,
        id: item.id,
        updatedAt: item.updatedAt ?? stamp?.updatedAt ?? EPOCH,
        deviceId: stamp?.deviceId ?? meta.deviceId,
      };
    }
    return out;
  }

  async dirty(kind: SyncDocKind): Promise<Record<string, SyncRecord>> {
    const meta = this.meta();
    const ids = new Set(meta.dirty[kind] ?? []);
    if (ids.size === 0) return {};
    const records = this.buildRecords(kind, meta);
    const out: Record<string, SyncRecord> = {};
    for (const id of ids) {
      const record = records[id];
      if (record) out[id] = record;
    }
    return out;
  }

  async apply(kind: SyncDocKind, records: SyncRecord[]): Promise<void> {
    if (records.length === 0) return;
    if (kind === 'activities') this.applyActivities(records);
    else if (kind === 'plans') this.applyPlans(records);
    else if (kind === 'profile') this.applyProfile(records);
    else if (kind === 'race-types') this.applyRaceTypes(records);
    else if (kind === 'gear') this.applyGear(records);
    else if (kind === 'settings') this.applySettings(records);
    else if (kind === 'tags') this.applyTags(records);
    else if (kind === 'race-shortcuts') this.applyRaceShortcuts(records);
    else if (kind === 'gym') this.applyGym(records);
    else if (kind === 'referee-events') this.applyRefereeEvents(records);
    else if (kind === 'chats') this.applyChats(records);

    const meta = this.meta();
    const stamps = { ...(meta.stamps[kind] ?? {}) };
    const hashes = { ...(meta.hashes[kind] ?? {}) };
    const tombstones = { ...(meta.tombstones[kind] ?? {}) };
    const dirty = new Set(meta.dirty[kind] ?? []);
    for (const record of records) {
      stamps[record.id] = { updatedAt: record.updatedAt, deviceId: record.deviceId };
      hashes[record.id] = hashRecord(record);
      dirty.delete(record.id);
      if (record.deletedAt) {
        tombstones[record.id] = { updatedAt: record.updatedAt, deviceId: record.deviceId };
      } else {
        delete tombstones[record.id];
      }
    }
    meta.stamps[kind] = stamps;
    meta.hashes[kind] = hashes;
    meta.tombstones[kind] = tombstones;
    meta.dirty[kind] = [...dirty];
    this.saveMeta(meta);
  }

  private applyActivities(records: SyncRecord[]): void {
    const list = readJson<StoredActivity[]>(this.storage, ACTIVITIES_KEY, []);
    const current = Array.isArray(list) ? [...list] : [];
    for (const record of records) {
      const { deviceId: _deviceId, ...activity } = record;
      const index = current.findIndex((item) => item.id === record.id);
      if (index >= 0) current[index] = activity;
      else current.unshift(activity);
    }
    writeJson(this.storage, ACTIVITIES_KEY, current);
  }

  private applyPlans(records: SyncRecord[]): void {
    const data = readJson<StoredPlanData>(this.storage, PLANS_KEY, { plans: [], sessions: [] });
    const plans = Array.isArray(data.plans) ? [...data.plans] : [];
    let sessions = Array.isArray(data.sessions) ? [...data.sessions] : [];
    for (const record of records) {
      const { deviceId: _deviceId, sessions: recordSessions, ...plan } = record;
      const planIndex = plans.findIndex((item) => item.id === record.id);
      if (planIndex >= 0) plans[planIndex] = plan as StoredPlan;
      else plans.push(plan as StoredPlan);
      if (Array.isArray(recordSessions)) {
        sessions = [
          ...sessions.filter((session) => session.planId !== record.id),
          ...(recordSessions as StoredPlanSession[]),
        ];
      }
    }
    writeJson(this.storage, PLANS_KEY, { plans, sessions });
  }

  private applyProfile(records: SyncRecord[]): void {
    const record = records.find((item) => item.id === 'self');
    if (!record || record.deletedAt) return;
    const { id: _id, deviceId: _deviceId, deletedAt: _deletedAt, ...profile } = record;
    writeJson(this.storage, PROFILE_KEY, profile);
  }

  private applyRaceTypes(records: SyncRecord[]): void {
    const state = readJson<RaceTypeState>(this.storage, RACE_TYPES_KEY, {});
    const next: RaceTypeState = state && typeof state === 'object' ? { ...state } : {};
    for (const record of records) {
      const sport = typeof record.sport === 'string' ? record.sport : '';
      const key = typeof record.key === 'string' ? record.key : '';
      if (!sport || !key) continue;
      const entry = next[sport] ?? {};
      const manualOrder = Array.isArray(entry.manualOrder) ? [...entry.manualOrder] : [];
      const stats = { ...(entry.stats ?? {}) };

      if (typeof record.manualOrder === 'number' && Number.isFinite(record.manualOrder)) {
        const existing = manualOrder.indexOf(key);
        if (existing >= 0) manualOrder.splice(existing, 1);
        const at = Math.max(0, Math.min(Math.floor(record.manualOrder), manualOrder.length));
        manualOrder.splice(at, 0, key);
      }
      if (typeof record.useCount === 'number' || typeof record.lastUsedAt === 'string') {
        stats[key] = {
          useCount:
            typeof record.useCount === 'number'
              ? record.useCount
              : (stats[key]?.useCount ?? 0),
          ...(typeof record.lastUsedAt === 'string'
            ? { lastUsedAt: record.lastUsedAt }
            : stats[key]?.lastUsedAt
              ? { lastUsedAt: stats[key]!.lastUsedAt }
              : {}),
        };
      }
      next[sport] = {
        ...entry,
        ...(manualOrder.length > 0 ? { manualOrder } : {}),
        ...(Object.keys(stats).length > 0 ? { stats } : {}),
      };
    }
    writeJson(this.storage, RACE_TYPES_KEY, next);
  }

  private applyGear(records: SyncRecord[]): void {
    const gear = readJson<StoredGear[]>(this.storage, GEAR_KEY, []);
    const current = Array.isArray(gear) ? [...gear] : [];
    for (const record of records) {
      const { deviceId: _deviceId, ...item } = record;
      const index = current.findIndex((entry) => entry.id === record.id);
      if (index >= 0) current[index] = item as StoredGear;
      else current.push(item as StoredGear);
    }
    writeJson(this.storage, GEAR_KEY, current);
  }

  private applySettings(records: SyncRecord[]): void {
    for (const record of records) {
      if (record.deletedAt) continue;
      if (record.id === 'coach') {
        const settings =
          record.settings && typeof record.settings === 'object' && !Array.isArray(record.settings)
            ? (record.settings as JsonObject)
            : {};
        const current = readJson<JsonObject | null>(this.storage, COACH_KEY, null);
        const apiKey =
          current && typeof current.apiKey === 'string' && current.apiKey ? current.apiKey : undefined;
        const { apiKey: _ignored, ...safeSettings } = settings;
        writeJson(this.storage, COACH_KEY, {
          ...safeSettings,
          ...(apiKey ? { apiKey } : {}),
        });
      } else if (record.id === 'appearance') {
        if (record.theme === 'system' || record.theme === 'light' || record.theme === 'dark') {
          writeRaw(this.storage, THEME_KEY, record.theme);
        }
        if (record.language === 'zh' || record.language === 'en') {
          writeRaw(this.storage, LANGUAGE_KEY, record.language);
        }
      } else if (record.id === 'preferences') {
        if (typeof record.showImprovement === 'boolean') {
          writeRaw(this.storage, SHOW_IMPROVEMENT_KEY, record.showImprovement ? '1' : '0');
        }
      }
    }
  }

  private applyTags(records: SyncRecord[]): void {
    const record = records.find((item) => item.id === 'manual');
    if (!record || record.deletedAt) return;
    const tags = Array.isArray(record.tags) ? record.tags : [];
    writeJson(this.storage, RECORD_TAGS_KEY, tags);
  }

  private applyRaceShortcuts(records: SyncRecord[]): void {
    const record = records.find((item) => item.id === 'shortcuts');
    if (!record || record.deletedAt) return;
    const value = record.value;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      writeJson(this.storage, RACE_SHORTCUTS_KEY, value);
    }
  }

  private applyGym(records: SyncRecord[]): void {
    for (const record of records) {
      if (record.deletedAt) continue;
      if (record.id === 'custom-exercises' && Array.isArray(record.value)) {
        writeJson(this.storage, GYM_CUSTOM_KEY, record.value);
      } else if (
        record.id === 'exercise-order' &&
        record.value &&
        typeof record.value === 'object' &&
        !Array.isArray(record.value)
      ) {
        writeJson(this.storage, GYM_ORDER_KEY, record.value);
      }
    }
  }

  private applyRefereeEvents(records: SyncRecord[]): void {
    const stored = readJson<JsonObject[]>(this.storage, REFEREE_EVENTS_KEY, []);
    const current = Array.isArray(stored) ? [...stored] : [];
    for (const record of records) {
      const { deviceId: _deviceId, ...event } = record;
      const index = current.findIndex((entry) => entry.id === record.id);
      if (index >= 0) current[index] = event;
      else current.push(event);
    }
    writeJson(this.storage, REFEREE_EVENTS_KEY, current);
  }

  private applyChats(records: SyncRecord[]): void {
    const stored = readJson<JsonObject[]>(this.storage, CHATS_KEY, []);
    let current = Array.isArray(stored) ? [...stored] : [];
    for (const record of records) {
      if (record.deletedAt) {
        current = current.filter((thread) => thread.id !== record.id);
        continue;
      }
      const { deviceId: _deviceId, deletedAt: _deletedAt, ...thread } = record;
      const index = current.findIndex((entry) => entry.id === record.id);
      if (index >= 0) current[index] = thread;
      else current.unshift(thread);
    }
    writeJson(this.storage, CHATS_KEY, current);
  }

  async clearDirty(kind: SyncDocKind, ids: string[]): Promise<void> {
    const meta = this.meta();
    const drop = new Set(ids);
    meta.dirty[kind] = (meta.dirty[kind] ?? []).filter((id) => !drop.has(id));
    this.saveMeta(meta);
  }

  async conflict(local: SyncRecord, remote: SyncRecord): Promise<void> {
    const meta = this.meta();
    meta.conflicts = [
      ...meta.conflicts.slice(-49),
      { local, remote, at: new Date().toISOString() },
    ];
    this.saveMeta(meta);
  }

  async readState(key: string): Promise<string | null> {
    return this.meta().state[key] ?? null;
  }

  async writeState(key: string, value: string | null): Promise<void> {
    const meta = this.meta();
    if (value === null) delete meta.state[key];
    else meta.state[key] = value;
    this.saveMeta(meta);
  }

  /**
   * Compares every kind against its last seen content hash and marks changed
   * records dirty with a fresh timestamp and this device's id. Returns how many
   * records changed.
   */
  async detectChanges(nowIso: string = new Date().toISOString()): Promise<number> {
    const meta = this.meta();
    let changed = 0;
    const tombstoneKinds: SyncDocKind[] = ['chats', 'gear'];
    for (const kind of SYNC_DOC_KINDS) {
      const active = this.buildActiveRecords(kind, meta);
      const previous = meta.hashes[kind] ?? {};
      const nextHashes: Record<string, string> = {};
      const stamps = { ...(meta.stamps[kind] ?? {}) };
      const tombstones = { ...(meta.tombstones[kind] ?? {}) };
      const dirty = new Set(meta.dirty[kind] ?? []);

      for (const [id, record] of Object.entries(active)) {
        const hash = hashRecord(record);
        nextHashes[id] = hash;
        if (tombstones[id]) {
          // The record reappeared locally after a delete: revive it.
          delete tombstones[id];
          stamps[id] = { updatedAt: nowIso, deviceId: meta.deviceId };
          dirty.add(id);
          changed += 1;
        } else if (previous[id] !== hash) {
          stamps[id] = { updatedAt: nowIso, deviceId: meta.deviceId };
          dirty.add(id);
          changed += 1;
        }
      }

      for (const [id, info] of Object.entries(tombstones)) {
        if (!active[id]) {
          nextHashes[id] = hashRecord({
            id,
            updatedAt: info.updatedAt,
            deviceId: info.deviceId,
            deletedAt: info.updatedAt,
          });
        }
      }

      if (tombstoneKinds.includes(kind)) {
        for (const id of Object.keys(previous)) {
          if (active[id] || tombstones[id]) continue;
          tombstones[id] = { updatedAt: nowIso, deviceId: meta.deviceId };
          stamps[id] = { updatedAt: nowIso, deviceId: meta.deviceId };
          dirty.add(id);
          nextHashes[id] = hashRecord({
            id,
            updatedAt: nowIso,
            deviceId: meta.deviceId,
            deletedAt: nowIso,
          });
          changed += 1;
        }
      }

      meta.hashes[kind] = nextHashes;
      meta.stamps[kind] = stamps;
      meta.tombstones[kind] = tombstones;
      meta.dirty[kind] = [...dirty];
    }
    this.saveMeta(meta);
    return changed;
  }

  /** Drops remembered remote sha values so the next sync compares everything again. */
  resetCursor(): void {
    const meta = this.meta();
    for (const key of Object.keys(meta.state)) {
      if (key.startsWith('github.docSha:') || key === 'github.lastPullAt' || key === 'github.lastPushAt') {
        delete meta.state[key];
      }
    }
    this.saveMeta(meta);
  }

  counts(): { activities: number; plans: number; sessions: number; profile: number; gear: number } {
    const activities = Object.values(
      Object.fromEntries(
        (readJson<StoredActivity[]>(this.storage, ACTIVITIES_KEY, []) || [])
          .filter((item) => item && item.id && !item.deletedAt)
          .map((item) => [item.id, item]),
      ),
    ).length;
    const planData = readJson<StoredPlanData>(this.storage, PLANS_KEY, { plans: [], sessions: [] });
    const plans = (planData.plans ?? []).filter((plan) => plan && !plan.deletedAt);
    const planIds = new Set(plans.map((plan) => plan.id));
    const sessions = (planData.sessions ?? []).filter((session) => planIds.has(session.planId));
    const profile = readJson<StoredProfile | null>(this.storage, PROFILE_KEY, null);
    const gear = (readJson<StoredGear[]>(this.storage, GEAR_KEY, []) ?? []).filter(
      (item) => item && !item.deletedAt,
    );
    return {
      activities,
      plans: plans.length,
      sessions: sessions.length,
      profile: profile && typeof profile === 'object' ? 1 : 0,
      gear: gear.length,
    };
  }
}
