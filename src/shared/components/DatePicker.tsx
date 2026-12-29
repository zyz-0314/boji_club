import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/cn';
import { useDismiss } from '@/shared/useDismiss';
import { useAnchoredPanel } from '@/shared/useAnchoredPanel';
import { todayKey } from '@/core/profile/validation';

interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  ariaLabel?: string;
  className?: string;
  wrapperClassName?: string;
}

interface YearMonth {
  year: number;
  month: number;
}

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

function parseKey(key: string): (YearMonth & { day: number }) | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) };
}

function toKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function monthOf(key: string): YearMonth {
  const parsed = parseKey(key);
  if (parsed) return { year: parsed.year, month: parsed.month };
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

function shiftDays(key: string, days: number): string {
  const parsed = parseKey(key);
  if (!parsed) return key;
  return toKey(new Date(parsed.year, parsed.month, parsed.day + days));
}

function buildCells({ year, month }: YearMonth) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(year, month, index - offset + 1);
    return {
      key: toKey(date),
      day: date.getDate(),
      outside: date.getMonth() !== month,
    };
  });
}

export function DatePicker({
  value,
  onChange,
  min,
  max,
  ariaLabel,
  className,
  wrapperClassName,
}: DatePickerProps) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<YearMonth>(() => monthOf(value));
  const [focusKey, setFocusKey] = useState(() => value || todayKey());
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dismiss = useCallback(() => setOpen(false), []);
  useDismiss(open, [rootRef, panelRef], dismiss);
  const position = useAnchoredPanel(open, triggerRef, panelRef);

  const today = todayKey();
  const locale = i18n.language?.startsWith('zh') ? 'zh-CN' : 'en-US';

  const isBlocked = (key: string) => (min != null && key < min) || (max != null && key > max);

  const openPicker = () => {
    const start = value || today;
    setView(monthOf(start));
    setFocusKey(start);
    setOpen(true);
  };

  const commit = (key: string) => {
    if (isBlocked(key)) return;
    onChange(key);
    setOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusKey}"]`)?.focus();
    });
    return () => cancelAnimationFrame(frame);
    // Only the opening mount needs to steer focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const stepFocus = (key: string) => {
    if (isBlocked(key)) return;
    setFocusKey(key);
    const next = monthOf(key);
    if (next.year !== view.year || next.month !== view.month) setView(next);
    requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLButtonElement>(`[data-date="${key}"]`)?.focus();
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowLeft'
        ? -1
        : event.key === 'ArrowRight'
          ? 1
          : event.key === 'ArrowUp'
            ? -7
            : event.key === 'ArrowDown'
              ? 7
              : 0;
    if (!step) return;
    event.preventDefault();
    stepFocus(shiftDays(focusKey, step));
  };

  const shiftMonth = (delta: number) =>
    setView(monthOf(toKey(new Date(view.year, view.month + delta, 1))));

  const label = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short' }).format(
    new Date(view.year, view.month, 1),
  );

  return (
    <div ref={rootRef} className={cn('relative min-w-0', wrapperClassName)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        data-open={open}
        onClick={() => (open ? setOpen(false) : openPicker())}
        className={cn(
          'picker-field flex items-center justify-between gap-2',
          className,
        )}
      >
        <span className={cn('num', !value && 'text-text-3')}>
          {value ? value.replace(/-/g, '.') : t('datePicker.placeholder')}
        </span>
        <CalendarDays
          size={14}
          strokeWidth={1.8}
          className={cn('shrink-0 transition-colors duration-150', open ? 'text-text' : 'text-text-3')}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={ariaLabel ?? t('datePicker.placeholder')}
            onKeyDown={onKeyDown}
            style={
              position
                ? {
                    top: position.top,
                    left: position.left,
                    maxHeight: position.maxHeight,
                  }
                : { top: 0, left: 0, visibility: 'hidden' }
            }
            className="cal-panel pop-panel fixed z-[70] mt-0 w-[272px] max-w-[calc(100vw-16px)] overflow-y-auto py-0"
          >
            <div className="flex items-center justify-between border-b border-border-soft px-1.5 py-1">
              <button
                type="button"
                aria-label={t('datePicker.previousMonth')}
                onClick={() => shiftMonth(-1)}
                className="touch-target flex h-7 w-7 items-center justify-center rounded-[2px] text-text-2 transition-colors duration-100 hover:bg-surface-hover hover:text-text"
              >
                <ChevronLeft size={14} strokeWidth={1.8} />
              </button>
              <span className="num text-[13px] font-semibold text-text">{label}</span>
              <button
                type="button"
                aria-label={t('datePicker.nextMonth')}
                onClick={() => shiftMonth(1)}
                className="touch-target flex h-7 w-7 items-center justify-center rounded-[2px] text-text-2 transition-colors duration-100 hover:bg-surface-hover hover:text-text"
              >
                <ChevronRight size={14} strokeWidth={1.8} />
              </button>
            </div>

            <div className="grid grid-cols-7 px-1.5 pb-1 pt-1.5">
              {WEEKDAYS.map((day) => (
                <span
                  key={day}
                  className="text-center font-mono text-[11px] leading-4 text-text-3"
                  aria-hidden
                >
                  {t(`weekdays.short.${day}`)}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-y-0.5 px-1.5 pb-2">
              {buildCells(view).map((cell) => {
                const blocked = isBlocked(cell.key);
                const selected = cell.key === value;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    data-date={cell.key}
                    tabIndex={cell.key === focusKey ? 0 : -1}
                    disabled={blocked}
                    aria-pressed={selected}
                    aria-current={cell.key === today ? 'date' : undefined}
                    onClick={() => commit(cell.key)}
                    className={cn(
                      'cal-day',
                      selected
                        ? 'bg-accent text-bg'
                        : blocked
                          ? 'cursor-not-allowed text-text-3 opacity-50'
                          : cell.outside
                            ? 'text-text-3 hover:bg-surface-hover'
                            : 'text-text hover:bg-surface-hover',
                      !selected && cell.key === today && 'border-text-3',
                    )}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-border-soft px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => commit(today)}
                className="touch-target inline-flex items-center font-mono text-[11px] uppercase tracking-[0.1em] text-text-2 transition-colors duration-100 hover:text-text"
              >
                {t('common.today')}
              </button>
              <span className="num text-[11px] text-text-3">
                {value ? value.replace(/-/g, '.') : '—'}
              </span>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
