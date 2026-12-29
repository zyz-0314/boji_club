import { describe, expect, it } from 'vitest';
import {
  parseActivityProposal,
  parsePaceInput,
  proposeActivityTool,
  PROPOSE_ACTIVITY_TOOL_NAME,
} from '../../src/core/ai/activityProposal';
import { activitySchema } from '../../src/core/models/activity';
import { buildCoachSystemPrompt } from '../../src/core/ai/prompts/coach.v1';
import { buildContextMessages } from '../../src/core/ai/context';

const NOW = new Date(2026, 11, 11, 10, 0, 0);

function proposal(args: unknown, now = NOW) {
  const result = parseActivityProposal(args, now);
  if ('error' in result) throw new Error(result.error);
  return result.proposal;
}

function error(args: unknown, now = NOW) {
  const result = parseActivityProposal(args, now);
  return 'error' in result ? result.error : null;
}

describe('activity proposal tool', () => {
  it('is exposed to the model', () => {
    expect(proposeActivityTool.name).toBe(PROPOSE_ACTIVITY_TOOL_NAME);
    const prompt = buildCoachSystemPrompt();
    expect(prompt).toContain(PROPOSE_ACTIVITY_TOOL_NAME);
    expect(prompt).toContain('## 训练记录');
  });
});

describe('parseActivityProposal', () => {
  it('builds a running activity from screenshot-like fields', () => {
    const result = proposal({
      sport: 'running',
      date: '2026-12-05',
      startTime: '19:08',
      duration: '15:11',
      distanceM: 3010,
      avgHr: 159,
      maxHr: 179,
      caloriesKcal: 229,
      trainingLoad: 38,
      elevationGainM: 0,
      workoutType: 'easy',
      surface: 'track',
      locationName: '操场跑道',
      notes: 'COROS 截图记录',
      splits: [
        { distanceM: 1000, duration: '5:10', avgHr: 148 },
        { distanceM: 1000, duration: '5:01', avgHr: 162 },
        { distanceM: 10, duration: '0:02', avgHr: 170 },
      ],
    });
    const { activity } = result;
    expect(result.status).toBe('pending');
    expect(activity.kind).toBe('training');
    expect(activity.sport).toBe('running');
    expect(activity.title).toBe('跑步 3.01 km');
    expect(activity.durationSec).toBe(911);
    expect(activity.distanceM).toBe(3010);
    expect(activity.startAt).toBe(new Date(2026, 11, 5, 19, 8, 0).toISOString());
    expect(activity.endAt).toBe(
      new Date(new Date(2026, 11, 5, 19, 8, 0).getTime() + 911_000).toISOString(),
    );
    expect(activity.metrics.avgPaceSecPerKm).toBe(303);
    expect(activity.metrics.avgHr).toBe(159);
    expect(activity.metrics.caloriesKcal).toBe(229);
    expect(activity.metrics.trainingLoad).toBe(38);
    expect(activity.sportData.sport).toBe('running');
    if (activity.sportData.sport === 'running') {
      expect(activity.sportData.data.workoutType).toBe('easy');
      expect(activity.sportData.data.surface).toBe('track');
      expect(activity.sportData.data.splits).toHaveLength(3);
      expect(activity.sportData.data.splits?.[0]).toMatchObject({
        index: 1,
        distanceM: 1000,
        durationSec: 310,
        avgHr: 148,
        avgPaceSecPerKm: 310,
      });
      expect(activity.sportData.data.splits?.[2]).toMatchObject({ durationSec: 2 });
    }
    expect(activitySchema.safeParse(activity).success).toBe(true);
  });

  it('parses pace strings and numbers', () => {
    expect(parsePaceInput('5\'03"')).toBe(303);
    expect(parsePaceInput('5\'03"/km')).toBe(303);
    expect(parsePaceInput('5:03')).toBe(303);
    expect(parsePaceInput('abc')).toBeNull();
    const { activity } = proposal({
      sport: 'running',
      date: '2026-12-01',
      durationSec: 1800,
      distanceM: 5000,
      avgPace: '6\'00"',
    });
    expect(activity.metrics.avgPaceSecPerKm).toBe(360);
  });

  it('defaults to today and builds strength totals', () => {
    const result = proposal({
      sport: 'strength',
      date: '2026-12-11',
      durationSec: 3300,
      strengthExercises: [
        { name: '深蹲', sets: [{ reps: 5, weightKg: 90 }, { reps: 5, weightKg: 90 }] },
        { name: '平板支撑', sets: [{ durationSec: 60 }] },
      ],
    });
    const { activity } = result;
    expect(activity.title).toBe('力量训练');
    expect(activity.startAt).toBe(new Date(2026, 11, 11, 10, 0, 0).toISOString());
    expect(activity.sportData.sport).toBe('strength');
    if (activity.sportData.sport === 'strength') {
      expect(activity.sportData.data.exercises).toHaveLength(2);
      expect(activity.sportData.data.totalSets).toBe(3);
      expect(activity.sportData.data.totalVolumeKg).toBe(900);
    }
    expect(activitySchema.safeParse(activity).success).toBe(true);
  });

  it('tolerates model wording: unicode pace, dates with time, units, aliases and partial splits', () => {
    const result = proposal({
      sport: '跑步',
      date: '2026-12-11 20:22',
      duration: '25分11秒',
      distanceM: '5.01 km',
      avgPace: '5′02″/km',
      avgHr: '162 bpm',
      caloriesKcal: '389 kcal',
      trainingLoad: '64 TL',
      elevationGainM: '2 m',
      perceivedExertion: '6',
      feeling: '一般',
      workoutType: '节奏跑',
      surface: '田径场',
      notes: 'x'.repeat(6000),
      splits: [
        { distanceM: 1000, pace: '5\'19"', avgHr: 145 },
        { distanceM: 1000, duration: '5\'13"', hr: 160 },
        { distanceM: 1000, duration: '5:01', avgHr: 170 },
        { distanceM: 1000, duration: '4:56', avgHr: 172 },
        { distanceM: 1000, duration: '4:40', avgHr: 165 },
        { distanceM: 10, duration: '0:02', avgHr: 162 },
        { distanceM: 1000 },
        'garbage',
      ],
    });
    const { activity } = result;
    expect(activity.sport).toBe('running');
    expect(activity.title).toBe('跑步 5.01 km');
    expect(activity.durationSec).toBe(1511);
    expect(activity.distanceM).toBe(5010);
    expect(activity.startAt).toBe(new Date(2026, 11, 11, 20, 22, 0).toISOString());
    expect(activity.metrics.avgPaceSecPerKm).toBe(302);
    expect(activity.metrics.avgHr).toBe(162);
    expect(activity.metrics.caloriesKcal).toBe(389);
    expect(activity.metrics.trainingLoad).toBe(64);
    expect(activity.metrics.elevationGainM).toBe(2);
    expect(activity.perceivedExertion).toBe(6);
    expect(activity.feeling).toBe('ok');
    expect(activity.notes).toHaveLength(5000);
    expect(activity.sportData.sport).toBe('running');
    if (activity.sportData.sport === 'running') {
      expect(activity.sportData.data.workoutType).toBe('tempo');
      expect(activity.sportData.data.surface).toBe('track');
      const splits = activity.sportData.data.splits ?? [];
      expect(splits).toHaveLength(6);
      expect(splits[0]).toMatchObject({ durationSec: 319, avgHr: 145 });
      expect(splits[1]).toMatchObject({ durationSec: 313, avgHr: 160 });
      expect(splits[5]).toMatchObject({ distanceM: 10, durationSec: 2 });
    }
    expect(activitySchema.safeParse(activity).success).toBe(true);
  });

  it('ignores invalid optional fields and falls back instead of rejecting the whole proposal', () => {
    const future = proposal({ sport: 'running', date: '2099-01-01', durationSec: 600 });
    expect(future.activity.startAt).toBe(new Date(2026, 11, 11, 10, 0, 0).toISOString());
    const badDate = proposal({ sport: 'running', date: '2026-02-30', durationSec: 600 });
    expect(badDate.activity.startAt).toBe(new Date(2026, 11, 11, 10, 0, 0).toISOString());
    const tolerant = proposal({
      sport: 'running',
      date: '2026-12-05',
      durationSec: 600,
      distanceM: 2000,
      avgHr: 170,
      maxHr: 150,
      feeling: 'weird',
      workoutType: 'unknown_type',
      avgPace: 'abc',
      splits: [{ distanceM: 1000 }],
    });
    expect(tolerant.activity.metrics.avgHr).toBe(170);
    expect(tolerant.activity.metrics.maxHr).toBeUndefined();
    expect(tolerant.activity.feeling).toBeUndefined();
    expect(tolerant.activity.metrics.avgPaceSecPerKm).toBe(300);
    expect(tolerant.activity.sportData.sport).toBe('running');
    if (tolerant.activity.sportData.sport === 'running') {
      expect(tolerant.activity.sportData.data.splits).toBeUndefined();
      expect(tolerant.activity.sportData.data.workoutType).toBeUndefined();
    }
  });

  it('rejects only input it cannot turn into a valid activity', () => {
    expect(error({ sport: 'running', date: '2026-12-05' })).toContain('时长');
    expect(error({ sport: 'yoga', date: '2026-12-05', durationSec: 600 })).toContain('sport');
    expect(error(null)).toBeTruthy();
  });

  it('includes the current date in the data context', () => {
    const messages = buildContextMessages({
      lastUserMessage: '帮我记录今天的训练',
      activities: [],
      profile: { schemaVersion: 2 },
      style: 'scientific',
    });
    expect(messages[messages.length - 1].content).toMatch(/当前日期：\d{4}-\d{2}-\d{2}/);
  });
});
