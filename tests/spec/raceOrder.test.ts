import { describe, expect, it } from 'vitest';
import type { RaceTypeOption } from '../../src/core/models/raceTypes';
import { recordRaceTypeUse, sortRaceTypes } from '../../src/core/raceTypes/order';

function option(key: string, overrides: Partial<RaceTypeOption> = {}): RaceTypeOption {
  return {
    key,
    sport: 'running',
    labelZh: key,
    labelEn: key,
    defaultOrder: 10,
    builtin: true,
    useCount: 0,
    ...overrides,
  };
}

describe('race type ordering', () => {
  it('falls back to the default order', () => {
    const sorted = sortRaceTypes([
      option('b', { defaultOrder: 20 }),
      option('a', { defaultOrder: 10 }),
    ]);
    expect(sorted.map((item) => item.key)).toEqual(['a', 'b']);
  });

  it('manual order overrides usage and recency', () => {
    const sorted = sortRaceTypes([
      option('popular', { useCount: 99 }),
      option('pinned', { manualOrder: 0 }),
    ]);
    expect(sorted.map((item) => item.key)).toEqual(['pinned', 'popular']);
  });

  it('orders by use count, then last used, then default order', () => {
    const sorted = sortRaceTypes([
      option('rare', { useCount: 1, lastUsedAt: '2026-12-01' }),
      option('often-old', { useCount: 5, lastUsedAt: '2026-11-01' }),
      option('often-new', { useCount: 5, lastUsedAt: '2026-12-05' }),
      option('tie-a', { defaultOrder: 10 }),
      option('tie-b', { defaultOrder: 20 }),
    ]);
    expect(sorted.map((item) => item.key)).toEqual([
      'often-new',
      'often-old',
      'rare',
      'tie-a',
      'tie-b',
    ]);
  });

  it('records a selection without mutating the input', () => {
    const input = [option('a'), option('b')];
    const next = recordRaceTypeUse(input, 'b', '2026-12-12T10:00:00.000Z');
    expect(input[1].useCount).toBe(0);
    expect(next[1]).toMatchObject({ useCount: 1, lastUsedAt: '2026-12-12T10:00:00.000Z' });
  });
});
