import type { SportType, StrengthBodyGroup } from './activity';

export type PlanGoalType = 'race' | 'fitness' | 'general';
export type PlanSource = 'ai' | 'manual';
export type PlanStatus = 'draft' | 'active' | 'completed' | 'archived';

export interface Plan {
  id: string;
  title: string;
  goalType: PlanGoalType;
  goalDescription?: string;
  targetRaceActivityId?: string;
  startDate: string;
  endDate: string;
  style: string;
  source: PlanSource;
  status: PlanStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  schemaVersion: number;
}

export type SessionStatus =
  | 'planned'
  | 'completed'
  | 'partial'
  | 'missed'
  | 'skipped'
  | 'rescheduled';

export type SessionType =
  | 'easy'
  | 'long'
  | 'tempo'
  | 'interval'
  | 'recovery'
  | 'race_pace'
  | 'strength'
  | 'football'
  | 'match'
  | 'cross_training'
  | 'rest';

export type FootballFocus =
  | 'shooting'
  | 'ball_control'
  | 'weak_foot'
  | 'passing'
  | 'conditioning';

export type SessionFocus = FootballFocus | StrengthBodyGroup;

export interface SessionTarget {
  durationSec?: number;
  distanceM?: number;
  paceRangeSecPerKm?: [number, number];
  hrZone?: 1 | 2 | 3 | 4 | 5;
  rpeRange?: [number, number];
}

export interface PlanItem {
  id: string;
  name: string;
  nameEn?: string;
  measure: 'reps' | 'duration' | 'distance';
  sets: number;
  amount: number;
  weightKg?: number;
  note?: string;
}

export interface PlanSession {
  id: string;
  planId: string;
  date: string;
  order: number;
  sport: SportType;
  sessionType: SessionType;
  /** 按运动选择的训练重点：足球为多选训练内容，健身为训练分类。 */
  focus?: SessionFocus[];
  title: string;
  description?: string;
  target?: SessionTarget;
  items?: PlanItem[];
  aiRationale?: string;
  status: SessionStatus;
  activityId?: string;
  rescheduledFrom?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlanWithSessions extends Plan {
  sessions: PlanSession[];
}

export function completionRate(sessions: PlanSession[], today: string): number {
  const settled = sessions.filter(
    (s) =>
      s.sessionType !== 'rest' &&
      s.date <= today &&
      ['completed', 'partial', 'missed', 'skipped'].includes(s.status),
  );
  if (settled.length === 0) return 0;
  const completed = settled.filter((s) => s.status === 'completed').length;
  return completed / settled.length;
}
