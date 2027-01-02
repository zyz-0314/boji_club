import { v4 as uuidv4 } from 'uuid';
import type { Activity } from '../models/activity';
import { refereeDivisionsForEvent } from './calc';
import type {
  RefereeEvent,
  RefereeEventDivision,
  RefereeEventDraft,
  RefereeEventFees,
  RefereeEventFormat,
} from './types';

const STORAGE_KEY = 'boji.refereeEvents.v1';

function finiteNonNegative(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function readFormat(value: unknown): RefereeEventFormat | undefined {
  return value === '5v5' || value === '8v8' || value === '11v11' ? value : undefined;
}

function readFees(value: unknown): RefereeEventFees {
  if (!value || typeof value !== 'object') return {};
  const raw = value as Record<string, unknown>;
  const fees: RefereeEventFees = {};
  const single = finiteNonNegative(raw.single);
  const main = finiteNonNegative(raw.main);
  const assistant = finiteNonNegative(raw.assistant);
  const fourth = finiteNonNegative(raw.fourth);
  if (single != null) fees.single = single;
  if (main != null) fees.main = main;
  if (assistant != null) fees.assistant = assistant;
  if (fourth != null) fees.fourth = fourth;
  return fees;
}

function readHalves(record: { matchFirstHalfSec?: unknown; matchSecondHalfSec?: unknown }) {
  const wholeSeconds = (value: unknown) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  const first = wholeSeconds(record.matchFirstHalfSec);
  const second = wholeSeconds(record.matchSecondHalfSec);
  return {
    ...(first != null ? { matchFirstHalfSec: first } : {}),
    ...(second != null ? { matchSecondHalfSec: second } : {}),
  };
}

function readDivisions(value: unknown): RefereeEventDivision[] {
  if (!Array.isArray(value)) return [];
  const divisions = new Map<string, RefereeEventDivision>();
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || divisions.has(name)) continue;
    const format = readFormat(raw.format);
    const fees = readFees(raw.fees);
    divisions.set(name, {
      name,
      ...(format ? { format } : {}),
      ...(Object.keys(fees).length ? { fees } : {}),
      ...readHalves(raw),
    });
  }
  return [...divisions.values()];
}

function readEvent(value: unknown): RefereeEvent | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || !raw.id) return undefined;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return undefined;
  const activityIds = Array.isArray(raw.activityIds)
    ? [...new Set(raw.activityIds.filter((id): id is string => typeof id === 'string'))]
    : [];
  const venues = Array.isArray(raw.venues)
    ? [
        ...new Set(
          raw.venues
            .filter((venue): venue is string => typeof venue === 'string')
            .map((venue) => venue.trim())
            .filter(Boolean),
        ),
      ]
    : typeof raw.venue === 'string' && raw.venue.trim()
      ? [raw.venue.trim()]
      : [];
  const now = new Date().toISOString();
  const manualTotal = finiteNonNegative(raw.manualTotal);
  const divisions = readDivisions(raw.divisions);
  return {
    id: raw.id,
    name: raw.name,
    ...(venues.length ? { venues } : {}),
    ...(typeof raw.startDate === 'string' && raw.startDate ? { startDate: raw.startDate } : {}),
    ...(typeof raw.endDate === 'string' && raw.endDate ? { endDate: raw.endDate } : {}),
    format: readFormat(raw.format) ?? '5v5',
    fees: readFees(raw.fees),
    ...readHalves(raw),
    ...(divisions.length ? { divisions } : {}),
    activityIds,
    ...(manualTotal != null ? { manualTotal } : {}),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
    ...(typeof raw.deletedAt === 'string' && raw.deletedAt ? { deletedAt: raw.deletedAt } : {}),
    schemaVersion: 1,
  };
}

function writeEvents(events: RefereeEvent[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch {
    // 存储不可用时保持界面可用，赛事信息仅作为本地便利数据。
  }
}

function readAllEvents(): RefereeEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(readEvent)
      .filter((event): event is RefereeEvent => event !== undefined);
  } catch {
    return [];
  }
}

export function loadRefereeEvents(): RefereeEvent[] {
  return readAllEvents().filter((event) => !event.deletedAt);
}

/** 新建或更新赛事；写入时把 activityIds 从其他赛事移出，保证一条记录最多属于一个赛事。 */
export function saveRefereeEvent(input: RefereeEventDraft): RefereeEvent {
  const events = readAllEvents();
  const now = new Date().toISOString();
  const existing = input.id
    ? events.find((event) => event.id === input.id && !event.deletedAt)
    : undefined;
  const id = existing?.id ?? input.id ?? uuidv4();
  const activityIds = [...new Set(input.activityIds)];
  const venues = [
    ...new Set(
      (input.venues ?? []).map((venue) => venue.trim()).filter(Boolean),
    ),
  ];
  const fees = readFees(input.fees);
  const manualTotal = finiteNonNegative(input.manualTotal);
  const divisions = readDivisions(input.divisions ?? existing?.divisions);
  const event: RefereeEvent = {
    id,
    name: input.name.trim(),
    ...(venues.length ? { venues } : {}),
    ...(input.startDate ? { startDate: input.startDate } : {}),
    ...(input.endDate ? { endDate: input.endDate } : {}),
    format: input.format,
    fees,
    ...readHalves(input),
    ...(divisions.length ? { divisions } : {}),
    activityIds,
    ...(manualTotal != null ? { manualTotal } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    schemaVersion: 1,
  };

  const next = events.map((entry) => {
    if (entry.id === id) return event;
    if (entry.deletedAt) return entry;
    if (!activityIds.some((activityId) => entry.activityIds.includes(activityId))) return entry;
    return {
      ...entry,
      activityIds: entry.activityIds.filter((activityId) => !activityIds.includes(activityId)),
      updatedAt: now,
    };
  });
  if (!existing) next.push(event);
  writeEvents(next);
  return event;
}

/** Soft-deleted: the tombstone stays in storage so GitHub sync can remove it elsewhere. */
export function removeRefereeEvent(eventId: string): void {
  const now = new Date().toISOString();
  writeEvents(
    readAllEvents().map((event) =>
      event.id === eventId && !event.deletedAt
        ? { ...event, deletedAt: now, updatedAt: now }
        : event,
    ),
  );
}

/** 将记录归入指定赛事；eventId 为 null 时解除归属。 */
export function assignActivityToEvent(activityId: string, eventId: string | null, activities: Activity[] = []): void {
  const events = readAllEvents();
  const now = new Date().toISOString();
  let changed = false;
  const next = events.map((event) => {
    if (event.deletedAt) return event;
    const has = event.activityIds.includes(activityId);
    const shouldHave = event.id === eventId;
    const activityIds = has === shouldHave ? event.activityIds : shouldHave
      ? [...event.activityIds, activityId]
      : event.activityIds.filter((id) => id !== activityId);
    const divisions = shouldHave
      ? refereeDivisionsForEvent({ ...event, activityIds }, activities)
      : event.divisions;
    if (has === shouldHave && (divisions?.length ?? 0) === (event.divisions?.length ?? 0)) return event;
    changed = true;
    return {
      ...event,
      activityIds,
      ...(divisions?.length ? { divisions } : {}),
      updatedAt: now,
    };
  });
  if (changed) writeEvents(next);
}

export function renameRefereeEventDivision(eventId: string, oldName: string, newName: string): void {
  const now = new Date().toISOString();
  let changed = false;
  const events = readAllEvents().map((event) => {
    if (event.id !== eventId) return event;
    const source = event.divisions?.find((division) => division.name === oldName);
    if (event.deletedAt || !source || !event.divisions) return event;
    const target = event.divisions.find((division) => division.name === newName);
    const merged = { ...source, ...target, name: newName, fees: { ...source.fees, ...target?.fees } };
    const divisions = readDivisions(event.divisions.map((division) =>
      division === source || division === target ? merged : division,
    ));
    changed = true;
    return { ...event, divisions, updatedAt: now };
  });
  if (changed) writeEvents(events);
}

export function eventForActivity(
  events: RefereeEvent[],
  activityId: string,
): RefereeEvent | undefined {
  return events.find((event) => event.activityIds.includes(activityId));
}

export function indexRefereeEventsByActivity(events: RefereeEvent[]): Map<string, RefereeEvent> {
  const linked = new Map<string, RefereeEvent>();
  for (const event of events) {
    for (const activityId of event.activityIds) {
      if (!linked.has(activityId)) linked.set(activityId, event);
    }
  }
  return linked;
}

export function renameRefereeEvents(oldName: string, newName: string): void {
  const from = oldName.trim();
  const to = newName.trim();
  if (!from || !to || from === to) return;
  const now = new Date().toISOString();
  let changed = false;
  const next = readAllEvents().map((event) => {
    if (event.deletedAt) return event;
    if (event.name.trim() !== from) return event;
    changed = true;
    return { ...event, name: to, updatedAt: now };
  });
  if (changed) writeEvents(next);
}
