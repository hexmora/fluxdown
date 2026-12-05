# 统一流式 Markdown 修复差分 Fuzz 与基准

本目录整合三路评审后的统一可复现流式前缀差分 Fuzz 与性能基准，位于 `packages/core/bench/streaming-repair/`，
受 `packages/core` 的 `typecheck` / `lint` 管理，但被 `tsconfig.build.json` 与 Jest `*.test.*` 排除，不进入发布产物。

## 运行方式

```bash
cd packages/core
# 未改基线与修改后使用完全相同的命令、种子与参数：
pnpm exec tsx bench/streaming-repair/index.ts --seed 20261205 --randomDocs 16 --repeats 5 --label baseline
pnpm exec tsx bench/streaming-repair/index.ts --seed 20261205 --randomDocs 16 --repeats 5 --label after
```

原始结果写入已被 `.gitignore` 忽略的 `.reports/streaming-repair/<label>.json`，不提交仓库。

## 语料与切分策略

- **语料（`corpus.ts`）**：去重合并的 24 篇固定边界样例 + `--randomDocs` 篇固定种子（mulberry32）随机嵌套文档，
  涵盖列表/引用嵌套围栏（反引号/波浪线混用、长度不等、缩进与 Tab、CRLF/CR）、GFM 表格（`\|`、行内代码/公式中的 `|`、
  闭合/溢出单元格、`- | -` 列表冲突）、空段落前段保护、段落 autolink 标签与徽章、CJK 标点/Emoji/ZWJ、行内与块级 LaTeX。
- **双配置（`core-driver.ts`）**：
  - `default`：`@fluxdown/react-base` 流式默认（`indentedCode: false, setextHeading: false, tex: false`）；
  - `full`：全特性流式配置（`indentedCode: true, setextHeading: true, tex: true`）。
- **6 种切分策略（`strategies.ts`）**：`cp1` / `cp3` / `cp7`（1/3/7 码点）、`cp-random`（1–13 码点）、
  `utf8-random`（1–12 字节 `TextDecoder({ fatal: true, stream: true })`）、`utf16-split`（1–5 UTF-16 码元，主动拆分代理对）。

## 分组指标口径（严格分列，绝不混用）

- **Group A（确定性边界异常与预言机，目标 0）**：来源守恒、增量 vs 全量分块一致、`safe: false` 异常数，以及独立预言机
  （物理围栏 `indentedCode: true/false` + Tab + `cloneDeep`/`stripPositions`、开放表格组合与尾反斜杠、闭合/溢出单元格数学、
  空段落前段保护、段落 autolink 与负向用例）。
- **Group B（真实响应式 `<Core>` MDAST/HAST 一致性，目标 0）**：chunked vs unchunked `<Core>` 的规范化 MDAST/HAST 全等、
  非 `cp1` 策略与 `cp1` 共享前缀历史一致、cached vs fresh `<Core>` 一致。
- **Group C（已封块稳定性，目标 0）**：先前非末块在源文本未变时保持规范化 HAST 不变。
- **Group D（流式 UX 诊断，单列分桶，不冒充严格正确性）**：语义投影下前缀 vs 定稿的泄漏率、角色差异率、相邻帧撤回/翻转率，
  并按固有歧义（如无前导竖线表头、溢出列、尾随 `!`）与残余泄漏分桶报告。
- **Group E（纯渲染耗时/吞吐）**：仅计时真实响应式 `<Core>` 增量更新（不含预言机、AST 捕获、序列化与 I/O）；
  每种 `(profile, strategy)` 先 1 次预热，再执行 `--repeats`（默认 5）次计时，报告原始各轮耗时、中位数、µs/prefix 与 prefixes/s。
