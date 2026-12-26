# Boji Club · AI 最小上下文

> 冷启动读这一份即可。规范细节读代码与测试，不要读长文档。

## 产品

本地优先的多项目运动日志 + 用户自带 Key 的 AI 教练。记录跑步、足球、健身；区分训练与正式比赛；AI 基于全部历史做复盘与训练计划。平台：Android（APK）+ Windows（同一套 React/Tauri 代码）。

## 不可动摇的决策

1. 数据本地优先；v1 无账号、无云同步，可导出备份。
2. AI 由用户自带 API Key，仅应用内对话；App 不代付模型费用。
3. 所有 AI 分析由用户主动发起：不设定时器、不做条件自动触发、不后台调用。
4. 赛事是一等公民：有比赛项目与主观档案，AI 分析权重约为训练的 2 倍。
5. 跑步比赛可佩戴手表，指标与训练同一套逻辑；足球比赛以比分、位置、自评分、疲劳、待提升项与文字复盘为主。
6. 每条记录都有自由文本「训练日记」，默认只存本地，仅在用户调用 AI 时读取。
7. 比赛项目可配置、可排序：手动顺序 > 使用频次 > 最近使用 > 默认顺序；支持自定义。
8. 计划 7–14 天；每 7 天至少 1 天休息；高强度课间隔 ≥ 48 小时；目标赛事前 1 周减量。
9. 零成本：v1 无后端，靠安装包分发。
10. 中英双语；中英文 i18n key 必须一致且无空值。

## 代码即规范

| 主题 | 读这里 |
| --- | --- |
| 活动/赛事 schema、Zod | `src/core/models/activity.ts` |
| 计划模型与约束 | `src/core/models/plan.ts`、`src/core/plans/constraints.ts` |
| 比赛项目与排序 | `src/core/models/raceTypes.ts`、`src/core/raceTypes/order.ts` |
| 去重 | `src/core/import/dedupe.ts` |
| AI 预算/上下文/工具/循环 | `src/core/ai/budgets.ts`、`context.ts`、`tools/`、`orchestrator.ts` |
| 提示词 | `src/core/ai/prompts/` |
| 档案/个人纪录 | `src/core/profile/`、`src/core/records/` |
| 健身目录/肌群 | `src/core/gym/` |
| 同步 | `src/core/sync/` |

## 文档只在需要意图时读

- 产品取舍/路线：`docs/00-overview.md`、`docs/01-product/`
- UX 与视觉：`docs/04-ux/`、`DESIGN.md`
- 提示词说明：`docs/03-ai/coach-prompt.md`
- 未决问题：`docs/00-overview.md` §11

实现时**不要**读 `docs/02-data/*` 与 `docs/03-ai/context-and-tools.md`；它们已由代码和测试接管。审计结果见 `docs/07-audit/context-audit.md`。

## 未决

- COROS MCP 的传输方式、鉴权、工具清单与返回结构
- 应用名与品牌
- 待提升项是否升级为训练目标并与计划联动
