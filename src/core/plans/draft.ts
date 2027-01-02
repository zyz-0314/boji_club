import { v4 as uuidv4 } from 'uuid';
import type { SportType, StrengthBodyGroup } from '../models/activity';
import type {
  FootballFocus,
  Plan,
  PlanGoalType,
  PlanSession,
  SessionFocus,
  SessionType,
} from '../models/plan';
import { STRENGTH_GROUPS } from '../gym/catalog';
import { PLAN_RULES, validatePlanConstraints, type PlanViolation } from './constraints';

export const PLAN_SESSION_SPORTS: SportType[] = ['running', 'football', 'strength'];

export const RUNNING_SESSION_TYPES: SessionType[] = [
  'easy',
  'long',
  'tempo',
  'interval',
  'recovery',
  'race_pace',
];

export const FOOTBALL_FOCUSES: FootballFocus[] = [
  'shooting',
  'ball_control',
  'weak_foot',
  'passing',
  'conditioning',
];

export const STRENGTH_FOCUSES: StrengthBodyGroup[] = STRENGTH_GROUPS;

const DEFAULT_SESSION_TYPE: Record<SportType, SessionType> = {
  running: 'easy',
  football: 'football',
  strength: 'strength',
  hiking: 'cross_training',
  cycling: 'cross_training',
  referee: 'cross_training',
  other: 'cross_training',
};

const WARNING_CODES = new Set<PlanViolation['code']>([
  'missing_rest_day',
  'hard_sessions_too_close',
  'missing_taper',
  'unavailable_day',
]);

export interface PlanDraftMeta {
  title: string;
  goalType: PlanGoalType;
  goalDescription: string;
  targetRaceActivityId?: string;
  startDate: string;
  endDate: string;
}

export interface DraftBlockingIssue {
  code: 'title_required' | 'duration_out_of_range' | 'no_sessions' | 'session_title_required';
  sessionIds?: string[];
}

export interface DraftReview {
  blocking: DraftBlockingIssue[];
  warnings: PlanViolation[];
  canSave: boolean;
}

const DAY_MS = 86_400_000;

function parseDay(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function toDateKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function planDayCount(startDate: string, endDate: string): number {
  const start = parseDay(startDate);
  const end = parseDay(endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.round((end - start) / DAY_MS) + 1;
}

export function isPlanRangeValid(startDate: string, endDate: string): boolean {
  const days = planDayCount(startDate, endDate);
  return days >= PLAN_RULES.minDays && days <= PLAN_RULES.maxDays;
}

export function datesBetween(startDate: string, endDate: string): string[] {
  const days = planDayCount(startDate, endDate);
  if (days <= 0) return [];
  const start = parseDay(startDate);
  return Array.from({ length: days }, (_, index) => toDateKey(start + index * DAY_MS));
}

export function parseTargetAmount(input: string, unitsPerInput: number): number | null | undefined {
  const text = input.trim().replace(',', '.');
  if (!text) return undefined;
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;

  const amount = Math.round(Number(text) * unitsPerInput);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function defaultSessionType(sport: SportType): SessionType {
  return DEFAULT_SESSION_TYPE[sport] ?? 'cross_training';
}

export function sessionTypesForSport(sport: SportType): SessionType[] {
  if (sport === 'running') return RUNNING_SESSION_TYPES;
  if (sport === 'football') return ['football'];
  if (sport === 'strength') return ['strength'];
  return ['cross_training'];
}

export function focusOptionsForSport(sport: SportType): SessionFocus[] {
  if (sport === 'football') return FOOTBALL_FOCUSES;
  if (sport === 'strength') return STRENGTH_FOCUSES;
  return [];
}

export function isMultiFocusSport(sport: SportType): boolean {
  return sport === 'football';
}

export function defaultFocusForSport(sport: SportType): SessionFocus[] {
  return sport === 'strength' ? ['upper'] : [];
}

export function nextOrderForDate(
  sessions: PlanSession[],
  date: string,
  excludeId?: string,
): number {
  const orders = sessions
    .filter((session) => session.date === date && session.id !== excludeId)
    .map((session) => session.order);
  return orders.length === 0 ? 0 : Math.max(...orders) + 1;
}

export function applySessionDate(
  session: PlanSession,
  newDate: string,
  sessions: PlanSession[],
): Pick<PlanSession, 'date' | 'order' | 'rescheduledFrom' | 'status'> {
  if (newDate === session.date) {
    return {
      date: session.date,
      order: session.order,
      rescheduledFrom: session.rescheduledFrom,
      status: session.status,
    };
  }
  return {
    date: newDate,
    order: nextOrderForDate(sessions, newDate, session.id),
    rescheduledFrom: session.rescheduledFrom ?? session.date,
    status: 'rescheduled',
  };
}

function normalizeOrders(sessions: PlanSession[]): PlanSession[] {
  const ordered = [...sessions].sort(
    (a, b) => a.date.localeCompare(b.date) || a.order - b.order || a.createdAt.localeCompare(b.createdAt),
  );
  const counters = new Map<string, number>();
  return ordered.map((session) => {
    const order = counters.get(session.date) ?? 0;
    counters.set(session.date, order + 1);
    return { ...session, order };
  });
}

export function reviewDraft(meta: PlanDraftMeta, sessions: PlanSession[]): DraftReview {
  const blocking: DraftBlockingIssue[] = [];
  const activeSessions = sessions.filter((session) => session.sessionType !== 'rest');

  if (!meta.title.trim()) {
    blocking.push({ code: 'title_required' });
  }
  if (!isPlanRangeValid(meta.startDate, meta.endDate)) {
    blocking.push({ code: 'duration_out_of_range' });
  }
  if (activeSessions.length === 0) {
    blocking.push({ code: 'no_sessions' });
  }

  const untitled = activeSessions.filter((session) => !session.title.trim());
  if (untitled.length > 0) {
    blocking.push({
      code: 'session_title_required',
      sessionIds: untitled.map((session) => session.id),
    });
  }

  const warnings = isPlanRangeValid(meta.startDate, meta.endDate)
    ? validatePlanConstraints({
        plan: {
          startDate: meta.startDate,
          endDate: meta.endDate,
          goalType: meta.goalType,
        },
        sessions,
      }).filter((violation) => WARNING_CODES.has(violation.code))
    : [];

  return { blocking, warnings, canSave: blocking.length === 0 };
}

export interface BuiltPlan {
  plan: Plan;
  sessions: PlanSession[];
}

export function buildPlanFromDraft(
  meta: PlanDraftMeta,
  sessions: PlanSession[],
  now: Date = new Date(),
): BuiltPlan {
  const timestamp = now.toISOString();
  const planId = uuidv4();

  const plan: Plan = {
    id: planId,
    title: meta.title.trim(),
    goalType: meta.goalType,
    goalDescription: meta.goalDescription.trim() || undefined,
    targetRaceActivityId: meta.targetRaceActivityId || undefined,
    startDate: meta.startDate,
    endDate: meta.endDate,
    style: 'manual',
    source: 'manual',
    status: 'active',
    createdAt: timestamp,
    updatedAt: timestamp,
    schemaVersion: 1,
  };

  const nextSessions = normalizeOrders(sessions).map((session) => ({
    ...session,
    id: session.id || uuidv4(),
    planId,
    title: session.title.trim(),
    createdAt: session.createdAt || timestamp,
    updatedAt: timestamp,
  }));

  return { plan, sessions: nextSessions };
}
