import { describe, expect, it } from 'vitest';
import type { Activity, ActivityDraft } from '../../src/core/models/activity';
import { findDuplicates } from '../../src/core/import/dedupe';

const baseDraft: ActivityDraft = {
  kind: 'training',
  sport: 'running',
  startAt: '2026-12-06T07:30:00+08:00',
  durationSec: 2900,
  distanceM: 8020,
  timezone: 'Asia/Shanghai',
  source: 'manual',
  metrics: {},
  tags: [],
  improvementAreas: [],
  gearIds: [],
  sportData: { sport: 'running', data: {} },
};

function existing(overrides: Partial<Activity> = {}): Activity {
  return {
    ...baseDraft,
    id: 'existing-1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    schemaVersion: 1,
    ...overrides,
  } as Activity;
}

function draft(overrides: Partial<ActivityDraft> = {}): ActivityDraft {
  return { ...baseDraft, ...overrides };
}

describe('dedupe', () => {
  it('L1: same source + sourceId wins over everything', () => {
    const result = findDuplicates(
      draft({ source: 'coros_mcp', sourceId: 'remote-42', durationSec: 9999 }),
      [existing({ source: 'coros_mcp', sourceId: 'remote-42' })],
    );
    expect(result.level).toBe('L1');
    expect(result.matches).toHaveLength(1);
  });

  it('L2: within 3 min, 3% distance and 5% duration', () => {
    const result = findDuplicates(
      draft({
        startAt: '2026-12-06T07:32:00+08:00',
        distanceM: 8020 * 1.02,
        durationSec: 2900 * 1.04,
      }),
      [existing()],
    );
    expect(result.level).toBe('L2');
  });

  it('downgrades a 5% distance drift to L3', () => {
    const result = findDuplicates(draft({ distanceM: 8020 * 1.05 }), [existing()]);
    expect(result.level).toBe('L3');
  });

  it('returns none when distance drifts more than 10%', () => {
    const result = findDuplicates(draft({ distanceM: 8020 * 1.2 }), [existing()]);
    expect(result.level).toBe('none');
  });

  it('L3: within 30 min and 10% distance', () => {
    const result = findDuplicates(
      draft({ startAt: '2026-12-06T07:50:00+08:00', distanceM: 8020 * 1.08 }),
      [existing()],
    );
    expect(result.level).toBe('L3');
  });

  it('falls back to duration similarity when distance is missing', () => {
    const result = findDuplicates(draft({ distanceM: undefined }), [existing()]);
    expect(result.level).toBe('L3');
  });

  it('ignores a different sport', () => {
    const result = findDuplicates(draft({ sport: 'cycling' }), [existing()]);
    expect(result.level).toBe('none');
  });

  it('ignores soft-deleted activities', () => {
    const result = findDuplicates(draft(), [
      existing({ deletedAt: '2026-12-07T00:00:00.000Z' }),
    ]);
    expect(result.level).toBe('none');
    expect(result.matches).toHaveLength(0);
  });
});
