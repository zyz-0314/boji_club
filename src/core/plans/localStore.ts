import { v4 as uuidv4 } from 'uuid';
import type { Plan, PlanSession } from '../models/plan';
import { sessionCompletionAction } from './progress';

const STORAGE_KEY = 'boji.plans.v1';

export interface PlanStoreStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PlanStore {
  /** Synchronous read for first paint; mutations still go through the async methods. */
  snapshot(): PlanStoreData;
  list(): Promise<Plan[]>;
  get(id: string): Promise<Plan | null>;
  sessions(planId: string): Promise<PlanSession[]>;
  create(plan: Plan, sessions: PlanSession[]): Promise<Plan>;
  updateSession(id: string, patch: Partial<PlanSession>): Promise<PlanSession>;
  setSessionCompletion(id: string, action: 'complete' | 'undo'): Promise<void>;
  addSession(session: PlanSession): Promise<PlanSession>;
  deleteSession(id: string): Promise<void>;
  archive(id: string): Promise<void>;
  deletePlan(id: string): Promise<void>;
}

export interface PlanStoreData {
  plans: Plan[];
  sessions: PlanSession[];
}

function browserStorage(): PlanStoreStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function emptyData(): PlanStoreData {
  return { plans: [], sessions: [] };
}

function readData(storage: PlanStoreStorage | null): PlanStoreData {
  if (!storage) return emptyData();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyData();
    const record = parsed as Record<string, unknown>;
    return {
      plans: Array.isArray(record.plans) ? (record.plans as Plan[]) : [],
      sessions: Array.isArray(record.sessions) ? (record.sessions as PlanSession[]) : [],
    };
  } catch {
    return emptyData();
  }
}

function writeData(storage: PlanStoreStorage | null, data: PlanStoreData): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be unavailable or full; the caller's in-memory state still works.
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function nextOrder(sessions: PlanSession[], date: string): number {
  const orders = sessions.filter((session) => session.date === date).map((session) => session.order);
  return orders.length === 0 ? 0 : Math.max(...orders) + 1;
}

export function createPlanStore(storage: PlanStoreStorage | null = browserStorage()): PlanStore {
  const store: PlanStore = {
    snapshot() {
      const data = readData(storage);
      const plans = data.plans.filter((plan) => !plan.deletedAt);
      const planIds = new Set(plans.map((plan) => plan.id));
      return {
        plans,
        sessions: data.sessions.filter((session) => planIds.has(session.planId)),
      };
    },

    async list() {
      return readData(storage)
        .plans.filter((plan) => !plan.deletedAt)
        .sort(
          (a, b) =>
            b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt),
        );
    },

    async get(id) {
      const plan = readData(storage).plans.find((entry) => entry.id === id);
      return plan && !plan.deletedAt ? plan : null;
    },

    async sessions(planId) {
      return readData(storage)
        .sessions.filter((session) => session.planId === planId)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            a.order - b.order ||
            a.createdAt.localeCompare(b.createdAt),
        );
    },

    async create(plan, sessions) {
      const data = readData(storage);
      const timestamp = nowIso();
      const planId = plan.id || uuidv4();

      const nextPlan: Plan = {
        ...plan,
        id: planId,
        createdAt: plan.createdAt || timestamp,
        updatedAt: timestamp,
        deletedAt: undefined,
        schemaVersion: plan.schemaVersion || 1,
      };

      const ordered = [...sessions].sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.order - b.order ||
          a.createdAt.localeCompare(b.createdAt),
      );
      const counters = new Map<string, number>();
      const nextSessions: PlanSession[] = ordered.map((session) => {
        const order = counters.get(session.date) ?? 0;
        counters.set(session.date, order + 1);
        return {
          ...session,
          id: session.id || uuidv4(),
          planId,
          order,
          createdAt: session.createdAt || timestamp,
          updatedAt: timestamp,
        };
      });

      writeData(storage, {
        plans: [...data.plans, nextPlan],
        sessions: [...data.sessions, ...nextSessions],
      });
      return nextPlan;
    },

    async updateSession(id, patch) {
      const data = readData(storage);
      const index = data.sessions.findIndex((session) => session.id === id);
      if (index < 0) throw new Error(`Plan session ${id} not found`);

      const timestamp = nowIso();
      const current = data.sessions[index];
      const next: PlanSession = {
        ...current,
        ...patch,
        id: current.id,
        planId: current.planId,
        createdAt: current.createdAt,
        updatedAt: timestamp,
      };
      const sessions = [...data.sessions];
      sessions[index] = next;
      const plans = data.plans.map((plan) =>
        plan.id === current.planId ? { ...plan, updatedAt: timestamp } : plan,
      );

      writeData(storage, { plans, sessions });
      return next;
    },

    async setSessionCompletion(id, action) {
      const { plans, sessions } = store.snapshot();
      const session = sessions.find((entry) => entry.id === id);
      if (!session || sessionCompletionAction(session) !== action) return;
      if (!plans.some((plan) => plan.id === session.planId && plan.status === 'active')) return;

      const scheduledStatus = session.rescheduledFrom ? 'rescheduled' : 'planned';
      const status = action === 'complete' ? 'completed' : scheduledStatus;
      await store.updateSession(id, { status });
    },

    async addSession(session) {
      const data = readData(storage);
      const timestamp = nowIso();
      const next: PlanSession = {
        ...session,
        id: session.id || uuidv4(),
        order: nextOrder(data.sessions, session.date),
        createdAt: session.createdAt || timestamp,
        updatedAt: timestamp,
      };
      const plans = data.plans.map((plan) =>
        plan.id === next.planId ? { ...plan, updatedAt: timestamp } : plan,
      );

      writeData(storage, { plans, sessions: [...data.sessions, next] });
      return next;
    },

    async deleteSession(id) {
      const data = readData(storage);
      const target = data.sessions.find((session) => session.id === id);
      if (!target) return;
      const timestamp = nowIso();
      const plans = data.plans.map((plan) =>
        plan.id === target.planId ? { ...plan, updatedAt: timestamp } : plan,
      );
      writeData(storage, {
        plans,
        sessions: data.sessions.filter((session) => session.id !== id),
      });
    },

    async archive(id) {
      const data = readData(storage);
      const timestamp = nowIso();
      const plans = data.plans.map((plan) =>
        plan.id === id ? { ...plan, status: 'archived' as const, updatedAt: timestamp } : plan,
      );
      writeData(storage, { plans, sessions: data.sessions });
    },

    async deletePlan(id) {
      const data = readData(storage);
      const timestamp = nowIso();
      const plans = data.plans.map((plan) =>
        plan.id === id ? { ...plan, deletedAt: timestamp, updatedAt: timestamp } : plan,
      );
      writeData(storage, { plans, sessions: data.sessions });
    },
  };
  return store;
}

export const planStore = createPlanStore();
