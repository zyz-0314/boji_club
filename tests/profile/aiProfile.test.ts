import { describe, expect, it } from 'vitest';
import type { AthleteGoal, AthleteProfile, EffectiveRecord } from '../../src/core/models/profile';
import { buildAthleteProfileBlock } from '../../src/core/profile/aiProfile';

const goal = (overrides: Partial<AthleteGoal> = {}): AthleteGoal => ({
  id: 'goal-1',
  title: '城市半马',
  sport: 'running',
  raceType: 'half_marathon',
  raceTypeLabel: '半程马拉松',
  targetDate: '2026-12-13',
  target: { kind: 'time', seconds: 6300 },
  status: 'active',
  createdAt: '2026-11-01T00:00:00.000Z',
  ...overrides,
});

const record = (overrides: Partial<EffectiveRecord> = {}): EffectiveRecord => ({
  key: 'running:half_marathon',
  sport: 'running',
  metricKey: 'half_marathon',
  label: '半程马拉松',
  metric: 'time',
  value: 6492,
  unit: 'time',
  achievedOn: '2026-10-12',
  source: 'race',
  activityId: 'activity-1',
  eventName: '海湾半马',
  ...overrides,
});

function profile(overrides: Partial<AthleteProfile> = {}): AthleteProfile {
  return { schemaVersion: 2, ...overrides };
}

describe('buildAthleteProfileBlock', () => {
  it('uses the empty-profile guard', () => {
    const block = buildAthleteProfileBlock(profile(), []);
    expect(block).toContain('尚未填写运动档案');
    expect(block).toContain('不要编造');
  });

  it('renders identity, body, goals, limits and records without BMI', () => {
    const block = buildAthleteProfileBlock(
      profile({
        nickname: '一政',
        primarySport: 'running',
        secondarySports: ['football'],
        trainingDays: [1, 3, 5, 6],
        body: { birthYear: 1990, heightCm: 178, weightKg: 68.5, restingHr: 52, maxHr: 191 },
        goals: [goal()],
        constraints: '右膝髌腱敏感',
        manualRecords: [],
      }),
      [record()],
      'scientific',
      new Date('2026-12-07T00:00:00Z'),
    );
    expect(block).toContain('一政');
    expect(block).toContain('主项 跑步');
    expect(block).toContain('周二、周四、周六、周日');
    expect(block).toContain('当前目标：2026-12-13');
    expect(block).toContain('城市半马');
    expect(block).toContain('半程马拉松 1:48:12');
    expect(block).toContain('右膝髌腱敏感');
    expect(block).toContain('教练风格：scientific');
    expect(block).not.toContain('BMI');
  });

  it('drops expired goals and keeps at most five records', () => {
    const records = Array.from({ length: 7 }, (_, index) =>
      record({
        key: `running:race-${index}`,
        metricKey: `race-${index}`,
        label: `Race ${index}`,
        achievedOn: `2026-0${index + 1}-01`,
      }),
    );
    const block = buildAthleteProfileBlock(
      profile({
        goals: [
          goal({ id: 'expired', title: '过期目标', targetDate: '2026-01-01' }),
          goal({ id: 'current', title: '当前目标', targetDate: '2026-12-20' }),
        ],
      }),
      records,
      undefined,
      new Date('2026-12-07T00:00:00Z'),
    );
    expect(block).not.toContain('过期目标');
    expect(block).toContain('当前目标');
    expect(block.match(/Race \d/g)?.length).toBe(5);
  });
});
