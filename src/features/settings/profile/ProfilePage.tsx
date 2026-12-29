import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  EyeOff,
  Plus,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { Activity } from '@/core/models/activity';
import type {
  AthleteGoal,
  AthleteProfile,
  BodyMetrics,
  EffectiveRecord,
  ManualRecord,
  SportType,
  WeekdayIndex,
} from '@/core/models/profile';
import { raceTypesForSport } from '@/core/models/raceTypes';
import { loadCoachSettings } from '@/core/ai/settings';
import { allActivities } from '@/core/dev/savedActivities';
import { avatarLabel } from '@/core/profile/display';
import { splitGoals, isGoalExpired } from '@/core/profile/goals';
import { loadProfile, saveProfile } from '@/core/profile/store';
import {
  hasErrors,
  todayKey,
  validateProfile,
  type ProfileErrors,
} from '@/core/profile/validation';
import {
  compareRecords,
  derivePersonalRecords,
  recordDisplayLabel,
} from '@/core/records/personalRecords';
import { formatCompactDate, formatGoalDate, formatRecordValue } from '@/core/records/format';
import { formatDuration } from '@/core/utils/format';
import { Chip } from '@/shared/components/Chip';
import { Field, TextArea, TextInput } from '@/shared/components/Field';
import { PageHeader } from '@/shared/components/PageHeader';
import { SportIcon, sportColorVar } from '@/shared/components/SportIcon';
import { WeekdayPicker } from '@/shared/components/WeekdayPicker';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { cn } from '@/shared/cn';
import { GoalSheet } from './GoalSheet';
import { RecordSheet } from './RecordSheet';

const PRIMARY_SPORTS: SportType[] = ['running', 'football', 'strength', 'hiking'];
const SECONDARY_SPORTS: SportType[] = ['running', 'football', 'strength', 'hiking'];
const ALL_WEEKDAYS: WeekdayIndex[] = [0, 1, 2, 3, 4, 5, 6];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function clock(now = new Date()): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function scalarFields(profile: AthleteProfile): string {
  return JSON.stringify({
    nickname: profile.nickname ?? '',
    primarySport: profile.primarySport ?? '',
    secondarySports: [...(profile.secondarySports ?? [])].sort(),
    trainingDays: [...(profile.trainingDays ?? [])].sort(),
    constraints: profile.constraints ?? '',
    body: profile.body ?? {},
  });
}

function trainingDayCount(profile: AthleteProfile): number {
  return profile.trainingDays?.length || profile.weeklyTrainingDays || 0;
}

function goalRaceLabel(goal: AthleteGoal, language: 'zh' | 'en'): string | undefined {
  if (!goal.raceType) return undefined;
  const option = raceTypesForSport(goal.sport).find((type) => type.key === goal.raceType);
  if (option) return language === 'en' ? option.labelEn : option.labelZh;
  return goal.raceTypeLabel ?? goal.raceType;
}

function goalTargetText(goal: AthleteGoal): string {
  return goal.target.kind === 'time'
    ? formatDuration(goal.target.seconds)
    : goal.target.text;
}

function autoRecordValue(record: EffectiveRecord, t: (key: string) => string): string {
  if (!record.automatic) return '—';
  if (record.metric === 'time') return formatDuration(record.automatic.value);
  if (record.metric === 'rating') {
    return `${record.automatic.value} ${t('profile.ratingUnit')}`;
  }
  if (record.metric === 'weight') return `${record.automatic.value} kg`;
  return String(record.automatic.value);
}

function SectionHead({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-1.5 flex items-end justify-between gap-3 px-1">
      <div className="min-w-0">
        <h2 className="section-title">{title}</h2>
        {hint && <p className="mt-0.5 text-[11px] text-text-3">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

function GoalStatusTag({ goal, expired }: { goal: AthleteGoal; expired: boolean }) {
  const { t } = useTranslation();
  if (expired) {
    return <span className="tag text-text-3">{t('profile.goalStatusExpired')}</span>;
  }
  if (goal.status === 'achieved') {
    return <span className="tag text-success">{t('profile.goalStatusAchieved')}</span>;
  }
  if (goal.status === 'abandoned') {
    return <span className="tag text-text-3">{t('profile.goalStatusAbandoned')}</span>;
  }
  return <span className="tag">{t('profile.goalStatusActive')}</span>;
}

function GoalCard({
  goal,
  expired,
  onClick,
}: {
  goal: AthleteGoal;
  expired: boolean;
  onClick: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'zh';
  const date = formatGoalDate(goal.targetDate);
  const meta = [goalRaceLabel(goal, language), goalTargetText(goal)]
    .filter(Boolean)
    .join(' · ');

  return (
    <button
      type="button"
      onClick={onClick}
      className="panel flex w-full items-stretch text-left transition-colors duration-150 ease-standard hover:border-text-3"
    >
      <span className="flex w-[72px] shrink-0 flex-col justify-center border-r border-dashed border-border px-2.5 py-2">
        <span className="text-[11px] text-text-3 num">{date.year ?? '—'}</span>
        <span className="mt-0.5 text-[18px] font-semibold leading-none text-text num">
          {date.monthDay ?? '—'}
        </span>
      </span>
      <span className="min-w-0 flex-1 px-3 py-2">
        <span className="flex items-center gap-1.5">
          {goal.raceType && (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-alert" aria-hidden />
          )}
          <span className="truncate text-[14px] font-semibold text-text">{goal.title}</span>
          {goal.raceType && <span className="tag shrink-0">{t('profile.goalRaceTag')}</span>}
        </span>
        <span className="mt-1 block truncate text-[11px] text-text-3 num">{meta || '—'}</span>
      </span>
      <span className="flex shrink-0 items-center px-2.5 py-2">
        <GoalStatusTag goal={goal} expired={expired} />
      </span>
    </button>
  );
}

function RecordsBoard({
  records,
  hiddenRecords,
  primarySport,
  onAdd,
  onHide,
  onRestore,
  onEdit,
  onOpenActivity,
}: {
  records: EffectiveRecord[];
  hiddenRecords: EffectiveRecord[];
  primarySport?: SportType;
  onAdd: () => void;
  onHide: (record: EffectiveRecord) => void;
  onRestore: (key: string) => void;
  onEdit: (record: ManualRecord) => void;
  onOpenActivity: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'zh';
  const [showHidden, setShowHidden] = useState(false);

  const visible = useMemo(() => {
    const sorted = [...records].sort((a, b) => compareRecords(a, b, primarySport));
    const groups: { sport: SportType; records: EffectiveRecord[] }[] = [];
    for (const record of sorted) {
      const last = groups[groups.length - 1];
      if (last && last.sport === record.sport) last.records.push(record);
      else groups.push({ sport: record.sport, records: [record] });
    }
    return groups;
  }, [records, primarySport]);

  return (
    <section className="rounded-[2px] border border-[#22252B] bg-[#14161A] text-[#F2F1EC]">
      <div className="flex items-center justify-between gap-3 border-b border-[#22252B] px-4 py-2.5">
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-semibold tracking-[0.01em]">{t('profile.records')}</h2>
          <p className="mt-0.5 text-[11px] text-[#9BA0A8]">{t('profile.recordsHint')}</p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="touch-target flex h-8 shrink-0 items-center gap-1 rounded-[2px] px-2 text-[11.5px] font-semibold text-[#F2F1EC] transition-colors hover:bg-[#22252B]"
        >
          <Plus size={13} strokeWidth={2} />
          {t('profile.addRecord')}
        </button>
      </div>

      {!records.length && !hiddenRecords.length ? (
        <div className="px-4 py-8 text-center">
          <Trophy size={20} strokeWidth={1.6} className="mx-auto text-[#9BA0A8]" aria-hidden />
          <div className="mt-2 text-[13px] font-semibold">{t('profile.recordsEmpty')}</div>
          <p className="mx-auto mt-1 max-w-[36ch] text-[11.5px] leading-relaxed text-[#9BA0A8]">
            {t('profile.recordsEmptyDesc')}
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="mt-3 rounded-[2px] border border-[#4A4F57] px-2.5 py-1.5 text-[11.5px] text-[#F2F1EC] transition-colors hover:bg-[#22252B]"
          >
            {t('profile.addManualRecord')}
          </button>
        </div>
      ) : (
        <div>
          {visible.map((group) => (
            <div key={group.sport}>
              <div className="flex items-center gap-1.5 border-b border-[#22252B] px-4 py-1.5 text-[11px] tracking-[0.06em] text-[#9BA0A8]">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      group.sport === 'running'
                        ? '#F2F1EC'
                        : `var(${sportColorVar(group.sport)})`,
                  }}
                  aria-hidden
                />
                {t(`sports.${group.sport}`)}
              </div>
              {group.records.map((record) => {
                const { value, unit } = formatRecordValue(record, t);
                const meta = [record.detail, record.eventName, formatCompactDate(record.achievedOn)]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <div
                    key={record.key}
                    className="flex min-h-[48px] items-stretch border-b border-[#22252B] last:border-b-0"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        record.source === 'race' && record.activityId
                          ? onOpenActivity(record.activityId)
                          : record.manual && onEdit(record.manual)
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 px-4 py-1.5 text-left transition-colors hover:bg-[#1B1E24]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[13px]">{recordDisplayLabel(record, language)}</span>
                          {record.source === 'manual' && (
                            <span className="shrink-0 rounded-[2px] border border-[#4A4F57] px-1 py-px text-[11px] text-[#9BA0A8]">
                              {t('profile.recordManual')}
                            </span>
                          )}
                          {record.manual && record.automatic && (
                            <span className="shrink-0 rounded-[2px] border border-[#4A4F57] px-1 py-px text-[11px] text-[#9BA0A8]">
                              {t('profile.recordOverrides')}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-[#9BA0A8] num">
                          {record.manual && record.automatic
                            ? t('profile.recordAutoBest', {
                                value: autoRecordValue(record, t),
                                date: formatCompactDate(record.automatic.achievedOn),
                              })
                            : meta || '—'}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-baseline gap-1">
                        <span className="text-[18px] font-semibold leading-none num">{value}</span>
                        {unit && <span className="text-[11px] text-[#9BA0A8]">{unit}</span>}
                      </span>
                    </button>
                    {record.source === 'race' && (
                      <button
                        type="button"
                        onClick={() => onHide(record)}
                        aria-label={t('profile.recordHide')}
                        title={t('profile.recordHide')}
                        className="touch-target flex w-9 shrink-0 items-center justify-center text-[#9BA0A8] transition-colors hover:bg-[#1B1E24] hover:text-[#F2F1EC]"
                      >
                        <EyeOff size={14} strokeWidth={1.8} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          {hiddenRecords.length > 0 && (
            <div className="border-t border-[#22252B]">
              <button
                type="button"
                onClick={() => setShowHidden((open) => !open)}
                className="flex w-full items-center justify-between px-4 py-2 text-[11px] text-[#9BA0A8] hover:bg-[#1B1E24]"
              >
                {t('profile.recordHidden', { count: hiddenRecords.length })}
                <ChevronDown
                  size={13}
                  className={cn('transition-transform', showHidden && 'rotate-180')}
                />
              </button>
              {showHidden &&
                hiddenRecords.map((record) => (
                  <div
                    key={record.key}
                    className="flex items-center justify-between gap-2 border-t border-[#22252B] px-4 py-2"
                  >
                    <span className="truncate text-[12px] text-[#9BA0A8]">
                      {recordDisplayLabel(record, language)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRestore(record.key)}
                      className="flex shrink-0 items-center gap-1 text-[11px] text-[#F2F1EC]"
                    >
                      <RotateCcw size={12} strokeWidth={1.8} />
                      {t('profile.recordRestore')}
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      <p className="border-t border-[#22252B] px-4 py-2 text-[11px] leading-relaxed text-[#9BA0A8]">
        {t('profile.recordsFootnote')}
      </p>
    </section>
  );
}

function LedgerRow({
  label,
  value,
  unit,
  tags,
}: {
  label: string;
  value: string;
  unit?: string;
  tags?: string[];
}) {
  return (
    <div className="flex min-h-[40px] items-center justify-between gap-3 py-2">
      <span className="shrink-0 text-[12.5px] text-text-2">{label}</span>
      <span className="flex min-w-0 items-baseline justify-end gap-1.5">
        <span className="text-[15px] font-semibold text-text num">{value}</span>
        {unit && <span className="text-[11px] text-text-3">{unit}</span>}
        {tags?.map((tag) => (
          <span key={tag} className="tag shrink-0 text-[11px] text-text-3">
            {tag}
          </span>
        ))}
      </span>
    </div>
  );
}

function BodyPanel({
  profile,
  form,
  editing,
  errors,
  onChange,
  onEdit,
}: {
  profile: AthleteProfile;
  form: AthleteProfile;
  editing: boolean;
  errors: ProfileErrors;
  onChange: (body: BodyMetrics | undefined) => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const body = editing ? form.body : profile.body;
  const currentYear = new Date().getFullYear();
  const age = body?.birthYear ? currentYear - body.birthYear : undefined;
  const bmi =
    body?.heightCm && body?.weightKg
      ? body.weightKg / (body.heightCm / 100) ** 2
      : undefined;
  const estimatedMaxHr = age ? Math.round(208 - 0.7 * age) : undefined;

  if (editing) {
    const set = (key: keyof BodyMetrics, value: string) => {
      const parsed = value === '' ? undefined : Number(value);
      onChange({
        ...(form.body ?? {}),
        [key]: parsed == null || Number.isNaN(parsed) ? undefined : parsed,
      });
    };
    return (
      <section className="panel px-3.5 py-3">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="section-title">{t('profile.body')}</h2>
          <span className="text-[11px] text-text-3">{t('profile.bodyHint')}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label={t('profile.birthYear')}
            hint={age ? t('profile.age', { age }) : undefined}
          >
            <TextInput
              type="number"
              inputMode="numeric"
              value={body?.birthYear ?? ''}
              onChange={(event) => set('birthYear', event.target.value)}
            />
            {errors.birthYear && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {t(errors.birthYear, { year: currentYear - 10 })}
              </p>
            )}
          </Field>
          <Field
            label={t('profile.height')}
            hint={bmi ? t('profile.bmi', { value: bmi.toFixed(1) }) : undefined}
          >
            <TextInput
              type="number"
              inputMode="numeric"
              value={body?.heightCm ?? ''}
              onChange={(event) => set('heightCm', event.target.value)}
            />
            {errors.heightCm && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {t(errors.heightCm)}
              </p>
            )}
          </Field>
          <Field label={t('profile.weight')}>
            <TextInput
              type="number"
              inputMode="decimal"
              step="0.1"
              value={body?.weightKg ?? ''}
              onChange={(event) => set('weightKg', event.target.value)}
            />
            {errors.weightKg && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {t(errors.weightKg)}
              </p>
            )}
          </Field>
          <Field label={t('profile.restingHr')}>
            <TextInput
              type="number"
              inputMode="numeric"
              value={body?.restingHr ?? ''}
              onChange={(event) => set('restingHr', event.target.value)}
            />
            {errors.restingHr && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {t(errors.restingHr)}
              </p>
            )}
          </Field>
          <Field label={t('profile.maxHr')}>
            <TextInput
              type="number"
              inputMode="numeric"
              value={body?.maxHr ?? ''}
              onChange={(event) => set('maxHr', event.target.value)}
            />
            {errors.maxHr && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {t(errors.maxHr)}
              </p>
            )}
            {estimatedMaxHr && (
              <button
                type="button"
                onClick={() => set('maxHr', String(estimatedMaxHr))}
                className="mt-1 text-[11px] text-text-2 underline-offset-2 hover:text-text hover:underline"
              >
                {t('profile.estimateMaxHr')} · {estimatedMaxHr} bpm
              </button>
            )}
          </Field>
        </div>
        <p className="mt-2 text-[11px] text-text-3">{t('profile.bodyPrivacy')}</p>
      </section>
    );
  }

  return (
    <section className="panel px-3.5 py-3">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="section-title">{t('profile.body')}</h2>
        <button
          type="button"
          onClick={onEdit}
          className="touch-target inline-flex items-center px-1 text-[11px] text-text-2 hover:text-text"
        >
          {t('profile.edit')}
        </button>
      </div>
      <div className="divide-y divide-border-soft">
        <LedgerRow
          label={t('profile.birthYear')}
          value={body?.birthYear ? String(body.birthYear) : '—'}
          tags={age ? [t('profile.age', { age })] : undefined}
        />
        <LedgerRow
          label={t('profile.height')}
          value={body?.heightCm ? String(body.heightCm) : '—'}
          unit={body?.heightCm ? 'cm' : undefined}
        />
        <LedgerRow
          label={t('profile.weight')}
          value={body?.weightKg != null ? String(body.weightKg) : '—'}
          unit={body?.weightKg != null ? 'kg' : undefined}
          tags={bmi ? [t('profile.bmi', { value: bmi.toFixed(1) })] : undefined}
        />
        <LedgerRow
          label={t('profile.restingHr')}
          value={body?.restingHr ? String(body.restingHr) : '—'}
          unit={body?.restingHr ? 'bpm' : undefined}
        />
        <LedgerRow
          label={t('profile.maxHr')}
          value={body?.maxHr ? String(body.maxHr) : '—'}
          unit={body?.maxHr ? 'bpm' : undefined}
        />
      </div>
      <p className="mt-2 text-[11px] text-text-3">{t('profile.bodyPrivacy')}</p>
    </section>
  );
}

export function ProfilePage({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<AthleteProfile>(() => loadProfile());
  const [activities] = useState<Activity[]>(() => allActivities());
  const [mode, setMode] = useState<'read' | 'edit'>('read');
  const [form, setForm] = useState<AthleteProfile>(() => loadProfile());
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [goalSheet, setGoalSheet] = useState<{ goal?: AthleteGoal } | null>(null);
  const [recordSheet, setRecordSheet] = useState<{ record?: ManualRecord } | null>(null);
  const [showAllGoals, setShowAllGoals] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [coach] = useState(() => loadCoachSettings());

  const today = todayKey();
  const records = useMemo(() => derivePersonalRecords(activities, profile), [activities, profile]);
  const visibleRecords = records.filter((record) => !record.hidden);
  const hiddenRecords = records.filter((record) => record.hidden);
  const { current, archived } = splitGoals(profile.goals ?? []);
  const dirty = mode === 'edit' && scalarFields(form) !== scalarFields(profile);
  const blocker = useBlocker(dirty);
  const [pendingExit, setPendingExit] = useState<null | 'leave' | 'cancel'>(null);

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    setPendingExit('leave');
  }, [blocker.state]);

  const settleExit = (confirmed: boolean) => {
    const action = pendingExit;
    setPendingExit(null);
    if (action === 'leave') {
      if (blocker.state !== 'blocked') return;
      if (confirmed) blocker.proceed();
      else blocker.reset();
    } else if (action === 'cancel' && confirmed) {
      setForm(profile);
      setErrors({});
      setMode('read');
    }
  };

  useEffect(() => {
    if (!savedAt) return;
    const timer = window.setTimeout(() => setSavedAt(null), 3_000);
    return () => window.clearTimeout(timer);
  }, [savedAt]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const persist = (next: AthleteProfile): boolean => {
    const saved = saveProfile(next);
    if (!saved) {
      setSaveError(true);
      return false;
    }
    setProfile(saved);
    setSaveError(false);
    setSavedAt(clock());
    return true;
  };

  const beginEdit = () => {
    setForm(profile);
    setErrors({});
    setMode('edit');
  };

  const cancelEdit = () => {
    if (dirty) {
      setPendingExit('cancel');
      return;
    }
    setForm(profile);
    setErrors({});
    setMode('read');
  };

  const saveEdit = () => {
    const nextErrors = validateProfile(form);
    if (hasErrors(nextErrors)) {
      setErrors(nextErrors);
      return;
    }
    const next: AthleteProfile = {
      ...profile,
      nickname: form.nickname?.trim() || undefined,
      primarySport: form.primarySport,
      secondarySports: form.secondarySports?.length ? form.secondarySports : undefined,
      trainingDays: form.trainingDays?.length ? form.trainingDays : undefined,
      constraints: form.constraints?.trim() || undefined,
      body: form.body,
    };
    if (persist(next)) {
      setForm(next);
      setErrors({});
      setMode('read');
    }
  };

  const handleBack = () => {
    onBack();
  };

  const setPrimarySport = (sport: SportType) => {
    setForm((currentForm) => ({
      ...currentForm,
      primarySport: sport,
      secondarySports: (currentForm.secondarySports ?? []).filter((item) => item !== sport),
    }));
  };

  const toggleSecondarySport = (sport: SportType) => {
    setForm((currentForm) => {
      const currentSports = currentForm.secondarySports ?? [];
      if (currentSports.includes(sport)) {
        return {
          ...currentForm,
          secondarySports: currentSports.filter((item) => item !== sport),
        };
      }
      if (currentSports.length >= 3) return currentForm;
      return { ...currentForm, secondarySports: [...currentSports, sport] };
    });
  };

  const saveGoal = (goal: AthleteGoal) => {
    const goals = profile.goals ?? [];
    const exists = goals.some((item) => item.id === goal.id);
    const nextGoals = exists
      ? goals.map((item) => (item.id === goal.id ? goal : item))
      : [...goals, goal].slice(0, 5);
    persist({ ...profile, goals: nextGoals });
  };

  const updateGoalStatus = (id: string, status: AthleteGoal['status']) => {
    const goals = (profile.goals ?? []).map((goal) =>
      goal.id === id
        ? {
            ...goal,
            status,
            achievedAt: status === 'achieved' ? new Date().toISOString() : undefined,
          }
        : goal,
    );
    persist({ ...profile, goals });
  };

  const deleteGoal = (id: string) => {
    persist({ ...profile, goals: (profile.goals ?? []).filter((goal) => goal.id !== id) });
  };

  const saveRecord = (record: ManualRecord) => {
    const existing = profile.manualRecords ?? [];
    const others = existing.filter(
      (item) =>
        item.id !== record.id &&
        !(item.sport === record.sport && item.metricKey === record.metricKey),
    );
    persist({ ...profile, manualRecords: [...others, record].slice(-20) });
  };

  const deleteRecord = (id: string) => {
    persist({
      ...profile,
      manualRecords: (profile.manualRecords ?? []).filter((record) => record.id !== id),
    });
  };

  const hideRecord = (record: EffectiveRecord) => {
    const keys = new Set(profile.hiddenRecordKeys ?? []);
    keys.add(record.key);
    persist({ ...profile, hiddenRecordKeys: [...keys] });
  };

  const restoreRecord = (key: string) => {
    persist({
      ...profile,
      hiddenRecordKeys: (profile.hiddenRecordKeys ?? []).filter((item) => item !== key),
    });
  };

  const view = mode === 'edit' ? form : profile;
  const nickname = view.nickname?.trim();
  const initial = avatarLabel(nickname);
  const primarySport = view.primarySport;
  const primaryLabel = primarySport ? t(`sports.${primarySport}`) : t('profile.noSport');
  const secondaryLabels = (view.secondarySports ?? []).map((sport) => t(`sports.${sport}`));
  const meta = [
    primarySport
      ? `${t('profile.primarySport')} ${primaryLabel}`
      : t('profile.noSport'),
    secondaryLabels.length
      ? `${t('profile.secondarySports')} ${secondaryLabels.join(' / ')}`
      : undefined,
    t('profile.localDossier'),
  ]
    .filter(Boolean)
    .join(' · ');
  const dayCount = trainingDayCount(view);
  const selectedDays = view.trainingDays ?? [];

  const currentGoals = showAllGoals ? current : current.slice(0, 3);
  const hiddenGoalCount = current.length - currentGoals.length;

  return (
    <div className="pb-6">
      <PageHeader
        title={t('profile.title')}
        back
        onBack={handleBack}
        actions={
          mode === 'read' ? (
            <button type="button" className="btn-secondary h-8" onClick={beginEdit}>
              {t('profile.edit')}
            </button>
          ) : (
            <>
              <button type="button" className="btn-ghost h-8" onClick={cancelEdit}>
                {t('profile.cancel')}
              </button>
              <button type="button" className="btn-primary h-8" onClick={saveEdit}>
                {t('profile.save')}
              </button>
            </>
          )
        }
      />
      {savedAt && !saveError && (
        <p className="-mt-3 mb-4 text-[11px] text-text-3 num">
          {t('profile.savedAt', { time: savedAt })}
        </p>
      )}
      {saveError && (
        <p role="alert" className="-mt-3 mb-4 text-[11px] text-danger">
          {t('profile.saveError')}
        </p>
      )}

      <section className="panel flex items-stretch">
        <div className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3">
          {initial ? (
            <span className="inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[2px] bg-[#14161A] text-[18px] font-semibold text-[#F2F1EC]">
              {initial}
            </span>
          ) : primarySport ? (
            <SportIcon sport={primarySport} size={52} plate />
          ) : (
            <span className="inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[2px] bg-[#14161A] text-[18px] font-semibold text-[#F2F1EC]">
              B
            </span>
          )}
          <div className="min-w-0 flex-1">
            {mode === 'edit' ? (
              <TextInput
                value={form.nickname ?? ''}
                onChange={(event) =>
                  setForm((currentForm) => ({ ...currentForm, nickname: event.target.value }))
                }
                placeholder={t('profile.nicknamePlaceholder')}
                maxLength={20}
                className="h-9 text-[18px] font-semibold"
              />
            ) : (
              <div
                className={cn(
                  'truncate text-[22px] font-semibold tracking-[-0.01em]',
                  nickname ? 'text-text' : 'text-text-3',
                )}
              >
                {nickname || t('profile.noNickname')}
              </div>
            )}
            <div className="mt-0.5 truncate text-[11px] text-text-3">{meta}</div>
            {errors.nickname && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {t(errors.nickname)}
              </p>
            )}
          </div>
        </div>
        <div className="flex w-[96px] shrink-0 flex-col items-center justify-center border-l border-dashed border-border px-2 py-2">
          <div className="text-[28px] font-semibold leading-none text-text num">{dayCount}</div>
          <div className="mt-1 text-center text-[9px] uppercase tracking-[0.08em] text-text-3">
            {t('profile.trainingDaysUnit')}
          </div>
          <div className="mt-2 flex gap-[2px]" aria-hidden>
            {ALL_WEEKDAYS.map((day) => (
              <span
                key={day}
                className={cn(
                  'h-[9px] w-[7px] rounded-[1px]',
                  selectedDays.includes(day) ? 'bg-[#14161A]' : 'bg-surface-2',
                )}
              />
            ))}
          </div>
        </div>
      </section>

      {mode === 'edit' && (
        <section className="panel mt-3 px-3.5 py-3">
          <div className="flex flex-col gap-3.5">
            <div>
              <span className="field-label">{t('profile.primarySport')}</span>
              <div className="flex flex-wrap gap-1.5">
                {PRIMARY_SPORTS.map((sport) => (
                  <Chip
                    key={sport}
                    active={form.primarySport === sport}
                    dotColor={`var(${sportColorVar(sport)})`}
                    onClick={() => setPrimarySport(sport)}
                  >
                    {t(`sports.${sport}`)}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="field-label mb-0">{t('profile.secondarySports')}</span>
                <span className="text-[11px] text-text-3 num">
                  {form.secondarySports?.length ?? 0}/3
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SECONDARY_SPORTS.filter((sport) => sport !== form.primarySport).map((sport) => {
                  const selected = (form.secondarySports ?? []).includes(sport);
                  return (
                    <Chip
                      key={sport}
                      active={selected}
                      disabled={!selected && (form.secondarySports?.length ?? 0) >= 3}
                      dotColor={`var(${sportColorVar(sport)})`}
                      onClick={() => toggleSecondarySport(sport)}
                    >
                      {t(`sports.${sport}`)}
                    </Chip>
                  );
                })}
              </div>
              {errors.secondarySports && (
                <p role="alert" className="mt-1 text-[11px] text-danger">
                  {t(errors.secondarySports)}
                </p>
              )}
            </div>
            <div>
              <span className="field-label">{t('profile.trainingDays')}</span>
              <WeekdayPicker
                value={form.trainingDays ?? []}
                onChange={(days) => setForm((currentForm) => ({ ...currentForm, trainingDays: days }))}
                label={t('profile.trainingDays')}
              />
            </div>
          </div>
        </section>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <SectionHead
            title={t('profile.goals')}
            action={
              <button
                type="button"
                className="btn-ghost h-8"
                onClick={() => setGoalSheet({})}
              >
                <Plus size={13} strokeWidth={2} />
                {t('profile.addGoal')}
              </button>
            }
          />

          {!current.length && !archived.length ? (
            <div className="rounded-[2px] border border-dashed border-border bg-surface/50 px-4 py-6 text-center">
              <div className="text-[13px] font-semibold text-text">{t('profile.goalEmpty')}</div>
              <p className="mx-auto mt-1 max-w-[40ch] text-[11.5px] leading-relaxed text-text-3">
                {t('profile.goalEmptyDesc')}
              </p>
              <button
                type="button"
                className="btn-primary mt-3"
                onClick={() => setGoalSheet({})}
              >
                {t('profile.addGoal')}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {currentGoals.map((goal) => (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  expired={isGoalExpired(goal, today)}
                  onClick={() => setGoalSheet({ goal })}
                />
              ))}
              {hiddenGoalCount > 0 && !showAllGoals && (
                <button
                  type="button"
                  onClick={() => setShowAllGoals(true)}
                  className="px-1 text-left text-[12px] text-text-2 hover:text-text"
                >
                  {t('profile.goalMore', { count: hiddenGoalCount })}
                </button>
              )}
              {archived.length > 0 && (
                <div className="mt-1">
                  <button
                    type="button"
                    onClick={() => setShowArchived((open) => !open)}
                    className="flex items-center gap-1 px-1 text-[11.5px] text-text-3 hover:text-text"
                  >
                    {t('profile.goalArchived', { count: archived.length })}
                    <ChevronDown
                      size={13}
                      className={cn('transition-transform', showArchived && 'rotate-180')}
                    />
                  </button>
                  {showArchived && (
                    <div className="mt-2 flex flex-col gap-2 opacity-80">
                      {archived.map((goal) => (
                        <GoalCard
                          key={goal.id}
                          goal={goal}
                          expired={false}
                          onClick={() => setGoalSheet({ goal })}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mt-4">
            <RecordsBoard
              records={visibleRecords}
              hiddenRecords={hiddenRecords}
              primarySport={profile.primarySport}
              onAdd={() => setRecordSheet({})}
              onHide={hideRecord}
              onRestore={restoreRecord}
              onEdit={(record) => setRecordSheet({ record })}
              onOpenActivity={(id) => navigate(`/race/${id}`)}
            />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <BodyPanel
            profile={profile}
            form={form}
            editing={mode === 'edit'}
            errors={errors}
            onChange={(body) => setForm((currentForm) => ({ ...currentForm, body }))}
            onEdit={beginEdit}
          />

          <section className="panel px-3.5 py-3">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <h2 className="section-title">{t('profile.limits')}</h2>
              {mode === 'read' && !profile.constraints && (
                <button
                  type="button"
                  onClick={beginEdit}
                  className="touch-target inline-flex items-center px-1 text-[11px] text-text-2 hover:text-text"
                >
                  {t('profile.limitsAdd')}
                </button>
              )}
            </div>
            {mode === 'edit' ? (
              <>
                <TextArea
                  rows={3}
                  maxLength={200}
                  value={form.constraints ?? ''}
                  onChange={(event) =>
                    setForm((currentForm) => ({ ...currentForm, constraints: event.target.value }))
                  }
                  placeholder={t('profile.limitsPlaceholder')}
                />
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-[11px] text-text-3">{t('profile.limitsHint')}</span>
                  <span className="shrink-0 text-[11px] text-text-3 num">
                    {(form.constraints ?? '').length}/200
                  </span>
                </div>
                {errors.constraints && (
                  <p role="alert" className="mt-1 text-[11px] text-danger">
                    {t(errors.constraints)}
                  </p>
                )}
              </>
            ) : (
              <p
                className={cn(
                  'mt-1 text-[14px] leading-relaxed',
                  profile.constraints ? 'text-text-2' : 'text-text-3',
                )}
              >
                {profile.constraints || t('profile.limitsEmpty')}
              </p>
            )}
          </section>

          <Link
            to="/settings/ai"
            className="panel flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:border-text-3"
          >
            <span className="min-w-0">
              <span className="block text-[12.5px] font-medium text-text">
                {t('profile.coachStyle')}
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-text-3">
                {t('profile.coachStyleDesc')}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-[11.5px] text-text-3">
              {t(`coachStyles.${coach.style ?? 'scientific'}`)}
              <ChevronRight size={14} strokeWidth={1.8} />
            </span>
          </Link>

          <p className="px-1 text-[11px] leading-relaxed text-text-3">
            {t('profile.consentNote')}
          </p>
        </div>
      </div>

      <GoalSheet
        open={goalSheet != null}
        profile={profile}
        activities={activities}
        goal={goalSheet?.goal}
        onClose={() => setGoalSheet(null)}
        onSave={saveGoal}
        onStatus={updateGoalStatus}
        onDelete={deleteGoal}
      />
      <RecordSheet
        open={recordSheet != null}
        profile={profile}
        record={recordSheet?.record}
        onClose={() => setRecordSheet(null)}
        onSave={saveRecord}
        onDelete={deleteRecord}
      />
      <ConfirmDialog
        open={pendingExit !== null}
        title={t('profile.discardTitle')}
        description={t('profile.discardDesc')}
        confirmLabel={t('profile.discardAction')}
        onCancel={() => settleExit(false)}
        onConfirm={() => settleExit(true)}
      />
    </div>
  );
}
