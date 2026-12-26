import type { Plan, PlanSession, SessionType } from '../models/plan';

export const PLAN_RULES = {
  minDays: 7,
  maxDays: 14,
  hardSessionGapDays: 2, // >= 48h between hard sessions
  taperRatio: 1, // last week volume must be strictly below the previous week
} as const;

export type PlanViolationCode =
  | 'duration_out_of_range'
  | 'missing_rest_day'
  | 'hard_sessions_too_close'
  | 'missing_taper'
  | 'unavailable_day'
  | 'missing_fields';

export interface PlanViolation {
  code: PlanViolationCode;
  message: string;
  date?: string;
  sessionIds?: string[];
}

export interface PlanConstraintInput {
  plan: Pick<Plan, 'startDate' | 'endDate' | 'goalType'>;
  sessions: PlanSession[];
  /** 0 = Sunday … 6 = Saturday */
  unavailableDays?: number[];
}

const HARD_TYPES: ReadonlySet<SessionType> = new Set([
  'tempo',
  'interval',
  'race_pace',
  'match',
]);

function dayMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function daysBetween(startDate: string, endDate: string): number {
  return Math.round((dayMs(endDate) - dayMs(startDate)) / 86_400_000) + 1;
}

function addDays(date: string, days: number): string {
  return new Date(dayMs(date) + days * 86_400_000).toISOString().slice(0, 10);
}

function weekdayOf(date: string): number {
  return new Date(dayMs(date)).getUTCDay();
}

function plannedVolumeSec(sessions: PlanSession[]): number {
  return sessions.reduce((sum, session) => sum + (session.target?.durationSec ?? 0), 0);
}

/** Encodes docs/02-data/plan-model.md §7.4 and docs/03-ai/features.md §7.4. */
export function validatePlanConstraints(input: PlanConstraintInput): PlanViolation[] {
  const { plan, sessions, unavailableDays = [] } = input;
  const violations: PlanViolation[] = [];
  const days = daysBetween(plan.startDate, plan.endDate);

  if (days < PLAN_RULES.minDays || days > PLAN_RULES.maxDays) {
    violations.push({
      code: 'duration_out_of_range',
      message: `计划长度必须在 ${PLAN_RULES.minDays}–${PLAN_RULES.maxDays} 天之间，当前 ${days} 天`,
    });
  }

  for (const session of sessions) {
    if (!session.sport || !session.sessionType || !session.title.trim()) {
      violations.push({
        code: 'missing_fields',
        message: '课次缺少运动、类型或标题',
        sessionIds: [session.id],
      });
    }
    if (unavailableDays.includes(weekdayOf(session.date))) {
      violations.push({
        code: 'unavailable_day',
        message: '课次安排在用户不可用的训练日',
        date: session.date,
        sessionIds: [session.id],
      });
    }
  }

  // Every full 7-day window needs at least one day without a non-rest session.
  for (let offset = 0; offset + 7 <= days; offset += 7) {
    const windowStart = addDays(plan.startDate, offset);
    const windowEnd = addDays(plan.startDate, offset + 6);
    const trainingDates = new Set(
      sessions
        .filter((s) => s.sessionType !== 'rest' && s.date >= windowStart && s.date <= windowEnd)
        .map((s) => s.date),
    );
    if (trainingDates.size >= 7) {
      violations.push({
        code: 'missing_rest_day',
        message: '每 7 天至少需要 1 天休息',
        date: windowStart,
      });
    }
  }

  const hard = sessions
    .filter((s) => HARD_TYPES.has(s.sessionType))
    .sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < hard.length; i += 1) {
    const prev = hard[i - 1];
    const curr = hard[i];
    const gap = Math.round((dayMs(curr.date) - dayMs(prev.date)) / 86_400_000);
    if (gap < PLAN_RULES.hardSessionGapDays) {
      violations.push({
        code: 'hard_sessions_too_close',
        message: `高强度课次间隔需 ≥ 48 小时（当前 ${curr.date} 与 ${prev.date}）`,
        date: curr.date,
        sessionIds: [prev.id, curr.id],
      });
    }
  }

  // Goal race plans of two weeks must taper in the final week.
  if (plan.goalType === 'race' && days >= 14) {
    const lastWeek = sessions.filter(
      (s) => s.date > addDays(plan.endDate, -7) && s.date <= plan.endDate,
    );
    const prevWeek = sessions.filter(
      (s) => s.date > addDays(plan.endDate, -14) && s.date <= addDays(plan.endDate, -7),
    );
    const last = plannedVolumeSec(lastWeek);
    const prev = plannedVolumeSec(prevWeek);
    if (prev > 0 && last >= prev * PLAN_RULES.taperRatio) {
      violations.push({
        code: 'missing_taper',
        message: '目标赛事前 1 周需要减量（最后一周总量应低于前一周）',
        date: plan.endDate,
      });
    }
  }

  return violations;
}
