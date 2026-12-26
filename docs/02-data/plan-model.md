# 计划与课次数据模型

> 所属：数据
> 说明：计划在 v1 只做「生成 → 确认 → 保存 → 打卡」，不做自动重排
> 参考：打勾 / 逐组记录的执行机制参考 `../06-reference/fitness-training-planner.md`；该参考项目的 45 份预设计划未迁入。

---

## 1. 为什么计划要作为独立实体

如果计划只存在于 AI 对话里：

- 无法在首页展示「今日计划」
- 无法计算完成率
- 无法让 AI 知道「你原本打算练什么，实际练了什么」
- 周复盘只能看结果，不能看执行偏差

因此计划必须落库，哪怕 v1 的结构很简单。

---

## 2. 类型定义

```ts
export type PlanGoalType = 'race' | 'fitness' | 'general';
export type PlanSource = 'ai' | 'manual';
export type PlanStatus = 'draft' | 'active' | 'completed' | 'archived';

export interface Plan {
  id: string;
  title: string;                 // 如「半马 1:45 冲刺 · 第 1 周」
  goalType: PlanGoalType;
  goalDescription?: string;      // 「11 月 30 日半马进 1:45」
  targetRaceActivityId?: string; // 关联赛事档案
  startDate: string;             // YYYY-MM-DD
  endDate: string;               // YYYY-MM-DD，含
  style: string;                 // 教练风格标识，见 03-ai/coach-prompt.md
  source: PlanSource;
  status: PlanStatus;
  notes?: string;                // AI 生成的整体思路
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  schemaVersion: number;
}

export type SessionStatus =
  | 'planned'
  | 'completed'
  | 'partial'
  | 'missed'
  | 'skipped';

// 改期不再使用独立状态：日期改为新日期并记录 rescheduledFrom，状态保持 planned。

export type SessionType =
  | 'easy' | 'long' | 'tempo' | 'interval' | 'recovery'
  | 'race_pace' | 'strength' | 'match' | 'cross_training' | 'rest';

export type PlanItemMeasure = 'reps' | 'duration' | 'distance';

export interface PlanItem {
  id: string;                    // 计划内稳定 ID，编辑时保持不变
  name: string;                  // 用户语言
  nameEn?: string;               // 英文名，便于聚合
  measure: PlanItemMeasure;
  sets: number;                  // 1–10
  amount: number;                // reps: 1–100；duration: 秒；distance: 米
  weightKg?: number;             // 计划目标重量，可空
  note?: string;                 // 动作要点或替代方案
}

export interface PlanSession {
  id: string;
  planId: string;
  date: string;                  // YYYY-MM-DD
  order: number;                 // 同一天多条时的顺序
  sport: SportType;
  sessionType: SessionType;
  title: string;                 // 「8 km 轻松跑」
  description?: string;          // 具体说明与注意事项
  target?: {
    durationSec?: number;
    distanceM?: number;
    paceRangeSecPerKm?: [number, number];
    hrZone?: 1 | 2 | 3 | 4 | 5;
    rpeRange?: [number, number];
  };
  items?: PlanItem[];            // sport = 'strength' 时必填；跑步 / 足球用 target
  aiRationale?: string;          // AI 为什么安排这节课
  status: SessionStatus;
  activityId?: string;           // 关联活动的缓存；权威关联在 Activity.planSessionId
  rescheduledFrom?: string;      // 原日期
  createdAt: string;
  updatedAt: string;
}
```

---

## 3. SQLite 表结构

```sql
CREATE TABLE plans (
  id                      TEXT PRIMARY KEY,
  title                   TEXT NOT NULL,
  goal_type               TEXT NOT NULL,
  goal_description        TEXT,
  target_race_activity_id TEXT,
  start_date              TEXT NOT NULL,
  end_date                TEXT NOT NULL,
  style                   TEXT NOT NULL,
  source                  TEXT NOT NULL,
  status                  TEXT NOT NULL,
  notes                   TEXT,
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL,
  deleted_at              TEXT,
  device_id               TEXT NOT NULL,
  sync_dirty              INTEGER NOT NULL DEFAULT 1,
  schema_version          INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_plans_status_start ON plans(status, start_date DESC);

CREATE TABLE plan_sessions (
  id              TEXT PRIMARY KEY,
  plan_id         TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  date            TEXT NOT NULL,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  sport           TEXT NOT NULL,
  session_type    TEXT NOT NULL,
  title           TEXT NOT NULL,
  description     TEXT,
  target_json     TEXT,
  items_json      TEXT,
  ai_rationale    TEXT,
  status          TEXT NOT NULL DEFAULT 'planned',
  activity_id     TEXT,
  rescheduled_from TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE INDEX idx_sessions_plan_date ON plan_sessions(plan_id, date);
CREATE INDEX idx_sessions_date ON plan_sessions(date);
CREATE INDEX idx_sessions_activity ON plan_sessions(activity_id);
```

`plan_sessions` 不单独参与同步：课次随所属计划一起写入 `plans/YYYY.json`，任何课次改动都标记父计划为 dirty 并更新 `plans.updated_at`（见 `github-sync.md`）。

---

## 4. 状态流转

### 计划

```
draft --确认--> active --全部课次结束--> completed
                   |                         |
                   +------用户归档----------> archived
```

- **draft**：AI 生成后、用户确认前。可编辑、可丢弃，首页不展示。
- **active**：同一时间只允许一个 active 计划；新建时提示归档旧计划。
- **completed**：结束日期已过，自动标记；用户可手动归档。

### 课次

| 状态 | 触发 |
| --- | --- |
| planned | 创建默认；改期后仍为 planned，并记录 `rescheduledFrom` |
| completed | 用户打勾（生成最小活动），或关联活动达到目标 |
| partial | 关联活动的实际时长 / 距离 / 完成组数低于目标 70% |
| missed | 日期已过且未完成，App 打开时本地结算 |
| skipped | 用户主动跳过 |

休息课次（`sessionType = 'rest'`）不显示 checkbox，也不计入完成率分母。

#### 4.1 打勾：生成最小活动

- 点课次 checkbox 即视为完成，生成一条最小 `Activity`：
  - 日期、运动、标题来自课次；`source = 'manual'`；`metrics = {}`。
  - 时长取 `target.durationSec`；没有时按 `distanceM` + `paceRange` 估算；两者都没有时弹出完成面板，只填实际时长。
  - `planSessionId` 指向课次；`planSnapshot` 保存当时的计划值（见 `activity-model.md`）。
  - `sport = 'strength'` 的最小活动 `sportData.exercises` 为空，不伪造实际组数；计划动作从 `planSnapshot.items` 读取。
- 课次状态置 `completed`，回填 `activityId`；只显示轻提示「已打卡 · 补记详情」，不触发全屏庆祝。
- v1 一节课只关联一条活动；同一天多课次按 `order` 逐条打勾。

#### 4.2 详细记录与状态重算

- 「记录详情」编辑的是同一条最小活动，不新建第二条。
- 从未打勾、直接点「记录详情」时，创建活动并同时写入 `planSnapshot`，保存后按实际值置 `completed` / `partial`。
- `sport = 'strength'` 的课次用 `items` 预填动作名、组数、次数 / 时长，重量留空；跑步预填目标距离 / 时长 / 配速；足球预填标题与类型。
- 保存后按实际值重算课次状态：
  - 时长、距离或完成组数低于目标 70% → `partial`；
  - 否则 → `completed`；
  - 用户可在课次菜单里手动改回。
- 全屏庆祝只在这次详细保存时触发。
- 若当天已有未关联的同类活动，打勾时提示「关联已有活动 / 新建打卡」，由用户选择，不静默重复创建。

#### 4.3 计划编辑与活动快照

- 标题、说明、`target`、`items` 随时可改；计划值不冻结。
- 活动在首次关联时写入 `planSnapshot`；之后改计划只影响计划页，计划 vs 实际对照和 AI 复盘读快照，历史不失真。
- 快照默认不随计划编辑覆盖；需要时由用户显式「更新快照」。
- 日期、运动是身份字段。已关联活动时改动会弹确认：「只改计划 / 同时改活动 / 取消」，默认只改计划。

#### 4.4 关联、取消与删除

- `Activity.planSessionId` 是权威关联；`PlanSession.activityId` 是缓存，两者在同一事务更新。
- 取消打勾：解除关联，活动保留；若只是最小打卡，可一并删除。
- 删除活动：课次回到 `planned` 并清空 `activityId`。
- 自动匹配只作为建议：同一天、同运动、活动时长或距离达到目标 70% 时，在活动详情或计划页提示「关联到这个课次？」；多条候选时让用户选择。

#### 4.5 改期与错过

- 改期只改日期并记录 `rescheduledFrom`，状态保持 `planned`；原日期不计入完成率，新日期正常计入。
- `missed` 在 App 打开时本地结算，不设后台定时器。
- 未来的 `planned` 课次不进入完成率分母。
- 旧数据中的 `rescheduled` 状态迁移为 `planned`，并保留 `rescheduledFrom`。

---

## 5. 完成率计算

```ts
completionRate = completed / (completed + partial + missed + skipped)
// 仅统计已过日期的课次；未来的 planned 不计入分母
// 休息课次（sessionType = 'rest'）不计入分子或分母
```

- 计划详情展示：完成率、总课次、已完成、部分、错过、跳过、仅打卡。
- 「仅打卡」= 课次已完成并关联了最小活动，但活动没有详细数据；它计入完成率，但在统计和 AI 上下文中标记为低置信度。
- 周复盘时把完成率、每日课次状态与仅打卡数一起提供给 AI。

---

## 6. AI 生成与保存流程

```
用户在对话中提出目标
        ↓
AI 调用 get_stats / get_plan / list_races 获取上下文
        ↓
AI 输出结构化计划 JSON（不发散文本）
        ↓
App 用 Zod 校验并渲染「计划预览」
        ↓
用户编辑 / 删除个别课次 → 确认
        ↓
写入 plans + plan_sessions（status=active）
        ↓
首页与计划页立即可见
```

### 生成约束（写进提示词）

- 单次生成 7–14 天，不超过 14 天。
- 每节课必须有 `sport / sessionType / title`；`sport = 'strength'` 的课次至少有 `items`，其他课至少有 `target`。
- `sport = 'strength'` 必须输出 `items`：每个动作含 `name`、`measure`、`sets`、`amount`，可选 `weightKg`、`note`；每课 1–10 项。
- 跑步、足球课用 `target` 描述距离 / 时长 / 配速 / 心率区，不输出 `items`。
- 器械未知时优先自重或哑铃可替代动作，并在 `note` 说明。
- 每周至少 1 天休息或极轻活动。
- 强度课之间间隔 ≥ 48 小时。
- 若目标赛事在 2 周内，必须包含 taper 安排。
- 足球比赛周需考虑赛前 48 小时减量与赛后恢复。
- 力量训练与高负荷跑步不排在同一天。

计划生成的 `maxTokens` 为 4000，避免 14 天计划与力量动作清单被截断。

### JSON 输出契约

```json
{
  "title": "半马 1:45 · 第 1 周",
  "goalType": "race",
  "goalDescription": "11 月 30 日半马进 1 小时 45 分",
  "startDate": "2026-11-30",
  "endDate": "2026-12-06",
  "style": "scientific",
  "notes": "本周以有氧基础为主，周三安排一次节奏跑。",
  "sessions": [
    {
      "date": "2026-11-30",
      "sport": "running",
      "sessionType": "easy",
      "title": "6 km 轻松跑",
      "description": "心率 2 区，能正常对话。",
      "target": { "distanceM": 6000, "hrZone": 2, "rpeRange": [3, 4] }
    }
  ]
}
```

`sport = 'strength'` 的单个课次示例（`items` 只在此类课次出现）：

```json
{
  "date": "2026-12-01",
  "sport": "strength",
  "sessionType": "strength",
  "title": "下肢力量",
  "description": "中等负荷，动作全程控制。",
  "target": { "durationSec": 2700, "rpeRange": [6, 7] },
  "items": [
    { "id": "s-1", "name": "深蹲", "measure": "reps", "sets": 4, "amount": 8, "weightKg": 40, "note": "可用自重箱式深蹲替代" },
    { "id": "s-2", "name": "罗马尼亚硬拉", "measure": "reps", "sets": 3, "amount": 10, "weightKg": 30 }
  ]
}
```

AI 输出的 `id` 只在本次计划内有效；保存时 App 可替换为 UUID，保证编辑后仍稳定。

**校验失败处理**：把校验错误回传给模型修复一次；仍失败时，如果只有 `items` 不合法，保留课次与 `target`，丢弃 `items` 并提示用户手动补动作清单；如果整体 JSON 不合法，展示原始文本并提示「计划格式异常，可复制后手动创建」。

---

## 7. 首页计划卡

- 当天有 `planned` 课次时展示，最多 2 条；更多显示「还有 N 项」跳转计划详情。
- 每条：checkbox、课次标题、类型、目标、AI 简述（一行）。
- 操作：勾选完成 / 记录详情 / 改期 / 跳过 / 查看详情。
- 勾选：有目标时长（或可按距离 / 配速估算）时一键生成最小活动并显示轻提示；缺时长时弹出完成面板，只填实际时长，RPE 可选、默认折叠。
- 勾选不触发全屏庆祝；全屏庆祝只在「记录详情」保存后出现。
- 全部完成：显示「今日已完成」。
- 当天无课次但有 active 计划 → 展示「今日休息」。
- 无 active 计划 → 不展示该区块。

---

## 8. v1 明确不做

- 自动根据完成率重排剩余课次
- 多计划并行
- 计划模板市场
- 与日历 App 双向同步
- 计划内课次的拖拽日历编辑（先用列表 + 改期按钮）
- 同一课次关联多条活动（v1 一节课一条活动）
- 休息日打卡
