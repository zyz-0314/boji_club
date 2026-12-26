import { useTranslation } from 'react-i18next';
import type { Split, SportType } from '@/core/models';
import { formatDistance, formatDuration, formatPace } from '@/core/utils/format';

interface SplitsPanelProps {
  splits: Split[];
  sport: SportType;
}

export function SplitsPanel({ splits, sport }: SplitsPanelProps) {
  const { t } = useTranslation();
  if (splits.length === 0) return null;
  const showSpeed = sport === 'hiking';

  return (
    <section className="panel mb-3">
      <div className="block-head">
        <h2 className="block-title">{t('add.splits')}</h2>
        <span className="block-meta">{t('activity.splitCount', { count: splits.length })}</span>
      </div>
      <div className="overflow-x-auto px-4 py-2">
        <table className="w-full min-w-[360px] border-collapse text-[11.5px]">
          <thead>
            <tr className="border-b border-border-soft text-left text-[11px] text-text-3">
              <th className="w-10 py-1.5 pr-2 font-medium">{t('add.splitIndex')}</th>
              <th className="py-1.5 pr-2 text-right font-medium">{t('add.splitDistance')}</th>
              <th className="py-1.5 pr-2 text-right font-medium">{t('add.splitTime')}</th>
              <th className="py-1.5 pr-2 text-right font-medium">
                {showSpeed ? t('add.splitSpeed') : t('add.splitPace')}
              </th>
              <th className="py-1.5 text-right font-medium">{t('add.splitHr')}</th>
            </tr>
          </thead>
          <tbody>
            {splits.map((split) => {
              const pace =
                split.avgPaceSecPerKm ??
                (split.distanceM > 0 && split.durationSec > 0
                  ? Math.round(split.durationSec / (split.distanceM / 1000))
                  : undefined);
              const speedKmh =
                split.distanceM > 0 && split.durationSec > 0
                  ? (split.distanceM / 1000) / (split.durationSec / 3600)
                  : undefined;
              return (
                <tr key={split.index} className="border-b border-border-soft last:border-0">
                  <td className="py-1.5 pr-2 text-text-3 num">{split.index}</td>
                  <td className="py-1.5 pr-2 text-right text-text-2 num">
                    {split.distanceM > 0 ? formatDistance(split.distanceM) : '—'}
                  </td>
                  <td className="py-1.5 pr-2 text-right text-text-2 num">
                    {split.durationSec > 0 ? formatDuration(split.durationSec) : '—'}
                  </td>
                  <td className="py-1.5 pr-2 text-right text-text-2 num">
                    {showSpeed
                      ? speedKmh != null
                        ? `${speedKmh.toFixed(1)} km/h`
                        : '—'
                      : pace != null
                        ? formatPace(pace)
                        : '—'}
                  </td>
                  <td className="py-1.5 text-right text-text-2 num">
                    {split.avgHr != null ? split.avgHr : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
