# 技术架构

> 所属：技术
> 目标：两周内交付 Windows + Android 可运行版本，零服务端成本

---

## 1. 技术选型

| 层 | 选择 | 理由 |
| --- | --- | --- |
| 桌面 / 移动壳 | **Tauri 2** | 包体小、Rust 侧可安全存 Key、可拉起 MCP 子进程、一套代码出 Windows + Android |
| 前端 | **React 18 + TypeScript + Vite** | 生态成熟；作者可接受 React |
| 路由 | React Router | 简单、够用 |
| 样式 | Tailwind CSS + CSS 变量令牌 | 快速实现 `04-ux/visual-direction.md` |
| 状态 | Zustand（UI 状态）+ 自定义 hooks（数据查询） | 避免引入重型数据层 |
| 本地数据库 | **SQLite**（`tauri-plugin-sql`） | 查询强、可迁移、便于备份 |
| 校验 | Zod | 运行期校验导入、AI 输出、表单 |
| 图表 | ECharts | 中文生态好、定制能力强 |
| i18n | i18next + react-i18next | 中英双语 |
| 日期 | date-fns | 轻量、tree-shakable |
| 文件解析 | `@garmin/fitsdk`、`fast-xml-parser` | FIT 官方 SDK；GPX / TCX 自写映射 |
| AI 调用 | Rust `reqwest` + SSE | 规避 CORS、Key 不进 WebView |
| 密钥存储 | `tauri-plugin-stronghold` 跨平台加密存储（Windows / Android 一致），必要时辅以平台凭据库 | 不落 SQLite 明文 |
| GitHub 同步 | Rust 受限 HTTP 代理（令牌不出 Rust）+ TS SyncService（合并与调度） | 无账号、无服务端；合并逻辑可单测 |
| 测试 | Vitest | 解析器、上下文、去重、schema、同步合并单测 |

**备选**：若 Tauri Android 环境受阻，Android 端改用 Capacitor 复用同一 React 构建产物；数据层与业务逻辑不改。

---

## 2. 整体结构

```
┌─────────────────────────────────────────────────────┐
│                    React WebView                     │
│  ┌───────────┐ ┌───────────┐ ┌────────────────────┐  │
│  │  UI 页面   │ │ 领域逻辑   │ │ AI 编排 / 同步编排  │  │
│  └─────┬─────┘ └─────┬─────┘ └─────────┬──────────┘  │
│        │             │                 │             │
│        └─────────────┼─────────────────┘             │
│                      ▼                               │
│              Repository 层（Zod 校验）                │
└──────────────────────┬──────────────────────────────┘
                       │ tauri invoke / sql plugin
┌──────────────────────▼──────────────────────────────┐
│                     Rust 侧                          │
│  ┌────────────┐ ┌────────────┐ ┌──────────────────┐  │
│  │ SQLite     │ │ Keyring    │ │ ai_proxy（HTTP）  │  │
│  │ (sqlx)     │ │ (secrets)  │ │ + SSE 解析        │  │
│  └────────────┘ └────────────┘ └──────────────────┘  │
│  ┌────────────────────────────────────────────────┐  │
│  │ github_proxy（仅 api.github.com，注入令牌）      │  │
│  └────────────────────────────────────────────────┘  │
│  ┌────────────────────┐ ┌─────────────────────────┐  │
│  │ MCP stdio 客户端    │ │ MCP HTTP 客户端          │  │
│  │ (仅桌面)            │ │ (桌面 + Android)         │  │
│  └────────────────────┘ └─────────────────────────┘  │
└──────────────────────┬──────────────────────────────┘
                       ▼
          文件系统 / COROS MCP / AI Provider / GitHub API
```

**关键边界**

- React 侧不直接访问网络（AI、MCP、GitHub 同步都经 Rust）。
- 所有数据写入都经过 Repository，Repository 负责 Zod 校验、`updatedAt` 与同步标记维护。
- SQLite 是唯一事实来源；UI 不持有持久状态。

---

## 3. 目录结构

```
boji-club/
├── src/
│   ├── app/
│   │   ├── router.tsx
│   │   ├── providers.tsx          # i18n、theme、toast、query
│   │   └── layout/
│   ├── features/
│   │   ├── home/
│   │   ├── history/
│   │   ├── record/                # 加号流程与分运动表单
│   │   ├── activity/
│   │   ├── race/
│   │   ├── charts/
│   │   ├── plans/
│   │   ├── chat/
│   │   └── settings/
│   ├── core/
│   │   ├── db/
│   │   │   ├── client.ts
│   │   │   ├── migrations/
│   │   │   └── repositories/      # activities、plans、profile、gear、chat
│   │   ├── models/                # 类型与 Zod schema
│   │   ├── import/
│   │   │   ├── fit.ts
│   │   │   ├── gpx.ts
│   │   │   ├── tcx.ts
│   │   │   └── dedupe.ts
│   │   ├── coros/
│   │   │   ├── provider.ts
│   │   │   └── mapping.ts
│   │   ├── ai/
│   │   │   ├── providers/         # openai-compat、anthropic、gemini
│   │   │   ├── tools/             # 只读工具实现
│   │   │   ├── context.ts         # 上下文装配
│   │   │   ├── orchestrator.ts    # 工具循环
│   │   │   └── prompts/
│   │   ├── sync/                  # GitHub 备份与多设备同步（见 02-data/github-sync.md）
│   │   │   ├── client.ts          # Trees / Contents API 客户端（经 Rust 代理）
│   │   │   ├── merge.ts           # 记录级合并规则
│   │   │   ├── shards.ts          # 文档分片选择
│   │   │   └── service.ts         # 调度、状态、冲突副本
│   │   ├── i18n/
│   │   │   ├── zh.json
│   │   │   └── en.json
│   │   ├── theme/
│   │   └── utils/                 # 时间、单位、格式化
│   └── shared/
│       └── components/            # ActivityRow、StatTile、Heatmap…
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── commands/
│   │   │   ├── ai.rs
│   │   │   ├── secrets.rs
│   │   │   ├── mcp_stdio.rs
│   │   │   ├── mcp_http.rs
│   │   │   └── github.rs          # 受限 GitHub API 代理 + 令牌注入
│   │   └── lib.rs
│   ├── Cargo.toml
│   └── tauri.conf.json
├── docs/
├── package.json
├── vite.config.ts
└── tailwind.config.ts
```

---

## 4. 主要数据流

### 4.1 手动记录

```
表单 → Zod 校验 → ActivityRepository.create()
  → 写入 activities（+ samples 若有时）
  → 失效首页 / 历史 / 图表查询缓存
```

### 4.2 文件导入

```
文件选择（tauri-plugin-dialog）
  → 读取 ArrayBuffer（tauri-plugin-fs）
  → fit/gpx/tcx 解析 → ActivityDraft[]
  → Zod 校验
  → dedupe.check() → 用户确认
  → 批量写入
```

### 4.3 COROS 同步

```
设置页保存端点/令牌 → Rust 安全存储
  → testConnection()（list 1 条）
  → 同步：listActivities（since/cursor）→ 逐条 getActivity
  → 归一化 → Zod → dedupe → 写入
  → 更新 sync_state（`coros.lastSyncAt`、`coros.cursor`）
```

### 4.4 AI 对话

```
用户输入
  → orchestrator 组装上下文（档案 + 赛事 + 近 30 天 + 最近 10 条）
  → invoke('ai_chat', messages, tools, configId)
      Rust: 读取 Key → 请求 Provider → SSE 事件
  → 若返回 tool_calls：
      JS 执行本地只读工具（查 SQLite）
      → 结果回传 → 再次 invoke
  → 最终流式文本 → 渲染（Markdown + 引用卡片）
  → 保存消息到 ai_messages
```

**触发**：AI 请求只由用户操作触发，无后台定时任务或条件触发。

### 4.5 GitHub 备份与同步

```
本地写入（Repository）
  → 置 sync_dirty / updated_at / device_id
  → 防抖 20 分钟
SyncService.push()
  → invoke('github_request', 读分支树) → 下载变化的文档
  → merge：dirty 记录按 updatedAt 覆盖，冲突副本入本地表
  → invoke('github_request', PUT contents + sha)
  → 仅清除未再变动的记录的 dirty
定时 / 启动 / 手动
SyncService.pull()
  → 一次树请求列出全部 blob sha
  → 只下载变化的文档 → 记录级合并 → 更新 docSha
```

- 令牌只在 Rust 侧读取，JS 只拿到请求结果。
- 仓库留空、开关关闭或令牌缺失时不启动同步任务，App 仅以本地模式运行。
- 详细规则见 `02-data/github-sync.md`；同步失败不改本地数据。

---

## 5. Rust 命令约定

| 命令 | 作用 | 平台 |
| --- | --- | --- |
| `ai_chat` | 发起模型请求，流式返回 | 全平台 |
| `ai_cancel` | 中止当前请求 | 全平台 |
| `secret_set / secret_get / secret_delete` | 钥匙串读写 | 全平台 |
| `mcp_stdio_start / mcp_stdio_call / mcp_stdio_stop` | 本地 MCP 进程管理 | 仅桌面 |
| `mcp_http_call` | 远端 MCP JSON-RPC | 全平台 |
| `mcp_test` | 连接测试 | 全平台 |
| `github_request` | 代理 GitHub API 请求，注入令牌；仅允许 `api.github.com` 与已配置仓库路径 | 全平台 |
| `github_token_set / github_token_has / github_token_clear` | 同步令牌管理，不回传明文 | 全平台 |

**事件**：`ai://delta`、`ai://tool_call`、`ai://usage`、`ai://done`、`ai://error`。

**安全**：`ai_chat` 只接受白名单内字段；不记录 Key；错误信息不包含请求头。

---

## 6. 数据库访问

- 使用 `tauri-plugin-sql` 的 SQLite 驱动（sqlx）。
- 迁移文件在 `src/core/db/migrations/`，启动时顺序执行。
- Repository 方法返回领域对象（camelCase），数据库列用 snake_case，转换集中在 Repository。
- 复杂聚合（周统计）用 SQL 完成，不在 JS 里遍历全表。
- 写操作串行化（单连接），避免 Android 上并发写锁。
- 参与同步的表带 `device_id`、`sync_dirty`；另有共享的 `sync_state` 键值表保存设备 ID、COROS 游标与 GitHub 文档 sha（键按来源加前缀）。
- 启用 WAL 与 `busy_timeout`，保证同步读取与界面写入不互相阻塞。
- 同步合并只在记录级进行，不做字段级合并（规则见 `02-data/github-sync.md`）。

---

## 7. AI Provider 适配

内部统一接口：

```ts
interface LlmProvider {
  chat(req: {
    messages: ChatMessage[];
    tools: ToolDefinition[];
    stream: boolean;
    signal: AbortSignal;
  }): AsyncIterable<LlmEvent>;
}

type LlmEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; call: ToolCall }
  | { type: 'usage'; input: number; output: number }
  | { type: 'error'; message: string; code?: string };
```

- 预设：OpenAI、DeepSeek、通义、Kimi、Anthropic、Gemini、Ollama、自定义 OpenAI 兼容。
- 模型能力探测：首次请求若不支持 `tools`，自动降级为无工具模式并缓存该配置。
- 超时 90 秒；支持用户取消。

---

## 8. 构建与分发（零成本）

| 平台 | 命令 | 产物 | 分发 |
| --- | --- | --- | --- |
| Windows | `npm run tauri build` | MSI / NSIS 安装包 | GitHub Releases + 直链 |
| Android | `npm run tauri android build` | APK（自签名） | 直接安装包下载 |
| Web / PWA | `npm run build` | `dist/`（manifest、sw.js、`_redirects`） | Cloudflare Pages 等静态托管 |

- 不上架应用商店，无需审核与隐私表单。
- 版本号：`major.minor.patch`，设置页展示构建号。
- 更新：v1 手动下载覆盖安装；v1.1 可加简单更新检查。
- **国内网络注意**：GitHub Releases 可能较慢，可同时提供网盘直链；不向开发者上传任何用户数据。

---

## 9. 测试策略

| 层 | 方式 |
| --- | --- |
| 解析器（FIT/GPX/TCX） | Vitest + 样本文件，断言字段映射 |
| 去重规则 | Vitest，覆盖 L1/L2/L3 |
| Zod schema | Vitest，覆盖合法/非法用例 |
| 同步合并 | Vitest，覆盖新增/编辑/删除/同时间戳/时钟回拨/换分片/冲突副本；本地 mock GitHub 服务做集成测试 |
| 上下文装配 | Vitest，断言 token 预算与内容包含 |
| AI 输出解析 | Vitest，固定样本 + 非法 JSON 修复 |
| 手动验收 | 真机跑完整流程，按 `scope-roadmap.md` 成功标准 |

v1 不做 E2E；D10 用 30 分钟手动回归清单。

---

## 10. 关键风险与回退

| 风险 | 回退 |
| --- | --- |
| Tauri Android 环境搭建失败 | Android 改用 Capacitor；React 代码与 Repository 不变，网络层改走 `@capacitor/http` |
| `tauri-plugin-sql` 在 Android 异常 | 改用 Dexie（IndexedDB），Repository 接口不变 |
| MCP stdio 在 Android 不可用 | Android 仅支持 HTTP MCP；stdio 入口隐藏 |
| FIT SDK 在 WebView 兼容性问题 | 换 `fit-file-parser`，或改在 Rust 侧解析 |
| 流式 SSE 在部分 Provider 不稳定 | 自动降级为非流式 |
| 国内网络访问 GitHub 不稳定 | 慢同步 + 退避重试；本地写入永不阻塞；失败只影响同步状态 |
| 令牌被撤销或仓库被改名 | 401/404 分类提示，保留配置与本地数据，等用户替换或修正 |
| 单月活动文档超过 900 KB | 该文档暂停推送并提示；后续按半月拆分 |
| 每次推送重写整月文件导致历史膨胀 | 月分片 + 20 分钟防抖；已完成月份不再重写 |

---

## 11. 未来扩展点（不影响 v1）

- **GitHub 备份与多设备同步**：v1.1 实现，方案见 `02-data/github-sync.md`；同一 SyncService 接口可扩展 WebDAV / S3 后端。
- **自营服务端同步**：仅在需要账号体系或实时协作时考虑，不作为默认路径。
- **教练技能包导出**：提示词与工具 Schema 已独立，只需加序列化器。
- **iOS**：Tauri 2 已支持，另需处理钥匙串与文件选择。
- **数据分析脚本**：Python 读取导出 JSON，不影响 App。

---

## 12. 依赖清单（初始）

```json
{
  "dependencies": {
    "@tauri-apps/api": "^2",
    "@tauri-apps/plugin-sql": "^2",
    "@tauri-apps/plugin-dialog": "^2",
    "@tauri-apps/plugin-fs": "^2",
    "@garmin/fitsdk": "^21",
    "react": "^18",
    "react-dom": "^18",
    "react-router-dom": "^6",
    "zustand": "^4",
    "zod": "^3",
    "i18next": "^23",
    "react-i18next": "^14",
    "date-fns": "^3",
    "echarts": "^5",
    "echarts-for-react": "^3",
    "fast-xml-parser": "^4",
    "uuid": "^9",
    "clsx": "^2"
  },
  "devDependencies": {
    "typescript": "^5",
    "vite": "^5",
    "@vitejs/plugin-react": "^4",
    "tailwindcss": "^3",
    "vitest": "^1",
    "@tauri-apps/cli": "^2"
  }
}
```

版本以实际安装为准；安装后立即锁文件（`package-lock.json`、`Cargo.lock`）。
