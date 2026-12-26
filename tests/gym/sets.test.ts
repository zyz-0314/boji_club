import { describe, expect, it } from 'vitest';
import {
  buildSetEntry,
  formatSetDuration,
  parseSetDurationInput,
  resolveExerciseMeasure,
  totalVolumeKg,
} from '../../src/core/gym/sets';
import { findGymExercise } from '../../src/core/gym/catalog';

describe('set measure helpers', () => {
  it('parses duration input as seconds or m:ss', () => {
    expect(parseSetDurationInput('45')).toBe(45);
    expect(parseSetDurationInput('1:30')).toBe(90);
    expect(parseSetDurationInput('1:02:03')).toBe(3723);
    expect(parseSetDurationInput('')).toBe(0);
    expect(parseSetDurationInput('abc')).toBe(0);
    expect(parseSetDurationInput('1:xx')).toBe(0);
  });

  it('formats set duration as seconds below a minute and m:ss above', () => {
    expect(formatSetDuration(45)).toBe('45s');
    expect(formatSetDuration(60)).toBe('1:00');
    expect(formatSetDuration(90)).toBe('1:30');
    expect(formatSetDuration(125)).toBe('2:05');
  });

  it('builds set entries according to measure', () => {
    expect(buildSetEntry('reps', { reps: '8', duration: '99', weight: '90' })).toEqual({
      reps: 8,
      weightKg: 90,
    });
    expect(buildSetEntry('duration', { reps: '8', duration: '1:30', weight: '' })).toEqual({
      durationSec: 90,
      weightKg: undefined,
    });
    expect(buildSetEntry('duration', { reps: '', duration: '0', weight: '10' })).toBeNull();
    expect(buildSetEntry('reps', { reps: '', duration: '45', weight: '' })).toBeNull();
    expect(
      buildSetEntry('duration', { reps: '', duration: '45', weight: '10' }),
    ).toEqual({ durationSec: 45, weightKg: 10 });
  });

  it('resolves stored measure with legacy fallbacks', () => {
    expect(resolveExerciseMeasure({ measure: 'duration', sets: [{ reps: 10 }] })).toBe('duration');
    expect(resolveExerciseMeasure({ measure: 'reps', sets: [{ durationSec: 45 }] })).toBe('reps');
    expect(resolveExerciseMeasure({ sets: [{ reps: 10 }] })).toBe('reps');
    expect(resolveExerciseMeasure({ sets: [{ reps: 8 }, { reps: 8, durationSec: 5 }] })).toBe(
      'reps',
    );
    expect(resolveExerciseMeasure({ sets: [{ durationSec: 45 }, { durationSec: 60 }] })).toBe(
      'duration',
    );
    expect(resolveExerciseMeasure({ sets: [] })).toBe('reps');
  });

  it('excludes timed sets from total volume', () => {
    expect(
      totalVolumeKg([
        {
          sets: [
            { reps: 5, weightKg: 90 },
            { reps: 5, weightKg: 90 },
            { durationSec: 60, weightKg: 10 },
          ],
        },
      ]),
    ).toBe(900);
  });

  it('marks timed built-in exercises in the catalog', () => {
    for (const name of ['平板支撑', '侧平板支撑', '哥本哈根平板支撑', '靠墙静蹲', '悬垂']) {
      expect(findGymExercise(name)?.measure).toBe('duration');
    }
    expect(findGymExercise('卷腹')?.measure).toBeUndefined();
  });
});
