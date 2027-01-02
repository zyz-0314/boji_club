import { useTranslation } from 'react-i18next';
import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Pencil, Sparkles, Trash2 } from 'lucide-react';
import { allActivities, removeSavedActivity } from '@/core/dev/savedActivities';
import type { Activity } from '@/core/models';
import { refereeMatchDisplay, refereeMatchupLabel } from '@/core/refereeEvents/calc';
import { eventForActivity, loadRefereeEvents } from '@/core/refereeEvents/store';
import { formatDayLong, formatDistance, formatDuration, formatPace } from '@/core/utils/format';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { PageHeader } from '@/shared/components/PageHeader';
import { StatTile } from '@/shared/components/StatTile';
import { SportIcon } from '@/shared/components/SportIcon';
import { SplitsPanel } from '@/shared/components/SplitsPanel';
import { TagLinks } from '@/shared/components/TagLinks';

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel mb-3">
      <div className="block-head">
        <h2 className="block-title">{title}</h2>
      </div>
      <div className="px-4 py-3">{children}</div>
    </section>
  );
}

function TextRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3 py-1.5 text-[12.5px]">
      <span className="w-[72px] shrink-0 text-[11px] uppercase tracking-[0.05em] text-text-3">
        {label}
      </span>
      <span className="min-w-0 flex-1 leading-relaxed text-text-2">{value}</span>
    </div>
  );
}

export function RaceDetailPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const activities = allActivities();
  const activity: Activity =
    activities.find((a) => a.id === id && a.kind === 'race') ??
    activities.find((a) => a.kind === 'race')!;
  const race = activity.race;
  const football = activity.sportData.sport === 'football' ? activity.sportData.data : undefined;
  const splits =
    activity.sportData.sport === 'running' || activity.sportData.sport === 'football'
      ? activity.sportData.data.splits
      : undefined;
  const raceLabel = activity.raceTypeLabel ?? t('common.race');
  const [confirmOpen, setConfirmOpen] = useState(false);

  function deleteRecord() {
    removeSavedActivity(activity.id);
    navigate('/history');
  }

  if (activity.sport === 'referee') {
    const referee =
      activity.sportData.sport === 'referee' ? activity.sportData.data : undefined;
    const linkedEvent = eventForActivity(loadRefereeEvents(), activity.id);
    const match = refereeMatchDisplay(activity, linkedEvent?.name);
    const halves = [referee?.matchFirstHalfSec, referee?.matchSecondHalfSec];
    const matchTimeLabel = halves.some((seconds) => seconds != null)
      ? halves.map((seconds) => seconds != null ? `${Math.round(seconds / 60)}'` : '—').join(' + ')
      : '—';
    return (
      <div className="pb-6">
        <PageHeader
          title={match.title ?? t('race.detailTitle')}
          meta={`${t('common.race')} · ${raceLabel} · ${formatDayLong(activity.startAt, i18n.language)}`}
          back
          actions={
            <>
              <button
                type="button"
                aria-label={t('activity.edit')}
                title={t('activity.edit')}
                onClick={() => navigate(`/activity/${activity.id}/edit`, { state: { fromRaceDetail: true } })}
                className="touch-target flex h-8 w-8 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
              >
                <Pencil size={15} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                aria-label={t('activity.delete')}
                title={t('activity.delete')}
                onClick={() => setConfirmOpen(true)}
                className="touch-target flex h-8 w-8 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
              >
                <Trash2 size={15} strokeWidth={1.8} />
              </button>
            </>
          }
        />

        <section className="panel mb-3">
          <div className="block-head">
            <h2 className="block-title">{t('race.refereeInfo')}</h2>
          </div>
          <div className="px-4 py-3">
            <div className="flex items-center gap-2.5">
              <SportIcon sport="referee" size={30} />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase tracking-[0.06em] text-text-3">
                  {t('add.eventMain')}
                </div>
                <div className="truncate text-[15px] font-medium text-text">
                  {match.eventName ?? match.title ?? '—'}
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border-soft pt-3 sm:grid-cols-3">
              <StatTile
                label={t('add.subEvent')}
                value={match.subEvent || '—'}
              />
              <StatTile label={t('add.raceType')} value={raceLabel} />
              <StatTile
                label={t('add.refereeRole')}
                value={referee?.role ? t(`refereeRoles.${referee.role}`) : '—'}
              />
              <StatTile
                label={t('add.matchLocation')}
                value={activity.locationName ?? '—'}
                className="col-span-2 sm:col-span-1"
              />
              <StatTile
                label={t('race.matchup')}
                value={refereeMatchupLabel(referee) || '—'}
                className="col-span-2 sm:col-span-1"
              />
              <StatTile label={t('add.matchTime')} value={matchTimeLabel} />
              <StatTile
                label={t('add.actualTime')}
                value={activity.durationSec > 0 ? formatDuration(activity.durationSec) : '—'}
              />
            </div>
          </div>
        </section>

        {referee?.role !== 'fourth' && (
          <section className="panel mb-3">
            <div className="block-head">
              <h2 className="block-title">{t('race.refereeMetrics')}</h2>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3 sm:grid-cols-3">
              <StatTile
                label={t('add.refereeDistance')}
                value={activity.distanceM != null ? formatDistance(activity.distanceM) : '—'}
              />
              <StatTile
                label={t('add.avgHr')}
                value={activity.metrics.avgHr != null ? `${activity.metrics.avgHr}` : '—'}
              />
              <StatTile
                label={t('add.calories')}
                value={
                  activity.metrics.caloriesKcal != null
                    ? `${activity.metrics.caloriesKcal} kcal`
                    : '—'
                }
              />
            </div>
          </section>
        )}

        <Block title={t('add.refereeLog')}>
          {activity.notes ? (
            <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-text-2">
              {activity.notes}
            </p>
          ) : (
            <p className="text-[11.5px] text-text-3">{t('activity.journalEmpty')}</p>
          )}
        </Block>

        {activity.tags.length > 0 && (
          <Block title={t('activity.tags')}>
            <TagLinks tags={activity.tags} />
          </Block>
        )}

        <button
          type="button"
          onClick={() => navigate(`/chat?attach=${encodeURIComponent(activity.id)}`)}
          className="btn-primary w-full"
        >
          <Sparkles size={14} strokeWidth={1.8} />
          {t('race.deepReview')}
        </button>

        <ConfirmDialog
          open={confirmOpen}
          title={t('activity.deleteTitle')}
          description={t('activity.deleteConfirm')}
          confirmLabel={t('activity.delete')}
          onConfirm={deleteRecord}
          onCancel={() => setConfirmOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="pb-6">
      <PageHeader
        title={activity.title ?? race?.eventName ?? t('race.detailTitle')}
        meta={`${t('common.race')} · ${raceLabel} · ${formatDayLong(activity.startAt, i18n.language)}`}
        back
        actions={
          <>
            <button
              type="button"
              aria-label={t('activity.edit')}
              title={t('activity.edit')}
              onClick={() => navigate(`/activity/${activity.id}/edit`)}
              className="touch-target flex h-8 w-8 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
            >
              <Pencil size={15} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              aria-label={t('activity.delete')}
              title={t('activity.delete')}
              onClick={() => setConfirmOpen(true)}
              className="touch-target flex h-8 w-8 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
            >
              <Trash2 size={15} strokeWidth={1.8} />
            </button>
            {race?.importance === 3 && (
              <span className="rounded-[3px] bg-accent-muted px-1.5 py-px text-[11px] font-medium text-accent-text">
                {t('race.importanceHigh')}
              </span>
            )}
          </>
        }
      />

      {football ? (
        <section className="panel mb-3">
          <div className="block-head">
            <h2 className="block-title">{t('race.result')}</h2>
            {race?.resultText && !football.score && (
              <span className="block-meta">{race.resultText}</span>
            )}
          </div>
          <div className="px-4 py-3">
            <div className="flex items-center gap-2.5">
              <SportIcon sport="football" size={30} />
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] text-text-3">
                  {football.teamName ?? '—'} · {football.opponent ?? '—'}
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-[28px] font-semibold leading-none tracking-[-0.02em] text-text num">
                    {football.score ? `${football.score.us} : ${football.score.them}` : '—'}
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border-soft pt-3 sm:grid-cols-4">
              <StatTile
                label={t('race.position')}
                value={football.position ? t(`positions.${football.position}`) : '—'}
              />
              <StatTile
                label={t('race.goalsAssists')}
                value={`${football.goals ?? 0} / ${football.assists ?? 0}`}
              />
              <StatTile
                label={t('race.minutesPlayed')}
                value={football.minutesPlayed != null ? `${football.minutesPlayed}'` : '—'}
              />
              <StatTile label={t('add.venue')} value={activity.locationName ?? football.venue ?? '—'} />
            </div>
          </div>
        </section>
      ) : (
        <section className="panel mb-3">
          <div className="block-head">
            <h2 className="block-title">{t('race.result')}</h2>
          </div>
          <div className="px-4 py-3">
            <div className="mb-3 flex items-center gap-2.5">
              <SportIcon sport={activity.sport} size={30} />
              <div>
                <div className="text-[11px] uppercase tracking-[0.06em] text-text-3">
                  {t('race.chipTime')}
                </div>
                <div className="text-[22px] font-semibold leading-tight text-text num">
                  {race?.chipTimeSec != null ? formatDuration(race.chipTimeSec) : '—'}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border-soft pt-3 sm:grid-cols-3">
              <StatTile
                label={t('race.gunTime')}
                value={race?.gunTimeSec != null ? formatDuration(race.gunTimeSec) : '—'}
              />
              <StatTile
                label={t('race.overallRank')}
                value={race?.overallRank != null ? `#${race.overallRank}` : '—'}
              />
              <StatTile
                label={t('race.categoryRank')}
                value={race?.categoryRank != null ? `#${race.categoryRank}` : '—'}
              />
              <StatTile label={t('add.bib')} value={race?.bib ?? '—'} />
              <StatTile
                label={t('add.fieldSize')}
                value={race?.fieldSize != null ? `${race.fieldSize}` : '—'}
              />
              <StatTile label={t('activity.distance')} value={formatDistance(activity.distanceM)} />
            </div>
          </div>
        </section>
      )}

      <Block title={t('race.selfReview')}>
        <div className="grid grid-cols-2 gap-x-4">
          <StatTile
            label={t('race.performance')}
            value={activity.performanceRating != null ? `${activity.performanceRating}/10` : '—'}
          />
          <StatTile
            label={t('race.fatigue')}
            value={activity.fatigueLevel != null ? `${activity.fatigueLevel}/10` : '—'}
          />
        </div>
        {activity.improvementAreas.length > 0 && (
          <>
            <div className="mt-3 border-t border-border-soft pt-2.5">
              <span className="field-label">{t('race.improvementAreas')}</span>
              <div className="flex flex-wrap gap-1.5">
                {activity.improvementAreas.map((area) => (
                  <span key={area} className="tag">
                    {area}
                  </span>
                ))}
              </div>
            </div>
          </>
        )}
      </Block>

      {activity.sport === 'running' && (
        <Block title={t('activity.metrics')}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <StatTile label={t('activity.duration')} value={formatDuration(activity.durationSec)} />
            <StatTile
              label={t('activity.pace')}
              value={formatPace(activity.metrics.avgPaceSecPerKm)}
            />
            <StatTile label={t('activity.avgHr')} value={`${activity.metrics.avgHr ?? '—'}`} />
          </div>
        </Block>
      )}

      <SplitsPanel splits={splits ?? []} sport={activity.sport} />

      {(race?.weather || race?.courseProfile) && (
        <Block title={t('race.weather')}>
          {race?.weather && (
            <div className="flex flex-wrap gap-1.5 text-[11.5px] text-text-2">
              {race.weather.tempC != null && <span className="tag">{race.weather.tempC}°C</span>}
              {race.weather.condition && <span className="tag">{race.weather.condition}</span>}
              {race.weather.humidityPct != null && (
                <span className="tag">{race.weather.humidityPct}%</span>
              )}
            </div>
          )}
          {race?.courseProfile && (
            <p className="mt-2 text-[12.5px] leading-relaxed text-text-2">{race.courseProfile}</p>
          )}
        </Block>
      )}

      {football?.keyEvents && football.keyEvents.length > 0 && (
        <Block title={t('race.keyEvents')}>
          <ul className="flex flex-col gap-1.5 text-[12.5px] text-text-2">
            {football.keyEvents.map((event) => (
              <li key={event} className="flex gap-2">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />
                {event}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {race?.keyMoments && race.keyMoments.length > 0 && (
        <Block title={t('race.keyMoments')}>
          <ul className="flex flex-col gap-1.5 text-[12.5px] text-text-2">
            {race.keyMoments.map((moment) => (
              <li key={moment} className="flex gap-2">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />
                {moment}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {(race?.mentalNotes || race?.mistakes?.length || race?.nutrition) && (
        <Block title={t('race.reviewNotes')}>
          <div className="divide-y divide-border-soft">
            {race?.mentalNotes && <TextRow label={t('race.mental')} value={race.mentalNotes} />}
            {race?.mistakes && race.mistakes.length > 0 && (
              <TextRow label={t('race.mistakes')} value={race.mistakes.join('、')} />
            )}
            {race?.nutrition && <TextRow label={t('race.nutrition')} value={race.nutrition} />}
          </div>
        </Block>
      )}

      <Block title={t('activity.journal')}>
        {activity.notes ? (
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-text-2">
            {activity.notes}
          </p>
        ) : (
          <p className="text-[11.5px] text-text-3">{t('activity.journalEmpty')}</p>
        )}
      </Block>

      {activity.tags.length > 0 && (
        <Block title={t('activity.tags')}>
          <TagLinks tags={activity.tags} />
        </Block>
      )}

      <Block title={t('race.historyCompare')}>
        <p className="text-[11.5px] text-text-3">{t('common.previewOnly')}</p>
      </Block>

      <button
        type="button"
        onClick={() => navigate(`/chat?attach=${encodeURIComponent(activity.id)}`)}
        className="btn-primary w-full"
      >
        <Sparkles size={14} strokeWidth={1.8} />
        {t('race.deepReview')}
      </button>

      <ConfirmDialog
        open={confirmOpen}
        title={t('activity.deleteTitle')}
        description={t('activity.deleteConfirm')}
        confirmLabel={t('activity.delete')}
        onConfirm={deleteRecord}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
