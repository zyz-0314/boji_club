import { describe, expect, it } from 'vitest';
import { compareRecords, mergeRecords } from '../../src/core/sync/merge';
import type { SyncRecord } from '../../src/core/sync/types';

function record(
  id: string,
  updatedAt: string,
  deviceId = 'device-a',
  extra: Record<string, unknown> = {},
): SyncRecord {
  return { id, updatedAt, deviceId, ...extra };
}

describe('compareRecords', () => {
  it('orders by updatedAt', () => {
    const older = record('a', '2026-12-06T09:00:00.000Z');
    const newer = record('a', '2026-12-06T10:00:00.000Z');
    expect(compareRecords(newer, older)).toBeGreaterThan(0);
    expect(compareRecords(older, newer)).toBeLessThan(0);
  });

  it('breaks an exact tie by device id', () => {
    const a = record('a', '2026-12-06T10:00:00.000Z', 'device-a');
    const b = record('a', '2026-12-06T10:00:00.000Z', 'device-b');
    expect(compareRecords(b, a)).toBeGreaterThan(0);
    expect(compareRecords(a, b)).toBeLessThan(0);
    expect(compareRecords(a, a)).toBe(0);
  });
});

describe('mergeRecords', () => {
  it('takes the newer version on both sides', () => {
    const local = { a: record('a', '2026-12-06T09:00:00.000Z', 'device-a', { title: '本地' }) };
    const remote = { a: record('a', '2026-12-06T10:00:00.000Z', 'device-b', { title: '远程' }) };

    const outcome = mergeRecords(local, remote);
    expect(outcome.records.a?.title).toBe('远程');
    expect(outcome.remoteWon).toEqual(['a']);
    expect(outcome.localWon).toEqual([]);
  });

  it('keeps a newer local version', () => {
    const local = { a: record('a', '2026-12-06T11:00:00.000Z', 'device-a', { title: '本地' }) };
    const remote = { a: record('a', '2026-12-06T10:00:00.000Z', 'device-b', { title: '远程' }) };

    const outcome = mergeRecords(local, remote);
    expect(outcome.records.a?.title).toBe('本地');
    expect(outcome.remoteWon).toEqual([]);
    expect(outcome.localWon).toEqual(['a']);
  });

  it('adds remote-only records and keeps local-only records', () => {
    const local = { local: record('local', '2026-12-06T09:00:00.000Z') };
    const remote = { remote: record('remote', '2026-12-06T09:00:00.000Z') };

    const outcome = mergeRecords(local, remote);
    expect(outcome.records.local).toBeDefined();
    expect(outcome.records.remote).toBeDefined();
    expect(outcome.remoteWon).toEqual(['remote']);
    expect(outcome.localWon).toEqual(['local']);
  });

  it('treats a newer tombstone as the winner', () => {
    const local = { a: record('a', '2026-12-06T09:00:00.000Z', 'device-a', { deletedAt: null }) };
    const remote = {
      a: record('a', '2026-12-06T10:00:00.000Z', 'device-b', { deletedAt: '2026-12-06T10:00:00.000Z' }),
    };

    const outcome = mergeRecords(local, remote);
    expect(outcome.records.a?.deletedAt).toBe('2026-12-06T10:00:00.000Z');
    expect(outcome.remoteWon).toEqual(['a']);
  });

  it('lets a newer edit revive a deleted record', () => {
    const local = {
      a: record('a', '2026-12-06T11:00:00.000Z', 'device-a', { deletedAt: null }),
    };
    const remote = {
      a: record('a', '2026-12-06T10:00:00.000Z', 'device-b', { deletedAt: '2026-12-06T10:00:00.000Z' }),
    };

    const outcome = mergeRecords(local, remote);
    expect(outcome.records.a?.deletedAt).toBeNull();
    expect(outcome.localWon).toEqual(['a']);
  });
});
