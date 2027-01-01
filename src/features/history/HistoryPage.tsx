import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ListFilter, Search } from 'lucide-react';
import { allActivities, preserveLegacyRefereeDivisions } from '@/core/dev/savedActivities';
import type { Activity } from '@/core/models';
import { PageHeader } from '@/shared/components/PageHeader';
import { ActivityRow } from '@/shared/components/ActivityRow';
import { Chip } from '@/shared/components/Chip';
import { EmptyState } from '@/shared/components/EmptyState';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { SegmentedControl } from '@/shared/components/SegmentedControl';
import { Select } from '@/shared/components/Select';
import { DatePicker } from '@/shared/components/DatePicker';
import { sportColorVar } from '@/shared/components/SportIcon';
import { cn } from '@/shared/cn';
import type { RefereeEvent } from '@/core/refereeEvents/types';
import {
  assignActivityToEvent,
  indexRefereeEventsByActivity,
  loadRefereeEvents,
} from '@/core/refereeEvents/store';
import {
  eventOverlapsDateRange,
  refereeFormatOf,
  refereeMatchDefaults,
  refereeMatchDisplay,
  refereeMatchFeeWarning,
  refereeMatchupLabel,
  sortRefereeEvents,
} from '@/core/refereeEvents/calc';
import { RefereeEventsPanel } from './RefereeEventsPanel';
import { RefereeEventSheet } from './RefereeEventSheet';

type RefereeTab = 'records' | 'events';
const HISTORY_SPORTS = ['all', 'running', 'football', 'referee', 'strength', 'hiking'] as const;
const HISTORY_KINDS = ['all', 'training', 'race'] as const;
const HISTORY_TIMES = ['all', 'thisMonth', 'last3Months', 'thisYear', 'custom'] as const;

function dateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function HistoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? params.get('tag') ?? '';
  const sport = HISTORY_SPORTS.find((value) => value === params.get('sport')) ?? 'all';
  const kind = HISTORY_KINDS.find((value) => value === params.get('kind')) ?? 'all';
  const time = HISTORY_TIMES.find((value) => value === params.get('time')) ?? 'all';
  const rangeFrom = params.get('from') ?? '';
  const rangeTo = params.get('to') ?? '';
  const refereeTab: RefereeTab = params.get('view') === 'events' ? 'events' : 'records';
  const [viewSwitched, setViewSwitched] = useState(false);
  const [events, setEvents] = useState<RefereeEvent[]>(() => loadRefereeEvents());
  const [pendingAssignment, setPendingAssignment] = useState<{
    activityId: string;
    eventId: string;
    warning: NonNullable<ReturnType<typeof refereeMatchFeeWarning>>;
  } | null>(null);
  const [eventSheet, setEventSheet] = useState<{
    event?: RefereeEvent;
    presetActivityId?: string;
  } | null>(null);
  const [activities, setActivities] = useState(allActivities);
  const eventsView = sport === 'referee' && refereeTab === 'events';
  const viewClass = viewSwitched ? 'view-in' : undefined;
  const sortedEvents = useMemo(() => sortRefereeEvents(events, activities), [events, activities]);
  const linkedEvents = useMemo(() => indexRefereeEventsByActivity(events), [events]);
  const eventOptions = useMemo(
    () => [
      { value: '', label: t('refereeEvents.unassigned') },
      ...sortedEvents.map((event) => ({ value: event.id, label: event.name })),
      { value: '__new__', label: t('refereeEvents.newEventOption') },
    ],
    [sortedEvents, t],
  );

  function reloadEvents() {
    setEvents(loadRefereeEvents());
    setActivities(allActivities());
  }

  function updateFilters(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }

  function commitAssignment(activityId: string, eventId: string) {
    const previousEvent = linkedEvents.get(activityId);
    if (previousEvent?.id === eventId) return;
    preserveLegacyRefereeDivisions(new Set([activityId]), () => previousEvent?.name ?? events.find((event) => event.id === eventId)?.name);
    assignActivityToEvent(activityId, eventId || null, allActivities());
    reloadEvents();
  }

  function assignEvent(activity: Activity, value: string) {
    if (value === '__new__') {
      setEventSheet({ presetActivityId: activity.id });
      return;
    }
    const event = events.find((entry) => entry.id === value);
    if (event && activity.sportData.sport === 'referee') {
      const division = refereeMatchDisplay(activity, linkedEvents.get(activity.id)?.name ?? event.name).subEvent;
      const warning = refereeMatchFeeWarning(
        refereeMatchDefaults(event, division).format,
        refereeFormatOf(activity),
        activity.sportData.data.role,
      );
      if (warning) {
        setPendingAssignment({ activityId: activity.id, eventId: value, warning });
        return;
      }
    }
    commitAssignment(activity.id, value);
  }

  const totals = useMemo(() => {
    const scoped = sport === 'all' ? activities : activities.filter((a) => a.sport === sport);
    return {
      count: scoped.length,
      distanceKm: Math.round(scoped.reduce((sum, a) => sum + (a.distanceM ?? 0), 0) / 1000),
      races: scoped.filter((a) => a.kind === 'race').length,
    };
  }, [activities, sport]);

  const filtered = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const threeMonthsAgo = now.getTime() - 90 * 86400000;
    const yearStart = new Date(now.getFullYear(), 0, 1).getTime();
    const query = search.trim().toLowerCase();

    return activities
      .filter((a) => (sport === 'all' ? true : a.sport === sport))
      .filter((a) => (kind === 'all' ? true : a.kind === kind))
      .filter((a) => {
        const ts = new Date(a.startAt).getTime();
        if (time === 'thisMonth') return ts >= monthStart;
        if (time === 'last3Months') return ts >= threeMonthsAgo;
        if (time === 'thisYear') return ts >= yearStart;
        if (time === 'custom') {
          if (rangeFrom && ts < new Date(`${rangeFrom}T00:00:00`).getTime()) return false;
          if (rangeTo && ts > new Date(`${rangeTo}T23:59:59`).getTime()) return false;
        }
        return true;
      })
      .filter((a) => {
        if (!query) return true;
        const matches = (value: string | undefined) => value?.toLowerCase().includes(query);
        if (a.sportData.sport !== 'referee') return [a.title, a.notes, ...a.tags].some(matches);
        const match = refereeMatchDisplay(a, linkedEvents.get(a.id)?.name);
        return [
          match.title, match.eventName, match.subEvent, refereeMatchupLabel(a.sportData.data), a.notes, ...a.tags,
        ].some(matches);
      })
      .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime());
  }, [activities, sport, kind, time, rangeFrom, rangeTo, search, linkedEvents]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const activity of filtered) {
      const d = new Date(activity.startAt);
      const label = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
      map.set(label, [...(map.get(label) ?? []), activity]);
    }
    return [...map.entries()];
  }, [filtered]);

  const eventTimeBounds = useMemo(() => {
    const now = new Date();
    if (time === 'thisMonth') {
      return { from: dateInput(new Date(now.getFullYear(), now.getMonth(), 1)) };
    }
    if (time === 'last3Months') {
      const from = new Date(now);
      from.setDate(from.getDate() - 90);
      return { from: dateInput(from) };
    }
    if (time === 'thisYear') {
      return { from: dateInput(new Date(now.getFullYear(), 0, 1)) };
    }
    if (time === 'custom') {
      if (!rangeFrom && !rangeTo) return null;
      return { from: rangeFrom || undefined, to: rangeTo || undefined };
    }
    return null;
  }, [time, rangeFrom, rangeTo]);

  const visibleEvents = useMemo(
    () =>
      eventTimeBounds
        ? events.filter((event) => eventOverlapsDateRange(event, activities, eventTimeBounds))
        : events,
    [events, activities, eventTimeBounds],
  );

  function clearTimeFilter() {
    updateFilters({ time: '', from: '', to: '' });
  }

  return (
    <div>
      <PageHeader title={t('history.title')} />

      {!eventsView && (
        <div key="records-top" className={viewClass}>
          <section className="mb-4 grid grid-cols-3 items-stretch border-y border-border">
            <div className="flex flex-col justify-between py-3 pr-3 sm:pr-4">
              <div className="micro">{t('history.totalSessions')}</div>
              <div className="mt-1 whitespace-nowrap text-[28px] font-semibold leading-none tracking-[-0.02em] text-text num md:text-[34px]">
                {totals.count}
              </div>
            </div>
            <div className="flex flex-col justify-between border-l border-border px-3 py-3 sm:px-4">
              <div className="micro">{t('history.totalDistance')}</div>
              <div className="mt-1 whitespace-nowrap text-[28px] font-semibold leading-none tracking-[-0.02em] text-text num md:text-[34px]">
                {totals.distanceKm}
                <span className="ml-1 text-[12px] font-normal text-text-3">km</span>
              </div>
            </div>
            <div className="flex flex-col justify-between border-l border-border py-3 pl-3 sm:pl-4">
              <div className="micro">{t('history.totalRaces')}</div>
              <div className="mt-1 whitespace-nowrap text-[28px] font-semibold leading-none tracking-[-0.02em] text-text num md:text-[34px]">
                {totals.races}
              </div>
            </div>
          </section>

          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 basis-full sm:basis-auto">
              <Search
                size={14}
                strokeWidth={1.8}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-3"
              />
              <input
                value={search}
                onChange={(e) => updateFilters({ q: e.target.value, tag: '' })}
                placeholder={t(sport === 'referee' ? 'history.refereeSearchPlaceholder' : 'history.searchPlaceholder')}
                className="input h-9 bg-surface-raised pl-8 text-[12.5px]"
              />
            </div>
            <SegmentedControl
              ariaLabel={t('history.filterKind')}
              value={kind}
              onChange={(value) => updateFilters({ kind: value === 'all' ? '' : value })}
              options={[
                { value: 'all', label: t('common.all') },
                { value: 'training', label: t('record.training') },
                { value: 'race', label: t('record.race') },
              ]}
            />
          </div>
        </div>
      )}

      <div className="mb-2 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="no-scrollbar -mx-4 flex min-w-0 items-center gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {HISTORY_SPORTS.map((s) => (
            <Chip
              key={s}
              active={sport === s}
              dotColor={s === 'all' ? undefined : `var(${sportColorVar(s)})`}
              onClick={() => updateFilters(
                s === 'referee' ? { sport: s } : { sport: s === 'all' ? '' : s, view: '' },
              )}
              className="h-7 shrink-0"
            >
              {s === 'all' ? t('common.all') : t(`sports.${s}`)}
            </Chip>
          ))}
        </div>
        <div
          key="history-filters"
          className={cn('flex min-w-0 flex-wrap items-center gap-1.5 sm:flex-1', viewClass)}
        >
          <span className="hidden h-4 w-px bg-border sm:mx-1 sm:block" />
          <ListFilter size={13} strokeWidth={1.8} className="hidden shrink-0 text-text-3 sm:block" />
          <Select
            size="sm"
            value={time}
            onChange={(value) => {
              if (value === 'custom' && !rangeFrom && !rangeTo) {
                const today = new Date();
                const from = new Date(today);
                from.setDate(from.getDate() - 29);
                updateFilters({ time: value, from: dateInput(from), to: dateInput(today) });
              } else {
                updateFilters({ time: value === 'all' ? '' : value });
              }
            }}
            ariaLabel={t('history.filterTime')}
            wrapperClassName="shrink-0"
            className="w-auto"
            options={[
              { value: 'all', label: t('history.allTime') },
              { value: 'thisMonth', label: t('history.thisMonth') },
              { value: 'last3Months', label: t('history.last3Months') },
              { value: 'thisYear', label: t('history.thisYear') },
              { value: 'custom', label: t('history.customRange') },
            ]}
          />
          <span className="ml-auto shrink-0 text-[11px] text-text-3 num sm:order-last">
            {eventsView ? visibleEvents.length : filtered.length}
          </span>
          {time === 'custom' && (
            <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 sm:flex sm:w-auto sm:flex-none">
              <DatePicker
                value={rangeFrom}
                onChange={(value) => updateFilters({ from: value })}
                max={rangeTo || undefined}
                ariaLabel={t('history.rangeFrom')}
                wrapperClassName="min-w-0 sm:w-[122px] sm:shrink-0"
                className="h-7 w-full px-1.5 text-[11.5px]"
              />
              <span className="text-[11px] text-text-3">–</span>
              <DatePicker
                value={rangeTo}
                onChange={(value) => updateFilters({ to: value })}
                min={rangeFrom || undefined}
                ariaLabel={t('history.rangeTo')}
                wrapperClassName="min-w-0 sm:w-[122px] sm:shrink-0"
                className="h-7 w-full px-1.5 text-[11.5px]"
              />
            </div>
          )}
        </div>
      </div>

      {sport === 'referee' && (
        <div className="mb-3">
          <SegmentedControl
            ariaLabel={t('history.refereeView')}
            value={refereeTab}
            onChange={(next) => {
              updateFilters({ view: next === 'events' ? 'events' : '' });
              setViewSwitched(true);
            }}
            size="md"
            options={[
              { value: 'records', label: t('history.matchRecords') },
              { value: 'events', label: t('history.eventInfo') },
            ]}
          />
        </div>
      )}

      <div key={eventsView ? 'events' : 'records'} className={viewClass}>
        {eventsView ? (
          events.length > 0 && visibleEvents.length === 0 ? (
            <div className="panel mt-3">
              <EmptyState
                icon={Search}
                title={t('history.noResults')}
                description={t('history.emptyDesc')}
                action={
                  <button type="button" className="btn-secondary" onClick={clearTimeFilter}>
                    {t('history.clearFilters')}
                  </button>
                }
              />
            </div>
          ) : (
            <RefereeEventsPanel
              activities={activities}
              events={visibleEvents}
              onChanged={reloadEvents}
              onCreate={() => setEventSheet({})}
              onEdit={(event) => setEventSheet({ event })}
            />
          )
        ) : groups.length === 0 ? (
        <div className="panel mt-3">
          {activities.length === 0 ? (
            <EmptyState
              icon={Search}
              title={t('history.emptyTitle')}
              description={t('history.emptyDesc')}
              action={
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => navigate(sport === 'referee' ? '/add/referee?kind=race' : '/add')}
                >
                  {t('history.emptyAction')}
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={Search}
              title={t('history.noResults')}
              description={t('history.emptyDesc')}
              action={
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => updateFilters({ q: '', tag: '', sport: '', kind: '', time: '', from: '', to: '', view: '' })}
                >
                  {t('history.clearFilters')}
                </button>
              }
            />
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map(([month, items]) => (
            <section key={month} className="panel">
              <div className="block-head sticky top-0 z-10 bg-surface/95 backdrop-blur-sm">
                <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-text mono">
                  {month}
                </h2>
                <span className="block-meta">{items.length}</span>
              </div>
              <div className="px-3 py-1">
                <div className="divide-y divide-border-soft">
                  {items.map((activity) => (
                    <div key={activity.id}>
                      <ActivityRow
                        activity={activity}
                        refereeEventName={linkedEvents.get(activity.id)?.name}
                        onClick={() =>
                          navigate(
                            activity.kind === 'race'
                              ? `/race/${activity.id}`
                              : `/activity/${activity.id}`,
                          )
                        }
                      />
                      {sport === 'referee' && (
                        <div className="-mt-1 flex items-center gap-1.5 pb-2 pl-9">
                          <span className="micro shrink-0">{t('refereeEvents.eventLabel')}</span>
                          <Select
                            size="sm"
                            value={linkedEvents.get(activity.id)?.id ?? ''}
                            onChange={(value) => assignEvent(activity, value)}
                            ariaLabel={t('refereeEvents.eventLabel')}
                            options={eventOptions}
                            wrapperClassName="min-w-0 flex-1 max-w-[220px]"
                            className="h-6 min-w-[110px] text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
      </div>

      {eventSheet && (
        <RefereeEventSheet
          key={eventSheet.event?.id ?? `new-${eventSheet.presetActivityId ?? ''}`}
          event={eventSheet.event}
          presetActivityId={eventSheet.presetActivityId}
          activities={activities}
          events={events}
          onClose={() => setEventSheet(null)}
          onSaved={() => {
            reloadEvents();
            setEventSheet(null);
          }}
        />
      )}
      {pendingAssignment && (
        <ConfirmDialog
          open
          title={t('refereeEvents.assignmentWarningTitle')}
          description={t(`refereeEvents.${pendingAssignment.warning}`)}
          confirmLabel={t('refereeEvents.confirmAssignment')}
          tone="default"
          onConfirm={() => {
            commitAssignment(pendingAssignment.activityId, pendingAssignment.eventId);
            setPendingAssignment(null);
          }}
          onCancel={() => setPendingAssignment(null)}
        />
      )}
    </div>
  );
}
