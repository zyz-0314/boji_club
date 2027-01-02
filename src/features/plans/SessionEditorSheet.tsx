import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  PlanItem,
  PlanSession,
  SessionFocus,
  SessionTarget,
  SessionType,
  SportType,
  StrengthBodyPart,
} from '@/core/models';
import { ALL_PARTS, GYM_EXERCISES, exerciseName, findGymExercise } from '@/core/gym/catalog';
import {
  addCustomExercise,
  loadCustomExercises,
  type CustomExercise,
} from '@/core/gym/customExercises';
import {
  PLAN_SESSION_SPORTS,
  defaultFocusForSport,
  defaultSessionType,
  focusOptionsForSport,
  isMultiFocusSport,
  parseTargetAmount,
  sessionTypesForSport,
} from '@/core/plans/draft';
import { formatWeekday } from '@/core/utils/format';
import { Chip } from '@/shared/components/Chip';
import { DatePicker } from '@/shared/components/DatePicker';
import { Field, TextArea, TextInput } from '@/shared/components/Field';
import { Select } from '@/shared/components/Select';
import { Sheet } from '@/shared/components/Sheet';
import { sportColorVar } from '@/shared/components/SportIcon';

export interface SessionDraftValue {
  date: string;
  sport: SportType;
  sessionType: SessionType;
  focus?: SessionFocus[];
  title: string;
  description?: string;
  target?: SessionTarget;
  items?: PlanItem[];
}

interface SessionEditorSheetProps {
  mode: 'create' | 'edit';
  initial: PlanSession | null;
  defaultDate: string;
  minDate: string;
  maxDate: string;
  onClose: () => void;
  onSave: (value: SessionDraftValue) => void;
  onSaveAndAdd?: (value: SessionDraftValue) => string;
  onDelete?: () => void;
}

interface ItemDraft {
  key: string;
  value: string;
  customName: string;
  customPart: StrengthBodyPart;
  sets: string;
  amount: string;
  measure: PlanItem['measure'];
  weight: string;
}

const MEASURES: PlanItem['measure'][] = ['reps', 'duration', 'distance'];

function toItemDraft(item: PlanItem, customs: CustomExercise[]): ItemDraft {
  const def = findGymExercise(item.name) ?? (item.nameEn ? findGymExercise(item.nameEn) : undefined);
  const custom = customs.find(
    (entry) => entry.name.toLowerCase() === item.name.trim().toLowerCase(),
  );
  return {
    key: uuidv4(),
    value: def ? `gym:${def.id}` : custom ? `custom:${custom.id}` : item.name ? '__custom' : '',
    customName: def || custom ? '' : item.name,
    customPart: custom?.bodyPart ?? 'chest',
    sets: String(item.sets),
    amount: String(item.amount),
    measure: item.measure,
    weight: item.weightKg != null ? String(item.weightKg) : '',
  };
}

function emptyItemDraft(): ItemDraft {
  return {
    key: uuidv4(),
    value: '',
    customName: '',
    customPart: 'chest',
    sets: '3',
    amount: '10',
    measure: 'reps',
    weight: '',
  };
}

export function SessionEditorSheet({
  mode,
  initial,
  defaultDate,
  minDate,
  maxDate,
  onClose,
  onSave,
  onSaveAndAdd,
  onDelete,
}: SessionEditorSheetProps) {
  const { t, i18n } = useTranslation();
  const [customs, setCustoms] = useState<CustomExercise[]>(() => loadCustomExercises());
  const targetErrorId = useId();

  const initSport: SportType = initial?.sport ?? 'running';
  const initAllowedTypes = sessionTypesForSport(initSport);
  const initSessionType: SessionType =
    initial && initAllowedTypes.includes(initial.sessionType)
      ? initial.sessionType
      : defaultSessionType(initSport);
  const initAllowedFocus = focusOptionsForSport(initSport);
  const initFocus: SessionFocus[] = initial
    ? (initial.focus ?? []).filter((key): key is SessionFocus => initAllowedFocus.includes(key))
    : defaultFocusForSport(initSport);

  function autoTitle(
    sportValue: SportType,
    typeValue: SessionType,
    focusValue: SessionFocus[],
  ): string {
    if (sportValue === 'football' && focusValue.length > 0) {
      return focusValue.map((key) => t(`plans.sessionFocus.${key}`)).join(' / ');
    }
    return t(`plans.sessionTypes.${typeValue}`);
  }

  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [sport, setSport] = useState<SportType>(initSport);
  const [sessionType, setSessionType] = useState<SessionType>(initSessionType);
  const [focus, setFocus] = useState<SessionFocus[]>(initFocus);
  const [title, setTitle] = useState(
    initial?.title ?? autoTitle(initSport, initSessionType, initFocus),
  );
  const [description, setDescription] = useState(initial?.description ?? '');
  const initialRunningTarget = initial?.sport === 'running' ? initial.target : undefined;
  const initialDistance = initialRunningTarget?.distanceM
    ? String(initialRunningTarget.distanceM / 1000)
    : '';
  const initialDuration = initialRunningTarget?.durationSec
    ? String(Number((initialRunningTarget.durationSec / 60).toFixed(2)))
    : '';
  const [distanceKm, setDistanceKm] = useState(initialDistance);
  const [durationMin, setDurationMin] = useState(initialDuration);
  const [items, setItems] = useState<ItemDraft[]>(() =>
    (initial?.items ?? []).map((item) => toItemDraft(item, customs)),
  );
  const [error, setError] = useState('');
  const [showTargetError, setShowTargetError] = useState(false);
  const [lastSaved, setLastSaved] = useState<{ title: string; date: string } | null>(null);
  const distanceM = distanceKm === initialDistance
    ? initialRunningTarget?.distanceM
    : parseTargetAmount(distanceKm, 1000);
  const durationSec = durationMin === initialDuration
    ? initialRunningTarget?.durationSec
    : parseTargetAmount(durationMin, 60);
  const invalidDistance = showTargetError && distanceM === null;
  const invalidDuration = showTargetError && durationSec === null;

  const sportChips = PLAN_SESSION_SPORTS.map((value) => ({
    value,
    label: t(`sports.${value}`),
  }));

  const multiFocus = isMultiFocusSport(sport);
  const focusOptions = focusOptionsForSport(sport);
  const singleTypeOptions = sessionTypesForSport(sport);
  const typeFieldLabel =
    sport === 'football'
      ? t('plans.sessionContent')
      : sport === 'strength'
        ? t('plans.sessionGroup')
        : t('plans.sessionType');

  const measureOptions = MEASURES.map((value) => ({
    value,
    label: t(`plans.unit${value.charAt(0).toUpperCase()}${value.slice(1)}`),
  }));

  const exerciseOptions = [
    ...GYM_EXERCISES.map((def) => ({
      value: `gym:${def.id}`,
      label: `${exerciseName(def, i18n.language)} · ${t(
        `strengthBodyParts.${def.parts[0]}`,
      )}`,
    })),
    ...customs.map((exercise) => ({
      value: `custom:${exercise.id}`,
      label: `${exercise.name} · ${t(`strengthBodyParts.${exercise.bodyPart}`)}`,
      badge: t('add.customExerciseTag'),
    })),
    { value: '__custom', label: t('add.customExercise') },
  ];

  const partOptions = ALL_PARTS.map((part) => ({
    value: part,
    label: t(`strengthBodyParts.${part}`),
  }));

  function changeSport(next: SportType) {
    const prevAuto = autoTitle(sport, sessionType, focus);
    const nextType = defaultSessionType(next);
    const nextFocus = defaultFocusForSport(next);
    setSport(next);
    setSessionType(nextType);
    setFocus(nextFocus);
    setTitle((current) =>
      !current.trim() || current === prevAuto ? autoTitle(next, nextType, nextFocus) : current,
    );
  }

  function changeType(next: SessionType) {
    const prevAuto = autoTitle(sport, sessionType, focus);
    setSessionType(next);
    setTitle((current) =>
      !current.trim() || current === prevAuto ? autoTitle(sport, next, focus) : current,
    );
  }

  function toggleFocus(key: SessionFocus) {
    const prevAuto = autoTitle(sport, sessionType, focus);
    const nextFocus = multiFocus
      ? focus.includes(key)
        ? focus.filter((entry) => entry !== key)
        : [...focus, key]
      : [key];
    setFocus(nextFocus);
    setTitle((current) =>
      !current.trim() || current === prevAuto ? autoTitle(sport, sessionType, nextFocus) : current,
    );
  }

  function updateItem(key: string, patch: Partial<ItemDraft>) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  }

  function resolveItems(): PlanItem[] | null {
    const resolved: PlanItem[] = [];
    for (const draft of items) {
      if (!draft.value) continue;

      let name = '';
      let nameEn: string | undefined;

      if (draft.value.startsWith('gym:')) {
        const def = GYM_EXERCISES.find((entry) => entry.id === draft.value.slice(4));
        if (!def) continue;
        name = exerciseName(def, i18n.language);
        nameEn = def.en;
      } else if (draft.value.startsWith('custom:')) {
        const custom = customs.find((entry) => entry.id === draft.value.slice(7));
        if (!custom) continue;
        name = custom.name;
        nameEn = custom.name;
      } else if (draft.value === '__custom') {
        if (!draft.customName.trim()) {
          setError(t('add.customExerciseRequired'));
          return null;
        }
        const { exercise } = addCustomExercise(draft.customName, draft.customPart);
        name = exercise.name;
        nameEn = exercise.name;
      }

      const amount = Number.parseFloat(draft.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        setError(t('plans.itemInvalid'));
        return null;
      }
      const sets = Math.max(1, Math.trunc(Number.parseInt(draft.sets, 10) || 1));
      const weight = Number.parseFloat(draft.weight);

      resolved.push({
        id: uuidv4(),
        name,
        nameEn,
        measure: draft.measure,
        sets,
        amount,
        weightKg: Number.isFinite(weight) && weight > 0 ? weight : undefined,
      });
    }
    return resolved;
  }

  function save(continueAdding = false) {
    setError('');
    if (!title.trim()) {
      setError(t('plans.sessionTitleRequired'));
      return;
    }

    let target = initial?.sport === sport ? initial.target : undefined;
    if (sport === 'running') {
      if (distanceM === null || durationSec === null) {
        setShowTargetError(true);
        return;
      }
      const runningTarget = { ...target, distanceM, durationSec };
      target = Object.values(runningTarget).some((value) => value !== undefined)
        ? runningTarget
        : undefined;
    }

    let resolved: PlanItem[] | undefined;
    if (sport === 'strength') {
      const nextItems = resolveItems();
      if (!nextItems) return;
      resolved = nextItems;
    }

    const value: SessionDraftValue = {
      date,
      sport,
      sessionType,
      focus: focus.length > 0 ? focus : undefined,
      title: title.trim(),
      description: description.trim() || undefined,
      target,
      items: resolved,
    };

    if (!continueAdding || !onSaveAndAdd) {
      onSave(value);
      return;
    }

    setDate(onSaveAndAdd(value));
    const nextType = defaultSessionType(sport);
    const nextFocus = defaultFocusForSport(sport);
    setSessionType(nextType);
    setFocus(nextFocus);
    setTitle(autoTitle(sport, nextType, nextFocus));
    setDescription('');
    setDistanceKm('');
    setDurationMin('');
    setItems([]);
    setShowTargetError(false);
    setLastSaved({ title: value.title, date });
    if (sport === 'strength') setCustoms(loadCustomExercises());
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={mode === 'create' ? t('plans.addSession') : t('plans.editSession')}
      footer={
        <>
          <p role="status" className={lastSaved ? 'mb-1.5 break-words text-[12px] text-text-2' : 'sr-only'}>
            {lastSaved && t('plans.sessionAdded', {
              title: lastSaved.title,
              date: formatWeekday(lastSaved.date, i18n.language),
            })}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {onDelete && (
              <button type="button" className="btn-danger mr-auto min-h-11 md:min-h-8" onClick={onDelete}>
                <Trash2 size={13} strokeWidth={1.8} />
                {t('plans.deleteSession')}
              </button>
            )}
            <button type="button" className="btn-ghost ml-auto min-h-11 md:min-h-8" onClick={onClose}>
              {t('common.cancel')}
            </button>
            {onSaveAndAdd && (
              <button type="button" className="btn-secondary min-h-11 md:min-h-8" onClick={() => save(true)}>
                {t('plans.saveAndAddSession')}
              </button>
            )}
            <button type="button" className="btn-primary min-h-11 md:min-h-8" onClick={() => save()}>
              {t('plans.saveSession')}
            </button>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={t('plans.sessionDate')}>
          <DatePicker
            value={date}
            onChange={setDate}
            min={minDate}
            max={maxDate}
            ariaLabel={t('plans.sessionDate')}
          />
        </Field>

        <Field label={t('plans.sessionSport')}>
          <div className="flex flex-wrap gap-1.5">
            {sportChips.map((option) => (
              <Chip
                key={option.value}
                active={sport === option.value}
                dotColor={sportColorVar(option.value)}
                onClick={() => changeSport(option.value)}
              >
                {option.label}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label={typeFieldLabel}>
          {focusOptions.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {focusOptions.map((option) => (
                  <Chip
                    key={option}
                    active={focus.includes(option)}
                    onClick={() => toggleFocus(option)}
                  >
                    {t(`plans.sessionFocus.${option}`)}
                  </Chip>
                ))}
              </div>
              {multiFocus && (
                <p className="mt-1 text-[11px] text-text-3">{t('plans.multiSelectHint')}</p>
              )}
            </>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {singleTypeOptions.map((option) => (
                <Chip
                  key={option}
                  active={sessionType === option}
                  onClick={() => changeType(option)}
                >
                  {t(`plans.sessionTypes.${option}`)}
                </Chip>
              ))}
            </div>
          )}
        </Field>

        <Field label={t('plans.sessionTitle')}>
          <TextInput
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={60}
          />
        </Field>

        {sport === 'running' && (
          <div className="grid grid-cols-2 gap-x-2 gap-y-1">
            <Field label={t('plans.runningDistance')} optional optionalLabel={t('common.optional')}>
              <TextInput
                inputMode="decimal"
                value={distanceKm}
                onChange={(event) => setDistanceKm(event.target.value)}
                aria-invalid={invalidDistance || undefined}
                aria-describedby={invalidDistance ? targetErrorId : undefined}
              />
            </Field>
            <Field label={t('plans.runningDuration')} optional optionalLabel={t('common.optional')}>
              <TextInput
                inputMode="decimal"
                value={durationMin}
                onChange={(event) => setDurationMin(event.target.value)}
                aria-invalid={invalidDuration || undefined}
                aria-describedby={invalidDuration ? targetErrorId : undefined}
              />
            </Field>
            {(invalidDistance || invalidDuration) && (
              <p id={targetErrorId} role="alert" className="col-span-2 text-[12px] text-danger">
                {t('plans.runningTargetInvalid')}
              </p>
            )}
          </div>
        )}

        <Field label={t('plans.sessionDescription')} optional optionalLabel={t('common.optional')}>
          <TextArea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="min-h-[64px]"
          />
        </Field>

        {sport === 'strength' && (
          <div className="border-t border-border-soft pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="field-label mb-0">{t('plans.strengthItems')}</span>
              <button
                type="button"
                className="btn-ghost h-7 px-1.5 text-[11px]"
                onClick={() => setItems((current) => [...current, emptyItemDraft()])}
              >
                <Plus size={12} strokeWidth={1.8} />
                {t('plans.addExercise')}
              </button>
            </div>

            {items.length === 0 ? (
              <p className="text-[11.5px] text-text-3">{t('plans.strengthItemsEmpty')}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {items.map((item) => (
                  <div key={item.key} className="rounded border border-border-soft p-2.5">
                    <div className="flex items-start gap-1.5">
                      <div className="min-w-0 flex-1">
                        <Select
                          value={item.value || undefined}
                          onChange={(value) => updateItem(item.key, { value })}
                          options={exerciseOptions}
                          placeholder={t('add.pickExercise')}
                          ariaLabel={t('add.pickExercise')}
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={t('common.delete')}
                        className="touch-target flex h-8 w-8 shrink-0 items-center justify-center rounded text-text-3 hover:bg-surface-2 hover:text-danger"
                        onClick={() =>
                          setItems((current) => current.filter((entry) => entry.key !== item.key))
                        }
                      >
                        <Trash2 size={14} strokeWidth={1.8} />
                      </button>
                    </div>

                    {item.value === '__custom' && (
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <Field label={t('add.customExerciseName')}>
                          <TextInput
                            value={item.customName}
                            onChange={(event) =>
                              updateItem(item.key, { customName: event.target.value })
                            }
                          />
                        </Field>
                        <Field label={t('add.exerciseBodyPart')}>
                          <Select
                            value={item.customPart}
                            onChange={(value) =>
                              updateItem(item.key, { customPart: value as StrengthBodyPart })
                            }
                            options={partOptions}
                            ariaLabel={t('add.exerciseBodyPart')}
                          />
                        </Field>
                      </div>
                    )}

                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <Field label={t('plans.sets')}>
                        <TextInput
                          inputMode="numeric"
                          value={item.sets}
                          onChange={(event) => updateItem(item.key, { sets: event.target.value })}
                        />
                      </Field>
                      <Field label={t('plans.amount')}>
                        <div className="flex gap-1">
                          <TextInput
                            inputMode="decimal"
                            value={item.amount}
                            onChange={(event) =>
                              updateItem(item.key, { amount: event.target.value })
                            }
                          />
                          <Select
                            value={item.measure}
                            onChange={(value) =>
                              updateItem(item.key, { measure: value as PlanItem['measure'] })
                            }
                            options={measureOptions}
                            size="sm"
                            ariaLabel={t('plans.unit')}
                            wrapperClassName="w-[74px] shrink-0"
                          />
                        </div>
                      </Field>
                      <Field label={t('plans.weight')} optional optionalLabel={t('common.optional')}>
                        <TextInput
                          inputMode="decimal"
                          value={item.weight}
                          onChange={(event) => updateItem(item.key, { weight: event.target.value })}
                        />
                      </Field>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {error && <p className="text-[11.5px] text-danger">{error}</p>}
      </div>
    </Sheet>
  );
}
