import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addRecordTag,
  deleteRecordTag,
  listRecordTags,
  manualTagsFor,
  renameRecordTag,
} from '../../src/core/dev/recordTags';

const ACTIVITIES_KEY = 'boji.activities.v1';
const TAGS_KEY = 'boji.recordTags.v1';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

function seedActivities(entries: { id: string; sport: string; tags: string[] }[]) {
  localStorage.setItem(
    ACTIVITIES_KEY,
    JSON.stringify(
      entries.map((entry) => ({
        ...entry,
        startAt: '2026-12-01T08:00:00.000Z',
      })),
    ),
  );
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

describe('record tags', () => {
  it('aggregates tags with counts and sports', () => {
    seedActivities([
      { id: 'a1', sport: 'running', tags: ['晨跑', '节奏跑'] },
      { id: 'a2', sport: 'football', tags: ['晨跑'] },
    ]);
    const tags = listRecordTags();
    expect(tags.map((tag) => [tag.name, tag.count])).toEqual([
      ['晨跑', 2],
      ['节奏跑', 1],
    ]);
    expect(tags[0].sports.sort()).toEqual(['football', 'running']);
  });

  it('lists manually added tags even without records', () => {
    addRecordTag('  自定义  ');
    addRecordTag('自定义');
    expect(JSON.parse(localStorage.getItem(TAGS_KEY) ?? '[]')).toEqual([{ name: '自定义' }]);
    const tags = listRecordTags();
    expect(tags).toHaveLength(1);
    expect(tags[0]).toMatchObject({ name: '自定义', count: 0, sports: [], manual: true });
  });

  it('keeps the manual scope and only suggests it for matching records', () => {
    addRecordTag('联赛专用', { kind: 'race', sport: 'football' });
    addRecordTag('晨跑', { kind: 'training' });
    addRecordTag('通用');
    expect(manualTagsFor('race', 'football')).toEqual(['联赛专用', '通用']);
    expect(manualTagsFor('training', 'running')).toEqual(['晨跑', '通用']);
    expect(manualTagsFor('race', 'running')).toEqual(['通用']);
  });

  it('updates the scope when the same name is added again', () => {
    addRecordTag('晨跑', { kind: 'training', sport: 'running' });
    addRecordTag('晨跑', { sport: 'hiking' });
    expect(JSON.parse(localStorage.getItem(TAGS_KEY) ?? '[]')).toEqual([
      { name: '晨跑', sport: 'hiking' },
    ]);
    expect(manualTagsFor('training', 'hiking')).toEqual(['晨跑']);
    expect(manualTagsFor('training', 'running')).toEqual([]);
  });

  it('reads legacy string entries as general tags', () => {
    localStorage.setItem(TAGS_KEY, JSON.stringify(['旧标签']));
    expect(manualTagsFor('race', 'running')).toEqual(['旧标签']);
    expect(listRecordTags()[0]).toMatchObject({ name: '旧标签', manual: true });
  });

  it('renames a tag across records and the manual list', () => {
    seedActivities([{ id: 'a1', sport: 'running', tags: ['晨跑', '节奏跑'] }]);
    addRecordTag('晨跑');
    renameRecordTag('晨跑', '慢跑');
    const stored = JSON.parse(localStorage.getItem(ACTIVITIES_KEY) ?? '[]');
    expect(stored[0].tags).toEqual(['慢跑', '节奏跑']);
    expect(JSON.parse(localStorage.getItem(TAGS_KEY) ?? '[]')).toEqual([{ name: '慢跑' }]);
    expect(listRecordTags().map((tag) => tag.name)).toEqual(['慢跑', '节奏跑']);
  });

  it('deletes a tag from records and the manual list', () => {
    seedActivities([
      { id: 'a1', sport: 'running', tags: ['晨跑', '节奏跑'] },
      { id: 'a2', sport: 'running', tags: ['晨跑'] },
    ]);
    addRecordTag('晨跑');
    deleteRecordTag('晨跑');
    const stored = JSON.parse(localStorage.getItem(ACTIVITIES_KEY) ?? '[]');
    expect(stored.map((activity: { tags: string[] }) => activity.tags)).toEqual([
      ['节奏跑'],
      [],
    ]);
    expect(JSON.parse(localStorage.getItem(TAGS_KEY) ?? '[]')).toEqual([]);
  });
});
