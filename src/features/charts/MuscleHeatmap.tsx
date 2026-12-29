import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Activity } from '@/core/models';
import { cn } from '@/shared/cn';
import {
  muscleLevel,
  summarizeMuscleLoad,
  type MuscleGroupKey,
  type MuscleLoad,
} from '@/core/gym/muscleLoad';
import { SegmentedControl } from '@/shared/components/SegmentedControl';

type PeriodMode = 'week' | 'month';
type FigureView = 'front' | 'back';

function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function periodFor(mode: PeriodMode, offset: number): { start: Date; end: Date } {
  const now = new Date();
  if (mode === 'week') {
    const start = startOfWeek(now);
    start.setDate(start.getDate() + offset * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start, end };
  }
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 1);
  return { start, end };
}

interface LabelSpec {
  group: MuscleGroupKey;
  side: 'left' | 'right';
  y: number;
  ax: number;
  ay: number;
}

const FRONT_LABELS: LabelSpec[] = [
  { group: 'shoulders', side: 'left', y: 88, ax: 147, ay: 86 },
  { group: 'chest', side: 'left', y: 120, ax: 166, ay: 110 },
  { group: 'core', side: 'left', y: 162, ax: 176, ay: 155 },
  { group: 'quads', side: 'left', y: 282, ax: 160, ay: 280 },
  { group: 'biceps', side: 'right', y: 116, ax: 219, ay: 128 },
  { group: 'forearms', side: 'right', y: 196, ax: 230, ay: 196 },
  { group: 'adductors', side: 'right', y: 298, ax: 184, ay: 292 },
];

const BACK_LABELS: LabelSpec[] = [
  { group: 'back', side: 'left', y: 96, ax: 170, ay: 98 },
  { group: 'triceps', side: 'left', y: 132, ax: 141, ay: 128 },
  { group: 'glutes', side: 'left', y: 228, ax: 168, ay: 222 },
  { group: 'hamstrings', side: 'left', y: 286, ax: 160, ay: 280 },
  { group: 'shoulders', side: 'right', y: 88, ax: 213, ay: 86 },
  { group: 'forearms', side: 'right', y: 196, ax: 230, ay: 196 },
  { group: 'adductors', side: 'right', y: 228, ax: 208, ay: 216 },
  { group: 'calves', side: 'right', y: 378, ax: 203, ay: 378 },
];

function BodyBase() {
  const limbs: { d: string; width: number }[] = [
    { d: 'M148,90 L134,160', width: 16 },
    { d: 'M212,90 L226,160', width: 16 },
    { d: 'M134,160 L126,232', width: 12 },
    { d: 'M226,160 L234,232', width: 12 },
    { d: 'M160,232 L156,320', width: 30 },
    { d: 'M200,232 L204,320', width: 30 },
    { d: 'M156,320 L153,414', width: 18 },
    { d: 'M204,320 L207,414', width: 18 },
  ];
  return (
    <g>
      <g stroke="var(--border)" fill="none" strokeLinecap="round" aria-hidden>
        {limbs.map((limb) => (
          <path key={limb.d} d={limb.d} strokeWidth={limb.width + 2} />
        ))}
      </g>
      <ellipse cx={180} cy={40} rx={14} ry={18} fill="var(--surface-2)" stroke="var(--border)" />
      <path
        d="M171,56 L171,72 L189,72 L189,56 Z"
        fill="var(--surface-2)"
        stroke="var(--border)"
      />
      <path
        d="M146,78 C138,80 136,92 138,106 C140,126 146,142 145,160 C144,180 140,196 144,210 C147,224 158,234 168,240 L192,240 C202,234 213,224 216,210 C220,196 216,180 215,160 C214,142 220,126 222,106 C224,92 222,80 214,78 C196,72 164,72 146,78 Z"
        fill="var(--surface-2)"
        stroke="var(--border)"
      />
      <g stroke="var(--surface-2)" fill="none" strokeLinecap="round">
        {limbs.map((limb) => (
          <path key={limb.d} d={limb.d} strokeWidth={limb.width} />
        ))}
      </g>
      <ellipse cx={124} cy={240} rx={5} ry={7.5} fill="var(--surface-2)" stroke="var(--border)" />
      <ellipse cx={236} cy={240} rx={5} ry={7.5} fill="var(--surface-2)" stroke="var(--border)" />
      <ellipse cx={151} cy={420} rx={12} ry={5.5} fill="var(--surface-2)" stroke="var(--border)" />
      <ellipse cx={209} cy={420} rx={12} ry={5.5} fill="var(--surface-2)" stroke="var(--border)" />
    </g>
  );
}

const LEVEL_FILL = [0.16, 0.32, 0.5, 0.7, 0.9];

function muscleFill(group: MuscleGroupKey, load: MuscleLoad, mode: PeriodMode): string {
  const level = muscleLevel(load.sets[group], mode);
  return level === 0
    ? 'var(--surface-2)'
    : `rgb(var(--sport-strength-rgb) / ${LEVEL_FILL[level - 1]})`;
}

function regionTitle(
  group: MuscleGroupKey,
  load: MuscleLoad,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const base = `${t(`muscleGroups.${group}`)} · ${t('charts.muscleSets', {
    count: load.sets[group],
  })}`;
  const names = load.exercises[group];
  return names.length > 0 ? `${base} · ${names.slice(0, 4).join(' / ')}` : base;
}

function FrontRegions({ load, mode, t }: { load: MuscleLoad; mode: PeriodMode; t: (key: string, options?: Record<string, unknown>) => string }) {
  const fill = (group: MuscleGroupKey) => muscleFill(group, load, mode);
  const title = (group: MuscleGroupKey) => regionTitle(group, load, t);
  return (
    <>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('shoulders')}</title>
        <ellipse cx={147} cy={86} rx={11} ry={8} transform="rotate(-20 147 86)" fill={fill('shoulders')} />
        <ellipse cx={213} cy={86} rx={11} ry={8} transform="rotate(20 213 86)" fill={fill('shoulders')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('chest')}</title>
        <path
          d="M177,97 C165,95 152,100 148,110 C147,120 158,128 170,127 C176,126 178,120 178,114 Z"
          fill={fill('chest')}
        />
        <path
          d="M183,97 C195,95 208,100 212,110 C213,120 202,128 190,127 C184,126 182,120 182,114 Z"
          fill={fill('chest')}
        />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('core')}</title>
        <path
          d="M180,124 C172,124 164,130 162,144 C160,158 162,174 168,184 C173,191 187,191 192,184 C198,174 200,158 198,144 C196,130 188,124 180,124 Z"
          fill={fill('core')}
        />
        <ellipse cx={157} cy={152} rx={4} ry={18} fill={fill('core')} />
        <ellipse cx={203} cy={152} rx={4} ry={18} fill={fill('core')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('biceps')}</title>
        <ellipse cx={141} cy={128} rx={6} ry={21} transform="rotate(12 141 128)" fill={fill('biceps')} />
        <ellipse cx={219} cy={128} rx={6} ry={21} transform="rotate(-12 219 128)" fill={fill('biceps')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('forearms')}</title>
        <ellipse cx={130} cy={196} rx={5} ry={18} transform="rotate(8 130 196)" fill={fill('forearms')} />
        <ellipse cx={230} cy={196} rx={5} ry={18} transform="rotate(-8 230 196)" fill={fill('forearms')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('quads')}</title>
        <ellipse cx={160} cy={280} rx={12} ry={34} transform="rotate(-2 160 280)" fill={fill('quads')} />
        <ellipse cx={200} cy={280} rx={12} ry={34} transform="rotate(2 200 280)" fill={fill('quads')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('adductors')}</title>
        <ellipse cx={176} cy={284} rx={4} ry={26} fill={fill('adductors')} />
        <ellipse cx={184} cy={284} rx={4} ry={26} fill={fill('adductors')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.6} opacity={0.7}>
        <path d="M169,142 L191,142 M169,158 L191,158 M169,174 L191,174" />
        <path d="M180,130 L180,184" />
      </g>
    </>
  );
}

function BackRegions({ load, mode, t }: { load: MuscleLoad; mode: PeriodMode; t: (key: string, options?: Record<string, unknown>) => string }) {
  const fill = (group: MuscleGroupKey) => muscleFill(group, load, mode);
  const title = (group: MuscleGroupKey) => regionTitle(group, load, t);
  return (
    <>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('back')}</title>
        <path d="M180,66 L158,84 L168,102 L180,95 L192,102 L202,84 Z" fill={fill('back')} />
        <path d="M168,100 C150,104 144,120 148,140 C152,156 164,162 175,160 L175,102 Z" fill={fill('back')} />
        <path d="M192,100 C210,104 216,120 212,140 C208,156 196,162 185,160 L185,102 Z" fill={fill('back')} />
        <rect x={172} y={142} width={16} height={48} rx={6} fill={fill('back')} opacity={0.85} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('shoulders')}</title>
        <ellipse cx={147} cy={86} rx={11} ry={8} transform="rotate(-20 147 86)" fill={fill('shoulders')} />
        <ellipse cx={213} cy={86} rx={11} ry={8} transform="rotate(20 213 86)" fill={fill('shoulders')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('triceps')}</title>
        <ellipse cx={141} cy={128} rx={6} ry={21} transform="rotate(12 141 128)" fill={fill('triceps')} />
        <ellipse cx={219} cy={128} rx={6} ry={21} transform="rotate(-12 219 128)" fill={fill('triceps')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('forearms')}</title>
        <ellipse cx={130} cy={196} rx={5} ry={18} transform="rotate(8 130 196)" fill={fill('forearms')} />
        <ellipse cx={230} cy={196} rx={5} ry={18} transform="rotate(-8 230 196)" fill={fill('forearms')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('glutes')}</title>
        <ellipse cx={168} cy={222} rx={12} ry={11} fill={fill('glutes')} />
        <ellipse cx={192} cy={222} rx={12} ry={11} fill={fill('glutes')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('hamstrings')}</title>
        <ellipse cx={160} cy={280} rx={12} ry={34} fill={fill('hamstrings')} />
        <ellipse cx={200} cy={280} rx={12} ry={34} fill={fill('hamstrings')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('adductors')}</title>
        <ellipse cx={152} cy={216} rx={7} ry={12} fill={fill('adductors')} />
        <ellipse cx={208} cy={216} rx={7} ry={12} fill={fill('adductors')} />
      </g>
      <g stroke="var(--border-soft)" strokeWidth={0.75}>
        <title>{title('calves')}</title>
        <ellipse cx={157} cy={378} rx={8} ry={22} fill={fill('calves')} />
        <ellipse cx={203} cy={378} rx={8} ry={22} fill={fill('calves')} />
      </g>
    </>
  );
}

function MuscleFigure({
  view,
  load,
  mode,
}: {
  view: FigureView;
  load: MuscleLoad;
  mode: PeriodMode;
}) {
  const { t, i18n } = useTranslation();
  const tr = (key: string, options?: Record<string, unknown>) => t(key, options);
  const labels = view === 'front' ? FRONT_LABELS : BACK_LABELS;
  return (
    <svg
      viewBox="0 0 360 460"
      role="img"
      aria-label={t('charts.muscleHeatmap')}
      className="mx-auto h-auto w-full max-w-[430px]"
    >
      <BodyBase />
      {view === 'front' ? (
        <FrontRegions load={load} mode={mode} t={tr} />
      ) : (
        <BackRegions load={load} mode={mode} t={tr} />
      )}
      {labels.map((spec) => {
        const anchorX = spec.side === 'left' ? 68 : 280;
        const textX = spec.side === 'left' ? 14 : 346;
        const textAnchor = spec.side === 'left' ? 'start' : 'end';
        return (
          <g key={`${view}-${spec.group}-${spec.side}`}>
            <polyline
              points={`${anchorX},${spec.y - 4} ${spec.ax},${spec.ay}`}
              fill="none"
              stroke="var(--border)"
              strokeWidth={0.8}
              strokeDasharray="2 3"
            />
            <circle cx={spec.ax} cy={spec.ay} r={1.4} fill="var(--border)" />
            <text x={textX} y={spec.y} textAnchor={textAnchor} fontSize={11} fill="var(--text-2)">
              {t(`muscleGroups.${spec.group}`)}
            </text>
            <text
              x={textX}
              y={spec.y + 16}
              textAnchor={textAnchor}
              fontSize={15}
              fontWeight={600}
              fill="var(--text)"
              style={{ fontFamily: i18n.language.startsWith('en') ? undefined : "'JetBrains Mono', ui-monospace, monospace" }}
            >
              {t('charts.muscleSets', { count: load.sets[spec.group] })}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function MuscleHeatmapCard({ activities }: { activities: Activity[] }) {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<PeriodMode>('week');
  const [offset, setOffset] = useState(0);
  const [view, setView] = useState<FigureView>('front');
  const [collapsed, setCollapsed] = useState(false);

  const period = useMemo(() => periodFor(mode, offset), [mode, offset]);
  const load = useMemo(
    () => summarizeMuscleLoad(activities, period.start, period.end),
    [activities, period],
  );
  const trainedGroups = Object.values(load.sets).filter((count) => count > 0).length;

  const rangeLabel = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(i18n.language, {
      month: 'short',
      day: 'numeric',
    });
    if (mode === 'month') {
      return new Intl.DateTimeFormat(i18n.language, { year: 'numeric', month: 'long' }).format(
        period.start,
      );
    }
    const lastDay = new Date(period.end);
    lastDay.setDate(lastDay.getDate() - 1);
    return `${formatter.format(period.start)} – ${formatter.format(lastDay)}`;
  }, [i18n.language, mode, period]);

  const changeMode = (next: PeriodMode) => {
    setMode(next);
    setOffset(0);
  };

  return (
    <section className="panel">
      <div
        className={cn(
          'block-head flex-wrap items-center gap-2',
          collapsed && 'border-b-0',
        )}
      >
        <div className="min-w-0 flex-1">
          <h2 className="block-title">{t('charts.muscleHeatmap')}</h2>
          <p className="mt-0.5 text-[11px] text-text-3">{t('charts.muscleHeatmapDesc')}</p>
        </div>
        {!collapsed && (
          <SegmentedControl
            ariaLabel={t('charts.muscleHeatmap')}
            value={mode}
            onChange={changeMode}
            options={[
              { value: 'week', label: t('charts.muscleWeek') },
              { value: 'month', label: t('charts.muscleMonth') },
            ]}
          />
        )}
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-label={t('charts.muscleHeatmap')}
          onClick={() => setCollapsed((value) => !value)}
          className="touch-target flex h-8 w-8 shrink-0 items-center justify-center rounded text-text-3 transition-colors hover:bg-surface-2 hover:text-text"
        >
          <ChevronDown
            size={14}
            strokeWidth={1.8}
            className={cn(
              'transition-transform duration-150 ease-standard',
              collapsed && '-rotate-90',
            )}
          />
        </button>
      </div>

      {!collapsed && (
        <>
          <div className="flex flex-wrap items-center gap-2 border-t border-border-soft px-3 py-2">
            <button
              type="button"
              aria-label={t('charts.musclePeriodPrev')}
              onClick={() => setOffset((value) => value - 1)}
              className="touch-target flex h-8 w-8 items-center justify-center rounded text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
            >
              <ChevronLeft size={15} strokeWidth={1.8} />
            </button>
            <span className="flex-1 whitespace-nowrap text-center text-[11.5px] text-text-2 num">
              {rangeLabel}
            </span>
            <button
              type="button"
              aria-label={t('charts.musclePeriodNext')}
              disabled={offset >= 0}
              onClick={() => setOffset((value) => Math.min(value + 1, 0))}
              className="touch-target flex h-8 w-8 items-center justify-center rounded text-text-2 transition-colors hover:bg-surface-2 hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight size={15} strokeWidth={1.8} />
            </button>
            <SegmentedControl
              ariaLabel={t('charts.muscleFigureView')}
              value={view}
              onChange={setView}
              options={[
                { value: 'front', label: t('charts.muscleFront') },
                { value: 'back', label: t('charts.muscleBack') },
              ]}
            />
          </div>

          <div className="px-3 pb-1 pt-2">
            <MuscleFigure view={view} load={load} mode={mode} />
            {load.totalSets === 0 && (
              <p className="pb-2 text-center text-[11px] text-text-3">
                {t('charts.muscleEmpty')}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border-soft px-4 py-2">
            <span className="micro">{t('charts.muscleLegend')}</span>
            <div className="flex items-center gap-1">
              <span className="mr-0.5 text-[11px] text-text-3">{t('home.legendLess')}</span>
              {LEVEL_FILL.map((opacity) => (
                <span
                  key={opacity}
                  className="h-3 w-3 rounded-[2px]"
                  style={{ backgroundColor: `rgb(var(--sport-strength-rgb) / ${opacity})` }}
                />
              ))}
              <span className="ml-0.5 text-[11px] text-text-3">{t('home.legendMore')}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 items-stretch border-t border-border-soft px-4 py-3">
            <div className="flex flex-col justify-between pr-4">
              <div className="micro">{t('charts.muscleSessions')}</div>
              <div className="mt-1 text-[20px] font-semibold leading-none text-text num">
                {load.sessions}
              </div>
            </div>
            <div className="flex flex-col justify-between border-l border-border-soft px-4">
              <div className="micro">{t('charts.muscleTotalSets')}</div>
              <div className="mt-1 text-[20px] font-semibold leading-none text-text num">
                {load.totalSets}
              </div>
            </div>
            <div className="flex flex-col justify-between border-l border-border-soft pl-4">
              <div className="micro">{t('charts.muscleGroupsTrained')}</div>
              <div className="mt-1 text-[20px] font-semibold leading-none text-text num">
                {trainedGroups}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
