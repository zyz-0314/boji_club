import { describe, expect, it } from 'vitest';
import { createPlanStore, type PlanStoreStorage } from '../../src/core/plans/localStore';
import type { Plan, PlanSession } from '../../src/core/models/plan';
import { planProgress } from '../../src/core/plans/progress';

class MemoryStorage implements PlanStoreStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const CREATED = '2026-12-13T00:00:00.000Z';

function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: 'plan-1',
    title: '测试计划',
    goalType: 'general',
    startDate: '2026-12-13',
    endDate: '2026-12-19',
    style: 'manual',
    source: 'manual',
    status: 'active',
    createdAt: CREATED,
    updatedAt: CREATED,
    schemaVersion: 1,
    ...overrides,
  };
}

function makeSession(overrides: Partial<PlanSession> = {}): PlanSession {
  return {
    id: 'session-1',
    planId: 'plan-1',
    date: '2026-12-13',
    order: 0,
    sport: 'running',
    sessionType: 'easy',
    title: '轻松跑',
    status: 'planned',
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

describe('plan local store', () => {
  it('creates and reads a plan with its sessions', async () => {
    const store = createPlanStore(new MemoryStorage());
    await store.create(makePlan(), [makeSession()]);

    expect(await store.list()).toHaveLength(1);
    const plan = await store.get('plan-1');
    expect(plan?.title).toBe('测试计划');

    const sessions = await store.sessions('plan-1');
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.planId).toBe('plan-1');
  });

  it('assigns order within each date', async () => {
    const store = createPlanStore(new MemoryStorage());
    await store.create(makePlan(), [
      makeSession({ id: 'a', date: '2026-12-13', order: 4 }),
      makeSession({ id: 'b', date: '2026-12-13', order: 2 }),
      makeSession({ id: 'c', date: '2026-12-14', order: 9 }),
    ]);

    const sessions = await store.sessions('plan-1');
    expect(sessions.filter((s) => s.date === '2026-12-13').map((s) => s.order)).toEqual([0, 1]);
    expect(sessions.find((s) => s.date === '2026-12-14')?.order).toBe(0);
  });

  it('persists across store instances', async () => {
    const storage = new MemoryStorage();
    const first = createPlanStore(storage);
    await first.create(makePlan(), [makeSession()]);

    const second = createPlanStore(storage);
    expect((await second.list()).map((plan) => plan.id)).toEqual(['plan-1']);
    expect(await second.sessions('plan-1')).toHaveLength(1);
    expect(second.snapshot().sessions).toHaveLength(1);
  });

  it('updates a session while preserving identity fields', async () => {
    const store = createPlanStore(new MemoryStorage());
    await store.create(makePlan(), [makeSession()]);

    const updated = await store.updateSession('session-1', {
      title: '改后的标题',
      status: 'completed',
    });

    expect(updated.id).toBe('session-1');
    expect(updated.planId).toBe('plan-1');
    expect(updated.title).toBe('改后的标题');
    expect(updated.status).toBe('completed');
    expect(updated.createdAt).toBe(CREATED);

    const stored = await store.sessions('plan-1');
    expect(stored[0]?.status).toBe('completed');
  });

  it('adds a session at the end of its day', async () => {
    const store = createPlanStore(new MemoryStorage());
    await store.create(makePlan(), [makeSession()]);

    const added = await store.addSession(
      makeSession({ id: 'session-2', title: '第二节课', order: 99 }),
    );
    expect(added.order).toBe(1);
    expect(added.planId).toBe('plan-1');

    const stored = await store.sessions('plan-1');
    expect(stored.find((s) => s.id === 'session-2')?.order).toBe(1);
  });

  it('counts all training sessions and restores the moved status when completion is undone', async () => {
    const storage = new MemoryStorage();
    const store = createPlanStore(storage);
    const moved = makeSession({
      id: 'moved',
      status: 'rescheduled',
      date: '2026-12-15',
      rescheduledFrom: '2026-12-14',
    });
    await store.create(makePlan(), [
      moved,
      makeSession(),
      makeSession({ id: 'future', date: '2026-12-18' }),
      makeSession({ id: 'rest', sessionType: 'rest', status: 'completed' }),
    ]);

    await store.setSessionCompletion('moved', 'complete');
    const reopened = createPlanStore(storage);
    expect(planProgress(await reopened.sessions('plan-1'))).toEqual({ completed: 1, total: 3 });

    await reopened.setSessionCompletion('moved', 'undo');
    const sessions = await reopened.sessions('plan-1');
    expect(planProgress(sessions)).toEqual({ completed: 0, total: 3 });
    expect(sessions.find((session) => session.id === 'moved')).toMatchObject({
      date: moved.date,
      status: 'rescheduled',
      rescheduledFrom: moved.rescheduledFrom,
    });
  });

  it('preserves a linked activity and prevents status changes on archived plans', async () => {
    const store = createPlanStore(new MemoryStorage());
    await store.create(makePlan(), [
      makeSession(),
      makeSession({ id: 'linked', status: 'completed', activityId: 'activity-1' }),
    ]);

    await store.setSessionCompletion('linked', 'undo');
    await store.archive('plan-1');
    await store.setSessionCompletion('session-1', 'complete');

    expect(await store.sessions('plan-1')).toMatchObject([
      { id: 'session-1', status: 'planned' },
      { id: 'linked', status: 'completed', activityId: 'activity-1' },
    ]);
  });

  it('deletes a session and archives a plan', async () => {
    const store = createPlanStore(new MemoryStorage());
    await store.create(makePlan(), [makeSession()]);

    await store.deleteSession('session-1');
    expect(await store.sessions('plan-1')).toHaveLength(0);

    await store.archive('plan-1');
    expect((await store.get('plan-1'))?.status).toBe('archived');
  });

  it('soft deletes a plan and hides it everywhere', async () => {
    const storage = new MemoryStorage();
    const store = createPlanStore(storage);
    await store.create(makePlan(), [makeSession()]);

    await store.deletePlan('plan-1');

    expect(await store.get('plan-1')).toBeNull();
    expect(await store.list()).toHaveLength(0);
    expect(store.snapshot().plans).toHaveLength(0);
    expect(store.snapshot().sessions).toHaveLength(0);
  });
});
