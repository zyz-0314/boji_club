import type { Activity } from '../../src/core/models/activity';

const base = {
  timezone: 'Asia/Shanghai',
  source: 'manual' as const,
  tags: [] as string[],
  improvementAreas: [] as string[],
  gearIds: [] as string[],
  schemaVersion: 1,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

export const fixtureRunning: Activity = {
  ...base,
  id: 'a-running-easy',
  kind: 'training',
  sport: 'running',
  title: '滨江轻松跑',
  startAt: '2026-12-06T07:30:00+08:00',
  durationSec: 2900,
  distanceM: 8020,
  perceivedExertion: 4,
  notes: '天气有点闷，前 3 公里心率偏高，后程稳定下来。步频感觉偏低，最后两公里刻意加快了一点。',
  metrics: { avgHr: 148, maxHr: 162, avgPaceSecPerKm: 358, trainingLoad: 193 },
  sportData: {
    sport: 'running',
    data: {
      workoutType: 'easy',
      splits: [
        { index: 1, distanceM: 1000, durationSec: 360, avgPaceSecPerKm: 360, avgHr: 146 },
        { index: 2, distanceM: 1000, durationSec: 356, avgPaceSecPerKm: 356, avgHr: 150 },
      ],
    },
  },
};

export const fixtureRace: Activity = {
  ...base,
  id: 'a-race-half',
  kind: 'race',
  sport: 'running',
  title: '城市半马',
  startAt: '2026-11-01T07:00:00+08:00',
  durationSec: 6492,
  distanceM: 21097,
  raceType: 'half_marathon',
  raceTypeLabel: '半程马拉松',
  performanceRating: 7,
  fatigueLevel: 6,
  notes: '前 15 公里按 4:40 配速，最后 3 公里掉到 4:55。',
  metrics: { avgHr: 171, avgPaceSecPerKm: 308 },
  sportData: { sport: 'running', data: { workoutType: 'race_pace' } },
  race: {
    eventName: '城市半马',
    importance: 2,
    chipTimeSec: 6492,
    overallRank: 412,
    fieldSize: 1800,
    keyMoments: ['15 公里后开始掉速'],
  },
};

export const fixtureFootballRace: Activity = {
  ...base,
  id: 'a-race-football',
  kind: 'race',
  sport: 'football',
  title: '联赛第 3 轮',
  startAt: '2026-11-22T15:00:00+08:00',
  durationSec: 3600,
  raceType: 'football_9v9',
  raceTypeLabel: '九人制',
  performanceRating: 8,
  fatigueLevel: 7,
  improvementAreas: ['盘带', '对抗'],
  notes: '对面逼抢很凶，出球有点急。下半场换到右路后空间大了一些，打进一球。',
  metrics: {},
  sportData: {
    sport: 'football',
    data: {
      position: 'CM',
      score: { us: 2, them: 1 },
      goals: 1,
      assists: 0,
      minutesPlayed: 60,
    },
  },
  race: { eventName: '联赛第 3 轮', importance: 1 },
};

export const fixtureStrength: Activity = {
  ...base,
  id: 'a-strength-lower',
  kind: 'training',
  sport: 'strength',
  title: '下肢力量',
  startAt: '2026-12-04T19:00:00+08:00',
  durationSec: 3300,
  perceivedExertion: 6,
  metrics: { avgHr: 120, trainingLoad: 330 },
  sportData: {
    sport: 'strength',
    data: {
      bodyParts: ['quads', 'hamstrings', 'glutes'],
      exercises: [{ name: '深蹲', sets: [{ reps: 5, weightKg: 90 }] }],
    },
  },
};

export const fixtureActivities: Activity[] = [
  fixtureRunning,
  fixtureRace,
  fixtureFootballRace,
  fixtureStrength,
];
