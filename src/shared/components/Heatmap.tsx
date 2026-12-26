import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import type { SportType } from '@/core/models';
import { formatDistance, formatDuration } from '@/core/utils/format';
import { sportColorVar } from './SportIcon';

export interface HeatmapEntry {
  sport: SportType;
  distanceM?: number;
  durationSec: number;
}

export interface HeatmapDay {
  date: string;
  load: number;
  hasRace: boolean;
  entries?: HeatmapEntry[];
}

function levelOf(load: number): 0 | 1 | 2 | 3 | 4 {
  if (load <= 0) return 0;
  if (load <= 120) return 1;
  if (load <= 220) return 2;
  if (load <= 400) return 3;
  return 4;
}

interface HeatmapProps {
  days: HeatmapDay[];
  weeks?: number;
}

export function Heatmap({ days, weeks = 52 }: HeatmapProps) {
  const { t, i18n } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const [tip, setTip] = useState<{ day: HeatmapDay; x: number; y: number; below: boolean } | null>(
    null,
  );
  const hasData = days.some((d) => d.load > 0);

  function showTip(day: HeatmapDay, el: HTMLElement) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const wrapRect = wrap.getBoundingClientRect();
    const cellRect = el.getBoundingClientRect();
    const half = 112;
    const x = cellRect.left - wrapRect.left + cellRect.width / 2;
    const y = cellRect.top - wrapRect.top;
    setTip({
      day,
      x:
        wrapRect.width > half * 2 + 4
          ? Math.min(Math.max(x, half + 2), wrapRect.width - half - 2)
          : wrapRect.width / 2,
      y,
      below: y < 96,
    });
  }

  const byDate = new Map(days.map((d) => [d.date, d]));
  const cells: (HeatmapDay | null)[] = [];
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOffset = weeks * 7 - 1;
  const start = new Date(end);
  start.setDate(start.getDate() - startOffset);
  const startDay = start.getDay();
  const padStart = (startDay + 6) % 7;
  for (let i = 0; i < padStart; i++) cells.push(null);
  for (let i = 0; i <= startOffset; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
    cells.push(byDate.get(key) ?? { date: key, load: 0, hasRace: false });
  }

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const coarse =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    if (!coarse) return;
    const id = requestAnimationFrame(() => {
      el.scrollLeft = el.scrollWidth;
    });
    return () => cancelAnimationFrame(id);
  }, [days]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      setEdges({
        left: el.scrollLeft > 1,
        right: max > 1 && el.scrollLeft < max - 1,
      });
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [days]);

  if (!hasData) {
    return <p className="py-8 text-center text-[12.5px] text-text-3">{t('home.heatmapEmpty')}</p>;
  }

  const weekdayFormat = new Intl.DateTimeFormat(i18n.language, { weekday: 'narrow' });
  const weekdayLabels = [0, 2, 4].map((offset) =>
    weekdayFormat.format(new Date(2024, 0, 1 + offset)),
  );
  const firstDate = cells.find((c): c is HeatmapDay => c != null)?.date;
  const lastDate = [...cells].reverse().find((c): c is HeatmapDay => c != null)?.date;
  const rangeLabel =
    firstDate && lastDate
      ? `${firstDate.slice(0, 7).replace('-', '.')} — ${lastDate.slice(0, 7).replace('-', '.')}`
      : null;

  const cellSize = 'h-[13px] w-[13px] rounded-[2px] max-sm:h-[12px] max-sm:w-[12px]';
  const columns = Array.from({ length: Math.ceil(cells.length / 7) }, (_, col) =>
    cells.slice(col * 7, col * 7 + 7),
  );
  const monthFormat = new Intl.DateTimeFormat(i18n.language, { month: 'short' });
  let lastLabelMonth = -1;
  let lastLabelCol = -99;
  const monthLabels = columns.map((column, col) => {
    const first = column.find((c): c is HeatmapDay => c != null);
    if (!first) return null;
    const date = new Date(`${first.date}T12:00:00`);
    const monthIndex = date.getFullYear() * 12 + date.getMonth();
    const changed = monthIndex !== lastLabelMonth;
    const label = changed && col - lastLabelCol >= 3 ? monthFormat.format(date) : null;
    if (changed) {
      lastLabelMonth = monthIndex;
      if (label) lastLabelCol = col;
    }
    return label;
  });

  const tipDate = tip ? new Date(`${tip.day.date}T12:00:00`) : null;
  const tipMonthDay =
    tipDate && new Intl.DateTimeFormat(i18n.language, { month: 'long', day: 'numeric' }).format(tipDate);
  const tipWeekday =
    tipDate && new Intl.DateTimeFormat(i18n.language, { weekday: 'long' }).format(tipDate);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-start gap-2.5">
        <div
          className="flex shrink-0 flex-col gap-[3px] pt-[18px] font-mono text-[11px] leading-[13px] text-text-3 max-sm:leading-[12px]"
          aria-hidden
        >
          {Array.from({ length: 7 }).map((_, row) => (
            <span key={row} className="flex h-[13px] items-center justify-end max-sm:h-[12px]">
              {row < 6 && row % 2 === 0 ? weekdayLabels[row / 2] : ''}
            </span>
          ))}
        </div>
        <div ref={wrapRef} className="relative min-w-0 flex-1">
          <div ref={scrollRef} className="overflow-x-auto pb-0.5" onScroll={() => setTip(null)}>
          <div className="mb-1 flex h-[14px] w-max gap-[3px]">
            {columns.map((_, col) => (
              <div key={col} className="relative w-[13px] max-sm:w-[12px]">
                {monthLabels[col] && (
                  <span className="absolute left-0 top-0 whitespace-nowrap font-mono text-[11px] leading-[14px] text-text-3">
                    {monthLabels[col]}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="flex w-max gap-[3px]">
            {columns.map((column, col) => (
              <div key={col} className="flex flex-col gap-[3px]">
                {column.map((day, row) =>
                  day ? (
                    <div
                      key={day.date}
                      aria-label={`${day.date} · ${day.load}`}
                      onMouseEnter={(event) => showTip(day, event.currentTarget)}
                      onMouseLeave={() => setTip(null)}
                      className={clsx(
                        'relative',
                        cellSize,
                        levelOf(day.load) === 0 && 'bg-surface-2',
                      )}
                      style={
                        levelOf(day.load) > 0
                          ? { backgroundColor: `var(--heat-${levelOf(day.load)})` }
                          : undefined
                      }
                    >
                      {day.hasRace && (
                        <span className="absolute right-0 top-0 h-1 w-1 rounded-full bg-alert" />
                      )}
                    </div>
                  ) : (
                    <div
                      key={`pad-${col}-${row}`}
                      className="h-[13px] w-[13px] max-sm:h-[12px] max-sm:w-[12px]"
                    />
                  ),
                )}
              </div>
            ))}
          </div>
          </div>
          {edges.left && (
            <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-surface to-transparent" />
          )}
          {edges.right && (
            <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface to-transparent" />
          )}
          {tip && (
            <div
              role="tooltip"
              className="pointer-events-none absolute z-20 w-[224px] rounded-[3px] border border-border bg-surface-raised px-2.5 py-2"
              style={{
                left: tip.x,
                top: tip.below ? tip.y + 18 : tip.y - 6,
                transform: tip.below
                  ? 'translateX(-50%)'
                  : 'translateX(-50%) translateY(-100%)',
              }}
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-border-soft pb-1.5">
                <span className="truncate text-[11.5px] font-medium text-text">
                  {tipMonthDay} · {tipWeekday}
                </span>
                <span className="shrink-0 font-mono text-[10.5px] text-text-3">
                  {tip.day.date.slice(0, 4)}
                </span>
              </div>
              {tip.day.entries && tip.day.entries.length > 0 ? (
                <ul className="flex flex-col gap-1 py-1.5">
                  {tip.day.entries.map((entry, index) => (
                    <li
                      key={index}
                      className="flex items-center gap-1.5 text-[11.5px] text-text-2"
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: `var(${sportColorVar(entry.sport)})` }}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {t(`sports.${entry.sport}`)}
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] text-text-3">
                        {[
                          entry.distanceM != null ? formatDistance(entry.distanceM) : null,
                          entry.durationSec > 0 ? formatDuration(entry.durationSec) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-1.5 text-[11px] text-text-3">{t('home.heatmapNoRecord')}</p>
              )}
              {(tip.day.load > 0 || tip.day.hasRace) && (
                <div className="flex items-center justify-between gap-2 border-t border-border-soft pt-1.5 text-[10.5px] text-text-3">
                  <span>
                    {t('activity.load')}{' '}
                    <span className="font-mono text-[11px] text-text-2">{tip.day.load}</span>
                  </span>
                  {tip.day.hasRace && (
                    <span className="flex items-center gap-1 text-alert-text">
                      <span className="h-1.5 w-1.5 rounded-full bg-alert" />
                      {t('common.race')}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-text-3">
        {rangeLabel && <span>{rangeLabel}</span>}
        <div className="flex items-center gap-1.5">
          <span>{t('home.legendLess')}</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <span
              key={level}
              className={clsx('h-[14px] w-[14px] rounded-[2px]', level === 0 && 'bg-surface-2')}
              style={level > 0 ? { backgroundColor: `var(--heat-${level})` } : undefined}
            />
          ))}
          <span>{t('home.legendMore')}</span>
        </div>
      </div>
    </div>
  );
}
