import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import type { Activity } from '@/core/models/activity';
import type { AthleteGoal, AthleteProfile, SportType } from '@/core/models/profile';
import { raceTypesForSport } from '@/core/models/raceTypes';
import { hasErrors, parseDurationInput, validateGoal, type GoalErrors } from '@/core/profile/validation';
import { formatDuration } from '@/core/utils/format';
import { Chip } from '@/shared/components/Chip';
import { Field, TextArea, TextInput } from '@/shared/components/Field';
import { Select } from '@/shared/components/Select';
import { DatePicker } from '@/shared/components/DatePicker';
import { SegmentedControl } from '@/shared/components/SegmentedControl';
import { Sheet } from '@/shared/components/Sheet';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { sportColorVar } from '@/shared/components/SportIcon';

const SPORTS: SportType[] = ['running', 'football', 'strength', 'hiking'];

interface GoalSheetProps {
  open: boolean;
  profile: AthleteProfile;
  activities: Activity[];
  goal?: AthleteGoal;
  onClose: () => void;
  onSave: (goal: AthleteGoal) => void;
  onStatus?: (id: string, status: AthleteGoal['status']) => void;
  onDelete?: (id: string) => void;
}

export function GoalSheet({
  open,
  profile,
  activities,
  goal,
  onClose,
  onSave,
  onStatus,
  onDelete,
}: GoalSheetProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'zh';
  const [sport, setSport] = useState<SportType>('running');
  const [title, setTitle] = useState('');
  const [raceType, setRaceType] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [targetKind, setTargetKind] = useState<'time' | 'text'>('text');
  const [targetTime, setTargetTime] = useState('');
  const [targetText, setTargetText] = useState('');
  const [note, setNote] = useState('');
  const [linkedRaceId, setLinkedRaceId] = useState('');
  const [errors, setErrors] = useState<GoalErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (goal) {
      setSport(goal.sport);
      setTitle(goal.title);
      setRaceType(goal.raceType ?? '');
      setTargetDate(goal.targetDate ?? '');
      setTargetKind(goal.target.kind);
      setTargetTime(goal.target.kind === 'time' ? formatDuration(goal.target.seconds) : '');
      setTargetText(goal.target.kind === 'text' ? goal.target.text : '');
      setNote(goal.note ?? '');
      setLinkedRaceId(goal.linkedRaceId ?? '');
      return;
    }
    const nextSport = profile.primarySport ?? 'running';
    setSport(nextSport);
    setTitle('');
    setRaceType('');
    setTargetDate('');
    setTargetKind(nextSport === 'running' ? 'time' : 'text');
    setTargetTime('');
    setTargetText('');
    setNote('');
    setLinkedRaceId('');
  }, [open, goal, profile.primarySport]);

  const raceTypes = useMemo(() => raceTypesForSport(sport), [sport]);
  const activeRaceType = raceTypes.find((type) => type.key === raceType);
  const atLimit = !goal && (profile.goals?.length ?? 0) >= 5;

  const linkedRaces = useMemo(
    () =>
      activities
        .filter(
          (activity) =>
            !activity.deletedAt &&
            activity.kind === 'race' &&
            activity.sport === sport &&
            (!raceType || activity.raceType === raceType),
        )
        .sort((a, b) => b.startAt.localeCompare(a.startAt)),
    [activities, sport, raceType],
  );

  const changeSport = (next: SportType) => {
    setSport(next);
    setRaceType('');
    setLinkedRaceId('');
    setTargetKind(next === 'running' ? 'time' : 'text');
  };

  const changeRaceType = (key: string) => {
    setRaceType(key);
    setLinkedRaceId('');
    const option = raceTypes.find((type) => type.key === key);
    if (option && !title.trim()) {
      setTitle(language === 'en' ? option.labelEn : option.labelZh);
    }
  };

  const submit = () => {
    if (atLimit) {
      setErrors({ title: 'profile.errors.goalLimit' });
      return;
    }
    const seconds = targetKind === 'time' ? parseDurationInput(targetTime) : null;
    const candidate: AthleteGoal = {
      id: goal?.id ?? uuidv4(),
      title: title.trim(),
      sport,
      raceType: raceType || undefined,
      raceTypeLabel: activeRaceType
        ? language === 'en'
          ? activeRaceType.labelEn
          : activeRaceType.labelZh
        : undefined,
      targetDate: targetDate || undefined,
      target:
        targetKind === 'time'
          ? { kind: 'time', seconds: seconds ?? 0 }
          : { kind: 'text', text: targetText.trim() },
      linkedRaceId: linkedRaceId || undefined,
      note: note.trim() || undefined,
      status: goal?.status ?? 'active',
      createdAt: goal?.createdAt ?? new Date().toISOString(),
      achievedAt: goal?.achievedAt,
    };
    const nextErrors = validateGoal(candidate);
    if (hasErrors(nextErrors)) {
      setErrors(nextErrors);
      return;
    }
    onSave(candidate);
    onClose();
  };

  const footer = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-1">
        {goal && onStatus && goal.status === 'active' && (
          <>
            <button
              type="button"
              className="btn-ghost h-8"
              onClick={() => {
                onStatus(goal.id, 'achieved');
                onClose();
              }}
            >
              {t('profile.goalMarkAchieved')}
            </button>
            <button
              type="button"
              className="btn-ghost h-8"
              onClick={() => {
                onStatus(goal.id, 'abandoned');
                onClose();
              }}
            >
              {t('profile.goalAbandon')}
            </button>
          </>
        )}
        {goal && onStatus && goal.status !== 'active' && (
          <button
            type="button"
            className="btn-ghost h-8"
            onClick={() => {
              onStatus(goal.id, 'active');
              onClose();
            }}
          >
            {t('profile.goalMarkActive')}
          </button>
        )}
        {goal && onDelete && (
          <button
            type="button"
            className="btn-danger h-8"
            onClick={() => setConfirmDelete(true)}
          >
            {t('profile.goalDelete')}
          </button>
        )}
      </div>
      <div className="flex gap-1.5">
        <button type="button" className="btn-secondary" onClick={onClose}>
          {t('profile.cancel')}
        </button>
        <button type="button" className="btn-primary" onClick={submit} disabled={atLimit}>
          {t('profile.save')}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={goal ? t('profile.editGoal') : t('profile.addGoal')}
        footer={footer}
      >
      <div className="flex flex-col gap-3.5">
        {atLimit && (
          <p className="rounded-[2px] border border-border-soft bg-surface-2 px-2.5 py-2 text-[11.5px] text-text-2">
            {t('profile.errors.goalLimit')}
          </p>
        )}
        <Field label={t('profile.goalName')}>
          <TextInput
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('profile.goalNamePlaceholder')}
            maxLength={40}
          />
          {errors.title && (
            <p role="alert" className="mt-1 text-[11px] text-danger">
              {t(errors.title)}
            </p>
          )}
        </Field>

        <div>
          <span className="field-label">{t('profile.goalSport')}</span>
          <div className="flex flex-wrap gap-1.5">
            {SPORTS.map((option) => (
              <Chip
                key={option}
                active={sport === option}
                dotColor={`var(${sportColorVar(option)})`}
                onClick={() => changeSport(option)}
              >
                {t(`sports.${option}`)}
              </Chip>
            ))}
          </div>
        </div>

        {raceTypes.length > 0 && (
          <div>
            <span className="field-label">{t('profile.goalRaceType')}</span>
            <div className="flex flex-wrap gap-1.5">
              {raceTypes.map((option) => (
                <Chip
                  key={option.key}
                  active={raceType === option.key}
                  onClick={() => changeRaceType(option.key)}
                >
                  {language === 'en' ? option.labelEn : option.labelZh}
                </Chip>
              ))}
            </div>
          </div>
        )}

        <Field label={t('profile.goalDate')} hint={t('profile.goalDateHint')}>
          <DatePicker
            value={targetDate}
            onChange={setTargetDate}
            ariaLabel={t('profile.goalDate')}
          />
          {errors.targetDate && (
            <p role="alert" className="mt-1 text-[11px] text-danger">
              {t(errors.targetDate)}
            </p>
          )}
        </Field>

        <div>
          <span className="field-label">{t('profile.goalTarget')}</span>
          <SegmentedControl
            ariaLabel={t('profile.goalTarget')}
            value={targetKind}
            onChange={(value) => setTargetKind(value)}
            options={[
              { value: 'time', label: t('profile.targetTime') },
              { value: 'text', label: t('profile.targetText') },
            ]}
          />
        </div>

        {targetKind === 'time' ? (
          <Field label={t('profile.targetTime')} hint={t('profile.timeInputHint')}>
            <TextInput
              inputMode="numeric"
              value={targetTime}
              onChange={(event) => setTargetTime(event.target.value)}
              placeholder="1:45:00"
            />
            {errors.target && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {t(errors.target)}
              </p>
            )}
          </Field>
        ) : (
          <Field label={t('profile.targetText')}>
            <TextInput
              value={targetText}
              onChange={(event) => setTargetText(event.target.value)}
              placeholder={t('profile.targetTextPlaceholder')}
              maxLength={40}
            />
            {errors.target && (
              <p role="alert" className="mt-1 text-[11px] text-danger">
                {t(errors.target)}
              </p>
            )}
          </Field>
        )}

        <Field label={t('profile.goalLinkRace')} hint={t('profile.goalLinkRaceHint')}>
          <Select
            value={linkedRaceId}
            onChange={setLinkedRaceId}
            ariaLabel={t('profile.goalLinkRace')}
            options={[
              { value: '', label: t('common.none') },
              ...linkedRaces.map((activity) => ({
                value: activity.id,
                label: `${activity.startAt.slice(0, 10)} · ${
                  activity.race?.eventName ?? activity.title ?? activity.id
                }`,
              })),
            ]}
          />
        </Field>

        <Field label={t('profile.goalNote')}>
          <TextArea
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={120}
          />
          {errors.note && (
            <p role="alert" className="mt-1 text-[11px] text-danger">
              {t(errors.note)}
            </p>
          )}
        </Field>
      </div>
      </Sheet>
      <ConfirmDialog
        open={confirmDelete}
        title={t('profile.goalDeleteTitle')}
        description={t('profile.goalDeleteDesc')}
        confirmLabel={t('common.delete')}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (goal && onDelete) onDelete(goal.id);
          setConfirmDelete(false);
          onClose();
        }}
      />
    </>
  );
}
