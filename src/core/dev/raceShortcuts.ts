import type { SportType } from '@/core/models';
import { renameRefereeEventDivisions, renameRefereeEvents } from '../refereeEvents/store';
import {
  renameSavedEventActivities,
  renameSavedSubEventActivities,
  renameSavedTeamActivities,
  renameSavedVenueActivities,
} from './savedActivities';

export interface RaceShortcutEntry {
  name: string;
  lastUsedAt: string;
  pinned: boolean;
}

export interface RaceShortcutSet {
  events: RaceShortcutEntry[];
  venues: RaceShortcutEntry[];
  matchTimes: RaceShortcutEntry[];
  teams: RaceShortcutEntry[];
  subEvents: RaceShortcutEntry[];
}

export interface RaceShortcutList extends RaceShortcutSet {
  sport: SportType;
}

export type ShortcutField = 'events' | 'venues' | 'matchTimes' | 'teams' | 'subEvents';

type ShortcutStore = Partial<
  Record<SportType, Partial<Record<ShortcutField, RaceShortcutEntry[]>>>
>;

const STORAGE_KEY = 'boji.raceShortcuts.v1';

function isEntry(value: unknown): value is RaceShortcutEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.name === 'string' &&
    entry.name.length > 0 &&
    typeof entry.lastUsedAt === 'string' &&
    typeof entry.pinned === 'boolean'
  );
}

function readStore(): ShortcutStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ShortcutStore) : {};
  } catch {
    return {};
  }
}

function writeStore(store: ShortcutStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // 存储不可用时静默跳过，快捷项只是一层便利。
  }
}

function sortEntries(entries: RaceShortcutEntry[]): RaceShortcutEntry[] {
  return [...entries].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.lastUsedAt.localeCompare(a.lastUsedAt),
  );
}

function upsertEntry(entries: RaceShortcutEntry[], name: string, now: string) {
  const trimmed = name.trim();
  if (!trimmed) return entries;
  if (entries.some((entry) => entry.name === trimmed)) {
    return entries.map((entry) =>
      entry.name === trimmed ? { ...entry, lastUsedAt: now } : entry,
    );
  }
  return [...entries, { name: trimmed, lastUsedAt: now, pinned: false }];
}

export function raceShortcutsFor(sport: SportType): RaceShortcutSet {
  const sportStore = readStore()[sport] ?? {};
  const clean = (list: unknown) =>
    sortEntries(Array.isArray(list) ? list.filter(isEntry) : []);
  return {
    events: clean(sportStore.events),
    venues: clean(sportStore.venues),
    matchTimes: clean(sportStore.matchTimes),
    teams: clean(sportStore.teams),
    subEvents: clean(sportStore.subEvents),
  };
}

export function allRaceShortcuts(): RaceShortcutList[] {
  return (Object.keys(readStore()) as SportType[]).flatMap((sport) => {
    const set = raceShortcutsFor(sport);
    return set.events.length ||
      set.venues.length ||
      set.matchTimes.length ||
      set.teams.length ||
      set.subEvents.length
      ? [{ sport, ...set }]
      : [];
  });
}

export function removeRaceShortcut(sport: SportType, field: ShortcutField, name: string) {
  const store = readStore();
  const sportStore = store[sport];
  if (!sportStore) return;
  store[sport] = {
    ...sportStore,
    [field]: (sportStore[field] ?? []).filter((entry) => entry.name !== name),
  };
  writeStore(store);
}

export function addRaceShortcut(sport: SportType, field: ShortcutField, name: string) {
  const trimmed = name.trim();
  if (!trimmed) return;
  const store = readStore();
  const sportStore = store[sport] ?? {};
  store[sport] = {
    events: sportStore.events ?? [],
    venues: sportStore.venues ?? [],
    matchTimes: sportStore.matchTimes ?? [],
    teams: sportStore.teams ?? [],
    subEvents: sportStore.subEvents ?? [],
    [field]: upsertEntry(sportStore[field] ?? [], trimmed, new Date().toISOString()),
  };
  writeStore(store);
}

export function renameRaceShortcut(
  sport: SportType,
  field: ShortcutField,
  oldName: string,
  newName: string,
) {
  const trimmed = newName.trim();
  if (!trimmed || trimmed === oldName) return;
  const store = readStore();
  const sportStore = store[sport];
  if (!sportStore) return;
  const list = sportStore[field] ?? [];
  const source = list.find((entry) => entry.name === oldName);
  if (!source) return;
  const target = list.find((entry) => entry.name === trimmed);
  const next = target
    ? list
        .filter((entry) => entry.name !== oldName)
        .map((entry) =>
          entry === target ? { ...entry, pinned: entry.pinned || source.pinned } : entry,
        )
    : list.map((entry) => (entry === source ? { ...entry, name: trimmed } : entry));
  store[sport] = { ...sportStore, [field]: next };
  writeStore(store);
  if (field === 'events') {
    renameSavedEventActivities(sport, oldName, trimmed);
    if (sport === 'referee') renameRefereeEvents(oldName, trimmed);
  } else if (field === 'venues') {
    renameSavedVenueActivities(sport, oldName, trimmed);
  } else if (field === 'teams') {
    renameSavedTeamActivities(sport, oldName, trimmed);
  } else if (field === 'subEvents') {
    renameSavedSubEventActivities(sport, oldName, trimmed);
    if (sport === 'referee') renameRefereeEventDivisions(oldName, trimmed);
  }
}

export function recordRaceShortcut(
  sport: SportType,
  values: {
    eventName?: string;
    venue?: string;
    matchTime?: string;
    teams?: string[];
    subEvent?: string;
  },
) {
  const store = readStore();
  const sportStore = store[sport] ?? {};
  const now = new Date().toISOString();
  const teams = (values.teams ?? []).reduce(
    (entries, team) => upsertEntry(entries, team, now),
    sportStore.teams ?? [],
  );
  store[sport] = {
    events: upsertEntry(sportStore.events ?? [], values.eventName ?? '', now),
    venues: upsertEntry(sportStore.venues ?? [], values.venue ?? '', now),
    matchTimes: upsertEntry(sportStore.matchTimes ?? [], values.matchTime ?? '', now),
    teams,
    subEvents: upsertEntry(sportStore.subEvents ?? [], values.subEvent ?? '', now),
  };
  writeStore(store);
}

export function toggleRaceShortcutPin(
  sport: SportType,
  field: ShortcutField,
  name: string,
) {
  const store = readStore();
  const sportStore = store[sport] ?? {};
  const list = sportStore[field] ?? [];
  store[sport] = {
    ...sportStore,
    [field]: list.map((entry) =>
      entry.name === name ? { ...entry, pinned: !entry.pinned } : entry,
    ),
  };
  writeStore(store);
}
