# 足球裁判 · 对阵双方与球队管理

> 所属：交互 / 数据
> 状态：已确认（2026-12-22）
> 相关：`04-ux/referee-events.md`、`src/features/record/AddActivityPage.tsx`、`src/core/models/activity.ts`、`src/core/dev/raceShortcuts.ts`

---

## 1. 目标

- 添加/编辑足球裁判比赛记录时，可选填写对阵双方（主队、客队）。
- 球队名称随记录保存，并在「同一个赛事」范围内提供快捷选择。
- 设置 → 赛事与球队管理下支持球队管理（添加、编辑、置顶、删除）。
- 历史比赛记录行、赛事信息卡片与关联记录列表同步展示对阵双方。

## 2. 录入表单（`AddActivityPage`，仅足球裁判 + 比赛记录）

- **赛事**：带下拉建议的输入框，可从已有裁判赛事选择，也可直接输入新的赛事名称（未选择已有赛事时等同手动填写主赛事）。
  - 选择或输入与已有赛事同名的名称时，记录归属该赛事；保存后调用 `assignActivityToEvent(activityId, eventId || null)`，与历史页快捷归属保持同一份数据；一条记录最多属于一个赛事；编辑时回显当前赛事。
- **分项**（可选）：只填短名（如「甲超」），保存到 `RefereeData.subEvent`；`race.eventName` 保存主赛事名，记录标题与各列表自动拼成「赛事 - 分项」（未填分项时只显示赛事名）；`trim` 后为空则不写入；编辑时回显，旧数据若 `race.eventName` 以关联赛事名开头带 `-分项` 会自动拆分回填。分项随记录保存到 `raceShortcuts.referee.subEvents`，在输入框下方以 Chip 快捷选择。
- **对阵双方**（可选）：两个文本输入框「主队」「客队」，分别保存到 `RefereeData.homeTeam` / `awayTeam`；`trim` 后为空则不写入；编辑时回显。
- **球队快捷选择**：
  - 选中/输入已有赛事时，优先展示该赛事关联裁判记录中出现过的球队名（去重，按出现次数降序、最近比赛日期降序）；
  - 其后补充已保存的球队（置顶优先、最近使用优先）；未选赛事时仅展示已保存球队；
  - 点击 Chip 填入对应输入框，沿用现有快捷项的输入过滤与置顶管理模式；
  - 保存记录时把非空主队、客队写入已保存球队（`raceShortcuts.referee.teams`）。

## 3. 设置 · 赛事与球队管理（`RaceManagePage`）

- 快捷项存储 `RaceShortcutSet` 增加 `teams: RaceShortcutEntry[]` 与 `subEvents: RaceShortcutEntry[]`，`ShortcutField` 增加 `'teams'`、`'subEvents'`。
- 每个运动项目分组下新增「球队」「分项」分区，复用条目行：编辑名称、置顶/取消置顶、删除。
- 添加/编辑弹层：「你想编辑什么」增加「球队」「分项」选项；「球队」对足球、足球裁判开放，「分项」仅对足球裁判开放（跑步不显示）。
- 设置页赛事与球队管理计数包含球队；说明文案更新为赛事名称、地点与球队。

## 4. 展示同步

- **历史 · 比赛记录行**（`ActivityRow`）：足球裁判的次级信息行在角色前显示 `主队 vs 客队`；只填一方显示该队名；两方均未填不显示。
- **赛事信息卡片**：展开后的关联记录行复用 `ActivityRow`，同样显示对阵双方。
- **编辑赛事 · 关联比赛记录列表**（`RefereeEventSheet`）：每条记录显示对阵双方。
- **比赛详情页**（`RaceDetailPage`）：裁判信息区新增「对阵双方」字段展示。

## 5. 数据模型

```ts
export interface RefereeData {
  format?: RefereeFormat;
  role?: RefereeRole;
  matchFirstHalfSec?: number;
  matchSecondHalfSec?: number;
  homeTeam?: string; // 主队
  awayTeam?: string; // 客队
  subEvent?: string; // 赛事分项（如「甲超」）
}
```

- 字段均可选、向后兼容，不提升 `schemaVersion`。
- 球队快捷项：`boji.raceShortcuts.v1` 中 `referee.teams` / `football.teams`；旧数据缺少 `teams` 时读取为空数组。
- 删除球队快捷项或修改名称不影响已保存比赛记录中的 `homeTeam` / `awayTeam`。

## 6. 规则

- 对阵展示文本：`[homeTeam, awayTeam].filter(Boolean).join(' vs ')`；记录标题：`refereeEventTitle(赛事, 分项)` → `赛事 - 分项`（无分项时为赛事）。
- 快捷建议排序：选中赛事时，该赛事关联记录中的球队优先（次数降序 → 最近日期降序 → 名称排序），随后是其余已保存球队（置顶优先 → 最近使用优先）。
- 不按赛事名称文本自动匹配赛事，不自动新建赛事实体；必须显式选择所属赛事。
- 重命名同步：在赛事与球队管理重命名赛事名称、地点、球队或分项时，同步更新已保存记录中的 `title`/`race.eventName`（裁判记录保留分项并重新拼接标题）、`locationName`、`homeTeam`/`awayTeam`、`subEvent`；裁判赛事名称改名同时更新同名 `RefereeEvent`。在赛事信息编辑中重命名赛事时，同步更新关联及同名的裁判记录标题与赛事名称，并同步快捷词条。

## 7. 涉及文件

- 修改：`src/core/models/activity.ts`、`src/core/dev/raceShortcuts.ts`、`src/core/refereeEvents/calc.ts`（新增对阵/赛事球队辅助函数）。
- 修改：`src/features/record/AddActivityPage.tsx`、`src/features/settings/RaceManagePage.tsx`、`src/features/settings/SettingsPage.tsx`、`src/features/race/RaceDetailPage.tsx`、`src/shared/components/ActivityRow.tsx`、`src/features/history/RefereeEventSheet.tsx`。
- 修改：`src/core/i18n/zh.json`、`src/core/i18n/en.json`。
- 测试：`tests/dev/raceShortcuts.test.ts`、`tests/refereeEvents/refereeEvents.test.ts`。

## 8. 验收

- 足球裁判比赛记录表单出现「所属赛事」「主队」「客队」；均可选、可编辑回显。
- 选择赛事后快捷球队优先显示该赛事下之前填写过的球队；点击可填入；未选赛事时显示已保存球队。
- 保存后记录归属到所选赛事，历史页「所属赛事」下拉同步显示；球队名进入已保存球队。
- 设置 → 赛事与球队管理可查看/添加/编辑/置顶/删除球队；设置页计数包含球队。
- 历史比赛记录行、赛事卡片展开记录行、编辑赛事关联记录列表、比赛详情页均展示对阵双方。
- `npm run typecheck`、`npm test` 通过，i18n 中英文一致。

## 9. 本次不做

- 不改足球（球员）记录中未接线的球队输入框。
- 不把球队写入 AI 上下文、统计图表或同步结构（记录随现有 Activity 字段保存）。
- 不提供球队与赛事的多对多独立实体，仅作为快捷词条保存。
