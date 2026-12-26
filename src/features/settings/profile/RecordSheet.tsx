import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import type { AthleteProfile, ManualRecord, RecordMetric, SportType } from '@/core/models/profile';
import { raceTypesForSport } from '@/core/models/raceTypes';
import { slugifyMetricKey } from '@/core/profile/normalize';
import {
  hasErrors,
  parseDurationInput,
  todayKey,
  validateManualRecord,
  type RecordErrors,
} from '@/core/profile/validation';
import { formatDuration } from '@/core/utils/format';
import { Chip } from '@/shared/components/Chip';
import { Field, TextInput } from '@/shared/components/Field';
import { DatePicker } from '@/shared/components/DatePicker';
import { Sheet } from '@/shared/components/Sheet';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { sportColorVar } from '@/shared/components/SportIcon';

const SPORTS: SportType[] = ['running', 'strength'];

interface RecordSheetProps {
  open: boolean;
  profile: AthleteProfile;
  record?: ManualRecord;
  onClose: () => void;
  onSave: (record: ManualRecord) => void;
  onDelete?: (id: string) => void;
}

function metricFor(sport: SportType): RecordMetric {
  return sport === 'running' ? 'time' : 'weight';
}

function editableSport(sport: SportType | undefined): SportType {
  return sport === 'strength' ? 'strength' : 'running';
}

export function RecordSheet({
  open,
  profile,
  record,
  onClose,
  onSave,
  onDelete,
}: RecordSheetProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'zh';
  const [sport, setSport] = useState<SportType>('running');
  const [raceType, setRaceType] = useState('');
  const [label, setLabel] = useState('');
  const [valueText, setValueText] = useState('');
  const [detail, setDetail] = useState('');
  const [achievedOn, setAchievedOn] = useState(todayKey());
  const [eventName, setEventName] = useState('');
  const [errors, setErrors] = useState<RecordErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const raceTypes = useMemo(() => raceTypesForSport(sport), [sport]);
  const atLimit = !record && (profile.manualRecords?.length ?? 0) >= 20;

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (record) {
      const nextSport = editableSport(record.sport);
      setSport(nextSport);
      setRaceType(nextSport === 'running' ? record.metricKey : '');
      setLabel(record.label);
      setValueText(
        record.metric === 'time'
          ? formatDuration(record.value)
          : String(record.value),
      );
      setDetail(record.detail ?? '');
      setAchievedOn(record.achievedOn);
      setEventName(record.eventName ?? '');
      return;
    }
    const nextSport = editableSport(profile.primarySport);
    const options = raceTypesForSport(nextSport);
    setSport(nextSport);
    setRaceType(options[0]?.key ?? '');
    setLabel(options[0] ? (language === 'en' ? options[0].labelEn : options[0].labelZh) : '');
    setValueText('');
    setDetail('');
    setAchievedOn(todayKey());
    setEventName('');
  }, [open, record, profile.primarySport, language]);

  const changeSport = (next: SportType) => {
    const options = raceTypesForSport(next);
    setSport(next);
    setRaceType(options[0]?.key ?? '');
    setLabel(options[0] ? (language === 'en' ? options[0].labelEn : options[0].labelZh) : '');
    setValueText('');
    setDetail('');
  };

  const changeRaceType = (key: string) => {
    setRaceType(key);
    const option = raceTypes.find((type) => type.key === key);
    if (option) setLabel(language === 'en' ? option.labelEn : option.labelZh);
  };

  const selectedRace = raceTypes.find((type) => type.key === raceType);
  const displayLabel =
    sport === 'running'
      ? selectedRace
        ? language === 'en'
          ? selectedRace.labelEn
          : selectedRace.labelZh
        : label
      : label;

  const metricKey =
    sport === 'running' ? raceType : `custom:${slugifyMetricKey(label)}`;

  const duplicate = (profile.manualRecords ?? []).some(
    (entry) =>
      entry.id !== record?.id &&
      entry.sport === sport &&
      entry.metricKey === metricKey,
  );

  const submit = () => {
    if (atLimit) {
      setErrors({ label: 'profile.errors.recordLimit' });
      return;
    }
    const metric = metricFor(sport);
    const parsed = metric === 'time' ? parseDurationInput(valueText) : Number(valueText);
    const candidate: ManualRecord = {
      id: record?.id ?? uuidv4(),
      sport,
      metricKey,
      label: displayLabel.trim(),
      metric,
      value: parsed == null || !Number.isFinite(parsed) ? 0 : parsed,
      detail: sport === 'strength' ? detail.trim() || undefined : undefined,
      achievedOn,
      eventName: sport === 'running' ? eventName.trim() || undefined : undefined,
      createdAt: record?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const nextErrors = validateManualRecord(candidate, todayKey());
    if (!metricKey && sport === 'running') {
      nextErrors.label = 'profile.errors.recordLabelRequired';
    }
    if (hasErrors(nextErrors)) {
      setErrors(nextErrors);
      return;
    }
    onSave(candidate);
    onClose();
  };

  const footer = (
    <div className="flex items-center justify-between gap-2">
      <div>
        {record && onDelete && (
          <button
            type="button"
            className="btn-danger h-8"
            onClick={() => setConfirmDelete(true)}
          >
            {t('profile.recordDelete')}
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
        title={record ? t('profile.editRecord') : t('profile.addManualRecord')}
        footer={footer}
      >
      <div className="flex flex-col gap-3.5">
        {atLimit && (
          <p className="rounded-[2px] border border-border-soft bg-surface-2 px-2.5 py-2 text-[11.5px] text-text-2">
            {t('profile.errors.recordLimit')}
          </p>
        )}
        {duplicate && (
          <p className="rounded-[2px] border border-border-soft bg-surface-2 px-2.5 py-2 text-[11.5px] text-text-2">
            {t('profile.recordReplace')}
          </p>
        )}

        <div>
          <span className="field-label">{t('profile.recordSport')}</span>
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

        {sport === 'running' ? (
          <>
            <div>
              <span className="field-label">{t('profile.recordEvent')}</span>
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

            <Field label={t('profile.recordValue')} hint={t('profile.timeInputHint')}>
              <TextInput
                inputMode="numeric"
                value={valueText}
                onChange={(event) => setValueText(event.target.value)}
                placeholder="43:20"
              />
              {errors.value && (
                <p role="alert" className="mt-1 text-[11px] text-danger">
                  {t(errors.value)}
                </p>
              )}
            </Field>

            <Field label={t('profile.recordEventName')}>
              <TextInput
                value={eventName}
                onChange={(event) => setEventName(event.target.value)}
                maxLength={40}
                placeholder={t('profile.recordEventNamePlaceholder')}
              />
            </Field>
          </>
        ) : (
          <>
            <Field label={t('profile.recordEvent')}>
              <TextInput
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder={t('profile.recordEventPlaceholder')}
                maxLength={24}
              />
              {errors.label && (
                <p role="alert" className="mt-1 text-[11px] text-danger">
                  {t(errors.label)}
                </p>
              )}
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t('profile.recordValue')}>
                <TextInput
                  type="number"
                  min={0}
                  step="0.5"
                  value={valueText}
                  onChange={(event) => setValueText(event.target.value)}
                />
                {errors.value && (
                  <p role="alert" className="mt-1 text-[11px] text-danger">
                    {t(errors.value)}
                  </p>
                )}
              </Field>
              <Field label={t('profile.recordDetail')}>
                <TextInput
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                  placeholder="3×5"
                  maxLength={20}
                />
              </Field>
            </div>
          </>
        )}

        <Field label={t('profile.recordDate')}>
          <DatePicker
            value={achievedOn}
            onChange={setAchievedOn}
            max={todayKey()}
            ariaLabel={t('profile.recordDate')}
          />
          {errors.achievedOn && (
            <p role="alert" className="mt-1 text-[11px] text-danger">
              {t(errors.achievedOn)}
            </p>
          )}
        </Field>
      </div>
      </Sheet>
      <ConfirmDialog
        open={confirmDelete}
        title={t('profile.recordDeleteTitle')}
        description={t('profile.recordDeleteDesc')}
        confirmLabel={t('common.delete')}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (record && onDelete) onDelete(record.id);
          setConfirmDelete(false);
          onClose();
        }}
      />
    </>
  );
}
