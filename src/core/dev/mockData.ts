/**
 * 界面框架预览用的示例数据。
 * 接入 Repository 后删除本文件，页面改为查询 SQLite。
 */
import type { Activity, SportData, StrengthBodyPart } from '../models/activity';
import type { Plan, PlanSession } from '../models/plan';

const now = new Date();

function dayOffset(days: number, hour = 7, minute = 30): Date {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function iso(days: number, hour = 7, minute = 30): string {
  return dayOffset(days, hour, minute).toISOString();
}

function dateOnly(days: number): string {
  const d = dayOffset(days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

const base = {
  timezone: 'Asia/Shanghai',
  source: 'manual' as const,
  tags: [] as string[],
  improvementAreas: [] as string[],
  gearIds: [] as string[],
  schemaVersion: 1,
};

function make(
  id: string,
  partial: Omit<Activity, 'id' | 'createdAt' | 'updatedAt' | 'timezone' | 'source' | 'tags' | 'improvementAreas' | 'gearIds' | 'schemaVersion'> &
    Partial<Pick<Activity, 'tags' | 'improvementAreas' | 'gearIds'>>,
): Activity {
  return {
    ...base,
    ...partial,
    id,
    tags: partial.tags ?? [],
    improvementAreas: partial.improvementAreas ?? [],
    gearIds: partial.gearIds ?? [],
    createdAt: iso(-40),
    updatedAt: iso(-1),
  };
}

interface HistoryTemplate {
  sport: 'running' | 'strength' | 'football';
  title: string;
  durationSec: number;
  distanceM?: number;
  rpe: number;
  hr: number;
  load: number;
  workoutType?: 'easy' | 'long' | 'tempo' | 'interval' | 'recovery';
  strengthBodyParts?: StrengthBodyPart[];
  hour: number;
}

const HISTORY_TEMPLATES: HistoryTemplate[] = [
  { sport: 'running', title: '滨江轻松跑', durationSec: 2880, distanceM: 7600, rpe: 4, hr: 145, load: 185, workoutType: 'easy', hour: 7 },
  { sport: 'strength', title: '下肢力量', durationSec: 3300, rpe: 6, hr: 120, load: 320, strengthBodyParts: ['quads', 'hamstrings', 'glutes'], hour: 19 },
  { sport: 'running', title: '400 米 × 10 间歇', durationSec: 2760, distanceM: 8400, rpe: 8, hr: 168, load: 410, workoutType: 'interval', hour: 18 },
  { sport: 'running', title: '恢复跑', durationSec: 2100, distanceM: 5200, rpe: 2, hr: 128, load: 95, workoutType: 'recovery', hour: 8 },
  { sport: 'football', title: '五人制训练', durationSec: 4200, rpe: 6, hr: 142, load: 255, hour: 20 },
  { sport: 'running', title: '10 km 节奏跑', durationSec: 3300, distanceM: 10000, rpe: 7, hr: 158, load: 360, workoutType: 'tempo', hour: 18 },
  { sport: 'strength', title: '上肢力量', durationSec: 2700, rpe: 5, hr: 112, load: 215, strengthBodyParts: ['chest', 'back', 'shoulders'], hour: 19 },
  { sport: 'running', title: '周末长距离', durationSec: 6300, distanceM: 18000, rpe: 6, hr: 150, load: 480, workoutType: 'long', hour: 7 },
];

const HISTORY_OFFSETS = [
  7, 10, 14, 18, 24, 27, 30, 33, 38, 41, 44, 47, 50, 53, 56, 59, 62, 65, 68, 71, 74, 77, 80, 83,
  86, 89, 92, 95, 98, 101, 104, 107, 110,
  ...Array.from({ length: 35 }, (_, index) => {
    const week = 17 + index;
    return [week * 7 - 5, week * 7 - 3, week * 7 - 1];
  }).flat(),
];

function buildHistory(): Activity[] {
  return HISTORY_OFFSETS.map((offset, index) => {
    const template = HISTORY_TEMPLATES[index % HISTORY_TEMPLATES.length];
    const sportData: SportData =
      template.sport === 'running'
        ? { sport: 'running', data: { workoutType: template.workoutType, surface: 'road' } }
        : template.sport === 'strength'
          ? {
              sport: 'strength',
              data: {
                bodyParts: template.strengthBodyParts,
                totalSets: 12,
                totalVolumeKg: 3600,
                exercises: [],
              },
            }
          : {
              sport: 'football',
              data: {
                format: '5v5',
                position: 'RW',
                teamName: '北岸',
                minutesPlayed: 60,
                venue: '社区球场',
              },
            };
    return make(`hist-${offset}`, {
      kind: 'training',
      sport: template.sport,
      title: template.title,
      startAt: iso(-offset, template.hour, 0),
      durationSec: template.durationSec,
      distanceM: template.distanceM,
      locationName: template.sport === 'running' ? '滨江步道' : undefined,
      perceivedExertion: template.rpe,
      feeling: template.rpe >= 7 ? 'good' : 'ok',
      metrics: {
        avgHr: template.hr,
        avgPaceSecPerKm: template.distanceM
          ? Math.round(template.durationSec / (template.distanceM / 1000))
          : undefined,
        trainingLoad: template.load,
      },
      sportData,
      tags: template.sport === 'strength' ? ['力量'] : template.sport === 'football' ? ['足球'] : ['跑步'],
    });
  });
}

/** 示例记录已按用户要求清空；需要恢复演示数据时把开关改为 true。 */
const SAMPLE_RECORDS_ENABLED = false;

export const mockActivities: Activity[] = SAMPLE_RECORDS_ENABLED
  ? [
  make('a-running-easy', {
    kind: 'training',
    sport: 'running',
    title: '滨江轻松跑',
    startAt: iso(-1, 7, 10),
    durationSec: 2900,
    movingSec: 2840,
    distanceM: 8020,
    locationName: '滨江步道',
    perceivedExertion: 4,
    feeling: 'good',
    notes: '天气有点闷，前 3 公里心率偏高，后程稳定下来。步频感觉偏低，最后两公里刻意加快了一点。',
    metrics: {
      avgHr: 148,
      maxHr: 162,
      avgPaceSecPerKm: 358,
      cadence: 162,
      elevationGainM: 24,
      trainingLoad: 193,
    },
    sportData: { sport: 'running', data: { workoutType: 'easy', surface: 'road' } } as SportData,
    tags: ['晨跑'],
  }),
  make('a-strength-lower', {
    kind: 'training',
    sport: 'strength',
    title: '下肢力量',
    startAt: iso(-2, 19, 20),
    durationSec: 3300,
    perceivedExertion: 6,
    feeling: 'ok',
    notes: '深蹲加到 90 kg，最后一组有点吃力。',
    metrics: { avgHr: 118, trainingLoad: 330 },
    sportData: {
      sport: 'strength',
      data: {
        bodyParts: ['quads', 'hamstrings', 'glutes'],
        totalSets: 14,
        totalVolumeKg: 4260,
        exercises: [
          {
            name: '杠铃深蹲',
            nameEn: 'Barbell Squat',
            bodyPart: 'quads',
            targetsZh: '股四头肌、臀部',
            targetsEn: 'Quads, glutes',
            sets: [{ reps: 5, weightKg: 90 }, { reps: 5, weightKg: 90 }],
          },
          {
            name: '罗马尼亚硬拉',
            nameEn: 'Romanian Deadlift',
            bodyPart: 'hamstrings',
            targetsZh: '腘绳肌、臀部',
            targetsEn: 'Hamstrings, glutes',
            sets: [{ reps: 8, weightKg: 70 }],
          },
        ],
      },
    } as SportData,
    tags: ['力量'],
  }),
  make('a-football-race-1', {
    kind: 'race',
    sport: 'football',
    title: '城东联赛 第 6 轮',
    startAt: iso(-4, 20, 0),
    durationSec: 2400,
    raceType: 'football_5v5',
    raceTypeLabel: '五人制',
    performanceRating: 7,
    fatigueLevel: 6,
    perceivedExertion: 7,
    improvementAreas: ['盘带', '对抗'],
    notes: '对面逼抢很凶，出球有点急。下半场换到右路后空间大了一些，打进一球。',
    metrics: { avgHr: 156, trainingLoad: 280, caloriesKcal: 420 },
    sportData: {
      sport: 'football',
      data: {
        position: 'RW',
        teamName: '北岸',
        opponent: '城东 FC',
        score: { us: 3, them: 2 },
        result: 'win',
        goals: 1,
        assists: 1,
        minutesPlayed: 40,
        venue: '城东体育馆',
      },
    } as SportData,
    race: {
      eventName: '城东联赛 第 6 轮',
      eventCategory: '联赛',
      resultText: '3:2 胜',
      importance: 2,
      keyMoments: ['第 12 分钟助攻扳平', '第 33 分钟反击中打进一球'],
      mentalNotes: '开场有点紧，进球后放松多了。',
      mistakes: ['一次回传失误'],
    },
  }),
  make('a-running-interval', {
    kind: 'training',
    sport: 'running',
    title: '400 米 × 10 间歇',
    startAt: iso(-5, 18, 40),
    durationSec: 1930,
    distanceM: 6400,
    perceivedExertion: 8,
    feeling: 'good',
    notes: '组间 90 秒慢跑，最后一组还能保持配速。',
    metrics: {
      avgHr: 164,
      maxHr: 183,
      avgPaceSecPerKm: 301,
      trainingLoad: 257,
    },
    sportData: {
      sport: 'running',
      data: { workoutType: 'interval', surface: 'track' },
    } as SportData,
  }),
  make('a-running-race-half', {
    kind: 'race',
    sport: 'running',
    title: '海湾半程马拉松',
    startAt: iso(-8, 7, 0),
    durationSec: 5922,
    movingSec: 5888,
    distanceM: 21097.5,
    raceType: 'half_marathon',
    raceTypeLabel: '半程马拉松',
    performanceRating: 8,
    fatigueLevel: 8,
    perceivedExertion: 9,
    improvementAreas: ['体能'],
    notes: '前 15 公里按 4:40 配速，最后 3 公里掉到 4:55。补给每 5 公里一次，执行到位。',
    metrics: {
      avgHr: 168,
      maxHr: 181,
      avgPaceSecPerKm: 280,
      cadence: 174,
      elevationGainM: 96,
      trainingLoad: 888,
    },
    sportData: {
      sport: 'running',
      data: { workoutType: 'race_pace', surface: 'road' },
    } as SportData,
    race: {
      eventName: '海湾半程马拉松',
      eventCategory: '公路赛',
      distanceM: 21097.5,
      bib: 'A-1042',
      chipTimeSec: 5922,
      gunTimeSec: 5980,
      overallRank: 386,
      categoryRank: 72,
      fieldSize: 4200,
      weather: { tempC: 14, condition: 'cloudy', humidityPct: 62 },
      courseProfile: '沿海平路，约 1 公里缓坡。',
      importance: 3,
      isGoalRace: true,
      keyMoments: ['10 km 后进入匀速', '18 km 开始掉速'],
      mentalNotes: '15 公里时开始怀疑能不能守住配速。',
      nutrition: '3 支能量胶，每 5 公里补水。',
    },
    tags: ['比赛'],
  }),
  make('a-football-race-2', {
    kind: 'race',
    sport: 'football',
    title: '友谊赛 对 南山',
    startAt: iso(-21, 19, 30),
    durationSec: 3600,
    raceType: 'football_9v9',
    raceTypeLabel: '九人制',
    performanceRating: 6,
    fatigueLevel: 5,
    improvementAreas: ['盘带', '传球'],
    notes: '第一次踢九人制，位置感还不熟。',
    metrics: { avgHr: 150, trainingLoad: 360 },
    sportData: {
      sport: 'football',
      data: {
        position: 'CM',
        teamName: '北岸',
        opponent: '南山',
        score: { us: 1, them: 1 },
        result: 'draw',
        goals: 0,
        assists: 0,
        minutesPlayed: 60,
      },
    } as SportData,
    race: {
      eventName: '友谊赛 对 南山',
      eventCategory: '友谊赛',
      resultText: '1:1 平',
      importance: 1,
    },
  }),
  make('a-strength-upper', {
    kind: 'training',
    sport: 'strength',
    title: '上肢力量',
    startAt: iso(-9, 19, 0),
    durationSec: 3000,
    perceivedExertion: 5,
    feeling: 'ok',
    metrics: { avgHr: 112, trainingLoad: 250 },
    sportData: {
      sport: 'strength',
      data: {
        bodyParts: ['chest', 'back', 'shoulders'],
        totalSets: 12,
        totalVolumeKg: 3180,
        exercises: [
          {
            name: '平板杠铃卧推',
            nameEn: 'Flat Barbell Bench Press',
            bodyPart: 'chest',
            targetsZh: '中胸',
            targetsEn: 'Mid chest',
            sets: [{ reps: 8, weightKg: 60 }, { reps: 6, weightKg: 65 }],
          },
          {
            name: '引体向上',
            nameEn: 'Pull-up',
            bodyPart: 'back',
            targetsZh: '背阔肌',
            targetsEn: 'Latissimus dorsi',
            sets: [{ reps: 8 }, { reps: 7 }],
          },
        ],
      },
    } as SportData,
  }),
  make('a-running-long', {
    kind: 'training',
    sport: 'running',
    title: '长距离 18 km',
    startAt: iso(-12, 7, 0),
    durationSec: 6780,
    distanceM: 18000,
    perceivedExertion: 7,
    feeling: 'great',
    notes: '河边往返，状态很好，最后 3 公里还能提速。',
    metrics: {
      avgHr: 152,
      maxHr: 167,
      avgPaceSecPerKm: 376,
      cadence: 168,
      elevationGainM: 55,
      trainingLoad: 791,
    },
    sportData: {
      sport: 'running',
      data: { workoutType: 'long', surface: 'road' },
    } as SportData,
    tags: ['周末长距离'],
  }),
  make('a-football-race-3', {
    kind: 'race',
    sport: 'football',
    title: '城东联赛 第 2 轮',
    startAt: iso(-35, 20, 0),
    durationSec: 2400,
    raceType: 'football_5v5',
    raceTypeLabel: '五人制',
    performanceRating: 5,
    fatigueLevel: 7,
    improvementAreas: ['盘带', '对抗', '决策'],
    notes: '状态一般，几次带球都被断。',
    metrics: { avgHr: 158, trainingLoad: 280 },
    sportData: {
      sport: 'football',
      data: {
        position: 'LW',
        teamName: '北岸',
        opponent: '西港',
        score: { us: 1, them: 4 },
        result: 'loss',
        goals: 0,
        assists: 0,
        minutesPlayed: 40,
      },
    } as SportData,
    race: {
      eventName: '城东联赛 第 2 轮',
      eventCategory: '联赛',
      resultText: '1:4 负',
      importance: 2,
    },
  }),
  make('a-running-recovery', {
    kind: 'training',
    sport: 'running',
    title: '恢复跑',
    startAt: iso(-16, 8, 0),
    durationSec: 1890,
    distanceM: 5000,
    perceivedExertion: 2,
    feeling: 'ok',
    metrics: { avgHr: 132, avgPaceSecPerKm: 378, trainingLoad: 63 },
    sportData: { sport: 'running', data: { workoutType: 'recovery' } } as SportData,
  }),
      ...buildHistory(),
    ]
  : [];

export const mockPlan: Plan = {
  id: 'plan-1',
  title: '半马 1:45 · 第 1 周',
  goalType: 'race',
  goalDescription: '目标赛事：12 月 13 日海湾半马，争取跑进 1:45',
  startDate: dateOnly(-4),
  endDate: dateOnly(2),
  style: 'scientific',
  source: 'ai',
  status: 'active',
  notes: '本周以有氧基础为主，周三安排一次节奏跑，周六长距离。',
  createdAt: iso(-5),
  updatedAt: iso(-5),
  schemaVersion: 1,
};

export const mockPlanSessions: PlanSession[] = [
  {
    id: 's-1',
    planId: 'plan-1',
    date: dateOnly(-4),
    order: 0,
    sport: 'running',
    sessionType: 'easy',
    title: '6 km 轻松跑',
    description: '心率 2 区，能正常对话。',
    target: { distanceM: 6000, hrZone: 2, rpeRange: [3, 4] },
    aiRationale: '周末长距离后以有氧恢复为主。',
    status: 'completed',
    createdAt: iso(-5),
    updatedAt: iso(-4),
  },
  {
    id: 's-2',
    planId: 'plan-1',
    date: dateOnly(-3),
    order: 0,
    sport: 'strength',
    sessionType: 'strength',
    title: '下肢力量',
    description: '深蹲、硬拉、单腿稳定。',
    target: { durationSec: 3300 },
    items: [
      { id: 's-2-1', name: '深蹲', measure: 'reps', sets: 4, amount: 5, weightKg: 85 },
      { id: 's-2-2', name: '罗马尼亚硬拉', measure: 'reps', sets: 3, amount: 8, weightKg: 65 },
      { id: 's-2-3', name: '保加利亚分腿蹲', measure: 'reps', sets: 3, amount: 10 },
    ],
    status: 'completed',
    createdAt: iso(-5),
    updatedAt: iso(-3),
  },
  {
    id: 's-3',
    planId: 'plan-1',
    date: dateOnly(-2),
    order: 0,
    sport: 'running',
    sessionType: 'rest',
    title: '休息',
    status: 'planned',
    createdAt: iso(-5),
    updatedAt: iso(-2),
  },
  {
    id: 's-4',
    planId: 'plan-1',
    date: dateOnly(-1),
    order: 0,
    sport: 'running',
    sessionType: 'tempo',
    title: '10 km 节奏跑',
    description: '前 2 km 热身，6 km @ 4:35，后 2 km 放松。',
    target: { distanceM: 10000, paceRangeSecPerKm: [275, 285], rpeRange: [7, 8] },
    status: 'partial',
    createdAt: iso(-5),
    updatedAt: iso(-1),
  },
  {
    id: 's-5',
    planId: 'plan-1',
    date: dateOnly(0),
    order: 0,
    sport: 'running',
    sessionType: 'easy',
    title: '8 km 轻松跑',
    description: '心率 2 区，注意步频。',
    target: { distanceM: 8000, hrZone: 2, rpeRange: [3, 4] },
    aiRationale: '在节奏跑后安排低强度有氧，恢复同时保持跑量。',
    status: 'planned',
    createdAt: iso(-5),
    updatedAt: iso(-5),
  },
  {
    id: 's-6',
    planId: 'plan-1',
    date: dateOnly(1),
    order: 0,
    sport: 'running',
    sessionType: 'interval',
    title: '间歇跑 6×800m',
    description: '从今天改到明天早上，先留出恢复。',
    target: { distanceM: 6000, paceRangeSecPerKm: [240, 248], rpeRange: [8, 8] },
    status: 'rescheduled',
    rescheduledFrom: dateOnly(0),
    createdAt: iso(-5),
    updatedAt: iso(-1),
  },
  {
    id: 's-7',
    planId: 'plan-1',
    date: dateOnly(2),
    order: 0,
    sport: 'running',
    sessionType: 'long',
    title: '18 km 长距离',
    description: '匀速，心率 2–3 区交界。',
    target: { distanceM: 18000, hrZone: 2, rpeRange: [5, 6] },
    status: 'planned',
    createdAt: iso(-5),
    updatedAt: iso(-5),
  },
];

export const mockArchivedPlans: Plan[] = [
  {
    id: 'plan-0',
    title: '基础期 · 4 周',
    goalType: 'general',
    goalDescription: '连续 4 周稳定在 40 km 周跑量',
    startDate: dateOnly(-32),
    endDate: dateOnly(-5),
    style: 'scientific',
    source: 'manual',
    status: 'completed',
    createdAt: iso(-33),
    updatedAt: iso(-6),
    schemaVersion: 1,
  },
];
