# AI 上下文审计

> 生成：`node scripts/audit-context.mjs` · 2026-12-18
> 口径：字符估算 token（CJK 1 token/字，拉丁 1.3 token/词，符号 0.25）。用于相对比较，不等同于厂商计费。

## 1. 结论

- 扫描 **25** 个 AI 面向 Markdown，**6612** 行，估算 **82645** tokens。
- 其中 **24208** tokens 属于「代码已接管」的规范性内容，实现时不需要再读文档。
- **4176** tokens 是可从代码生成的目录/映射，不应手工维护。
- 合计可安全移出 AI 上下文 **28384** tokens（约 **34%**）。
- **50046** tokens 是产品意图、UX 与视觉方向，**只在做对应决策时加载**。
- **4215** tokens 是提示词，改 AI 行为时才需要。
- 冷启动最小上下文 `AI-BRIEF.md` 约 **749** tokens，替代 82645 tokens 的长文档全量加载。
- 当前 **20** 条规则由约 **221** 个测试锁死；文档与代码漂移会导致测试失败。

**实证结论**：规范性的「是什么」已经由类型、Zod、SQL、纯函数和测试接管；文档真正值得占用上下文的是「为什么」「给谁」「长什么样」以及提示词本身。

## 2. 文件级盘点

| 文件 | 行 | 估算 tokens | 分类 | 建议 |
| --- | ---: | ---: | --- | --- |
| `docs/04-ux/athlete-profile.md` | 594 | 8302 | 视觉 / 交互意图 | 做 UI 时加载 |
| `docs/04-ux/screens.md` | 561 | 8105 | 视觉 / 交互意图 | 做 UI 时加载 |
| `DESIGN.md` | 394 | 6996 | 视觉 / 交互意图 | 做 UI 时加载 |
| `docs/02-data/activity-model.md` | 568 | 5303 | 代码已接管 | 实现时不要读；读对应源码与测试 |
| `docs/03-ai/features.md` | 353 | 4687 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/04-ux/visual-direction.md` | 268 | 4255 | 视觉 / 交互意图 | 做 UI 时加载 |
| `docs/03-ai/coach-prompt.md` | 355 | 4212 | 提示词 | 改 AI 行为时加载 |
| `docs/03-ai/context-and-tools.md` | 429 | 4035 | 代码已接管 | 实现时不要读；读对应源码与测试 |
| `docs/02-data/athlete-profile.md` | 374 | 3884 | 代码已接管 | 实现时不要读；读对应源码与测试 |
| `docs/00-overview.md` | 213 | 3514 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/02-data/plan-model.md` | 341 | 3153 | 代码已接管 | 实现时不要读；读对应源码与测试 |
| `docs/05-tech/architecture.md` | 364 | 3091 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/02-data/github-sync.md` | 266 | 3062 | 代码已接管 | 实现时不要读；读对应源码与测试 |
| `docs/04-ux/referee-events.md` | 162 | 2706 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/01-product/manual-plan.md` | 186 | 2541 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/05-tech/non-functional.md` | 198 | 2327 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/02-data/import-and-coros.md` | 256 | 2317 | 代码已接管 | 实现时不要读；读对应源码与测试 |
| `docs/01-product/scope-roadmap.md` | 175 | 1996 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/01-product/scenarios.md` | 151 | 1955 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/06-reference/fitness-training-planner.md` | 107 | 1512 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `docs/02-data/gym-catalog.md` | 85 | 1331 | 可由代码生成 | 从代码生成，不手工维护副本 |
| `docs/04-ux/muscle-heatmap.md` | 73 | 978 | 可由代码生成 | 从代码生成，不手工维护副本 |
| `docs/04-ux/exercise-measure.md` | 69 | 868 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `PRODUCT.md` | 48 | 824 | 意图 / 背景 | 按需加载：产品、排期、架构决策 |
| `.impeccable/brief-body.md` | 22 | 669 | 视觉 / 交互意图 | 做 UI 时加载 |

## 3. 已迁移到代码的规则

| 规则 | 代码 | 测试 |
| --- | --- | --- |
| durationSec > 0 | `src/core/models/activity.ts` | `tests/db/repositories.test.ts` |
| 赛事必须有赛事档案与比赛项目 | `src/core/models/activity.ts` | `tests/db/repositories.test.ts` |
| 足球比赛必填位置/比分/自评分/疲劳 | `src/core/models/activity.ts` | `tests/db/repositories.test.ts` |
| 训练日记 ≤ 5000 字、待提升 ≤ 10×30 字 | `src/core/models/activity.ts` | `tests/db/repositories.test.ts` |
| 去重 L1/L2/L3 阈值 | `src/core/import/dedupe.ts` | `tests/import/dedupe.test.ts` |
| 计划 7–14 天 | `src/core/plans/constraints.ts` | `tests/plans/constraints.test.ts` |
| 每周至少 1 天休息 | `src/core/plans/constraints.ts` | `tests/plans/constraints.test.ts` |
| 高强度课间隔 ≥ 48 小时 | `src/core/plans/constraints.ts` | `tests/plans/constraints.test.ts` |
| 目标赛事前减量 | `src/core/plans/constraints.ts` | `tests/plans/constraints.test.ts` |
| 比赛项目排序：手动 > 次数 > 最近 > 默认 | `src/core/raceTypes/order.ts` | `tests/spec/raceOrder.test.ts` |
| AI 上下文预算（2000 字 / 10 条 / 5 场） | `src/core/ai/budgets.ts` | `tests/ai/budgets.test.ts` |
| 工具轮次 ≤ 2、单轮调用 ≤ 6 | `src/core/ai/orchestrator.ts` | `tests/ai/orchestrator.test.ts` |
| 中英文 i18n key 一致且无空值 | `src/core/i18n/*.json` | `tests/i18n/parity.test.ts` |
| 文档不再出现已删除的运动/功能 | `src/core/models/activity.ts` | `tests/spec/docs.test.ts` |
| 内置比赛项目全部有文档 | `src/core/models/raceTypes.ts` | `tests/spec/docs.test.ts` |
| 运动员档案 v1→v2 迁移 | `src/core/profile/normalize.ts` | `tests/profile/validation.test.ts` |
| 个人纪录派生与手动覆盖 | `src/core/records/personalRecords.ts` | `tests/profile/personalRecords.test.ts` |
| 肌肉负荷与 12 肌群映射 | `src/core/gym/muscleLoad.ts` | `tests/gym/muscleLoad.test.ts` |
| GitHub 同步分片、合并、冲突 | `src/core/sync/*` | `tests/sync/*.test.ts` |
| 档案更新提案与校验 | `src/core/ai/profileProposal.ts` | `tests/ai/profileProposal.test.ts` |

## 4. 可安全从 AI 上下文移除的章节（Top 20）

| 文档 | 章节 | tokens |
| --- | --- | ---: |
| `docs/04-ux/screens.md` | 5.4 手动表单字段（按运动） | 1976 |
| `docs/02-data/activity-model.md` | 2.2 分运动扩展 | 1262 |
| `docs/02-data/plan-model.md` | 课次 | 917 |
| `docs/02-data/athlete-profile.md` | 3. 类型定义 | 549 |
| `docs/02-data/activity-model.md` | 2. 核心类型定义 | 521 |
| `docs/02-data/plan-model.md` | 2. 类型定义 | 479 |
| `docs/02-data/github-sync.md` | 2. 用户配置 | 423 |
| `docs/02-data/plan-model.md` | JSON 输出契约 | 403 |
| `DESIGN.md` | Layout | 400 |
| `docs/02-data/activity-model.md` | 3.1 内置项目 | 384 |
| `docs/04-ux/screens.md` | 5.3 比赛项目（仅比赛） | 362 |
| `docs/04-ux/visual-direction.md` | 3. 字体与字号 | 362 |
| `docs/02-data/activity-model.md` | 4. 赛事档案 | 354 |
| `docs/02-data/athlete-profile.md` | 5.2 自动纪录规则 | 314 |
| `docs/03-ai/context-and-tools.md` | 运动员档案 | 309 |
| `docs/02-data/activity-model.md` | 5. SQLite 表结构 | 305 |
| `docs/02-data/athlete-profile.md` | 6. 校验规则 | 299 |
| `docs/03-ai/context-and-tools.md` | 4.7 `propose_profile_update`（提案，不写入） | 297 |
| `docs/03-ai/context-and-tools.md` | 2. 每次请求的上下文组成 | 288 |
| `docs/02-data/activity-model.md` | 7. 字段校验（Zod 要点） | 286 |

## 5. 仍需保留的文字（Top 20）

| 文档 | 章节 | tokens | 为什么保留 |
| --- | --- | ---: | --- |
| `DESIGN.md` | (intro) | 1173 | 视觉/交互无法用测试表达 |
| `docs/00-overview.md` | 9. 术语表 | 653 | 意图、取舍与背景，代码表达不了 |
| `docs/03-ai/features.md` | 9.7 多会话与历史记录 | 645 | 意图、取舍与背景，代码表达不了 |
| `docs/04-ux/screens.md` | 11.2 GitHub 备份面板 | 615 | 视觉/交互无法用测试表达 |
| `DESIGN.md` | Overview | 585 | 视觉/交互无法用测试表达 |
| `DESIGN.md` | Do: | 477 | 视觉/交互无法用测试表达 |
| `docs/04-ux/visual-direction.md` | 5.11 下拉与日期控件 | 472 | 视觉/交互无法用测试表达 |
| `docs/04-ux/referee-events.md` | 2.3 赛事信息 Tab | 465 | 意图、取舍与背景，代码表达不了 |
| `.impeccable/brief-body.md` | Direction contract | 455 | 视觉/交互无法用测试表达 |
| `docs/00-overview.md` | 8. 关键架构决策记录（ADR） | 440 | 意图、取舍与背景，代码表达不了 |
| `DESIGN.md` | Don't: | 416 | 视觉/交互无法用测试表达 |
| `docs/05-tech/architecture.md` | 1. 技术选型 | 386 | 意图、取舍与背景，代码表达不了 |
| `docs/04-ux/athlete-profile.md` | 7.1 板面 | 378 | 视觉/交互无法用测试表达 |
| `docs/00-overview.md` | 10. 文档索引 | 371 | 意图、取舍与背景，代码表达不了 |
| `docs/01-product/scope-roadmap.md` | Must（两周内必须完成） | 366 | 意图、取舍与背景，代码表达不了 |
| `docs/04-ux/athlete-profile.md` | 18. 验收标准 | 362 | 视觉/交互无法用测试表达 |
| `docs/05-tech/architecture.md` | 3. 目录结构 | 362 | 意图、取舍与背景，代码表达不了 |
| `docs/04-ux/referee-events.md` | 6. 验收 | 358 | 意图、取舍与背景，代码表达不了 |
| `docs/05-tech/architecture.md` | 2. 整体结构 | 344 | 意图、取舍与背景，代码表达不了 |
| `docs/04-ux/referee-events.md` | 3. 数据模型 | 343 | 意图、取舍与背景，代码表达不了 |

## 6. 上下文加载策略

| 场景 | 加载 | 不加载 |
| --- | --- | --- |
| 日常实现 / 修 bug | `src/` + 对应测试 + `CLAUDE.md` | `docs/02-data`、`docs/03-ai/context-and-tools.md` |
| 改数据模型 | `src/core/models` + `src/core/db/migrations` + schema 测试 | `docs/02-data/activity-model.md` |
| 改 AI 行为 | `src/core/ai/prompts` + `src/core/ai/tools` + 对应测试 | `docs/03-ai/features.md` 的流程叙述 |
| 做 UI / 视觉 | `docs/04-ux` + `DESIGN.md` + `tailwind.config` | 数据模型文档 |
| 产品取舍 | `docs/00-overview.md` + `docs/01-product` | 实现细节文档 |
| 新会话冷启动 | `AI-BRIEF.md` + `npm test` | 全部长文档 |

## 7. 为什么这些文字可以少读

1. **可执行的东西不要读，要跑**：类型错误、Zod 校验、SQL 约束、单元测试会在改错时失败，比读一段说明更可靠。
2. **目录类内容会漂移**：比赛项目、动作目录、肌群映射、i18n key 都应从代码生成或由测试比对。
3. **意图类内容不会漂移**：为什么做这个产品、赛事为什么权重更高、界面为什么要克制，这些只能由文字承载。
4. **提示词是运行时资产**：它必须逐字进入模型，不能压缩成摘要。

## 8. 可执行规格的体积

| 文件 | 行 | 估算 tokens |
| --- | ---: | ---: |
| `src/core/models/activity.ts` | 440 | 1983 |
| `src/core/models/plan.ts` | 98 | 343 |
| `src/core/models/raceTypes.ts` | 43 | 498 |
| `src/core/db/migrations/001_init.ts` | 184 | 1137 |
| `src/core/import/dedupe.ts` | 75 | 562 |
| `src/core/plans/constraints.ts` | 146 | 851 |
| `src/core/raceTypes/order.ts` | 37 | 242 |
| `src/core/ai/budgets.ts` | 21 | 98 |
| `src/core/ai/context.ts` | 174 | 1487 |
| `src/core/ai/tools/index.ts` | 461 | 2933 |
| `src/core/ai/orchestrator.ts` | 62 | 343 |
| `tests/fixtures/activities.ts` | 117 | 611 |
| `tests/import/dedupe.test.ts` | 93 | 536 |
| `tests/plans/constraints.test.ts` | 134 | 772 |
| `tests/spec/raceOrder.test.ts` | 59 | 374 |
| `tests/ai/budgets.test.ts` | 42 | 284 |
| `tests/i18n/parity.test.ts` | 36 | 267 |
| `tests/spec/docs.test.ts` | 31 | 215 |
| `tests/db/repositories.test.ts` | 273 | 1660 |
| **合计** | | **15196** |

这些文件是可执行的单一事实来源；AI 只需读取与当前任务相关的 1–3 个文件，而不是整份文档。

## 9. 如何复现

```powershell
npm run typecheck
npm test
node scripts/audit-context.mjs
```
