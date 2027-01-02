import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarRange, MessageCircle, Moon } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { Activity, Plan, PlanSession } from '@/core/models';
import { applySessionDate, nextOrderForDate } from '@/core/plans/draft';
import { planStore } from '@/core/plans/localStore';
import { activityFromPlanSession } from '@/core/dev/planActivity';
import { allActivities, findSavedActivityByPlanSession, removeSavedActivity, saveActivity } from '@/core/dev/savedActivities';
import { indexRefereeEventsByActivity, loadRefereeEvents } from '@/core/refereeEvents/store';
import { loadProfile } from '@/core/profile/store';
import { formatPace, computeLoad, computeStrengthLoad } from '@/core/utils/format';
import { activityRowMeta, activityRowTitle } from '@/shared/components/ActivityRow';
import { Heatmap } from '@/shared/components/Heatmap';
import type { HeatmapEntry } from '@/shared/components/Heatmap';

function activityLoad(activity: Activity): number {
  if (activity.metrics.trainingLoad != null) return activity.metrics.trainingLoad;
  if (activity.sport === 'strength' && activity.sportData.sport === 'strength') {
    const data = activity.sportData.data;
    const sets =
      data.totalSets ??
      data.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
    return computeStrengthLoad(activity.perceivedExertion, sets) ?? 0;
  }
  return computeLoad(activity.perceivedExertion, activity.durationSec) ?? 0;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function todayKey(): string {
  return dayKey(new Date());
}

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const shifted = new Date(year, month - 1, day + days);
  return `${shifted.getFullYear()}-${pad2(shifted.getMonth() + 1)}-${pad2(shifted.getDate())}`;
}

function greetingKey(): string {
  const h = new Date().getHours();
  if (h < 12) return 'home.greetingMorning';
  if (h < 18) return 'home.greetingAfternoon';
  return 'home.greetingEvening';
}

function isoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86400000);
}

function dateLabel(date: Date, t: TFunction): string {
  const today = new Date();
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const b = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diff = Math.round((b - a) / 86400000);
  if (diff === 0) return t('home.boardToday');
  if (diff === 1) return t('home.boardTomorrow');
  if (diff === -1) return t('home.boardYesterday');
  return `${pad2(date.getMonth() + 1)}·${pad2(date.getDate())}`;
}

function computeStreak(days: { date: string; load: number }[]): number {
  const active = new Map(days.map((d) => [d.date, d.load > 0]));
  const cursor = new Date();
  if (!active.get(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (active.get(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

type BoardStatus = 'today' | 'planned' | 'done' | 'partial' | 'rescheduled' | 'skipped';
type TodayState = 'planned' | 'done' | 'moved' | 'skipped';

interface BoardEntry {
  key: string;
  ts: number;
  time: string;
  seq: string;
  title: string;
  meta: string;
  value: string;
  status: BoardStatus;
  href: string;
}

function statusChipClass(status: BoardStatus): string {
  switch (status) {
    case 'today':
      return 'border-[#F2F1EC] text-[#F2F1EC]';
    case 'rescheduled':
      return 'border-[#E4572E] bg-[#E4572E] text-[#14161A]';
    case 'partial':
      return 'border-[#9BA0A8] text-[#9BA0A8]';
    case 'done':
    case 'skipped':
      return 'border-transparent text-[#9BA0A8]';
    default:
      return 'border-[#4A4F57] text-[#9BA0A8]';
  }
}

function PassValue({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border-t border-dashed border-border p-4 md:border-t-0 md:border-r">
      <div className="micro">{label}</div>
      <div className="mt-2 whitespace-nowrap text-[22px] font-semibold leading-none text-text mono">
        {value}
      </div>
      {note && (
        <div className="mt-1.5 text-[11px] uppercase tracking-[0.1em] text-text-3 mono">{note}</div>
      )}
    </div>
  );
}

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const profile = loadProfile();
  const [initial] = useState(() => planStore.snapshot());
  const [activePlan] = useState<Plan | null>(
    () =>
      initial.plans
        .filter((plan) => plan.status === 'active')
        .sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null,
  );
  const [planSessions, setPlanSessions] = useState<PlanSession[]>(() =>
    activePlan
      ? initial.sessions.filter((session) => session.planId === activePlan.id)
      : [],
  );
  const [todaySession] = useState<PlanSession | null>(() => {
    if (!activePlan) return null;
    return (
      initial.sessions
        .filter(
          (session) =>
            session.planId === activePlan.id &&
            session.date === todayKey() &&
            session.sessionType !== 'rest' &&
            (session.status === 'planned' || session.status === 'rescheduled'),
        )
        .sort((a, b) => a.order - b.order)[0] ?? null
    );
  });
  const [todayState, setTodayState] = useState<TodayState>('planned');
  const activities = allActivities();
  const linkedRefereeEvents = indexRefereeEventsByActivity(loadRefereeEvents());

  function refreshPlanSessions() {
    if (!activePlan) return;
    setPlanSessions(
      planStore.snapshot().sessions.filter((session) => session.planId === activePlan.id),
    );
  }

  async function completeToday() {
    if (!todaySession) return;
    const target = todaySession.target;
    const existing = findSavedActivityByPlanSession(todaySession.id);
    let activityId = existing?.id ?? todaySession.activityId;
    if (!existing && (target?.durationSec || target?.distanceM)) {
      const generated = activityFromPlanSession(todaySession);
      saveActivity(generated);
      activityId = generated.id;
    }
    await planStore.updateSession(todaySession.id, { status: 'completed', activityId });
    setTodayState('done');
    refreshPlanSessions();
  }

  async function undoToday() {
    if (!todaySession) return;
    const generated = findSavedActivityByPlanSession(todaySession.id);
    if (generated?.autoGenerated) removeSavedActivity(generated.id);

    const patch: Partial<PlanSession> = { status: 'planned', activityId: undefined };
    if (todayState === 'moved') {
      patch.date = todaySession.date;
      patch.rescheduledFrom = undefined;
      patch.order = nextOrderForDate(planSessions, todaySession.date, todaySession.id);
    }
    await planStore.updateSession(todaySession.id, patch);
    setTodayState('planned');
    refreshPlanSessions();
  }

  async function moveToday() {
    if (!todaySession || !activePlan) return;
    const nextDate = shiftDate(todaySession.date, 1);
    if (nextDate > activePlan.endDate) {
      navigate(`/plans/${activePlan.id}`);
      return;
    }
    await planStore.updateSession(
      todaySession.id,
      applySessionDate(todaySession, nextDate, planSessions),
    );
    setTodayState('moved');
    refreshPlanSessions();
  }

  async function skipToday() {
    if (!todaySession) return;
    await planStore.updateSession(todaySession.id, { status: 'skipped' });
    setTodayState('skipped');
    refreshPlanSessions();
  }

  const now = new Date();
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekActivities = activities.filter(
    (a) => new Date(a.startAt).getTime() >= weekStart.getTime(),
  );
  const weekDistance = weekActivities.reduce((sum, a) => sum + (a.distanceM ?? 0), 0);
  const heatAgg = new Map<
    string,
    { load: number; hasRace: boolean; entries: HeatmapEntry[] }
  >();
  for (const activity of [...activities].sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
  )) {
    const key = dayKey(new Date(activity.startAt));
    const agg = heatAgg.get(key) ?? { load: 0, hasRace: false, entries: [] };
    agg.load += activityLoad(activity);
    agg.hasRace = agg.hasRace || activity.kind === 'race';
    agg.entries.push({
      sport: activity.sport,
      distanceM: activity.distanceM,
      durationSec: activity.durationSec,
    });
    heatAgg.set(key, agg);
  }
  const heatDays = Array.from({ length: 365 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (364 - index));
    const key = dayKey(date);
    const agg = heatAgg.get(key);
    return {
      date: key,
      load: agg?.load ?? 0,
      hasRace: agg?.hasRace ?? false,
      entries: agg?.entries,
    };
  });
  const recentImprovements = (() => {
    let show = true;
    try {
      show = localStorage.getItem('boji.showImprovement') !== '0';
    } catch {
      // storage unavailable; keep the default visible
    }
    if (!show) return [];
    const cutoff = now.getTime() - 60 * 86400000;
    const counts = new Map<string, { count: number; last: number }>();
    for (const activity of activities) {
      const ts = new Date(activity.startAt).getTime();
      if (ts < cutoff) continue;
      for (const area of activity.improvementAreas) {
        const current = counts.get(area) ?? { count: 0, last: 0 };
        counts.set(area, { count: current.count + 1, last: Math.max(current.last, ts) });
      }
    }
    return [...counts.entries()]
      .map(([label, value]) => ({ label, ...value }))
      .sort((a, b) => b.count - a.count || b.last - a.last)
      .slice(0, 3);
  })();
  const weekCount = weekActivities.length;
  const weekKm = weekDistance / 1000;
  const streak = computeStreak(heatDays);
  const hasHeatData = heatDays.some((d) => d.load > 0);
  const heatTrainingDays = heatDays.filter((d) => d.load > 0).length;
  const heatTotalLoad = heatDays.reduce((sum, d) => sum + d.load, 0);
  const heatRaces = heatDays.filter((d) => d.hasRace).length;

  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const entries: BoardEntry[] = [];

  for (const session of planSessions) {
    if (session.sessionType === 'rest' || session.status === 'skipped') continue;
    const date = new Date(`${session.date}T12:00:00`);
    const isTodaySession = session.date === todayKey() && todaySession?.id === session.id;
    let status: BoardStatus = 'planned';
    if (session.status === 'rescheduled') status = 'rescheduled';
    else if (session.status === 'partial') status = 'partial';
    else if (session.status === 'completed') status = 'done';
    else if (session.date === todayKey()) status = 'today';
    if (isTodaySession) {
      if (todayState === 'done') status = 'done';
      else if (todayState === 'moved') status = 'rescheduled';
      else if (todayState === 'skipped') status = 'skipped';
    }
    const target = session.target;
    const value = target?.distanceM
      ? `${(target.distanceM / 1000).toFixed(1)} km`
      : target?.durationSec
        ? `${Math.round(target.durationSec / 60)} min`
        : '—';
    const movedLine = session.rescheduledFrom
      ? t('home.boardMovedFrom', {
          from: dateLabel(new Date(`${session.rescheduledFrom}T12:00:00`), t),
          to: dateLabel(date, t),
        })
      : null;
    const metaParts = [session.description ?? t(`sports.${session.sport}`), movedLine];
    if (isTodaySession && todayState === 'moved') metaParts.push(t('home.passMovedNote'));
    entries.push({
      key: session.id,
      ts: date.getTime(),
      time: dateLabel(date, t),
      seq: `#${String(dayOfYear(date)).padStart(3, '0')}`,
      title: session.title,
      meta: metaParts.filter(Boolean).join(' · '),
      value,
      status,
      href: activePlan ? `/plans/${activePlan.id}` : '/plans',
    });
  }

  for (const activity of activities) {
    const date = new Date(activity.startAt);
    const sportLabel = t(`sports.${activity.sport}`);
    entries.push({
      key: activity.id,
      ts: date.getTime(),
      time: dateLabel(date, t),
      seq: `#${String(dayOfYear(date)).padStart(3, '0')}`,
      title: activityRowTitle(activity, sportLabel, linkedRefereeEvents.get(activity.id)?.name),
      meta: activityRowMeta(activity, t, sportLabel),
      value: '',
      status: 'done',
      href: activity.kind === 'race' ? `/race/${activity.id}` : `/activity/${activity.id}`,
    });
  }

  entries.sort((a, b) => {
    const aPast = a.ts < todayMidnight;
    const bPast = b.ts < todayMidnight;
    if (aPast !== bPast) return aPast ? 1 : -1;
    return aPast ? b.ts - a.ts : a.ts - b.ts;
  });
  const boardRows = entries.slice(0, 6);

  const passDate = todaySession ? new Date(`${todaySession.date}T12:00:00`) : now;
  const passWeek = isoWeek(passDate);
  const passSeq = String(dayOfYear(passDate)).padStart(3, '0');
  const passBits = Number(passSeq).toString(2).padStart(9, '0').split('');
  const targetLabel = todaySession?.target?.distanceM
    ? `${(todaySession.target.distanceM / 1000).toFixed(1)} km`
    : todaySession?.target?.durationSec
      ? `${Math.round(todaySession.target.durationSec / 60)} min`
      : '—';
  const intensityLabel = todaySession?.target?.hrZone
    ? `HR ${todaySession.target.hrZone}`
    : todaySession?.target?.rpeRange
      ? `RPE ${todaySession.target.rpeRange[0]}–${todaySession.target.rpeRange[1]}`
      : todaySession?.target?.paceRangeSecPerKm
        ? formatPace(todaySession.target.paceRangeSecPerKm[0])
        : '—';
  const stampLabel =
    todayState === 'done'
      ? t('home.passDoneStamp')
      : todayState === 'moved'
        ? t('home.passMovedStamp')
        : todayState === 'skipped'
          ? t('home.passSkippedStamp')
          : null;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-3">
              {now.getFullYear()}.{pad2(now.getMonth() + 1)}.{pad2(now.getDate())} · W{isoWeek(now)}
            </span>
          </div>
          <h1 className="mt-2 break-words text-[30px] font-semibold leading-none tracking-[-0.01em] text-text">
            {t(greetingKey(), { name: profile.nickname?.trim() || t('profile.you') })}
          </h1>
          <p className="mt-2 text-[12px] text-text-2">
            {weekCount > 0
              ? t('home.weekSummary', {
                  count: weekCount,
                  distance: `${weekKm.toFixed(1)} km`,
                })
              : t('home.weekSummaryEmpty')}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Link to="/plans" className="btn-secondary min-h-11 gap-1 px-2 text-[12px] lg:hidden">
            <CalendarRange size={14} strokeWidth={1.8} aria-hidden="true" />
            {t('plans.viewPlans')}
          </Link>
          <Link to="/chat" className="btn-secondary min-h-11 gap-1.5 px-2.5 text-[12px] lg:min-h-8">
            <MessageCircle size={14} strokeWidth={1.8} aria-hidden="true" />
            {t('nav.coach')}
          </Link>
        </div>
      </header>

      <section className="grid grid-cols-3 border-y border-border">
        <div className="py-4 pr-4">
          <div className="micro">{t('home.weekSessions')}</div>
          <div className="mt-1.5 whitespace-nowrap text-[28px] font-semibold leading-none tracking-[-0.02em] text-text num md:text-[34px]">
            {weekCount}
            <span className="ml-1 text-[12px] font-normal text-text-3">{t('common.times')}</span>
          </div>
        </div>
        <div className="border-l border-border px-4 py-4">
          <div className="micro">{t('home.weekDistance')}</div>
          <div className="mt-1.5 whitespace-nowrap text-[28px] font-semibold leading-none tracking-[-0.02em] text-text num md:text-[34px]">
            {weekKm.toFixed(1)}
            <span className="ml-1 text-[12px] font-normal text-text-3">km</span>
          </div>
        </div>
        <div className="border-l border-border py-4 pl-4">
          <div className="micro">{t('home.streak')}</div>
          <div className="mt-1.5 whitespace-nowrap text-[28px] font-semibold leading-none tracking-[-0.02em] text-text num md:text-[34px]">
            {streak}
            <span className="ml-1 text-[12px] font-normal text-text-3">{t('common.days')}</span>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="block-head">
          <h2 className="block-title">{t('home.heatmapTitle')}</h2>
          <span className="block-meta">{t('home.heatmapCaption')}</span>
        </div>
        <div className="px-4 py-4">
          <div className="min-w-0">
            <Heatmap days={heatDays} />
          </div>
          {hasHeatData && (
            <div className="mt-4 grid grid-cols-3 items-stretch border-t border-border-soft pt-3">
              <div className="flex flex-col justify-between pr-4">
                <div className="micro">{t('home.heatTrainingDays')}</div>
                <div className="mt-1 text-[20px] font-semibold leading-none text-text num">
                  {heatTrainingDays}
                </div>
              </div>
              <div className="flex flex-col justify-between border-l border-border-soft px-4">
                <div className="micro">{t('home.heatTrainingLoad')}</div>
                <div className="mt-1 text-[20px] font-semibold leading-none text-text num">
                  {heatTotalLoad.toLocaleString()}
                </div>
              </div>
              <div className="flex flex-col justify-between border-l border-border-soft pl-4">
                <div className="micro">{t('home.heatRaces')}</div>
                <div className="mt-1 text-[20px] font-semibold leading-none text-text num">
                  {heatRaces}
                </div>
              </div>
            </div>
          )}
        </div>
        {recentImprovements.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border-soft px-3 py-2">
            <span className="micro mr-1">{t('home.improvementTitle')}</span>
            {recentImprovements.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate('/history')}
                className="chip"
              >
                {item.label}
                <span className="text-[11px] text-text-3 num">
                  {t('home.improvementCount', { count: item.count })}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-[2px] border border-[#22252B] bg-[#14161A] text-[#F2F1EC]">
        <div className="flex items-center justify-between gap-3 border-b border-[#22252B] px-4 py-3">
          <h2 className="text-[13.5px] font-semibold tracking-[0.01em]">{t('home.boardTitle')}</h2>
          <span className="font-mono text-[11px] tracking-[0.04em] text-[#9BA0A8]">
            {t('home.boardHint')}
          </span>
        </div>
        {boardRows.map((row) => {
          const tinted = row.status === 'rescheduled' || row.status === 'partial';
          return (
            <button
              key={row.key}
              type="button"
              onClick={() => navigate(row.href)}
              className={`grid h-12 w-full grid-cols-[68px_1fr_96px] items-center gap-3 border-b border-[#22252B] px-4 text-left transition-colors last:border-b-0 md:grid-cols-[70px_52px_1fr_86px_96px] ${
                tinted
                  ? 'bg-[rgba(228,87,46,0.12)] hover:bg-[rgba(228,87,46,0.18)]'
                  : 'hover:bg-[#1B1E24]'
              }`}
            >
              <span className="truncate font-mono text-[12.5px] font-medium text-[#F2F1EC]">{row.time}</span>
              <span className="hidden font-mono text-[11px] text-[#9BA0A8] md:block">{row.seq}</span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-[#F2F1EC]">
                  {row.title}
                </span>
                <span className="mt-0.5 block truncate font-mono text-[11px] text-[#9BA0A8]">
                  {row.meta}
                </span>
              </span>
              <span className="hidden text-right font-mono text-[12.5px] text-[#F2F1EC] md:block">
                {row.value}
              </span>
              <span
                className={`inline-flex items-center justify-center rounded-[2px] border px-2 py-1 font-mono text-[11px] tracking-[0.06em] ${statusChipClass(row.status)}`}
              >
                {t(
                  row.status === 'today'
                    ? 'home.boardToday'
                    : row.status === 'planned'
                      ? 'home.boardPlanned'
                      : row.status === 'done'
                        ? 'home.boardDone'
                        : row.status === 'rescheduled'
                          ? 'home.boardRescheduled'
                          : row.status === 'skipped'
                            ? 'home.boardSkipped'
                            : 'home.boardPartial',
                )}
              </span>
            </button>
          );
        })}
        {boardRows.length === 0 && (
          <p className="px-4 py-6 text-center text-[12.5px] text-[#9BA0A8]">{t('home.emptyTitle')}</p>
        )}
      </section>

      {todaySession ? (
        <section className="overflow-hidden rounded-[2px] border border-border bg-surface-raised">
          <div className="grid md:grid-cols-[250px_1fr_1fr_1fr_170px]">
            <div className="p-4 md:border-r md:border-dashed md:border-border">
              <div className="micro">{t('home.passLabel')} · BOJI CLUB</div>
              <h3 className="mt-2 text-[17px] font-semibold leading-snug text-text">
                {todaySession.title}
              </h3>
              {todaySession.description && (
                <p className="mt-1 text-[11.5px] leading-relaxed text-text-2">
                  {todaySession.description}
                </p>
              )}
            </div>
            <PassValue label={t('home.passSport')} value={t(`sports.${todaySession.sport}`)} />
            <PassValue label={t('home.passTarget')} value={targetLabel} />
            <PassValue label={t('home.passIntensity')} value={intensityLabel} />
            <div className="flex flex-col justify-between border-t border-dashed border-border bg-surface p-4 md:border-t-0">
              <div>
                <div className="micro">{t('home.passDate')}</div>
                <div className="mt-2 text-[22px] font-semibold leading-none text-text mono">
                  {pad2(passDate.getMonth() + 1)}.{pad2(passDate.getDate())}
                </div>
                <div className="mt-1.5 font-mono text-[11px] text-text-3">
                  {t('home.passSeq')} · #{passSeq}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-text-3">
                  {t('home.passWeek', { n: passWeek })}
                </div>
              </div>
              <div className="mt-3 grid w-[34px] grid-cols-3 gap-[3px]" aria-hidden>
                {passBits.map((bit, i) => (
                  <span
                    key={i}
                    className={`h-[9px] w-[9px] ${bit === '1' ? 'bg-text' : 'bg-transparent'}`}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
            {stampLabel ? (
              <span className="stamp-in inline-flex -rotate-3 items-center rounded-[2px] border-2 border-text px-3 py-1 font-mono text-[12px] font-semibold uppercase tracking-[0.14em] text-text">
                {stampLabel}
              </span>
            ) : recentImprovements.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {recentImprovements.map((item) => (
                  <span key={item.label} className="tag">
                    {item.label}
                    <span className="ml-1 text-text-3 num">
                      {t('home.improvementCount', { count: item.count })}
                    </span>
                  </span>
                ))}
              </div>
            ) : null}
            {todayState === 'planned' ? (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void completeToday()}
                  className="btn-primary h-8 px-3 text-[12px]"
                >
                  {t('home.planComplete')}
                </button>
                <button
                  type="button"
                  onClick={() => void moveToday()}
                  className="btn-secondary h-8 px-3 text-[12px]"
                >
                  {t('home.planReschedule')}
                </button>
                <button
                  type="button"
                  onClick={() => void skipToday()}
                  className="btn-ghost h-8 px-3 text-[12px]"
                >
                  {t('home.planSkip')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void undoToday()}
                className="btn-ghost h-8 px-3 text-[12px]"
              >
                {t('home.undo')}
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="flex items-center gap-3 rounded-[2px] border border-border bg-surface-raised px-4 py-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] bg-surface-2 text-text-3">
            <Moon size={15} strokeWidth={1.8} />
          </span>
          <div>
            <div className="text-[13px] font-medium text-text">{t('home.passRestTitle')}</div>
            <div className="mt-0.5 text-[11.5px] text-text-3">{t('home.passRestDesc')}</div>
          </div>
        </section>
      )}

      <p className="pb-1 text-center font-mono text-[11px] text-text-3">{t('home.notSynced')}</p>
    </div>
  );
}
