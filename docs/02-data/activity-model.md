# 活动数据模型（训练 / 赛事）

> 所属：数据
> 状态：实现基线，改动需同步更新本文件与迁移脚本

---

## 1. 设计原则

1. **一个核心，多个扩展**：所有运动共享 `Activity` 核心字段；差异部分放入按运动判别的 `sportData` JSON，并由 Zod 校验。
2. **赛事不是标签，是对象**：`kind = 'race'` 时必须选择比赛项目并填写赛事档案；赛事在 AI 上下文中始终高权重。
3. **比赛项目可配置**：选定运动后再选具体项目（10 km、半马、五人制等）；选项顺序可由用户调整。
4. **存 SI 单位**：距离米、时间秒、重量千克、温度摄氏度；展示层按语言转换。
5. **时间存绝对时刻 + 原始时区**：跨时区比赛（如出国跑马）不能丢失本地时间语义。
6. **永不物理删除**：使用 `deletedAt` 软删除，为后续同步与恢复留余地。
7. **可导出**：所有表可序列化为 JSON，附件单独打包。

---

## 2. 核心类型定义

```ts
export type SportType =
  | 'running'
  | 'football'
  | 'referee'      // 足球裁判，仅 kind === 'race'
  | 'strength'
  | 'cycling'      // 预留
  | 'hiking'       // 预留
  | 'other';

export type ActivityKind = 'training' | 'race';

export type ActivitySource = 'manual' | 'file' | 'coros_mcp';

export interface Activity {
  id: string;                    // uuid v4
  kind: ActivityKind;
  sport: SportType;
  title?: string;                // 缺省时由运动 + 时间生成展示标题

  startAt: string;               // ISO 8601；手动录入只记日期（本地 00:00），导入/COROS 保留原始时间
  endAt?: string;
  durationSec: number;           // 总时长（含间歇休息）；裁判记录不需要计时，可为 0
  movingSec?: number;            // 有效运动时长
  timezone: string;              // IANA，如 Asia/Shanghai

  source: ActivitySource;
  sourceId?: string;             // 设备侧活动 ID，用于去重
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

  perceivedExertion?: number;    // RPE 1–10，训练强度
  performanceRating?: number;    // 自我表现评分 1–10（比赛常用，足球比赛必填）
  fatigueLevel?: number;         // 赛后疲劳 1–10
  trainingValue?: number;        // 锻炼价值 1–10
  feeling?: 'great' | 'good' | 'ok' | 'bad' | 'awful';
  notes?: string;                // 训练日记，自由文本
  tags: string[];
  improvementAreas: string[];    // 待提升方面，如 盘带 / 对抗 / 配速控制

  gearIds: string[];

  sportData: SportData;          // 判别联合
  race?: RaceDossier;            // kind === 'race' 时必填

  raceType?: string;             // 规范化项目 key，仅 kind === 'race'
  raceTypeLabel?: string;        // 展示名快照（内置或自定义）

  planSessionId?: string;        // 关联的计划课次（权威关联）
  planSnapshot?: PlanSnapshot;   // 关联时的计划值快照
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  schemaVersion: number;         // 当前为 1
}
```

```ts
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
```

### 2.1 通用指标

```ts
export interface ActivityMetrics {
  avgHr?: number;
  maxHr?: number;
  restingHr?: number;
  avgPaceSecPerKm?: number;
  bestPaceSecPerKm?: number;
  avgSpeedMps?: number;
  cadence?: number;              // 跑步步频 / 骑行踏频
  strideLengthM?: number;
  groundContactMs?: number;
  verticalOscillationMm?: number;
  caloriesKcal?: number;
  elevationGainM?: number;
  hrZonesSec?: [number, number, number, number, number];
  trainingLoad?: number;         // sRPE = RPE × 分钟；有设备负荷时优先设备值
  powerAvgW?: number;
  powerMaxW?: number;
}
```

### 2.2 分运动扩展

```ts
export type SportData =
  | { sport: 'running'; data: RunningData }
  | { sport: 'football'; data: FootballData }
  | { sport: 'referee'; data: RefereeData }
  | { sport: 'strength'; data: StrengthData }
  | { sport: 'cycling'; data: CyclingData }     // 预留
  | { sport: 'hiking'; data: HikingData }       // 预留
  | { sport: 'other'; data: GenericData };
```

#### 跑步

```ts
export interface RunningData {
  workoutType?: 'easy' | 'long' | 'tempo' | 'interval' | 'recovery' | 'race_pace' | 'fartlek' | 'other';
  surface?: 'road' | 'track' | 'trail' | 'treadmill' | 'mixed';
  splits?: Split[];              // 每公里或每段
  avgGradePct?: number;
  strideCount?: number;
}

export interface Split {
  index: number;
  distanceM: number;
  durationSec: number;
  avgHr?: number;
  avgPaceSecPerKm?: number;
  elevationGainM?: number;
}
```

#### 足球

```ts
export interface FootballData {
  format?: '5v5' | '9v9' | '8v8' | '11v11' | 'futsal' | 'other'; // 训练用；比赛以 raceType 为准
  position?: 'GK' | 'CB' | 'LB' | 'RB' | 'DM' | 'CM' | 'AM' | 'LW' | 'RW' | 'ST' | 'other';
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
  keyEvents?: string[];          // 进球、助攻、失误等时间点描述
  venue?: string;
  surface?: 'grass' | 'artificial' | 'indoor' | 'other';
  splits?: Split[];              // 分段详情（与跑步同结构）
}
```

> 足球比赛大多没有设备数据，核心是主观复盘：位置、进球 / 助攻、自评分、疲劳、待提升方面与训练日记。

#### 足球裁判

```ts
export type RefereeFormat = '5v5' | '8v8' | '11v11';

export type RefereeRole =
  | 'first'        // 第一裁判（五人制）
  | 'second'       // 第二裁判（五人制）
  | 'main'         // 主裁判（八人制 / 十一人制）
  | 'assistant1'   // 第一助理裁判
  | 'assistant2'   // 第二助理裁判
  | 'fourth';      // 第四官员

export interface RefereeData {
  format?: RefereeFormat;        // 与 raceType 一致：referee_5v5 / referee_8v8 / referee_11v11
  role?: RefereeRole;            // 可选角色由赛制决定
  matchFirstHalfSec?: number;    // 比赛时间：上半场（赛事详情填写）
  matchSecondHalfSec?: number;   // 比赛时间：下半场
}
```

> 裁判记录只出现在比赛（`kind === 'race'`）下。核心数据为日期、赛事名称、比赛地点（`locationName`）、跑动距离（`distanceM`）、平均心率与卡路里（`metrics`），以及自定义文本记录（`notes`）。角色可选项：五人制为第一 / 第二裁判；八人制与十一人制为主裁判、第一 / 第二助理裁判、第四官员。
> 比赛时间在赛事详情中以「上半场 + 下半场」填写；基础信息另有「实际时间」（`durationSec`），默认取两段之和，可手动修改。

#### 健身 / 力量

```ts
export interface StrengthData {
  /** 旧字段：仅用于历史数据展示，新记录不再写入。 */
  sessionType?: 'full_body' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'core' | 'other';
  bodyParts?: StrengthBodyPart[]; // 两级部位中多选的二级部位
  exercises: ExerciseSet[];
  totalVolumeKg?: number;        // Σ 次数 × 重量
  totalSets?: number;
  muscleGroups?: string[];       // 旧字段，新记录不写入
}

export interface ExerciseSet {
  name: string;                  // 当前语言的动作名，同时存 nameEn 便于聚合
  nameEn?: string;
  bodyPart?: StrengthBodyPart;   // 录入该动作时选中的部位
  targetsZh?: string;            // 主要刺激部位，来自动作目录
  targetsEn?: string;
  measure?: 'reps' | 'duration'; // 计量方式，缺省按 reps
  sets: { reps?: number; durationSec?: number; weightKg?: number; rpe?: number }[];
  notes?: string;
  feeling?: 'easy' | 'challenging' | 'hard' | 'pain';   // 动作级四档感受
}
```

- 一次健身训练记一条 `Activity`；部位按两级结构多选，一级分类为上半身 / 下半身 / 核心 / 功能性训练，二级部位与动作目录见 `02-data/gym-catalog.md`。动作各自成组，按计量方式逐组记录：次数类记次数（必填）与重量（可选），计时类（平板支撑、靠墙静蹲等）记时长秒数（必填）与重量（可选），不写 `reps`。详细规则见 `04-ux/exercise-measure.md`。
- 不记录运动时间：手动记录的 `durationSec` 为 0；由计划生成的记录保留计划时长用于负荷计算，但表单与详情不显示时长。
- 没有时长时，负荷按「组数 × RPE × 2」估算写入 `metrics.trainingLoad`，用于热力图与连续训练统计；旧记录在首页读取时按同一规则补算。
- 不记录平均心率与卡路里：健身记录的 `metrics.avgHr` 与 `metrics.caloriesKcal` 留空。
- 按计划完成时，动作、组数、次数与计划重量由 `PlanItem` 预填；用户在记录编辑中逐组改成实际值。
- 空白动作、没有有效组的动作在保存时跳过；至少一组才计入。
- `totalSets` = Σ 各组数；`totalVolumeKg` = Σ 次数类组的次数 × 重量（计时类组不计入容量）；动作数由 `exercises.length` 得出。
- 每个动作可选四档感受：轻松 / 有挑战 / 很难 / 疼痛（对应参考项目 planner 的 `ExerciseFeeling`，记录时的交互也沿用其逐组录入方式）。

#### 通用

```ts
export interface GenericData {
  description?: string;
  custom?: Record<string, string | number | boolean>;
}
```

---

## 3. 比赛项目（Race Type）

比赛在选定运动后，还要选择具体项目。项目是**可配置的选项列表**，用户可以拖拽排序，把最常参加的项目放在最顺手的位置。

```ts
export interface RaceTypeOption {
  key: string;              // 稳定标识，如 'half_marathon'
  sport: SportType;
  labelZh: string;
  labelEn: string;
  defaultOrder: number;     // 内置默认顺序
  builtin: boolean;         // false 表示用户自定义
  useCount: number;         // 选择次数，用于智能排序
  lastUsedAt?: string;
  manualOrder?: number;     // 用户拖拽后的固定顺序
  hidden?: boolean;
}
```

### 3.1 内置项目

| 运动 | key | 中文 | English | 默认序 |
| --- | --- | --- | --- | --- |
| 跑步 | `track_800m` | 800 米 | 800 m | 10 |
| 跑步 | `track_1500m` | 1500 米 | 1500 m | 20 |
| 跑步 | `track_3000m` | 3000 米 | 3000 m | 30 |
| 跑步 | `road_5k` | 5 公里 | 5 km | 40 |
| 跑步 | `road_10k` | 10 公里 | 10 km | 50 |
| 跑步 | `half_marathon` | 半程马拉松 | Half Marathon | 60 |
| 跑步 | `marathon` | 全程马拉松 | Marathon | 70 |
| 跑步 | `ultra` | 超级马拉松 | Ultra Marathon | 80 |
| 跑步 | `cross_country` | 越野跑 | Trail / Cross Country | 90 |
| 跑步 | `other` | 其他 | Other | 999 |
| 足球 | `football_5v5` | 五人制 | 5-a-side | 10 |
| 足球 | `football_9v9` | 九人制 | 9-a-side | 20 |
| 足球 | `football_8v8` | 八人制 | 8-a-side | 30 |
| 足球 | `football_11v11` | 十一人制 | 11-a-side | 40 |
| 足球 | `futsal` | 室内五人制 | Futsal | 50 |
| 足球 | `other` | 其他 | Other | 999 |
| 足球裁判 | `referee_5v5` | 五人制 | 5-a-side | 10 |
| 足球裁判 | `referee_8v8` | 八人制 | 8-a-side | 20 |
| 足球裁判 | `referee_11v11` | 十一人制 | 11-a-side | 30 |

- 足球裁判的赛制决定可选角色：`referee_5v5` → 第一裁判 / 第二裁判；`referee_8v8`、`referee_11v11` → 主裁判 / 第一助理裁判 / 第二助理裁判 / 第四官员。

- 选择「其他」时可填写自定义名称，保存后作为自定义选项留在该运动的列表里，key 使用 `custom_<uuid>`。
- 列表不追求穷尽，用户可通过自定义补足。

### 3.2 排序规则

1. 用户手动拖拽过 → 按 `manualOrder` 升序。
2. 否则按「使用次数降序 → 最近使用时间降序 → 默认顺序升序」。
3. 每次选择后 `useCount + 1`，更新 `lastUsedAt`。
4. 设置页提供「恢复默认顺序」，清除 `manualOrder` 与使用统计。
5. 自定义项目与内置项目一起参与排序；不用的项目可隐藏。

### 3.3 存储

```sql
CREATE TABLE race_type_options (
  sport         TEXT NOT NULL,
  key           TEXT NOT NULL,
  label_zh      TEXT,
  label_en      TEXT,
  default_order INTEGER NOT NULL,
  builtin       INTEGER NOT NULL DEFAULT 1,
  use_count     INTEGER NOT NULL DEFAULT 0,
  last_used_at  TEXT,
  manual_order  INTEGER,
  hidden        INTEGER NOT NULL DEFAULT 0,
  updated_at    TEXT NOT NULL,
  device_id     TEXT NOT NULL,
  sync_dirty    INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (sport, key)
);
```

首次启动时按内置表写入种子数据。`Activity.raceType` 存 key，`raceTypeLabel` 存展示名快照。

### 3.4 常用赛事与地点（快捷项）

比赛录入的赛事名称、比赛地点按运动分别记忆，来源为用户手动保存的比赛记录（不含示例数据）：

```ts
export interface RaceShortcutEntry {
  name: string;
  lastUsedAt: string;   // ISO，用于最近排序
  pinned: boolean;      // 手动置顶
}
```

- 存储键：`boji.raceShortcuts.v1`，结构为 `{ [sport]: { events: Entry[]; venues: Entry[]; matchTimes: Entry[] } }`。
- 快捷项分三类：赛事名称、比赛地点、比赛时间（`45+45` 形式，仅足球裁判）。
- 排序：置顶项在前，其余按 `lastUsedAt` 降序。
- 每项按名称去重；保存比赛时更新对应赛事与地点；任一项为空则不记录。
- 赛事与地点互相独立，不联动；同一赛事在不同地点分别进入各自列表。
- SQLite 接入后迁移到 `race_shortcuts` 表，字段与上表一致。

---

## 4. 赛事档案

跑步比赛通常佩戴手表，指标、采样与训练记录完全一致；`kind = 'race'` 只额外启用赛事档案与更高的分析权重。足球比赛多数没有设备数据，以主观评分为主。

```ts
export interface RaceDossier {
  eventName: string;             // 必填
  eventCategory?: string;        // 可选自由文本：联赛 / 友谊赛 / 杯赛 …
  distanceM?: number;            // 跑步项目可由 raceType 自动带入，可改
  bib?: string;

  chipTimeSec?: number;
  gunTimeSec?: number;
  overallRank?: number;
  categoryRank?: number;
  fieldSize?: number;
  resultText?: string;           // 名次、比分等自由文本兜底

  weather?: {
    tempC?: number;
    condition?: 'sunny' | 'cloudy' | 'rain' | 'wind' | 'snow' | 'hot' | 'cold' | 'other';
    windMps?: number;
    humidityPct?: number;
  };
  courseProfile?: string;        // 赛道起伏、海拔、路况

  keyMoments?: string[];         // 临场笔记：第 30 公里抽筋、下半场换位等
  mentalNotes?: string;          // 心理状态
  mistakes?: string[];
  nutrition?: string;            // 补给策略与执行
  gearUsedIds?: string[];
  photos?: string[];             // 本地相对路径

  importance: 1 | 2 | 3;         // 1 一般比赛，3 目标赛事
  isGoalRace?: boolean;
}
```

**比赛项目**不放在 `race_json` 里，而是存于 `Activity.raceType / raceTypeLabel`，便于筛选与排序。

**AI 权重规则**：`importance = 3` 的赛事及其前后各 14 天训练，在复盘与计划生成中优先纳入上下文；详见 `03-ai/context-and-tools.md`。

---

## 5. SQLite 表结构

```sql
CREATE TABLE activities (
  id                TEXT PRIMARY KEY,
  kind              TEXT NOT NULL CHECK (kind IN ('training','race')),
  sport             TEXT NOT NULL,
  race_type         TEXT,
  race_type_label   TEXT,
  title             TEXT,
  start_at          TEXT NOT NULL,
  end_at            TEXT,
  duration_sec      INTEGER NOT NULL,
  moving_sec        INTEGER,
  timezone          TEXT NOT NULL,
  source            TEXT NOT NULL,
  source_id         TEXT,
  source_meta_json  TEXT,
  indoor            INTEGER,
  location_name     TEXT,
  distance_m        REAL,
  metrics_json      TEXT NOT NULL,
  perceived_exertion INTEGER,
  performance_rating INTEGER,
  fatigue_level     INTEGER,
  feeling           TEXT,
  notes             TEXT,
  tags_json         TEXT NOT NULL DEFAULT '[]',
  improvement_areas_json TEXT NOT NULL DEFAULT '[]',
  gear_ids_json     TEXT NOT NULL DEFAULT '[]',
  sport_data_json   TEXT NOT NULL,
  race_json         TEXT,
  plan_session_id   TEXT,
  plan_snapshot_json TEXT,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  deleted_at        TEXT,
  device_id         TEXT NOT NULL,
  sync_dirty        INTEGER NOT NULL DEFAULT 1,
  schema_version    INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_activities_start ON activities(start_at DESC);
CREATE INDEX idx_activities_sport_start ON activities(sport, start_at DESC);
CREATE INDEX idx_activities_kind_start ON activities(kind, start_at DESC);
CREATE INDEX idx_activities_race_type ON activities(race_type) WHERE race_type IS NOT NULL;
CREATE INDEX idx_activities_plan_session ON activities(plan_session_id);
CREATE UNIQUE INDEX idx_activities_source ON activities(source, source_id)
  WHERE source_id IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE activity_samples (
  activity_id   TEXT PRIMARY KEY REFERENCES activities(id) ON DELETE CASCADE,
  sample_sec    INTEGER NOT NULL DEFAULT 5,   -- 采样间隔
  data_json     TEXT NOT NULL                  -- 压缩后的时间序列
);
```

### 5.1 时间序列存储

- `activity_samples` **不参与** GitHub 同步（体积原因，见 `github-sync.md` 第 11 节）；样本随本机数据库保存与导出。

- 统一降采样到 **5 秒 / 点**，字段：`t`（相对开始的秒数）、`hr`、`pace`、`cadence`、`lat`、`lng`、`alt`。
- 以 `data_json` 存储为列式数组，例如 `{ t: [...], hr: [...], pace: [...] }`，比对象数组节省 40% 以上空间。
- GPS 为辅助数据：默认不展示地图，仅用于配速真实性校正与海拔曲线。
- 单次 3 小时跑步约 2160 个点，压缩后 < 60 KB，可接受。

### 5.2 计划关联与快照

- `Activity.planSessionId` 是权威关联；`PlanSession.activityId` 是缓存，两者在同一事务更新。
- v1 一个计划课次只关联一条活动；额外活动保持独立。
- 首次关联或首次详细保存时写入 `planSnapshot`；之后计划改版不覆盖快照，除非用户显式「更新快照」。
- 最小打卡活动：`source = 'manual'`、`metrics = {}`、时长取计划目标或估算；`sport = 'strength'` 的课次 `sportData.exercises` 为空，计划动作从快照读取。
- 取消关联或删除活动：课次回到 `planned` 并清空 `activityId`；活动软删除保留在回收范围。
- 日期、运动等身份字段在计划与活动之间不一致时，以活动自己的值为准，活动详情显示「与当前计划不一致」提示。
- 计划 vs 实际对照读 `planSnapshot`，不读当前计划值。

---

## 6. 去重规则

导入或同步时按以下顺序判断：

| 级别 | 条件 | 处理 |
| --- | --- | --- |
| L1 精确 | `source + sourceId` 相同 | 静默跳过，更新 `updatedAt` |
| L2 强模糊 | 同 `sport`，开始时间差 ≤ 3 分钟，距离差 ≤ 3%，时长差 ≤ 5% | 弹出对比卡，用户选择「合并 / 保留两条 / 跳过」 |
| L3 弱模糊 | 同 `sport`，开始时间差 ≤ 30 分钟，距离差 ≤ 10% | 列表中标黄提示「可能重复」，不阻断保存 |

**合并策略**：保留用户手动补充的 `notes / tags / RPE / race / performanceRating / fatigueLevel / improvementAreas`，设备指标以更完整的一方为准；`source` 保留原始来源并记录 `mergedFrom`。

---

## 7. 字段校验（Zod 要点）

- `kind === 'race'` → `race` 必填、`race.eventName` 非空、`raceType` 必填。
- `raceType` 必须属于该运动的有效选项（内置或自定义）。
- `sport === 'running'` → `sportData.data` 必须匹配 `RunningData`。
- `sport === 'football' && kind === 'race'` → 必填 `sportData.data.position`、`performanceRating`、`fatigueLevel`、`sportData.data.score`。
- `durationSec > 0`；`startAt` 必须是合法 ISO 时间。
- `notes` ≤ 5000 字；`perceivedExertion`、`performanceRating`、`fatigueLevel`、`trainingValue` 为 1–10 的整数。
- `improvementAreas` 最多 10 项，每项 ≤ 30 字。
- `importance` 为 1–3。
- 足球 `score` 与 `result` 若同时存在，需一致（如 2:1 不能是 loss）。
- 力量 `totalVolumeKg` 若缺省，可由 `exercises` 计算。
- `planSnapshot` 若存在，字段与 `PlanSession` 对齐；`items` 最多 10 项，`sets` 为 1–10。
- `planSnapshot.items` 的 `amount` 按 `measure` 校验：reps 1–100、duration 5–600 秒、distance 100–10000 米。
- 最小打卡活动允许 `metrics` 与 `sportData` 为空，但 `durationSec` 仍必须 > 0。
- `planSessionId` 应指向有效的计划课次；课次被软删除时仍允许保留关联，用于历史展示。

---

## 8. 展示规则

| 运动 | 列表主信息 | 副信息 |
| --- | --- | --- |
| 跑步 | 距离 + 时长 | 平均配速、平均心率、RPE |
| 足球 | 赛事项目 + 比分 + 自评分 | 位置、进球 / 助攻、疲劳 |
| 健身 | 训练部位 + 总容量 | 组数、时长、RPE |
| 通用 | 标题 + 时长 | 训练日记摘要 |

- 赛事条目始终带「比赛」徽标，并显示比赛项目（如「半马」「五人制」）。
- 足球比赛列表优先显示比分与自评分，不显示距离。
- 配速格式：`5'10"/km`；速度格式（骑行）：`32.4 km/h`。
- 距离：< 1 km 显示米，≥ 1 km 显示公里并保留 1–2 位小数。
- 来自计划的活动显示「来自计划 · 第 N 天」chip；计划快照默认折叠，展开只读。
- 没有详细数据的最小打卡活动显示「仅打卡」徽标和「补记详情」入口。

---

## 9. 版本与迁移

- 每条记录带 `schemaVersion`。
- 迁移脚本按版本号顺序执行，只增不改；破坏性变更需写转换函数。
- 导出包包含 `schemaVersion`，导入时自动升级。
- 代码位置建议：`src/core/db/migrations/00X_*.ts`。

---

## 10. 与 AI 的关系

| 用途 | 字段 |
| --- | --- |
| 单次复盘 | 核心指标、`sportData`、`notes`、`RPE`、`feeling`、`planSnapshot` 与计划 vs 实际对比 |
| 赛后深度复盘 | `race` 全量、`raceType`、`performanceRating`、`fatigueLevel`、`improvementAreas`、同类历史赛事、赛前 4 周训练 |
| 足球比赛复盘 | 比分、位置、进球 / 助攻、自评分、疲劳、待提升方面、训练日记 |
| 趋势分析 | 按周聚合的时长、距离、负荷、强度分布；待提升项出现频次 |
| 计划生成 | 近 4 周负荷、计划完成率、仅打卡数、目标赛事 `importance`、待提升项 |
| 计划完成度 | `planSessionId`、`planSnapshot`、逐日状态、仅打卡标记 |

AI 读取通过工具层完成，不直接拼 SQL；字段设计需保证工具返回的摘要足够紧凑（见 `03-ai/context-and-tools.md`）。

**触发原则**：所有 AI 分析与复盘都由用户主动发起对话或点击按钮触发；不设定时器、不做条件自动触发、不在后台调用模型。
