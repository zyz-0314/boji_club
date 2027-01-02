import { useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CalendarRange, Check, ChevronRight, Plus, Sparkles, Undo2 } from 'lucide-react';
import type { Plan, PlanSession } from '@/core/models';
import { planStore } from '@/core/plans/localStore';
import { planProgress, sessionCompletionAction } from '@/core/plans/progress';
import { todayKey } from '@/core/profile/validation';
import { formatWeekday } from '@/core/utils/format';
import { EmptyState } from '@/shared/components/EmptyState';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionIcon } from '@/shared/components/SessionIcon';
import { planSessionAnchor, sessionStatusChipClass, sessionStatusKey } from './sessionLabels';

interface AgendaEntry {
  plan: Plan;
  session: PlanSession;
}

function AgendaRow({
  entry,
  onCompletion,
}: {
  entry: AgendaEntry;
  onCompletion?: (id: string, action: 'complete' | 'undo') => void;
}) {
  const { t, i18n } = useTranslation();
  const { plan, session } = entry;
  const action = onCompletion ? sessionCompletionAction(session) : null;
  const isUndo = action === 'undo';
  const ActionIcon = isUndo ? Undo2 : Check;

  return (
    <li className="flex items-center gap-2 px-3 py-1 md:px-4">
      <Link
        to={`/plans/${plan.id}#${planSessionAnchor(session.id)}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[2px] py-1.5 hover:bg-surface-2"
      >
        <SessionIcon sport={session.sport} sessionType={session.sessionType} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-[14px] font-semibold leading-snug text-text">
            {session.title}
          </span>
          <span className="mt-0.5 block truncate text-[12px] text-text-2">
            {onCompletion ? plan.title : `${formatWeekday(session.date, i18n.language)} · ${plan.title}`}
          </span>
          <span
            className={`mt-1 inline-block rounded-[2px] px-1.5 font-mono text-[11px] ${sessionStatusChipClass(session.status)}`}
          >
            {t(sessionStatusKey(session.status))}
          </span>
        </span>
        <ChevronRight size={15} className="shrink-0 text-text-3" aria-hidden="true" />
      </Link>
      {action && onCompletion && (
        <button
          type="button"
          className={`${isUndo ? 'btn-secondary' : 'btn-primary'} min-h-11 shrink-0 gap-1 px-2.5 text-[12px] md:min-h-8`}
          onClick={() => onCompletion(session.id, action)}
        >
          <ActionIcon size={14} aria-hidden="true" />
          {t(isUndo ? 'plans.undoCompletion' : 'plans.sessionDone')}
        </button>
      )}
    </li>
  );
}

function PlanRow({ plan, progress }: { plan: Plan; progress?: ReturnType<typeof planProgress> }) {
  const { t } = useTranslation();

  return (
    <li>
      <Link
        to={`/plans/${plan.id}`}
        className="flex min-h-11 items-center gap-2.5 px-3 py-2.5 hover:bg-surface-2 md:px-4"
      >
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[13px] font-semibold text-text">{plan.title}</span>
          <span className="mt-0.5 block text-[11px] text-text-3 num">
            {plan.startDate} – {plan.endDate}
          </span>
        </span>
        {progress ? (
          <span
            aria-live="polite"
            className="shrink-0 whitespace-nowrap text-right text-[13px] font-semibold text-text num"
          >
            {t('plans.progressCount', progress)}
            <span className="block font-sans text-[11px] font-normal text-text-3">{t('plans.completed')}</span>
          </span>
        ) : (
          <span className="shrink-0 text-[11px] text-text-3">
            {t(plan.status === 'archived' ? 'plans.statusArchived' : 'plans.statusCompleted')}
          </span>
        )}
        <ChevronRight size={15} className="shrink-0 text-text-3" aria-hidden="true" />
      </Link>
    </li>
  );
}

export function PlansPage() {
  const { t } = useTranslation();
  const [data, setData] = useState(() => planStore.snapshot());

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const today = todayKey();
  const plans = [...data.plans].sort(
    (a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt),
  );
  const active = plans.filter((plan) => plan.status === 'active');
  const history = plans.filter((plan) => plan.status === 'completed' || plan.status === 'archived');
  const activeById = new Map(active.map((plan) => [plan.id, plan]));
  const agenda = data.sessions
    .flatMap((session) => {
      const plan = activeById.get(session.planId);
      return plan && session.sessionType !== 'rest' ? [{ plan, session }] : [];
    })
    .sort((a, b) => a.session.date.localeCompare(b.session.date) || a.session.order - b.session.order);
  const todayEntries = agenda.filter(({ session }) => session.date === today);
  const extraTodayEntries = todayEntries.slice(2);
  const next = agenda.find(
    ({ session }) => session.date > today && sessionCompletionAction(session) === 'complete',
  );

  async function updateCompletion(id: string, action: 'complete' | 'undo') {
    await planStore.setSessionCompletion(id, action);
    setData(planStore.snapshot());
  }

  const create = (
    <Link to="/plans/new" className="btn-primary min-h-11 gap-1 px-2.5 text-[12px] md:min-h-8">
      <Plus size={14} strokeWidth={2} aria-hidden="true" />
      {t('plans.manualCreate')}
    </Link>
  );
  const ai = (
    <Link
      to="/chat"
      className="btn-secondary min-h-11 min-w-11 px-2 text-[12px] md:min-h-8 md:min-w-0"
      aria-label={t('plans.generate')}
    >
      <Sparkles size={14} strokeWidth={1.8} aria-hidden="true" />
      <span className={plans.length > 0 ? 'hidden sm:inline' : undefined}>{t('plans.generate')}</span>
    </Link>
  );

  return (
    <div className="space-y-3">
      <PageHeader
        title={t('plans.title')}
        actions={plans.length > 0 && (
          <>
            {ai}
            {create}
          </>
        )}
      />

      {plans.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={CalendarRange}
            title={t('plans.emptyTitle')}
            description={t('plans.emptyDesc')}
            action={create}
            secondary={ai}
          />
        </section>
      ) : (
        <>
          {active.length > 0 ? (
            <>
              <div className="panel grid divide-y divide-border-soft md:grid-cols-2 md:divide-x md:divide-y-0">
                <section aria-labelledby="plans-today">
                  <div className="block-head">
                    <h2 id="plans-today" className="block-title">{t('plans.today')}</h2>
                    <span className="block-meta">{today}</span>
                  </div>
                  {todayEntries.length > 0 ? (
                    <>
                      <ul className="divide-y divide-border-soft">
                        {todayEntries.slice(0, 2).map((entry) => (
                          <AgendaRow key={entry.session.id} entry={entry} onCompletion={updateCompletion} />
                        ))}
                      </ul>
                      {extraTodayEntries.length > 0 && (
                        <details className="border-t border-border-soft">
                          <summary className="min-h-11 cursor-pointer px-3 py-3 text-[13px] font-medium text-text-2 md:px-4">
                            {t('plans.moreToday', { count: extraTodayEntries.length })}
                          </summary>
                          <ul className="divide-y divide-border-soft border-t border-border-soft">
                            {extraTodayEntries.map((entry) => (
                              <AgendaRow key={entry.session.id} entry={entry} onCompletion={updateCompletion} />
                            ))}
                          </ul>
                        </details>
                      )}
                    </>
                  ) : (
                    <p className="px-3 py-3 text-[13px] text-text-2 md:px-4">{t('plans.noToday')}</p>
                  )}
                </section>
                <section aria-labelledby="plans-next">
                  <div className="block-head">
                    <h2 id="plans-next" className="block-title">{t('plans.nextSession')}</h2>
                  </div>
                  {next ? (
                    <ul>
                      <AgendaRow entry={next} />
                    </ul>
                  ) : (
                    <p className="px-3 py-3 text-[13px] text-text-2 md:px-4">{t('plans.noUpcoming')}</p>
                  )}
                </section>
              </div>

              <section className="panel">
                <div className="block-head">
                  <h2 className="block-title">{t('plans.activePlans')}</h2>
                </div>
                <ul className="divide-y divide-border-soft">
                  {active.map((plan) => (
                    <PlanRow
                      key={plan.id}
                      plan={plan}
                      progress={planProgress(data.sessions.filter((session) => session.planId === plan.id))}
                    />
                  ))}
                </ul>
              </section>
            </>
          ) : (
            <p className="panel px-4 py-4 text-[13px] text-text-2">{t('plans.noActive')}</p>
          )}

          {history.length > 0 && (
            <section className="panel">
              <div className="block-head">
                <h2 className="block-title">{t('plans.history')}</h2>
              </div>
              <ul className="divide-y divide-border-soft">
                {history.map((plan) => <PlanRow key={plan.id} plan={plan} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
