import type { Activity, StrengthBodyPart } from '@/core/models';
import { findGymExercise } from './catalog';

export type MuscleGroupKey =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'core'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'adductors'
  | 'calves';

export const MUSCLE_GROUPS: MuscleGroupKey[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'core',
  'glutes',
  'quads',
  'hamstrings',
  'adductors',
  'calves',
];

const GROUP_PARTS: Record<MuscleGroupKey, StrengthBodyPart[]> = {
  chest: ['chest'],
  back: ['back', 'traps', 'erectors'],
  shoulders: ['shoulders', 'rotator_cuff'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearms'],
  core: ['abs', 'obliques', 'deep_core', 'hip_flexors'],
  glutes: ['glutes'],
  quads: ['quads'],
  hamstrings: ['hamstrings'],
  adductors: ['adductors', 'hip_abductors'],
  calves: ['calves', 'tibialis'],
};

export function muscleGroupOfPart(part: StrengthBodyPart): MuscleGroupKey {
  const group = MUSCLE_GROUPS.find((key) => GROUP_PARTS[key].includes(part));
  return group ?? 'core';
}

export interface MuscleLoad {
  sets: Record<MuscleGroupKey, number>;
  exercises: Record<MuscleGroupKey, string[]>;
  sessions: number;
  totalSets: number;
}

function emptyCounts(): Record<MuscleGroupKey, number> {
  return Object.fromEntries(MUSCLE_GROUPS.map((key) => [key, 0])) as Record<
    MuscleGroupKey,
    number
  >;
}

function emptyLists(): Record<MuscleGroupKey, string[]> {
  const lists = {} as Record<MuscleGroupKey, string[]>;
  for (const key of MUSCLE_GROUPS) lists[key] = [];
  return lists;
}

export function summarizeMuscleLoad(
  activities: Activity[],
  start: Date,
  end: Date,
): MuscleLoad {
  const from = start.getTime();
  const to = end.getTime();
  const sets = emptyCounts();
  const exercises = emptyLists();
  let sessions = 0;
  let totalSets = 0;

  for (const activity of activities) {
    if (activity.sport !== 'strength' || activity.sportData.sport !== 'strength') continue;
    const when = new Date(activity.startAt).getTime();
    if (when < from || when >= to) continue;
    sessions += 1;
    const strength = activity.sportData.data;
    const fallbackPart = strength.bodyParts?.length === 1 ? strength.bodyParts[0] : undefined;

    for (const exercise of strength.exercises) {
      if (exercise.sets.length === 0) continue;
      const def = findGymExercise(exercise.nameEn ?? exercise.name);
      const part = exercise.bodyPart ?? def?.parts[0] ?? fallbackPart;
      if (!part) continue;
      const group = muscleGroupOfPart(part);
      sets[group] += exercise.sets.length;
      totalSets += exercise.sets.length;
      const names = exercises[group];
      if (!names.includes(exercise.name)) names.push(exercise.name);
    }
  }

  return { sets, exercises, sessions, totalSets };
}

/** 周 / 月两套组数阈值；返回 0（无）或 1–5。 */
export function muscleLevel(count: number, mode: 'week' | 'month'): 0 | 1 | 2 | 3 | 4 | 5 {
  if (count <= 0) return 0;
  const thresholds = mode === 'week' ? [2, 5, 9, 14] : [8, 20, 40, 60];
  if (count <= thresholds[0]) return 1;
  if (count <= thresholds[1]) return 2;
  if (count <= thresholds[2]) return 3;
  if (count <= thresholds[3]) return 4;
  return 5;
}
