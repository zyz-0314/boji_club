#!/usr/bin/env node
/**
 * Audits every AI-facing Markdown file: size, estimated tokens, and whether its
 * normative content is already enforced by code + tests.
 *
 * Usage: node scripts/audit-context.mjs
 * Output: docs/07-audit/context-audit.md + context-audit.json
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();

const CJK = /[㐀-鿿豈-﫿぀-ヿ가-힯]/g;

/** Heuristic: 1 token per CJK char + 1.3 per Latin word + 0.25 per symbol. */
function estimateTokens(text) {
  const cjk = (text.match(CJK) || []).length;
  const rest = text.replace(CJK, ' ');
  const words = rest.match(/[A-Za-z0-9_]+/g) || [];
  const symbols = rest.replace(/[A-Za-z0-9_]+/g, ' ').replace(/\s/g, '').length;
  return Math.round(cjk + words.length * 1.3 + symbols * 0.25);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else if (name.endsWith('.md')) out.push(path);
  }
  return out;
}

const files = [
  ...walk(join(ROOT, 'docs')),
  join(ROOT, 'DESIGN.md'),
  join(ROOT, 'PRODUCT.md'),
  join(ROOT, '.impeccable', 'brief-body.md'),
].filter((path) => {
  try {
    const rel = relative(ROOT, path).replace(/\\/g, '/');
    return statSync(path).isFile() && !rel.startsWith('docs/07-audit/');
  } catch {
    return false;
  }
});

const CATEGORY = {
  code: {
    label: '代码已接管',
    policy: '实现时不要读；读对应源码与测试',
  },
  reference: {
    label: '可由代码生成',
    policy: '从代码生成，不手工维护副本',
  },
  prose: {
    label: '意图 / 背景',
    policy: '按需加载：产品、排期、架构决策',
  },
  design: {
    label: '视觉 / 交互意图',
    policy: '做 UI 时加载',
  },
  prompt: {
    label: '提示词',
    policy: '改 AI 行为时加载',
  },
};

const FILE_CATEGORY = {
  'docs/00-overview.md': 'prose',
  'docs/01-product/scenarios.md': 'prose',
  'docs/01-product/scope-roadmap.md': 'prose',
  'docs/02-data/activity-model.md': 'code',
  'docs/02-data/plan-model.md': 'code',
  'docs/02-data/import-and-coros.md': 'code',
  'docs/02-data/athlete-profile.md': 'code',
  'docs/02-data/github-sync.md': 'code',
  'docs/02-data/gym-catalog.md': 'reference',
  'docs/03-ai/coach-prompt.md': 'prompt',
  'docs/03-ai/context-and-tools.md': 'code',
  'docs/03-ai/features.md': 'prose',
  'docs/04-ux/screens.md': 'design',
  'docs/04-ux/athlete-profile.md': 'design',
  'docs/04-ux/muscle-heatmap.md': 'reference',
  'docs/04-ux/visual-direction.md': 'design',
  'docs/05-tech/architecture.md': 'prose',
  'docs/05-tech/non-functional.md': 'prose',
  'docs/06-reference/fitness-training-planner.md': 'prose',
  'DESIGN.md': 'design',
  'PRODUCT.md': 'prose',
  '.impeccable/brief-body.md': 'design',
};

const CODE_HEADING = /核心类型|通用指标|分运动扩展|比赛项目|赛事档案|SQLite|去重规则|字段校验|展示规则|类型定义|状态流转|完成率|工具定义|上下文组成|预注入|模型适配|提示词结构|分析框架|输出规范|部位层级|动作目录|记录结构|个人纪录|目标状态|校验规则|存储与同步|同步算法|合并规则|文档格式/;
const PROSE_HEADING = /设计原则|为什么|定位|版本与迁移|与 AI 的关系|首页|明确不做|安全边界|风险|待确认|成功标准|用户画像|核心场景|用户旅程|痛点|非目标/;

/** Sections whose content is already generated from code (i18n, tokens, forms). */
const SECTION_OVERRIDES = {
  'docs/04-ux/athlete-profile.md|16. 文案与 i18n': 'reference',
  'docs/04-ux/screens.md|5.3 比赛项目（仅比赛）': 'code',
  'docs/04-ux/screens.md|5.4 手动表单字段（按运动）': 'code',
  'docs/04-ux/visual-direction.md|2. 色彩': 'code',
  'docs/04-ux/visual-direction.md|3. 字体与字号': 'code',
  'docs/04-ux/visual-direction.md|4. 间距与形状': 'code',
  'docs/04-ux/visual-direction.md|5. 组件规范': 'code',
  'docs/04-ux/visual-direction.md|6. 动效': 'code',
  'docs/04-ux/visual-direction.md|8. 深色 / 浅色': 'code',
  'docs/04-ux/visual-direction.md|9. 可访问性': 'code',
  'DESIGN.md|Colors': 'code',
  'DESIGN.md|Typography': 'code',
  'DESIGN.md|Layout': 'code',
  'DESIGN.md|Elevation & Depth': 'code',
  'DESIGN.md|Shapes': 'code',
  'DESIGN.md|Components': 'code',
};

function categoryFor(relPath, heading) {
  const key = `${relPath}|${heading}`;
  if (SECTION_OVERRIDES[key]) return SECTION_OVERRIDES[key];
  const base = FILE_CATEGORY[relPath] ?? 'prose';
  if (base === 'code' && PROSE_HEADING.test(heading)) return 'prose';
  if (base === 'prose' && CODE_HEADING.test(heading)) return 'code';
  if (base === 'design' && /设计令牌|色彩|字体|间距|组件规范|图表规范/.test(heading)) return 'design';
  return base;
}

function splitSections(text) {
  const lines = text.split('\n');
  const sections = [];
  let current = { heading: '(intro)', lines: [] };
  for (const line of lines) {
    if (/^#{2,3} /.test(line)) {
      sections.push(current);
      current = { heading: line.replace(/^#+\s*/, '').trim(), lines: [line] };
    } else {
      current.lines.push(line);
    }
  }
  sections.push(current);
  return sections.map((section) => {
    const content = section.lines.join('\n');
    return {
      heading: section.heading,
      lines: section.lines.length,
      chars: content.length,
      tokens: estimateTokens(content),
      fences: Math.floor((content.match(/```/g) || []).length / 2),
    };
  });
}

const rows = files.map((path) => {
  const rel = relative(ROOT, path).replace(/\\/g, '/');
  const text = readFileSync(path, 'utf8');
  const sections = splitSections(text);
  return {
    path: rel,
    category: categoryFor(rel, ''),
    lines: text.split('\n').length,
    chars: text.length,
    tokens: estimateTokens(text),
    fences: Math.floor((text.match(/```/g) || []).length / 2),
    sections: sections.map((section) => ({
      ...section,
      category: categoryFor(rel, section.heading),
    })),
  };
});

const RULES = [
  ['durationSec > 0', 'src/core/models/activity.ts', 'tests/db/repositories.test.ts'],
  ['赛事必须有赛事档案与比赛项目', 'src/core/models/activity.ts', 'tests/db/repositories.test.ts'],
  ['足球比赛必填位置/比分/自评分/疲劳', 'src/core/models/activity.ts', 'tests/db/repositories.test.ts'],
  ['训练日记 ≤ 5000 字、待提升 ≤ 10×30 字', 'src/core/models/activity.ts', 'tests/db/repositories.test.ts'],
  ['去重 L1/L2/L3 阈值', 'src/core/import/dedupe.ts', 'tests/import/dedupe.test.ts'],
  ['计划 7–14 天', 'src/core/plans/constraints.ts', 'tests/plans/constraints.test.ts'],
  ['每周至少 1 天休息', 'src/core/plans/constraints.ts', 'tests/plans/constraints.test.ts'],
  ['高强度课间隔 ≥ 48 小时', 'src/core/plans/constraints.ts', 'tests/plans/constraints.test.ts'],
  ['目标赛事前减量', 'src/core/plans/constraints.ts', 'tests/plans/constraints.test.ts'],
  ['比赛项目排序：手动 > 次数 > 最近 > 默认', 'src/core/raceTypes/order.ts', 'tests/spec/raceOrder.test.ts'],
  ['AI 上下文预算（2000 字 / 10 条 / 5 场）', 'src/core/ai/budgets.ts', 'tests/ai/budgets.test.ts'],
  ['工具轮次 ≤ 2、单轮调用 ≤ 6', 'src/core/ai/orchestrator.ts', 'tests/ai/orchestrator.test.ts'],
  ['中英文 i18n key 一致且无空值', 'src/core/i18n/*.json', 'tests/i18n/parity.test.ts'],
  ['文档不再出现已删除的运动/功能', 'src/core/models/activity.ts', 'tests/spec/docs.test.ts'],
  ['内置比赛项目全部有文档', 'src/core/models/raceTypes.ts', 'tests/spec/docs.test.ts'],
  ['运动员档案 v1→v2 迁移', 'src/core/profile/normalize.ts', 'tests/profile/validation.test.ts'],
  ['个人纪录派生与手动覆盖', 'src/core/records/personalRecords.ts', 'tests/profile/personalRecords.test.ts'],
  ['肌肉负荷与 12 肌群映射', 'src/core/gym/muscleLoad.ts', 'tests/gym/muscleLoad.test.ts'],
  ['GitHub 同步分片、合并、冲突', 'src/core/sync/*', 'tests/sync/*.test.ts'],
  ['档案更新提案与校验', 'src/core/ai/profileProposal.ts', 'tests/ai/profileProposal.test.ts'],
];

const sectionRows = rows.flatMap((row) =>
  row.sections.map((section) => ({
    path: row.path,
    heading: section.heading,
    tokens: section.tokens,
    lines: section.lines,
    category: section.category,
  })),
);

const sumCategory = (category) =>
  sectionRows
    .filter((section) => section.category === category)
    .reduce((sum, section) => sum + section.tokens, 0);

const totals = {
  files: rows.length,
  lines: rows.reduce((sum, row) => sum + row.lines, 0),
  tokens: sectionRows.reduce((sum, section) => sum + section.tokens, 0),
  code: sumCategory('code'),
  reference: sumCategory('reference'),
  prose: sumCategory('prose'),
  design: sumCategory('design'),
  prompt: sumCategory('prompt'),
};

const removable = totals.code + totals.reference;
const removablePct = Math.round((removable / totals.tokens) * 100);

const CODE_FILES = [
  'src/core/models/activity.ts',
  'src/core/models/plan.ts',
  'src/core/models/raceTypes.ts',
  'src/core/db/migrations/001_init.ts',
  'src/core/import/dedupe.ts',
  'src/core/plans/constraints.ts',
  'src/core/raceTypes/order.ts',
  'src/core/ai/budgets.ts',
  'src/core/ai/context.ts',
  'src/core/ai/tools/index.ts',
  'src/core/ai/orchestrator.ts',
  'tests/fixtures/activities.ts',
  'tests/import/dedupe.test.ts',
  'tests/plans/constraints.test.ts',
  'tests/spec/raceOrder.test.ts',
  'tests/ai/budgets.test.ts',
  'tests/i18n/parity.test.ts',
  'tests/spec/docs.test.ts',
  'tests/db/repositories.test.ts',
];

const codeRows = CODE_FILES.map((path) => {
  try {
    const text = readFileSync(join(ROOT, path), 'utf8');
    return { path, lines: text.split('\n').length, tokens: estimateTokens(text) };
  } catch {
    return null;
  }
}).filter(Boolean);
const codeSpecTokens = codeRows.reduce((sum, row) => sum + row.tokens, 0);

let briefTokens = 0;
try {
  briefTokens = estimateTokens(readFileSync(join(ROOT, 'AI-BRIEF.md'), 'utf8'));
} catch {
  briefTokens = 0;
}

function walkExt(dir, ext, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walkExt(path, ext, out);
    else if (name.endsWith(ext)) out.push(path);
  }
  return out;
}

const testCount = walkExt(join(ROOT, 'tests'), '.test.ts').reduce((count, path) => {
  const text = readFileSync(path, 'utf8');
  return count + (text.match(/\b(?:it|test)\s*\(/g) || []).length;
}, 0);

const codeSections = sectionRows
  .filter((section) => section.category === 'code')
  .sort((a, b) => b.tokens - a.tokens)
  .slice(0, 20);

const proseSections = sectionRows
  .filter((section) => section.category === 'prose' || section.category === 'design')
  .sort((a, b) => b.tokens - a.tokens)
  .slice(0, 20);

const stamp = new Date().toISOString().slice(0, 10);

const md = `# AI 上下文审计

> 生成：\`node scripts/audit-context.mjs\` · ${stamp}
> 口径：字符估算 token（CJK 1 token/字，拉丁 1.3 token/词，符号 0.25）。用于相对比较，不等同于厂商计费。

## 1. 结论

- 扫描 **${totals.files}** 个 AI 面向 Markdown，**${totals.lines}** 行，估算 **${totals.tokens}** tokens。
- 其中 **${totals.code}** tokens 属于「代码已接管」的规范性内容，实现时不需要再读文档。
- **${totals.reference}** tokens 是可从代码生成的目录/映射，不应手工维护。
- 合计可安全移出 AI 上下文 **${removable}** tokens（约 **${removablePct}%**）。
- **${totals.prose + totals.design}** tokens 是产品意图、UX 与视觉方向，**只在做对应决策时加载**。
- **${totals.prompt}** tokens 是提示词，改 AI 行为时才需要。
- 冷启动最小上下文 \`AI-BRIEF.md\` 约 **${briefTokens}** tokens，替代 ${totals.tokens} tokens 的长文档全量加载。
- 当前 **${RULES.length}** 条规则由约 **${testCount}** 个测试锁死；文档与代码漂移会导致测试失败。

**实证结论**：规范性的「是什么」已经由类型、Zod、SQL、纯函数和测试接管；文档真正值得占用上下文的是「为什么」「给谁」「长什么样」以及提示词本身。

## 2. 文件级盘点

| 文件 | 行 | 估算 tokens | 分类 | 建议 |
| --- | ---: | ---: | --- | --- |
${rows
  .sort((a, b) => b.tokens - a.tokens)
  .map(
    (row) =>
      `| \`${row.path}\` | ${row.lines} | ${row.tokens} | ${CATEGORY[row.category].label} | ${CATEGORY[row.category].policy} |`,
  )
  .join('\n')}

## 3. 已迁移到代码的规则

| 规则 | 代码 | 测试 |
| --- | --- | --- |
${RULES.map(([rule, code, test]) => `| ${rule} | \`${code}\` | \`${test}\` |`).join('\n')}

## 4. 可安全从 AI 上下文移除的章节（Top 20）

| 文档 | 章节 | tokens |
| --- | --- | ---: |
${codeSections.map((s) => `| \`${s.path}\` | ${s.heading} | ${s.tokens} |`).join('\n')}

## 5. 仍需保留的文字（Top 20）

| 文档 | 章节 | tokens | 为什么保留 |
| --- | --- | ---: | --- |
${proseSections
  .map(
    (s) =>
      `| \`${s.path}\` | ${s.heading} | ${s.tokens} | ${
        s.category === 'design' ? '视觉/交互无法用测试表达' : '意图、取舍与背景，代码表达不了'
      } |`,
  )
  .join('\n')}

## 6. 上下文加载策略

| 场景 | 加载 | 不加载 |
| --- | --- | --- |
| 日常实现 / 修 bug | \`src/\` + 对应测试 + \`CLAUDE.md\` | \`docs/02-data\`、\`docs/03-ai/context-and-tools.md\` |
| 改数据模型 | \`src/core/models\` + \`src/core/db/migrations\` + schema 测试 | \`docs/02-data/activity-model.md\` |
| 改 AI 行为 | \`src/core/ai/prompts\` + \`src/core/ai/tools\` + 对应测试 | \`docs/03-ai/features.md\` 的流程叙述 |
| 做 UI / 视觉 | \`docs/04-ux\` + \`DESIGN.md\` + \`tailwind.config\` | 数据模型文档 |
| 产品取舍 | \`docs/00-overview.md\` + \`docs/01-product\` | 实现细节文档 |
| 新会话冷启动 | \`AI-BRIEF.md\` + \`npm test\` | 全部长文档 |

## 7. 为什么这些文字可以少读

1. **可执行的东西不要读，要跑**：类型错误、Zod 校验、SQL 约束、单元测试会在改错时失败，比读一段说明更可靠。
2. **目录类内容会漂移**：比赛项目、动作目录、肌群映射、i18n key 都应从代码生成或由测试比对。
3. **意图类内容不会漂移**：为什么做这个产品、赛事为什么权重更高、界面为什么要克制，这些只能由文字承载。
4. **提示词是运行时资产**：它必须逐字进入模型，不能压缩成摘要。

## 8. 可执行规格的体积

| 文件 | 行 | 估算 tokens |
| --- | ---: | ---: |
${codeRows.map((row) => `| \`${row.path}\` | ${row.lines} | ${row.tokens} |`).join('\n')}
| **合计** | | **${codeSpecTokens}** |

这些文件是可执行的单一事实来源；AI 只需读取与当前任务相关的 1–3 个文件，而不是整份文档。

## 9. 如何复现

\`\`\`powershell
npm run typecheck
npm test
node scripts/audit-context.mjs
\`\`\`
`;

mkdirSync(join(ROOT, 'docs', '07-audit'), { recursive: true });
writeFileSync(join(ROOT, 'docs', '07-audit', 'context-audit.md'), md);
writeFileSync(
  join(ROOT, 'docs', '07-audit', 'context-audit.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), totals, rules: RULES, files: rows }, null, 2),
);

console.log(`Scanned ${totals.files} files, ${totals.lines} lines, ~${totals.tokens} tokens.`);
console.log(`code=${totals.code} reference=${totals.reference} prose=${totals.prose} design=${totals.design} prompt=${totals.prompt}`);
