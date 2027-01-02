import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Pencil, Plus, X } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type { PlanGoalType, PlanSession } from '@/core/models';
import { allActivities } from '@/core/dev/savedActivities';
import { PLAN_RULES } from '@/core/plans/constraints';
import {
  buildPlanFromDraft,
  datesBetween,
  isPlanRangeValid,
  nextOrderForDate,
  planDayCount,
  reviewDraft,
  type PlanDraftMeta,
} from '@/core/plans/draft';
import { planStore } from '@/core/plans/localStore';
import { todayKey } from '@/core/profile/validation';
import { formatDay, formatWeekday } from '@/core/utils/format';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DatePicker } from '@/shared/components/DatePicker';
import { Field, TextArea, TextInput } from '@/shared/components/Field';
import { PageHeader } from '@/shared/components/PageHeader';
import { SegmentedControl } from '@/shared/components/SegmentedControl';
import { Select } from '@/shared/components/Select';
import { SessionIcon } from '@/shared/components/SessionIcon';
import { cn } from '@/shared/cn';
import { SessionEditorSheet, type SessionDraftValue } from './SessionEditorSheet';
import { sessionTypeLabel, sessionVolumeLabel } from './sessionLabels';

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const shifted = new Date(year, month - 1, day + days);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const d = String(shifted.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const GOAL_TYPES: PlanGoalType[] = ['race', 'fitness', 'general'];

export function PlanEditorPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const today = todayKey();

  const [title, setTitle] = useState('');
  const [goalType, setGoalType] = useState<PlanGoalType>('general');
  const [goalDescription, setGoalDescription] = useState('');
  const [targetRaceId, setTargetRaceId] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(shiftDate(today, 6));
  const [sessions, setSessions] = useState<PlanSession[]>([]);
  const [editor, setEditor] = useState<{ session: PlanSession | null; date: string } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<PlanSession | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const meta: PlanDraftMeta = useMemo(
    () => ({
      title,
      goalType,
      goalDescription,
      targetRaceActivityId: targetRaceId || undefined,
      startDate,
      endDate,
    }),
    [title, goalType, goalDescription, targetRaceId, startDate, endDate],
  );

  const review = useMemo(() => reviewDraft(meta, sessions), [meta, sessions]);
  const days = useMemo(() => datesBetween(startDate, endDate), [startDate, endDate]);
  const dayCount = planDayCount(startDate, endDate);
  const rangeValid = isPlanRangeValid(startDate, endDate);

  const races = useMemo(
    () =>
      allActivities()
        .filter((activity) => activity.kind === 'race')
        .sort((a, b) => b.startAt.localeCompare(a.startAt)),
    [],
  );
  const raceOptions = races.map((race) => ({
    value: race.id,
    label: `${race.title} · ${formatDay(race.startAt, i18n.language)}`,
  }));

  const goalOptions = GOAL_TYPES.map((value) => ({
    value,
    label: t(`plans.goal${value.charAt(0).toUpperCase()}${value.slice(1)}`),
  }));

  const dirty =
    title.trim() !== '' ||
    sessions.length > 0 ||
    goalDescription.trim() !== '' ||
    targetRaceId !== '';

  function changeStart(next: string) {
    setStartDate(next);
    if (!isPlanRangeValid(next, endDate)) {
      setEndDate(shiftDate(next, PLAN_RULES.minDays - 1));
    }
  }

  function openCreate(date: string) {
    setEditor({ session: null, date });
  }

  function saveSession(value: SessionDraftValue, continueAdding = false) {
    const timestamp = new Date().toISOString();
    if (editor?.session) {
      const editingId = editor.session.id;
      setSessions((current) =>
        current.map((session) => {
          if (session.id !== editingId) return session;
          const dateChanged = session.date !== value.date;
          return {
            ...session,
            ...value,
            order: dateChanged ? nextOrderForDate(current, value.date, session.id) : session.order,
            updatedAt: timestamp,
          };
        }),
      );
    } else {
      setSessions((current) => [
        ...current,
        {
          ...value,
          id: uuidv4(),
          planId: '',
          order: nextOrderForDate(current, value.date),
          status: 'planned',
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ]);
    }
    if (!continueAdding) setEditor(null);
  }

  function saveAndAddSession(value: SessionDraftValue) {
    saveSession(value, true);
    return value.date < endDate ? shiftDate(value.date, 1) : value.date;
  }

  async function savePlan() {
    if (!review.canSave || saving) return;
    setSaving(true);
    const built = buildPlanFromDraft(meta, sessions);
    await planStore.create(built.plan, built.sessions);
    navigate(`/plans/${built.plan.id}`, { replace: true });
  }

  return (
    <div className="pb-6">
      <PageHeader
        title={t('plans.createTitle')}
        back
        onBack={() => (dirty ? setLeaveOpen(true) : navigate('/plans'))}
      />

      <section className="panel mb-3">
        <div className="block-head">
          <h2 className="block-title">{t('plans.basicInfo')}</h2>
        </div>
        <div className="flex flex-col gap-3 px-4 py-3">
          <Field label={t('plans.titleLabel')}>
            <TextInput
              value={title}
              maxLength={60}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>

          <Field label={t('plans.goalType')}>
            <SegmentedControl
              options={goalOptions}
              value={goalType}
              onChange={setGoalType}
              size="md"
              ariaLabel={t('plans.goalType')}
            />
          </Field>

          {goalType === 'race' && (
            <Field label={t('plans.targetRace')} optional optionalLabel={t('common.optional')}>
              <Select
                value={targetRaceId || undefined}
                onChange={setTargetRaceId}
                options={raceOptions}
                placeholder={t('plans.targetRaceNone')}
                ariaLabel={t('plans.targetRace')}
              />
            </Field>
          )}

          <Field label={t('plans.goalDescription')} optional optionalLabel={t('common.optional')}>
            <TextArea
              value={goalDescription}
              onChange={(event) => setGoalDescription(event.target.value)}
              className="min-h-[64px]"
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label={t('plans.startDate')}>
              <DatePicker
                value={startDate}
                onChange={changeStart}
                ariaLabel={t('plans.startDate')}
              />
            </Field>
            <Field label={t('plans.endDate')}>
              <DatePicker
                value={endDate}
                onChange={setEndDate}
                min={startDate}
                ariaLabel={t('plans.endDate')}
              />
            </Field>
          </div>

          <p className={cn('text-[11px] num', rangeValid ? 'text-text-3' : 'text-danger')}>
            {t('plans.dayCount', { count: dayCount })} ·{' '}
            {t('plans.rangeHint', { min: PLAN_RULES.minDays, max: PLAN_RULES.maxDays })}
          </p>
        </div>
      </section>

      <section className="panel mb-3">
        <div className="block-head">
          <h2 className="block-title">{t('plans.schedule')}</h2>
          <span className="block-meta">{sessions.filter((s) => s.sessionType !== 'rest').length}</span>
        </div>
        <ol className="divide-y divide-border-soft">
          {days.map((date) => {
            const daySessions = sessions
              .filter((session) => session.date === date)
              .sort((a, b) => a.order - b.order);
            const isToday = date === today;
            const dayLabel = formatWeekday(date, i18n.language);
            return (
              <li key={date}>
                <div className="flex min-h-11 items-center gap-2 px-3">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span
                      className={cn(
                        'truncate text-[12px] font-medium num',
                        isToday ? 'text-accent-text' : 'text-text-2',
                      )}
                    >
                      {dayLabel}
                    </span>
                    {isToday && (
                      <span className="shrink-0 rounded-[2px] bg-accent-muted px-1.5 py-px text-[11px] text-accent-text">
                        {t('common.today')}
                      </span>
                    )}
                  </div>
                  {daySessions.length === 0 && (
                    <span className="shrink-0 text-[12px] text-text-3">{t('plans.restDay')}</span>
                  )}
                  <button
                    type="button"
                    className="btn-ghost min-h-11 min-w-11 shrink-0 gap-1 px-1.5 text-[12px] md:min-h-8"
                    aria-label={t('plans.addSessionOn', { date: dayLabel })}
                    onClick={() => openCreate(date)}
                  >
                    <Plus size={15} strokeWidth={1.8} aria-hidden="true" />
                    <span className="hidden min-[360px]:inline">{t('plans.addSession')}</span>
                  </button>
                </div>

                {daySessions.length > 0 && (
                  <ul className="divide-y divide-border-soft border-t border-border-soft bg-surface-raised">
                    {daySessions.map((session) => {
                      const sportLabel = t(`sports.${session.sport}`);
                      const typeLabel = sessionTypeLabel(session, t);
                      const title = session.title || typeLabel;
                      const volume = sessionVolumeLabel(session.target, t);
                      const meta = volume || (title === typeLabel ? sportLabel : `${sportLabel} · ${typeLabel}`);

                      return (
                        <li key={session.id}>
                          <button
                            type="button"
                            aria-description={t('plans.editSession')}
                            className="flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-surface-2"
                            onClick={() => setEditor({ session, date })}
                          >
                            <SessionIcon sport={session.sport} sessionType={session.sessionType} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-text">{title}</span>
                              <span className={cn('block truncate text-[11px] text-text-3', volume && 'num')}>
                                {meta}
                              </span>
                            </span>
                            <Pencil size={14} strokeWidth={1.8} className="shrink-0 text-text-3" aria-hidden="true" />
                          </button>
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

      {(review.warnings.length > 0 || review.blocking.length > 0) && (
        <section
          className={cn(
            'panel mb-3 border px-4 py-3',
            review.canSave ? 'border-warning/40 bg-warning/5' : 'border-danger/40 bg-danger/5',
          )}
        >
          <div className="flex items-center gap-1.5 text-[12px] font-semibold">
            <AlertTriangle
              size={14}
              strokeWidth={1.8}
              className={review.canSave ? 'text-warning' : 'text-danger'}
            />
            <span className={review.canSave ? 'text-warning' : 'text-danger'}>
              {review.canSave ? t('plans.warningsTitle') : t('plans.blockingTitle')}
            </span>
          </div>
          <ul className="mt-1.5 flex flex-col gap-1 text-[11.5px] leading-relaxed text-text-2">
            {review.blocking.map((issue) => (
              <li key={issue.code}>
                {issue.code === 'title_required'
                  ? t('plans.titleRequired')
                  : issue.code === 'no_sessions'
                    ? t('plans.noSessions')
                    : issue.code === 'session_title_required'
                      ? t('plans.sessionTitleRequired')
                      : t(`plans.violations.${issue.code}`)}
              </li>
            ))}
            {review.warnings.map((violation, index) => (
              <li key={`${violation.code}-${violation.date ?? ''}-${index}`}>
                {t(`plans.violations.${violation.code}`)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="sticky bottom-[calc(8px_+_env(safe-area-inset-bottom,0px))] z-20 flex gap-1.5 rounded-[2px] border border-border bg-[var(--glass)] p-2 backdrop-blur-[14px]">
        <button
          type="button"
          className="btn-secondary flex-1"
          onClick={() => (dirty ? setLeaveOpen(true) : navigate('/plans'))}
        >
          <X size={14} strokeWidth={1.8} />
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="btn-primary flex-[2]"
          disabled={!review.canSave || saving}
          onClick={() => void savePlan()}
        >
          {review.canSave && review.warnings.length > 0
            ? t('plans.saveAnyway')
            : t('plans.savePlan')}
        </button>
      </div>

      {editor && (
        <SessionEditorSheet
          mode={editor.session ? 'edit' : 'create'}
          initial={editor.session}
          defaultDate={editor.date}
          minDate={startDate}
          maxDate={endDate}
          onClose={() => setEditor(null)}
          onSave={saveSession}
          onSaveAndAdd={editor.session ? undefined : saveAndAddSession}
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

      <ConfirmDialog
        open={deleteTarget != null}
        title={t('plans.deleteSession')}
        description={t('plans.deleteSessionDesc')}
        confirmLabel={t('common.delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            setSessions((current) => current.filter((entry) => entry.id !== deleteTarget.id));
          }
          setDeleteTarget(null);
        }}
      />

      <ConfirmDialog
        open={leaveOpen}
        title={t('plans.leaveTitle')}
        description={t('plans.leaveDesc')}
        confirmLabel={t('plans.leaveConfirm')}
        onCancel={() => setLeaveOpen(false)}
        onConfirm={() => navigate('/plans')}
      />
    </div>
  );
}
