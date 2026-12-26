import { describe, expect, it } from 'vitest';
import type { AthleteGoal, AthleteProfile, ManualRecord } from '../../src/core/models/profile';
import { goalsForCoach, isGoalExpired } from '../../src/core/profile/goals';
import { normalizeProfile, profileIsEmpty } from '../../src/core/profile/normalize';
import {
  parseDurationInput,
  validateGoal,
  validateManualRecord,
  validateProfile,
} from '../../src/core/profile/validation';

describe('normalizeProfile', () => {
  it('returns a safe v2 profile from junk', () => {
    expect(normalizeProfile(null)).toEqual({ schemaVersion: 2 });
    expect(profileIsEmpty(normalizeProfile({ hello: 'world' }))).toBe(true);
  });

  it('migrates v1 goals, weekly days and personal records', () => {
    const migrated = normalizeProfile({
      nickname: '一政',
      primarySport: 'running',
      weeklyTrainingDays: 4,
      goals: ['12 月半马 1:45'],
      personalRecords: { '5 km': 1299 },
    });
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.weeklyTrainingDays).toBe(4);
    expect(migrated.goals?.[0]).toMatchObject({
      title: '12 月半马 1:45',
      target: { kind: 'text', text: '12 月半马 1:45' },
    });
    expect(migrated.manualRecords?.[0]).toMatchObject({
      label: '5 km',
      metric: 'custom',
      value: 1299,
    });
  });

  it('deduplicates sports and clamps secondary sports', () => {
    const profile = normalizeProfile({
      primarySport: 'running',
      secondarySports: ['football', 'football', 'running', 'strength', 'hiking', 'other'],
    });
    expect(profile.secondarySports).toEqual(['football', 'strength', 'hiking']);
  });
});

describe('validation', () => {
  it('parses the three supported time shapes', () => {
    expect(parseDurationInput('1:45')).toBe(6300);
    expect(parseDurationInput('1:45:00')).toBe(6300);
    expect(parseDurationInput('43:20')).toBe(2600);
    expect(parseDurationInput('21:34')).toBe(1294);
    expect(parseDurationInput('1:99')).toBeNull();
    expect(parseDurationInput('abc')).toBeNull();
  });

  it('validates body ranges and max HR ordering', () => {
    const profile: AthleteProfile = {
      schemaVersion: 2,
      body: {
        birthYear: 1990,
        heightCm: 178,
        weightKg: 68.5,
        restingHr: 100,
        maxHr: 100,
      },
    };
    const errors = validateProfile(profile, new Date('2026-12-07T00:00:00Z'));
    expect(errors.maxHr).toBe('profile.errors.maxHrBelowResting');
    expect(validateProfile({ schemaVersion: 2, body: { heightCm: 300 } }).heightCm).toBe(
      'profile.errors.heightRange',
    );
  });

  it('validates a goal target and note', () => {
    const baseGoal: AthleteGoal = {
      id: 'goal-1',
      title: '城市半马',
      sport: 'running',
      target: { kind: 'time', seconds: 0 },
      status: 'active',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    expect(validateGoal(baseGoal).target).toBe('profile.errors.targetTimeInvalid');
    expect(validateGoal({ ...baseGoal, title: '' }).title).toBe(
      'profile.errors.goalNameRequired',
    );
    expect(
      validateGoal({
        ...baseGoal,
        target: { kind: 'time', seconds: 6300 },
        note: 'x'.repeat(121),
      }).note,
    ).toBe('profile.errors.goalNoteTooLong');
  });

  it('validates a manual record date and value', () => {
    const record: ManualRecord = {
      id: 'record-1',
      sport: 'running',
      metricKey: 'road_10k',
      label: '10 km',
      metric: 'time',
      value: 2600,
      achievedOn: '2099-01-01',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect(validateManualRecord(record, '2026-12-07').achievedOn).toBe(
      'profile.errors.recordDateFuture',
    );
    expect(validateManualRecord({ ...record, value: 0 }, '2026-12-07').value).toBe(
      'profile.errors.recordValueInvalid',
    );
  });

  it('derives expiry and keeps only current goals for the coach', () => {
    const base: AthleteGoal = {
      id: 'goal-expired',
      title: '过期目标',
      sport: 'running',
      targetDate: '2026-01-01',
      target: { kind: 'text', text: '完赛' },
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const current: AthleteGoal = {
      ...base,
      id: 'goal-current',
      title: '当前目标',
      targetDate: '2026-12-20',
    };
    expect(isGoalExpired(base, '2026-12-07')).toBe(true);
    expect(isGoalExpired(current, '2026-12-07')).toBe(false);
    expect(goalsForCoach([base, current], '2026-12-07').map((goal) => goal.id)).toEqual([
      'goal-current',
    ]);
  });
});
