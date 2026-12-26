import { describe, expect, it } from 'vitest';
import { activitySchema } from '../../src/core/models/activity';

const base = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'training' as const,
  sport: 'running' as const,
  startAt: '2026-12-06T07:30:00+08:00',
  durationSec: 2400,
  timezone: 'Asia/Shanghai',
  source: 'manual' as const,
  metrics: {},
  tags: [],
  improvementAreas: [],
  gearIds: [],
  sportData: { sport: 'running' as const, data: {} },
  createdAt: '2026-12-06T00:00:00.000Z',
  updatedAt: '2026-12-06T00:00:00.000Z',
  schemaVersion: 1,
};

const race = {
  ...base,
  kind: 'race' as const,
  distanceM: 10000,
  raceType: 'road_10k',
  raceTypeLabel: '10 公里',
  race: { eventName: '城市 10K', importance: 1 as const },
};

const footballRace = {
  ...base,
  kind: 'race' as const,
  sport: 'football' as const,
  durationSec: 3600,
  raceType: 'football_9v9',
  raceTypeLabel: '九人制',
  performanceRating: 7,
  fatigueLevel: 6,
  sportData: {
    sport: 'football' as const,
    data: { position: 'CM', score: { us: 2, them: 1 } },
  },
  race: { eventName: '联赛第 3 轮', importance: 1 as const },
};

describe('activitySchema', () => {
  it('accepts a valid training record', () => {
    expect(activitySchema.safeParse(base).success).toBe(true);
  });

  it('rejects zero duration', () => {
    expect(activitySchema.safeParse({ ...base, durationSec: 0 }).success).toBe(false);
  });

  it('requires a race dossier and race type', () => {
    expect(activitySchema.safeParse({ ...race, race: undefined }).success).toBe(false);
    expect(activitySchema.safeParse({ ...race, raceType: undefined }).success).toBe(false);
  });

  it('accepts a complete football race', () => {
    expect(activitySchema.safeParse(footballRace).success).toBe(true);
  });

  it('requires position, score, self rating and fatigue for football races', () => {
    for (const patch of [
      { sportData: { sport: 'football', data: { score: { us: 1, them: 0 } } } },
      { sportData: { sport: 'football', data: { position: 'CM' } } },
      { performanceRating: undefined },
      { fatigueLevel: undefined },
    ]) {
      expect(activitySchema.safeParse({ ...footballRace, ...patch }).success).toBe(false);
    }
  });

  it('enforces notes and improvement area limits', () => {
    expect(activitySchema.safeParse({ ...base, notes: 'x'.repeat(5001) }).success).toBe(false);
    expect(
      activitySchema.safeParse({ ...base, improvementAreas: Array(11).fill('盘带') }).success,
    ).toBe(false);
    expect(
      activitySchema.safeParse({ ...base, improvementAreas: ['x'.repeat(31)] }).success,
    ).toBe(false);
  });
});
