import { describe, expect, it } from 'vitest';
import { AI_BUDGETS } from '../../src/core/ai/budgets';
import { buildDataContext } from '../../src/core/ai/context';
import { activityDetail } from '../../src/core/ai/tools';
import type { Activity } from '../../src/core/models/activity';
import { fixtureRunning } from '../fixtures/activities';

function daysAgo(days: number): string {
  const date = new Date('2026-12-12T08:00:00+08:00');
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

describe('AI budgets', () => {
  it('keeps the documented numbers in code', () => {
    expect(AI_BUDGETS).toMatchObject({
      notesChars: 2000,
      recentActivities: 10,
      recentRaces: 5,
      maxToolRounds: 2,
      maxCallsPerRound: 6,
    });
  });

  it('truncates notes in activity detail', () => {
    const activity: Activity = { ...fixtureRunning, notes: 'x'.repeat(3000) };
    const detail = activityDetail(activity) as { notes?: string };
    expect(detail.notes).toHaveLength(AI_BUDGETS.notesChars);
  });

  it('pre-injects at most 10 recent activities', () => {
    const activities: Activity[] = Array.from({ length: 15 }, (_, index) => ({
      ...fixtureRunning,
      id: `bulk-${index}`,
      startAt: daysAgo(index),
    }));
    const block = buildDataContext(activities, new Date('2026-12-12T08:00:00+08:00'));
    expect(block).toContain(`最近 ${AI_BUDGETS.recentActivities} 条`);
    expect(block).not.toContain('最近 15 条');
  });
});
