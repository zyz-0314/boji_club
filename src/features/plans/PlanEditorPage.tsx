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
import { sessionTypeLabel } from './sessionLabels';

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

  function saveSession(value: SessionDraftValue) {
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
          id: uuidv4(),
          planId: '',
          date: value.date,
          order: nextOrderForDate(current, value.date),
          sport: value.sport,
          sessionType: value.sessionType,
          focus: value.focus,
          title: value.title,
          description: value.description,
          items: value.items,
          status: 'planned',
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ]);
    }
    setEditor(null);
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
        <div className="divide-y divide-border-soft px-3 py-1">
          {days.map((date) => {
            const daySessions = sessions
              .filter((session) => session.date === date)
              .sort((a, b) => a.order - b.order);
            const isToday = date === today;
            return (
              <div key={date} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        'text-[12px] font-medium num',
                        isToday ? 'text-accent-text' : 'text-text-2',
                      )}
                    >
                      {formatWeekday(date, i18n.language)}
                    </span>
                    {isToday && (
                      <span className="rounded-[3px] bg-accent-muted px-1.5 py-px text-[11px] text-accent-text">
                        {t('common.today')}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn-ghost h-7 px-1.5 text-[11px]"
                    onClick={() => openCreate(date)}
                  >
                    <Plus size={12} strokeWidth={1.8} />
                    {t('plans.addSession')}
                  </button>
                </div>

                {daySessions.length === 0 ? (
                  <p className="mt-1 text-[11px] text-text-3">{t('plans.restDay')}</p>
                ) : (
                  <div className="mt-1.5 flex flex-col gap-1.5">
                    {daySessions.map((session) => (
                      <div
                        key={session.id}
                        className="flex items-center gap-2.5 rounded border border-border-soft px-2.5 py-2"
                      >
                        <SessionIcon sport={session.sport} sessionType={session.sessionType} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium text-text">
                            {session.title || t(`plans.sessionTypes.${session.sessionType}`)}
                          </div>
                          <div className="truncate text-[11px] text-text-3">
                            {t(`sports.${session.sport}`)} · {sessionTypeLabel(session, t)}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={t('plans.editSession')}
                          className="touch-target flex h-8 w-8 shrink-0 items-center justify-center rounded text-text-3 hover:bg-surface-2 hover:text-text"
                          onClick={() => setEditor({ session, date })}
                        >
                          <Pencil size={14} strokeWidth={1.8} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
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
