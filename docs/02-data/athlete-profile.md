# 运动档案数据模型

> 所属：数据
> 版本：v1（2026-12-07 设计稿）
> 状态：已实现（2026-12-07）；改动需同步迁移与测试
> 关联：`04-ux/athlete-profile.md`（页面规格）、`03-ai/context-and-tools.md`（AI 注入）
> 实现：`src/core/models/profile.ts`、`src/core/profile/`、`src/core/records/`、`src/core/db/repositories/profileRepository.ts`

---

## 1. 定位

运动档案是教练每次对话都会读到的一页简历：身份、项目、当前目标、身体数据、训练限制与个人纪录。它解决三件事：

1. 让教练知道“这是谁、在为什么训练、身体有什么边界”；
2. 让用户自己的训练史有一页可读的总览，而不是散落在记录与图表里；
3. 让个人纪录只有一个来源，档案页与图表页不会出现两个数字。

档案不是设置项的集合。全部字段可选；跳过档案不影响记录、导入和基本对话。

---

## 2. 设计原则

1. **只存用户说过的**：自动个人纪录不落库，读时从赛事派生；只持久化手动补录、覆盖与隐藏。记录被编辑或删除后，纪录自动跟着变，不会留下过期副本。
2. **一页简历**：字段只保留能改变教练判断的信息。心率区间、伤病史时间线、体测报告不在这里。
3. **单一来源**：档案页、图表页、首页问候与 AI 上下文都读同一份 `AthleteProfile` 与同一个派生函数。
4. **全部可选**：没有必填项。空档案时 AI 明确说“不知道”，而不是编造。
5. **本地优先**：随 `athlete_profile.profile_json` 保存；开启 GitHub 备份后随 `profile.json` 同步；不遥测。

---

## 3. 类型定义

```ts
export type SportType = 'running' | 'football' | 'strength' | 'cycling' | 'hiking' | 'other';

/** 0 = 周一 … 6 = 周日 */
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface AthleteProfile {
  schemaVersion: 2;

  // 身份与项目
  nickname?: string;              // ≤ 20 字
  primarySport?: SportType;
  secondarySports?: SportType[];  // ≤ 3 项，不含主项
  trainingDays?: WeekdayIndex[];  // 通常能训练的星期；去重、升序
  /** 旧版仅存数量；有 trainingDays 时只作兼容，不参与展示。 */
  weeklyTrainingDays?: number;

  // 约束
  constraints?: string;           // ≤ 200 字；伤病、时间、场地等

  // 身体
  body?: BodyMetrics;

  // 目标与纪录
  goals?: AthleteGoal[];          // ≤ 5 个（含已归档）
  manualRecords?: ManualRecord[]; // ≤ 20 条
  hiddenRecordKeys?: string[];    // 被用户隐藏的自动纪录 key

  updatedAt?: string;             // ISO；保存时写入，用于整档 LWW
}

export interface BodyMetrics {
  birthYear?: number;             // 1940 – 当前年 − 10
  heightCm?: number;              // 100 – 250，整数
  weightKg?: number;              // 30 – 250，0.1 kg
  restingHr?: number;             // 30 – 120，整数
  maxHr?: number;                 // 100 – 230，整数，且大于 restingHr
}

export type GoalTarget =
  | { kind: 'time'; seconds: number }
  | { kind: 'text'; text: string };

export type GoalStatus = 'active' | 'achieved' | 'abandoned';

export interface AthleteGoal {
  id: string;                     // uuid
  title: string;                  // 1 – 40 字
  sport: SportType;
  raceType?: string;              // 比赛项目 key，如 half_marathon、football_9v9
  raceTypeLabel?: string;         // 展示名快照
  targetDate?: string;            // YYYY-MM-DD；可选
  target: GoalTarget;
  linkedRaceId?: string;          // 可选，指向 activities.id
  note?: string;                  // ≤ 120 字
  status: GoalStatus;             // “已过期”是派生状态，不落库
  createdAt: string;              // ISO
  achievedAt?: string;            // 标记达成时写入
}

export type RecordMetric = 'time' | 'rating' | 'weight' | 'distance' | 'custom';

export interface ManualRecord {
  id: string;
  sport: SportType;
  metricKey: string;              // 跑步用比赛项目 key；健身等用 'custom:<slug>'
  label: string;                  // 项目或动作名，≤ 24 字
  metric: RecordMetric;
  value: number;                  // time 为秒；rating 1–10；weight 为 kg；distance 为米
  detail?: string;                // 如 '3×5'、'5 次'，≤ 20 字
  unit?: string;                  // 保留字段，旧数据兼容
  achievedOn: string;             // YYYY-MM-DD，不晚于今天
  eventName?: string;             // 赛事名称，仅跑步，≤ 40 字
  note?: string;                  // 保留字段；手动纪录表单不再填写
  createdAt: string;
  updatedAt: string;
}
```

### 3.1 不落库的派生值

```ts
export interface DerivedProfile {
  age?: number;                   // 当前年 − birthYear，标记为“约”
  bmi?: number;                   // 体重 / (身高/100)²，保留 1 位
  trainingDayCount: number;       // trainingDays.length；无新字段时回退 weeklyTrainingDays
  activeGoals: AthleteGoal[];     // 未过期、status = active
  expiredGoals: AthleteGoal[];    // status = active 且 targetDate < 今天
  archivedGoals: AthleteGoal[];   // achieved / abandoned
  records: EffectiveRecord[];     // 见第 5 节
}
```

---

## 4. 兼容旧数据

当前仓库里的 `AthleteProfile` 是 v1：

```ts
interface AthleteProfileV1 {
  nickname?: string;
  primarySport?: string;
  goals?: string[];
  weeklyTrainingDays?: number;
  constraints?: string;
  personalRecords?: Record<string, number>;
}
```

读取时做一次性宽松迁移，不阻塞页面：

| v1 字段 | 迁移方式 |
| --- | --- |
| `goals: string[]` | 每项转成一个 `target.kind = 'text'` 的目标；`status = 'active'`，`createdAt = updatedAt ?? 今天` |
| `weeklyTrainingDays: number` | 保留原字段兜底；用户重新选择训练日后写入 `trainingDays`，不再读它 |
| `personalRecords: Record<string, number>` | 每项转成 `ManualRecord`：`metric = 'custom'`、`unit` 为空、`label` 用 key、`achievedOn = updatedAt 日期`、`note = '旧版数据'` |
| 其他 | 原样保留 |

迁移只在内存中完成，用户首次保存后写回 `schemaVersion: 2`。仓库尚未发布真实数据，无需数据库迁移脚本。

---

## 5. 个人纪录派生

### 5.1 输入

- 所有未删除的 `kind = 'race'` 活动；
- `profile.manualRecords`；
- `profile.hiddenRecordKeys`。

派生函数为纯函数，不访问数据库：

```ts
derivePersonalRecords(races: Activity[], profile: AthleteProfile): EffectiveRecord[]
```

### 5.2 自动纪录规则

| 运动 | 计入条件 | 值 | 择优 | 展示 |
| --- | --- | --- | --- | --- |
| 跑步 | `kind = 'race'` 且有 `raceType` | `race.chipTimeSec ?? race.gunTimeSec ?? durationSec` | 时间最短；相同取更早日期 | `半马 1:48:12` + 赛事名 + 日期 |
| 足球 | `kind = 'race'` 且有 `raceType` 与 `performanceRating` | 自我评分 1–10 | 评分最高；相同取胜 > 平 > 负，再取更早日期 | `九人制 自评 9` + 比分 + 日期 |
| 力量 | 不自动生成 | — | — | 仅手动纪录 |
| 其他 | 不自动生成 | — | — | 不支持手动纪录 |

补充规则：

- 训练记录不计入任何 PR，即使配速更快。跑步 PR 只取比赛成绩。
- 一个 `sport + raceType` 只产生一条自动纪录。
- 跑步的 `ultra`、`cross_country` 仍生成纪录，但界面与 AI 标注“赛道不可比”，不当作跨赛事可比 PR。
- 跑步没有 `chipTimeSec / gunTimeSec` 时使用总时长；这会把比赛中的停顿算进去，界面不额外解释，保持规则简单。
- 赛事被软删除后，自动纪录立即消失；恢复后重新出现。
- 同一项目有多场赛事时，按上述择优规则取一条。

### 5.3 手动覆盖与隐藏

`ManualRecord.metricKey` 与自动纪录的 `sport + raceType` 使用同一命名空间，因此：

1. 存在同 key 的手动纪录 → 生效值为手动值，来源标记 `manual`；原自动值仍计算出来，作为“自动最好”展示。
2. 同 key 再次添加手动纪录 → 覆盖旧手动纪录（界面二次确认）。
3. `hiddenRecordKeys` 含该 key 且无手动纪录 → 不展示该自动纪录。
4. 删除手动纪录 → 自动纪录恢复；若该 key 同时被隐藏，则仍隐藏。
5. 手动纪录的 `metricKey` 可以是任意字符串；力量动作使用 `custom:<slug>`，slug 由名称生成；同名动作视为同一条纪录，保存时覆盖。

### 5.4 有效纪录类型

```ts
export interface EffectiveRecord {
  key: string;                    // `${sport}:${metricKey}`
  sport: SportType;
  metricKey: string;
  label: string;
  metric: RecordMetric;
  value: number;
  unit: string;                   // 由 metric 决定，custom 时使用用户填写的单位
  achievedOn: string;
  source: 'race' | 'manual';
  activityId?: string;            // source = race
  eventName?: string;
  detail?: string;                // 比分与结果、3×5 等短细节
  hidden?: boolean;               // 自动纪录被用户隐藏
  manual?: ManualRecord;          // 手动覆盖时存在
  automatic?: {                   // 被覆盖或可恢复的自动值
    value: number;
    achievedOn: string;
    activityId: string;
    eventName?: string;
    detail?: string;
  };
}
```

排序：主项运动在前，其余按跑步 → 足球 → 力量 → 其他；同运动内按比赛项目默认顺序，手动自定义项按名称排序。

### 5.5 目标状态派生

- `status = 'active'` 且 `targetDate < 今天` → 界面显示“已过期”，AI 不把它当作当前目标；超过 30 天未处理时从 AI 注入中省略。
- 标记达成写入 `status = 'achieved'` 与 `achievedAt`；可同时写入 `linkedRaceId`。
- 放弃写入 `status = 'abandoned'`，不删除。
- 目标不自动改变状态；界面可以给出“用某场比赛标记达成”的建议，但必须由用户确认。

---

## 6. 校验规则

| 字段 | 规则 | 文案 key |
| --- | --- | --- |
| `nickname` | trim 后 ≤ 20 字；可为空 | `profile.errors.nicknameTooLong` |
| `secondarySports` | 去重；不含主项；≤ 3 项 | `profile.errors.tooManySecondary` |
| `trainingDays` | 去重；取值 0–6 | — |
| `constraints` | ≤ 200 字 | `profile.errors.constraintsTooLong` |
| `birthYear` | 1940 – 当前年 − 10 | `profile.errors.birthYearRange` |
| `heightCm` | 100 – 250，整数 | `profile.errors.heightRange` |
| `weightKg` | 30 – 250，最多 1 位小数 | `profile.errors.weightRange` |
| `restingHr` | 30 – 120，整数 | `profile.errors.restingHrRange` |
| `maxHr` | 100 – 230，整数；若同时有静息心率则必须更大 | `profile.errors.maxHrRange` / `maxHrBelowResting` |
| `goals` | 总数 ≤ 5；`title` 1–40；`note` ≤ 120；`target.kind = 'time'` 时 60 ≤ seconds ≤ 86400 | `profile.errors.goalLimit` / `goalNameRequired` / `targetTimeInvalid` |
| `manualRecords` | 总数 ≤ 20；`label` 1–24；`value > 0`；`achievedOn ≤ 今天`；`detail` ≤ 20；`unit` ≤ 8；`note` ≤ 120 | `profile.errors.recordLimit` / `recordValueInvalid` / `recordDateFuture` |
| 关联赛事 | `linkedRaceId` 必须指向同运动、未删除的赛事；目标选了 `raceType` 时还须同项目。失效时清空并提示 | — |

校验失败时不保存，聚焦第一个错误字段；档案页其余内容仍可编辑。

---

## 7. 存储与同步

### 7.1 数据库

沿用现有表，不新增表：

```sql
-- 已存在
CREATE TABLE athlete_profile (
  id           TEXT PRIMARY KEY,
  profile_json TEXT NOT NULL,
  coach_json   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  device_id    TEXT NOT NULL,
  sync_dirty   INTEGER NOT NULL DEFAULT 1
);
```

- `profile_json` 保存完整 `AthleteProfile`（含 `schemaVersion: 2`）。
- 保存时写 `updated_at`、`device_id`、`sync_dirty = 1`，与现有仓储一致。
- 自动个人纪录不落库，因此不需要新索引。

### 7.2 GitHub 备份

- 档案随 `profile.json` 同步，包含身体数据与手动纪录；用户自建私有仓库，App 不运营服务器。
- 档案是单文档，冲突时按 `updatedAt` 整档 LWW，不做字段级合并；两个设备同时长时间编辑档案的概率低，整档覆盖可接受。
- 恢复时若本地 `updatedAt` 更新，保留本地；否则使用仓库版本。
- 删除字段（例如清空体重）是合法修改，必须以 `updatedAt` 判断，不能把“空”当作“未修改”。

### 7.3 隐私

- 身体数据与限制只在本机与用户自己的私有仓库中；App 无账号、无遥测。
- AI 仅在用户发起对话时读取档案；不后台调用、不自动上传。
- AI 不能直接写档案：只能通过 `propose_profile_update` 生成提案，经用户在对话中确认后由 App 写入。

---

## 8. AI 注入

档案是每次请求的固定块，不依赖模型主动调用工具；`get_athlete_profile` 工具仍保留，用于模型追问细节。

### 8.1 注入格式

```markdown
## 运动员档案
- 档案：一政，主项 跑步；兼项 足球、力量；每周 4 天（周二、周四、周六、周日）
- 身体：1990 年生（约 36 岁），178 cm，68.5 kg，静息 52，最大 191
- 当前目标：2026-12-13 城市半马 · 半马 · 1:45:00（目标赛事）
- 训练限制：右膝髌腱敏感，避免连续两天高强度跑
- 个人纪录：半马 1:48:12（2026-10-12 城市半马）；10 km 43:20（2026-09-06 秋季 10K）
- 教练风格：scientific
```

### 8.2 预算与裁剪

- 目标预算约 300 tokens；不裁剪系统提示词与档案块。
- 缺字段时省略对应半句，不写“未知”占位。
- 训练日优先使用 `trainingDays`；只有旧数据时写“每周 N 天”。
- 目标最多 3 个：未过期且 `status = 'active'`，按目标日期升序；无日期排最后。
- 个人纪录最多 5 条：主项运动优先，其次与当前目标同项目的纪录，再按日期倒序；不包含用户隐藏的纪录。
- 限制截断到 200 字；身体数据一行，不注入 BMI（避免模型给出医学化判断）。
- 教练风格取自 `CoachSettings.style`，与档案块合并输出。

### 8.3 空档案与安全边界

无任何档案字段时注入：

```markdown
## 运动员档案
用户尚未填写运动档案。不要编造其目标、身体数据、限制或个人纪录；需要时先追问，或说明缺少哪些信息。
```

安全边界写入系统提示词与档案块说明：

- 身体数据只用于强度、负荷与恢复语境，**不得用来诊断、评判体型或建议减重**。
- 目标代表用户意图，不代表已达成；已过期目标必须描述为“已过期”，不能当作当前计划依据。
- 个人纪录只引用注入或工具返回的值，不推算未提供的成绩。

---

## 9. 复用点

| 位置 | 读取内容 |
| --- | --- |
| 设置总览档案卡 | 昵称首字作头像、昵称、主项、本地标识 |
| 首页问候 | 昵称；空则用“你” |
| 图表「个人纪录」 | `derivePersonalRecords` 的结果，与档案页一致 |
| AI 上下文 | 第 8 节格式 |
| `get_athlete_profile` 工具 | 完整档案 + 有效纪录（最多 10 条） |
| 引导第 2 步 | 只写昵称、主项、训练日，其余留空 |

---

## 10. 测试要点

纯函数与仓储分别测试：

1. 跑步：取最快成绩；同成绩取更早日期；训练记录不计入；软删除赛事不计入。
2. 足球：取最高自评分；同分按胜/平/负；同结果取更早日期。
3. 手动覆盖：手动值生效，自动值保留在 `automatic`；删除手动后自动恢复。
4. 隐藏：`hiddenRecordKeys` 生效；手动纪录优先于隐藏。
5. 目标：过期派生、达成/放弃持久化、关联赛事失效处理。
6. 档案：v1 → v2 迁移；空档案解析；保存后 `updatedAt` 更新。
7. AI 块：字段缺失省略；目标与 PR 裁剪；空档案文案；身体数据不输出 BMI。

---

## 11. 不在本版范围

- 心率五区配置、乳酸阈值、VO₂max 等生理参数；
- 伤病史时间线与康复记录；
- 体测报告、照片、附件；
- 从比赛自动判定目标达成（只给建议，用户确认）；
- 足球赛季累计统计（场次、进球、助攻）——可作为档案页的 P1 补充。
