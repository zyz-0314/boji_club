import { v4 as uuidv4 } from 'uuid';
import type {
  RefereeEvent,
  RefereeEventDraft,
  RefereeEventFees,
  RefereeEventFormat,
} from './types';

const STORAGE_KEY = 'boji.refereeEvents.v1';

function finiteNonNegative(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function readFormat(value: unknown): RefereeEventFormat {
  return value === '5v5' || value === '8v8' || value === '11v11' ? value : '5v5';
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
  return {
    id: raw.id,
    name: raw.name,
    ...(venues.length ? { venues } : {}),
    ...(typeof raw.startDate === 'string' && raw.startDate ? { startDate: raw.startDate } : {}),
    ...(typeof raw.endDate === 'string' && raw.endDate ? { endDate: raw.endDate } : {}),
    format: readFormat(raw.format),
    fees: readFees(raw.fees),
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
  const event: RefereeEvent = {
    id,
    name: input.name.trim(),
    ...(venues.length ? { venues } : {}),
    ...(input.startDate ? { startDate: input.startDate } : {}),
    ...(input.endDate ? { endDate: input.endDate } : {}),
    format: input.format,
    fees,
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
export function assignActivityToEvent(activityId: string, eventId: string | null): void {
  const events = readAllEvents();
  const now = new Date().toISOString();
  let changed = false;
  const next = events.map((event) => {
    if (event.deletedAt) return event;
    const has = event.activityIds.includes(activityId);
    const shouldHave = event.id === eventId;
    if (has === shouldHave) return event;
    changed = true;
    return {
      ...event,
      activityIds: shouldHave
        ? [...event.activityIds, activityId]
        : event.activityIds.filter((id) => id !== activityId),
      updatedAt: now,
    };
  });
  if (changed) writeEvents(next);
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
