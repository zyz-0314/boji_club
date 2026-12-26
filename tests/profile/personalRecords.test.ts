import { describe, expect, it } from 'vitest';
import type { Activity } from '../../src/core/models/activity';
import type { AthleteProfile } from '../../src/core/models/profile';
import {
  derivePersonalRecords,
  recordDisplayLabel,
} from '../../src/core/records/personalRecords';

function base(overrides: Partial<Activity> & { id: string }): Activity {
  return {
    kind: 'race',
    sport: 'running',
    startAt: '2026-10-12T07:00:00+08:00',
    durationSec: 6492,
    timezone: 'Asia/Shanghai',
    source: 'manual',
    metrics: {},
    tags: [],
    improvementAreas: [],
    gearIds: [],
    sportData: { sport: 'running', data: {} },
    raceType: 'half_marathon',
    raceTypeLabel: '半程马拉松',
    race: { eventName: '海湾半马', importance: 2 },
    createdAt: '2026-10-12T09:00:00+08:00',
    updatedAt: '2026-10-12T09:00:00+08:00',
    schemaVersion: 1,
    ...overrides,
  } as Activity;
}

function profile(overrides: Partial<AthleteProfile> = {}): AthleteProfile {
  return { schemaVersion: 2, ...overrides };
}

describe('derivePersonalRecords', () => {
  it('takes the fastest race time and ignores training runs', () => {
    const activities = [
      base({ id: 'race-a', durationSec: 6492 }),
      base({
        id: 'race-b',
        startAt: '2026-09-06T07:00:00+08:00',
        durationSec: 6420,
        race: { eventName: '秋季半马', importance: 1 },
      }),
      base({
        id: 'training-fast',
        kind: 'training',
        durationSec: 6000,
      }),
    ];
    const records = derivePersonalRecords(activities, profile());
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      metricKey: 'half_marathon',
      value: 6420,
      activityId: 'race-b',
      source: 'race',
    });
  });

  it('breaks a time tie with the earlier race', () => {
    const records = derivePersonalRecords(
      [
        base({ id: 'late', startAt: '2026-10-12T07:00:00+08:00', durationSec: 6300 }),
        base({ id: 'early', startAt: '2026-04-12T07:00:00+08:00', durationSec: 6300 }),
      ],
      profile(),
    );
    expect(records[0]?.activityId).toBe('early');
  });

  it('uses chip time before gun time and duration', () => {
    const records = derivePersonalRecords(
      [
        base({
          id: 'chip',
          race: { eventName: '海湾半马', importance: 2, chipTimeSec: 6000, gunTimeSec: 6060 },
          durationSec: 6100,
        }),
      ],
      profile(),
    );
    expect(records[0]?.value).toBe(6000);
  });

  it('picks the highest football rating, then a win over a draw', () => {
    const football = (id: string, rating: number, result: 'win' | 'draw', score: { us: number; them: number }) =>
      base({
        id,
        sport: 'football',
        raceType: 'football_5v5',
        raceTypeLabel: '五人制',
        performanceRating: rating,
        sportData: { sport: 'football', data: { result, score } },
        race: { eventName: id, importance: 1 },
      });
    const records = derivePersonalRecords(
      [
        football('draw-9', 9, 'draw', { us: 1, them: 1 }),
        football('win-8', 8, 'win', { us: 3, them: 1 }),
        football('win-9', 9, 'win', { us: 2, them: 0 }),
      ],
      profile({ primarySport: 'football' }),
    );
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      value: 9,
      activityId: 'win-9',
      detail: '2:0 胜',
    });
  });

  it('applies manual overrides and keeps the automatic value', () => {
    const records = derivePersonalRecords(
      [base({ id: 'auto', durationSec: 6492 })],
      profile({
        manualRecords: [
          {
            id: 'manual',
            sport: 'running',
            metricKey: 'half_marathon',
            label: '半马',
            metric: 'time',
            value: 6300,
            achievedOn: '2026-03-01',
            createdAt: '2026-03-01T00:00:00.000Z',
            updatedAt: '2026-03-01T00:00:00.000Z',
          },
        ],
      }),
    );
    expect(records[0]).toMatchObject({
      source: 'manual',
      value: 6300,
      automatic: { value: 6492, activityId: 'auto' },
    });
  });

  it('hides an automatic record and restores it with a manual record', () => {
    const hidden = derivePersonalRecords(
      [base({ id: 'auto' })],
      profile({ hiddenRecordKeys: ['running:half_marathon'] }),
    );
    expect(hidden[0]?.hidden).toBe(true);

    const restored = derivePersonalRecords(
      [base({ id: 'auto' })],
      profile({
        hiddenRecordKeys: ['running:half_marathon'],
        manualRecords: [
          {
            id: 'manual',
            sport: 'running',
            metricKey: 'half_marathon',
            label: '半马',
            metric: 'time',
            value: 6300,
            achievedOn: '2026-03-01',
            createdAt: '2026-03-01T00:00:00.000Z',
            updatedAt: '2026-03-01T00:00:00.000Z',
          },
        ],
      }),
    );
    expect(restored[0]?.hidden).toBeUndefined();
    expect(restored[0]?.source).toBe('manual');
  });
});

describe('recordDisplayLabel', () => {
  it('localises built-in race types and keeps custom labels', () => {
    const [running, custom] = derivePersonalRecords(
      [
        base({ id: 'auto' }),
        base({
          id: 'custom',
          sport: 'strength',
          raceType: undefined,
          raceTypeLabel: undefined,
          race: undefined,
          sportData: { sport: 'strength', data: { exercises: [] } },
        }),
      ],
      profile({
        manualRecords: [
          {
            id: 'squat',
            sport: 'strength',
            metricKey: 'custom:squat',
            label: '深蹲',
            metric: 'weight',
            value: 100,
            achievedOn: '2026-02-01',
            createdAt: '2026-02-01T00:00:00.000Z',
            updatedAt: '2026-02-01T00:00:00.000Z',
          },
        ],
      }),
    );
    expect(recordDisplayLabel(running!, 'en')).toBe('Half Marathon');
    expect(recordDisplayLabel(custom!, 'en')).toBe('深蹲');
  });
});
