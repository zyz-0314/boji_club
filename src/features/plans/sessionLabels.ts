import type { TFunction } from 'i18next';
import type { PlanSession } from '@/core/models';

type SessionLabelInput = Pick<PlanSession, 'sessionType' | 'focus'>;

export function sessionTypeLabel(session: SessionLabelInput, t: TFunction): string {
  const focus = session.focus ?? [];
  if (focus.length > 0) {
    return focus.map((key) => t(`plans.sessionFocus.${key}`)).join(' / ');
  }
  return t(`plans.sessionTypes.${session.sessionType}`);
}
