import { useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/shared/cn';

interface FormSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  columns?: 1 | 2;
  defaultCollapsed?: boolean;
  dotColor?: string;
}

export function FormSection({
  title,
  description,
  children,
  columns = 2,
  defaultCollapsed = false,
  dotColor,
}: FormSectionProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  return (
    <section className="panel">
      <div className={cn('block-head', collapsed && 'border-b-0')}>
        <h2 className="block-title min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-expanded={!collapsed}
            className="touch-target -my-2.5 flex w-full items-center justify-between gap-1.5 py-0.5 text-left transition-colors hover:text-accent-text"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {dotColor && (
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: dotColor }}
                  aria-hidden
                />
              )}
              <span className="shrink-0">{title}</span>
              {description && (
                <span className="block-meta min-w-0 truncate">{description}</span>
              )}
            </span>
            <ChevronDown
              size={14}
              strokeWidth={1.8}
              className={cn(
                'shrink-0 text-text-3 transition-transform duration-150 ease-standard',
                collapsed && '-rotate-90',
              )}
            />
          </button>
        </h2>
      </div>
      {!collapsed && (
        <div
          className={
            columns === 2
              ? 'grid grid-cols-1 gap-x-4 gap-y-3 px-4 py-3 sm:grid-cols-2'
              : 'flex flex-col gap-3 px-4 py-3'
          }
        >
          {children}
        </div>
      )}
    </section>
  );
}

interface RatingProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  minLabel?: string;
  maxLabel?: string;
  heat?: boolean;
  feel?: boolean;
}

export function RatingScale({
  label,
  value,
  onChange,
  minLabel,
  maxLabel,
  heat = false,
  feel = false,
}: RatingProps) {
  const pct = ((value - 1) / 9) * 100;
  const track = heat
    ? 'linear-gradient(to right, var(--heat-1), var(--heat-2), var(--heat-3), var(--heat-4), var(--heat-5))'
    : feel
      ? 'linear-gradient(to right, var(--feel-1), var(--feel-2), var(--feel-3), var(--feel-4), var(--feel-5))'
      : `linear-gradient(to right, var(--text) ${pct}%, var(--surface-2) ${pct}%)`;
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-[11px] uppercase tracking-[0.06em] text-text-3">{label}</span>
        <span className="text-[13px] font-semibold text-text num">{value}</span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        step={1}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range w-full"
        style={{ '--range-bg': track } as CSSProperties}
      />
      <div className="mt-1 flex justify-between text-[11px] text-text-3">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}
