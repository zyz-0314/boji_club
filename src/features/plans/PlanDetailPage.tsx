import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarClock,
  CalendarRange,
  Check,
  Circle,
  Pencil,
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
import { formatDistance, formatPace, formatWeekday } from '@/core/utils/format';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DatePicker } from '@/shared/components/DatePicker';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionIcon } from '@/shared/components/SessionIcon';
import { Sheet } from '@/shared/components/Sheet';
import { StatTile } from '@/shared/components/StatTile';
import { cn } from '@/shared/cn';
import { SessionEditorSheet, type SessionDraftValue } from './SessionEditorSheet';
import {
  planSessionAnchor,
  sessionStatusChipClass,
  sessionStatusKey,
  sessionTypeLabel,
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
    if (target.distanceM) parts.push(formatDistance(target.distanceM));
    if (target.paceRangeSecPerKm) {
      parts.push(
        `${formatPace(target.paceRangeSecPerKm[0]).replace('/km', '')}–${formatPace(
          target.paceRangeSecPerKm[1],
        )}`,
      );
    }
    if (target.hrZone) parts.push(`Z${target.hrZone}`);
    if (target.rpeRange) parts.push(`RPE ${target.rpeRange[0]}–${target.rpeRange[1]}`);
    if (target.durationSec) {
      parts.push(`${Math.round(target.durationSec / 60)} ${t('common.minutes')}`);
    }
    return parts.join(' · ');
  }

  async function updateCompletion(session: PlanSession, action: 'complete' | 'undo') {
    await planStore.setSessionCompletion(session.id, action);
    await load();
  }

  async function saveSession(value: SessionDraftValue) {
    if (editor?.session) {
      const original = editor.session;
      const datePatch =
        original.date !== value.date ? applySessionDate(original, value.date, sessions) : {};
      await planStore.updateSession(original.id, {
        ...datePatch,
        sport: value.sport,
        sessionType: value.sessionType,
        focus: value.focus,
        title: value.title,
        description: value.description,
        items: value.items,
      });
    } else {
      const timestamp = new Date().toISOString();
      await planStore.addSession({
        id: uuidv4(),
        planId,
        date: value.date,
        order: nextOrderForDate(sessions, value.date),
        sport: value.sport,
        sessionType: value.sessionType,
        focus: value.focus,
        title: value.title,
        description: value.description,
        items: value.items,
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
        <div className="flex flex-col gap-3">
          {planDates.map((date) => {
            const daySessions = sessions
              .filter((session) => session.date === date)
              .sort((a, b) => a.order - b.order);
            const isToday = date === today;
            const dayActive = daySessions.filter(
              (session) => session.sessionType !== 'rest',
            ).length;
            return (
              <section key={date} className="block">
                <div className="block-head">
                  <div className="flex items-center gap-2">
                    <h2 className={cn('block-title', isToday && 'text-accent-text')}>
                      {formatWeekday(date, i18n.language)}
                    </h2>
                    {isToday && (
                      <span className="rounded-[3px] bg-accent-muted px-1.5 py-px text-[11px] text-accent-text">
                        {t('common.today')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {dayActive > 0 && <span className="block-meta">{dayActive}</span>}
                    {!readOnly && (
                      <button
                        type="button"
                        aria-label={t('plans.addSession')}
                        title={t('plans.addSession')}
                        className="touch-target flex h-7 w-7 items-center justify-center rounded text-text-3 hover:bg-surface-2 hover:text-text"
                        onClick={() => setEditor({ session: null, date })}
                      >
                        <Plus size={14} strokeWidth={1.8} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="px-3 py-1">
                  <div className="divide-y divide-border-soft">
                    {daySessions.map((session) => {
                      const done = session.status === 'completed';
                      const isRest = session.sessionType === 'rest';
                      const canAct =
                        !readOnly &&
                        (session.status === 'planned' || session.status === 'rescheduled');
                      const completionAction = readOnly ? null : sessionCompletionAction(session);
                      const isUndo = completionAction === 'undo';
                      const CompletionIcon = isUndo ? Undo2 : Check;
                      return (
                        <div
                          key={session.id}
                          id={planSessionAnchor(session.id)}
                          tabIndex={-1}
                          className={cn(
                            'flex scroll-mt-4 gap-2.5 py-2.5',
                            done && !isRest && !isUndo && 'opacity-60',
                          )}
                        >
                          <SessionIcon sport={session.sport} sessionType={session.sessionType} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[13px] font-medium text-text">
                                {session.title}
                              </span>
                              {!isRest && (
                                <span
                                  className={cn(
                                    'shrink-0 rounded-[3px] px-1.5 py-px text-[11px] font-medium',
                                    sessionStatusChipClass(session.status),
                                  )}
                                >
                                  {t(sessionStatusKey(session.status))}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-text-3">
                              {t(`sports.${session.sport}`)} · {sessionTypeLabel(session, t)}
                            </p>
                            {session.description && (
                              <p className="mt-0.5 text-[11.5px] leading-relaxed text-text-2">
                                {session.description}
                              </p>
                            )}
                            {targetText(session) && (
                              <p className="mt-0.5 text-[11px] text-text-3 num">
                                {targetText(session)}
                              </p>
                            )}
                            {session.rescheduledFrom && (
                              <p className="mt-0.5 text-[11px] text-text-3 num">
                                {t('plans.movedFrom', {
                                  from: session.rescheduledFrom,
                                  to: session.date,
                                })}
                              </p>
                            )}
                            {(canAct || completionAction) && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                {completionAction && (
                                  <button
                                    type="button"
                                    className="btn-secondary min-h-11 gap-1 px-2 text-[12px] md:min-h-8"
                                    onClick={() => void updateCompletion(session, completionAction)}
                                  >
                                    <CompletionIcon size={14} aria-hidden="true" />
                                    {t(isUndo ? 'plans.undoCompletion' : 'plans.sessionDone')}
                                  </button>
                                )}
                                {canAct && (
                                  <>
                                    <button
                                      type="button"
                                      className="btn-ghost h-7 gap-1 px-1.5 text-[11px]"
                                      onClick={async () => {
                                        await planStore.updateSession(session.id, { status: 'skipped' });
                                        await load();
                                      }}
                                    >
                                      <Circle size={12} strokeWidth={1.8} />
                                      {t('plans.sessionSkip')}
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={t('plans.sessionReschedule')}
                                      title={t('plans.sessionReschedule')}
                                      className="touch-target flex h-7 w-7 items-center justify-center rounded text-text-3 hover:bg-surface-2 hover:text-text"
                                      onClick={() => {
                                        setMoveTarget(session);
                                        setMoveDate(session.date);
                                      }}
                                    >
                                      <CalendarClock size={14} strokeWidth={1.8} />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={t('plans.editSession')}
                                      title={t('plans.editSession')}
                                      className="touch-target flex h-7 w-7 items-center justify-center rounded text-text-3 hover:bg-surface-2 hover:text-text"
                                      onClick={() => setEditor({ session, date: session.date })}
                                    >
                                      <Pencil size={14} strokeWidth={1.8} />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={t('plans.deleteSession')}
                                      title={t('plans.deleteSession')}
                                      className="touch-target flex h-7 w-7 items-center justify-center rounded text-text-3 hover:bg-surface-2 hover:text-danger"
                                      onClick={() => setDeleteTarget(session)}
                                    >
                                      <Trash2 size={14} strokeWidth={1.8} />
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {daySessions.length === 0 && (
                      <div className="flex min-h-[40px] items-center gap-2.5 py-2">
                        <SessionIcon sport="running" sessionType="rest" />
                        <span className="text-[11px] text-text-3">{t('plans.restDay')}</span>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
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
          onDelete={
            editor.session
              ? () => {
                  setDeleteTarget(editor.session);
                  setEditor(null);
                }
              : undefined
          }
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
