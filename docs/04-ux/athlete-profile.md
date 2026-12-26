# 运动档案页面规格

> 所属：交互
> 版本：v1（2026-12-07，已实现）
> 路由：`/settings/profile`（保持设置子页）
> 关联：`02-data/athlete-profile.md`（字段、派生与 AI 注入）、`DESIGN.md`（视觉令牌）
> 实现：`src/features/settings/profile/`、`src/shared/components/WeekdayPicker.tsx`
> 视觉世界：登机牌 / 训练排班板；档案读作运动员自己的参赛证，而不是设置表单

---

## 1. 设计定位

档案页回答四个问题，按这个顺序读：

1. **我是谁**：昵称、主项、兼项、通常哪几天训练；
2. **我在追什么**：当前目标，按目标日期排列；
3. **我做到过什么**：个人纪录，自动取自赛事，可手动覆盖；
4. **我的身体与边界**：基础身体数据、训练限制。

页面不做“设置项列表”的观感。阅读态是证件与账本：一张纸白身份凭证、若干目标凭证、一块固定深色纪录板、几行等宽账目。只有进入编辑态，输入框才出现。

---

## 2. 入口与路由

- 设置总览的档案卡（头像、昵称、主项、本地标识）与「运动档案」行都进入 `/settings/profile`。
- 不新增主导航 Tab；档案不是首页，也不抢占热力图的位置。
- 引导第 2 步写入同一份数据；跳过不写任何字段。
- 设置总览的档案卡、首页问候、图表「个人纪录」都读这份档案，不再使用写死的「一政 / 跑步」。

---

## 3. 页面顺序

| # | 区块 | 目的 |
| --- | --- | --- |
| 1 | 身份凭证 | 身份、项目、训练日，一屏读完 |
| 2 | 当前目标 | 用户主动写下的意图，教练据此安排 |
| 3 | 个人纪录 | 赛事证据；自动 + 手动覆盖 |
| 4 | 身体数据 | 强度与负荷的上下文，可留空 |
| 5 | 训练限制 | 伤病、时间、场地等现实约束 |
| 6 | 页脚说明 | 存储范围、AI 读取范围、教练风格入口 |

顺序固定；不因为某块为空而把后面的区块提前。

---

## 4. 布局

### 4.1 移动端（< 1024px）

```
┌──────────────────────────────────┐
│ ‹  运动档案                 编辑 │
├──────────────────────────────────┤
│ ┌──────────────────────────┬─────┐│
│ │ [一]  一政               │  4  ││
│ │       主项 跑步 · 兼项 足球│训练日││
│ │       本地档案            │▣▣▣▣▣││
│ └──────────────────────────┴─────┘│
│                                  │
│ 当前目标                  ＋添加 │
│ ┌────┬───────────────────┬─────┐ │
│ │12.13│ 城市半马           │进行中│ │
│ │2026 │ 半马 · 1:45:00  ●赛事│     │ │
│ └────┴───────────────────┴─────┘ │
│                                  │
│ 个人纪录        自动取自赛事 · 可覆盖│
│ ┌──────────────────────────────┐ │
│ │ 跑步                          │ │
│ │ 半马       1:48:12  10/12 城市 │ │
│ │ 10 km        43:20  09/06 秋季 │ │
│ │ 足球                          │ │
│ │ 九人制      自评 9  2:1 胜     │ │
│ └──────────────────────────────┘ │
│                                  │
│ 身体数据         用于强度估算 · 可留空│
│ 出生年                    1990 · 36 岁│
│ 身高                          178 cm│
│ 体重                68.5 kg · BMI 21.6│
│ 静息心率                        52 bpm│
│ 最大心率             191 bpm  按年龄估算│
│                                  │
│ 训练限制                          │
│ 右膝髌腱敏感，避免连续两天高强度跑。│
│                                  │
│ 仅保存在本机 · 开启备份后同步 · 对话时提供给教练│
└──────────────────────────────────┘
```

### 4.2 桌面端（≥ 1024px）

- 设置页沿用 240px 深色侧栏 + 960px 内容列。
- 身份凭证通栏；下方 `1fr 300px` 两列：
  - 左列：当前目标、个人纪录（深色板需要宽度）；
  - 右列：身体数据、训练限制、页脚说明。
- 两列间距 16px；右列在内容不足时自然留白，不拉伸卡片高度。

```
┌ 240px rail ─┬──────────────── 960px content ────────────────┐
│             │ ‹ 运动档案                              编辑  │
│             │ ┌─────────────────────────────────────────┐ │
│             │ │ [一] 一政                4  训练日/周    │ │
│             │ │ 主项 跑步 · 兼项 足球 / 力量 · 本地档案  │ │
│             │ └─────────────────────────────────────────┘ │
│             │ ┌────────────── 1fr ──────────┬── 300px ───┐│
│             │ │ 当前目标            ＋添加  │ 身体数据    ││
│             │ │ [目标凭证] [目标凭证]        │ 出生年 1990││
│             │ │ 个人纪录（深色板）           │ 身高 178cm ││
│             │ │                             │ 体重 68.5  ││
│             │ │                             │ 静息 52    ││
│             │ │                             │ 最大 191   ││
│             │ │                             ├────────────┤│
│             │ │                             │ 训练限制    ││
│             │ │                             │ 右膝…      ││
│             │ │                             ├────────────┤│
│             │ │                             │ 存储与 AI  ││
│             │ └─────────────────────────────┴────────────┘│
└─────────────┴─────────────────────────────────────────────┘
```

---

## 5. 身份凭证

### 5.1 阅读态

- 组件：纸白 pass，2px 圆角，1px 描边；右侧存根前一条 1px 虚线撕票线。
- 左侧色块：52×52，2px 圆角，`board-ink` 填充；有昵称时显示头像字（中文取前两字，拉丁取首字母；18px sans 600，页面底色文字），无昵称时显示主项运动图标（页面底色）。
- 昵称：22px sans 600，单行截断；空时显示「未填写昵称」并降低到 `text-2`。
- 等宽元信息行（11px，`text-3`）：`主项 跑步 · 兼项 足球 / 力量 · 本地档案`。
  - 无兼项时省略兼项段；无主项时写「未填写主项」。
  - 「本地档案」是固定标识，不是可点击标签。
- 存根：宽 140px（桌面）/ 96px（移动端）。
  - 主数字：训练日数量，28px 等宽 600；
  - 微标签：`训练日 / 周`，11px 等宽 0.12em；
  - 下方 7 格二进制条：每格 7×9px、2px 圆角，已选为 `board-ink`，未选为 `surface-2`；格间 2px。仅作视觉摘要，不单独可点。
- 右侧页头动作：`编辑`（secondary，32px 高）。

### 5.2 编辑态

- 色块下方与昵称输入框同排：昵称（文本，≤ 20，占位「怎么称呼你」）。
- 主项：chips 单选，跑步 / 足球 / 健身 / 徒步；每项带 6px 运动色圆点；激活 chip 用运动色描边 + `ink-wash` 底。
- 兼项：chips 多选，排除主项；最多 3 项；计数 `2/3` 以等宽 11px 显示在标题右侧。
- 训练日：7 格星期选择器，MON–SUN 两字母等宽微标签（中文显示「一 二 三 四 五 六 日」），每格最小 44×44 点击区，视觉 32×32、2px 圆角；选中为 `board-ink` 底 + 页面底色文字，未选为纸白底 + 1px 描边。
- 校验错误显示在对应控件下方，11px `danger`。

### 5.3 行为

- 选择训练日即时更新存根数字与 7 格条。
- 主项被改掉后，若它存在于兼项中，自动从兼项移除。
- 昵称为空不影响保存；头像回退到主项图标。

---

## 6. 当前目标

### 6.1 区块头

- 标题「当前目标」13.5px 600；右侧 `＋ 添加`，ghost 按钮 32px 高，点击打开目标面板。
- 标题下不写说明段落；空状态时用一句话解释。

### 6.2 目标凭证

- 纸白 pass，2px 圆角，1px 描边；日期存根与正文之间 1px 虚线。
- 日期存根：宽 72px；年份 10px 等宽 `text-3`，日期 18px 等宽 600（`12.13`）；无日期时显示 `—` 与 `待定`。
- 正文：
  - 第一行：目标标题 15px sans 600，单行截断；
  - 第二行：等宽 11px `text-3`：`半马 · 1:45:00`；文字目标直接显示文字值；
  - 若目标关联了赛事项目（跑步 / 足球），标题前加 6px `alert` 圆点，并在第二行末尾放一个静态 tag「赛事目标」；这是橙色在档案页的唯一用法。
- 右侧状态 tag：
  - 进行中：1px `border` 描边 + `text-2`；
  - 已达成：无填充，`success` 文字；
  - 已过期：无填充，`text-3`；
  - 已放弃：无填充，`text-3`。
- 点击凭证进入编辑面板；标记达成 / 恢复进行中 / 放弃 / 删除都在面板底部，不在卡片上堆叠操作。
- 点击凭证正文 → 编辑面板；若已关联赛事，点击第二行的赛事名 → 打开赛事详情。

### 6.3 排序与折叠

- 未归档目标（进行中 + 已过期）按目标日期升序，无日期排最后；最多显示 3 个。
- 超过 3 个：显示一行 `还有 N 个目标`（12.5px，`text-2`），点击展开全部。
- 已达成 / 已放弃收进「已归档 · N」折叠行，默认收起；展开后按最近更新排序。
- 已过期但仍在 `active` 的目标不自动搬走，保留在原分组并显示「已过期」，直到用户标记达成或放弃。这与排班板“改期课次留在原位”的规则一致。

### 6.4 目标面板

移动端底部浮层（`Floating Sheet` 阴影，2px 圆角，最大高度 90dvh，内部滚动）；桌面端居中对话框 480px。字段顺序：

1. **目标名称**（必填，≤ 40，占位「例如：城市半马」）；
2. **运动**：chips 单选；
3. **比赛项目**：chips 单选（仅跑步 / 足球）；选择后自动带入项目名到名称占位，不覆盖已输入的名称；
4. **目标日期**：日期输入，可选；提示「到期未标记达成会显示已过期」；
5. **目标成绩**：分段控件「时间 / 文字」；运动为跑步时默认「时间」，足球 / 其他默认「文字」；
   - 时间：输入 `1:45` 或 `1:45:00`，失焦归一化为 `1:45:00`，保存为秒；范围 1 分钟 – 24 小时；
   - 文字：≤ 40，占位「例如：联赛前四」；
6. **备注**：可选，≤ 120；
7. **关联赛事**：可选下拉，只列同运动、未删除的赛事（目标已选比赛项目时再按同项目过滤），按日期倒序；提示「关联后可从目标直接打开赛事档案」；
8. 底部动作：`取消` / `保存`。

校验失败时在字段下方显示错误，保存按钮不关闭面板。

### 6.5 空状态

- 一张虚线描边的空 pass：「还没有目标」+ 一句「写下一个想完成的目标，教练会据此安排训练。」+ `添加目标` 主按钮。
- 不显示引导插画；不用装饰性图形。

---

## 7. 个人纪录

### 7.1 板面

- 复用固定深色排班板：`board-fill` 底、2px 圆角、无阴影；标题「个人纪录」13.5px sans 600，`board-text`。
- 标题右侧等宽 11px `board-muted`：「自动取自赛事 · 可手动覆盖」；最右一个浅色文字按钮「添加」，打开纪录面板。
- 板内按运动分组：
  - 组标题：11px 等宽 0.06em，`board-muted`，如「跑步」「足球」「力量」；
  - 组与组之间 1px `board-line` 分隔；
  - 组顺序：主项运动优先，其余按跑步 → 足球 → 力量 → 其他。
- 行高 48px；行间 1px `board-line`；悬停 `board-row-hover`。
- 行网格：
  - 桌面：`20px 1fr 150px 96px`（运动图标、项目 + 赛事、日期、成绩）；
  - 移动端：`20px 1fr auto`（图标、项目 + 赛事/日期两行、成绩）。
- 项目名 13px sans，`board-text`；赛事名与日期 11px 等宽，`board-muted`。
- 成绩：18px 等宽 600，`board-text`；单位 10px `board-muted`。
- 手动纪录在项目名后加静态 tag「手动」（1px `board-chip-line` 描边、`board-muted` 文字）；覆盖自动纪录时再加一个「覆盖自动」tag。
- 自动行整行可点击 → 赛事详情；手动行点击 → 编辑纪录面板。自动行行尾显示隐藏图标；删除手动纪录在面板底部。
- 被隐藏的自动纪录在板底显示一行 `已隐藏 N 条`，点击展开后可恢复。

### 7.2 成绩格式

| 运动 | 值 | 单位 | 次要信息 |
| --- | --- | --- | --- |
| 跑步 | `1:48:12`（≥ 1 小时）或 `43:20` | — | 赛事名 · `MM/DD` |
| 足球 | `9` | `自评` | 比分与结果 · 赛事名 · `MM/DD` |
| 力量 | `100` | `kg` | `3×5` · `MM/DD` |
| 自定义 | 数值 | 用户填写 | 备注 · `MM/DD` |

- 时间统一 `h:mm:ss` / `mm:ss`，不出现 `1 小时 48 分` 的混排。
- 足球没有可比的计时纪录，组内条目读作「最佳表现」；成绩为自评分，赛事与比分作旁注。
- 足球不以时间作 PR；只显示最佳自评分及其赛事。
- 越野与超马在组内附加 11px `board-muted` 注：「赛道不可比」。

### 7.3 手动覆盖的展开细节

- 手动覆盖行展开后显示一行 11px `board-muted`：`自动最好 1:47:50 · 10/12 城市半马`，可点击跳到那场赛事。
- 删除手动纪录后，自动值恢复为生效值，行上的「手动 / 覆盖自动」tag 消失。

### 7.4 空状态

- 整块无纪录：板内居中三行——「还没有个人纪录」「完成一场比赛后，这里会自动生成。」+ `添加手动纪录` 次要按钮（浅色描边）。
- 某运动无纪录时不显示该组，不显示空行。

### 7.5 纪录面板

移动端底部浮层 / 桌面 480px 对话框，只支持跑步与健身：

1. **运动**：chips 单选，跑步 / 健身；
2. **项目**：
   - 跑步：比赛项目 chips；
   - 健身：文本输入动作名，如「深蹲」；
3. **成绩**：
   - 跑步：时间输入（同目标时间格式）；
   - 健身：重量 kg + 细节（次数 / 组数，如 `3×5`）；
4. **完成日期**：必填，≤ 今天；
5. **赛事名称**：仅跑步显示，可选，≤ 40；
6. 若同项目已有手动纪录：在面板顶部显示提示「该项目已有手动纪录，保存将覆盖它。」
7. 底部：`取消` / `保存`。

> 手动纪录不使用备注字段；需要语境时写进对应活动或训练日记，不在个人纪录里重复。

### 7.6 板底说明

- 一行 11px `board-muted`：「跑步纪录只取比赛成绩，训练不计入；越野与超马赛道不同，仅供参考。」
- 不写“PR”“PB”缩写，文案统一用「个人纪录」。

---

## 8. 身体数据

### 8.1 阅读态

- 纸白面板 + 1px 描边；标题「身体数据」13.5px 600，右侧等宽 11px `text-3`：「用于强度估算 · 可留空」。
- 账目行，行高 40px，1px `border-soft` 分隔：
  - 左侧标签：12.5px sans，`text-2`；
  - 右侧值：15px 等宽 600，`text`；单位后置 11px `text-3`；
  - 派生值以静态 tag 跟在值后：`约 36 岁`、`BMI 21.6 · 参考`。
- 行顺序：出生年、身高、体重、静息心率、最大心率。
- 空值显示 `—`，不显示 0 或占位单位。

### 8.2 编辑态

- 桌面两列网格（同设置表单的 2 列），移动端单列；输入框 38px（粗指针 44px）。
- 出生年：数字输入，`1990`；右侧实时显示 `约 36 岁`。
- 身高：数字输入，`178`，单位 `cm`。
- 体重：数字输入，步进 0.1，`68.5`，单位 `kg`；身高与体重都有值时显示 `BMI 21.6 · 参考`。
- 静息心率：数字输入，单位 `bpm`。
- 最大心率：数字输入，单位 `bpm`；为空时下方显示 ghost 动作「按年龄估算」（P1）。
  - 点击后弹出内联确认：「按年龄估算为 184 bpm（208 − 0.7 × 年龄）」+ `使用` / `取消`；仅在已有出生年时可用。
  - 使用后填入 `maxHr`，用户可再改。
- 校验：范围见数据文档；`maxHr` 必须大于 `restingHr`（两者都有值时）。

### 8.3 说明

- 面板底部一行 11px `text-3`：「仅用于判断强度与负荷，不做医疗诊断。」
- BMI 使用中性 tag，不用红 / 绿 / 黄着色，不评价体型。

---

## 9. 训练限制

- 阅读态：纸白面板，正文 14px / 1.5，最大约 64ch；空时显示「未填写限制」+ 文字按钮「添加」。
- 编辑态：多行文本，最少 3 行，最多 200 字；右下角等宽 11px 计数 `0/200`。
- 提示：「伤病、时间、场地等；教练会据此调整建议，不做医疗诊断。」
- 占位示例：「右膝髌腱敏感，避免连续两天高强度跑」。
- 不把限制拆成结构化伤病条目；v1 保持一段自由文本，降低录入摩擦。

---

## 10. 页脚与 AI 预览

- 面板底部一行 11px `text-3`：「仅保存在本机 · 开启 GitHub 备份后同步 · 只在你发起对话时提供给教练」。
- 下一行一个导航行：「教练风格」→ `/settings/ai`，右侧显示当前风格名与 chevron；说明「风格会随档案一起提供给教练」。
- P1 折叠项「教练将读到的档案」：
  - 默认收起；展开后显示与 `02-data/athlete-profile.md` 第 8 节一致的等宽 11px 文本块；
  - 右上角「复制」按钮；复制成功显示「已复制」2 秒；
  - 只读，不可在此编辑。

---

## 11. 阅读 / 编辑与保存

| 模式 | 行为 |
| --- | --- |
| 阅读态（默认） | 身份、身体、限制以账本展示；目标与纪录可点击进入各自面板 |
| 编辑态 | 页头「编辑」变为「取消 / 保存」；身份与身体字段变为输入控件；训练限制变为文本域 |
| 目标 / 纪录 | 不受页面编辑态影响，始终通过各自面板即时保存 |

- 保存是显式的：`保存` 写入完整档案，`取消` 丢弃本次标量修改并回到阅读态。
- 保存中：按钮禁用并显示「保存中…」；成功后在页头标题下方显示等宽 11px「已保存 · 14:32」，3 秒后淡出。
- 保存失败：页头下方行内错误「保存失败，请重试」+ `重试`，不弹模态。
- 编辑态有未保存修改时离开页面：确认弹窗「放弃未保存的修改？」+ `继续编辑` / `放弃`。
- 保存成功后不触发全屏庆祝；庆祝只属于详细活动保存。
- 键盘：`Cmd/Ctrl + S` 保存（编辑态），`Esc` 取消编辑或关闭面板。

---

## 12. 状态

| 状态 | 表现 |
| --- | --- |
| 加载 | 身份凭证与两行账目骨架屏；不使用全屏 spinner |
| 空档案 | 身份凭证显示「未填写昵称 / 未填写主项」；目标与纪录显示空状态；身体与限制显示 `—` |
| 无目标 | 虚线空 pass + 添加目标 |
| 无纪录 | 深色板内空状态 + 添加手动纪录 |
| 无身体数据 | 账目全为 `—`，底部说明保留 |
| 保存中 / 已保存 / 失败 | 见第 11 节 |
| 离线 | 无特殊提示；档案完全本地可用 |
| 数据损坏 | 读档失败时使用空档案，页头下方行内提示「档案读取失败，已加载空白档案」+ 重试 |

---

## 13. 与引导、设置总览的联动

### 13.1 引导第 2 步

- 标题「建立运动档案」，说明「让教练知道你的项目、目标与限制。之后可在设置里补充。」。
- 字段只保留三项：昵称（可选）、主项 chips、训练日 7 格选择器。
- 一行说明：「目标、身体数据和个人纪录可以稍后在设置里添加。」
- `下一步` 写入已有字段；`跳过` 不写任何字段。
- 完成页摘要显示：`主项 跑步 · 每周 4 天`；空档案显示「档案可稍后完善」。
- 不在引导里询问身体数据、目标或 PR，避免首次使用摩擦。

### 13.2 设置总览档案卡

- 头像：昵称头像字（中文取前两字，拉丁取首字母）；无昵称时用主项运动图标；都没有时显示 `B`。
- 主标题：昵称；空时「未填写昵称」。
- 副行：运动色圆点 + 主项名；空时「未填写主项」。
- 右侧 chevron；整卡可点进入档案页。
- 「运动档案」导航行右侧 meta 显示主项名或「未填写」；描述改为「身份、目标、身体数据与个人纪录」。

### 13.3 首页问候

- 问候语使用昵称；空时用「你」，不编造称呼。
- 不在首页新增档案入口；入口保持在设置与侧栏头像。

---

## 14. 与图表页的联动

- 图表页「个人纪录」卡片改用同一个 `derivePersonalRecords` 结果，展示最多 5 条，按主项优先。
- 自动行点击 → 赛事详情；手动行显示「手动」tag，不可跳转。
- 无纪录时沿用现有空文案，并增加「在运动档案中添加手动纪录」链接 → `/settings/profile`。
- 两处数字必须一致；若档案页隐藏了某条纪录，图表页也不显示。

---

## 15. 视觉规范

- 身份凭证、目标凭证：`--surface-raised` 纸白、1px `--border`、2px 圆角、无静止阴影；分段用 1px 虚线。
- 纪录板：固定 `#14161A`，不随主题反转；行悬停 `#1B1E24`；文字 `#F2F1EC` / `#9BA0A8`。
- 身体账目：`--surface` 面板、`--surface-raised` 输入、1px `--border`；行分隔 `--border-soft`。
- 橙色只用于「赛事目标」圆点与圆点所配的静态 tag；档案页没有改期概念，不出现其他橙色。
- 数字（训练日、目标日期、成绩、身体值）全部等宽 + 表格数字；名称与正文用 sans。
- 目标状态、手动 tag 均带文字，不只靠颜色。
- 动效仅用于面板进出与状态切换，150ms / `cubic-bezier(0.2, 0, 0, 1)`；尊重 `prefers-reduced-motion`。

---

## 16. 文案与 i18n

所有文案走 `t()`，使用新命名空间 `profile.*`；以下为中文与英文基准：

| key | 中文 | English |
| --- | --- | --- |
| `profile.title` | 运动档案 | Athlete profile |
| `profile.desc` | 身份、目标、身体数据与个人纪录 | Identity, goals, body data and records |
| `profile.edit` | 编辑 | Edit |
| `profile.save` | 保存 | Save |
| `profile.cancel` | 取消 | Cancel |
| `profile.saving` | 保存中… | Saving… |
| `profile.savedAt` | 已保存 · {{time}} | Saved · {{time}} |
| `profile.saveError` | 保存失败，请重试 | Couldn't save. Try again. |
| `profile.discardTitle` | 放弃未保存的修改？ | Discard unsaved changes? |
| `profile.discardBody` | 离开后这些修改不会保留。 | Your changes won't be kept. |
| `profile.keepEditing` | 继续编辑 | Keep editing |
| `profile.discard` | 放弃 | Discard |
| `profile.nickname` | 昵称 | Nickname |
| `profile.nicknamePlaceholder` | 怎么称呼你 | What should we call you? |
| `profile.primarySport` | 主项 | Primary sport |
| `profile.secondarySports` | 兼项 | Also trains |
| `profile.secondaryHint` | 最多 3 项 | Up to 3 |
| `profile.trainingDays` | 训练日 | Training days |
| `profile.trainingDaysUnit` | 训练日 / 周 | days / week |
| `profile.localDossier` | 本地档案 | Local profile |
| `profile.noNickname` | 未填写昵称 | No nickname yet |
| `profile.noSport` | 未填写主项 | No primary sport |
| `profile.goals` | 当前目标 | Current goals |
| `profile.addGoal` | 添加目标 | Add goal |
| `profile.goalName` | 目标名称 | Goal name |
| `profile.goalNamePlaceholder` | 例如：城市半马 | e.g. City Half Marathon |
| `profile.goalSport` | 运动 | Sport |
| `profile.goalRaceType` | 比赛项目 | Race type |
| `profile.goalDate` | 目标日期 | Target date |
| `profile.goalDateHint` | 到期未标记达成会显示已过期 | Shows as expired if not marked achieved |
| `profile.goalTarget` | 目标成绩 | Target |
| `profile.targetTime` | 时间 | Time |
| `profile.targetText` | 文字 | Text |
| `profile.targetTextPlaceholder` | 例如：联赛前四 | e.g. Top four in the league |
| `profile.goalNote` | 备注 | Note |
| `profile.goalLinkRace` | 关联赛事 | Link a race |
| `profile.goalLinkRaceHint` | 可选；关联后可从目标直接打开赛事档案 | Optional; opens the race dossier from the goal |
| `profile.goalStatusActive` | 进行中 | Active |
| `profile.goalStatusAchieved` | 已达成 | Achieved |
| `profile.goalStatusExpired` | 已过期 | Expired |
| `profile.goalStatusAbandoned` | 已放弃 | Abandoned |
| `profile.goalRaceTag` | 赛事目标 | Race goal |
| `profile.goalEmpty` | 还没有目标 | No goals yet |
| `profile.goalEmptyDesc` | 写下一个想完成的目标，教练会据此安排训练。 | Set a goal and the coach will plan around it. |
| `profile.goalArchived` | 已归档 · {{count}} | Archived · {{count}} |
| `profile.goalMore` | 还有 {{count}} 个目标 | {{count}} more goals |
| `profile.goalMarkAchieved` | 标记达成 | Mark achieved |
| `profile.goalAbandon` | 放弃目标 | Abandon goal |
| `profile.goalDelete` | 删除目标 | Delete goal |
| `profile.goalDeleteConfirm` | 删除这个目标？已关联的赛事不会被删除。 | Delete this goal? The linked race stays. |
| `profile.records` | 个人纪录 | Personal records |
| `profile.recordsHint` | 自动取自赛事 · 可手动覆盖 | From races automatically · manual override |
| `profile.addRecord` | 添加 | Add |
| `profile.addManualRecord` | 添加手动纪录 | Add a manual record |
| `profile.recordsEmpty` | 还没有个人纪录 | No personal records yet |
| `profile.recordsEmptyDesc` | 完成一场比赛后，这里会自动生成。 | Records appear after your first race. |
| `profile.recordManual` | 手动 | Manual |
| `profile.recordOverrides` | 覆盖自动 | Overrides auto |
| `profile.recordAutoBest` | 自动最好 {{value}} · {{date}} | Auto best {{value}} · {{date}} |
| `profile.recordHide` | 隐藏此纪录 | Hide this record |
| `profile.recordHidden` | 已隐藏 {{count}} 条 | {{count}} hidden |
| `profile.recordRestore` | 恢复 | Restore |
| `profile.recordSport` | 运动 | Sport |
| `profile.recordEvent` | 项目 | Event |
| `profile.recordValue` | 成绩 | Result |
| `profile.recordUnit` | 单位 | Unit |
| `profile.recordDate` | 完成日期 | Date achieved |
| `profile.recordEventName` | 赛事名称 | Race name |
| `profile.recordNote` | 备注 | Note |
| `profile.recordDetail` | 细节（如 3×5） | Detail (e.g. 3×5) |
| `profile.recordReplace` | 该项目已有手动纪录，保存将覆盖它。 | A manual record exists for this event. Saving replaces it. |
| `profile.recordsFootnote` | 跑步纪录只取比赛成绩，训练不计入；越野与超马赛道不同，仅供参考。 | Running records come from races only; trail and ultra courses vary, so compare with care. |
| `profile.body` | 身体数据 | Body data |
| `profile.bodyHint` | 用于强度估算 · 可留空 | Used for intensity estimates · optional |
| `profile.birthYear` | 出生年 | Birth year |
| `profile.age` | 约 {{age}} 岁 | Age {{age}} |
| `profile.height` | 身高 | Height |
| `profile.weight` | 体重 | Weight |
| `profile.bmi` | BMI {{value}} · 参考 | BMI {{value}} · reference |
| `profile.restingHr` | 静息心率 | Resting HR |
| `profile.maxHr` | 最大心率 | Max HR |
| `profile.estimateMaxHr` | 按年龄估算 | Estimate from age |
| `profile.estimateMaxHrConfirm` | 按年龄估算为 {{value}} bpm（208 − 0.7 × 年龄）。 | Estimated {{value}} bpm from age (208 − 0.7 × age). |
| `profile.useEstimate` | 使用 | Use |
| `profile.bodyPrivacy` | 仅用于判断强度与负荷，不做医疗诊断。 | Used only for intensity and load context; never for medical diagnosis. |
| `profile.limits` | 训练限制 | Training limits |
| `profile.limitsHint` | 伤病、时间、场地等；教练会据此调整建议。 | Injuries, time, facilities; the coach adapts around them. |
| `profile.limitsPlaceholder` | 例如：右膝髌腱敏感，避免连续两天高强度跑 | e.g. sensitive right patellar tendon; avoid back-to-back hard days |
| `profile.limitsEmpty` | 未填写限制 | No limits noted |
| `profile.limitsAdd` | 添加 | Add |
| `profile.consentNote` | 仅保存在本机 · 开启 GitHub 备份后同步 · 只在你发起对话时提供给教练 | Stored on this device · synced if backup is on · shared with the coach only when you start a chat |
| `profile.coachStyle` | 教练风格 | Coach style |
| `profile.coachStyleDesc` | 风格会随档案一起提供给教练 | Shared with the profile |
| `profile.aiPreview` | 教练将读到的档案 | What the coach reads |
| `profile.aiPreviewHint` | 每次对话固定注入的摘要 | Injected at the start of every chat |
| `profile.copied` | 已复制 | Copied |

错误文案：

| key | 中文 | English |
| --- | --- | --- |
| `profile.errors.nicknameTooLong` | 昵称最多 20 字 | Nickname can be up to 20 characters |
| `profile.errors.tooManySecondary` | 兼项最多 3 项 | Up to 3 additional sports |
| `profile.errors.constraintsTooLong` | 限制最多 200 字 | Limits can be up to 200 characters |
| `profile.errors.birthYearRange` | 出生年应在 1940 年到 {{year}} 年之间 | Birth year should be between 1940 and {{year}} |
| `profile.errors.heightRange` | 身高应在 100–250 cm 之间 | Height should be 100–250 cm |
| `profile.errors.weightRange` | 体重应在 30–250 kg 之间 | Weight should be 30–250 kg |
| `profile.errors.restingHrRange` | 静息心率应在 30–120 bpm 之间 | Resting HR should be 30–120 bpm |
| `profile.errors.maxHrRange` | 最大心率应在 100–230 bpm 之间 | Max HR should be 100–230 bpm |
| `profile.errors.maxHrBelowResting` | 最大心率应高于静息心率 | Max HR should be above resting HR |
| `profile.errors.goalLimit` | 最多保存 5 个目标 | Up to 5 goals |
| `profile.errors.goalNameRequired` | 请填写目标名称 | Enter a goal name |
| `profile.errors.targetTimeInvalid` | 时间应在 1 分钟到 24 小时之间 | Time should be between 1 minute and 24 hours |
| `profile.errors.recordLimit` | 最多保存 20 条手动纪录 | Up to 20 manual records |
| `profile.errors.recordValueInvalid` | 请填写有效成绩 | Enter a valid result |
| `profile.errors.recordDateFuture` | 完成日期不能晚于今天 | Date achieved can't be in the future |

---

## 17. 可访问性

- 所有输入与标签关联；chips 使用 `role="radio"` / `role="checkbox"` 或 `aria-pressed`。
- 训练日 7 格选择器每格是 `<button role="checkbox" aria-label="周二">`，选中状态用 `aria-checked`。
- 目标凭证、纪录行可键盘聚焦；溢出菜单用 `aria-haspopup="menu"`。
- 状态 tag 带文字；颜色只是辅助。
- 浮层打开时焦点进入浮层、循环，`Esc` 关闭并回到触发按钮。
- 校验错误用 `role="alert"`，并在保存失败时把焦点移到第一个错误字段。
- 粗指针所有可点目标 ≥ 44×44；紧凑控件通过 `touch-target` / `tap-expand` 扩展。
- 对比度：正文与占位 ≥ 4.5:1；大字 ≥ 3:1。
- 动效遵循 `prefers-reduced-motion`。

---

## 18. 验收标准

1. 昵称、主项、兼项、训练日、目标、身体数据、限制重启后仍在。
2. 引导第 2 步填写后进入设置档案页能看到相同数据；跳过则保持空档案。
3. 设置总览头像与昵称来自档案，不再显示写死的「一政 / 跑步」。
4. 保存一场半马比赛后，纪录板自动出现「半马」行，数值为该场成绩。
5. 编辑该场比赛成绩后，纪录板数值随之更新；删除后该行消失。
6. 添加同项目手动纪录后，手动值生效并标「手动 / 覆盖自动」，展开能看到自动最好值。
7. 删除手动纪录后自动值恢复；隐藏自动纪录后该行消失且可在「已隐藏」中恢复。
8. 目标到期未处理时显示「已过期」；标记达成后进入已归档。
9. 身体数据校验生效；只有身高体重时显示 BMI；最大心率低于静息心率时阻止保存。
10. 档案块出现在 AI 请求中；空档案时模型收到“不要编造”的说明。
11. 图表页个人纪录与档案页一致，点击自动行能跳到赛事详情。
12. 中英文均无硬编码；所有面板可用键盘操作；粗指针点击区 ≥ 44px。

---

## 19. 范围

### P0（本版）

- 身份、项目、训练日、训练限制；
- 结构化目标（增删改、状态、关联赛事）；
- 个人纪录自动派生 + 手动覆盖/隐藏；
- 基础身体数据与 BMI/年龄派生；
- 阅读/编辑态与保存、校验、空状态；
- 引导与设置总览联动、图表联动、AI 注入；
- 中英文文案与可访问性。

### P1（后续）

- 目标达成建议（发现目标日期后 7 天内同项目赛事，提示「用这场比赛标记达成？」）；
- 足球赛季累计（场次、进球、助攻）显示在足球组底部；
- 「教练将读到的档案」预览与复制；
- 最大心率按年龄估算；
- 从目标直接创建一场赛事草稿。

### 不做

- 心率五区、乳酸阈值、VO₂max；
- 伤病史时间线、康复计划；
- 体测报告、照片、附件；
- 装备与里程（设置中的独立模块）；
- 社交档案、公开分享。
