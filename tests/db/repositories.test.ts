import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb } from './testDb';
import type { SqlDatabase } from '../../src/core/db/client';
import { activityRepository } from '../../src/core/db/repositories/activityRepository';
import { planRepository } from '../../src/core/db/repositories/planRepository';
import { profileRepository } from '../../src/core/db/repositories/profileRepository';
import { gearRepository } from '../../src/core/db/repositories/gearRepository';
import { chatRepository } from '../../src/core/db/repositories/chatRepository';
import type { ActivityDraft } from '../../src/core/models/activity';
import type { Plan, PlanSession } from '../../src/core/models/plan';

let db: SqlDatabase;

beforeEach(async () => {
  db = await createTestDb();
});

function draft(overrides: Partial<ActivityDraft> = {}): ActivityDraft {
  return {
    kind: 'training',
    sport: 'running',
    startAt: '2026-12-06T07:30:00+08:00',
    durationSec: 2400,
    timezone: 'Asia/Shanghai',
    source: 'manual',
    metrics: { avgHr: 145 },
    tags: [],
    improvementAreas: [],
    gearIds: [],
    sportData: { sport: 'running', data: { workoutType: 'easy' } },
    ...overrides,
  };
}

describe('migrations', () => {
  it('creates the schema and seeds built-in race types', async () => {
    const tables = await db.select<{ name: string }[]>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    const names = tables.map((t) => t.name);
    expect(names).toContain('activities');
    expect(names).toContain('plans');
    expect(names).toContain('plan_sessions');
    expect(names).toContain('sync_state');

    const seeded = await db.select<{ count: number }[]>(
      'SELECT COUNT(*) AS count FROM race_type_options',
    );
    expect(seeded[0]?.count).toBe(16);

    const version = await db.select<{ user_version: number }[]>('PRAGMA user_version');
    expect(version[0]?.user_version).toBe(1);
  });
});

describe('activityRepository', () => {
  it('creates, reads, filters and searches activities', async () => {
    await activityRepository.create(
      draft({ title: '晨跑', startAt: '2026-12-06T07:30:00+08:00' }),
    );
    await activityRepository.create(
      draft({
        title: '下午骑行',
        sport: 'cycling',
        startAt: '2026-12-05T16:00:00+08:00',
        sportData: { sport: 'cycling', data: {} as never },
      }),
    );

    const all = await activityRepository.list();
    expect(all).toHaveLength(2);
    expect(all[0]?.title).toBe('晨跑');

    expect(await activityRepository.list({ sport: 'cycling' })).toHaveLength(1);
    expect(await activityRepository.list({ search: '晨' })).toHaveLength(1);
    expect(
      await activityRepository.list({ from: '2026-12-06T00:00:00+08:00' }),
    ).toHaveLength(1);
  });

  it('keeps sync metadata and soft deletes', async () => {
    const created = await activityRepository.create(draft({ title: '原始' }));
    const row = await db.select<{ sync_dirty: number; device_id: string }[]>(
      'SELECT sync_dirty, device_id FROM activities WHERE id = ?',
      [created.id],
    );
    expect(row[0]?.sync_dirty).toBe(1);
    expect(row[0]?.device_id).toMatch(/[0-9a-f-]{36}/);

    const updated = await activityRepository.update(created.id, { title: '改名' });
    expect(updated.title).toBe('改名');
    expect(updated.createdAt).toBe(created.createdAt);

    await activityRepository.softDelete(created.id);
    expect(await activityRepository.get(created.id)).toBeNull();
    expect(await activityRepository.list()).toHaveLength(0);
  });

  it('rejects an invalid draft', async () => {
    await expect(
      activityRepository.create(draft({ durationSec: 0 })),
    ).rejects.toThrow();
  });
});

describe('planRepository', () => {
  const plan: Plan = {
    id: 'plan-1',
    title: '半马破二周',
    goalType: 'race',
    startDate: '2026-12-07',
    endDate: '2026-12-13',
    style: 'scientific',
    source: 'ai',
    status: 'active',
    createdAt: '',
    updatedAt: '',
    schemaVersion: 1,
  };

  const session: PlanSession = {
    id: 'session-1',
    planId: 'plan-1',
    date: '2026-12-07',
    order: 0,
    sport: 'running',
    sessionType: 'easy',
    title: '6 km 轻松跑',
    status: 'planned',
    createdAt: '',
    updatedAt: '',
  };

  it('creates a plan with sessions', async () => {
    const created = await planRepository.create(plan, [session]);
    expect(created.id).toBe('plan-1');

    const stored = await planRepository.get('plan-1');
    expect(stored?.title).toBe('半马破二周');

    const sessions = await planRepository.sessions('plan-1');
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.title).toBe('6 km 轻松跑');
  });

  it('marks the parent plan dirty when a session changes', async () => {
    await planRepository.create(plan, [session]);
    await db.execute('UPDATE plans SET sync_dirty = 0 WHERE id = ?', ['plan-1']);

    const updated = await planRepository.updateSession('session-1', { title: '8 km 轻松跑' });
    expect(updated.title).toBe('8 km 轻松跑');

    const row = await db.select<{ sync_dirty: number }[]>(
      'SELECT sync_dirty FROM plans WHERE id = ?',
      ['plan-1'],
    );
    expect(row[0]?.sync_dirty).toBe(1);
  });

  it('archives a plan', async () => {
    await planRepository.create(plan, [session]);
    await planRepository.archive('plan-1');
    const stored = await planRepository.get('plan-1');
    expect(stored?.status).toBe('archived');
  });

  it('soft deletes a plan', async () => {
    await planRepository.create(plan, [session]);
    await planRepository.delete('plan-1');

    expect(await planRepository.get('plan-1')).toBeNull();
    expect(await planRepository.list()).toHaveLength(0);

    const row = await db.select<{ deleted_at: string | null; sync_dirty: number }[]>(
      'SELECT deleted_at, sync_dirty FROM plans WHERE id = ?',
      ['plan-1'],
    );
    expect(row[0]?.deleted_at).toBeTruthy();
    expect(row[0]?.sync_dirty).toBe(1);
  });
});

describe('profileRepository', () => {
  it('round-trips profile and coach settings independently', async () => {
    expect(await profileRepository.getProfile()).toEqual({ schemaVersion: 2 });

    await profileRepository.saveProfile({ nickname: '一政', weeklyTrainingDays: 4 });
    await profileRepository.saveCoachSettings({ provider: 'deepseek', model: 'deepseek-chat' });

    const stored = await profileRepository.getProfile();
    expect(stored).toMatchObject({
      schemaVersion: 2,
      nickname: '一政',
      weeklyTrainingDays: 4,
    });
    expect(stored.updatedAt).toBeTruthy();
    expect(await profileRepository.getCoachSettings()).toEqual({
      provider: 'deepseek',
      model: 'deepseek-chat',
    });

    await profileRepository.saveProfile({ nickname: '政' });
    expect((await profileRepository.getCoachSettings()).provider).toBe('deepseek');
  });

  it('migrates a v1 profile and legacy personal records', async () => {
    const v1 = {
      nickname: '旧档案',
      goals: ['12 月半马 1:45'],
      personalRecords: { '5 km': 1299 },
    };
    await db.execute(
      `INSERT INTO athlete_profile (id, profile_json, coach_json, updated_at, device_id, sync_dirty)
       VALUES ('self', ?, '{}', '2026-12-01T00:00:00.000Z', 'device-1', 0)`,
      [JSON.stringify(v1)],
    );

    const migrated = await profileRepository.getProfile();
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.nickname).toBe('旧档案');
    expect(migrated.goals?.[0]).toMatchObject({
      title: '12 月半马 1:45',
      target: { kind: 'text', text: '12 月半马 1:45' },
    });
    expect(migrated.manualRecords?.[0]).toMatchObject({
      label: '5 km',
      metric: 'custom',
      value: 1299,
    });
  });

  it('falls back to local defaults for ui preferences', async () => {
    expect(await profileRepository.getUiPreferences()).toEqual({
      theme: 'system',
      language: 'zh',
      showImprovementBlock: true,
    });
  });
});

describe('gearRepository', () => {
  it('adds and retires gear', async () => {
    const item = await gearRepository.add({
      name: 'Vaporfly',
      sport: 'running',
      distanceM: 120000,
    });
    expect(item.id).toMatch(/[0-9a-f-]{36}/);

    await gearRepository.retire(item.id);
    const list = await gearRepository.list();
    expect(list[0]?.retiredAt).toBeTruthy();
  });
});

describe('chatRepository', () => {
  it('creates threads and appends messages', async () => {
    const thread = await chatRepository.createThread('周复盘');
    await chatRepository.appendMessage({
      threadId: thread.id,
      role: 'user',
      content: '这周怎么样？',
    });

    const threads = await chatRepository.threads();
    expect(threads).toHaveLength(1);

    const messages = await chatRepository.messages(thread.id);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.content).toBe('这周怎么样？');
  });
});
