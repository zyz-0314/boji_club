import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PlanSession } from '@/core/models';
import { SportIcon } from './SportIcon';

interface PlanCardProps {
  title: string;
  goal?: string;
  sport: PlanSession['sport'];
  target?: string;
  done?: boolean;
  actions?: React.ReactNode;
  onClick?: () => void;
}

export function PlanCard({ title, goal, sport, target, done, actions, onClick }: PlanCardProps) {
  const { t } = useTranslation();
  return (
    <div className={clsx('rounded-lg border border-border bg-surface p-3.5', done && 'opacity-55')}>
      <button type="button" onClick={onClick} className="flex w-full items-start gap-2.5 text-left">
        <SportIcon sport={sport} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13.5px] font-semibold text-text">{title}</span>
            {done && (
              <Check
                size={13}
                strokeWidth={2.2}
                className="shrink-0 text-success"
                aria-label={t('plans.statusCompleted')}
              />
            )}
          </span>
          {goal && <span className="mt-0.5 block text-[12px] text-text-2">{goal}</span>}
          {target && <span className="mt-1 block text-[11px] text-text-3 num">{target}</span>}
        </span>
      </button>
      {actions && <div className="mt-2.5 flex gap-1.5">{actions}</div>}
    </div>
  );
}
