import { describe, expect, it } from 'vitest';
import { activityFromPlanSession } from '../../src/core/dev/planActivity';
import type { PlanSession } from '../../src/core/models';

function session(items: PlanSession['items']): PlanSession {
  const now = '2026-12-15T08:00:00.000Z';
  return {
    id: 's1',
    planId: 'p1',
    date: '2026-12-15',
    order: 1,
    sport: 'strength',
    sessionType: 'strength',
    title: '核心训练',
    items,
    status: 'planned',
    createdAt: now,
    updatedAt: now,
  };
}

describe('activityFromPlanSession', () => {
  it('maps duration plan items to timed exercise sets', () => {
    const activity = activityFromPlanSession(
      session([
        { id: 'i1', name: '平板支撑', measure: 'duration', sets: 3, amount: 45 },
        { id: 'i2', name: '深蹲', measure: 'reps', sets: 2, amount: 5, weightKg: 80 },
      ]),
    );
    expect(activity.sportData.sport).toBe('strength');
    if (activity.sportData.sport !== 'strength') return;
    const [plank, squat] = activity.sportData.data.exercises;
    expect(plank.measure).toBe('duration');
    expect(plank.sets).toEqual([
      { durationSec: 45, weightKg: undefined },
      { durationSec: 45, weightKg: undefined },
      { durationSec: 45, weightKg: undefined },
    ]);
    expect(squat.measure).toBe('reps');
    expect(squat.sets).toEqual([
      { reps: 5, weightKg: 80 },
      { reps: 5, weightKg: 80 },
    ]);
    expect(activity.sportData.data.totalSets).toBe(5);
    expect(activity.sportData.data.totalVolumeKg).toBe(800);
  });
});
