import type { ActivityKind, SportType } from '@/core/models';
import { allActivities, saveActivity } from './savedActivities';

export interface ManualTagScope {
  kind?: ActivityKind;
  sport?: SportType;
}

export interface ManualTag extends ManualTagScope {
  name: string;
}

export interface RecordTagSummary extends ManualTag {
  count: number;
  lastUsedAt: string;
  sports: SportType[];
  manual: boolean;
}

const MANUAL_KEY = 'boji.recordTags.v1';
const ALL_SPORTS: SportType[] = [
  'running',
  'football',
  'referee',
  'strength',
  'cycling',
  'hiking',
  'other',
];

function isKind(value: unknown): value is ActivityKind {
  return value === 'training' || value === 'race';
}

function isSport(value: unknown): value is SportType {
  return typeof value === 'string' && (ALL_SPORTS as string[]).includes(value);
}

function cleanScope(scope: ManualTagScope): ManualTagScope {
  return {
    ...(isKind(scope.kind) ? { kind: scope.kind } : {}),
    ...(isSport(scope.sport) ? { sport: scope.sport } : {}),
  };
}

function readManualTags(): ManualTag[] {
  try {
    const raw = localStorage.getItem(MANUAL_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const tags = parsed.flatMap((value): ManualTag[] => {
      if (typeof value === 'string') {
        const name = value.trim();
        return name ? [{ name }] : [];
      }
      if (!value || typeof value !== 'object') return [];
      const record = value as Record<string, unknown>;
      const name = typeof record.name === 'string' ? record.name.trim() : '';
      if (!name) return [];
      return [
        {
          name,
          ...cleanScope({
            kind: isKind(record.kind) ? record.kind : undefined,
            sport: isSport(record.sport) ? record.sport : undefined,
          }),
        },
      ];
    });
    return [...new Map(tags.map((tag) => [tag.name, tag])).values()];
  } catch {
    return [];
  }
}

function writeManualTags(tags: ManualTag[]) {
  try {
    localStorage.setItem(MANUAL_KEY, JSON.stringify(tags));
  } catch {
    // 存储不可用时静默跳过，手动标签只是一层便利。
  }
}

export function listManualTags(): ManualTag[] {
  return readManualTags();
}

export function manualTagsFor(kind: ActivityKind, sport: SportType): string[] {
  return readManualTags()
    .filter((tag) => (!tag.kind || tag.kind === kind) && (!tag.sport || tag.sport === sport))
    .map((tag) => tag.name);
}

export function listRecordTags(): RecordTagSummary[] {
  const manual = new Map(readManualTags().map((tag) => [tag.name, tag]));
  const counts = new Map<string, { count: number; last: number; sports: Set<SportType> }>();
  for (const name of manual.keys()) {
    counts.set(name, { count: 0, last: 0, sports: new Set<SportType>() });
  }
  for (const activity of allActivities()) {
    const ts = new Date(activity.startAt).getTime();
    for (const tag of activity.tags) {
      const current = counts.get(tag) ?? { count: 0, last: 0, sports: new Set<SportType>() };
      counts.set(tag, {
        count: current.count + 1,
        last: Math.max(current.last, ts),
        sports: current.sports.add(activity.sport),
      });
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count || b[1].last - a[1].last)
    .map(([name, value]) => {
      const scope = cleanScope(manual.get(name) ?? {});
      return {
        name,
        count: value.count,
        lastUsedAt: value.last > 0 ? new Date(value.last).toISOString() : '',
        sports: [...value.sports],
        manual: manual.has(name),
        ...scope,
      };
    });
}

export function addRecordTag(name: string, scope: ManualTagScope = {}): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  const tags = readManualTags().filter((tag) => tag.name !== trimmed);
  writeManualTags([...tags, { name: trimmed, ...cleanScope(scope) }]);
}

export function renameRecordTag(from: string, to: string): void {
  const trimmed = to.trim();
  if (!trimmed || trimmed === from) return;
  const updatedAt = new Date().toISOString();
  for (const activity of allActivities()) {
    if (!activity.tags.includes(from)) continue;
    saveActivity({
      ...activity,
      tags: [...new Set(activity.tags.map((tag) => (tag === from ? trimmed : tag)))],
      updatedAt,
    });
  }
  const renamed = readManualTags().map((tag) =>
    tag.name === from ? { ...tag, name: trimmed } : tag,
  );
  writeManualTags([...new Map(renamed.map((tag) => [tag.name, tag])).values()]);
}

export function deleteRecordTag(name: string): void {
  const updatedAt = new Date().toISOString();
  for (const activity of allActivities()) {
    if (!activity.tags.includes(name)) continue;
    saveActivity({
      ...activity,
      tags: activity.tags.filter((tag) => tag !== name),
      updatedAt,
    });
  }
  writeManualTags(readManualTags().filter((tag) => tag.name !== name));
}
