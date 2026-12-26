import type { EffectiveRecord } from '@/core/models/profile';
import { formatDistance, formatDuration } from '@/core/utils/format';

export interface RecordValueParts {
  value: string;
  unit?: string;
}

export function formatRecordValue(
  record: EffectiveRecord,
  t: (key: string) => string,
): RecordValueParts {
  switch (record.unit) {
    case 'time':
      return { value: formatDuration(record.value) };
    case 'score':
      return { value: String(record.value), unit: t('profile.ratingUnit') };
    case 'kg':
      return {
        value: Number.isInteger(record.value) ? String(record.value) : record.value.toFixed(1),
        unit: 'kg',
      };
    case 'm':
      return { value: formatDistance(record.value) };
    default:
      return { value: String(record.value), unit: record.manual?.unit };
  }
}

/** `2026-12-13` → `12/13` */
export function formatCompactDate(dateOnly: string): string {
  const [, month, day] = dateOnly.split('-');
  return month && day ? `${month}/${day}` : dateOnly;
}

/** `2026-12-13` → `{ year: '2026', monthDay: '12.13' }` */
export function formatGoalDate(dateOnly: string | undefined): { year?: string; monthDay?: string } {
  if (!dateOnly) return {};
  const [year, month, day] = dateOnly.split('-');
  return { year, monthDay: month && day ? `${month}.${day}` : undefined };
}
