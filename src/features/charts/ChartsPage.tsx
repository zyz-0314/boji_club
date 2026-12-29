import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import { ChevronDown } from 'lucide-react';
import { allActivities } from '@/core/dev/savedActivities';
import type { SportType } from '@/core/models';
import { loadProfile } from '@/core/profile/store';
import { derivePersonalRecords, recordDisplayLabel } from '@/core/records/personalRecords';
import { formatCompactDate, formatRecordValue } from '@/core/records/format';
import { useUiStore } from '@/core/theme/theme';
import { cn } from '@/shared/cn';
import { PageHeader } from '@/shared/components/PageHeader';
import { SegmentedControl } from '@/shared/components/SegmentedControl';
import { sportColorVar } from '@/shared/components/SportIcon';
import { MuscleHeatmapCard } from './MuscleHeatmap';

type Range = '4w' | '12w' | 'year' | 'all';

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function weekKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function weekLabel(date: Date): string {
  return `${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;
}

function ChartCard({
  title,
  description,
  summary,
  children,
}: {
  title: string;
  description?: string;
  summary?: string;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <section className="panel">
      <div className={cn('block-head', collapsed && 'border-b-0')}>
        <div className="min-w-0 flex-1">
          <h2 className="block-title min-w-0">
            <button
              type="button"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
              className="touch-target -my-2.5 flex w-full items-center justify-between gap-2 py-0.5 text-left transition-colors hover:text-accent-text"
            >
              <span className="truncate">{title}</span>
              <ChevronDown
                size={14}
                strokeWidth={1.8}
                className={cn(
                  'shrink-0 text-text-3 transition-transform duration-150 ease-standard',
                  collapsed && '-rotate-90',
                )}
              />
            </button>
          </h2>
          {description && <p className="mt-0.5 text-[11px] text-text-3">{description}</p>}
        </div>
      </div>
      {!collapsed && <div className="px-3 py-3">{children}</div>}
      {!collapsed && summary && (
        <p className="border-t border-border-soft px-4 py-2 text-[11px] text-text-2">{summary}</p>
      )}
    </section>
  );
}

export function ChartsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const theme = useUiStore((s) => s.theme);
  const [range, setRange] = useState<Range>('12w');
  const language = i18n.language === 'en' ? 'en' : 'zh';
  const profile = useMemo(() => loadProfile(), []);
  const activities = useMemo(() => allActivities(), []);
  const personalRecords = useMemo(
    () =>
      derivePersonalRecords(activities, profile)
        .filter((record) => !record.hidden)
        .slice(0, 5),
    [activities, profile],
  );

  const charts = useMemo(() => {
    const accent = cssVar('--accent-text') || '#005a9e';
    const text = cssVar('--text') || '#1f1f1f';
    const text2 = cssVar('--text-2') || '#5c5c5c';
    const text3 = cssVar('--text-3') || '#6e6e6e';
    const border = cssVar('--border-soft') || '#e5e5e5';
    const surface = cssVar('--surface-raised') || '#ffffff';

    const tooltip = {
      backgroundColor: surface,
      borderColor: border,
      borderWidth: 1,
      padding: [6, 8],
      textStyle: { color: text2, fontSize: 11 },
    };

    const windowWeeks =
      range === '4w'
        ? 4
        : range === '12w'
          ? 12
          : range === 'year'
            ? Math.ceil(
                (Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) /
                  86400000 /
                  7,
              ) + 1
            : 52;
    const currentWeek = startOfWeek(new Date());
    const weeks = Array.from({ length: windowWeeks }, (_, index) => {
      const start = new Date(currentWeek);
      start.setDate(start.getDate() - (windowWeeks - 1 - index) * 7);
      return start;
    });
    const windowKeys = new Set(weeks.map(weekKey));

    const weeklyDistance = new Map<string, number>();
    const runTotals = new Map<
      string,
      { distanceM: number; durationSec: number; hrSum: number; hrCount: number }
    >();
    for (const activity of activities) {
      const key = weekKey(startOfWeek(new Date(activity.startAt)));
      if (!windowKeys.has(key)) continue;
      if (activity.distanceM) {
        weeklyDistance.set(key, (weeklyDistance.get(key) ?? 0) + activity.distanceM);
      }
      if (activity.sport === 'running') {
        const totals =
          runTotals.get(key) ?? { distanceM: 0, durationSec: 0, hrSum: 0, hrCount: 0 };
        totals.distanceM += activity.distanceM ?? 0;
        totals.durationSec += activity.durationSec;
        if (activity.metrics.avgHr != null) {
          totals.hrSum += activity.metrics.avgHr;
          totals.hrCount += 1;
        }
        runTotals.set(key, totals);
      }
    }

    const weekly = weeks.map((week) => ({
      week: weekLabel(week),
      distanceKm: Math.round((weeklyDistance.get(weekKey(week)) ?? 0) / 100) / 10,
    }));
    const weeklyTotal = Math.round(weekly.reduce((sum, w) => sum + w.distanceKm, 0) * 10) / 10;

    const volumeOption = {
      animation: false,
      grid: { left: 30, right: 8, top: 12, bottom: 24 },
      tooltip: { trigger: 'axis', ...tooltip },
      xAxis: {
        type: 'category',
        data: weekly.map((w) => w.week),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: text3, fontSize: 11, interval: 'auto' },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: border, width: 1 } },
        axisLabel: { color: text3, fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          data: weekly.map((w) => w.distanceKm),
          itemStyle: { color: accent, borderRadius: [2, 2, 0, 0] },
          barMaxWidth: 24,
        },
      ],
    };

    const trend = weeks.flatMap((week) => {
      const totals = runTotals.get(weekKey(week));
      if (!totals || totals.distanceM <= 0 || totals.durationSec <= 0) return [];
      return [
        {
          week: weekLabel(week),
          pace: Math.round(totals.durationSec / (totals.distanceM / 1000)),
          hr: totals.hrCount > 0 ? Math.round(totals.hrSum / totals.hrCount) : null,
        },
      ];
    });
    const paces = trend.map((point) => point.pace);
    const paceMin = paces.length ? Math.floor((Math.min(...paces) - 15) / 30) * 30 : 0;
    const paceMax = paces.length ? Math.ceil((Math.max(...paces) + 15) / 30) * 30 : 0;
    const paceOption = {
      animation: false,
      grid: { left: 42, right: 30, top: 10, bottom: 22 },
      tooltip: { trigger: 'axis', ...tooltip },
      xAxis: {
        type: 'category',
        data: trend.map((d) => d.week),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: text3, fontSize: 11, interval: 'auto' },
      },
      yAxis: [
        {
          type: 'value',
          inverse: true,
          min: paceMin,
          max: paceMax,
          splitLine: { lineStyle: { color: border, width: 1 } },
          axisLabel: {
            color: text3,
            fontSize: 11,
            formatter: (v: number) =>
              `${Math.floor(v / 60)}'${String(Math.round(v % 60)).padStart(2, '0')}"`,
          },
        },
        {
          type: 'value',
          min: 120,
          max: 180,
          splitLine: { show: false },
          axisLabel: { color: text3, fontSize: 11 },
        },
      ],
      series: [
        {
          name: t('charts.paceHrTrend'),
          type: 'line',
          data: trend.map((d) => d.pace),
          showSymbol: true,
          symbolSize: 4,
          lineStyle: { width: 1.5, color: accent },
          itemStyle: { color: accent },
          smooth: false,
        },
        {
          name: t('activity.avgHr'),
          type: 'line',
          yAxisIndex: 1,
          data: trend.map((d) => d.hr),
          showSymbol: true,
          symbolSize: 4,
          lineStyle: { width: 1.5, color: text3 },
          itemStyle: { color: text3 },
          smooth: false,
        },
      ],
    };

    const sportCounts = new Map<SportType, number>();
    for (const activity of activities) {
      sportCounts.set(activity.sport, (sportCounts.get(activity.sport) ?? 0) + 1);
    }
    const distribution = [...sportCounts.entries()]
      .map(([sport, value]) => ({ sport, value }))
      .sort((a, b) => b.value - a.value);
    const total = distribution.reduce((sum, entry) => sum + entry.value, 0);
    const distributionOption = {
      animation: false,
      tooltip: { trigger: 'item', ...tooltip },
      series: [
        {
          type: 'pie',
          radius: ['60%', '80%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          label: { show: false },
          labelLine: { show: false },
          data: distribution.map((entry) => ({
            name: t(`sports.${entry.sport}`),
            value: entry.value,
            itemStyle: {
              color: cssVar(sportColorVar(entry.sport)) || text2,
            },
          })),
        },
      ],
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: '43%',
          style: {
            text: String(total),
            fill: text,
            fontSize: 22,
            fontWeight: 600,
            fontFamily: "'Segoe UI Variable Text', 'Segoe UI', sans-serif",
          },
        },
      ],
    };

    return {
      volumeOption,
      paceOption,
      distributionOption,
      weeklyTotal,
      weekly,
      trend,
      distribution,
    };
  }, [activities, range, theme, i18n.language, t]);

  const rangeControl = (
    <SegmentedControl
      ariaLabel={t('history.filterTime')}
      value={range}
      onChange={setRange}
      options={[
        { value: '4w', label: t('charts.range4w') },
        { value: '12w', label: t('charts.range12w') },
        { value: 'year', label: t('charts.rangeYear') },
        { value: 'all', label: t('charts.rangeAll') },
      ]}
    />
  );

  return (
    <div>
      <PageHeader
        title={t('charts.title')}
        actions={<div className="hidden sm:block">{rangeControl}</div>}
      />
      <div className="-mt-3 mb-4 overflow-x-auto no-scrollbar sm:hidden">{rangeControl}</div>

      <div className="flex flex-col gap-3">
        <ChartCard
          title={t('charts.weeklyVolume')}
          description={t('charts.weeklyVolumeDesc')}
          summary={
            charts.weeklyTotal > 0
              ? t('charts.summary', {
                  range:
                    range === '4w'
                      ? t('charts.range4w')
                      : range === '12w'
                        ? t('charts.range12w')
                        : range === 'year'
                          ? t('charts.rangeYear')
                          : t('charts.rangeAll'),
                  distance: `${charts.weeklyTotal} km`,
                })
              : undefined
          }
        >
          {charts.weeklyTotal > 0 ? (
            <ReactECharts
              option={charts.volumeOption}
              style={{ height: 240 }}
              opts={{ renderer: 'canvas' }}
            />
          ) : (
            <p className="flex h-[240px] items-center justify-center text-[12px] text-text-3">
              {t('charts.empty')}
            </p>
          )}
        </ChartCard>

        <MuscleHeatmapCard activities={activities} />

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <ChartCard title={t('charts.paceHrTrend')} description={t('charts.paceHrTrendDesc')}>
            {charts.trend.length > 0 ? (
              <>
                <div className="mb-1 flex items-center gap-3.5 text-[11px] text-text-3">
                  <span className="flex items-center gap-1.5">
                    <span className="h-[2px] w-3.5 rounded bg-accent-text" />
                    {t('activity.pace')}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-[2px] w-3.5 rounded bg-text-3" />
                    {t('activity.avgHr')}
                  </span>
                </div>
                <ReactECharts
                  option={charts.paceOption}
                  style={{ height: 240 }}
                  opts={{ renderer: 'canvas' }}
                />
              </>
            ) : (
              <p className="flex h-[240px] items-center justify-center text-[12px] text-text-3">
                {t('charts.empty')}
              </p>
            )}
          </ChartCard>

          <ChartCard title={t('charts.sportDistribution')} description={t('charts.sportDistributionDesc')}>
            {charts.distribution.length > 0 ? (
              <>
                <ReactECharts
                  option={charts.distributionOption}
                  style={{ height: 240 }}
                  opts={{ renderer: 'canvas' }}
                />
                <div className="mt-1 flex flex-wrap justify-center gap-3 text-[11px] text-text-2">
                  {charts.distribution.map((entry) => (
                    <span key={entry.sport} className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-sm"
                        style={{ backgroundColor: `var(${sportColorVar(entry.sport)})` }}
                      />
                      {t(`sports.${entry.sport}`)}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <p className="flex h-[240px] items-center justify-center text-[12px] text-text-3">
                {t('charts.empty')}
              </p>
            )}
          </ChartCard>

          <div className="lg:col-span-2">
          <ChartCard title={t('charts.personalRecords')} description={t('charts.personalRecordsDesc')}>
          <ul className="divide-y divide-border-soft">
            {personalRecords.map((record) => {
              const { value, unit } = formatRecordValue(record, t);
              const label = recordDisplayLabel(record, language);
              const date = formatCompactDate(record.achievedOn);
              const content = (
                <>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[11.5px] text-text-3">{label}</span>
                    {record.source === 'manual' && (
                      <span className="tag shrink-0 text-[11px]">{t('profile.recordManual')}</span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-baseline gap-2">
                    <span className="text-[18px] font-semibold tracking-[-0.01em] text-text num">
                      {value}
                    </span>
                    {unit && <span className="text-[11px] text-text-3">{unit}</span>}
                    <span className="text-[11px] text-text-3 num">{date}</span>
                  </span>
                </>
              );
              return (
                <li key={record.key}>
                  {record.source === 'race' && record.activityId ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/race/${record.activityId}`)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-surface-hover"
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="flex items-center justify-between gap-3 py-2.5">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {personalRecords.length === 0 && (
            <p className="border-t border-border-soft pt-2 text-[11px] text-text-3">
              {t('charts.noRecords')}{' '}
              <Link to="/settings/profile" className="text-text-2 underline-offset-2 hover:underline">
                {t('charts.addManualRecord')}
              </Link>
            </p>
          )}
        </ChartCard>
          </div>
        </div>
      </div>
    </div>
  );
}
