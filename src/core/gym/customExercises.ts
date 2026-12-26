import { v4 as uuidv4 } from 'uuid';
import type { ExerciseMeasure, StrengthBodyPart } from '@/core/models';
import { ALL_PARTS, type GymExerciseDef } from './catalog';

export interface CustomExercise {
  id: string;
  name: string;
  bodyPart: StrengthBodyPart;
  measure: ExerciseMeasure;
  createdAt: string;
}

const STORAGE_KEY = 'boji.gym.customExercises.v1';

function isBodyPart(value: unknown): value is StrengthBodyPart {
  return typeof value === 'string' && (ALL_PARTS as string[]).includes(value);
}

function isMeasure(value: unknown): value is ExerciseMeasure {
  return value === 'reps' || value === 'duration';
}

export function loadCustomExercises(): CustomExercise[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry): CustomExercise[] => {
      if (!entry || typeof entry !== 'object') return [];
      const record = entry as Record<string, unknown>;
      const name = typeof record.name === 'string' ? record.name.trim() : '';
      if (!name || !isBodyPart(record.bodyPart)) return [];
      return [
        {
          id: typeof record.id === 'string' ? record.id : `custom-${uuidv4()}`,
          name,
          bodyPart: record.bodyPart,
          measure: isMeasure(record.measure) ? record.measure : 'reps',
          createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
        },
      ];
    });
  } catch {
    return [];
  }
}

function persist(exercises: CustomExercise[]): CustomExercise[] {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(exercises));
  } catch {
    // Storage can be unavailable; the in-memory list still works for this session.
  }
  return exercises;
}

/** 同名同部位的重复动作只保留一条。 */
export function addCustomExercise(
  name: string,
  bodyPart: StrengthBodyPart,
  measure: ExerciseMeasure = 'reps',
): { exercises: CustomExercise[]; exercise: CustomExercise } {
  const trimmed = name.trim();
  const existing = loadCustomExercises();
  const match = existing.find(
    (exercise) =>
      exercise.bodyPart === bodyPart && exercise.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (match) return { exercises: existing, exercise: match };
  const exercise: CustomExercise = {
    id: `custom-${uuidv4()}`,
    name: trimmed,
    bodyPart,
    measure,
    createdAt: new Date().toISOString(),
  };
  const exercises = persist([...existing, exercise]);
  return { exercises, exercise };
}

export function removeCustomExercise(id: string): CustomExercise[] {
  return persist(loadCustomExercises().filter((exercise) => exercise.id !== id));
}

export function customExercisesForPart(
  exercises: CustomExercise[],
  part: StrengthBodyPart,
): CustomExercise[] {
  return exercises.filter((exercise) => exercise.bodyPart === part);
}

export function toGymExerciseDef(exercise: CustomExercise): GymExerciseDef {
  return {
    id: exercise.id,
    zh: exercise.name,
    en: exercise.name,
    targetsZh: '',
    targetsEn: '',
    parts: [exercise.bodyPart],
    measure: exercise.measure,
  };
}
