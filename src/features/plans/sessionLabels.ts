import type { TFunction } from 'i18next';
import type { PlanSession, SessionStatus } from '@/core/models';
import { formatDistance } from '@/core/utils/format';

type SessionLabelInput = Pick<PlanSession, 'sessionType' | 'focus'>;

export function sessionStatusKey(status: SessionStatus) {
  return `plans.status${status.charAt(0).toUpperCase()}${status.slice(1)}`;
}

export function planSessionAnchor(sessionId: string) {
  return `session-${sessionId}`;
}

export function sessionTypeLabel(session: SessionLabelInput, t: TFunction): string {
  const focus = session.focus ?? [];
  if (focus.length > 0) {
    return focus.map((key) => t(`plans.sessionFocus.${key}`)).join(' / ');
  }
  return t(`plans.sessionTypes.${session.sessionType}`);
}

export function sessionVolumeLabel(target: PlanSession['target'], t: TFunction): string {
  const distance = target?.distanceM ? formatDistance(target.distanceM) : '';
  const duration = target?.durationSec
    ? `${Number((target.durationSec / 60).toFixed(2))} ${t('common.minutes')}`
    : '';
  return [distance, duration].filter(Boolean).join(' · ');
}

export function sessionStatusChipClass(status: SessionStatus): string {
  switch (status) {
    case 'planned':
      return 'bg-accent-muted text-accent-text';
    case 'completed':
      return 'bg-success/10 text-success';
    case 'partial':
      return 'bg-warning/10 text-warning';
    case 'missed':
      return 'bg-danger/10 text-danger';
    case 'skipped':
      return 'bg-surface-2 text-text-3';
    case 'rescheduled':
      return 'bg-[#E4572E] text-[#14161A]';
  }
}
