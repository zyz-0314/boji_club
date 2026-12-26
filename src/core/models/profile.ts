import type { SportType } from './activity';
export type { SportType } from './activity';

export type ThemeMode = 'system' | 'light' | 'dark';
export type Language = 'zh' | 'en';

/** 0 = 周一 … 6 = 周日 */
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface BodyMetrics {
  birthYear?: number;
  heightCm?: number;
  weightKg?: number;
  restingHr?: number;
  maxHr?: number;
}

export type GoalTarget =
  | { kind: 'time'; seconds: number }
  | { kind: 'text'; text: string };

export type GoalStatus = 'active' | 'achieved' | 'abandoned';

export interface AthleteGoal {
  id: string;
  title: string;
  sport: SportType;
  raceType?: string;
  raceTypeLabel?: string;
  targetDate?: string;
  target: GoalTarget;
  linkedRaceId?: string;
  note?: string;
  status: GoalStatus;
  createdAt: string;
  achievedAt?: string;
}

export type RecordMetric = 'time' | 'rating' | 'weight' | 'distance' | 'custom';

export interface ManualRecord {
  id: string;
  sport: SportType;
  metricKey: string;
  label: string;
  metric: RecordMetric;
  value: number;
  detail?: string;
  unit?: string;
  achievedOn: string;
  eventName?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AutoRecordSnapshot {
  value: number;
  achievedOn: string;
  activityId: string;
  eventName?: string;
  detail?: string;
}

export interface EffectiveRecord {
  key: string;
  sport: SportType;
  metricKey: string;
  label: string;
  metric: RecordMetric;
  value: number;
  unit: 'time' | 'score' | 'kg' | 'm' | 'custom';
  achievedOn: string;
  source: 'race' | 'manual';
  activityId?: string;
  eventName?: string;
  detail?: string;
  manual?: ManualRecord;
  automatic?: AutoRecordSnapshot;
  hidden?: boolean;
}

export interface AthleteProfile {
  schemaVersion?: 2;

  nickname?: string;
  primarySport?: SportType;
  secondarySports?: SportType[];
  trainingDays?: WeekdayIndex[];
  /** 旧版只存数量；有 trainingDays 时仅作兼容。 */
  weeklyTrainingDays?: number;

  constraints?: string;
  body?: BodyMetrics;

  goals?: AthleteGoal[];
  manualRecords?: ManualRecord[];
  hiddenRecordKeys?: string[];

  updatedAt?: string;
}

export interface CoachSettings {
  provider: string;
  baseUrl?: string;
  model?: string;
  temperature?: number;
  style?: string;
  /** 回复长度档位，1–5，默认 3（标准）。 */
  replyLength?: number;
  /** 高级设置：教练名字、对用户的称呼、人设与补充指令。 */
  coachName?: string;
  addressAs?: string;
  persona?: string;
  customInstructions?: string;
  /** 数据不足时是否先追问，默认开启。 */
  askWhenInsufficient?: boolean;
  /** 临时保存在 WebView localStorage；接入 Tauri 后改由钥匙串持有，不落库。 */
  apiKey?: string;
}

export interface UiPreferences {
  theme: ThemeMode;
  language: Language;
  showImprovementBlock: boolean;
}
