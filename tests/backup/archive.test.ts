import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  BackupError,
  BACKUP_SCHEMA_VERSION,
  buildActivitiesCsv,
  buildBackupZip,
  clearLocalData,
  parseBackupZip,
  restoreBackup,
} from '../../src/core/backup/archive';
import {
  ACTIVITIES_KEY,
  PLANS_KEY,
  PROFILE_KEY,
  SYNC_TOKEN_KEY,
  type StorageLike,
} from '../../src/core/sync/localStore';
import { saveSyncConfig, setSyncToken } from '../../src/core/sync/browserSync';

class FakeStorage implements StorageLike {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  seed(key: string, value: unknown): void {
    this.data.set(key, JSON.stringify(value));
  }
  read<T>(key: string): T | null {
    const raw = this.data.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }
}

function seeded(): FakeStorage {
  const storage = new FakeStorage();
  storage.seed(ACTIVITIES_KEY, [
    {
      id: 'a1',
      title: '晨跑, 带逗号',
      notes: '第一行\n第二行',
      startAt: '2026-12-20T08:00:00+08:00',
      sport: 'running',
      kind: 'training',
      durationSec: 1800,
      distanceM: 5000,
      tags: ['晨跑', '有氧'],
      updatedAt: '2026-12-20T08:30:00+08:00',
    },
  ]);
  storage.seed(PLANS_KEY, {
    plans: [{ id: 'p1', title: '计划', startDate: '2026-12-21', updatedAt: '2026-12-20T09:00:00.000Z' }],
    sessions: [{ id: 's1', planId: 'p1', date: '2026-12-21', order: 0, updatedAt: '2026-12-20T09:00:00.000Z' }],
  });
  storage.seed(PROFILE_KEY, { schemaVersion: 2, nickname: '一政', updatedAt: '2026-12-19T00:00:00.000Z' });
  storage.seed('boji.coach', {
    provider: 'deepseek',
    style: 'encouraging',
    coachName: '教练',
    apiKey: 'sk-secret-key',
  });
  storage.seed('boji.recordTags.v1', [{ name: '晨跑', sport: 'running' }]);
  storage.seed('boji.raceShortcuts.v1', {
    running: { events: [{ name: '海湾半马', lastUsedAt: '2026-12-01T00:00:00.000Z', pinned: true }] },
  });
  storage.seed('boji.gym.customExercises.v1', [
    { id: 'c1', name: '壶铃摇摆', bodyPart: 'core', measure: 'reps', createdAt: '2026-12-01T00:00:00.000Z' },
  ]);
  storage.seed('boji.gym.exerciseOrder.v1', { core: ['c1'] });
  storage.seed('boji.refereeEvents.v1', [
    {
      id: 'e1',
      name: '甲超',
      format: '11v11',
      fees: {},
      activityIds: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      schemaVersion: 1,
    },
  ]);
  storage.seed('boji.chat.threads.v1', [
    {
      id: 't1',
      createdAt: '2026-12-23T12:00:00.000Z',
      updatedAt: '2026-12-23T12:05:00.000Z',
      title: '周总结',
      messages: [{ id: 'm1', role: 'user', content: '你好', createdAt: '2026-12-23T12:00:00.000Z' }],
    },
  ]);
  storage.data.set('boji.theme', 'dark');
  storage.data.set('boji.language', 'zh');
  storage.data.set('boji.showImprovement', '1');
  setSyncToken('github_pat_secret', storage);
  saveSyncConfig({ enabled: true, repo: 'o/r' }, storage);
  return storage;
}

describe('backup archive', () => {
  it('builds a zip with manifest and data files but no secrets', () => {
    const storage = seeded();
    const zip = buildBackupZip(storage, new Date('2026-12-23T00:00:00.000Z'));
    const files = unzipSync(zip);
    const names = Object.keys(files);
    expect(names).toContain('manifest.json');
    expect(names).toContain('activities.json');
    expect(names).toContain('plans.json');
    expect(names).toContain('profile.json');
    expect(names).toContain('gear.json');
    expect(names).toContain('race-types.json');
    expect(names).toContain('settings.json');
    expect(names).toContain('tags.json');
    expect(names).toContain('race-shortcuts.json');
    expect(names).toContain('gym.json');
    expect(names).toContain('referee-events.json');
    expect(names).toContain('chats.json');
    expect(names).toContain('README.txt');

    const settings = JSON.parse(strFromU8(files['settings.json']!));
    expect(settings.coach.style).toBe('encouraging');
    expect(settings.coach.coachName).toBe('教练');
    expect(settings.coach.apiKey).toBeUndefined();

    const manifest = JSON.parse(strFromU8(files['manifest.json']!));
    expect(manifest.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(manifest.counts.activities).toBe(1);

    for (const data of Object.values(files)) {
      const text = strFromU8(data);
      expect(text).not.toContain('sk-secret-key');
      expect(text).not.toContain('github_pat_secret');
    }
  });

  it('parses its own archive', () => {
    const storage = seeded();
    const parsed = parseBackupZip(buildBackupZip(storage));
    expect(parsed.activities).toHaveLength(1);
    expect(parsed.plans.plans).toHaveLength(1);
    expect(parsed.plans.sessions).toHaveLength(1);
    expect(parsed.profile?.nickname).toBe('一政');
    expect(parsed.settings.coach?.style).toBe('encouraging');
    expect(parsed.settings.theme).toBe('dark');
    expect(parsed.settings.language).toBe('zh');
    expect(parsed.settings.showImprovement).toBe(true);
    expect(parsed.tags).toHaveLength(1);
    expect(parsed.raceShortcuts.running).toBeTruthy();
    expect(parsed.gym.customExercises).toHaveLength(1);
    expect(parsed.gym.exerciseOrder).toEqual({ core: ['c1'] });
    expect(parsed.refereeEvents).toHaveLength(1);
    expect(parsed.chats).toHaveLength(1);
  });

  it('restores settings and user content without overwriting a local API key', () => {
    const parsed = parseBackupZip(buildBackupZip(seeded()));
    const target = new FakeStorage();
    target.seed('boji.coach', { provider: 'openai', apiKey: 'sk-local-key' });
    restoreBackup(target, parsed, 'overwrite');
    const coach = JSON.parse(target.getItem('boji.coach') ?? '{}');
    expect(coach.style).toBe('encouraging');
    expect(coach.apiKey).toBe('sk-local-key');
    expect(target.getItem('boji.theme')).toBe('dark');
    expect(target.getItem('boji.language')).toBe('zh');
    expect(JSON.parse(target.getItem('boji.recordTags.v1') ?? '[]')).toHaveLength(1);
    expect(JSON.parse(target.getItem('boji.chat.threads.v1') ?? '[]')).toHaveLength(1);
  });

  it('rejects archives from a newer schema', () => {
    const zip = zipSync({
      'manifest.json': strToU8(JSON.stringify({ schemaVersion: BACKUP_SCHEMA_VERSION + 1 })),
    });
    expect(() => parseBackupZip(zip)).toThrow(BackupError);
    try {
      parseBackupZip(zip);
    } catch (error) {
      expect((error as BackupError).code).toBe('newer-version');
    }
  });

  it('merges by updatedAt and overwrites on request', () => {
    const source = seeded();
    const parsed = parseBackupZip(buildBackupZip(source));

    const target = new FakeStorage();
    target.seed(ACTIVITIES_KEY, [
      { id: 'a1', title: '本地较新', updatedAt: '2026-12-24T00:00:00.000Z' },
      { id: 'a2', title: '只在本地', updatedAt: '2026-12-21T00:00:00.000Z' },
    ]);
    const merged = restoreBackup(target, parsed, 'merge');
    const mergedActivities = target.read<Array<{ id: string; title: string }>>(ACTIVITIES_KEY) ?? [];
    expect(mergedActivities.find((item) => item.id === 'a1')?.title).toBe('本地较新');
    expect(mergedActivities.some((item) => item.id === 'a2')).toBe(true);
    expect(merged.activities).toBe(2);

    restoreBackup(target, parsed, 'overwrite');
    const overwritten = target.read<Array<{ id: string }>>(ACTIVITIES_KEY) ?? [];
    expect(overwritten.map((item) => item.id)).toEqual(['a1']);
  });

  it('exports CSV with escaping and only active records', () => {
    const storage = seeded();
    const activities = storage.read<Array<Record<string, unknown>>>(ACTIVITIES_KEY) ?? [];
    storage.seed(ACTIVITIES_KEY, [
      ...activities,
      { id: 'a2', title: '已删除', deletedAt: '2026-12-21T00:00:00.000Z' },
    ]);
    const csv = buildActivitiesCsv(storage);
    expect(csv.startsWith('﻿id,date,startAt')).toBe(true);
    expect(csv).toContain('"晨跑, 带逗号"');
    expect(csv).toContain('"第一行\n第二行"');
    expect(csv).not.toContain('已删除');
  });

  it('clears data but keeps sync config unless asked', () => {
    const storage = seeded();
    clearLocalData(storage);
    expect(storage.getItem(ACTIVITIES_KEY)).toBeNull();
    expect(storage.getItem(PLANS_KEY)).toBeNull();
    expect(storage.getItem(PROFILE_KEY)).toBeNull();
    expect(storage.getItem(SYNC_TOKEN_KEY)).toBe('github_pat_secret');
    expect(storage.getItem('boji.sync.config.v1')).toContain('"repo":"o/r"');

    clearLocalData(storage, true);
    expect(storage.getItem(SYNC_TOKEN_KEY)).toBeNull();
  });
});
