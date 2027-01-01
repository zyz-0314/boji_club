import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import clsx from 'clsx';
import type { Activity } from '@/core/models';
import { refereeMatchDisplay, refereeMatchupLabel } from '@/core/refereeEvents/calc';
import { formatDistance, formatDuration, formatPace } from '@/core/utils/format';
import { SportIcon } from './SportIcon';

function relativeDay(iso: string, t: TFunction): string {
  const start = new Date(iso);
  const now = new Date();
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - startDay.getTime()) / 86400000);
  if (diff <= 0) return t('common.today');
  if (diff === 1) return t('common.yesterday');
  if (diff <= 2) return t('common.daysAgo', { count: diff });
  return new Intl.DateTimeFormat(undefined, {
    ...(start.getFullYear() !== now.getFullYear()
      ? { year: 'numeric' as const }
      : {}),
    month: 'short',
    day: 'numeric',
  }).format(start);
}

function isRaceLike(activity: Activity): boolean {
  return activity.kind === 'race' || activity.sport === 'referee';
}

export function activityRowTitle(activity: Activity, sportLabel: string, refereeEventName?: string): string {
  if (activity.sport === 'referee') {
    return refereeMatchDisplay(activity, refereeEventName).title ?? sportLabel;
  }
  if (isRaceLike(activity)) return activity.title ?? activity.race?.eventName ?? sportLabel;
  if (activity.sport === 'running' || activity.sport === 'football') return sportLabel;
  return activity.title ?? sportLabel;
}

function volumeParts(activity: Activity): string[] {
  const duration = activity.durationSec > 0 ? formatDuration(activity.durationSec) : null;
  const calories =
    activity.metrics.caloriesKcal != null ? `${activity.metrics.caloriesKcal} kcal` : null;
  if (activity.sport === 'running') {
    return [
      activity.distanceM ? formatDistance(activity.distanceM) : null,
      activity.metrics.avgPaceSecPerKm != null
        ? formatPace(activity.metrics.avgPaceSecPerKm)
        : null,
      activity.metrics.avgHr != null ? `HR ${activity.metrics.avgHr}` : null,
    ].filter((part): part is string => Boolean(part));
  }
  if (activity.sport === 'football' || activity.sport === 'referee') {
    return [
      activity.distanceM ? formatDistance(activity.distanceM) : null,
      duration,
      calories,
    ].filter((part): part is string => Boolean(part));
  }
  return [];
}

export function activityRowMeta(
  activity: Activity,
  t: TFunction,
  sportLabel: string,
): string {
  if (isRaceLike(activity)) {
    return [sportLabel, ...volumeParts(activity)].join(' · ');
  }
  if (activity.sport === 'running' || activity.sport === 'football') {
    return volumeParts(activity).join(' · ');
  }
  if (activity.sport === 'strength' && activity.sportData.sport === 'strength') {
    const d = activity.sportData.data;
    return [
      d.totalSets != null ? `${d.totalSets} ${t('add.sets')}` : null,
      d.totalVolumeKg != null ? `${d.totalVolumeKg} kg` : null,
      activity.perceivedExertion != null ? `RPE ${activity.perceivedExertion}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return [
    activity.distanceM ? formatDistance(activity.distanceM) : null,
    activity.metrics.avgPaceSecPerKm != null ? formatPace(activity.metrics.avgPaceSecPerKm) : null,
    activity.metrics.avgHr != null ? `HR ${activity.metrics.avgHr}` : null,
    activity.perceivedExertion != null ? `RPE ${activity.perceivedExertion}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

interface ActivityRowProps {
  activity: Activity;
  refereeEventName?: string;
  onClick?: () => void;
  showDate?: boolean;
  className?: string;
}

export function ActivityRow({ activity, refereeEventName, onClick, showDate = true, className }: ActivityRowProps) {
  const { t } = useTranslation();
  const sportLabel = t(`sports.${activity.sport}`);
  const isRace = activity.kind === 'race';
  const meta = activityRowMeta(activity, t, sportLabel);
  const tags = activity.tags ?? [];
  const visibleTags = tags.slice(0, 4);
  const matchup = activity.sportData.sport === 'referee' ? refereeMatchupLabel(activity.sportData.data) : '';

  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'flex min-h-[52px] w-full items-center gap-2.5 rounded-md px-1 py-2 text-left transition-colors duration-150 ease-standard hover:bg-surface-hover',
        className,
      )}
    >
      <SportIcon sport={activity.sport} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[13.5px] font-semibold text-text">
              {activityRowTitle(activity, sportLabel, refereeEventName)}
            </span>
            {isRace && (
              <span className="shrink-0 rounded-[2px] border border-alert px-1.5 py-px text-[11px] font-medium text-alert-text">
                {activity.raceTypeLabel ?? t('common.race')}
              </span>
            )}
            {activity.autoGenerated && (
              <span className="shrink-0 rounded-[2px] border border-alert px-1.5 py-px text-[11px] font-medium text-alert-text">
                {t('activity.needsDetails')}
              </span>
            )}
          </span>
        </span>
        {matchup && <span className="mt-0.5 block truncate text-[12.5px] text-text-2">{matchup}</span>}
        <span className="mt-0.5 flex items-center justify-between gap-2">
          <span className="truncate text-[11.5px] text-text-3 num">{meta}</span>
          {showDate && (
            <span className="shrink-0 text-[11px] text-text-3">
              {relativeDay(activity.startAt, t)}
            </span>
          )}
        </span>
        {visibleTags.length > 0 && (
          <span className="mt-1 flex flex-wrap items-center gap-1">
            {visibleTags.map((tag, index) => (
              <span key={`${tag}-${index}`} className="tag max-w-full truncate">
                {tag}
              </span>
            ))}
            {tags.length > visibleTags.length && (
              <span className="tag">+{tags.length - visibleTags.length}</span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}
