# 手动创建与自定义安排训练计划

状态：已实现 · 2026-12-13
关联代码：`src/core/models/plan.ts`、`src/core/plans/constraints.ts`、`src/core/dev/savedActivities.ts`、`src/features/plans/`

## 1. 目标与范围

用户不经过 AI，自己创建 7–14 天训练计划；创建后仍可改期、改课次、加删课次。

**包含**

- `/plans` 列表与 `/plans/:id` 详情接入真实数据（localStorage，接口对齐 `planRepository`），移除计划模块内的 mock 依赖。
- 新建计划页：基本信息 + 逐日安排 + 规则提示 + 保存。
- 计划详情：完成 / 跳过 / 改期 / 编辑课次 / 删除课次 / 添加课次 / 归档 / 删除计划。
- 力量课次的动作清单编辑（`PlanItem`）。
- 规则冲突**提示但允许保存**。

**不包含**（见 §9）

- 周模板、复制周、批量套用。
- 训练目标（距离 / 时长 / 配速 / 心率 / RPE）编辑。
- 打卡自动生成活动、计划快照。
- AI 生成计划的流程改动。

## 2. 入口与路由

- `/plans` 头部动作改为两个：`手动创建`（主按钮）、`让 AI 帮我排`（次按钮，仍跳 `/chat`）。
- 空状态同时提供这两个入口。
- 新增路由 `/plans/new`，放在 `AppShell` 内；新建页与详情页同一视觉语言。
- `/plans/:id` 保留。

## 3. 新建计划

### 3.1 基本信息（panel）

| 字段 | 规则 | 默认 |
| --- | --- | --- |
| 标题 | 必填，1–60 字 | 空 |
| 目标类型 | 赛事 / 体能 / 综合（`race` / `fitness` / `general`） | 综合 |
| 关联赛事 | 可选，仅目标类型为赛事时显示；列出已保存与 mock 的赛事活动 | 空 |
| 目标描述 | 可选自由文本 | 空 |
| 开始日期 | `DatePicker`，默认今天 | 今天 |
| 结束日期 | `DatePicker`；与开始日期合计 7–14 天 | 开始 + 6 天 |
| 风格 | 只读显示「自定义」；`Plan.style = 'manual'` | — |

- 开始 / 结束日期变化时互相夹紧：结束早于开始则推到开始 + 6 天；天数超出 7–14 时在字段下方提示并禁止保存（天数属于产品硬规则，不在「提示但允许」范围内）。
- 基本信息完整后即可进入逐日安排，不强制分步；整页为单页滚动。
- `source = 'manual'`，`status = 'active'`（保存即生效）。

### 3.2 逐日安排（panel）

- 从开始日期到结束日期，每天一个 section；标题为星期 + 日期，今天带「今日」标记。
- 每节列出当天课次，按 `order` 排序；空白天显示「休息」弱化行（空白日 = 休息，不写入 rest 课次）。
- 每节末尾「+ 添加课次」；添加上下文日期。
- panel 头显示已排课次数。
- 允许一天多节课；新加课次的 `order` 追加到当天末尾。

### 3.3 课次编辑（Sheet）

新增 / 编辑共用同一个 Sheet，标题分别为「添加课次」「编辑课次」。

| 字段 | 规则 | 备注 |
| --- | --- | --- |
| 日期 | 必填，限制在计划起止内 | 编辑时改日期视为改期，见 §4 |
| 运动 | 仅 running（跑步）/ football（足球）/ strength（健身） | chips + `SportIcon`；不再提供徒步 / 骑行 / 其他 |
| 课次类型 | 按运动切换呈现 | 跑步：单选 `easy` / `long` / `tempo` / `interval` / `recovery` / `race_pace`；足球：多选训练内容 `focus`（射门 `shooting` / 控球 `ball_control` / 逆足 `weak_foot` / 传球 `passing` / 体能 `conditioning`），`sessionType = 'football'`；健身：单选训练分类 `focus`（`upper` / `lower` / `core` / `functional`），`sessionType = 'strength'`，默认 `upper` |
| 标题 | 必填 | 切换运动 / 类型 / 训练内容且标题为空或仍是自动标题时，自动填入默认标题（跑步 = 类型名，足球 = 已选训练内容用 ` / ` 连接，未选则为「足球训练」，健身 = 「力量训练」） |
| 描述 | 可选 | `TextArea` |
| 力量动作 | 仅 `strength` 显示 | 见下 |

力量动作编辑：

- 每行一个 `PlanItem`：动作、组数、数量、单位（次 / 秒 / 米）、重量（可选）。
- 动作选择复用 `src/core/gym/catalog.ts` 与 `customExercisesForPart`；支持「自定义动作」，命名与部位规则沿用录入页，保存时写入个人动作库。
- 单位映射到 `PlanItem.measure`：次 → `reps`，秒 → `duration`，米 → `distance`。
- 支持添加 / 删除行；顺序即 `items` 数组顺序。
- 课次保存按钮：编辑时额外提供「删除课次」（`ConfirmDialog`）。

### 3.4 校验与保存

- 每次改动后运行 `validatePlanConstraints({ plan, sessions })`。
- 违规项以 warning panel 列出，文案通过 `code` 映射 i18n（不复用约束模块里的中文 `message`，保证双语）。
- **保存不被规则违规阻止**；有违规时保存按钮文案为「仍然保存」，并保留提示。
- 以下为完整性要求，会阻止保存：
  - 标题为空；
  - 日期范围不是 7–14 天；
  - 没有任何非休息课次。
- 保存：`localStore.createPlan(plan, sessions)` → 跳转 `/plans/:id`。
- 有未保存改动时离开页面弹确认框。
- 草稿不落盘（本期不做）。

## 4. 计划详情

- 按 `id` 从真实存储读取计划与课次；不存在时显示空状态并可返回。
- `archived` / `completed` 计划只读。
- `active` 计划可编辑：
  - 每节课次行显示状态 chip 与操作。
  - `planned` / `rescheduled`：完成、跳过、更多（改期 / 编辑 / 删除）。
  - `completed` / `skipped`：只读。
  - 每天 section 末尾「+ 添加课次」，复用 §3.3 的 Sheet。
  - 删除课次走 `ConfirmDialog`，删除后当天无课次即视为休息。
- 改期语义：
  - 选择新日期后，`rescheduledFrom = 原日期`、`date = 新日期`、`status = 'rescheduled'`，`order` 追加到新日期末尾。
  - 新日期限制在计划起止内。
  - 再次改期时 `rescheduledFrom` 保留最初日期。
- 完成：`status = 'completed'`；跳过：`status = 'skipped'`。仅改状态，不生成活动。
- 完成率继续使用 `completionRate()`，已结算课次才计入分母。
- 归档：`status = 'archived'`，返回 `/plans`，出现在「历史计划」。
- 删除计划：软删除，写入 `deletedAt`；计划立即从列表、首页与详情中消失，课次不再被读取。
- 「让 AI 调整」保持禁用（预览态）。
- `missed` 不自动产生：本项目不设定时器（决策 #3），未打卡的过去课次保持 `planned`。

## 5. 数据与持久化

- 新增 `src/core/plans/localStore.ts`，localStorage key `boji.plans.v1`。
- 存储结构：`{ plans: Plan[]; sessions: PlanSession[] }`，读时做数组与字段防御。
- 暴露与 `planRepository` 对齐的异步接口，便于 Tauri SQLite 到位后替换：

```ts
interface PlanStore {
  snapshot(): { plans: Plan[]; sessions: PlanSession[] };
  list(): Promise<Plan[]>;
  get(id: string): Promise<Plan | null>;
  sessions(planId: string): Promise<PlanSession[]>;
  create(plan: Plan, sessions: PlanSession[]): Promise<Plan>;
  updateSession(id: string, patch: Partial<PlanSession>): Promise<PlanSession>;
  addSession(session: PlanSession): Promise<PlanSession>;
  deleteSession(id: string): Promise<void>;
  archive(id: string): Promise<void>;
  deletePlan(id: string): Promise<void>;
}
```

- `snapshot` 提供同步首屏读取，并过滤已删除计划及其课次。
- `create` 生成 `uuid`、`createdAt/updatedAt`、`schemaVersion = 1`，补齐 `planId` 与每天 `order`。
- 不写入 mock 计划；首次进入显示真实空状态。
- `mockPlan` / `mockPlanSessions` 仍保留给 AI 工具，首页与计划页已改为真实数据。

## 6. 状态流转

| 当前 | 动作 | 结果 |
| --- | --- | --- |
| `planned` | 完成 | `completed` |
| `planned` / `rescheduled` | 跳过 | `skipped` |
| `planned` / `rescheduled` | 改期 | `rescheduled`，`rescheduledFrom` 记原日期 |
| `rescheduled` | 完成 | `completed` |
| `completed` / `skipped` | — | 只读 |

计划：`active` → 归档 → `archived`；任意状态可删除（软删除）；完成率不再因归档变化。

## 7. i18n

新增 key（zh / en 必须成对，`tests/i18n/parity.test.ts` 保护）：

- `coachStyles.manual`：自定义 / Custom
- `plans.*`：`createTitle`、`basicInfo`、`goalType`、`goalRace`、`goalFitness`、`goalGeneral`、`targetRace`、`goalDescription`、`startDate`、`endDate`、`dayCount`、`rangeHint`、`schedule`、`addSession`、`editSession`、`deleteSession`、`deletePlan`、`deletePlanDesc`、`moveSession`、`rescheduleTitle`、`sessionDate`、`sessionSport`、`sessionType`、`sessionTitle`、`sessionDescription`、`strengthItems`、`addExercise`、`exerciseName`、`sets`、`amount`、`unit`、`weight`、`unitReps`、`unitDuration`、`unitDistance`、`savePlan`、`saveAnyway`、`warningsTitle`、`emptySchedule`、`restDay`、`leaveTitle`、`leaveDesc`、`noSessions`、`planNotFound`
- `plans.sessionTypes.*`：`easy`、`long`、`tempo`、`interval`、`recovery`、`race_pace`、`strength`、`football`、`match`、`cross_training`、`rest`
- `plans.sessionFocus.*`：`shooting`、`ball_control`、`weak_foot`、`passing`、`conditioning`、`upper`、`lower`、`core`、`functional`
- `plans.violations.*`：`duration_out_of_range`、`missing_rest_day`、`hard_sessions_too_close`、`missing_taper`、`unavailable_day`、`missing_fields`

## 8. 测试

- `tests/plans/localStore.test.ts`：创建 / 读取 / 更新 / 添加 / 删除课次 / 归档 / 删除计划；持久化到 mock localStorage；`order` 与 `rescheduledFrom` 写入正确。
- `tests/plans/draft.test.ts`：纯函数负责把编辑态转成 `Plan + PlanSession[]`，校验必填项、日期范围、默认标题、按运动映射课次类型 / 训练内容、力量动作映射。
- 复用 `tests/plans/constraints.test.ts`；新增「违规仍返回可保存结果」的辅助函数测试。
- `npm run typecheck`、`npm test`、`npm run i18n`（如脚本存在则跑 parity）。

## 9. 明确不做

- 周模板 / 复制周 / 批量排课。
- 训练目标编辑（距离、配速、心率、RPE）。
- 首页今日计划卡读取真实计划 —— 作为后续独立改动。
- 打卡时的完整活动预填与计划快照（首页仅有目标时生成最小活动，见 §10）。
- 计划基本信息（标题、日期、目标）的事后编辑 —— 本期只能新建、归档或删除。
- AI 调整计划。

## 10. 首页联动

- 首页「今日计划卡」与「训练排班」读取当前 `active` 计划的真实课次，不再使用 mock。
- 完成 / 跳过 / 改期写回计划存储：
  - 完成：`status = 'completed'`；课次有目标时长或距离时，沿用首页原有逻辑生成一条最小活动并写入 `activityId`，无目标时只改状态。
  - 跳过：`status = 'skipped'`。
  - 改期：移到次日；若次日超出计划结束日，则跳转计划详情手动改期。
  - 撤销：恢复 `status = 'planned'`，改期过的课次回到原日期并清除 `rescheduledFrom`。
- 当天课次被改期后，首页凭证仍显示本次操作；重新进入首页时按真实日期显示。
- 计划天数 7–14 天为硬限制；休息日间隔、高强度间隔、赛前减量仅提示。
