import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarRange,
  Check,
  Plus,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type { Plan, PlanSession } from '@/core/models';
import { applySessionDate, datesBetween, nextOrderForDate } from '@/core/plans/draft';
import { planStore } from '@/core/plans/localStore';
import { planProgress, sessionCompletionAction } from '@/core/plans/progress';
import { todayKey } from '@/core/profile/validation';
import { formatPace, formatWeekday } from '@/core/utils/format';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DatePicker } from '@/shared/components/DatePicker';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionIcon } from '@/shared/components/SessionIcon';
import { Sheet } from '@/shared/components/Sheet';
import { StatTile } from '@/shared/components/StatTile';
import { cn } from '@/shared/cn';
import { SessionActionsMenu, type SessionAction } from './SessionActionsMenu';
import { SessionEditorSheet, type SessionDraftValue } from './SessionEditorSheet';
import {
  planSessionAnchor,
  sessionStatusChipClass,
  sessionStatusKey,
  sessionTypeLabel,
  sessionVolumeLabel,
} from './sessionLabels';

export function PlanDetailPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const { hash } = useLocation();
  const today = todayKey();

  const [plan, setPlan] = useState<Plan | null | undefined>(undefined);
  const [sessions, setSessions] = useState<PlanSession[]>([]);
  const [editor, setEditor] = useState<{ session: PlanSession | null; date: string } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<PlanSession | null>(null);
  const [moveTarget, setMoveTarget] = useState<PlanSession | null>(null);
  const [moveDate, setMoveDate] = useState(today);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deletePlanOpen, setDeletePlanOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) {
      setPlan(null);
      return;
    }
    const [nextPlan, nextSessions] = await Promise.all([
      planStore.get(id),
      planStore.sessions(id),
    ]);
    setPlan(nextPlan);
    setSessions(nextSessions);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadedPlanId = plan?.id;
  useLayoutEffect(() => {
    if (loadedPlanId !== id) return;
    const sessionRow = hash ? document.getElementById(hash.slice(1)) : null;
    if (sessionRow) {
      sessionRow.scrollIntoView({ block: 'start' });
      sessionRow.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [hash, id, loadedPlanId]);

  if (plan === undefined) {
    return (
      <div>
        <PageHeader title={t('plans.title')} back />
        <section className="panel px-4 py-8 text-center text-[11.5px] text-text-3" aria-busy="true">
          …
        </section>
      </div>
    );
  }

  if (plan === null) {
    return (
      <div>
        <PageHeader title={t('plans.title')} back />
        <section className="panel">
          <EmptyState
            icon={CalendarRange}
            title={t('plans.planNotFound')}
            action={
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate('/plans')}
              >
                {t('plans.title')}
              </button>
            }
          />
        </section>
      </div>
    );
  }

  const planId = plan.id;
  const readOnly = plan.status !== 'active';
  const progress = planProgress(sessions);
  const rate = progress.total > 0 ? (progress.completed / progress.total) * 100 : 0;
  const planDates = [
    ...new Set([...datesBetween(plan.startDate, plan.endDate), ...sessions.map((s) => s.date)]),
  ].sort();
  const activeSessions = sessions.filter((session) => session.sessionType !== 'rest');
  const restCount = sessions.length - activeSessions.length;
  const partial = activeSessions.filter((session) => session.status === 'partial').length;
  const missed = activeSessions.filter((session) => session.status === 'missed').length;
  const skipped = activeSessions.filter((session) => session.status === 'skipped').length;

  function targetText(session: PlanSession): string {
    const target = session.target;
    if (!target) return '';
    const parts: string[] = [];
    const volume = sessionVolumeLabel(target, t);
    if (volume) parts.push(volume);
    if (target.paceRangeSecPerKm) {
      parts.push(
        `${formatPace(target.paceRangeSecPerKm[0]).replace('/km', '')}–${formatPace(
          target.paceRangeSecPerKm[1],
        )}`,
      );
    }
    if (target.hrZone) parts.push(`Z${target.hrZone}`);
    if (target.rpeRange) parts.push(`RPE ${target.rpeRange[0]}–${target.rpeRange[1]}`);
    return parts.join(' · ');
  }

  async function updateCompletion(session: PlanSession, action: 'complete' | 'undo') {
    await planStore.setSessionCompletion(session.id, action);
    await load();
  }

  function runSessionAction(session: PlanSession, action: SessionAction) {
    switch (action) {
      case 'skip':
        void planStore.updateSession(session.id, { status: 'skipped' }).then(load);
        break;
      case 'move':
        setMoveDate(session.date);
        setMoveTarget(session);
        break;
      case 'edit':
        setEditor({ session, date: session.date });
        break;
      case 'delete':
        setDeleteTarget(session);
        break;
    }
  }

  async function saveSession(value: SessionDraftValue) {
    if (editor?.session) {
      const original = editor.session;
      const datePatch =
        original.date !== value.date ? applySessionDate(original, value.date, sessions) : {};
      await planStore.updateSession(original.id, {
        ...value,
        ...datePatch,
      });
    } else {
      const timestamp = new Date().toISOString();
      await planStore.addSession({
        ...value,
        id: uuidv4(),
        planId,
        order: nextOrderForDate(sessions, value.date),
        status: 'planned',
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
    setEditor(null);
    await load();
  }

  async function saveMove() {
    if (!moveTarget) return;
    await planStore.updateSession(
      moveTarget.id,
      applySessionDate(moveTarget, moveDate, sessions),
    );
    setMoveTarget(null);
    await load();
  }

  async function removeSession() {
    if (!deleteTarget) return;
    await planStore.deleteSession(deleteTarget.id);
    setDeleteTarget(null);
    await load();
  }

  return (
    <div className="pb-6">
      <PageHeader title={plan.title} description={plan.goalDescription} back />

      <section className="panel mb-3">
        <div className="block-head">
          <h2 className="block-title">{t('plans.progress')}</h2>
          <span aria-live="polite" className="text-[14px] font-semibold text-text num">
            {t('plans.completed')} {t('plans.progressCount', progress)}
          </span>
        </div>
        <div className="px-4 py-3">
          <div className="h-[3px] overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent" style={{ width: `${rate}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-3 num">
            <span>
              {plan.startDate} – {plan.endDate}
            </span>
            <span>
              {t('plans.style')}: {t(`coachStyles.${plan.style}`)}
            </span>
            {restCount > 0 && (
              <span>{t('plans.sessionsWithRest', { active: progress.total, rest: restCount })}</span>
            )}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border-soft pt-3">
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
        </div>
      </section>

      {planDates.length === 0 ? (
        <div className="panel px-4 py-8 text-center text-[11.5px] text-text-3">
          {t('plans.emptySchedule')}
        </div>
      ) : (
        <section className="panel">
          <div className="block-head">
            <h2 className="block-title">{t('plans.schedule')}</h2>
          </div>
          <ol className="divide-y divide-border-soft">
            {planDates.map((date) => {
              const daySessions = sessions
                .filter((session) => session.date === date)
                .sort((a, b) => a.order - b.order);
              const isToday = date === today;
              const dayLabel = formatWeekday(date, i18n.language);
              const hasTraining = daySessions.some((session) => session.sessionType !== 'rest');
              const onlySession = daySessions.length === 1 ? daySessions[0] : undefined;
              const inlineRest = onlySession?.sessionType === 'rest'
                && !onlySession.description && !onlySession.target && !onlySession.rescheduledFrom
                ? onlySession
                : undefined;

              return (
                <li key={date}>
                  <div
                    id={inlineRest ? planSessionAnchor(inlineRest.id) : undefined}
                    tabIndex={inlineRest ? -1 : undefined}
                    className="flex min-h-11 scroll-mt-4 items-center gap-2 px-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <h3 className={cn('truncate text-[12px] font-medium num', isToday ? 'text-text' : 'text-text-2')}>
                        {dayLabel}
                      </h3>
                      {isToday && (
                        <span className="shrink-0 rounded-[2px] bg-accent-muted px-1.5 py-px text-[11px] text-accent-text">
                          {t('common.today')}
                        </span>
                      )}
                    </div>
                    {!hasTraining && (
                      <span className="min-w-0 truncate text-[12px] text-text-3" title={inlineRest?.title}>
                        {inlineRest?.title || t('plans.restDay')}
                      </span>
                    )}
                    {!readOnly && inlineRest && (
                      inlineRest.status === 'planned' || inlineRest.status === 'rescheduled'
                    ) && (
                      <SessionActionsMenu
                        title={inlineRest.title || t('plans.restDay')}
                        onAction={(action) => runSessionAction(inlineRest, action)}
                      />
                    )}
                    {!readOnly && (
                      <button
                        type="button"
                        aria-label={t('plans.addSessionOn', { date: dayLabel })}
                        title={t('plans.addSession')}
                        className="btn-ghost min-h-11 min-w-11 shrink-0 px-1 text-text-3 md:min-h-8"
                        onClick={() => setEditor({ session: null, date })}
                      >
                        <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {!inlineRest && daySessions.length > 0 && (
                    <ul className="divide-y divide-border-soft border-t border-border-soft bg-surface-raised">
                      {daySessions.map((session) => {
                        const editable = !readOnly
                          && (session.status === 'planned' || session.status === 'rescheduled');
                        const completionAction = readOnly ? null : sessionCompletionAction(session);
                        const isUndo = completionAction === 'undo';
                        const CompletionIcon = isUndo ? Undo2 : Check;
                        const typeLabel = sessionTypeLabel(session, t);
                        const sportLabel = t(`sports.${session.sport}`);
                        const title = session.title || typeLabel;
                        const target = targetText(session);

                        return (
                          <li
                            key={session.id}
                            id={planSessionAnchor(session.id)}
                            tabIndex={-1}
                            className="flex min-h-[52px] scroll-mt-4 items-start gap-2 px-3 py-1"
                          >
                            <div className="mt-1.5">
                              <SessionIcon sport={session.sport} sessionType={session.sessionType} />
                            </div>
                            <div className="min-w-0 flex-1 py-1">
                              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                <span className="line-clamp-2 min-w-0 break-words text-[13px] font-semibold text-text">
                                  {title}
                                </span>
                                {session.sessionType !== 'rest' && (
                                  <span
                                    className={cn(
                                      'shrink-0 rounded-[2px] px-1.5 text-[11px] font-medium',
                                      sessionStatusChipClass(session.status),
                                    )}
                                  >
                                    {t(sessionStatusKey(session.status))}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-text-3">
                                {title === typeLabel ? sportLabel : sportLabel + ' · ' + typeLabel}
                              </p>
                              {target && <p className="text-[11px] text-text-3 num">{target}</p>}
                              {session.description && (
                                <p className="break-words text-[12px] leading-relaxed text-text-2">
                                  {session.description}
                                </p>
                              )}
                              {session.rescheduledFrom && (
                                <p className="text-[11px] text-text-3 num">
                                  {t('plans.movedFrom', { from: session.rescheduledFrom, to: session.date })}
                                </p>
                              )}
                            </div>
                            {(completionAction || editable) && (
                              <div className="flex shrink-0 items-center gap-1">
                                {completionAction && (
                                  <button
                                    type="button"
                                    className="btn-secondary min-h-11 min-w-11 gap-1 px-2 text-[12px] md:min-h-8"
                                    onClick={() => void updateCompletion(session, completionAction)}
                                  >
                                    <CompletionIcon size={14} aria-hidden="true" />
                                    {t(isUndo ? 'plans.undoCompletion' : 'plans.sessionDone')}
                                  </button>
                                )}
                                {editable && (
                                  <SessionActionsMenu title={title} onAction={(action) => runSessionAction(session, action)} />
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <div className="mt-4 flex flex-col gap-1.5">
        <button
          type="button"
          disabled
          className="btn-secondary w-full"
          title={t('common.previewOnly')}
        >
          <Sparkles size={14} strokeWidth={1.8} />
          {t('plans.aiAdjust')}
        </button>
        {!readOnly && (
          <button
            type="button"
            className="btn-secondary w-full"
            onClick={() => setArchiveOpen(true)}
          >
            {t('plans.archive')}
          </button>
        )}
        <button
          type="button"
          className="btn-danger w-full"
          onClick={() => setDeletePlanOpen(true)}
        >
          <Trash2 size={14} strokeWidth={1.8} />
          {t('plans.deletePlan')}
        </button>
      </div>

      {editor && (
        <SessionEditorSheet
          mode={editor.session ? 'edit' : 'create'}
          initial={editor.session}
          defaultDate={editor.date}
          minDate={plan.startDate}
          maxDate={plan.endDate}
          onClose={() => setEditor(null)}
          onSave={(value) => void saveSession(value)}
        />
      )}

      {moveTarget && (
        <Sheet
          open
          onClose={() => setMoveTarget(null)}
          title={t('plans.rescheduleTitle')}
          footer={
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setMoveTarget(null)}
              >
                {t('common.cancel')}
              </button>
              <button type="button" className="btn-primary" onClick={() => void saveMove()}>
                {t('plans.sessionReschedule')}
              </button>
            </div>
          }
        >
          <Field label={t('plans.sessionDate')}>
            <DatePicker
              value={moveDate}
              onChange={setMoveDate}
              min={plan.startDate}
              max={plan.endDate}
              ariaLabel={t('plans.sessionDate')}
            />
          </Field>
        </Sheet>
      )}

      <ConfirmDialog
        open={deleteTarget != null}
        title={t('plans.deleteSession')}
        description={t('plans.deleteSessionDesc')}
        confirmLabel={t('common.delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void removeSession()}
      />

      <ConfirmDialog
        open={archiveOpen}
        title={t('plans.archive')}
        description={t('plans.archiveDesc')}
        confirmLabel={t('plans.archive')}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => {
          void (async () => {
            await planStore.archive(planId);
            navigate('/plans');
          })();
        }}
      />

      <ConfirmDialog
        open={deletePlanOpen}
        title={t('plans.deletePlan')}
        description={t('plans.deletePlanDesc')}
        confirmLabel={t('common.delete')}
        onCancel={() => setDeletePlanOpen(false)}
        onConfirm={() => {
          void (async () => {
            await planStore.deletePlan(planId);
            navigate('/plans');
          })();
        }}
      />
    </div>
  );
}
