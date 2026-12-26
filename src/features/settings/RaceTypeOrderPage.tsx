import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import type { SportType } from '@/core/models';
import { loadProfile } from '@/core/profile/store';
import {
  RACE_TYPE_ORDER_SPORTS,
  raceTypeOptionsFor,
  resetRaceTypeOrder,
  saveRaceTypeOrder,
} from '@/core/raceTypes/store';
import { PageHeader } from '@/shared/components/PageHeader';
import { SegmentedControl } from '@/shared/components/SegmentedControl';

export function RaceTypeOrderPage({ onBack }: { onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const [sport, setSport] = useState<SportType>(() => {
    const primary = loadProfile().primarySport;
    return primary && RACE_TYPE_ORDER_SPORTS.includes(primary) ? primary : 'running';
  });
  const [tick, setTick] = useState(0);
  const [resetDone, setResetDone] = useState(false);

  const options = useMemo(() => raceTypeOptionsFor(sport), [sport, tick]);

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= options.length) return;
    const keys = options.map((option) => option.key);
    [keys[index], keys[target]] = [keys[target], keys[index]];
    saveRaceTypeOrder(sport, keys);
    setResetDone(false);
    setTick((value) => value + 1);
  };

  const reset = () => {
    resetRaceTypeOrder();
    setResetDone(true);
    setTick((value) => value + 1);
  };

  return (
    <div className="pb-6">
      <PageHeader
        title={t('settings.raceTypeOrder')}
        description={t('settings.raceTypeOrderPageDesc')}
        back
        onBack={onBack}
      />

      <div className="mb-3">
        <SegmentedControl<SportType>
          ariaLabel={t('add.sport')}
          value={sport}
          onChange={(value) => {
            setSport(value);
            setResetDone(false);
          }}
          options={RACE_TYPE_ORDER_SPORTS.map((item) => ({
            value: item,
            label: t(`sports.${item}`),
          }))}
        />
      </div>

      <p className="mb-2 px-1 text-[11px] text-text-3">{t('settings.raceTypeOrderHint')}</p>

      <div className="panel divide-y divide-border-soft px-3.5">
        {options.map((option, index) => {
          const label = i18n.language === 'zh' ? option.labelZh : option.labelEn;
          return (
            <div key={option.key} className="flex min-h-[48px] items-center gap-2 py-2">
              <span className="w-5 shrink-0 text-center text-[11px] text-text-3 num">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium text-text">{label}</span>
                {option.useCount > 0 && (
                  <span className="mt-0.5 block text-[11px] text-text-3">
                    {t('settings.raceTypeUsedCount', { count: option.useCount })}
                  </span>
                )}
              </span>
              <button
                type="button"
                aria-label={`${t('settings.moveUp')} ${label}`}
                title={t('settings.moveUp')}
                disabled={index === 0}
                onClick={() => move(index, -1)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronUp size={14} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                aria-label={`${t('settings.moveDown')} ${label}`}
                title={t('settings.moveDown')}
                disabled={index === options.length - 1}
                onClick={() => move(index, 1)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronDown size={14} strokeWidth={1.8} />
              </button>
            </div>
          );
        })}

        <div className="flex min-h-[48px] items-center justify-between gap-3 py-2">
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] font-medium text-text">
              {t('settings.resetOrder')}
            </span>
            <span className="mt-0.5 block text-[11px] text-text-3">
              {t('settings.resetOrderDesc')}
            </span>
          </span>
          <button
            type="button"
            className="btn-secondary h-7 shrink-0 px-2 text-[11.5px]"
            onClick={reset}
            disabled={resetDone}
          >
            <RotateCcw size={12} strokeWidth={1.8} />
            {resetDone ? t('settings.orderResetDone') : t('common.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
