# 参考项目：fitness_training_planner

> 所属：参考
> 状态：只读参考，不是 Boji Club 的实现规格
> 记录日期：2026-12-05
> 本地路径：`D:\fitness_training_planner`

---

## 1. 项目概况

- 课程设计项目：Java Swing GUI + 内嵌 Derby，Maven 构建，主类 `com.fitnessplanner.Main`，保留 CUI 入口。
- 7 个界面：Home、Choose Plan、Record Session、History、Calendar、Diet Tips、Creators。
- 预设内容：45 份训练计划（3 经验等级 × 5 目标 × 30/45/60/90 分钟），约 920 条动作，214 条动作缩略图映射；19 个测试类。
- 定位：健身房训练计划推荐 + 记录；只覆盖 Home / Gym / Field 的力量与体能场景，不覆盖跑步、足球。

---

## 2. 结论

- 代码不可直接复用：Java Swing / Derby → React / TypeScript / SQLite；单运动 → 多运动；固定计划日 → 日期化课次。
- 可参考的是产品模式、数据结构和交互契约，而不是 45 份计划本身。
- **45 份预设计划与目标 / 等级匹配算法不迁入 Boji Club**（作者 2026-12-05 明确否决）。

---

## 3. 已写入 Boji docs 的内容

### 3.1 计划执行机制

AI 计划保存之后：

- 计划详情按日期显示课次，课次可展开动作清单。
- 打勾完成 → 生成一条最小 `Activity`：日期、运动、标题来自课次，时长取 `target`；关联 `planSessionId`，并写入 `planSnapshot`。
- 「记录详情」编辑同一条 Activity，用 `PlanItem` 预填；保存后按实际值重算 `completed` / `partial`。
- 计划值随时可改；活动保存计划快照，历史对照读快照。
- 休息日不显示 checkbox，也不计入完成率；改期保留 `rescheduledFrom`；`missed` 在 App 打开时本地结算。
- 一节课只关联一条活动；自动匹配只作为建议，不静默关联。

对应文档：

- `02-data/plan-model.md` 4.1–4.5、5、6
- `02-data/activity-model.md` 5.2
- `04-ux/screens.md` 3.4、5.4、9.2、13
- `03-ai/features.md` 7.2–7.6
- `03-ai/coach-prompt.md` 6.4、9
- `03-ai/context-and-tools.md` 4.6

### 3.2 详细记录后的庆祝

- 只在实际填写并保存详细记录时触发一次全屏庆祝；打勾只给轻提示。
- 对应 `04-ux/screens.md` 13 与 `04-ux/visual-direction.md` 第 7 节的动效例外。
- 触发时机参考 planner 的 `CelebrationOverlay`，但没有搬它的视觉样式。

### 3.3 动作级记录与四档感受

- 每条记录内按动作分组，逐组填写实际完成量；空白动作与空白组在保存时跳过。
- 每个动作可选四档感受：轻松 / 有挑战 / 很难 / 疼痛，存于 `ExerciseSet.feeling`。
- 按计划完成时，动作、组数、次数与计划重量按 `PlanItem` 预填；用户进入记录详情逐组修正为实际值（planner 的「计划值作默认、实际值可改」）。
- 健身记录不需要运动时间。
- 对应文档：`02-data/activity-model.md` 2.2 健身 / 力量、`04-ux/screens.md` 5.4 健身追加与 6.1。

---

## 4. 讨论中确认、但尚未写入 docs 的候选

以下为 2026-12-05 迁移讨论中的选择，当前 docs 还没有对应规格；保留为后续候选，**不代表已实现**：

- 统计：近 30 天 vs 前 30 天对比摘要、年度热力图交互、近 4 周场次柱状图。
- 档案：身体档案（年龄 / 身高 / 体重）与 BMI、高冲击动作、年龄提示；需要至少一个动作 `highImpact` 字段，当前 docs 未定义。
- 内容：按训练目标给出的饮食提示卡。

参考实现位置：`RecentTrainingSummary`、`CalendarScreen`、`WeeklyActivityChart`、`BodyMetricsAdvisor`、`DietTipProvider`、`ExerciseFeelingPicker`。

---

## 5. 明确不迁移

- 45 份预设计划、目标 / 等级 / 时长匹配（`PlanMatcher`）、计划星级与使用历史（`UsedPlan`）。
- 计划元数据（场地 / 器械 / 高冲击）作为独立匹配维度。
- YouTube 创作者推荐（`TrainingResourceAdvisor`）。
- 动作示范缩略图（`exercise_thumbnails.csv`）。
- 完整饮食提示界面（若后续只做内容卡，可再评估）。
- planner 的视觉主题（绿色强调、深色侧栏、卡片样式）；Boji 保持自己的视觉系统。

---

## 6. 参考代码位置

| 文件 | 用途 | 与 Boji 的关系 |
| --- | --- | --- |
| `service/PlanMatcher.java` | 目标 / 等级硬筛选 + 时长 / 天数打分 | 未迁移；若未来做预设计划库可参考 |
| `service/TrainingLogService.java`、`model/TrainingSession.java`、`ExerciseResult`、`SetResult` | 逐组记录、计划快照、更正保留 ID | 影响 `plan-model.md` 4.2 / 4.4 与 `activity-model.md` 5.2 |
| `gui/screens/HomeScreen.java` | 今日清单、已保存记录自动勾选 | 影响计划详情打勾与自动匹配建议 |
| `service/TrainingFeedbackService.java`、`gui/CelebrationOverlay.java` | 保存反馈、庆祝 | 只采用「详细保存后庆祝一次」的触发时机 |
| `service/RecentTrainingSummary.java`、`gui/screens/CalendarScreen.java`、`WeeklyActivityChart.java` | 近 30 天摘要、年度热力图、4 周柱状图 | 尚未写入 docs |
| `service/BodyMetricsAdvisor.java` | BMI / 年龄 / 高冲击提示 | 尚未写入 docs；依赖 `highImpact` |
| `service/DietTipProvider.java`、`TrainingResourceAdvisor.java` | 饮食提示、创作者推荐 | 饮食暂未写入；创作者不迁移 |
| `resources/data/plans.csv`、`plan_exercises.csv`、`exercise_thumbnails.csv` | 45 份计划、动作、缩略图 | 不迁入 |

---

## 7. 维护说明

- 这是参考记录，不是 Boji 的实现基线；实现时以 `docs/02-data`、`03-ai`、`04-ux` 的对应章节为准。
- 若 planner 本地项目或迁移决策变化，更新本文的「已写入 / 尚未写入 / 不迁移」三节。
