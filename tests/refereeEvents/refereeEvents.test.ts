import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Activity, RefereeRole } from '../../src/core/models/activity';
import type { RefereeEvent } from '../../src/core/refereeEvents/types';
import { loadSavedActivities, preserveLegacyRefereeDivisions, renameLinkedEventActivities, saveActivity } from '../../src/core/dev/savedActivities';
import { refereeDivisionShortcutGroups, saveRefereeDivisionSettings } from '../../src/core/dev/raceShortcuts';
import {
  assignActivityToEvent,
  eventForActivity,
  indexRefereeEventsByActivity,
  loadRefereeEvents,
  removeRefereeEvent,
  saveRefereeEvent,
} from '../../src/core/refereeEvents/store';
import {
  eventAutoFee,
  eventEffectiveTime,
  eventEffectiveTotal,
  eventOverlapsDateRange,
  eventStats,
  eventTeamNames,
  formatEventDateRange,
  formatFeeAmount,
  isSameRefereeTeam,
  refereeDivisionsForEvent,
  refereeEventTitle,
  refereeEventsSummary,
  refereeMatchDisplay,
  refereeMatchDefaults,
  refereeMatchFeeWarning,
  refereeMatchupLabel,
  refereeTeamNames,
  sortRefereeEvents,
} from '../../src/core/refereeEvents/calc';
import {
  clearRefereeMatchDraft,
  loadRefereeMatchDraft,
  saveRefereeMatchDraft,
  type RefereeMatchDraft,
} from '../../src/core/refereeEvents/matchDraft';
import { matchSettingsInput, parseMatchSettingsInput } from '../../src/features/history/RefereeMatchSettingsFields';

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

function makeActivity(
  id: string,
  options: {
    startAt: string;
    role?: RefereeRole;
    raceType?: string;
    firstHalfSec?: number;
    secondHalfSec?: number;
    homeTeam?: string;
    awayTeam?: string;
    division?: string;
    createdAt?: string;
    sport?: Activity['sport'];
    kind?: Activity['kind'];
  },
): Activity {
  return {
    id,
    kind: options.kind ?? 'race',
    sport: options.sport ?? 'referee',
    title: id,
    startAt: options.startAt,
    durationSec: 3600,
    timezone: 'Asia/Shanghai',
    source: 'manual',
    tags: [],
    improvementAreas: [],
    gearIds: [],
    metrics: {},
    sportData: {
      sport: 'referee',
      data: {
        role: options.role,
        matchFirstHalfSec: options.firstHalfSec,
        matchSecondHalfSec: options.secondHalfSec,
        homeTeam: options.homeTeam,
        awayTeam: options.awayTeam,
        subEvent: options.division,
      },
    },
    race: { eventName: id, importance: 1 },
    raceType: options.raceType,
    createdAt: options.createdAt ?? '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    schemaVersion: 1,
  };
}

function makeEvent(overrides: Partial<RefereeEvent> = {}): RefereeEvent {
  return {
    id: 'event-1',
    name: '城东联赛',
    format: '11v11',
    fees: { main: 300, assistant: 150, fourth: 100 },
    activityIds: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    schemaVersion: 1,
    ...overrides,
  };
}

describe('referee event divisions', () => {
  it('saves explicit zero half durations and inherits them without treating them as blank', () => {
    const input = matchSettingsInput();
    const main = parseMatchSettingsInput({ ...input, firstHalf: '0', secondHalf: '20' }, '8v8');
    const division = parseMatchSettingsInput({ ...input, firstHalf: '30', secondHalf: '0' }, '8v8');
    expect(main.error).toBeUndefined();
    expect(division.error).toBeUndefined();

    saveRefereeEvent(makeEvent({
      ...main.settings,
      divisions: [{ name: 'U9', ...division.settings }, { name: 'U10' }],
    }));
    const [event] = loadRefereeEvents();
    expect(matchSettingsInput(event)).toMatchObject({ firstHalf: '0', secondHalf: '20' });
    expect(matchSettingsInput(event.divisions?.[0])).toMatchObject({ firstHalf: '30', secondHalf: '0' });
    expect(refereeMatchDefaults(event, 'U10')).toMatchObject({ matchFirstHalfSec: 1800, matchSecondHalfSec: 0 });
    expect(parseMatchSettingsInput(input, '8v8').settings).not.toHaveProperty('matchSecondHalfSec');
    expect(parseMatchSettingsInput({ ...input, secondHalf: '-0.001' }, '8v8').error).toBe('errorHalfDuration');
  });

  it('inherits blank fields from the first division and keeps explicit zero rates', () => {
    const event = makeEvent({
      format: '11v11', fees: { main: 300, single: 100 }, matchFirstHalfSec: 2700,
      divisions: [
        { name: '甲组', format: '5v5', fees: { single: 120 }, matchFirstHalfSec: 1200, matchSecondHalfSec: 1200 },
        { name: '乙组', fees: { single: 0 }, matchSecondHalfSec: 1500 },
        { name: '丙组', format: '8v8' },
      ],
    });
    expect(refereeMatchDefaults(event, '乙组')).toEqual({
      format: '5v5', fees: { single: 0, main: 300 }, matchFirstHalfSec: 1200, matchSecondHalfSec: 1500,
    });
    expect(refereeMatchDefaults(event, '丙组')).toMatchObject({ format: '8v8', fees: { main: 300 } });
    expect(refereeMatchDefaults(event).format).toBe('11v11');
    expect(refereeMatchDefaults(event, '新分项').fees.single).toBe(120);
    event.divisions![0].matchFirstHalfSec = 1800;
    expect(refereeMatchDefaults(event, '乙组').matchFirstHalfSec).toBe(1800);
    expect(refereeMatchDefaults(event, '乙组').matchSecondHalfSec).toBe(1500);
  });

  it('settles mixed formats by division and keeps matches without a division on the main event rates', () => {
    const startAt = '2026-12-10T00:00:00.000Z';
    const activities = [
      makeActivity('a', { startAt, division: '甲组', role: 'first', raceType: 'referee_5v5', firstHalfSec: 1200 }),
      makeActivity('b', { startAt, division: '乙组', role: 'assistant2', raceType: 'referee_8v8', secondHalfSec: 1800 }),
      makeActivity('c', { startAt, division: '新分项', role: 'second', raceType: 'referee_5v5' }),
      makeActivity('d', { startAt, role: 'main', raceType: 'referee_11v11' }),
    ];
    const event = makeEvent({
      activityIds: activities.map(({ id }) => id),
      divisions: [{ name: '甲组', format: '5v5', fees: { single: 90 } }, { name: '乙组', format: '8v8', fees: { assistant: 110 } }],
    });
    const fee = eventAutoFee(event, activities);
    expect(fee.groups.map(({ name, autoTotal, totalMatchSec }) => [name, autoTotal, totalMatchSec])).toEqual([
      ['甲组', 90, 1200], ['乙组', 110, 1800], ['新分项', 90, 0], [undefined, 300, 0],
    ]);
    expect(fee.autoTotal).toBe(590);
    expect(fee.unmatchedCount).toBe(0);
    expect(eventEffectiveTotal({ ...event, manualTotal: 600 }, activities)).toEqual({ total: 600, manual: true });
  });

  it('registers legacy divisions by record creation order and appends future divisions independently of match dates', () => {
    const legacy = makeEvent({ activityIds: ['a', 'b'] });
    const a = makeActivity('a', { startAt: '2026-12-14', createdAt: '2026-12-15', division: '先建' });
    const b = makeActivity('b', { startAt: '2026-12-10', createdAt: '2026-12-16', division: '后建' });
    const c = makeActivity('c', { startAt: '2026-12-01', createdAt: '2026-12-17', division: '追加' });
    expect(refereeDivisionsForEvent(legacy, [b, a]).map(({ name }) => name)).toEqual(['先建', '后建']);

    saveRefereeEvent(legacy);
    assignActivityToEvent(c.id, legacy.id, [c, b, a]);
    assignActivityToEvent(a.id, null, [c, b, a]);
    expect(loadRefereeEvents()[0].divisions).toEqual([{ name: '先建' }, { name: '后建' }, { name: '追加' }]);
  });

  it('round-trips partial settings and preserves the settings when a division is renamed', () => {
    const event = saveRefereeEvent(makeEvent({
      matchFirstHalfSec: 2400,
      divisions: [{ name: ' 甲组 ', format: '8v8', fees: { main: 0 }, matchSecondHalfSec: 1800 }, { name: '乙组' }],
    }));
    const [group] = refereeDivisionShortcutGroups([event], []);
    expect(saveRefereeDivisionSettings(group, '甲级', { previousName: '甲组' })).toBe(true);
    const loaded = loadRefereeEvents()[0];
    expect(loaded.id).toBe(event.id);
    expect(loaded.divisions).toEqual([
      { name: '甲级', format: '8v8', fees: { main: 0 }, matchSecondHalfSec: 1800 }, { name: '乙组' },
    ]);
    expect(refereeMatchDefaults(loaded, '乙组')).toMatchObject({ format: '8v8', matchFirstHalfSec: 2400, matchSecondHalfSec: 1800 });
  });

  it('keeps the division embedded in a legacy record when the main event is renamed', () => {
    const record = makeActivity('old', { startAt: '2026-12-05' });
    saveActivity({ ...record, title: '旧联赛 - 甲组', race: { eventName: '旧联赛 - 甲组', importance: 1 } });
    renameLinkedEventActivities([record.id], '新联赛', '旧联赛');
    expect(refereeMatchDisplay(loadSavedActivities()[0], '新联赛')).toEqual({
      eventName: '新联赛', subEvent: '甲组', title: '新联赛 - 甲组',
    });
  });

  it('preserves a legacy division before assigning a record to a different main event', () => {
    const record = makeActivity('legacy-move', { startAt: '2026-12-05', role: 'main' });
    saveActivity({ ...record, title: '旧联赛 - 甲组', race: { eventName: '旧联赛 - 甲组', importance: 1 } });
    const target = saveRefereeEvent(makeEvent({ name: '新联赛', divisions: [{ name: '甲组', fees: { main: 120 } }] }));
    expect(refereeDivisionsForEvent({ ...target, activityIds: [record.id], divisions: [] }, loadSavedActivities(), () => '旧联赛'))
      .toEqual([{ name: '甲组' }]);
    preserveLegacyRefereeDivisions(new Set([record.id]), () => '旧联赛');
    assignActivityToEvent(record.id, target.id, loadSavedActivities());
    expect(eventAutoFee(loadRefereeEvents()[0], loadSavedActivities()).autoTotal).toBe(120);
    expect(refereeMatchDisplay(loadSavedActivities()[0], '新联赛').title).toBe('新联赛 - 甲组');
  });
});

describe('referee match entry', () => {
  it('shows the current linked event and keeps the division from a legacy title', () => {
    const activity = {
      ...makeActivity('record', { startAt: '2026-12-05T00:00:00.000Z' }),
      title: '旧杯赛 - 甲组',
      race: { eventName: '旧杯赛', importance: 1 },
    };
    const first = saveRefereeEvent(makeEvent({ name: '旧杯赛', activityIds: [activity.id] }));
    const second = saveRefereeEvent(makeEvent({ id: 'event-2', name: '新联赛' }));
    assignActivityToEvent(activity.id, second.id);

    const linked = indexRefereeEventsByActivity(loadRefereeEvents());
    expect(linked.get(activity.id)?.id).toBe(second.id);
    expect(loadRefereeEvents().find((event) => event.id === first.id)?.activityIds).toEqual([]);
    expect(refereeMatchDisplay(activity, linked.get(activity.id)?.name)).toEqual({
      eventName: '新联赛', subEvent: '甲组', title: '新联赛 - 甲组',
    });
    expect(refereeMatchDisplay(activity).title).toBe('旧杯赛 - 甲组');
  });

  it('distinguishes fee exclusion from a format mismatch with an applicable fee', () => {
    expect(refereeMatchFeeWarning('11v11', '5v5', 'first')).toBe('roleMismatchWarning');
    expect(refereeMatchFeeWarning('11v11', '11v11', undefined)).toBe('roleMismatchWarning');
    expect(refereeMatchFeeWarning('11v11', '8v8', 'main')).toBe('formatMismatchWarning');
    expect(refereeMatchFeeWarning('5v5', '8v8', 'main')).toBe('formatMismatchWarning');
    expect(refereeMatchFeeWarning('8v8', '8v8', 'assistant2')).toBeUndefined();
  });

  it('allows an optional opponent and recognizes matching names with harmless spelling differences', () => {
    expect(isSameRefereeTeam('', '')).toBe(false);
    expect(isSameRefereeTeam('北岸队', '')).toBe(false);
    expect(isSameRefereeTeam('北岸队', '南岸队')).toBe(false);
    expect(isSameRefereeTeam(' Ｂｏｊｉ　 Club ', 'boji club')).toBe(true);
  });

  it('keeps an unfinished draft outside of matches and only clears the saved revision', () => {
    const draft: RefereeMatchDraft = {
      id: 'draft-1', eventId: '', eventName: '', raceType: 'referee_5v5', role: 'first',
      subEvent: '', homeTeam: '北岸队', awayTeam: '', venue: '', date: '2026-12-05',
      firstHalf: '', secondHalf: '', duration: '', actualTimeTouched: false,
      distance: '', avgHr: '', maxHr: '', calories: '', rpe: 5, feeling: 7, journal: '待补时长', tags: '',
    };
    expect(saveRefereeMatchDraft(draft)).toBe(true);
    expect(loadRefereeMatchDraft()).toEqual(draft);
    expect(loadRefereeEvents()).toEqual([]);
    expect(localStorage.getItem('boji.activities.v1')).toBeNull();
    saveRefereeMatchDraft({ ...draft, id: 'draft-2' });
    clearRefereeMatchDraft('draft-1');
    expect(loadRefereeMatchDraft()?.id).toBe('draft-2');
    clearRefereeMatchDraft('draft-2');
    expect(loadRefereeMatchDraft()).toBeNull();
  });
});

describe('referee event store', () => {
  it('saves, trims and loads events', () => {
    const saved = saveRefereeEvent({
      name: ' 城东联赛 ',
      venues: [' 城东体育中心 ', '城东体育中心', '滨江球场'],
      format: '8v8',
      fees: { main: 250, assistant: 120 },
      activityIds: ['a1', 'a1', 'a2'],
    });
    expect(saved.name).toBe('城东联赛');
    expect(saved.venues).toEqual(['城东体育中心', '滨江球场']);
    expect(saved.activityIds).toEqual(['a1', 'a2']);
    const loaded = loadRefereeEvents();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]).toMatchObject({ id: saved.id, name: '城东联赛', format: '8v8' });
    expect(loaded[0].createdAt).toBe(saved.createdAt);
  });

  it('migrates a legacy single venue string', () => {
    localStorage.setItem(
      'boji.refereeEvents.v1',
      JSON.stringify([
        {
          id: 'legacy',
          name: '旧赛事',
          venue: '城东体育中心',
          format: '11v11',
          fees: {},
          activityIds: [],
        },
      ]),
    );
    const loaded = loadRefereeEvents();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].venues).toEqual(['城东体育中心']);
  });

  it('moves an activity out of another event when saving', () => {
    const first = saveRefereeEvent({
      name: '赛事 A',
      format: '11v11',
      fees: {},
      activityIds: ['a1', 'a2'],
    });
    const second = saveRefereeEvent({
      name: '赛事 B',
      format: '11v11',
      fees: {},
      activityIds: ['a2'],
    });
    const events = loadRefereeEvents();
    expect(events.find((e) => e.id === first.id)?.activityIds).toEqual(['a1']);
    expect(events.find((e) => e.id === second.id)?.activityIds).toEqual(['a2']);
  });

  it('assigns, moves and clears an activity event', () => {
    const a = saveRefereeEvent({ name: 'A', format: '5v5', fees: {}, activityIds: [] });
    const b = saveRefereeEvent({ name: 'B', format: '5v5', fees: {}, activityIds: [] });
    assignActivityToEvent('a1', a.id);
    expect(eventForActivity(loadRefereeEvents(), 'a1')?.id).toBe(a.id);
    assignActivityToEvent('a1', b.id);
    expect(loadRefereeEvents().find((e) => e.id === a.id)?.activityIds).toEqual([]);
    expect(loadRefereeEvents().find((e) => e.id === b.id)?.activityIds).toEqual(['a1']);
    assignActivityToEvent('a1', null);
    expect(eventForActivity(loadRefereeEvents(), 'a1')).toBeUndefined();
  });

  it('removes an event without touching activities', () => {
    const saved = saveRefereeEvent({
      name: '赛事',
      format: '5v5',
      fees: { single: 200 },
      activityIds: ['a1'],
    });
    removeRefereeEvent(saved.id);
    expect(loadRefereeEvents()).toEqual([]);
  });
});

describe('referee event calculations', () => {
  const activities = [
    makeActivity('m1', {
      startAt: '2026-03-01T15:00:00+08:00',
      role: 'main',
      raceType: 'referee_11v11',
      firstHalfSec: 2700,
      secondHalfSec: 2700,
    }),
    makeActivity('m2', {
      startAt: '2026-03-08T15:00:00+08:00',
      role: 'assistant1',
      raceType: 'referee_11v11',
      firstHalfSec: 2700,
      secondHalfSec: 2400,
    }),
    makeActivity('m3', {
      startAt: '2026-03-15T15:00:00+08:00',
      role: 'assistant2',
      raceType: 'referee_11v11',
    }),
    makeActivity('m4', {
      startAt: '2026-03-22T15:00:00+08:00',
      role: 'fourth',
      raceType: 'referee_8v8',
    }),
    makeActivity('m5', {
      startAt: '2026-03-29T15:00:00+08:00',
      role: 'first',
      raceType: 'referee_5v5',
    }),
    makeActivity('other', { startAt: '2026-04-01T15:00:00+08:00', sport: 'football' }),
  ];

  it('uses a single fee for 5v5 events regardless of role', () => {
    const event = makeEvent({
      format: '5v5',
      fees: { single: 200 },
      activityIds: ['m1', 'm4', 'm5'],
    });
    const fee = eventAutoFee(event, activities);
    expect(fee.lines).toEqual([{ key: 'single', count: 3, fee: 200, subtotal: 600 }]);
    expect(fee.autoTotal).toBe(600);
    expect(fee.unmatchedCount).toBe(0);
  });

  it('maps roles to main, assistant and fourth fees for 8v8/11v11', () => {
    const event = makeEvent({
      activityIds: ['m1', 'm2', 'm3', 'm4', 'm5'],
    });
    const fee = eventAutoFee(event, activities);
    expect(fee.lines).toEqual([
      { key: 'main', count: 1, fee: 300, subtotal: 300 },
      { key: 'assistant', count: 2, fee: 150, subtotal: 300 },
      { key: 'fourth', count: 1, fee: 100, subtotal: 100 },
    ]);
    expect(fee.autoTotal).toBe(700);
    expect(fee.unmatchedCount).toBe(1);
  });

  it('applies a manual total override and falls back to auto when cleared', () => {
    const event = makeEvent({ activityIds: ['m1'], manualTotal: 888 });
    expect(eventEffectiveTotal(event, activities)).toEqual({ total: 888, manual: true });
    const cleared = makeEvent({ activityIds: ['m1'] });
    expect(eventEffectiveTotal(cleared, activities)).toEqual({ total: 300, manual: false });
  });

  it('derives stats and time from associated referee activities only', () => {
    const event = makeEvent({ activityIds: ['m1', 'm2', 'm3', 'm4', 'm5', 'other', 'missing'] });
    const stats = eventStats(event, activities);
    expect(stats.matchCount).toBe(5);
    expect(stats.totalMatchSec).toBe(2700 + 2700 + 2700 + 2400);
    expect(stats.roleStats).toEqual([
      { role: 'main', count: 1 },
      { role: 'first', count: 1 },
      { role: 'assistant1', count: 1 },
      { role: 'assistant2', count: 1 },
      { role: 'fourth', count: 1 },
    ]);
    expect(stats.formatStats).toEqual([
      { format: '5v5', count: 1 },
      { format: '8v8', count: 1 },
      { format: '11v11', count: 3 },
    ]);
    const time = eventEffectiveTime(event, activities);
    expect(time).toEqual({ startDate: '2026-03-01', endDate: '2026-03-29', source: 'derived' });
    expect(formatEventDateRange(time)).toBe('2026.03.01 – 2026.03.29');
  });

  it('prefers manual dates over derived dates', () => {
    const event = makeEvent({
      activityIds: ['m1'],
      startDate: '2026-02-01',
      endDate: '2026-05-01',
    });
    expect(eventEffectiveTime(event, activities)).toEqual({
      startDate: '2026-02-01',
      endDate: '2026-05-01',
      source: 'manual',
    });
    const single = makeEvent({ activityIds: ['m1'], startDate: '2026-02-01' });
    expect(eventEffectiveTime(single, activities)).toEqual({
      startDate: '2026-02-01',
      endDate: '2026-02-01',
      source: 'manual',
    });
    const none = makeEvent({ activityIds: [] });
    expect(eventEffectiveTime(none, activities)).toEqual({ source: 'none' });
    expect(formatEventDateRange({ source: 'none' })).toBe('');
  });

  it('formats referee event titles with an optional division', () => {
    expect(refereeEventTitle('西湖区青少年足球比赛（小学组）', '甲超')).toBe(
      '西湖区青少年足球比赛（小学组） - 甲超',
    );
    expect(refereeEventTitle('西湖区青少年足球比赛（小学组）', '  ')).toBe(
      '西湖区青少年足球比赛（小学组）',
    );
    expect(refereeEventTitle('', '甲超')).toBe('甲超');
    expect(refereeEventTitle('', '')).toBe('');
  });

  it('formats matchup labels and event team suggestions', () => {
    expect(refereeMatchupLabel(undefined)).toBe('');
    expect(refereeMatchupLabel({ homeTeam: ' 城东 FC ', awayTeam: '北岸' })).toBe(
      '城东 FC vs 北岸',
    );
    expect(refereeMatchupLabel({ homeTeam: '城东 FC', awayTeam: '  ' })).toBe('城东 FC');
    expect(refereeMatchupLabel({ homeTeam: '', awayTeam: '' })).toBe('');
    const t1 = makeActivity('t1', {
      startAt: '2026-03-01T15:00:00+08:00',
      homeTeam: '城东 FC',
      awayTeam: '北岸',
    });
    const t2 = makeActivity('t2', {
      startAt: '2026-03-08T15:00:00+08:00',
      homeTeam: '城东 FC ',
      awayTeam: '南山',
    });
    const t3 = makeActivity('t3', {
      startAt: '2026-03-15T15:00:00+08:00',
      homeTeam: '城东 FC',
      awayTeam: '南山',
    });
    expect(refereeTeamNames(t2)).toEqual(['城东 FC', '南山']);
    const event = makeEvent({ activityIds: ['t1', 't2', 't3'] });
    expect(eventTeamNames(event, [t1, t2, t3])).toEqual(['城东 FC', '南山', '北岸']);
    expect(eventTeamNames(makeEvent({ activityIds: ['other'] }), [t1, t2, t3])).toEqual([]);
  });

  it('filters events by effective date range overlap', () => {
    const event = makeEvent({ activityIds: ['m1', 'm2'] });
    expect(eventEffectiveTime(event, activities)).toMatchObject({
      startDate: '2026-03-01',
      endDate: '2026-03-08',
    });
    expect(eventOverlapsDateRange(event, activities, { from: '2026-03-08' })).toBe(true);
    expect(eventOverlapsDateRange(event, activities, { from: '2026-03-09' })).toBe(false);
    expect(eventOverlapsDateRange(event, activities, { to: '2026-03-01' })).toBe(true);
    expect(eventOverlapsDateRange(event, activities, { to: '2026-02-28' })).toBe(false);
    expect(
      eventOverlapsDateRange(event, activities, { from: '2026-03-04', to: '2026-03-04' }),
    ).toBe(true);
    const manual = makeEvent({
      activityIds: ['m1'],
      startDate: '2026-04-01',
      endDate: '2026-04-10',
    });
    expect(eventOverlapsDateRange(manual, activities, { from: '2026-04-10' })).toBe(true);
    expect(eventOverlapsDateRange(manual, activities, { to: '2026-04-10' })).toBe(true);
    const noTime = makeEvent({ activityIds: [] });
    expect(eventOverlapsDateRange(noTime, activities, { from: '2026-01-01' })).toBe(false);
  });

  it('summarizes events and sorts events with records first', () => {
    const a = makeEvent({ id: 'a', name: 'A', activityIds: ['m1'], fees: { main: 300, assistant: 0, fourth: 0 } });
    const b = makeEvent({
      id: 'b',
      name: 'B',
      activityIds: ['m4'],
      manualTotal: 500,
      updatedAt: '2026-12-02T00:00:00.000Z',
    });
    const c = makeEvent({ id: 'c', name: 'C', activityIds: [], updatedAt: '2026-12-03T00:00:00.000Z' });
    const summary = refereeEventsSummary([a, b, c], activities);
    expect(summary).toEqual({ eventCount: 3, matchCount: 2, totalFee: 800 });
    expect(sortRefereeEvents([c, a, b], activities).map((e) => e.id)).toEqual(['b', 'a', 'c']);
  });

  it('formats fee amounts and date ranges', () => {
    expect(formatFeeAmount(1200)).toBe('¥1,200');
    expect(formatFeeAmount(150.5)).toBe('¥150.5');
    expect(formatEventDateRange({ startDate: '2026-03-01', endDate: '2026-03-01', source: 'manual' })).toBe(
      '2026.03.01',
    );
  });
});
