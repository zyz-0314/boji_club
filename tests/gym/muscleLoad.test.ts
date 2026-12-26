import { describe, expect, it } from 'vitest';
import type { Activity, StrengthBodyPart } from '../../src/core/models/activity';
import { muscleGroupOfPart, muscleLevel, summarizeMuscleLoad } from '../../src/core/gym/muscleLoad';

function strengthActivity(
  id: string,
  startAt: string,
  exercises: { name: string; bodyPart?: StrengthBodyPart; sets: number }[],
): Activity {
  return {
    id,
    kind: 'training',
    sport: 'strength',
    startAt,
    durationSec: 0,
    timezone: 'Asia/Shanghai',
    source: 'manual',
    metrics: {},
    tags: [],
    improvementAreas: [],
    gearIds: [],
    sportData: {
      sport: 'strength',
      data: {
        exercises: exercises.map((exercise) => ({
          name: exercise.name,
          bodyPart: exercise.bodyPart,
          sets: Array.from({ length: exercise.sets }, () => ({ reps: 8 })),
        })),
      },
    },
    createdAt: startAt,
    updatedAt: startAt,
    schemaVersion: 1,
  } as Activity;
}

describe('muscle load', () => {
  it('maps the 20 body parts onto 12 muscle groups', () => {
    expect(muscleGroupOfPart('traps')).toBe('back');
    expect(muscleGroupOfPart('erectors')).toBe('back');
    expect(muscleGroupOfPart('deep_core')).toBe('core');
    expect(muscleGroupOfPart('hip_flexors')).toBe('core');
    expect(muscleGroupOfPart('hip_abductors')).toBe('adductors');
    expect(muscleGroupOfPart('tibialis')).toBe('calves');
    expect(muscleGroupOfPart('rotator_cuff')).toBe('shoulders');
  });

  it('counts only strength sessions inside the period', () => {
    const activities = [
      strengthActivity('a', '2026-12-08T19:00:00+08:00', [
        { name: '平板杠铃卧推', bodyPart: 'chest', sets: 3 },
        { name: '平板支撑', bodyPart: 'deep_core', sets: 2 },
      ]),
      strengthActivity('b', '2026-12-10T19:00:00+08:00', [
        { name: '杠铃深蹲', bodyPart: 'quads', sets: 4 },
        { name: '站姿提踵', bodyPart: 'calves', sets: 2 },
      ]),
      strengthActivity('outside', '2026-11-01T19:00:00+08:00', [
        { name: '引体向上', bodyPart: 'back', sets: 5 },
      ]),
    ];
    const load = summarizeMuscleLoad(
      activities,
      new Date('2026-12-07T00:00:00+08:00'),
      new Date('2026-12-14T00:00:00+08:00'),
    );
    expect(load.sessions).toBe(2);
    expect(load.totalSets).toBe(11);
    expect(load.sets.chest).toBe(3);
    expect(load.sets.core).toBe(2);
    expect(load.sets.quads).toBe(4);
    expect(load.sets.calves).toBe(2);
    expect(load.sets.back).toBe(0);
    expect(load.exercises.chest).toEqual(['平板杠铃卧推']);
  });

  it('falls back to the catalog when an exercise has no body part', () => {
    const activities = [
      strengthActivity('a', '2026-12-08T19:00:00+08:00', [
        { name: '绳索面拉', sets: 3 },
      ]),
    ];
    const load = summarizeMuscleLoad(
      activities,
      new Date('2026-12-07T00:00:00+08:00'),
      new Date('2026-12-14T00:00:00+08:00'),
    );
    expect(load.sets.back).toBe(3);
  });

  it('uses different set thresholds for week and month', () => {
    expect(muscleLevel(0, 'week')).toBe(0);
    expect(muscleLevel(2, 'week')).toBe(1);
    expect(muscleLevel(4, 'week')).toBe(2);
    expect(muscleLevel(4, 'month')).toBe(1);
    expect(muscleLevel(30, 'month')).toBe(3);
    expect(muscleLevel(80, 'month')).toBe(5);
  });
});
