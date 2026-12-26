import type { SyncDocKind, SyncRecord } from './types';

export const SINGLE_SHARD = 'main';

/**
 * `YYYY-MM` in the record's own timezone. Instants near midnight must land in
 * the month the athlete saw, not the UTC one.
 */
export function monthKey(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '1970-01';

  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
      }).formatToParts(date);
      const year = parts.find((part) => part.type === 'year')?.value;
      const month = parts.find((part) => part.type === 'month')?.value;
      if (year && month) return `${year}-${month}`;
    } catch {
      // Unknown IANA zone: fall through to UTC.
    }
  }

  return iso.slice(0, 7);
}

export function shardOf(kind: SyncDocKind, record: SyncRecord): string {
  if (kind === 'activities') {
    const startAt = typeof record.startAt === 'string' ? record.startAt : record.updatedAt;
    const timezone = typeof record.timezone === 'string' ? record.timezone : undefined;
    return monthKey(startAt, timezone);
  }

  if (kind === 'plans') {
    const startDate = typeof record.startDate === 'string' ? record.startDate : record.updatedAt;
    const year = startDate.slice(0, 4);
    return /^\d{4}$/.test(year) ? year : '1970';
  }

  if (kind === 'chats') {
    return monthKey(record.updatedAt);
  }

  return SINGLE_SHARD;
}

export function documentPath(kind: SyncDocKind, shard: string): string {
  switch (kind) {
    case 'profile':
      return 'profile.json';
    case 'gear':
      return 'gear.json';
    case 'race-types':
      return 'race-types.json';
    case 'plans':
      return `plans/${shard}.json`;
    case 'activities':
      return `activities/${shard}.json`;
    case 'settings':
      return 'settings.json';
    case 'tags':
      return 'tags.json';
    case 'race-shortcuts':
      return 'race-shortcuts.json';
    case 'gym':
      return 'gym.json';
    case 'referee-events':
      return 'referee-events.json';
    case 'chats':
      return `chats/${shard}.json`;
  }
}

/** Path relative to the repository root; null for files we do not own. */
export function documentLocation(relativePath: string): { kind: SyncDocKind; shard: string } | null {
  if (relativePath === 'profile.json') return { kind: 'profile', shard: SINGLE_SHARD };
  if (relativePath === 'gear.json') return { kind: 'gear', shard: SINGLE_SHARD };
  if (relativePath === 'race-types.json') return { kind: 'race-types', shard: SINGLE_SHARD };
  if (relativePath === 'settings.json') return { kind: 'settings', shard: SINGLE_SHARD };
  if (relativePath === 'tags.json') return { kind: 'tags', shard: SINGLE_SHARD };
  if (relativePath === 'race-shortcuts.json') return { kind: 'race-shortcuts', shard: SINGLE_SHARD };
  if (relativePath === 'gym.json') return { kind: 'gym', shard: SINGLE_SHARD };
  if (relativePath === 'referee-events.json') return { kind: 'referee-events', shard: SINGLE_SHARD };

  const plan = /^plans\/(\d{4})\.json$/.exec(relativePath);
  if (plan?.[1]) return { kind: 'plans', shard: plan[1] };

  const activity = /^activities\/(\d{4}-\d{2})\.json$/.exec(relativePath);
  if (activity?.[1]) return { kind: 'activities', shard: activity[1] };

  const chat = /^chats\/(\d{4}-\d{2})\.json$/.exec(relativePath);
  if (chat?.[1]) return { kind: 'chats', shard: chat[1] };

  return null;
}

export function joinRepoPath(prefix: string, relativePath: string): string {
  return prefix ? `${prefix}/${relativePath}` : relativePath;
}

export function stripRepoPath(prefix: string, repoPath: string): string | null {
  if (!prefix) return repoPath;
  const head = `${prefix}/`;
  return repoPath.startsWith(head) ? repoPath.slice(head.length) : null;
}
