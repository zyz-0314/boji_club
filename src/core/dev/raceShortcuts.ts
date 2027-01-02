import type { SportType } from '@/core/models';
import type { Activity } from '../models/activity';
import { refereeDivisionsForEvent, refereeMatchDisplay } from '../refereeEvents/calc';
import type { RefereeEvent, RefereeEventDivision, RefereeMatchDefaults } from '../refereeEvents/types';
import {
  loadRefereeEvents,
  renameRefereeEvents,
  saveRefereeEvent,
  saveRefereeEventDivisions,
} from '../refereeEvents/store';
import {
  allActivities,
  renameSavedEventActivities,
  renameSavedRefereeDivisionActivities,
  renameSavedTeamActivities,
  renameSavedVenueActivities,
} from './savedActivities';

export interface RaceShortcutEntry {
  name: string;
  lastUsedAt: string;
  pinned: boolean;
  eventKey?: string;
  hidden?: boolean;
}

export interface RefereeDivisionGroup {
  key: string;
  eventId?: string;
  eventName: string;
  activityIds: Set<string>;
  entries: RaceShortcutEntry[];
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

export function refereeDivisionEventKey(eventName: string, eventId?: string): string {
  return eventId ? `id:${eventId}` : `name:${eventName.trim()}`;
}

export function refereeDivisionShortcutGroups(events: RefereeEvent[], activities: Activity[]): RefereeDivisionGroup[] {
  const groups = new Map<string, RefereeDivisionGroup>();
  const eventKeyByActivity = new Map<string, string>();
  const eventsByName = new Map<string, RefereeEvent[]>();
  const shortcuts = raceShortcutsFor('referee');

  function ensureGroup(eventName: string, eventId?: string) {
    const key = refereeDivisionEventKey(eventName, eventId);
    const existing = groups.get(key);
    if (existing) return existing;
    const group: RefereeDivisionGroup = { key, eventId, eventName, activityIds: new Set(), entries: [] };
    groups.set(key, group);
    return group;
  }

  function groupByName(name: string) {
    const matches = eventsByName.get(name);
    return ensureGroup(name, matches?.length === 1 ? matches[0].id : undefined);
  }

  for (const event of events) {
    const name = event.name.trim();
    eventsByName.set(name, [...(eventsByName.get(name) ?? []), event]);
    const group = ensureGroup(name, event.id);
    for (const id of event.activityIds) {
      if (!eventKeyByActivity.has(id)) eventKeyByActivity.set(id, group.key);
    }
    group.entries = (event.divisions ?? []).map(({ name: division }) => ({
      name: division, pinned: false, lastUsedAt: event.createdAt,
    }));
  }
  for (const entry of shortcuts.events) {
    if (!eventsByName.has(entry.name)) groupByName(entry.name);
  }
  for (const activity of activities) {
    if (activity.kind !== 'race' || activity.sport !== 'referee' || activity.deletedAt) continue;
    const linkedGroup = groups.get(eventKeyByActivity.get(activity.id) ?? '');
    const match = refereeMatchDisplay(activity, linkedGroup?.eventName);
    if (!match.eventName) continue;
    const group = linkedGroup ?? groupByName(match.eventName);
    group.activityIds.add(activity.id);
    if (!match.subEvent) continue;
    const existing = group.entries.find((entry) => entry.name === match.subEvent);
    const lastUsedAt = activity.createdAt || activity.startAt || '';
    if (!existing) group.entries.push({ name: match.subEvent, lastUsedAt, pinned: false });
    else if (lastUsedAt > existing.lastUsedAt) existing.lastUsedAt = lastUsedAt;
  }

  // Name-scoped entries can predate the creation of the matching referee event.
  for (const scoped of [false, true]) {
    for (const entry of shortcuts.subEvents) {
      const key = entry.eventKey;
      if (!key || key.startsWith('id:') !== scoped) continue;
      const group = key.startsWith('name:') ? groupByName(key.slice(5)) : groups.get(key);
      if (!group) continue;
      group.entries = group.entries.filter((item) => item.name !== entry.name);
      group.entries.push(entry);
    }
  }
  return [...groups.values()].map((group) => ({
    ...group,
    entries: sortEntries(group.entries.filter((entry) => !entry.hidden)),
  }));
}

export function saveRefereeDivisionShortcut(
  group: RefereeDivisionGroup,
  name: string,
  options: { previousName?: string; pinned?: boolean; hidden?: boolean } = {},
): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  const { previousName, hidden = false } = options;
  const store = readStore();
  const referee = store.referee ?? {};
  const entries = referee.subEvents ?? [];
  const source = group.entries.find((entry) => entry.name === (previousName ?? trimmed));
  const target = group.entries.find((entry) => entry.name === trimmed);
  const now = new Date().toISOString();
  const updated = {
    name: trimmed,
    eventKey: group.key,
    pinned: options.pinned ?? (Boolean(source?.pinned) || Boolean(target?.pinned)),
    lastUsedAt: now,
    hidden,
  };
  const renaming = previousName != null && previousName !== trimmed;
  const next = entries.filter((entry) => entry.eventKey !== group.key || (
    entry.name !== trimmed && (!renaming || entry.name !== previousName)
  ));
  if (renaming) {
    next.push({ ...updated, name: previousName, hidden: true });
    renameSavedRefereeDivisionActivities(group, previousName, trimmed);
  }
  store.referee = { ...referee, subEvents: [...next, updated] };
  writeStore(store);
}

export function refereeDivisionSettingsForEvent(
  event: RefereeEvent | undefined,
  activities: Activity[],
  group: RefereeDivisionGroup | undefined,
): RefereeEventDivision[] {
  const divisions = event ? refereeDivisionsForEvent(event, activities) : [];
  const configured = new Set(divisions.map((division) => division.name));
  const shortcuts = (group?.entries ?? [])
    .filter((entry) => (!event || entry.eventKey) && !configured.has(entry.name))
    .sort((a, b) => a.lastUsedAt.localeCompare(b.lastUsedAt))
    .map(({ name }) => ({ name }));
  return [...divisions, ...shortcuts];
}

export function saveRefereeDivisionSettings(
  group: RefereeDivisionGroup,
  name: string,
  options: { previousName?: string; settings?: Partial<RefereeMatchDefaults> } = {},
): boolean {
  const trimmed = name.trim();
  if (!trimmed || !group.eventName.trim()) return false;
  const events = loadRefereeEvents();
  const matches = events.filter((event) => event.name.trim() === group.eventName);
  let event = group.eventId ? events.find((entry) => entry.id === group.eventId) : matches[0];
  if (group.eventId ? !event : matches.length > 1) return false;

  const activities = allActivities();
  const eventKey = refereeDivisionEventKey(group.eventName, event?.id);
  const latestGroup = refereeDivisionShortcutGroups(events, activities).find((entry) => entry.key === eventKey);
  if (!latestGroup) return false;
  const divisions = refereeDivisionSettingsForEvent(event, activities, latestGroup);
  const { previousName, settings } = options;
  if (trimmed !== previousName && latestGroup.entries.some((entry) => entry.name === trimmed)) return false;
  if (trimmed !== previousName && divisions.some((division) => division.name === trimmed)) return false;

  const index = divisions.findIndex((division) => division.name === previousName);
  if (previousName && index < 0 && !latestGroup.entries.some((entry) => entry.name === previousName)) return false;
  const division = { ...(settings ?? divisions[index]), name: trimmed };
  if (index < 0) divisions.push(division);
  else divisions[index] = division;

  if (event) {
    const configured = event.divisions ?? [];
    const updated = configured.some((entry) => entry.name === previousName)
      ? configured.map((entry) => entry.name === previousName ? division : entry)
      : divisions;
    saveRefereeEventDivisions(event.id, updated);
  } else {
    event = saveRefereeEvent({
      name: group.eventName,
      format: '11v11',
      fees: {},
      activityIds: [],
      divisions,
    });
  }
  saveRefereeDivisionShortcut({
    ...latestGroup,
    eventId: event.id,
    key: refereeDivisionEventKey(event.name, event.id),
  }, trimmed, { previousName });
  return true;
}

function upsertEntry(entries: RaceShortcutEntry[], name: string, now: string, eventKey?: string) {
  const trimmed = name.trim();
  if (!trimmed) return entries;
  const matches = (entry: RaceShortcutEntry) => entry.name === trimmed && entry.eventKey === eventKey;
  if (entries.some(matches)) {
    return entries.map((entry) =>
      matches(entry) ? { ...entry, lastUsedAt: now, ...(eventKey ? { hidden: false } : {}) } : entry,
    );
  }
  return [...entries, { name: trimmed, lastUsedAt: now, pinned: false, ...(eventKey ? { eventKey } : {}) }];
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
  if (!trimmed || trimmed === oldName || field === 'subEvents') return;
  const store = readStore();
  const sportStore = store[sport] ?? {};
  const list = sportStore[field] ?? [];
  const source = list.find((entry) => entry.name === oldName);
  if (!source && !(sport === 'referee' && field === 'events')) return;
  const target = list.find((entry) => entry.name === trimmed);
  const next = source && target
    ? list
        .filter((entry) => entry.name !== oldName)
        .map((entry) =>
          entry === target ? { ...entry, pinned: entry.pinned || source.pinned } : entry,
        )
    : list.map((entry) => (entry === source ? { ...entry, name: trimmed } : entry));
  store[sport] = { ...sportStore, [field]: next };
  if (field === 'events') {
    renameSavedEventActivities(sport, oldName, trimmed);
    if (sport === 'referee') {
      renameRefereeEvents(oldName, trimmed);
      const from = refereeDivisionEventKey(oldName);
      const to = refereeDivisionEventKey(trimmed);
      const divisions = new Map<string, RaceShortcutEntry>();
      for (const entry of sportStore.subEvents ?? []) {
        const moved = entry.eventKey === from ? { ...entry, eventKey: to } : entry;
        const key = JSON.stringify([moved.eventKey, moved.name]);
        const existing = divisions.get(key);
        if (!existing || moved.lastUsedAt >= existing.lastUsedAt) divisions.set(key, moved);
      }
      store.referee = { ...store.referee, subEvents: [...divisions.values()] };
    }
  } else if (field === 'venues') {
    renameSavedVenueActivities(sport, oldName, trimmed);
  } else if (field === 'teams') {
    renameSavedTeamActivities(sport, oldName, trimmed);
  }
  writeStore(store);
}

export function recordRaceShortcut(
  sport: SportType,
  values: {
    eventName?: string;
    eventId?: string;
    venue?: string;
    matchTime?: string;
    teams?: string[];
    subEvent?: string;
  },
) {
  const store = readStore();
  const sportStore = store[sport] ?? {};
  const now = new Date().toISOString();
  const divisionEventKey = sport === 'referee' && values.eventName?.trim()
    ? refereeDivisionEventKey(values.eventName, values.eventId)
    : undefined;
  const teams = (values.teams ?? []).reduce(
    (entries, team) => upsertEntry(entries, team, now),
    sportStore.teams ?? [],
  );
  store[sport] = {
    events: upsertEntry(sportStore.events ?? [], values.eventName ?? '', now),
    venues: upsertEntry(sportStore.venues ?? [], values.venue ?? '', now),
    matchTimes: upsertEntry(sportStore.matchTimes ?? [], values.matchTime ?? '', now),
    teams,
    subEvents: divisionEventKey
      ? upsertEntry(sportStore.subEvents ?? [], values.subEvent ?? '', now, divisionEventKey)
      : sportStore.subEvents ?? [],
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
