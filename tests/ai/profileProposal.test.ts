import { describe, expect, it } from 'vitest';
import {
  buildUpdatedProfile,
  parseProfileProposal,
  proposeProfileTool,
  PROPOSE_PROFILE_TOOL_NAME,
} from '../../src/core/ai/profileProposal';
import { buildCoachSystemPrompt } from '../../src/core/ai/prompts/coach.v1';
import type { AthleteProfile, ManualRecord } from '../../src/core/models/profile';

const EMPTY: AthleteProfile = { schemaVersion: 2 };
const NOW = new Date('2026-12-11T09:00:00+08:00');

function proposal(args: unknown, profile: AthleteProfile = EMPTY) {
  const result = parseProfileProposal(args, profile, NOW);
  if ('error' in result) throw new Error(result.error);
  return result.proposal;
}

function error(args: unknown, profile: AthleteProfile = EMPTY) {
  const result = parseProfileProposal(args, profile, NOW);
  return 'error' in result ? result.error : null;
}

describe('profile proposal tool', () => {
  it('is exposed to the model with a stable name', () => {
    expect(proposeProfileTool.name).toBe(PROPOSE_PROFILE_TOOL_NAME);
    expect(proposeProfileTool.parameters).toMatchObject({ type: 'object' });
    expect(buildCoachSystemPrompt()).toContain(PROPOSE_PROFILE_TOOL_NAME);
  });
});

describe('parseProfileProposal', () => {
  it('collects basic profile fields and normalises training days', () => {
    const result = proposal({
      nickname: '一政',
      primarySport: 'running',
      trainingDays: [1, 3, 5, 3],
      constraints: '右膝髌腱敏感',
    });
    const fields = result.changes.map((change) =>
      change.kind === 'profile' ? change.change.field : change.kind,
    );
    expect(fields).toEqual(['nickname', 'primarySport', 'trainingDays', 'constraints']);
    const days = result.changes.find(
      (change) => change.kind === 'profile' && change.change.field === 'trainingDays',
    );
    expect(days && days.kind === 'profile' ? days.change.after : null).toEqual([1, 3, 5]);
  });

  it('parses body metrics and rejects out-of-range values', () => {
    const result = proposal({ body: { heightCm: 178, weightKg: 68.5, restingHr: 52 } });
    expect(result.changes).toHaveLength(3);
    expect(error({ body: { heightCm: 90 } })).toContain('身高');
    expect(error({ body: { restingHr: 50, maxHr: 40 } })).toContain('最大心率');
  });

  it('parses a running PB from a duration string', () => {
    const result = proposal({
      records: [
        { sport: 'running', raceType: 'road_5k', value: '21:34', eventName: '滨江 5K' },
      ],
    });
    const change = result.changes[0];
    expect(change.kind).toBe('record');
    if (change.kind !== 'record') return;
    expect(change.change.record.metric).toBe('time');
    expect(change.change.record.value).toBe(1294);
    expect(change.change.record.label).toBe('5 公里');
    expect(change.change.record.achievedOn).toBe('2026-12-11');
  });

  it('treats a strength value as kilograms, not a duration', () => {
    const result = proposal({
      records: [{ sport: 'strength', label: '深蹲', value: '90' }],
    });
    const change = result.changes[0];
    expect(change.kind === 'record' ? change.change.record.value : null).toBe(90);
    expect(change.kind === 'record' ? change.change.record.metricKey : null).toBe('custom:深蹲');
  });

  it('marks a replacement when the record key already exists', () => {
    const existing: ManualRecord = {
      id: 'm1',
      sport: 'running',
      metricKey: 'road_5k',
      label: '5 公里',
      metric: 'time',
      value: 1400,
      achievedOn: '2025-05-01',
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    };
    const profile: AthleteProfile = { schemaVersion: 2, manualRecords: [existing] };
    const result = proposal(
      { records: [{ sport: 'running', raceType: 'road_5k', value: '22:30' }] },
      profile,
    );
    const change = result.changes[0];
    expect(change.kind === 'record' ? change.change.replaced?.id : null).toBe('m1');
    const updated = buildUpdatedProfile(profile, result);
    expect(updated.manualRecords).toHaveLength(1);
    expect(updated.manualRecords?.[0].value).toBe(1350);
  });

  it('parses a goal with a time target', () => {
    const result = proposal({
      goals: [
        {
          title: '12 月半马 1:45',
          sport: 'running',
          raceType: 'half_marathon',
          targetDate: '2026-12-13',
          targetTime: '1:45:00',
        },
      ],
    });
    const change = result.changes[0];
    expect(change.kind).toBe('goal');
    if (change.kind !== 'goal') return;
    expect(change.change.goal.target).toEqual({ kind: 'time', seconds: 6300 });
    expect(change.change.goal.raceTypeLabel).toBe('半程马拉松');
    expect(buildUpdatedProfile(EMPTY, result).goals).toHaveLength(1);
  });

  it('rejects empty and invalid payloads', () => {
    expect(error({})).toBeTruthy();
    expect(error(null)).toBeTruthy();
    expect(
      error({ records: [{ sport: 'running', raceType: 'unknown', value: '20:00' }] }),
    ).toContain('raceType');
    expect(
      error({ records: [{ sport: 'football', value: '8' }] }),
    ).toBeTruthy();
  });

  it('skips goals that already exist unchanged', () => {
    const goal = {
      id: 'g1',
      title: '半马 1:45',
      sport: 'running' as const,
      raceType: 'half_marathon',
      targetDate: '2026-12-13',
      target: { kind: 'time' as const, seconds: 6300 },
      status: 'active' as const,
      createdAt: NOW.toISOString(),
    };
    const result = proposal(
      {
        nickname: '一政',
        goals: [
          {
            title: '半马 1:45',
            sport: 'running',
            raceType: 'half_marathon',
            targetDate: '2026-12-13',
            targetTime: '1:45:00',
          },
        ],
      },
      { schemaVersion: 2, goals: [goal] },
    ).changes;
    expect(result).toHaveLength(1);
    expect(result[0].kind).toBe('profile');
  });

  it('enforces the goal cap', () => {
    const goals = Array.from({ length: 5 }, (_, index) => ({
      id: `g${index}`,
      title: `g${index}`,
      sport: 'running' as const,
      target: { kind: 'text' as const, text: 'finish' },
      status: 'active' as const,
      createdAt: NOW.toISOString(),
    }));
    expect(
      error(
        { goals: [{ title: '新目标', sport: 'running', targetText: '完成' }] },
        { schemaVersion: 2, goals },
      ),
    ).toContain('最多');
  });
});
