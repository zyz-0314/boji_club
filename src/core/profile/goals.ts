import type { AthleteGoal } from '@/core/models/profile';
import { todayKey } from './validation';

export function isGoalExpired(goal: AthleteGoal, today = todayKey()): boolean {
  return goal.status === 'active' && !!goal.targetDate && goal.targetDate < today;
}

export function sortGoals(goals: AthleteGoal[]): AthleteGoal[] {
  return [...goals].sort((a, b) => {
    if (a.targetDate && b.targetDate) return a.targetDate.localeCompare(b.targetDate);
    if (a.targetDate) return -1;
    if (b.targetDate) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function splitGoals(
  goals: AthleteGoal[],
): { current: AthleteGoal[]; archived: AthleteGoal[] } {
  const current: AthleteGoal[] = [];
  const archived: AthleteGoal[] = [];
  for (const goal of goals) {
    if (goal.status === 'active') current.push(goal);
    else archived.push(goal);
  }
  return {
    current: sortGoals(current),
    archived: archived.sort((a, b) => {
      const aDate = a.achievedAt ?? a.createdAt;
      const bDate = b.achievedAt ?? b.createdAt;
      return bDate.localeCompare(aDate);
    }),
  };
}

/** Goals the coach should treat as current: active, dated today or later. */
export function goalsForCoach(goals: AthleteGoal[], today = todayKey()): AthleteGoal[] {
  return sortGoals(
    goals.filter(
      (goal) =>
        goal.status === 'active' &&
        (!goal.targetDate || goal.targetDate >= today),
    ),
  ).slice(0, 3);
}
