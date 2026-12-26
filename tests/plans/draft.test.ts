import { describe, expect, it } from 'vitest';
import type { PlanSession } from '../../src/core/models/plan';
import {
  applySessionDate,
  buildPlanFromDraft,
  datesBetween,
  defaultSessionType,
  isPlanRangeValid,
  nextOrderForDate,
  planDayCount,
  reviewDraft,
  type PlanDraftMeta,
} from '../../src/core/plans/draft';

const CREATED = '2026-12-13T00:00:00.000Z';

function meta(overrides: Partial<PlanDraftMeta> = {}): PlanDraftMeta {
  return {
    title: '冬训第一周',
    goalType: 'general',
    goalDescription: '',
    startDate: '2026-12-13',
    endDate: '2026-12-19',
    ...overrides,
  };
}

function session(overrides: Partial<PlanSession> = {}): PlanSession {
  return {
    id: 's-1',
    planId: '',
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

describe('plan draft helpers', () => {
  it('builds an inclusive date range and validates 7–14 days', () => {
    expect(datesBetween('2026-12-13', '2026-12-19')).toHaveLength(7);
    expect(datesBetween('2026-12-13', '2026-12-19')[6]).toBe('2026-12-19');
    expect(planDayCount('2026-12-13', '2026-12-13')).toBe(1);

    expect(isPlanRangeValid('2026-12-13', '2026-12-19')).toBe(true);
    expect(isPlanRangeValid('2026-12-13', '2026-12-18')).toBe(false);
    expect(isPlanRangeValid('2026-12-13', '2026-12-27')).toBe(false);
  });

  it('maps sports to sensible default session types', () => {
    expect(defaultSessionType('running')).toBe('easy');
    expect(defaultSessionType('strength')).toBe('strength');
    expect(defaultSessionType('football')).toBe('match');
    expect(defaultSessionType('hiking')).toBe('cross_training');
    expect(defaultSessionType('other')).toBe('cross_training');
  });

  it('finds the next order per date and stores reschedule origin', () => {
    const sessions = [
      session({ id: 'a', date: '2026-12-14', order: 0 }),
      session({ id: 'b', date: '2026-12-14', order: 1 }),
    ];

    expect(nextOrderForDate(sessions, '2026-12-14')).toBe(2);
    expect(nextOrderForDate(sessions, '2026-12-14', 'b')).toBe(1);
    expect(nextOrderForDate(sessions, '2026-12-15')).toBe(0);

    const moved = applySessionDate(
      session({ id: 'a', date: '2026-12-13', order: 0 }),
      '2026-12-14',
      sessions,
    );
    expect(moved.date).toBe('2026-12-14');
    expect(moved.order).toBe(2);
    expect(moved.rescheduledFrom).toBe('2026-12-13');
    expect(moved.status).toBe('rescheduled');

    const unmoved = applySessionDate(
      session({ id: 'a', date: '2026-12-14', order: 0, rescheduledFrom: '2026-12-12' }),
      '2026-12-14',
      sessions,
    );
    expect(unmoved.rescheduledFrom).toBe('2026-12-12');
    expect(unmoved.status).toBe('planned');
  });

  it('blocks incomplete drafts', () => {
    const review = reviewDraft(meta({ title: '  ' }), []);
    expect(review.canSave).toBe(false);
    expect(review.blocking.map((issue) => issue.code)).toContain('title_required');
    expect(review.blocking.map((issue) => issue.code)).toContain('no_sessions');

    const short = reviewDraft(meta({ endDate: '2026-12-15' }), [session()]);
    expect(short.blocking.map((issue) => issue.code)).toContain('duration_out_of_range');

    const untitled = reviewDraft(meta(), [session({ title: '  ' })]);
    expect(untitled.blocking.map((issue) => issue.code)).toContain('session_title_required');
  });

  it('warns without blocking when plan rules are violated', () => {
    const sessions = datesBetween('2026-12-13', '2026-12-19').map((date, index) =>
      session({ id: `s-${index}`, date, order: 0 }),
    );
    const review = reviewDraft(meta(), sessions);

    expect(review.canSave).toBe(true);
    expect(review.warnings.map((warning) => warning.code)).toContain('missing_rest_day');
  });

  it('builds a manual plan and normalizes sessions', () => {
    const built = buildPlanFromDraft(meta(), [
      session({ id: 'b', date: '2026-12-14', order: 5 }),
      session({ id: 'a', date: '2026-12-13', order: 3 }),
    ]);

    expect(built.plan.source).toBe('manual');
    expect(built.plan.style).toBe('manual');
    expect(built.plan.status).toBe('active');
    expect(built.sessions.every((entry) => entry.planId === built.plan.id)).toBe(true);
    expect(built.sessions[0]?.date).toBe('2026-12-13');
    expect(built.sessions[0]?.order).toBe(0);
    expect(built.sessions[1]?.order).toBe(0);
  });
});
