import { z } from 'zod';

export const sportTypeSchema = z.enum([
  'running',
  'football',
  'referee',
  'strength',
  'cycling',
  'hiking',
  'other',
]);
export type SportType = z.infer<typeof sportTypeSchema>;

export const activityKindSchema = z.enum(['training', 'race']);
export type ActivityKind = z.infer<typeof activityKindSchema>;

export const activitySourceSchema = z.enum(['manual', 'file', 'coros_mcp']);
export type ActivitySource = z.infer<typeof activitySourceSchema>;

export const feelingSchema = z.enum(['great', 'good', 'ok', 'bad', 'awful']);
export type Feeling = z.infer<typeof feelingSchema>;

export const ratingSchema = z.number().int().min(1).max(10);

export interface ActivityMetrics {
  avgHr?: number;
  maxHr?: number;
  restingHr?: number;
  avgPaceSecPerKm?: number;
  bestPaceSecPerKm?: number;
  avgSpeedMps?: number;
  cadence?: number;
  strideLengthM?: number;
  groundContactMs?: number;
  verticalOscillationMm?: number;
  caloriesKcal?: number;
  elevationGainM?: number;
  hrZonesSec?: [number, number, number, number, number];
  trainingLoad?: number;
  powerAvgW?: number;
  powerMaxW?: number;
}

export interface Split {
  index: number;
  distanceM: number;
  durationSec: number;
  avgHr?: number;
  avgPaceSecPerKm?: number;
  elevationGainM?: number;
}

export type RunningWorkoutType =
  | 'easy'
  | 'long'
  | 'tempo'
  | 'interval'
  | 'recovery'
  | 'race_pace'
  | 'fartlek'
  | 'other';

export interface RunningData {
  workoutType?: RunningWorkoutType;
  surface?: 'road' | 'track' | 'trail' | 'treadmill' | 'mixed';
  splits?: Split[];
  avgGradePct?: number;
  strideCount?: number;
}

export type FootballPosition =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'DM'
  | 'CM'
  | 'AM'
  | 'LW'
  | 'RW'
  | 'ST'
  | 'other';

export interface FootballData {
  format?: '5v5' | '9v9' | '8v8' | '11v11' | 'futsal' | 'other';
  position?: FootballPosition;
  teamName?: string;
  opponent?: string;
  minutesPlayed?: number;
  score?: { us: number; them: number };
  result?: 'win' | 'draw' | 'loss';
  goals?: number;
  assists?: number;
  shots?: number;
  passes?: number;
  tackles?: number;
  cards?: { yellow: number; red: number };
  keyEvents?: string[];
  venue?: string;
  surface?: 'grass' | 'artificial' | 'indoor' | 'other';
  splits?: Split[];
}

export type ExerciseFeeling = 'easy' | 'challenging' | 'hard' | 'pain';

export type StrengthBodyGroup = 'upper' | 'lower' | 'core' | 'functional';

export type StrengthBodyPart =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'adductors'
  | 'abs'
  | 'obliques'
  | 'deep_core'
  | 'hip_flexors'
  | 'tibialis'
  | 'hip_abductors'
  | 'rotator_cuff'
  | 'traps'
  | 'erectors';

export type ExerciseMeasure = 'reps' | 'duration';

export interface ExerciseSetEntry {
  /** 按次数计量的组必填；按时间计量的组不写入。 */
  reps?: number;
  /** 按时间计量的组必填（秒）。 */
  durationSec?: number;
  weightKg?: number;
  rpe?: number;
}

export interface ExerciseSet {
  name: string;
  nameEn?: string;
  bodyPart?: StrengthBodyPart;
  targetsZh?: string;
  targetsEn?: string;
  /** 计量方式，缺省按 reps 读取。 */
  measure?: ExerciseMeasure;
  sets: ExerciseSetEntry[];
  notes?: string;
  feeling?: ExerciseFeeling;
}

export interface StrengthData {
  /** 旧字段：仅用于历史数据展示，新记录不再写入。 */
  sessionType?:
    | 'full_body'
    | 'upper'
    | 'lower'
    | 'push'
    | 'pull'
    | 'legs'
    | 'core'
    | 'other';
  bodyParts?: StrengthBodyPart[];
  exercises: ExerciseSet[];
  totalVolumeKg?: number;
  totalSets?: number;
  /** 旧字段，新记录不再写入。 */
  muscleGroups?: string[];
}

export interface CyclingData {
  avgPowerW?: number;
  normalizedPowerW?: number;
  cadence?: number;
}

export interface HikingData {
  elevationGainM?: number;
  packWeightKg?: number;
}

export interface GenericData {
  description?: string;
  custom?: Record<string, string | number | boolean>;
}

export type RefereeFormat = '5v5' | '8v8' | '11v11';

export type RefereeRole = 'first' | 'second' | 'main' | 'assistant1' | 'assistant2' | 'fourth';

export interface RefereeData {
  format?: RefereeFormat;
  role?: RefereeRole;
  matchFirstHalfSec?: number;    // 比赛时间：上半场
  matchSecondHalfSec?: number;   // 比赛时间：下半场
  homeTeam?: string;             // 对阵双方：主队
  awayTeam?: string;             // 对阵双方：客队
  subEvent?: string;             // 赛事分项（如「甲超」），记录标题显示为「赛事 - 分项」
}

export type SportData =
  | { sport: 'running'; data: RunningData }
  | { sport: 'football'; data: FootballData }
  | { sport: 'referee'; data: RefereeData }
  | { sport: 'strength'; data: StrengthData }
  | { sport: 'cycling'; data: CyclingData }
  | { sport: 'hiking'; data: HikingData }
  | { sport: 'other'; data: GenericData };

export interface RaceWeather {
  tempC?: number;
  condition?: 'sunny' | 'cloudy' | 'rain' | 'wind' | 'snow' | 'hot' | 'cold' | 'other';
  windMps?: number;
  humidityPct?: number;
}

export interface RaceDossier {
  eventName: string;
  eventCategory?: string;
  distanceM?: number;
  bib?: string;
  chipTimeSec?: number;
  gunTimeSec?: number;
  overallRank?: number;
  categoryRank?: number;
  fieldSize?: number;
  resultText?: string;
  weather?: RaceWeather;
  courseProfile?: string;
  keyMoments?: string[];
  mentalNotes?: string;
  mistakes?: string[];
  nutrition?: string;
  gearUsedIds?: string[];
  photos?: string[];
  importance: 1 | 2 | 3;
  isGoalRace?: boolean;
}

export interface PlanSnapshot {
  planId: string;
  planTitle: string;
  sessionId: string;
  date: string;
  sport: SportType;
  sessionType: string;
  title: string;
  description?: string;
  target?: {
    durationSec?: number;
    distanceM?: number;
    paceRangeSecPerKm?: [number, number];
    hrZone?: 1 | 2 | 3 | 4 | 5;
    rpeRange?: [number, number];
  };
  items?: {
    id: string;
    name: string;
    nameEn?: string;
    measure: 'reps' | 'duration' | 'distance';
    sets: number;
    amount: number;
    weightKg?: number;
    note?: string;
  }[];
  capturedAt: string;
}

export interface Activity {
  id: string;
  kind: ActivityKind;
  sport: SportType;
  title?: string;
  startAt: string;
  endAt?: string;
  durationSec: number;
  movingSec?: number;
  timezone: string;
  source: ActivitySource;
  sourceId?: string;
  sourceMeta?: {
    fileName?: string;
    device?: string;
    app?: string;
    mcpServer?: string;
  };
  indoor?: boolean;
  locationName?: string;
  distanceM?: number;
  metrics: ActivityMetrics;
  perceivedExertion?: number;
  performanceRating?: number;
  fatigueLevel?: number;
  trainingValue?: number;
  feeling?: Feeling;
  autoGenerated?: boolean;
  notes?: string;
  tags: string[];
  improvementAreas: string[];
  gearIds: string[];
  sportData: SportData;
  race?: RaceDossier;
  raceType?: string;
  raceTypeLabel?: string;
  planSessionId?: string;
  planSnapshot?: PlanSnapshot;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  schemaVersion: number;
}

export const activityMetricsSchema = z.object({
  avgHr: z.number().optional(),
  maxHr: z.number().optional(),
  restingHr: z.number().optional(),
  avgPaceSecPerKm: z.number().optional(),
  bestPaceSecPerKm: z.number().optional(),
  avgSpeedMps: z.number().optional(),
  cadence: z.number().optional(),
  strideLengthM: z.number().optional(),
  groundContactMs: z.number().optional(),
  verticalOscillationMm: z.number().optional(),
  caloriesKcal: z.number().optional(),
  elevationGainM: z.number().optional(),
  hrZonesSec: z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]).optional(),
  trainingLoad: z.number().optional(),
  powerAvgW: z.number().optional(),
  powerMaxW: z.number().optional(),
});

export const raceDossierSchema = z.object({
  eventName: z.string().min(1),
  eventCategory: z.string().optional(),
  distanceM: z.number().nonnegative().optional(),
  bib: z.string().optional(),
  chipTimeSec: z.number().optional(),
  gunTimeSec: z.number().optional(),
  overallRank: z.number().optional(),
  categoryRank: z.number().optional(),
  fieldSize: z.number().optional(),
  resultText: z.string().optional(),
  weather: z
    .object({
      tempC: z.number().optional(),
      condition: z
        .enum(['sunny', 'cloudy', 'rain', 'wind', 'snow', 'hot', 'cold', 'other'])
        .optional(),
      windMps: z.number().optional(),
      humidityPct: z.number().optional(),
    })
    .optional(),
  courseProfile: z.string().optional(),
  keyMoments: z.array(z.string()).optional(),
  mentalNotes: z.string().optional(),
  mistakes: z.array(z.string()).optional(),
  nutrition: z.string().optional(),
  gearUsedIds: z.array(z.string()).optional(),
  photos: z.array(z.string()).optional(),
  importance: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  isGoalRace: z.boolean().optional(),
});

export const activitySchema = z
  .object({
    id: z.string().uuid(),
    kind: activityKindSchema,
    sport: sportTypeSchema,
    title: z.string().optional(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }).optional(),
    durationSec: z.number().positive(),
    movingSec: z.number().optional(),
    timezone: z.string().min(1),
    source: activitySourceSchema,
    sourceId: z.string().optional(),
    sourceMeta: z.record(z.unknown()).optional(),
    indoor: z.boolean().optional(),
    locationName: z.string().optional(),
    distanceM: z.number().nonnegative().optional(),
    metrics: activityMetricsSchema,
    perceivedExertion: ratingSchema.optional(),
    performanceRating: ratingSchema.optional(),
    fatigueLevel: ratingSchema.optional(),
    trainingValue: ratingSchema.optional(),
    feeling: feelingSchema.optional(),
    autoGenerated: z.boolean().optional(),
    notes: z.string().max(5000).optional(),
    tags: z.array(z.string()),
    improvementAreas: z.array(z.string().max(30)).max(10),
    gearIds: z.array(z.string()),
    sportData: z.object({ sport: sportTypeSchema, data: z.record(z.unknown()) }),
    race: raceDossierSchema.optional(),
    raceType: z.string().optional(),
    raceTypeLabel: z.string().optional(),
    planSessionId: z.string().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
    deletedAt: z.string().optional(),
    schemaVersion: z.number().int(),
  })
  .superRefine((activity, ctx) => {
    if (activity.kind !== 'race') return;

    if (!activity.race) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['race'], message: '比赛必须填写赛事档案' });
    }
    if (!activity.raceType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['raceType'],
        message: '比赛必须选择比赛项目',
      });
    }

    if (activity.sport === 'football') {
      const data = activity.sportData.data;
      for (const field of ['position', 'score'] as const) {
        if (data[field] == null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['sportData', 'data', field],
            message: `足球比赛必须填写 ${field}`,
          });
        }
      }
      for (const field of ['performanceRating', 'fatigueLevel'] as const) {
        if (activity[field] == null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `足球比赛必须填写 ${field}`,
          });
        }
      }
    }
  });

export type ActivityDraft = Omit<Activity, 'id' | 'createdAt' | 'updatedAt' | 'schemaVersion'> & {
  id?: string;
};
