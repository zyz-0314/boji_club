import type { ExerciseMeasure, ExerciseSet, ExerciseSetEntry } from '@/core/models';

export const DEFAULT_EXERCISE_MEASURE: ExerciseMeasure = 'reps';

/** 将时长输入解析为秒：支持纯秒数（45）与分:秒（1:30）或时:分:秒。 */
export function parseSetDurationInput(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').map(Number);
    if (!parts.every(Number.isFinite)) return 0;
    if (parts.length === 2) return Math.max(0, Math.round(parts[0] * 60 + parts[1]));
    if (parts.length === 3) {
      return Math.max(0, Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]));
    }
    return 0;
  }
  const seconds = Number(trimmed);
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
}

export function formatSetDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export interface SetInput {
  reps: string;
  duration: string;
  weight: string;
}

/** 按计量方式把表单一行转成存储的组；无效返回 null。 */
export function buildSetEntry(measure: ExerciseMeasure, input: SetInput): ExerciseSetEntry | null {
  const weight = Number.parseFloat(input.weight);
  const weightKg = Number.isFinite(weight) && weight > 0 ? weight : undefined;
  if (measure === 'duration') {
    const durationSec = parseSetDurationInput(input.duration);
    return durationSec > 0 ? { durationSec, weightKg } : null;
  }
  const reps = Number.parseInt(input.reps, 10);
  return Number.isFinite(reps) && reps > 0 ? { reps, weightKg } : null;
}

/** 读取记录里动作的计量方式；旧记录按是否有 durationSec 推断，缺省 reps。 */
export function resolveExerciseMeasure(
  exercise: Pick<ExerciseSet, 'measure' | 'sets'>,
): ExerciseMeasure {
  if (exercise.measure === 'reps' || exercise.measure === 'duration') return exercise.measure;
  const hasDuration = exercise.sets.some((set) => (set.durationSec ?? 0) > 0);
  const hasReps = exercise.sets.some((set) => (set.reps ?? 0) > 0);
  return hasDuration && !hasReps ? 'duration' : 'reps';
}

/** 总容量只累计按次数计量的组（Σ 次数 × 重量）。 */
export function totalVolumeKg(exercises: Pick<ExerciseSet, 'sets'>[]): number {
  return exercises.reduce(
    (sum, exercise) =>
      sum +
      exercise.sets.reduce((setSum, set) => setSum + (set.reps ?? 0) * (set.weightKg ?? 0), 0),
    0,
  );
}
