import type { PlanSession } from '@/core/models';

export function planProgress(sessions: PlanSession[]) {
  const training = sessions.filter((session) => session.sessionType !== 'rest');
  return {
    total: training.length,
    completed: training.filter((session) => session.status === 'completed').length,
  };
}

export function sessionCompletionAction(session: PlanSession) {
  if (session.sessionType === 'rest') return null;
  if (session.status === 'planned' || session.status === 'rescheduled') return 'complete';
  // A linked activity has its own history. Undoing a plan-only mark does not edit it.
  if (session.status === 'completed' && !session.activityId) return 'undo';
  return null;
}
