import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CalendarRange, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Activity } from '@/core/models/activity';
import type { RefereeEvent } from '@/core/refereeEvents/types';
import {
  eventAutoFee,
  eventEffectiveTime,
  eventStats,
  formatEventDateRange,
  formatFeeAmount,
  refereeEventsSummary,
  sortRefereeEvents,
  type RefereeEventFeeGroup,
  type RefereeRoleStatKey,
} from '@/core/refereeEvents/calc';
import { removeRefereeEvent, saveRefereeEvent } from '@/core/refereeEvents/store';
import { formatDuration } from '@/core/utils/format';
import { ActivityRow } from '@/shared/components/ActivityRow';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { StatTile } from '@/shared/components/StatTile';
import { cn } from '@/shared/cn';

interface RefereeEventsPanelProps {
  activities: Activity[];
  events: RefereeEvent[];
  onChanged: () => void;
  onCreate: () => void;
  onEdit: (event: RefereeEvent) => void;
}

function FeeBreakdown({ group, grouped }: { group: RefereeEventFeeGroup; grouped: boolean }) {
  const { t } = useTranslation();
  const { settings } = group;
  const halves = [settings.matchFirstHalfSec, settings.matchSecondHalfSec];
  return (
    <div className={cn('space-y-1.5', grouped && 'rounded-md border border-border-soft px-3 py-2')}>
      {grouped && (
        <div className="flex flex-wrap items-baseline justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h3 className="break-words text-[13px] font-medium text-text">{group.name ?? t('refereeEvents.noDivision')}</h3>
            <span className="text-[11px] text-text-3">{t(`refereeEvents.formats.${settings.format}`)}</span>
            <span className="text-[11px] text-text-3">{t('refereeEvents.divisionMatches', { count: group.activities.length })}</span>
          </div>
          <span className="font-medium text-text num">{formatFeeAmount(group.autoTotal)}</span>
        </div>
      )}
      {halves.some((seconds) => seconds != null) && (
        <p className="text-[11px] text-text-3 num">
          {t('refereeEvents.divisionMatchTime', {
            time: halves.map((seconds) => seconds != null ? formatDuration(seconds) : '—').join(' + '),
          })}
        </p>
      )}
      {grouped && group.totalMatchSec > 0 && (
        <p className="text-[11px] text-text-3 num">
          {t('refereeEvents.divisionRecordedTime', { time: formatDuration(group.totalMatchSec) })}
        </p>
      )}
      {group.lines.map((line) => (
        <div key={line.key} className="flex items-center justify-between gap-3 text-[12px]">
          <span className="flex min-w-0 items-center gap-1.5 text-text-2">
            <span className="truncate">{t(`refereeEvents.fees.${line.key}`)}</span>
            <span className="shrink-0 text-[11px] text-text-3 num">{formatFeeAmount(line.fee ?? 0)} × {line.count}</span>
          </span>
          <span className="shrink-0 font-medium text-text num">{formatFeeAmount(line.subtotal)}</span>
        </div>
      ))}
    </div>
  );
}

export function RefereeEventsPanel({
  activities,
  events,
  onChanged,
  onCreate,
  onEdit,
}: RefereeEventsPanelProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [pendingDelete, setPendingDelete] = useState<RefereeEvent | null>(null);

  const sorted = useMemo(() => sortRefereeEvents(events, activities), [events, activities]);
  const summary = useMemo(() => refereeEventsSummary(events, activities), [events, activities]);

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function resetManual(event: RefereeEvent) {
    saveRefereeEvent({
      ...event,
      manualTotal: undefined,
    });
    onChanged();
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    removeRefereeEvent(pendingDelete.id);
    setPendingDelete(null);
    onChanged();
  }

  function roleLabel(role: RefereeRoleStatKey): string {
    return role === 'unknown' ? t('refereeEvents.unknownRole') : t(`refereeRoles.${role}`);
  }

  return (
    <div>
      <section className="mb-4 grid grid-cols-3 border-y border-border">
        <div className="py-3 pr-4">
          <div className="micro">{t('refereeEvents.summaryEvents')}</div>
          <div className="mt-1 text-[34px] font-semibold leading-none tracking-[-0.02em] text-text num">
            {summary.eventCount}
          </div>
        </div>
        <div className="border-l border-border px-4 py-3">
          <div className="micro">{t('refereeEvents.summaryMatches')}</div>
          <div className="mt-1 text-[34px] font-semibold leading-none tracking-[-0.02em] text-text num">
            {summary.matchCount}
          </div>
        </div>
        <div className="border-l border-border py-3 pl-4">
          <div className="micro">{t('refereeEvents.summaryEarnings')}</div>
          <div className="mt-1 whitespace-nowrap text-[28px] font-semibold leading-none tracking-[-0.02em] text-text num sm:text-[34px]">
            {formatFeeAmount(summary.totalFee)}
          </div>
        </div>
      </section>

      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" className="btn-primary" onClick={onCreate}>
          <Plus size={14} strokeWidth={2} />
          {t('refereeEvents.newEvent')}
        </button>
        <span className="text-[11px] text-text-3 num">{sorted.length}</span>
      </div>

      {sorted.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={CalendarRange}
            title={t('refereeEvents.noEventsTitle')}
            description={t('refereeEvents.noEventsDesc')}
            action={
              <button type="button" className="btn-primary" onClick={onCreate}>
                {t('refereeEvents.newEvent')}
              </button>
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {sorted.map((event) => {
            const stats = eventStats(event, activities);
            const time = eventEffectiveTime(event, activities);
            const timeLabel = formatEventDateRange(time);
            const autoFee = eventAutoFee(event, activities);
            const effective = { total: event.manualTotal ?? autoFee.autoTotal, manual: event.manualTotal != null };
            const hasDivisions = autoFee.groups.some((group) => group.name);
            const formats = [...new Set(autoFee.groups.map((group) => group.settings.format))];
            const isOpen = expanded.has(event.id);
            return (
              <section key={event.id} className="panel">
                <div className="block-head items-start gap-2">
                  <button
                    type="button"
                    onClick={() => toggle(event.id)}
                    aria-expanded={isOpen}
                    className="flex min-w-0 flex-1 items-start gap-2 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-text mono">
                          {event.name}
                        </h2>
                        <span className="shrink-0 rounded-[2px] border border-border px-1.5 py-px text-[11px] font-medium text-text-2">
                          {formats.map((format) => t(`refereeEvents.formats.${format}`)).join(' · ')}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-text-3">
                        <span className="num">
                          {timeLabel || t('refereeEvents.noRecords')}
                        </span>
                        <span aria-hidden>·</span>
                        <span className="min-w-0">
                          {event.venues && event.venues.length > 0 ? event.venues.join('、') : '—'}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      size={15}
                      strokeWidth={1.8}
                      className={cn(
                        'mt-0.5 shrink-0 text-text-3 transition-transform duration-150',
                        isOpen && 'rotate-180',
                      )}
                    />
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={t('refereeEvents.editEvent')}
                      title={t('refereeEvents.editEvent')}
                      onClick={() => onEdit(event)}
                      className="touch-target flex h-7 w-7 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
                    >
                      <Pencil size={13} strokeWidth={1.8} />
                    </button>
                    <button
                      type="button"
                      aria-label={t('common.delete')}
                      title={t('common.delete')}
                      onClick={() => setPendingDelete(event)}
                      className="touch-target flex h-7 w-7 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 hover:text-danger"
                    >
                      <Trash2 size={13} strokeWidth={1.8} />
                    </button>
                  </div>
                </div>

                <div className="px-4 pb-3">
                  <div className="space-y-2.5">
                    {autoFee.groups.map((group) => (
                      <FeeBreakdown key={group.name ?? ''} group={group} grouped={hasDivisions} />
                    ))}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-2.5">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-text-3">
                      {t('refereeEvents.total')}
                      {effective.manual && (
                        <>
                          <span className="rounded-[2px] bg-accent-muted px-1.5 py-px text-[11px] font-medium text-accent-text">
                            {t('refereeEvents.manualBadge')}
                          </span>
                          <button
                            type="button"
                            onClick={() => resetManual(event)}
                            className="text-[11px] text-text-3 underline-offset-2 hover:text-text hover:underline"
                          >
                            {t('refereeEvents.resetManual')}
                          </button>
                        </>
                      )}
                    </span>
                    <span className="text-[20px] font-semibold leading-none tracking-[-0.01em] text-text num">
                      {formatFeeAmount(effective.total)}
                    </span>
                  </div>

                  {autoFee.unmatchedCount > 0 && (
                    <p className="mt-1.5 text-[11px] text-warning">
                      {t('refereeEvents.unmatchedHint', { count: autoFee.unmatchedCount })}
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border-soft pt-3">
                    <StatTile
                      label={t('refereeEvents.matchCount')}
                      value={`${stats.matchCount}`}
                    />
                    <StatTile
                      label={t('refereeEvents.totalMatchTime')}
                      value={stats.totalMatchSec > 0 ? formatDuration(stats.totalMatchSec) : '—'}
                    />
                    <div className="min-w-0">
                      <div className="micro">{t('refereeEvents.roleBreakdown')}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {stats.roleStats.length > 0 ? (
                          stats.roleStats.map((stat) => (
                            <span key={stat.role} className="tag">
                              {roleLabel(stat.role)} × {stat.count}
                            </span>
                          ))
                        ) : (
                          <span className="text-[12px] text-text-3">—</span>
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="micro">{t('refereeEvents.formatBreakdown')}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {stats.formatStats.length > 0 ? (
                          stats.formatStats.map((stat) => (
                            <span key={stat.format} className="tag">
                              {t(`refereeEvents.formats.${stat.format}`)} × {stat.count}
                            </span>
                          ))
                        ) : (
                          <span className="text-[12px] text-text-3">—</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-3 border-t border-border-soft pt-2">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="micro">{t('refereeEvents.linkedRecords')}</span>
                        <span className="text-[11px] text-text-3 num">{stats.matchCount}</span>
                      </div>
                      {stats.activities.length > 0 ? (
                        autoFee.groups.filter((group) => group.activities.length > 0).map((group) => (
                          <div key={group.name ?? ''} className="divide-y divide-border-soft">
                            {hasDivisions && <p className="pt-2 text-[11px] text-text-3">{group.name ?? t('refereeEvents.noDivision')}</p>}
                            {[...group.activities].sort((a, b) => b.startAt.localeCompare(a.startAt)).map((activity) => (
                              <ActivityRow
                                key={activity.id}
                                activity={activity}
                                refereeEventName={event.name}
                                onClick={() => navigate(`/race/${activity.id}`)}
                              />
                            ))}
                          </div>
                        ))
                      ) : (
                        <p className="py-2 text-[11.5px] text-text-3">
                          {t('refereeEvents.noRecordsHint')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t('refereeEvents.deleteTitle')}
        description={t('refereeEvents.deleteDesc')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
