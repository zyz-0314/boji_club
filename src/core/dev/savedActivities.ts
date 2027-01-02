import type { Activity, SportType } from '../models/activity';
import { refereeEventTitle, refereeMatchDisplay } from '../refereeEvents/calc';
import { mockActivities } from './mockData';

const STORAGE_KEY = 'boji.activities.v1';

function persist(activities: Activity[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(activities));
  } catch {
    // Storage can be unavailable (private mode, quota); the UI stays functional.
  }
}

function loadAllSavedActivities(): Activity[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Activity[]) : [];
  } catch {
    return [];
  }
}

/** Active activities only; tombstones stay in storage for GitHub sync. */
export function loadSavedActivities(): Activity[] {
  return loadAllSavedActivities().filter((activity) => !activity.deletedAt);
}

export function allActivities(): Activity[] {
  const saved = loadSavedActivities();
  const savedIds = new Set(saved.map((activity) => activity.id));
  return [...saved, ...mockActivities.filter((activity) => !savedIds.has(activity.id))];
}

export function saveActivity(activity: Activity): void {
  const saved = loadAllSavedActivities();
  const exists = saved.some((entry) => entry.id === activity.id);
  const next: Activity = { ...activity };
  if (next.deletedAt) delete next.deletedAt;
  persist(
    exists
      ? saved.map((entry) => (entry.id === activity.id ? next : entry))
      : [next, ...saved],
  );
}

export function removeSavedActivity(activityId: string): void {
  const saved = loadAllSavedActivities();
  if (!saved.some((entry) => entry.id === activityId)) return;
  const now = new Date().toISOString();
  persist(
    saved.map((entry) =>
      entry.id === activityId ? { ...entry, deletedAt: now, updatedAt: now } : entry,
    ),
  );
}

export function findSavedActivityByPlanSession(sessionId: string): Activity | undefined {
  return loadSavedActivities().find((activity) => activity.planSessionId === sessionId);
}

export function updateSavedActivities(updater: (activity: Activity) => Activity): void {
  const saved = loadAllSavedActivities();
  let changed = false;
  const next = saved.map((entry) => {
    if (entry.deletedAt) return entry;
    const updated = updater(entry);
    if (updated !== entry) changed = true;
    return updated;
  });
  if (changed) persist(next);
}

function withEventName(activity: Activity, newName: string, now: string, previousEventName?: string): Activity {
  const referee = activity.sport === 'referee' && activity.sportData.sport === 'referee'
    ? activity.sportData
    : undefined;
  const subEvent = referee ? refereeMatchDisplay(activity, previousEventName).subEvent : undefined;
  const oldEventName = activity.race?.eventName ?? activity.title ?? '';
  const oldDisplay = refereeEventTitle(oldEventName, subEvent);
  const nextDisplay = refereeEventTitle(newName, subEvent);
  const titleFollowsEvent =
    activity.title == null || activity.title === oldEventName || activity.title === oldDisplay;
  return {
    ...activity,
    title: titleFollowsEvent ? nextDisplay : activity.title,
    race: activity.race ? { ...activity.race, eventName: newName } : activity.race,
    sportData: referee && subEvent && !referee.data.subEvent?.trim()
      ? { sport: 'referee', data: { ...referee.data, subEvent } }
      : activity.sportData,
    updatedAt: now,
  };
}

export function renameSavedEventActivities(
  sport: SportType,
  oldName: string,
  newName: string,
): void {
  const now = new Date().toISOString();
  updateSavedActivities((activity) => {
    if (activity.sport !== sport || activity.kind !== 'race') return activity;
    const matches = activity.race?.eventName === oldName || activity.title === oldName;
    return matches ? withEventName(activity, newName, now) : activity;
  });
}

export function preserveLegacyRefereeDivisions(
  activityIds: ReadonlySet<string>,
  previousEventName: (activityId: string) => string | undefined,
): void {
  const now = new Date().toISOString();
  updateSavedActivities((activity) => {
    if (!activityIds.has(activity.id) || activity.sportData.sport !== 'referee' || activity.sportData.data.subEvent?.trim()) {
      return activity;
    }
    const subEvent = refereeMatchDisplay(activity, previousEventName(activity.id)).subEvent;
    if (!subEvent) return activity;
    return {
      ...activity,
      sportData: { sport: 'referee', data: { ...activity.sportData.data, subEvent } },
      updatedAt: now,
    };
  });
}

export function renameLinkedEventActivities(activityIds: string[], newName: string, previousEventName?: string): void {
  if (activityIds.length === 0) return;
  const ids = new Set(activityIds);
  const now = new Date().toISOString();
  updateSavedActivities((activity) => {
    if (
      !ids.has(activity.id) ||
      activity.kind !== 'race' ||
      activity.sport !== 'referee'
    ) {
      return activity;
    }
    return withEventName(activity, newName, now, previousEventName);
  });
}

export function renameSavedVenueActivities(
  sport: SportType,
  oldName: string,
  newName: string,
): void {
  const now = new Date().toISOString();
  updateSavedActivities((activity) => {
    if (activity.sport !== sport || activity.locationName !== oldName) return activity;
    return { ...activity, locationName: newName, updatedAt: now };
  });
}

export function renameSavedRefereeDivisionActivities(
  scope: { activityIds: ReadonlySet<string>; eventName: string },
  oldName: string,
  newName: string,
): void {
  const now = new Date().toISOString();
  updateSavedActivities((activity) => {
    if (!scope.activityIds.has(activity.id) || activity.sportData.sport !== 'referee') return activity;
    const data = activity.sportData.data;
    if (refereeMatchDisplay(activity, scope.eventName).subEvent !== oldName) return activity;
    const eventName = activity.race?.eventName ?? '';
    const oldDisplay = refereeEventTitle(eventName, oldName);
    const nextDisplay = refereeEventTitle(scope.eventName, newName);
    const titleFollowsSubEvent = activity.title == null || activity.title === oldDisplay ||
      activity.title === refereeEventTitle(scope.eventName, oldName);
    return {
      ...activity,
      title: titleFollowsSubEvent ? nextDisplay : activity.title,
      sportData: {
        sport: 'referee',
        data: { ...data, subEvent: newName },
      },
      updatedAt: now,
    };
  });
}

export function renameSavedTeamActivities(
  sport: SportType,
  oldName: string,
  newName: string,
): void {
  const now = new Date().toISOString();
  updateSavedActivities((activity) => {
    if (activity.sport !== sport) return activity;
    if (activity.sportData.sport === 'referee') {
      const data = activity.sportData.data;
      const home = data.homeTeam === oldName;
      const away = data.awayTeam === oldName;
      if (!home && !away) return activity;
      return {
        ...activity,
        sportData: {
          sport: 'referee',
          data: {
            ...data,
            ...(home ? { homeTeam: newName } : {}),
            ...(away ? { awayTeam: newName } : {}),
          },
        },
        updatedAt: now,
      };
    }
    if (activity.sportData.sport === 'football') {
      const data = activity.sportData.data;
      const teamName = data.teamName === oldName;
      const opponent = data.opponent === oldName;
      if (!teamName && !opponent) return activity;
      return {
        ...activity,
        sportData: {
          sport: 'football',
          data: {
            ...data,
            ...(teamName ? { teamName: newName } : {}),
            ...(opponent ? { opponent: newName } : {}),
          },
        },
        updatedAt: now,
      };
    }
    return activity;
  });
}
