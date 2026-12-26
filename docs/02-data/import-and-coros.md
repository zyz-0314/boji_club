# 数据导入与 COROS MCP 接入

> 所属：数据
> 状态：MCP 细节待作者提供，接口按可替换适配器设计

---

## 1. 数据进入 App 的三条路径

| 路径 | 适用场景 | 优先级 | 实现位置 |
| --- | --- | --- | --- |
| 手动录入 | 健身、无设备、补录 | P0 | 表单 |
| 文件导入 | COROS 导出、其他平台导出 | P0 | 客户端解析 |
| COROS MCP 同步 | 高驰用户的日常自动同步 | P0（信息到位时） | 客户端 MCP 客户端 |

三条路径最终都产出同一个 `Activity` 结构，经过同一套校验、去重与保存逻辑。

足球比赛没有设备数据，只支持手动录入；跑步比赛可以佩戴手表，走与训练相同的导入 / 同步路径。

每条记录（无论来源）都有一个自由文本「训练日记」块，默认只存本机，仅在调用 AI 时读取；启用 GitHub 备份后随记录同步到用户私有仓库。

---

## 2. 文件导入

### 2.1 支持格式

| 格式 | 来源 | 解析库 | 备注 |
| --- | --- | --- | --- |
| FIT | 佳明、高驰、颂拓等 | `@garmin/fitsdk`（官方 JS SDK） | 首选，数据最全（采样、圈、GPS） |
| GPX | 通用轨迹 | `fast-xml-parser` + 自写映射 | 无心率区间时只取轨迹与时间 |
| TCX | 佳明训练中心 | `fast-xml-parser` + 自写映射 | 含圈数据与心率 |

### 2.2 解析流程

```
选择文件（多选）
   ↓
按扩展名分发解析器
   ↓
解析为 NormalizedImport { activities: ActivityDraft[] }
   ↓
逐条 Zod 校验 + 去重检查
   ↓
预览列表：可编辑标题 / 类型 / 运动 / RPE；可将跑步活动标记为比赛并选择比赛项目
   ↓
用户确认 → 批量保存
```

### 2.3 FIT 字段映射

| FIT 字段 | Activity 字段 |
| --- | --- |
| `session.start_time` | `startAt`（补时区） |
| `session.total_elapsed_time` | `durationSec` |
| `session.total_timer_time` | `movingSec` |
| `session.total_distance` | `distanceM` |
| `session.avg_heart_rate` | `metrics.avgHr` |
| `session.max_heart_rate` | `metrics.maxHr` |
| `session.avg_speed` | `metrics.avgSpeedMps` → 配速 |
| `session.total_calories` | `metrics.caloriesKcal` |
| `session.total_ascent` | `metrics.elevationGainM` |
| `session.sport` | `sport`（映射到内部枚举） |
| `session.sub_sport` | `sportData.data.surface` 等 |
| `lap[]` | `sportData.data.splits` |
| `record[]` | `activity_samples`（降采样 5s） |
| `session.name` | `title` |
| `device_info` | `sourceMeta.device` |

FIT 不携带「是否比赛」信息：导入后若为比赛，由用户在预览页标记并选择比赛项目。

**运动映射**：`running / trail_running → running`，`soccer → football`，`training / strength_training → strength`，`cycling → cycling`，`hiking → hiking`，其余 → `other`。

**室内判定**：`sport` 为跑步但无 GPS 点，或 `sub_sport = treadmill` → `indoor = true`。

### 2.4 时区处理

- FIT 时间是 UTC，需用设备记录或用户设置补上偏移。
- 导入时若无法确定，默认使用系统时区，并在预览页允许修改。
- 跨时区比赛：保留用户选择的比赛地时区，`timezone` 字段存 IANA 名称。

### 2.5 异常处理

| 情况 | 处理 |
| --- | --- |
| 文件损坏 / 非 FIT | 提示具体错误，跳过该文件 |
| 缺少心率 | 正常导入，指标留空 |
| 缺少距离（室内） | 正常导入，展示时长与心率 |
| 文件含多个 session | 拆成多条草稿，分别确认 |
| 超大文件（> 20 MB） | 提示可能较慢，后台解析并显示进度 |

---

## 3. 去重

规则详见 `activity-model.md` 第 5 节。交互要求：

- **L1 精确重复**：导入结果中折叠显示「已存在，将跳过」，不打扰用户。
- **L2 强模糊**：卡片对比两侧关键字段（开始时间、时长、距离、平均心率），按钮为「保留新导入 / 保留原有 / 两条都留」。
- **L3 弱模糊**：不阻断，列表项标黄，详情页显示「可能重复」提示。

**批量导入时**：先展示汇总（新增 X 条、跳过 Y 条、疑似重复 Z 条），再逐条处理疑似重复。

---

## 4. COROS MCP 接入

### 4.1 角色

COROS MCP 是 App 的一个**数据提供方**（`WorkoutProvider`），负责：

- 列出手表上的活动摘要
- 获取单条活动详情
- （可选）获取原始 FIT 文件
- （可选）获取每日健康指标（静息心率、睡眠、HRV）

App 内的 AI 教练**不直接**调用 COROS MCP，只查询本地数据库，保证：

- 响应快
- 复盘可追溯（引用本地活动 ID）
- 断网 / MCP 不可用时 AI 仍可工作

### 4.2 适配器接口

```ts
export interface RemoteActivitySummary {
  remoteId: string;
  sport: SportType;
  startAt: string;
  durationSec: number;
  distanceM?: number;
  title?: string;
  raw?: unknown;
}

export interface WorkoutProvider {
  id: string;                                  // 'coros-mcp' | 'file'
  testConnection(): Promise<{ ok: boolean; message: string; info?: Record<string, unknown> }>;
  listActivities(params: {
    since?: string;
    until?: string;
    cursor?: string;
    limit?: number;
  }): Promise<{ items: RemoteActivitySummary[]; nextCursor?: string }>;
  getActivity(remoteId: string): Promise<ActivityDraft>;
  getActivityFile?(remoteId: string): Promise<ArrayBuffer>;  // FIT
}
```

### 4.3 传输方式

| 环境 | 支持 | 说明 |
| --- | --- | --- |
| Windows | stdio + Streamable HTTP | stdio 可拉起本地 MCP 进程 |
| Android | 仅 HTTP / SSE | 无法拉起本地子进程 |

**待作者提供（Q-01）**：

1. MCP 服务是本地 stdio 还是远端 HTTP？
2. 端点地址与鉴权方式（Bearer / 自定义 Header / OAuth）？
3. 工具名称与参数（期望如 `list_activities`、`get_activity`、`get_activity_file`）？
4. 一条活动返回的字段样例（JSON）？
5. 是否支持按时间范围 / 游标增量拉取？
6. 是否有速率限制？

### 4.4 同步流程

```
用户在设置页填写 MCP 端点与令牌 → 测试连接
        ↓
首次同步：按 12 个月窗口分批 listActivities
        ↓
逐条 getActivity → 归一化 → Zod 校验 → 去重 → 保存
        ↓
记录到共享 `sync_state` 表的 `coros.lastSyncAt` 与 `coros.cursor`
        ↓
之后每次打开 App 或手动点击同步：
  - 有 cursor 用 cursor 增量
  - 无 cursor 用 lastSyncAt - 7 天 作为 since（覆盖补录）
```

**幂等性**：以 `source='coros_mcp' + sourceId=remoteId` 做唯一约束，重复拉取不会产生重复记录。

### 4.5 失败与降级

| 失败 | 用户可见行为 |
| --- | --- |
| 端点不可达 | 顶部提示「COROS 未连接」，提供「重试 / 去设置」 |
| 鉴权失败 | 提示令牌失效，跳转设置 |
| 单条详情解析失败 | 跳过该条，汇总中列出 |
| Android 上仅支持 stdio 的 MCP | 明确提示「当前环境不支持，请使用文件导入」 |
| 同步中途退出 | 已保存的不回滚；下次从 cursor 继续 |

### 4.6 同步 UI

- 设置页：连接状态、上次同步时间、立即同步、断开。
- 首页顶部：同步中显示细进度条；完成后不打扰。
- 历史页下拉刷新触发同步。

### 4.7 安全

- 令牌存系统钥匙串（Windows Credential Manager / Android Keystore），不写入 SQLite。
- 仅连接用户显式配置的端点；不做自动发现。
- MCP 返回内容视为**不可信数据**：不执行其中任何指令，只按字段映射解析。

---

## 5. 训练日记与主观数据

- 所有记录都支持 `notes` 自由文本（训练日记），AI 读取时作为高价值上下文。
- 该文本默认只存本机；启用 GitHub 备份后随记录写入用户自己的私有仓库。只有用户主动调用 AI 时，才随上下文发送给用户配置的模型。
- 主观感受字段：`perceivedExertion`（1–10）、`feeling`（五档）。
- 赛事额外支持 `mentalNotes / keyMoments / mistakes`。
- **不建复杂的主观指标表**，先用文本 + 枚举，降低录入摩擦。

---

## 6. 导出与备份

### 6.1 导出包结构

```
boji-backup-2026-11-27.zip
├── manifest.json          { appVersion, schemaVersion, exportedAt, counts }
├── activities.json        全部活动（含软删除标记）
├── samples/               activity_samples 按 id 分文件
├── plans.json             plans + plan_sessions
├── profile.json           运动档案、目标、设置（不含密钥）
├── gear.json
├── attachments/           赛事照片等
└── README.txt             版本与恢复说明
```

### 6.2 导入恢复

- 校验 `manifest.schemaVersion`，按顺序执行迁移。
- 策略：**合并**（默认）或 **覆盖**。
- 合并时按 `id` 去重；同 id 以 `updatedAt` 较新者为准。
- 导入前自动创建当前数据的快照包，失败可回滚。

### 6.3 导出格式（面向用户）

- 完整备份：ZIP（上述结构）。
- 轻量导出：CSV（活动列表，便于 Excel 查看）。
- 未来：导出教练技能包用的 `activities.md`。

---

## 7. 验收标准

- 导入一条 FIT 跑步记录，核心指标与 COROS App 显示一致（误差 < 1%）。
- 同一文件导入两次，第二次无新增记录。
- 连续导入 50 个文件，无崩溃，进度可见。
- MCP 断网时 App 不阻塞，其他功能正常。
- 导出后在空数据库导入，记录数、赛事字段、计划全部还原。
