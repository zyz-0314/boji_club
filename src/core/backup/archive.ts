import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  ACTIVITIES_KEY,
  CHATS_KEY,
  COACH_KEY,
  GEAR_KEY,
  GYM_CUSTOM_KEY,
  GYM_ORDER_KEY,
  LANGUAGE_KEY,
  PLANS_KEY,
  PROFILE_KEY,
  RACE_SHORTCUTS_KEY,
  RACE_TYPES_KEY,
  RECORD_TAGS_KEY,
  REFEREE_EVENTS_KEY,
  SHOW_IMPROVEMENT_KEY,
  SYNC_TOKEN_KEY,
  THEME_KEY,
  browserStorage,
  type StorageLike,
} from '@/core/sync/localStore';

export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APP_VERSION = '0.1.0';

export type JsonRecord = Record<string, unknown>;

export interface BackupManifest {
  appVersion: string;
  schemaVersion: number;
  exportedAt: string;
  counts: {
    activities: number;
    plans: number;
    planSessions: number;
    profile: number;
    gear: number;
    raceTypes: number;
    tags: number;
    raceShortcuts: number;
    customExercises: number;
    refereeEvents: number;
    chats: number;
  };
}

export interface BackupSettings {
  coach?: JsonRecord;
  theme?: string;
  language?: string;
  showImprovement?: boolean;
}

export interface ParsedBackup {
  manifest: BackupManifest;
  activities: JsonRecord[];
  plans: { plans: JsonRecord[]; sessions: JsonRecord[] };
  profile: JsonRecord | null;
  gear: JsonRecord[];
  raceTypes: Record<string, unknown>;
  settings: BackupSettings;
  tags: JsonRecord[];
  raceShortcuts: Record<string, unknown>;
  gym: { customExercises: JsonRecord[]; exerciseOrder: Record<string, unknown> };
  refereeEvents: JsonRecord[];
  chats: JsonRecord[];
}

export type ImportMode = 'merge' | 'overwrite';

export interface ImportResult {
  activities: number;
  plans: number;
  planSessions: number;
  profile: boolean;
  gear: number;
}

export class BackupError extends Error {
  constructor(
    readonly code: 'invalid' | 'newer-version' | 'missing-manifest',
    message: string,
  ) {
    super(message);
    this.name = 'BackupError';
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

function readOptionalJson(storage: StorageLike | null, key: string): unknown {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(key);
    if (!raw) return undefined;
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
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

function writeJson(storage: StorageLike | null, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // quota or private mode
  }
}

function writeRaw(storage: StorageLike | null, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // quota or private mode
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function byId(list: unknown): JsonRecord[] {
  return Array.isArray(list) ? list.filter(isRecord) : [];
}

function recordArray(value: unknown): JsonRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

interface BackupSources {
  activities: JsonRecord[];
  plans: JsonRecord[];
  sessions: JsonRecord[];
  profile: JsonRecord | null;
  gear: JsonRecord[];
  raceTypes: Record<string, unknown>;
  settings: BackupSettings;
  tags: JsonRecord[];
  raceShortcuts: Record<string, unknown>;
  customExercises: JsonRecord[];
  exerciseOrder: Record<string, unknown>;
  refereeEvents: JsonRecord[];
  chats: JsonRecord[];
}

function safeCoachSettings(storage: StorageLike | null): JsonRecord | undefined {
  const raw = readOptionalJson(storage, COACH_KEY);
  if (!isRecord(raw)) return undefined;
  const { apiKey: _apiKey, ...safe } = raw;
  return safe;
}

function readSources(storage: StorageLike | null): BackupSources {
  const activities = byId(readJson<unknown>(storage, ACTIVITIES_KEY, []));
  const planData = readJson<{ plans?: unknown; sessions?: unknown }>(storage, PLANS_KEY, {
    plans: [],
    sessions: [],
  });
  const plans = byId(planData?.plans);
  const sessions = byId(planData?.sessions);
  const rawProfile = readOptionalJson(storage, PROFILE_KEY);
  const profile = isRecord(rawProfile) ? rawProfile : null;
  const gear = byId(readJson<unknown>(storage, GEAR_KEY, []));
  const rawRaceTypes = readOptionalJson(storage, RACE_TYPES_KEY);
  const raceTypes = isRecord(rawRaceTypes) ? rawRaceTypes : {};

  const settings: BackupSettings = {};
  const coach = safeCoachSettings(storage);
  if (coach) settings.coach = coach;
  const theme = readRaw(storage, THEME_KEY);
  if (theme === 'system' || theme === 'light' || theme === 'dark') settings.theme = theme;
  const language = readRaw(storage, LANGUAGE_KEY);
  if (language === 'zh' || language === 'en') settings.language = language;
  const improvement = readRaw(storage, SHOW_IMPROVEMENT_KEY);
  if (improvement !== null) settings.showImprovement = improvement !== '0';

  const rawTags = readOptionalJson(storage, RECORD_TAGS_KEY);
  const tags = Array.isArray(rawTags) ? rawTags : [];
  const rawShortcuts = readOptionalJson(storage, RACE_SHORTCUTS_KEY);
  const raceShortcuts = isRecord(rawShortcuts) ? rawShortcuts : {};
  const customExercises = recordArray(readOptionalJson(storage, GYM_CUSTOM_KEY));
  const rawOrder = readOptionalJson(storage, GYM_ORDER_KEY);
  const exerciseOrder = isRecord(rawOrder) ? rawOrder : {};
  const refereeEvents = byId(readJson<unknown>(storage, REFEREE_EVENTS_KEY, []));
  const chats = byId(readJson<unknown>(storage, CHATS_KEY, []));

  return {
    activities,
    plans,
    sessions,
    profile,
    gear,
    raceTypes,
    settings,
    tags,
    raceShortcuts,
    customExercises,
    exerciseOrder,
    refereeEvents,
    chats,
  };
}

export function buildManifest(sources: BackupSources, now: Date): BackupManifest {
  return {
    appVersion: BACKUP_APP_VERSION,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    counts: {
      activities: sources.activities.length,
      plans: sources.plans.length,
      planSessions: sources.sessions.length,
      profile: sources.profile ? 1 : 0,
      gear: sources.gear.length,
      raceTypes: Object.keys(sources.raceTypes).length,
      tags: sources.tags.length,
      raceShortcuts: Object.keys(sources.raceShortcuts).length,
      customExercises: sources.customExercises.length,
      refereeEvents: sources.refereeEvents.length,
      chats: sources.chats.length,
    },
  };
}

function backupReadme(manifest: BackupManifest): string {
  return [
    'Boji Club backup',
    `exportedAt: ${manifest.exportedAt}`,
    `schemaVersion: ${manifest.schemaVersion}`,
    `appVersion: ${manifest.appVersion}`,
    '',
    'Contents:',
    '- manifest.json        counts and version',
    '- activities.json      all activities (tombstones kept)',
    '- plans.json           plans and plan_sessions',
    '- profile.json         athlete profile, goals and manual records',
    '- gear.json            gear items',
    '- race-types.json      race type order and usage stats',
    '- settings.json        AI coach style and preferences (API key excluded)',
    '- tags.json            manual record tags',
    '- race-shortcuts.json  saved events, venues, teams and sub-events',
    '- gym.json             custom exercises and exercise order',
    '- referee-events.json  referee events and fees',
    '- chats.json           AI chat history',
    '- attachments/         (reserved for race photos)',
    '',
    'Secrets (AI API key, GitHub token) are never included.',
  ].join('\n');
}

export function buildBackupFiles(
  storage: StorageLike | null = browserStorage(),
  now: Date = new Date(),
): Record<string, Uint8Array> {
  const sources = readSources(storage);
  const manifest = buildManifest(sources, now);
  return {
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'activities.json': strToU8(JSON.stringify(sources.activities, null, 2)),
    'plans.json': strToU8(
      JSON.stringify({ plans: sources.plans, sessions: sources.sessions }, null, 2),
    ),
    'profile.json': strToU8(JSON.stringify(sources.profile ?? {}, null, 2)),
    'gear.json': strToU8(JSON.stringify(sources.gear, null, 2)),
    'race-types.json': strToU8(JSON.stringify(sources.raceTypes, null, 2)),
    'settings.json': strToU8(JSON.stringify(sources.settings, null, 2)),
    'tags.json': strToU8(JSON.stringify(sources.tags, null, 2)),
    'race-shortcuts.json': strToU8(JSON.stringify(sources.raceShortcuts, null, 2)),
    'gym.json': strToU8(
      JSON.stringify(
        { customExercises: sources.customExercises, exerciseOrder: sources.exerciseOrder },
        null,
        2,
      ),
    ),
    'referee-events.json': strToU8(JSON.stringify(sources.refereeEvents, null, 2)),
    'chats.json': strToU8(JSON.stringify(sources.chats, null, 2)),
    'attachments/.keep': strToU8(''),
    'README.txt': strToU8(backupReadme(manifest)),
  };
}

export function buildBackupZip(
  storage: StorageLike | null = browserStorage(),
  now: Date = new Date(),
): Uint8Array {
  return zipSync(buildBackupFiles(storage, now), { level: 6 });
}

export function backupFileName(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `boji-backup-${y}-${m}-${d}.zip`;
}

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return '';
  const text = Array.isArray(value) ? value.join(';') : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

const CSV_COLUMNS = [
  'id',
  'date',
  'startAt',
  'sport',
  'kind',
  'title',
  'durationSec',
  'distanceM',
  'avgPaceSecPerKm',
  'avgHr',
  'rpe',
  'trainingLoad',
  'feeling',
  'tags',
  'notes',
] as const;

/** Lightweight CSV of active activities for spreadsheets (UTF-8 BOM for Excel). */
export function buildActivitiesCsv(storage: StorageLike | null = browserStorage()): string {
  const activities = readSources(storage).activities.filter((item) => !item.deletedAt);
  const rows = activities.map((activity) => {
    const metrics = isRecord(activity.metrics) ? activity.metrics : {};
    const startAt = typeof activity.startAt === 'string' ? activity.startAt : '';
    return [
      activity.id,
      startAt.slice(0, 10),
      startAt,
      activity.sport,
      activity.kind,
      activity.title,
      activity.durationSec,
      activity.distanceM,
      metrics.avgPaceSecPerKm,
      metrics.avgHr,
      activity.perceivedExertion,
      metrics.trainingLoad,
      activity.feeling,
      activity.tags,
      activity.notes,
    ]
      .map(csvCell)
      .join(',');
  });
  return `﻿${CSV_COLUMNS.join(',')}\n${rows.join('\n')}${rows.length ? '\n' : ''}`;
}

export function parseBackupZip(bytes: Uint8Array): ParsedBackup {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new BackupError('invalid', 'Not a valid zip archive');
  }
  const manifestBytes = files['manifest.json'];
  if (!manifestBytes) throw new BackupError('missing-manifest', 'manifest.json is missing');

  let manifestRaw: unknown;
  try {
    manifestRaw = JSON.parse(strFromU8(manifestBytes));
  } catch {
    throw new BackupError('missing-manifest', 'manifest.json is not valid JSON');
  }
  if (!isRecord(manifestRaw) || typeof manifestRaw.schemaVersion !== 'number') {
    throw new BackupError('missing-manifest', 'manifest.json has no schemaVersion');
  }
  if (manifestRaw.schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new BackupError('newer-version', 'Backup was written by a newer app version');
  }

  const parseFile = (name: string): unknown => {
    const data = files[name];
    if (!data) return undefined;
    try {
      return JSON.parse(strFromU8(data));
    } catch {
      throw new BackupError('invalid', `${name} is not valid JSON`);
    }
  };

  const activitiesRaw = parseFile('activities.json');
  const plansRaw = parseFile('plans.json');
  const profileRaw = parseFile('profile.json');
  const gearRaw = parseFile('gear.json');
  const raceTypesRaw = parseFile('race-types.json');
  const settingsRaw = parseFile('settings.json');
  const tagsRaw = parseFile('tags.json');
  const shortcutsRaw = parseFile('race-shortcuts.json');
  const gymRaw = parseFile('gym.json');
  const refereeEventsRaw = parseFile('referee-events.json');
  const chatsRaw = parseFile('chats.json');

  const rawCounts = isRecord(manifestRaw.counts) ? manifestRaw.counts : {};
  const count = (key: string) => Number(rawCounts[key]) || 0;
  const manifest: BackupManifest = {
    appVersion: typeof manifestRaw.appVersion === 'string' ? manifestRaw.appVersion : 'unknown',
    schemaVersion: manifestRaw.schemaVersion,
    exportedAt: typeof manifestRaw.exportedAt === 'string' ? manifestRaw.exportedAt : '',
    counts: {
      activities: count('activities'),
      plans: count('plans'),
      planSessions: count('planSessions'),
      profile: count('profile'),
      gear: count('gear'),
      raceTypes: count('raceTypes'),
      tags: count('tags'),
      raceShortcuts: count('raceShortcuts'),
      customExercises: count('customExercises'),
      refereeEvents: count('refereeEvents'),
      chats: count('chats'),
    },
  };

  const settings: BackupSettings = {};
  if (isRecord(settingsRaw)) {
    if (isRecord(settingsRaw.coach)) {
      const { apiKey: _apiKey, ...safe } = settingsRaw.coach;
      settings.coach = safe;
    }
    if (typeof settingsRaw.theme === 'string') settings.theme = settingsRaw.theme;
    if (typeof settingsRaw.language === 'string') settings.language = settingsRaw.language;
    if (typeof settingsRaw.showImprovement === 'boolean') {
      settings.showImprovement = settingsRaw.showImprovement;
    }
  }

  return {
    manifest,
    activities: Array.isArray(activitiesRaw) ? activitiesRaw.filter(isRecord) : [],
    plans: {
      plans: isRecord(plansRaw) ? byId(plansRaw.plans) : [],
      sessions: isRecord(plansRaw) ? byId(plansRaw.sessions) : [],
    },
    profile: isRecord(profileRaw) && Object.keys(profileRaw).length > 0 ? profileRaw : null,
    gear: Array.isArray(gearRaw) ? gearRaw.filter(isRecord) : [],
    raceTypes: isRecord(raceTypesRaw) ? raceTypesRaw : {},
    settings,
    tags: recordArray(tagsRaw),
    raceShortcuts: isRecord(shortcutsRaw) ? shortcutsRaw : {},
    gym: {
      customExercises: isRecord(gymRaw) ? recordArray(gymRaw.customExercises) : [],
      exerciseOrder: isRecord(gymRaw) && isRecord(gymRaw.exerciseOrder) ? gymRaw.exerciseOrder : {},
    },
    refereeEvents: recordArray(refereeEventsRaw),
    chats: recordArray(chatsRaw),
  };
}

function timeOf(value: unknown): number {
  return typeof value === 'string' ? Date.parse(value) || 0 : 0;
}

function mergeById(existing: JsonRecord[], incoming: JsonRecord[]): JsonRecord[] {
  const map = new Map<string, JsonRecord>();
  for (const item of existing) {
    if (typeof item.id === 'string') map.set(item.id, item);
    else map.set(`__${map.size}`, item);
  }
  for (const item of incoming) {
    if (typeof item.id !== 'string') continue;
    const current = map.get(item.id);
    if (!current || timeOf(item.updatedAt) >= timeOf(current.updatedAt)) {
      map.set(item.id, item);
    }
  }
  return [...map.values()];
}

function mergeShortcuts(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...existing };
  for (const [sport, set] of Object.entries(incoming)) {
    if (!isRecord(set)) continue;
    const current = isRecord(result[sport]) ? (result[sport] as JsonRecord) : {};
    const merged: JsonRecord = { ...current };
    for (const [field, entries] of Object.entries(set)) {
      if (!Array.isArray(entries)) continue;
      const currentEntries = Array.isArray(current[field]) ? (current[field] as JsonRecord[]) : [];
      const map = new Map<string, JsonRecord>();
      for (const entry of [...currentEntries, ...entries]) {
        if (!isRecord(entry) || typeof entry.name !== 'string') continue;
        const key = JSON.stringify([entry.eventKey, entry.name]);
        const prior = map.get(key);
        if (!prior || timeOf(entry.lastUsedAt) >= timeOf(prior.lastUsedAt)) {
          map.set(key, entry);
        }
      }
      merged[field] = [...map.values()];
    }
    result[sport] = merged;
  }
  return result;
}

function mergeTags(existing: JsonRecord[], incoming: JsonRecord[]): JsonRecord[] {
  const map = new Map<string, JsonRecord>();
  for (const tag of existing) {
    if (typeof tag.name === 'string') map.set(tag.name, tag);
  }
  for (const tag of incoming) {
    if (typeof tag.name === 'string') map.set(tag.name, tag);
  }
  return [...map.values()];
}

/** Writes a parsed backup into local storage. Returns the resulting record counts. */
export function restoreBackup(
  storage: StorageLike | null,
  backup: ParsedBackup,
  mode: ImportMode,
): ImportResult {
  const current = readSources(storage);

  let activities: JsonRecord[];
  let plans: JsonRecord[];
  let sessions: JsonRecord[];
  let gear: JsonRecord[];
  let raceTypes: Record<string, unknown>;
  let profile: JsonRecord | null = current.profile;
  let tags: JsonRecord[];
  let raceShortcuts: Record<string, unknown>;
  let customExercises: JsonRecord[];
  let exerciseOrder: Record<string, unknown>;
  let refereeEvents: JsonRecord[];
  let chats: JsonRecord[];

  if (mode === 'overwrite') {
    activities = backup.activities;
    plans = backup.plans.plans;
    sessions = backup.plans.sessions;
    gear = backup.gear;
    raceTypes = backup.raceTypes;
    profile = backup.profile;
    tags = backup.tags;
    raceShortcuts = backup.raceShortcuts;
    customExercises = backup.gym.customExercises;
    exerciseOrder = backup.gym.exerciseOrder;
    refereeEvents = backup.refereeEvents;
    chats = backup.chats;
  } else {
    activities = mergeById(current.activities, backup.activities);
    plans = mergeById(current.plans, backup.plans.plans);
    sessions = mergeById(current.sessions, backup.plans.sessions);
    gear = mergeById(current.gear, backup.gear);
    raceTypes = { ...current.raceTypes, ...backup.raceTypes };
    if (
      backup.profile &&
      (!current.profile ||
        timeOf(backup.profile.updatedAt) >= timeOf(current.profile.updatedAt))
    ) {
      profile = backup.profile;
    }
    tags = mergeTags(current.tags, backup.tags);
    raceShortcuts = mergeShortcuts(current.raceShortcuts, backup.raceShortcuts);
    customExercises = mergeById(current.customExercises, backup.gym.customExercises);
    exerciseOrder = { ...current.exerciseOrder, ...backup.gym.exerciseOrder };
    refereeEvents = mergeById(current.refereeEvents, backup.refereeEvents);
    chats = mergeById(current.chats, backup.chats);
  }

  writeJson(storage, ACTIVITIES_KEY, activities);
  writeJson(storage, PLANS_KEY, { plans, sessions });
  writeJson(storage, GEAR_KEY, gear);
  writeJson(storage, RACE_TYPES_KEY, raceTypes);
  if (profile) writeJson(storage, PROFILE_KEY, profile);
  writeJson(storage, RECORD_TAGS_KEY, tags);
  writeJson(storage, RACE_SHORTCUTS_KEY, raceShortcuts);
  writeJson(storage, GYM_CUSTOM_KEY, customExercises);
  writeJson(storage, GYM_ORDER_KEY, exerciseOrder);
  writeJson(storage, REFEREE_EVENTS_KEY, refereeEvents);
  writeJson(storage, CHATS_KEY, chats);

  if (mode === 'overwrite') {
    if (backup.settings.coach) {
      const localCoach = readJson<JsonRecord | null>(storage, COACH_KEY, null);
      const apiKey =
        isRecord(localCoach) && typeof localCoach.apiKey === 'string' && localCoach.apiKey
          ? localCoach.apiKey
          : undefined;
      writeJson(storage, COACH_KEY, {
        ...backup.settings.coach,
        ...(apiKey ? { apiKey } : {}),
      });
    }
    if (backup.settings.theme) writeRaw(storage, THEME_KEY, backup.settings.theme);
    if (backup.settings.language) writeRaw(storage, LANGUAGE_KEY, backup.settings.language);
    if (backup.settings.showImprovement !== undefined) {
      writeRaw(storage, SHOW_IMPROVEMENT_KEY, backup.settings.showImprovement ? '1' : '0');
    }
  } else {
    if (backup.settings.coach && !isRecord(readOptionalJson(storage, COACH_KEY))) {
      writeJson(storage, COACH_KEY, backup.settings.coach);
    }
    if (backup.settings.theme && readRaw(storage, THEME_KEY) === null) {
      writeRaw(storage, THEME_KEY, backup.settings.theme);
    }
    if (backup.settings.language && readRaw(storage, LANGUAGE_KEY) === null) {
      writeRaw(storage, LANGUAGE_KEY, backup.settings.language);
    }
    if (backup.settings.showImprovement !== undefined && readRaw(storage, SHOW_IMPROVEMENT_KEY) === null) {
      writeRaw(storage, SHOW_IMPROVEMENT_KEY, backup.settings.showImprovement ? '1' : '0');
    }
  }

  return {
    activities: activities.filter((item) => !item.deletedAt).length,
    plans: plans.filter((item) => !item.deletedAt).length,
    planSessions: sessions.length,
    profile: profile !== null,
    gear: gear.filter((item) => !item.deletedAt).length,
  };
}

const CLEARABLE_KEYS = [
  ACTIVITIES_KEY,
  PLANS_KEY,
  PROFILE_KEY,
  RACE_TYPES_KEY,
  GEAR_KEY,
  RECORD_TAGS_KEY,
  RACE_SHORTCUTS_KEY,
  REFEREE_EVENTS_KEY,
  GYM_CUSTOM_KEY,
  GYM_ORDER_KEY,
  CHATS_KEY,
  'boji.chat.active.v1',
  'boji.chat.attach.v1',
  'boji.chat.v1',
];

/** Clears local data. Sync connection settings stay unless the caller asks. */
export function clearLocalData(
  storage: StorageLike | null = browserStorage(),
  removeSyncToken = false,
): void {
  if (!storage) return;
  for (const key of CLEARABLE_KEYS) {
    try {
      storage.removeItem?.(key);
    } catch {
      // ignore
    }
  }
  if (removeSyncToken) {
    try {
      storage.removeItem?.(SYNC_TOKEN_KEY);
    } catch {
      // ignore
    }
  }
}
