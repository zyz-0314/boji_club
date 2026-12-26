import { useTranslation } from 'react-i18next';
import type { WeekdayIndex } from '@/core/models/profile';
import { cn } from '@/shared/cn';

const DAYS: WeekdayIndex[] = [0, 1, 2, 3, 4, 5, 6];

interface WeekdayPickerProps {
  value: WeekdayIndex[];
  onChange: (value: WeekdayIndex[]) => void;
  label: string;
}

export function WeekdayPicker({ value, onChange, label }: WeekdayPickerProps) {
  const { t } = useTranslation();

  const toggle = (day: WeekdayIndex) => {
    if (value.includes(day)) {
      onChange(value.filter((item) => item !== day));
      return;
    }
    onChange([...value, day].sort((a, b) => a - b));
  };

  return (
    <div role="group" aria-label={label} className="grid grid-cols-7 gap-1">
      {DAYS.map((day) => {
        const active = value.includes(day);
        return (
          <button
            key={day}
            type="button"
            role="checkbox"
            aria-checked={active}
            aria-label={t(`weekdays.long.${day}`)}
            onClick={() => toggle(day)}
            className={cn(
              'flex h-10 min-w-0 flex-col items-center justify-center rounded-[2px] border transition-colors duration-150 ease-standard',
              active
                ? 'border-accent bg-accent text-bg'
                : 'border-border bg-surface-raised text-text-2 hover:border-text-3 hover:text-text',
            )}
          >
            <span className="font-mono text-[11px] leading-none">
              {t(`weekdays.short.${day}`)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
