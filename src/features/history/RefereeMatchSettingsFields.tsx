import { useTranslation } from 'react-i18next';
import { refereeHalfMinutesText } from '@/core/refereeEvents/calc';
import { REFEREE_EVENT_FORMATS } from '@/core/refereeEvents/types';
import type { RefereeEventFees, RefereeEventFormat, RefereeMatchDefaults } from '@/core/refereeEvents/types';
import { Chip } from '@/shared/components/Chip';
import { Field, TextInput } from '@/shared/components/Field';

type FeeKey = keyof RefereeEventFees;
const FEE_KEYS = ['single', 'main', 'assistant', 'fourth'] as const;
const STANDARD_FEE_KEYS = ['main', 'assistant', 'fourth'] as const;

export interface MatchSettingsInput {
  format: RefereeEventFormat | '';
  firstHalf: string;
  secondHalf: string;
  fees: Record<FeeKey, string>;
}

export function matchSettingsInput(settings?: Partial<RefereeMatchDefaults>): MatchSettingsInput {
  return {
    format: settings?.format ?? '',
    firstHalf: refereeHalfMinutesText(settings?.matchFirstHalfSec),
    secondHalf: refereeHalfMinutesText(settings?.matchSecondHalfSec),
    fees: {
      single: settings?.fees?.single?.toString() ?? '',
      main: settings?.fees?.main?.toString() ?? '',
      assistant: settings?.fees?.assistant?.toString() ?? '',
      fourth: settings?.fees?.fourth?.toString() ?? '',
    },
  };
}

function activeFeeKeys(format: RefereeEventFormat): readonly FeeKey[] {
  return format === '5v5' ? ['single'] : STANDARD_FEE_KEYS;
}

export function parseMatchSettingsInput(input: MatchSettingsInput, effectiveFormat: RefereeEventFormat) {
  const fees: RefereeEventFees = {};
  let error: 'errorFee' | 'errorHalfDuration' | undefined;
  for (const key of FEE_KEYS) {
    const raw = input.fees[key].trim();
    if (!raw) continue;
    const value = Number(raw);
    if (Number.isFinite(value) && value >= 0) fees[key] = value;
    else if (activeFeeKeys(effectiveFormat).includes(key)) error = 'errorFee';
  }
  const readSeconds = (raw: string) => {
    if (!raw.trim()) return undefined;
    const minutes = Number(raw);
    const seconds = Math.round(minutes * 60);
    if (minutes >= 0 && Number.isSafeInteger(seconds)) return seconds;
    error = 'errorHalfDuration';
    return undefined;
  };
  const firstHalf = readSeconds(input.firstHalf);
  const secondHalf = readSeconds(input.secondHalf);
  const settings: Partial<RefereeMatchDefaults> = {
    ...(input.format ? { format: input.format } : {}),
    ...(Object.keys(fees).length ? { fees } : {}),
    ...(firstHalf != null ? { matchFirstHalfSec: firstHalf } : {}),
    ...(secondHalf != null ? { matchSecondHalfSec: secondHalf } : {}),
  };
  return { settings, error };
}

export function RefereeMatchSettingsFields({
  value,
  onChange,
  inherited,
}: {
  value: MatchSettingsInput;
  onChange: (value: MatchSettingsInput) => void;
  inherited?: RefereeMatchDefaults;
}) {
  const { t } = useTranslation();
  const format = value.format || inherited?.format || '11v11';
  return (
    <div className="space-y-3">
      <div>
        <span className="field-label">{t('refereeEvents.format')}</span>
        <div className="flex flex-wrap gap-1.5">
          {inherited && (
            <Chip active={!value.format} onClick={() => onChange({ ...value, format: '' })}>
              {t('refereeEvents.inheritFormat', { format: t(`refereeEvents.formats.${inherited.format}`) })}
            </Chip>
          )}
          {REFEREE_EVENT_FORMATS.map((item) => (
            <Chip key={item} active={value.format === item} onClick={() => onChange({ ...value, format: item })}>
              {t(`refereeEvents.formats.${item}`)}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <span className="field-label">{t('refereeEvents.defaultMatchTime')}</span>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('add.firstHalf')}>
            <TextInput
              value={value.firstHalf}
              onChange={(e) => onChange({ ...value, firstHalf: e.target.value })}
              inputMode="decimal"
              placeholder={refereeHalfMinutesText(inherited?.matchFirstHalfSec) || '—'}
            />
          </Field>
          <Field label={t('add.secondHalf')}>
            <TextInput
              value={value.secondHalf}
              onChange={(e) => onChange({ ...value, secondHalf: e.target.value })}
              inputMode="decimal"
              placeholder={refereeHalfMinutesText(inherited?.matchSecondHalfSec) || '—'}
            />
          </Field>
        </div>
      </div>

      <div>
        <span className="field-label">{t('refereeEvents.feeSection')}</span>
        {!inherited && (
          <p className="mb-2 text-[11px] text-text-3">
            {t(format === '5v5' ? 'refereeEvents.fee5v5Hint' : 'refereeEvents.feeStandardHint')}
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-3">
          {activeFeeKeys(format).map((key) => (
            <Field key={key} label={t(`refereeEvents.fees.${key}`)}>
              <TextInput
                value={value.fees[key]}
                onChange={(e) => onChange({ ...value, fees: { ...value.fees, [key]: e.target.value } })}
                inputMode="decimal"
                placeholder={inherited?.fees[key]?.toString() ?? '—'}
              />
            </Field>
          ))}
        </div>
      </div>
    </div>
  );
}
