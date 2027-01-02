import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addRaceShortcut,
  allRaceShortcuts,
  raceShortcutsFor,
  recordRaceShortcut,
  refereeDivisionShortcutGroups,
  removeRaceShortcut,
  renameRaceShortcut,
  saveRefereeDivisionSettings,
  saveRefereeDivisionShortcut,
  toggleRaceShortcutPin,
} from '../../src/core/dev/raceShortcuts';
import { loadSavedActivities } from '../../src/core/dev/savedActivities';
import { loadRefereeEvents, saveRefereeEvent } from '../../src/core/refereeEvents/store';
import type { Activity } from '../../src/core/models/activity';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

describe('race shortcuts', () => {
  it('adds manually created entries without duplicating names', () => {
    addRaceShortcut('running', 'events', ' 海湾半马 ');
    addRaceShortcut('running', 'venues', '滨江步道');
    addRaceShortcut('running', 'events', '海湾半马');
    const shortcuts = raceShortcutsFor('running');
    expect(shortcuts.events.map((entry) => entry.name)).toEqual(['海湾半马']);
    expect(shortcuts.venues.map((entry) => entry.name)).toEqual(['滨江步道']);
  });

  it('renames an entry and keeps its pin', () => {
    addRaceShortcut('running', 'events', '海湾半马');
    toggleRaceShortcutPin('running', 'events', '海湾半马');
    renameRaceShortcut('running', 'events', '海湾半马', '海湾半程马拉松');
    const events = raceShortcutsFor('running').events;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ name: '海湾半程马拉松', pinned: true });
  });

  it('merges into an existing entry when renaming to a duplicate name', () => {
    addRaceShortcut('running', 'events', '旧比赛');
    addRaceShortcut('running', 'events', '新比赛');
    toggleRaceShortcutPin('running', 'events', '旧比赛');
    renameRaceShortcut('running', 'events', '旧比赛', '新比赛');
    const events = raceShortcutsFor('running').events;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ name: '新比赛', pinned: true });
  });

  it('removes an entry and omits empty sports from the overview list', () => {
    addRaceShortcut('football', 'venues', '城东体育中心');
    expect(allRaceShortcuts()).toHaveLength(1);
    removeRaceShortcut('football', 'venues', '城东体育中心');
    expect(raceShortcutsFor('football').venues).toEqual([]);
    expect(allRaceShortcuts()).toEqual([]);
  });

  it('stores teams from records and keeps them when adding other entries', () => {
    recordRaceShortcut('referee', {
      eventName: '城东联赛',
      venue: '城东体育中心',
      teams: [' 城东 FC ', '北岸', ''],
      subEvent: ' 甲超 ',
    });
    recordRaceShortcut('referee', { teams: ['城东 FC'], subEvent: '甲超' });
    addRaceShortcut('referee', 'venues', '滨江球场');
    expect(raceShortcutsFor('referee').teams.map((entry) => entry.name).sort()).toEqual([
      '北岸',
      '城东 FC',
    ]);
    expect(raceShortcutsFor('referee').subEvents.map((entry) => entry.name)).toEqual(['甲超']);
    expect(refereeDivisionShortcutGroups([], []).map(({ eventName, entries }) => [eventName, entries.map(({ name }) => name)]))
      .toEqual([['城东联赛', ['甲超']]]);
    expect(allRaceShortcuts()).toHaveLength(1);
    toggleRaceShortcutPin('referee', 'teams', '北岸');
    expect(raceShortcutsFor('referee').teams[0]).toMatchObject({ name: '北岸', pinned: true });
  });

  it('syncs renamed event, venue and team shortcuts to saved records and events', () => {
    localStorage.setItem(
      'boji.activities.v1',
      JSON.stringify([
        {
          id: 'a1',
          kind: 'race',
          sport: 'referee',
          title: '旧赛事 - 甲超',
          race: { eventName: '旧赛事', importance: 1 },
          locationName: '旧球场',
          sportData: {
            sport: 'referee',
            data: { homeTeam: '城东 FC', awayTeam: '北岸', subEvent: '甲超' },
          },
          updatedAt: 't0',
        },
        {
          id: 'a2',
          kind: 'race',
          sport: 'football',
          title: '旧赛事',
          race: { eventName: '旧赛事', importance: 1 },
          sportData: { sport: 'football', data: {} },
          updatedAt: 't0',
        },
      ]),
    );
    localStorage.setItem(
      'boji.refereeEvents.v1',
      JSON.stringify([
        {
          id: 'e1',
          name: '旧赛事',
          format: '8v8',
          fees: {},
          activityIds: ['a1'],
          createdAt: 't0',
          updatedAt: 't0',
          schemaVersion: 1,
        },
      ]),
    );
    addRaceShortcut('referee', 'events', '旧赛事');
    addRaceShortcut('referee', 'venues', '旧球场');
    addRaceShortcut('referee', 'teams', '城东 FC');

    renameRaceShortcut('referee', 'events', '旧赛事', '新赛事');
    renameRaceShortcut('referee', 'venues', '旧球场', '新球场');
    renameRaceShortcut('referee', 'teams', '城东 FC', '城东联队');
    const [group] = refereeDivisionShortcutGroups(loadRefereeEvents(), loadSavedActivities());
    expect(saveRefereeDivisionSettings(group, '乙超', { previousName: '甲超' })).toBe(true);

    const activities = JSON.parse(localStorage.getItem('boji.activities.v1') ?? '[]') as Array<{
      id: string;
      title?: string;
      race?: { eventName: string };
      locationName?: string;
      sportData: { data: Record<string, unknown> };
    }>;
    const referee = activities.find((activity) => activity.id === 'a1')!;
    const football = activities.find((activity) => activity.id === 'a2')!;
    expect(referee.title).toBe('新赛事 - 乙超');
    expect(referee.race?.eventName).toBe('新赛事');
    expect(referee.locationName).toBe('新球场');
    expect(referee.sportData.data).toMatchObject({
      homeTeam: '城东联队',
      awayTeam: '北岸',
      subEvent: '乙超',
    });
    expect(football.title).toBe('旧赛事');
    const events = JSON.parse(localStorage.getItem('boji.refereeEvents.v1') ?? '[]') as Array<{
      name: string;
    }>;
    expect(events[0].name).toBe('新赛事');
  });

  it('isolates same-name divisions and recovers only divisions with a known owner', () => {
    const first = saveRefereeEvent({ name: '十二码元旦', format: '8v8', fees: {}, activityIds: ['a'], divisions: [{ name: 'U9 30min', matchFirstHalfSec: 1800 }] });
    const second = saveRefereeEvent({ name: '西湖联赛', format: '8v8', fees: {}, activityIds: ['b'], divisions: [{ name: 'U9 30min', matchFirstHalfSec: 900 }] });
    const records = [
      { id: 'a', race: { eventName: '旧名' }, sportData: { sport: 'referee', data: { subEvent: 'U9 50min' } } },
      { id: 'b', race: { eventName: '十二码元旦' }, sportData: { sport: 'referee', data: { subEvent: 'U9 30min' } } },
      { id: 'c', race: { eventName: '自填赛事' }, sportData: { sport: 'referee', data: { subEvent: '甲组' } } },
    ].map((activity) => ({ ...activity, kind: 'race', sport: 'referee', createdAt: '2027-01-02' })) as Activity[];
    localStorage.setItem('boji.activities.v1', JSON.stringify(records));
    addRaceShortcut('referee', 'subEvents', '无归属旧分项');
    const names = () => Object.fromEntries(refereeDivisionShortcutGroups(loadRefereeEvents(), loadSavedActivities())
      .map(({ eventName, entries }) => [eventName, entries.map(({ name }) => name).sort()]));
    expect(names()).toEqual({ 十二码元旦: ['U9 30min', 'U9 50min'], 西湖联赛: ['U9 30min'], 自填赛事: ['甲组'] });

    const group = refereeDivisionShortcutGroups(loadRefereeEvents(), loadSavedActivities()).find(({ eventId }) => eventId === first.id)!;
    expect(saveRefereeDivisionSettings(group, '改名分项', { previousName: 'U9 30min' })).toBe(true);
    saveRefereeDivisionShortcut(group, 'U9 50min', { hidden: true });
    expect(names()).toEqual({ 十二码元旦: ['改名分项'], 西湖联赛: ['U9 30min'], 自填赛事: ['甲组'] });
    expect(loadRefereeEvents().find(({ id }) => id === first.id)?.divisions).toEqual([{ name: '改名分项', matchFirstHalfSec: 1800 }]);
    expect(loadRefereeEvents().find(({ id }) => id === second.id)?.divisions).toEqual([{ name: 'U9 30min', matchFirstHalfSec: 900 }]);
    expect(loadSavedActivities().find(({ id }) => id === 'b')?.sportData.data).toMatchObject({ subEvent: 'U9 30min' });
    expect(loadSavedActivities().find(({ id }) => id === 'a')?.sportData.data).toMatchObject({ subEvent: 'U9 50min' });
  });

  it('registers a managed division with the right event before there are any match records', () => {
    const existingDivision = { name: 'U9', format: '5v5' as const, matchFirstHalfSec: 1800, fees: { single: 80 } };
    const target = saveRefereeEvent({ name: '十二码元旦', format: '8v8', fees: {}, activityIds: [], divisions: [existingDivision] });
    const other = saveRefereeEvent({ name: '西湖联赛', format: '11v11', fees: {}, activityIds: [] });
    const group = refereeDivisionShortcutGroups(loadRefereeEvents(), []).find(({ eventId }) => eventId === target.id)!;

    const initialSettings = { format: '11v11' as const, matchFirstHalfSec: 1800, matchSecondHalfSec: 0, fees: { main: 100 } };
    expect(saveRefereeDivisionSettings(group, ' U11 ', { settings: initialSettings })).toBe(true);
    const saved = loadRefereeEvents().find(({ id }) => id === target.id)!;
    expect(saved.divisions).toEqual([existingDivision, { name: 'U11', ...initialSettings }]);
    expect(loadRefereeEvents().find(({ id }) => id === other.id)?.divisions).toBeUndefined();
    expect(loadSavedActivities()).toEqual([]);

    const configuredDivision = { name: 'U11', format: '11v11' as const, matchFirstHalfSec: 1500, fees: { main: 120 } };
    saveRefereeEvent({ ...saved, divisions: [existingDivision, configuredDivision] });
    expect(saveRefereeDivisionSettings(group, 'U11')).toBe(false);
    expect(loadRefereeEvents().find(({ id }) => id === target.id)?.divisions).toEqual([existingDivision, configuredDivision]);

    expect(saveRefereeDivisionSettings(group, 'U11', {
      previousName: 'U11',
      settings: { matchSecondHalfSec: 0, fees: { main: 0 } },
    })).toBe(true);
    expect(loadRefereeEvents().find(({ id }) => id === target.id)?.divisions).toEqual([
      existingDivision,
      { name: 'U11', matchSecondHalfSec: 0, fees: { main: 0 } },
    ]);
  });

  it('creates one empty event when adding a division to an event name shortcut', () => {
    addRaceShortcut('referee', 'events', '十二码元旦');
    const [group] = refereeDivisionShortcutGroups([], []);
    saveRefereeDivisionShortcut(group, 'U9 30min');
    const [oldGroup] = refereeDivisionShortcutGroups([], []);

    expect(saveRefereeDivisionSettings(oldGroup, 'U9 50min', {
      settings: { format: '8v8', matchFirstHalfSec: 1500, fees: { main: 80 } },
    })).toBe(true);
    expect(saveRefereeDivisionSettings(oldGroup, 'U9 50min')).toBe(false);

    const events = loadRefereeEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      name: '十二码元旦',
      activityIds: [],
      divisions: [
        { name: 'U9 30min' },
        { name: 'U9 50min', format: '8v8', matchFirstHalfSec: 1500, fees: { main: 80 } },
      ],
    });
  });
});
