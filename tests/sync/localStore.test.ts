import { describe, expect, it } from 'vitest';
import {
  ACTIVITIES_KEY,
  CHATS_KEY,
  COACH_KEY,
  GYM_CUSTOM_KEY,
  GYM_ORDER_KEY,
  LANGUAGE_KEY,
  LocalSyncStore,
  PLANS_KEY,
  PROFILE_KEY,
  RACE_SHORTCUTS_KEY,
  RACE_TYPES_KEY,
  RECORD_TAGS_KEY,
  REFEREE_EVENTS_KEY,
  SHOW_IMPROVEMENT_KEY,
  THEME_KEY,
  type StorageLike,
} from '../../src/core/sync/localStore';
import { SyncEngine } from '../../src/core/sync/service';
import type { SyncConfig, SyncDocKind } from '../../src/core/sync/types';
import { FakeGithub } from './fakeGithub';

class FakeStorage implements StorageLike {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  seed(key: string, value: unknown): void {
    this.data.set(key, JSON.stringify(value));
  }
  read<T>(key: string): T | null {
    const raw = this.data.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }
}

const config: SyncConfig = { enabled: true, repo: 'o/r', branch: 'main', prefix: '' };

function engine(store: LocalSyncStore, fake: FakeGithub): SyncEngine {
  return new SyncEngine({
    getConfig: () => config,
    hasToken: () => true,
    store,
    transport: fake,
    now: () => '2026-12-23T12:00:00.000Z',
  });
}

function seedDevice(storage: FakeStorage): void {
  storage.seed(ACTIVITIES_KEY, [
    {
      id: 'a1',
      title: '晨跑',
      startAt: '2026-12-20T08:00:00+08:00',
      timezone: 'Asia/Shanghai',
      sport: 'running',
      kind: 'training',
      durationSec: 1800,
      createdAt: '2026-12-20T08:00:00+08:00',
      updatedAt: '2026-12-20T08:30:00+08:00',
    },
  ]);
  storage.seed(PLANS_KEY, {
    plans: [
      {
        id: 'p1',
        title: '两周半马',
        startDate: '2026-12-21',
        endDate: '2027-01-03',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-20T09:00:00.000Z',
      },
    ],
    sessions: [
      {
        id: 's1',
        planId: 'p1',
        date: '2026-12-21',
        order: 0,
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-20T09:00:00.000Z',
      },
    ],
  });
  storage.seed(PROFILE_KEY, {
    schemaVersion: 2,
    nickname: '一政',
    updatedAt: '2026-12-19T00:00:00.000Z',
  });
  storage.seed(RACE_TYPES_KEY, {
    running: { manualOrder: ['half_marathon', 'road_10k'], stats: { road_10k: { useCount: 3 } } },
  });
}

describe('LocalSyncStore', () => {
  it('marks changed records dirty once and keeps hashes stable', async () => {
    const storage = new FakeStorage();
    seedDevice(storage);
    const store = new LocalSyncStore(storage);

    const changed = await store.detectChanges('2026-12-23T10:00:00.000Z');
    expect(changed).toBeGreaterThan(0);
    expect(Object.keys(await store.dirty('activities'))).toEqual(['a1']);
    expect(Object.keys(await store.dirty('plans'))).toEqual(['p1']);
    expect(Object.keys(await store.dirty('profile'))).toEqual(['self']);
    expect(Object.keys(await store.dirty('race-types')).sort()).toEqual([
      'running:half_marathon',
      'running:road_10k',
    ]);

    expect(await store.detectChanges('2026-12-23T10:01:00.000Z')).toBe(0);
  });

  it('wraps plan sessions inside the plan record', async () => {
    const storage = new FakeStorage();
    seedDevice(storage);
    const store = new LocalSyncStore(storage);
    const plans = await store.records('plans');
    expect(plans.p1?.sessions).toHaveLength(1);
    expect(plans.p1?.updatedAt).toBe('2026-12-20T09:00:00.000Z');
  });

  it('syncs data from one device to another and propagates tombstones', async () => {
    const server = new FakeGithub();
    const storageA = new FakeStorage();
    seedDevice(storageA);
    const storeA = new LocalSyncStore(storageA);
    await storeA.detectChanges('2026-12-23T10:00:00.000Z');
    const pushed = await engine(storeA, server).push();
    expect(pushed.ok).toBe(true);
    if (pushed.ok) expect(pushed.pushed).toBeGreaterThan(0);

    const storageB = new FakeStorage();
    const storeB = new LocalSyncStore(storageB);
    const pulled = await engine(storeB, server).pull();
    expect(pulled.ok).toBe(true);
    if (pulled.ok) expect(pulled.pulled).toBeGreaterThan(0);

    const activitiesB = storageB.read<Array<{ id: string; title: string }>>(ACTIVITIES_KEY);
    expect(activitiesB?.map((item) => item.id)).toEqual(['a1']);

    const planDataB = storageB.read<{ plans: Array<{ id: string }>; sessions: Array<{ id: string }> }>(
      PLANS_KEY,
    );
    expect(planDataB?.plans).toHaveLength(1);
    expect(planDataB?.sessions).toHaveLength(1);

    const profileB = storageB.read<{ nickname?: string; id?: string }>(PROFILE_KEY);
    expect(profileB?.nickname).toBe('一政');
    expect(profileB?.id).toBeUndefined();

    const raceTypesB = storageB.read<Record<string, { manualOrder?: string[]; stats?: Record<string, { useCount: number }> }>>(
      RACE_TYPES_KEY,
    );
    expect(raceTypesB?.running?.manualOrder).toEqual(['half_marathon', 'road_10k']);
    expect(raceTypesB?.running?.stats?.road_10k?.useCount).toBe(3);

    // Delete on A → tombstone syncs to B.
    storageA.seed(ACTIVITIES_KEY, [
      ...(storageA.read<Array<Record<string, unknown>>>(ACTIVITIES_KEY) ?? []).map((item) => ({
        ...item,
        deletedAt: '2026-12-23T11:00:00.000Z',
        updatedAt: '2026-12-23T11:00:00.000Z',
      })),
    ]);
    await storeA.detectChanges('2026-12-23T11:00:00.000Z');
    await engine(storeA, server).push();
    await engine(storeB, server).pull();

    const activitiesBAfter = storageB.read<Array<{ id: string; deletedAt?: string }>>(ACTIVITIES_KEY);
    expect(activitiesBAfter?.find((item) => item.id === 'a1')?.deletedAt).toBeTruthy();
  });

  it('keeps the newer record when both devices edit the same activity', async () => {
    const server = new FakeGithub();
    const storageA = new FakeStorage();
    const storageB = new FakeStorage();
    seedDevice(storageA);
    seedDevice(storageB);
    const storeA = new LocalSyncStore(storageA);
    const storeB = new LocalSyncStore(storageB);

    // B edits later: A pushes first, B pushes after.
    await storeA.detectChanges('2026-12-23T10:00:00.000Z');
    await engine(storeA, server).push();

    const activitiesB = storageB.read<Array<Record<string, unknown>>>(ACTIVITIES_KEY) ?? [];
    activitiesB[0] = {
      ...activitiesB[0],
      title: '晚间跑',
      updatedAt: '2026-12-23T11:00:00+08:00',
    };
    storageB.seed(ACTIVITIES_KEY, activitiesB);
    await storeB.detectChanges('2026-12-23T11:00:00.000Z');
    await engine(storeB, server).push();

    const pulled = await engine(storeA, server).pull();
    expect(pulled.ok).toBe(true);
    const activitiesA = storageA.read<Array<{ title: string }>>(ACTIVITIES_KEY);
    expect(activitiesA?.[0]?.title).toBe('晚间跑');
  });

  it('tracks dirty kinds across every supported document', async () => {
    const storage = new FakeStorage();
    seedDevice(storage);
    const store = new LocalSyncStore(storage);
    await store.detectChanges('2026-12-23T10:00:00.000Z');
    const kinds: SyncDocKind[] = ['profile', 'gear', 'race-types', 'plans', 'activities'];
    for (const kind of kinds) {
      const dirty = await store.dirty(kind);
      if (kind !== 'gear') expect(Object.keys(dirty).length).toBeGreaterThan(0);
    }
  });

  it('syncs settings, tags, shortcuts, gym, referee events and chats without leaking the API key', async () => {
    const server = new FakeGithub();
    const storageA = new FakeStorage();
    storageA.seed(COACH_KEY, {
      provider: 'anthropic',
      style: 'direct',
      coachName: '老王',
      persona: '少废话',
      apiKey: 'sk-A-secret',
    });
    storageA.data.set(THEME_KEY, 'dark');
    storageA.data.set(LANGUAGE_KEY, 'en');
    storageA.data.set(SHOW_IMPROVEMENT_KEY, '0');
    storageA.seed(RECORD_TAGS_KEY, [{ name: '晨跑', sport: 'running', kind: 'training' }]);
    storageA.seed(RACE_SHORTCUTS_KEY, {
      running: { events: [{ name: '海湾半马', lastUsedAt: '2026-12-01T00:00:00.000Z', pinned: true }] },
    });
    storageA.seed(GYM_CUSTOM_KEY, [
      { id: 'c1', name: '壶铃摇摆', bodyPart: 'core', measure: 'reps', createdAt: '2026-12-01T00:00:00.000Z' },
    ]);
    storageA.seed(GYM_ORDER_KEY, { core: ['c1'] });
    storageA.seed(REFEREE_EVENTS_KEY, [
      {
        id: 'e1',
        name: '甲超',
        format: '11v11',
        fees: { main: 200 },
        activityIds: ['a1'],
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        schemaVersion: 1,
      },
    ]);
    storageA.seed(CHATS_KEY, [
      {
        id: 't1',
        createdAt: '2026-12-23T12:00:00.000Z',
        updatedAt: '2026-12-23T12:05:00.000Z',
        title: '周总结',
        messages: [{ id: 'm1', role: 'user', content: '你好', createdAt: '2026-12-23T12:00:00.000Z' }],
      },
    ]);

    const storeA = new LocalSyncStore(storageA);
    await storeA.detectChanges('2026-12-23T12:10:00.000Z');
    const pushed = await engine(storeA, server).push();
    expect(pushed.ok).toBe(true);

    // The API key never leaves the device, including in the repo copy.
    for (const content of server.files.values()) {
      expect(content).not.toContain('sk-A-secret');
    }
    expect(server.content('settings.json')).toContain('"style": "direct"');
    expect(server.content('chats/2026-12.json')).toBeTruthy();

    const storageB = new FakeStorage();
    // Device B has its own API key that must be preserved.
    storageB.seed(COACH_KEY, { provider: 'deepseek', apiKey: 'sk-B-own' });
    const storeB = new LocalSyncStore(storageB);
    const pulled = await engine(storeB, server).pull();
    expect(pulled.ok).toBe(true);

    const coachB = storageB.read<Record<string, unknown>>(COACH_KEY);
    expect(coachB?.style).toBe('direct');
    expect(coachB?.coachName).toBe('老王');
    expect(coachB?.apiKey).toBe('sk-B-own');
    expect(storageB.getItem(THEME_KEY)).toBe('dark');
    expect(storageB.getItem(LANGUAGE_KEY)).toBe('en');
    expect(storageB.getItem(SHOW_IMPROVEMENT_KEY)).toBe('0');
    expect(storageB.read<Array<{ name: string }>>(RECORD_TAGS_KEY)).toEqual([
      { name: '晨跑', sport: 'running', kind: 'training' },
    ]);
    expect(
      storageB.read<{ running?: { events?: Array<{ name: string; pinned: boolean }> } }>(
        RACE_SHORTCUTS_KEY,
      )?.running?.events?.[0],
    ).toEqual({ name: '海湾半马', lastUsedAt: '2026-12-01T00:00:00.000Z', pinned: true });
    expect(storageB.read<Array<{ id: string }>>(GYM_CUSTOM_KEY)?.[0]?.id).toBe('c1');
    expect(storageB.read<Record<string, string[]>>(GYM_ORDER_KEY)?.core).toEqual(['c1']);
    expect(storageB.read<Array<{ id: string }>>(REFEREE_EVENTS_KEY)?.[0]?.id).toBe('e1');
    expect(storageB.read<Array<{ id: string; title?: string }>>(CHATS_KEY)?.[0]).toMatchObject({
      id: 't1',
      title: '周总结',
    });

    // Deleting a chat on A leaves a tombstone that removes it on B.
    storageA.seed(CHATS_KEY, []);
    await storeA.detectChanges('2026-12-23T12:20:00.000Z');
    await engine(storeA, server).push();
    await engine(storeB, server).pull();
    expect(storageB.read<Array<{ id: string }>>(CHATS_KEY)).toEqual([]);
  });
});
