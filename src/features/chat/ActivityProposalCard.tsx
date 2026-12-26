import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import type { ActivityProposal } from '@/core/ai/activityProposal';
import { formatDistance, formatDuration, formatPace } from '@/core/utils/format';
import { cn } from '@/shared/cn';

const MAX_VISIBLE_SPLITS = 6;

function startLabel(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

interface Props {
  proposal: ActivityProposal;
  error?: string;
  onConfirm: () => void;
  onDismiss: () => void;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <span className="shrink-0 text-[11px] text-text-3">{label}</span>
      <span className="min-w-0 text-right text-[12px] leading-relaxed text-text-2">{children}</span>
    </div>
  );
}

export function ActivityProposalCard({ proposal, error, onConfirm, onDismiss }: Props) {
  const { t } = useTranslation();
  const { activity } = proposal;
  const pending = proposal.status === 'pending';
  const { metrics } = activity;
  const running = activity.sportData.sport === 'running' ? activity.sportData.data : undefined;
  const strength =
    activity.sportData.sport === 'strength' ? activity.sportData.data : undefined;
  const splits = running?.splits ?? [];

  return (
    <section className="max-w-[85%] rounded-[2px] border border-border bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border-soft px-3 py-2">
        <span className="text-[12.5px] font-semibold text-text">
          {t('activityProposal.title')}
        </span>
        <span
          className={cn(
            'tag',
            pending && 'border-alert text-alert-text',
            proposal.status === 'applied' && 'text-success',
          )}
        >
          {t(`activityProposal.${proposal.status}`)}
        </span>
      </div>
      <div className="divide-y divide-border-soft px-3">
        <Row label={t('activityProposal.fields.sport')}>
          {t(`sports.${activity.sport}`)}
          {activity.title ? ` · ${activity.title}` : ''}
        </Row>
        <Row label={t('activityProposal.fields.dateTime')}>
          <span className="num">{startLabel(activity.startAt)}</span>
        </Row>
        <Row label={t('activityProposal.fields.duration')}>
          <span className="num">{formatDuration(activity.durationSec)}</span>
        </Row>
        {activity.distanceM != null && (
          <Row label={t('activityProposal.fields.distance')}>
            <span className="num">{formatDistance(activity.distanceM)}</span>
          </Row>
        )}
        {metrics.avgPaceSecPerKm != null && (
          <Row label={t('activityProposal.fields.pace')}>
            <span className="num">{formatPace(metrics.avgPaceSecPerKm)}</span>
          </Row>
        )}
        {metrics.avgHr != null && (
          <Row label={t('activityProposal.fields.avgHr')}>
            <span className="num">{metrics.avgHr} bpm</span>
          </Row>
        )}
        {metrics.maxHr != null && (
          <Row label={t('activityProposal.fields.maxHr')}>
            <span className="num">{metrics.maxHr} bpm</span>
          </Row>
        )}
        {activity.perceivedExertion != null && (
          <Row label={t('activityProposal.fields.rpe')}>
            <span className="num">
              {t('activityProposal.rpeValue', { value: activity.perceivedExertion })}
            </span>
          </Row>
        )}
        {running?.workoutType && (
          <Row label={t('activityProposal.fields.workoutType')}>
            {t(`workoutTypes.${running.workoutType}`)}
          </Row>
        )}
        {running?.surface && (
          <Row label={t('activityProposal.fields.surface')}>
            {t(`surfaces.${running.surface}`)}
          </Row>
        )}
        {activity.locationName && (
          <Row label={t('activityProposal.fields.location')}>{activity.locationName}</Row>
        )}
        {strength && strength.exercises.length > 0 && (
          <Row label={t('activityProposal.fields.exercises')}>
            <span className="block">
              {strength.exercises
                .map((exercise) => `${exercise.name} ${t('activityProposal.setsCount', { count: exercise.sets.length })}`)
                .join(' · ')}
            </span>
            {strength.totalVolumeKg ? (
              <span className="mt-0.5 block text-[11px] text-text-3 num">
                {t('activityProposal.volume', { value: strength.totalVolumeKg })}
              </span>
            ) : null}
          </Row>
        )}
        {splits.length > 0 && (
          <Row label={t('activityProposal.fields.splits')}>
            <span className="block space-y-0.5">
              {splits.slice(0, MAX_VISIBLE_SPLITS).map((split) => (
                <span key={split.index} className="block num">
                  #{split.index} {formatDistance(split.distanceM)} · {formatDuration(split.durationSec)}
                  {split.avgHr ? ` · HR ${split.avgHr}` : ''}
                </span>
              ))}
              {splits.length > MAX_VISIBLE_SPLITS && (
                <span className="block text-[11px] text-text-3">
                  {t('activityProposal.splitsMore', { count: splits.length - MAX_VISIBLE_SPLITS })}
                </span>
              )}
            </span>
          </Row>
        )}
        {activity.notes && (
          <Row label={t('activityProposal.fields.notes')}>
            <span className="block whitespace-pre-wrap break-words">{activity.notes}</span>
          </Row>
        )}
        {activity.tags.length > 0 && (
          <Row label={t('activityProposal.fields.tags')}>{activity.tags.join(' · ')}</Row>
        )}
      </div>
      {error && <p className="px-3 pt-1 text-[11px] text-danger">{t('activityProposal.saveFailed')}</p>}
      {pending && (
        <div className="flex items-center justify-end gap-1.5 border-t border-border-soft px-3 py-2">
          <button type="button" onClick={onDismiss} className="btn-ghost h-7 px-2 text-[11.5px]">
            <X size={12} strokeWidth={2} />
            {t('activityProposal.cancel')}
          </button>
          <button type="button" onClick={onConfirm} className="btn-primary h-7 px-2.5 text-[11.5px]">
            <Check size={12} strokeWidth={2} />
            {t('activityProposal.confirm')}
          </button>
        </div>
      )}
      {proposal.status === 'applied' && (
        <div className="flex justify-end border-t border-border-soft px-3 py-2">
          <Link
            to={`/activity/${activity.id}`}
            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-text hover:underline"
          >
            <ExternalLink size={12} strokeWidth={1.8} />
            {t('activityProposal.view')}
          </Link>
        </div>
      )}
    </section>
  );
}
