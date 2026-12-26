import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addCustomExercise,
  customExercisesForPart,
  loadCustomExercises,
  removeCustomExercise,
  toGymExerciseDef,
} from '../../src/core/gym/customExercises';
import { orderedExercisesForPart } from '../../src/core/gym/exerciseOrder';

const STORAGE_KEY = 'boji.gym.customExercises.v1';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

describe('custom exercises', () => {
  it('saves a name and body part, then loads it back', () => {
    const { exercise } = addCustomExercise(' 地雷管推举 ', 'shoulders');
    expect(exercise.name).toBe('地雷管推举');
    expect(exercise.bodyPart).toBe('shoulders');
    expect(exercise.id).toMatch(/^custom-/);
    expect(loadCustomExercises()).toEqual([exercise]);
  });

  it('dedupes the same name and body part, case-insensitively', () => {
    const first = addCustomExercise('Sled Push', 'quads').exercise;
    const second = addCustomExercise('sled push', 'quads').exercise;
    expect(second.id).toBe(first.id);
    expect(loadCustomExercises()).toHaveLength(1);
  });

  it('allows the same name on a different body part', () => {
    addCustomExercise('负重行走', 'forearms');
    addCustomExercise('负重行走', 'calves');
    expect(loadCustomExercises()).toHaveLength(2);
    expect(customExercisesForPart(loadCustomExercises(), 'calves')).toHaveLength(1);
  });

  it('ignores malformed entries on load', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { name: '', bodyPart: 'chest' },
        { name: '无部位' },
        { name: '好动作', bodyPart: 'chest' },
        { name: '坏部位', bodyPart: 'not-a-part' },
      ]),
    );
    const list = loadCustomExercises();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('好动作');
  });

  it('removes a custom exercise', () => {
    const { exercise } = addCustomExercise('器械夹腿', 'adductors');
    expect(removeCustomExercise(exercise.id)).toEqual([]);
    expect(loadCustomExercises()).toEqual([]);
  });

  it('stores the measure and defaults legacy entries to reps', () => {
    const timed = addCustomExercise('负重平板', 'deep_core', 'duration').exercise;
    expect(timed.measure).toBe('duration');
    expect(toGymExerciseDef(timed).measure).toBe('duration');

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ id: 'custom-old', name: '老动作', bodyPart: 'chest' }]),
    );
    expect(loadCustomExercises()[0].measure).toBe('reps');
  });

  it('appends custom exercises to the picker list and honours saved order', () => {
    const custom = addCustomExercise('我的动作', 'chest').exercise;
    const def = toGymExerciseDef(custom);
    const defaults = orderedExercisesForPart('chest', {}, [def]);
    expect(defaults.at(-1)?.id).toBe(custom.id);

    const ordered = orderedExercisesForPart(
      'chest',
      { chest: [custom.id, 'incline-dumbbell-press'] },
      [def],
    );
    expect(ordered[0].id).toBe(custom.id);
    expect(ordered[1].id).toBe('incline-dumbbell-press');
    expect(ordered.filter((entry) => entry.id === custom.id)).toHaveLength(1);
  });
});
