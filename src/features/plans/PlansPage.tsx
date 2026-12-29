import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CalendarRange, Plus, Sparkles } from 'lucide-react';
import type { Plan, PlanSession, SessionStatus } from '@/core/models';
import { completionRate } from '@/core/models';
import { planStore } from '@/core/plans/localStore';
import { todayKey } from '@/core/profile/validation';
import { formatWeekday } from '@/core/utils/format';
import { EmptyState } from '@/shared/components/EmptyState';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionIcon } from '@/shared/components/SessionIcon';
import { StatTile } from '@/shared/components/StatTile';
import { sessionStatusChipClass } from './sessionLabels';

function statusKey(status: SessionStatus | Plan['status']): string {
  const key =
    status === 'archived' ? 'Archived' : `${status.charAt(0).toUpperCase()}${status.slice(1)}`;
  return `plans.status${key}`;
}

export function PlansPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [currentSessions, setCurrentSessions] = useState<PlanSession[]>([]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const list = await planStore.list();
      const active = list.find((plan) => plan.status === 'active');
      const sessions = active ? await planStore.sessions(active.id) : [];
      if (!alive) return;
      setPlans(list);
      setCurrentSessions(sessions);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const today = todayKey();
  const current = plans?.find((plan) => plan.status === 'active') ?? null;
  const history = (plans ?? []).filter(
    (plan) => plan.status === 'completed' || plan.status === 'archived',
  );

  const rate = Math.round(completionRate(currentSessions, today) * 100);
  const activeSessions = currentSessions.filter((session) => session.sessionType !== 'rest');
  const restCount = currentSessions.length - activeSessions.length;
  const completed = activeSessions.filter((session) => session.status === 'completed').length;
  const partial = activeSessions.filter((session) => session.status === 'partial').length;
  const missed = activeSessions.filter((session) => session.status === 'missed').length;
  const skipped = activeSessions.filter((session) => session.status === 'skipped').length;
  const upcoming = currentSessions
    .filter(
      (session) =>
        session.date >= today &&
        session.sessionType !== 'rest' &&
        (session.status === 'planned' || session.status === 'rescheduled'),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    .slice(0, 4);

  return (
    <div>
      <PageHeader
        title={t('plans.title')}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/chat')}
              aria-label={t('plans.generate')}
              title={t('plans.generate')}
              className="btn-secondary h-8 px-2 text-[12px]"
            >
              <Sparkles size={14} strokeWidth={1.8} />
              <span className="hidden sm:inline">{t('plans.generate')}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/plans/new')}
              className="btn-primary h-8 px-2.5 text-[12px]"
            >
              <Plus size={14} strokeWidth={2} />
              {t('plans.manualCreate')}
            </button>
          </>
        }
      />

      {plans === null ? (
        <section className="panel px-4 py-8 text-center text-[11.5px] text-text-3" aria-busy="true">
          …
        </section>
      ) : plans.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={CalendarRange}
            title={t('plans.emptyTitle')}
            description={t('plans.emptyDesc')}
            action={
              <button
                type="button"
                className="btn-primary"
                onClick={() => navigate('/plans/new')}
              >
                <Plus size={14} strokeWidth={2} />
                {t('plans.manualCreate')}
              </button>
            }
            secondary={
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate('/chat')}
              >
                <Sparkles size={14} strokeWidth={1.8} />
                {t('plans.generate')}
              </button>
            }
          />
        </section>
      ) : (
        <>
          {current ? (
            <>
              <section className="panel mb-3">
                <div className="block-head">
                  <h2 className="block-title">{t('plans.current')}</h2>
                  <span className="text-[14px] font-semibold text-text num">{rate}%</span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/plans/${current.id}`)}
                  className="w-full px-4 py-3 text-left"
                >
                  <div className="flex min-w-0 items-baseline justify-between gap-2">
                    <h3 className="truncate text-[14px] font-semibold text-text">
                      {current.title}
                    </h3>
                  </div>
                  {current.goalDescription && (
                    <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-text-2">
                      {current.goalDescription}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-text-3 num">
                    {current.startDate} – {current.endDate} ·{' '}
                    {restCount > 0
                      ? t('plans.sessionsWithRest', {
                          active: activeSessions.length,
                          rest: restCount,
                        })
                      : t('plans.sessions', { count: activeSessions.length })}
                  </p>
                  <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${rate}%` }} />
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 border-t border-border-soft pt-3">
                    <StatTile label={t('plans.completed')} value={`${completed}`} />
                    <StatTile
                      label={t('plans.sessionPartial')}
                      value={`${partial}`}
                      tone={partial > 0 ? 'warning' : 'default'}
                    />
                    <StatTile
                      label={t('plans.missed')}
                      value={`${missed}`}
                      tone={missed > 0 ? 'danger' : 'default'}
                    />
                    <StatTile label={t('plans.skipped')} value={`${skipped}`} />
                  </div>
                </button>
              </section>

              <section className="panel mb-3">
                <div className="block-head">
                  <h2 className="block-title">{t('plans.upcoming')}</h2>
                  <span className="block-meta">{upcoming.length}</span>
                </div>
                {upcoming.length === 0 ? (
                  <p className="px-4 py-3 text-[11.5px] text-text-3">{t('plans.noUpcoming')}</p>
                ) : (
                  <div className="px-3 py-1">
                    <div className="divide-y divide-border-soft">
                      {upcoming.map((session) => (
                        <div
                          key={session.id}
                          className="flex min-h-[48px] items-center gap-2.5 py-2"
                        >
                          <SessionIcon
                            sport={session.sport}
                            sessionType={session.sessionType}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-text">
                              {session.title}
                            </div>
                            <div className="text-[11px] text-text-3 num">
                              {formatWeekday(session.date, i18n.language)}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-[3px] px-1.5 py-px text-[11px] font-medium ${sessionStatusChipClass(session.status)}`}
                          >
                            {t(statusKey(session.status))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="panel mb-3 px-4 py-5 text-center">
              <p className="text-[12px] text-text-3">{t('plans.noActive')}</p>
              <button
                type="button"
                className="btn-primary mt-3"
                onClick={() => navigate('/plans/new')}
              >
                <Plus size={14} strokeWidth={2} />
                {t('plans.manualCreate')}
              </button>
            </section>
          )}

          {history.length > 0 && (
            <section className="panel">
              <div className="block-head">
                <h2 className="block-title">{t('plans.history')}</h2>
              </div>
              <div className="px-3 py-1">
                <div className="divide-y divide-border-soft">
                  {history.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => navigate(`/plans/${plan.id}`)}
                      className="flex min-h-[48px] w-full items-center gap-2.5 py-2 text-left"
                    >
                      <span className="inline-flex h-[26px] w-[26px] items-center justify-center rounded bg-surface-2 text-text-3">
                        <Sparkles size={13} strokeWidth={1.8} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-text">
                          {plan.title}
                        </span>
                        <span className="block text-[11px] text-text-3 num">
                          {plan.startDate} – {plan.endDate}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] text-text-3">
                        {t(statusKey(plan.status))}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
