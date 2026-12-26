import { describe, expect, it } from 'vitest';
import { buildTarget, isLocalOnly, parseRepoInput } from '../../src/core/sync/config';
import {
  documentLocation,
  documentPath,
  monthKey,
  shardOf,
  stripRepoPath,
} from '../../src/core/sync/shards';
import type { SyncRecord } from '../../src/core/sync/types';

describe('monthKey', () => {
  it('uses the record timezone, not UTC', () => {
    expect(monthKey('2026-11-30T17:30:00.000Z', 'Asia/Shanghai')).toBe('2026-12');
    expect(monthKey('2026-11-30T17:30:00.000Z', 'UTC')).toBe('2026-11');
  });

  it('falls back to the instant when the zone is unknown', () => {
    expect(monthKey('2026-12-06T10:00:00.000Z', 'Not/AZone')).toBe('2026-12');
  });
});

describe('shards', () => {
  const activity: SyncRecord = {
    id: 'a1',
    updatedAt: '2026-12-06T10:00:00.000Z',
    deviceId: 'device-a',
    startAt: '2026-12-06T08:00:00+08:00',
    timezone: 'Asia/Shanghai',
  };

  it('shards activities by local month and plans by year', () => {
    expect(shardOf('activities', activity)).toBe('2026-12');
    expect(shardOf('plans', { ...activity, startDate: '2027-01-04' })).toBe('2027');
    expect(shardOf('profile', activity)).toBe('main');
  });

  it('round-trips document paths', () => {
    expect(documentPath('activities', '2026-12')).toBe('activities/2026-12.json');
    expect(documentLocation('activities/2026-12.json')).toEqual({
      kind: 'activities',
      shard: '2026-12',
    });
    expect(documentPath('plans', '2026')).toBe('plans/2026.json');
    expect(documentLocation('plans/2026.json')).toEqual({ kind: 'plans', shard: '2026' });
    expect(documentLocation('profile.json')).toEqual({ kind: 'profile', shard: 'main' });
    expect(documentLocation('README.md')).toBeNull();
  });

  it('strips only the configured prefix', () => {
    expect(stripRepoPath('boji', 'boji/activities/2026-12.json')).toBe(
      'activities/2026-12.json',
    );
    expect(stripRepoPath('boji', 'other/activities/2026-12.json')).toBeNull();
    expect(stripRepoPath('', 'activities/2026-12.json')).toBe('activities/2026-12.json');
  });
});

describe('repo parsing', () => {
  it('accepts common GitHub address forms', () => {
    expect(parseRepoInput('o/r')).toEqual({ owner: 'o', repo: 'r' });
    expect(parseRepoInput('https://github.com/o/r')).toEqual({ owner: 'o', repo: 'r' });
    expect(parseRepoInput('https://github.com/o/r.git')).toEqual({ owner: 'o', repo: 'r' });
    expect(parseRepoInput('git@github.com:o/r.git')).toEqual({ owner: 'o', repo: 'r' });
    expect(parseRepoInput('  o/r/  ')).toEqual({ owner: 'o', repo: 'r' });
  });

  it('rejects anything that is not owner/repo', () => {
    expect(parseRepoInput('')).toBeNull();
    expect(parseRepoInput('onlyowner')).toBeNull();
    expect(parseRepoInput('a/b/c')).toBeNull();
    expect(parseRepoInput('https://gitlab.com/o/r')).toBeNull();
  });

  it('normalizes target defaults and local-only', () => {
    expect(
      buildTarget({ enabled: true, repo: 'o/r', branch: ' ', prefix: '/boji/' }),
    ).toEqual({ owner: 'o', repo: 'r', branch: 'main', prefix: 'boji' });
    expect(isLocalOnly({ enabled: true, repo: '  ', branch: 'main', prefix: '' })).toBe(true);
    expect(isLocalOnly({ enabled: true, repo: 'o/r', branch: 'main', prefix: '' })).toBe(false);
  });
});
