import type { Activity, RefereeData, RefereeRole } from '../models/activity';
import type { RefereeEvent, RefereeEventDivision, RefereeEventFormat, RefereeMatchDefaults } from './types';

export type RefereeRoleStatKey = RefereeRole | 'unknown';

export type RefereeFormatKey = RefereeEventFormat | 'other';

export const REFEREE_ROLES_FUTSAL: readonly RefereeRole[] = ['first', 'second'];
export const REFEREE_ROLES_STANDARD: readonly RefereeRole[] = ['main', 'assistant1', 'assistant2', 'fourth'];

export interface RefereeEventRoleStat {
  role: RefereeRoleStatKey;
  count: number;
}

export interface RefereeEventFormatStat {
  format: RefereeFormatKey;
  count: number;
}

export interface RefereeEventStats {
  activities: Activity[];
  matchCount: number;
  roleStats: RefereeEventRoleStat[];
  formatStats: RefereeEventFormatStat[];
  totalMatchSec: number;
}

export interface RefereeEventTime {
  startDate?: string;
  endDate?: string;
  source: 'manual' | 'derived' | 'none';
}

export interface RefereeEventFeeLine {
  key: 'single' | 'main' | 'assistant' | 'fourth';
  count: number;
  fee?: number;
  subtotal: number;
}

interface RefereeFeeBreakdown {
  lines: RefereeEventFeeLine[];
  autoTotal: number;
  unmatchedCount: number;
}

export interface RefereeEventFeeGroup extends RefereeFeeBreakdown {
  name?: string;
  settings: RefereeMatchDefaults;
  activities: Activity[];
  totalMatchSec: number;
}

export interface RefereeEventAutoFee extends RefereeFeeBreakdown {
  groups: RefereeEventFeeGroup[];
}

export interface RefereeEventEffectiveTotal {
  total: number;
  manual: boolean;
}

export interface RefereeEventsSummary {
  eventCount: number;
  matchCount: number;
  totalFee: number;
}

const ROLE_ORDER: RefereeRole[] = [
  'main',
  'first',
  'second',
  'assistant1',
  'assistant2',
  'fourth',
];

const FORMAT_ORDER: RefereeFormatKey[] = ['5v5', '8v8', '11v11', 'other'];

function refereeData(activity: Activity): RefereeData | undefined {
  return activity.sportData.sport === 'referee' ? activity.sportData.data : undefined;
}

function isValidRole(value: unknown): value is RefereeRole {
  return (
    value === 'first' ||
    value === 'second' ||
    value === 'main' ||
    value === 'assistant1' ||
    value === 'assistant2' ||
    value === 'fourth'
  );
}

function roleOf(activity: Activity): RefereeRoleStatKey {
  const role = refereeData(activity)?.role;
  return isValidRole(role) ? role : 'unknown';
}

export function refereeFormatOf(activity: Activity): RefereeFormatKey {
  const raw = activity.raceType ?? '';
  if (raw === 'referee_5v5') return '5v5';
  if (raw === 'referee_8v8') return '8v8';
  if (raw === 'referee_11v11') return '11v11';
  const format = refereeData(activity)?.format;
  if (format === '5v5' || format === '8v8' || format === '11v11') return format;
  return 'other';
}

export function dateKeyFromIso(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function associatedRefereeActivities(
  event: Pick<RefereeEvent, 'activityIds'>,
  activities: Activity[],
): Activity[] {
  const ids = new Set(event.activityIds);
  return activities.filter(
    (activity) =>
      ids.has(activity.id) &&
      activity.kind === 'race' &&
      activity.sport === 'referee' &&
      !activity.deletedAt,
  );
}

export function refereeDivisionsForEvent(
  event: Pick<RefereeEvent, 'name' | 'activityIds' | 'divisions'>,
  activities: Activity[],
  previousEventName?: (activityId: string) => string | undefined,
): RefereeEventDivision[] {
  const configured = event.divisions ?? [];
  const names = new Set(configured.map((division) => division.name));
  const discovered: RefereeEventDivision[] = [];
  const linked = associatedRefereeActivities(event, activities).sort((a, b) =>
    (a.createdAt || a.startAt).localeCompare(b.createdAt || b.startAt) || a.id.localeCompare(b.id),
  );
  for (const activity of linked) {
    const name = refereeMatchDisplay(activity, previousEventName?.(activity.id) ?? event.name).subEvent;
    if (!name || names.has(name)) continue;
    names.add(name);
    discovered.push({ name });
  }
  return discovered.length ? [...configured, ...discovered] : configured;
}

export function refereeMatchDefaults(
  event: RefereeMatchDefaults & Pick<RefereeEvent, 'divisions'>,
  divisionName?: string,
): RefereeMatchDefaults {
  const name = divisionName?.trim();
  const first = name ? event.divisions?.[0] : undefined;
  const division = name ? event.divisions?.find((entry) => entry.name === name) : undefined;
  return {
    format: division?.format ?? first?.format ?? event.format,
    fees: { ...event.fees, ...first?.fees, ...division?.fees },
    matchFirstHalfSec: division?.matchFirstHalfSec ?? first?.matchFirstHalfSec ?? event.matchFirstHalfSec,
    matchSecondHalfSec: division?.matchSecondHalfSec ?? first?.matchSecondHalfSec ?? event.matchSecondHalfSec,
  };
}

export function refereeHalfMinutesText(seconds?: number): string {
  return seconds == null ? '' : String(Number((seconds / 60).toFixed(4)));
}

/** 裁判记录展示标题：有分项时拼成「赛事 - 分项」。 */
export function refereeEventTitle(eventName: string, subEvent?: string): string {
  const main = eventName.trim();
  const sub = subEvent?.trim();
  if (!main) return sub ?? '';
  return sub ? `${main} - ${sub}` : main;
}

function legacySubEvent(title: string | undefined, eventName: string | undefined): string | undefined {
  const trimmed = title?.trim();
  if (!eventName || !trimmed?.startsWith(eventName)) return undefined;
  return trimmed.slice(eventName.length).match(/^\s*[-–—·]\s*(.+)$/)?.[1].trim();
}

export function refereeMatchDisplay(activity: Activity, linkedEventName?: string) {
  const recordedName = activity.race?.eventName?.trim();
  const mainName = linkedEventName?.trim();
  const subEvent = refereeData(activity)?.subEvent?.trim() ||
    legacySubEvent(recordedName, mainName) ||
    legacySubEvent(activity.title, recordedName) ||
    legacySubEvent(activity.title, mainName);
  return {
    eventName: mainName || recordedName,
    subEvent,
    title: mainName ? refereeEventTitle(mainName, subEvent) : activity.title || recordedName,
  };
}

export function isSameRefereeTeam(homeTeam: string, awayTeam: string): boolean {
  const normalize = (team: string) => team.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const home = normalize(homeTeam);
  return home !== '' && home === normalize(awayTeam);
}

/** 对阵展示文本：主队 vs 客队；只填一方显示该队名。 */
export function refereeMatchupLabel(
  data: Pick<RefereeData, 'homeTeam' | 'awayTeam'> | undefined,
): string {
  if (!data) return '';
  return [data.homeTeam, data.awayTeam]
    .map((team) => team?.trim())
    .filter((team): team is string => Boolean(team))
    .join(' vs ');
}

export function refereeTeamNames(activity: Activity): string[] {
  const data = refereeData(activity);
  if (!data) return [];
  const names = [data.homeTeam, data.awayTeam]
    .map((team) => team?.trim())
    .filter((team): team is string => Boolean(team));
  return [...new Set(names)];
}

/** 某赛事关联记录中出现过的球队名，按出现次数降序、最近比赛日期降序、名称排序。 */
export function eventTeamNames(event: RefereeEvent, activities: Activity[]): string[] {
  const stats = new Map<string, { count: number; last: number }>();
  for (const activity of associatedRefereeActivities(event, activities)) {
    const ts = Date.parse(activity.startAt) || 0;
    for (const name of refereeTeamNames(activity)) {
      const current = stats.get(name) ?? { count: 0, last: 0 };
      stats.set(name, { count: current.count + 1, last: Math.max(current.last, ts) });
    }
  }
  return [...stats.entries()]
    .sort(
      (a, b) =>
        b[1].count - a[1].count ||
        b[1].last - a[1].last ||
        a[0].localeCompare(b[0], 'zh-CN'),
    )
    .map(([name]) => name);
}

export function eventStats(event: RefereeEvent, activities: Activity[]): RefereeEventStats {
  const linked = associatedRefereeActivities(event, activities).sort(
    (a, b) => Date.parse(a.startAt) - Date.parse(b.startAt),
  );
  const roleCounts = new Map<RefereeRoleStatKey, number>();
  const formatCounts = new Map<RefereeFormatKey, number>();
  for (const activity of linked) {
    const role = roleOf(activity);
    roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
    const format = refereeFormatOf(activity);
    formatCounts.set(format, (formatCounts.get(format) ?? 0) + 1);
  }
  const roleOrder: RefereeRoleStatKey[] = [...ROLE_ORDER, 'unknown'];
  const roleStats = roleOrder
    .filter((role) => roleCounts.has(role))
    .map((role) => ({ role, count: roleCounts.get(role) ?? 0 }));
  const formatStats = FORMAT_ORDER.filter((format) => formatCounts.has(format)).map(
    (format) => ({ format, count: formatCounts.get(format) ?? 0 }),
  );
  return {
    activities: linked,
    matchCount: linked.length,
    roleStats,
    formatStats,
    totalMatchSec: matchTimeTotal(linked),
  };
}

export function eventEffectiveTime(
  event: RefereeEvent,
  activities: Activity[],
): RefereeEventTime {
  const manualStart = event.startDate || undefined;
  const manualEnd = event.endDate || undefined;
  if (manualStart || manualEnd) {
    const startDate = manualStart ?? manualEnd;
    const endDate = manualEnd ?? manualStart;
    return { startDate, endDate, source: 'manual' };
  }
  const linked = associatedRefereeActivities(event, activities);
  if (linked.length === 0) return { source: 'none' };
  let min = '';
  let max = '';
  let minTs = Infinity;
  let maxTs = -Infinity;
  for (const activity of linked) {
    const ts = Date.parse(activity.startAt);
    if (Number.isNaN(ts)) continue;
    const key = dateKeyFromIso(activity.startAt);
    if (!key) continue;
    if (ts < minTs) {
      minTs = ts;
      min = key;
    }
    if (ts > maxTs) {
      maxTs = ts;
      max = key;
    }
  }
  if (!min || !max) return { source: 'none' };
  return { startDate: min, endDate: max, source: 'derived' };
}

export function eventOverlapsDateRange(
  event: RefereeEvent,
  activities: Activity[],
  bounds: { from?: string; to?: string },
): boolean {
  const time = eventEffectiveTime(event, activities);
  if (time.source === 'none' || !time.startDate) return false;
  const start = time.startDate;
  const end = time.endDate ?? time.startDate;
  if (bounds.from && end < bounds.from) return false;
  if (bounds.to && start > bounds.to) return false;
  return true;
}

function feeKeyForRole(format: RefereeEventFormat, role: RefereeRoleStatKey | undefined) {
  if (format === '5v5') return 'single';
  if (role === 'main') return 'main';
  if (role === 'assistant1' || role === 'assistant2') return 'assistant';
  if (role === 'fourth') return 'fourth';
  return undefined;
}

export function refereeMatchFeeWarning(
  eventFormat: RefereeEventFormat,
  matchFormat: RefereeFormatKey,
  role: RefereeRole | undefined,
): 'roleMismatchWarning' | 'formatMismatchWarning' | undefined {
  if (!feeKeyForRole(eventFormat, role)) return 'roleMismatchWarning';
  if (eventFormat !== matchFormat) return 'formatMismatchWarning';
  return undefined;
}

function matchTimeTotal(activities: Activity[]): number {
  return activities.reduce((total, activity) => {
    const data = refereeData(activity);
    return total + (data?.matchFirstHalfSec ?? 0) + (data?.matchSecondHalfSec ?? 0);
  }, 0);
}

function calculateFees(event: RefereeMatchDefaults, linked: Activity[]): RefereeFeeBreakdown {
  const feeOf = (value: number | undefined) => value ?? 0;
  if (event.format === '5v5') {
    const count = linked.length;
    const fee = feeOf(event.fees.single);
    return {
      lines: [{ key: 'single', count, fee: event.fees.single, subtotal: count * fee }],
      autoTotal: count * fee,
      unmatchedCount: 0,
    };
  }
  let main = 0;
  let assistant = 0;
  let fourth = 0;
  let unmatched = 0;
  for (const activity of linked) {
    const feeKey = feeKeyForRole(event.format, roleOf(activity));
    if (feeKey === 'main') main += 1;
    else if (feeKey === 'assistant') assistant += 1;
    else if (feeKey === 'fourth') fourth += 1;
    else unmatched += 1;
  }
  const mainFee = feeOf(event.fees.main);
  const assistantFee = feeOf(event.fees.assistant);
  const fourthFee = feeOf(event.fees.fourth);
  const lines: RefereeEventFeeLine[] = [
    { key: 'main', count: main, fee: event.fees.main, subtotal: main * mainFee },
    { key: 'assistant', count: assistant, fee: event.fees.assistant, subtotal: assistant * assistantFee },
    { key: 'fourth', count: fourth, fee: event.fees.fourth, subtotal: fourth * fourthFee },
  ];
  return {
    lines,
    autoTotal: lines.reduce((sum, line) => sum + line.subtotal, 0),
    unmatchedCount: unmatched,
  };
}

export function eventAutoFee(event: RefereeEvent, activities: Activity[]): RefereeEventAutoFee {
  const linked = associatedRefereeActivities(event, activities);
  const divisions = refereeDivisionsForEvent(event, activities);
  const grouped = new Map<string | undefined, Activity[]>(divisions.map(({ name }) => [name, []]));
  for (const activity of linked) {
    const name = refereeMatchDisplay(activity, event.name).subEvent;
    const matches = grouped.get(name);
    if (matches) matches.push(activity);
    else grouped.set(name, [activity]);
  }
  if (grouped.size === 0) grouped.set(undefined, []);
  const groups = [...grouped].map(([name, matches]) => {
    const settings = refereeMatchDefaults(event, name);
    return { name, settings, activities: matches, totalMatchSec: matchTimeTotal(matches), ...calculateFees(settings, matches) };
  });
  return {
    groups,
    lines: groups.flatMap((group) => group.lines),
    autoTotal: groups.reduce((sum, group) => sum + group.autoTotal, 0),
    unmatchedCount: groups.reduce((sum, group) => sum + group.unmatchedCount, 0),
  };
}

export function eventEffectiveTotal(
  event: RefereeEvent,
  activities: Activity[],
): RefereeEventEffectiveTotal {
  if (event.manualTotal != null) {
    return { total: event.manualTotal, manual: true };
  }
  return { total: eventAutoFee(event, activities).autoTotal, manual: false };
}

export function refereeEventsSummary(
  events: RefereeEvent[],
  activities: Activity[],
): RefereeEventsSummary {
  const activityIds = new Set<string>();
  let totalFee = 0;
  for (const event of events) {
    for (const activity of associatedRefereeActivities(event, activities)) {
      activityIds.add(activity.id);
    }
    totalFee += eventEffectiveTotal(event, activities).total;
  }
  return { eventCount: events.length, matchCount: activityIds.size, totalFee };
}

export function sortRefereeEvents(
  events: RefereeEvent[],
  activities: Activity[],
): RefereeEvent[] {
  const withLatest = events.map((event) => {
    const linked = associatedRefereeActivities(event, activities);
    const latest = linked.length
      ? linked.reduce((max, activity) => Math.max(max, Date.parse(activity.startAt) || 0), 0)
      : null;
    return { event, latest };
  });
  return withLatest
    .sort((a, b) => {
      if (a.latest != null && b.latest != null) return b.latest - a.latest;
      if (a.latest != null) return -1;
      if (b.latest != null) return 1;
      return b.event.updatedAt.localeCompare(a.event.updatedAt);
    })
    .map((entry) => entry.event);
}

export function formatFeeAmount(amount: number): string {
  const formatted = new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `¥${formatted}`;
}

export function formatEventDateRange(time: RefereeEventTime): string {
  if (time.source === 'none' || !time.startDate) return '';
  const start = time.startDate.replace(/-/g, '.');
  if (!time.endDate || time.endDate === time.startDate) return start;
  return `${start} – ${time.endDate.replace(/-/g, '.')}`;
}
