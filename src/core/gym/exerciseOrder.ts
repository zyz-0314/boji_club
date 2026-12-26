import type { StrengthBodyPart } from '@/core/models';
import { exercisesForPart, type GymExerciseDef } from './catalog';

const STORAGE_KEY = 'boji.gym.exerciseOrder.v1';

export type ExerciseOrder = Partial<Record<StrengthBodyPart, string[]>>;

export function loadExerciseOrder(): ExerciseOrder {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const order: ExerciseOrder = {};
    for (const [part, ids] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(ids)) continue;
      order[part as StrengthBodyPart] = ids.filter((id): id is string => typeof id === 'string');
    }
    return order;
  } catch {
    return {};
  }
}

export function saveExerciseOrder(part: StrengthBodyPart, ids: string[]): ExerciseOrder {
  const order = { ...loadExerciseOrder(), [part]: ids };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  } catch {
    // Storage can be unavailable; the picker still honours the in-memory order.
  }
  return order;
}

/** 保存过的动作排在前，其余按目录默认顺序补在后面；自定义动作附在默认动作之后。 */
export function orderedExercisesForPart(
  part: StrengthBodyPart,
  order: ExerciseOrder,
  extra: GymExerciseDef[] = [],
): GymExerciseDef[] {
  const defaults = [...exercisesForPart(part), ...extra];
  const remaining = new Map(defaults.map((exercise) => [exercise.id, exercise]));
  const result: GymExerciseDef[] = [];
  for (const id of order[part] ?? []) {
    const exercise = remaining.get(id);
    if (!exercise) continue;
    result.push(exercise);
    remaining.delete(id);
  }
  for (const exercise of defaults) {
    if (remaining.has(exercise.id)) result.push(exercise);
  }
  return result;
}
