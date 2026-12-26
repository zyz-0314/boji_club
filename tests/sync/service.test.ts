import { describe, expect, it } from 'vitest';
import { parseDocument } from '../../src/core/sync/document';
import { MAX_DOC_BYTES, SyncEngine } from '../../src/core/sync/service';
import type {
  GithubTransport,
  SyncConfig,
  SyncDocKind,
  SyncRecord,
  SyncStore,
} from '../../src/core/sync/types';
import { FakeGithub } from './fakeGithub';
import { MemoryStore } from './memoryStore';

const NOW = '2026-12-06T12:00:00.000Z';
const config: SyncConfig = { enabled: true, repo: 'o/r', branch: 'main', prefix: '' };

function activity(overrides: Partial<SyncRecord> = {}): SyncRecord {
  return {
    id: 'a1',
    updatedAt: '2026-12-06T10:00:00.000Z',
    deviceId: 'device-a',
    startAt: '2026-12-06T08:00:00+08:00',
    timezone: 'Asia/Shanghai',
    title: '晨跑',
    ...overrides,
  };
}

function document(kind: SyncDocKind, records: SyncRecord[]): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      kind,
      generatedAt: NOW,
      records: Object.fromEntries(records.map((record) => [record.id, record])),
    },
    null,
    2,
  );
}

function engine(
  store: SyncStore,
  transport: GithubTransport,
  overrides: Partial<SyncConfig> = {},
  hasToken = true,
): SyncEngine {
  const effective = { ...config, ...overrides };
  return new SyncEngine({
    getConfig: () => effective,
    hasToken: () => hasToken,
    store,
    transport,
    now: () => NOW,
  });
}

describe('SyncEngine configuration', () => {
  it('stays local when the repository is blank', async () => {
    const fake = new FakeGithub();
    const result = await engine(new MemoryStore(), fake, { repo: '  ' }).pull();
    expect(result).toEqual({ ok: false, error: 'local-only' });
    expect(fake.requests).toHaveLength(0);
  });

  it('does nothing when disabled or without a token', async () => {
    const fake = new FakeGithub();
    expect(await engine(new MemoryStore(), fake, { enabled: false }).push()).toEqual({
      ok: false,
      error: 'disabled',
    });
    expect(await engine(new MemoryStore(), fake, {}, false).pull()).toEqual({
      ok: false,
      error: 'no-token',
    });
    expect(fake.requests).toHaveLength(0);
  });
});

describe('SyncEngine pull', () => {
  it('applies remote records and skips unchanged documents next time', async () => {
    const fake = new FakeGithub();
    fake.seed('activities/2026-12.json', document('activities', [activity()]));
    const store = new MemoryStore();
    const sync = engine(store, fake);

    const first = await sync.pull();
    expect(first).toEqual({ ok: true, pulled: 1, pushed: 0, conflicts: 0 });
    expect(store.get('activities', 'a1')?.title).toBe('晨跑');
    expect(store.isDirty('activities', 'a1')).toBe(false);

    const blobsBefore = fake.countBlobRequests();
    await sync.pull();
    expect(fake.countBlobRequests()).toBe(blobsBefore);
  });
});

describe('SyncEngine push', () => {
  it('creates the shard document and clears dirty', async () => {
    const fake = new FakeGithub();
    const store = new MemoryStore(
      { activities: [activity({ title: '本地' })] },
      { activities: ['a1'] },
    );

    const result = await engine(store, fake).push();
    expect(result).toEqual({ ok: true, pulled: 0, pushed: 1, conflicts: 0 });

    const content = fake.content('activities/2026-12.json');
    expect(content).toBeTruthy();
    expect(parseDocument(content ?? '', 'activities').records.a1?.title).toBe('本地');
    expect(store.isDirty('activities', 'a1')).toBe(false);
  });

  it('lets a newer remote win and keeps a local conflict copy', async () => {
    const fake = new FakeGithub();
    fake.seed(
      'activities/2026-12.json',
      document('activities', [
        activity({
          title: '远程',
          updatedAt: '2026-12-06T11:00:00.000Z',
          deviceId: 'device-b',
        }),
      ]),
    );
    const store = new MemoryStore(
      {
        activities: [
          activity({ title: '本地', updatedAt: '2026-12-06T09:00:00.000Z' }),
        ],
      },
      { activities: ['a1'] },
    );

    const result = await engine(store, fake).push();
    expect(result).toEqual({ ok: true, pulled: 1, pushed: 0, conflicts: 1 });
    expect(store.get('activities', 'a1')?.title).toBe('远程');
    expect(store.conflicts).toHaveLength(1);
    expect(store.conflicts[0]?.local.title).toBe('本地');
    expect(store.isDirty('activities', 'a1')).toBe(false);
  });

  it('pushes a newer local version over the remote', async () => {
    const fake = new FakeGithub();
    fake.seed(
      'activities/2026-12.json',
      document('activities', [
        activity({ title: '远程', updatedAt: '2026-12-06T09:00:00.000Z', deviceId: 'device-b' }),
      ]),
    );
    const store = new MemoryStore(
      { activities: [activity({ title: '本地', updatedAt: '2026-12-06T11:00:00.000Z' })] },
      { activities: ['a1'] },
    );

    const result = await engine(store, fake).push();
    expect(result).toEqual({ ok: true, pulled: 0, pushed: 1, conflicts: 0 });
    expect(
      parseDocument(fake.content('activities/2026-12.json') ?? '', 'activities').records.a1
        ?.title,
    ).toBe('本地');
  });

  it('retries once after a 409', async () => {
    const fake = new FakeGithub();
    const path = 'activities/2026-12.json';
    fake.seed(
      path,
      document('activities', [
        activity({ updatedAt: '2026-12-06T09:00:00.000Z', deviceId: 'device-b' }),
      ]),
    );
    fake.conflictOnce.add(path);

    const store = new MemoryStore(
      { activities: [activity({ title: '胜出', updatedAt: '2026-12-06T11:00:00.000Z' })] },
      { activities: ['a1'] },
    );

    const result = await engine(store, fake).push();
    expect(result.ok).toBe(true);
    expect(
      parseDocument(fake.content(path) ?? '', 'activities').records.a1?.title,
    ).toBe('胜出');
  });

  it('refuses to write a document over the size limit', async () => {
    const fake = new FakeGithub();
    const store = new MemoryStore(
      { activities: [activity({ notes: 'x'.repeat(MAX_DOC_BYTES) })] },
      { activities: ['a1'] },
    );

    const result = await engine(store, fake).push();
    expect(result).toEqual({ ok: false, error: 'too-large' });
    expect(fake.content('activities/2026-12.json')).toBeNull();
    expect(store.isDirty('activities', 'a1')).toBe(true);
  });

  it('honors a repository prefix for both push and pull', async () => {
    const fake = new FakeGithub();
    const prefixed = { prefix: 'boji' };
    const source = new MemoryStore(
      { activities: [activity({ title: '前缀' })] },
      { activities: ['a1'] },
    );

    await engine(source, fake, prefixed).push();
    expect(fake.content('boji/activities/2026-12.json')).toBeTruthy();

    const target = new MemoryStore();
    const result = await engine(target, fake, prefixed).pull();
    expect(result.ok).toBe(true);
    expect(target.get('activities', 'a1')?.title).toBe('前缀');
  });
});
