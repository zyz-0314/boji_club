import { v4 as uuidv4 } from 'uuid';
import type { Plan, PlanSession } from '../../models/plan';
import { getDb, transaction } from '../client';
import {
  PLAN_INSERT_SQL,
  PLAN_SELECT,
  SESSION_INSERT_SQL,
  SESSION_SELECT,
  SESSION_UPDATE_SQL,
  planValues,
  rowToPlan,
  rowToPlanSession,
  sessionUpdateValues,
  sessionValues,
  type PlanRow,
  type PlanSessionRow,
} from '../mappers';
import { getDeviceId } from '../syncState';

export interface PlanRepository {
  list(): Promise<Plan[]>;
  get(id: string): Promise<Plan | null>;
  sessions(planId: string): Promise<PlanSession[]>;
  create(plan: Plan, sessions: PlanSession[]): Promise<Plan>;
  updateSession(id: string, patch: Partial<PlanSession>): Promise<PlanSession>;
  archive(id: string): Promise<void>;
  delete(id: string): Promise<void>;
}

function nowIso(): string {
  return new Date().toISOString();
}

async function getPlan(id: string): Promise<Plan | null> {
  const db = await getDb();
  const rows = await db.select<PlanRow[]>(
    `${PLAN_SELECT} WHERE id = ? AND deleted_at IS NULL`,
    [id],
  );
  return rows[0] ? rowToPlan(rows[0]) : null;
}

async function getSession(id: string): Promise<PlanSession | null> {
  const db = await getDb();
  const rows = await db.select<PlanSessionRow[]>(`${SESSION_SELECT} WHERE id = ?`, [id]);
  return rows[0] ? rowToPlanSession(rows[0]) : null;
}

export const planRepository: PlanRepository = {
  async list() {
    const db = await getDb();
    const rows = await db.select<PlanRow[]>(
      `${PLAN_SELECT} WHERE deleted_at IS NULL ORDER BY start_date DESC, created_at DESC`,
    );
    return rows.map(rowToPlan);
  },

  async get(id) {
    return getPlan(id);
  },

  async sessions(planId) {
    const db = await getDb();
    const rows = await db.select<PlanSessionRow[]>(
      `${SESSION_SELECT} WHERE plan_id = ? ORDER BY date, sort_order, created_at`,
      [planId],
    );
    return rows.map(rowToPlanSession);
  },

  async create(plan, sessions) {
    const deviceId = await getDeviceId();
    const timestamp = nowIso();

    const nextPlan: Plan = {
      ...plan,
      id: plan.id || uuidv4(),
      createdAt: plan.createdAt || timestamp,
      updatedAt: timestamp,
      deletedAt: undefined,
      schemaVersion: plan.schemaVersion || 1,
    };

    const nextSessions: PlanSession[] = sessions.map((session) => ({
      ...session,
      id: session.id || uuidv4(),
      planId: nextPlan.id,
      createdAt: session.createdAt || timestamp,
      updatedAt: timestamp,
    }));

    await transaction(async (db) => {
      await db.execute(PLAN_INSERT_SQL, planValues(nextPlan, deviceId));
      for (const session of nextSessions) {
        await db.execute(SESSION_INSERT_SQL, sessionValues(session));
      }
    });

    return nextPlan;
  },

  async updateSession(id, patch) {
    const deviceId = await getDeviceId();
    const current = await getSession(id);
    if (!current) throw new Error(`Plan session ${id} not found`);

    const next: PlanSession = {
      ...current,
      ...patch,
      id: current.id,
      planId: current.planId,
      createdAt: current.createdAt,
      updatedAt: nowIso(),
    };
    const timestamp = next.updatedAt;

    await transaction(async (db) => {
      await db.execute(SESSION_UPDATE_SQL, sessionUpdateValues(next));
      // Sessions travel with their plan document, so the parent is the dirty unit.
      await db.execute(
        `UPDATE plans SET updated_at = ?, device_id = ?, sync_dirty = 1 WHERE id = ?`,
        [timestamp, deviceId, current.planId],
      );
    });

    return next;
  },

  async archive(id) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const timestamp = nowIso();
    await db.execute(
      `UPDATE plans SET status = 'archived', updated_at = ?, device_id = ?, sync_dirty = 1
       WHERE id = ? AND deleted_at IS NULL`,
      [timestamp, deviceId, id],
    );
  },

  async delete(id) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const timestamp = nowIso();
    await db.execute(
      `UPDATE plans SET deleted_at = ?, updated_at = ?, device_id = ?, sync_dirty = 1
       WHERE id = ? AND deleted_at IS NULL`,
      [timestamp, timestamp, deviceId, id],
    );
  },
};
