import { describe, expect, it } from 'vitest';
import type { Plan, PlanSession } from '../../src/core/models/plan';
import { validatePlanConstraints } from '../../src/core/plans/constraints';

function plan(overrides: Partial<Plan> = {}): Pick<Plan, 'startDate' | 'endDate' | 'goalType'> {
  return {
    startDate: '2026-12-07',
    endDate: '2026-12-13',
    goalType: 'general',
    ...overrides,
  };
}

function session(
  id: string,
  date: string,
  overrides: Partial<PlanSession> = {},
): PlanSession {
  return {
    id,
    planId: 'p1',
    date,
    order: 0,
    sport: 'running',
    sessionType: 'easy',
    title: '轻松跑',
    target: { durationSec: 1800 },
    status: 'planned',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function codes(result: ReturnType<typeof validatePlanConstraints>): string[] {
  return result.map((violation) => violation.code);
}

describe('plan constraints', () => {
  it('accepts a 7-day plan with rest days and spaced hard sessions', () => {
    const result = validatePlanConstraints({
      plan: plan(),
      sessions: [
        session('s1', '2026-12-07', { sessionType: 'easy' }),
        session('s2', '2026-12-09', { sessionType: 'tempo' }),
        session('s3', '2026-12-11', { sessionType: 'easy' }),
      ],
    });
    expect(result).toEqual([]);
  });

  it('rejects plans shorter than 7 days', () => {
    const result = validatePlanConstraints({
      plan: plan({ endDate: '2026-12-11' }),
      sessions: [session('s1', '2026-12-07')],
    });
    expect(codes(result)).toContain('duration_out_of_range');
  });

  it('requires at least one rest day per 7-day window', () => {
    const dates = [
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ];
    const result = validatePlanConstraints({
      plan: plan(),
      sessions: dates.map((date, index) => session(`s${index}`, date)),
    });
    expect(codes(result)).toContain('missing_rest_day');
  });

  it('keeps hard sessions at least 48 hours apart', () => {
    const result = validatePlanConstraints({
      plan: plan(),
      sessions: [
        session('s1', '2026-12-08', { sessionType: 'interval' }),
        session('s2', '2026-12-09', { sessionType: 'tempo' }),
      ],
    });
    expect(codes(result)).toContain('hard_sessions_too_close');
  });

  it('requires a taper in the final week of a goal-race plan', () => {
    const sessions = [
      session('p1', '2026-12-08', { target: { durationSec: 3600 } }),
      session('p2', '2026-12-10', { target: { durationSec: 3600 } }),
      session('l1', '2026-12-15', { target: { durationSec: 3600 } }),
      session('l2', '2026-12-17', { target: { durationSec: 3600 } }),
    ];
    const result = validatePlanConstraints({
      plan: plan({ startDate: '2026-12-08', endDate: '2026-12-21', goalType: 'race' }),
      sessions,
    });
    expect(codes(result)).toContain('missing_taper');
  });

  it('accepts a goal-race plan that tapers', () => {
    const sessions = [
      session('p1', '2026-12-08', { target: { durationSec: 3600 } }),
      session('p2', '2026-12-10', { target: { durationSec: 3600 } }),
      session('l1', '2026-12-15', { target: { durationSec: 900 } }),
      session('l2', '2026-12-17', { target: { durationSec: 900 } }),
    ];
    const result = validatePlanConstraints({
      plan: plan({ startDate: '2026-12-08', endDate: '2026-12-21', goalType: 'race' }),
      sessions,
    });
    expect(codes(result)).not.toContain('missing_taper');
  });

  it('rejects sessions on unavailable weekdays', () => {
    // 2026-12-07 is a Monday (1).
    const result = validatePlanConstraints({
      plan: plan(),
      sessions: [session('s1', '2026-12-07')],
      unavailableDays: [1],
    });
    expect(codes(result)).toContain('unavailable_day');
  });

  it('requires sport, session type and title', () => {
    const result = validatePlanConstraints({
      plan: plan(),
      sessions: [session('s1', '2026-12-07', { title: '' })],
    });
    expect(codes(result)).toContain('missing_fields');
  });
});
