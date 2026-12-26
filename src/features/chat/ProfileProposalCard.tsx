import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import type { BodyMetrics } from '@/core/models/profile';
import type { ProfileChange, ProfileProposal } from '@/core/ai/profileProposal';
import { formatDuration } from '@/core/utils/format';
import { cn } from '@/shared/cn';

const BODY_UNITS: Record<keyof BodyMetrics, string | undefined> = {
  birthYear: undefined,
  heightCm: 'cm',
  weightKg: 'kg',
  restingHr: 'bpm',
  maxHr: 'bpm',
};

function unitSuffix(field: keyof BodyMetrics): string {
  const unit = BODY_UNITS[field];
  return unit ? ` ${unit}` : '';
}

interface Props {
  proposal: ProfileProposal;
  error?: string;
  onConfirm: () => void;
  onDismiss: () => void;
}

export function ProfileProposalCard({ proposal, error, onConfirm, onDismiss }: Props) {
  const { t } = useTranslation();
  const pending = proposal.status === 'pending';

  const fieldValue = (
    field: string,
    value: string | number | string[] | number[],
  ): string => {
    if (Array.isArray(value)) {
      return field === 'trainingDays'
        ? value.map((day) => t(`weekdays.long.${day}`)).join(' · ')
        : value.map((sport) => t(`sports.${sport}`)).join(' · ');
    }
    if (field === 'primarySport') return t(`sports.${value}`);
    return String(value);
  };

  const renderChange = (change: ProfileChange, index: number) => {
    if (change.kind === 'profile') {
      const { field, before, after } = change.change;
      return (
        <div key={index} className="flex items-start justify-between gap-3 py-1.5">
          <span className="text-[11px] text-text-3">{t(`profileProposal.field.${field}`)}</span>
          <span className="min-w-0 text-right text-[12px] leading-relaxed text-text-2">
            {before != null && before !== '' && (
              <>
                <span className="text-text-3 line-through">{fieldValue(field, before)}</span>
                <span className="mx-1 text-text-3">→</span>
              </>
            )}
            {fieldValue(field, after)}
          </span>
        </div>
      );
    }
    if (change.kind === 'body') {
      const { field, before, after } = change.change;
      return (
        <div key={index} className="flex items-start justify-between gap-3 py-1.5">
          <span className="text-[11px] text-text-3">{t(`profileProposal.field.${field}`)}</span>
          <span className="min-w-0 text-right text-[12px] leading-relaxed text-text-2 num">
            {before != null && (
              <>
                <span className="text-text-3 line-through">
                  {before}
                  {unitSuffix(field)}
                </span>
                <span className="mx-1 text-text-3">→</span>
              </>
            )}
            {after}
            {unitSuffix(field)}
          </span>
        </div>
      );
    }
    if (change.kind === 'record') {
      const { record, replaced } = change.change;
      const value =
        record.metric === 'time' ? formatDuration(record.value) : `${record.value} kg`;
      return (
        <div key={index} className="flex items-start justify-between gap-3 py-1.5">
          <span className="text-[11px] text-text-3">{t('profileProposal.record')}</span>
          <span className="min-w-0 text-right text-[12px] leading-relaxed text-text-2">
            <span className="block">
              {record.label} · <span className="num">{value}</span>
            </span>
            <span className="mt-0.5 block text-[11px] text-text-3">
              {record.achievedOn}
              {record.eventName ? ` · ${record.eventName}` : ''}
              {replaced ? ` · ${t('profileProposal.recordReplaced')}` : ''}
            </span>
          </span>
        </div>
      );
    }
    const { goal } = change.change;
    const target = goal.target.kind === 'time' ? formatDuration(goal.target.seconds) : goal.target.text;
    return (
      <div key={index} className="flex items-start justify-between gap-3 py-1.5">
        <span className="text-[11px] text-text-3">{t('profileProposal.goal')}</span>
        <span className="min-w-0 text-right text-[12px] leading-relaxed text-text-2">
          <span className="block">
            {goal.title} · {target}
          </span>
          <span className="mt-0.5 block text-[11px] text-text-3">
            {t(`sports.${goal.sport}`)}
            {goal.targetDate ? ` · ${t('profileProposal.goalDate', { date: goal.targetDate })}` : ''}
          </span>
        </span>
      </div>
    );
  };

  return (
    <section className="max-w-[85%] rounded-[2px] border border-border bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border-soft px-3 py-2">
        <span className="text-[12.5px] font-semibold text-text">
          {t('profileProposal.title')}
        </span>
        <span
          className={cn(
            'tag',
            pending && 'border-alert text-alert-text',
            proposal.status === 'applied' && 'text-success',
          )}
        >
          {t(`profileProposal.${proposal.status}`)}
        </span>
      </div>
      <div className="divide-y divide-border-soft px-3">
        {proposal.changes.map(renderChange)}
      </div>
      {error && <p className="px-3 pt-1 text-[11px] text-danger">{t('profileProposal.saveFailed')}</p>}
      {pending && (
        <div className="flex items-center justify-end gap-1.5 border-t border-border-soft px-3 py-2">
          <button
            type="button"
            onClick={onDismiss}
            className="btn-ghost h-7 px-2 text-[11.5px]"
          >
            <X size={12} strokeWidth={2} />
            {t('profileProposal.cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="btn-primary h-7 px-2.5 text-[11.5px]"
          >
            <Check size={12} strokeWidth={2} />
            {t('profileProposal.confirm')}
          </button>
        </div>
      )}
    </section>
  );
}
