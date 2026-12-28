---
topic: what-and-eval-engineering-reset
intent: 卷二：全面审计 260 文件 / 82,658 行验证基建（189 tests + 17 checks + 42 probes + 5 tools/test）的耦合度、官僚摩擦、日历炸弹与耗时瓶颈
---

# 卷二：验证债务审计（`tests/` · `checks/` · `probes/` · `tools/test/`）

> 快照基准：`HEAD = 431ff1a`（2026-12-28）。产品 TS 代码 `packages/dsh-deals-butler/src/` + `companion/src/` = **86 文件 / 60,394 `\n` 行**；验证基建合计 **260 文件 / 82,658 `\n` 行（1.37× 产品代码）**——`tests/` 189 / 54,001L，`checks/` 24 / 10,001L（含 17 脚本 8,964L），`probes/` 42 / 18,040L，`tools/test/` 5 / 616L。
>
> **现场取证**：在完全清洁的 `HEAD 431ff1a` 上实跑 `node checks/verify.ts` 直接退出 `1`（`sourceDigest` 不匹配：`65bf6952...` vs `9864dc11...`）——精确复现仅因新增本调研题 2 个纯 Markdown 文件与 1 行索引。

---

## 一、189 个测试文件全盘体检（186 `.test.ts` + 3 helpers = 54,001L）

### 1.1 目录分布与耦合度直方图

| 目录 | `.test.ts` | 行数 | 引 `src/*` | 引 `>3` 个 `src/*` | **仅穿顶层 Seam** | 用 `client-hooks.ts` | 批名/波次命名 |
|---|---:|---:|---:|---:|---:|---:|---:|
| `tests/engine` | 59 | 18,751 | 59 | 35 | **5** | 1 | 9 |
| `tests/client` | 41 | 16,097 | 38 | 22 | **2** | 21 | 12 |
| `tests/tools` | 37 | 9,351 | 25 | 10 | 4 | 0 | 4 |
| `tests/checks` | 26 | 4,608 | 0 | 0 | 0 | 0 | 4 |
| `tests/probes` | 14 | 3,662 | 5 | 1 | 1 | 0 | 0 |
| `tests/host` | 9 | 1,384 | 9 | 0 | 6 | 0 | 3 |
| **合计** | **186** | **54,232**（含 README/AGENTS） | **136** | **68 (50.0%)** | **18 (13.2%)** | **22** | **32** |

*（`node:test` 实际报告 1,302 条叶子用例；`tests/engine` 与 `tests/client` 仅 7/100 穿过顶层公开 Seam。）*

**直连内部模块最多的 Top 测试文件**：`cross-exit-oracle.contract.test.ts` (16)、`archetype-studio.client.test.ts` (15)、`deal-drawer-and-config-hub.client.test.ts` (14)、`controls-and-state-sync.client.test.ts` (13)、`engine/bugfix.contract.test.ts` (11)、`deal-analyze.tooling.test.ts` (11)、`wave2-v8-modal-and-board.client.test.ts` (10)、`analysis-edge.contract.test.ts` (10)、`e2e-hunt-known-bugs.contract.test.ts` (10)。

### 1.2 三类高危脆测试模式

1. **14 个测试直接 `readFileSync` 读取源码/CSS/locale 文本做正则/子串断言**（区别于 26 个用 `vm.runInNewContext` 加载构建产物的测试）：
   - `tests/engine/nullable-money-zero-tolerance.contract.test.ts:145`：直接断言 `health.ts` 含字面量 `"if (days === null)"` 与 `"risk('promiseBubble', '待核实'"`。
   - `tests/client/controls-and-state-sync.client.test.ts`：混杂源码 grep 与评审轮次考古注释（`(P1 #1)`、`(P2 #11)`）。
   - `tests/client/w4-client-contract-hardening.client.test.ts`：正则锁死 `#b45309`、`overflow-wrap: anywhere`。
   - `tests/client/wave2-session-desk-and-dock.client.test.ts:733-745`：硬扫 `import ... from './handoff-prompts.ts'` 语句。
   - `tests/client/wave2-v8-modal-and-board.client.test.ts:58-159`：**内嵌 102 行手写 TypeScript 打包器 + 自造假 DOM**。
   - 另加 `tests/probes/e2e-toolkit.unit.test.ts:575-614` 读取 `docs/verification/E2E-ASSET-MAP.md` 并**硬锁 18+ 个探针文件的精确 `\n` 行数**。
2. **22 个测试依赖 246 行假 React Hook 模拟器（`tests/helpers/client-hooks.ts`）**：
   - 手写扁平 `rt.hooks[]` 数组、不渲染子组件、用 `useState + useEffect` 假造 `useSyncExternalStore`、不运行 React 19 fiber lanes。
   - **直接漏掉 3 个真运行时缺陷**：`DealsComposerDock` React #300、`replaceGuideTab` React #321、以及 React 19 `SlotOutlet` sibling `lanes: 32` 停滞——全部在 22 个假 Hook 套件全绿后才于真实 Chrome 暴露。
3. **32 个波次/修虫命名层叠测试（8,200 `\n` 行 = 15.3% `.test.ts` 代码）**：
   - [test-architecture.ts](../../../../checks/rules/test-architecture.ts) `:69` 的 `BATCH_TEST_NAME_RE = /^(?:bugfix|hunt\d*|repro|v\d+|wave\d+|phase\d+)(?:-|\.)/` 已有 **10 个新文件靠加前缀绕过**：`workflow-wave2-hardening` (445L)、`gate-hardening` (411L)、`bug-circuit-breaker` (408L)、`e2e-hunt-known-bugs.client` (273L)、`hardening` (261L，与 `engine/bugfix` 重复测 `BUG-002`)、`e2e-hunt-known-bugs.contract` (243L)、`input-contract-hardening.tooling` (170L)、`seven-gaps-core` (148L)、`w4-client-contract-hardening` (139L)、`input-contract-hardening.contract` (49L)。
   - **优质正面样板（应作为替换标尺）**：`cross-exit-cash-invariants.contract.test.ts`（仅引入顶层 `home.ts`，用合成账本验证多出口守恒）、`deal-economics-invariants.contract.test.ts`（全 7 形态 seeded PBT 不变量）、`cross-exit-oracle.contract.test.ts`（跨 engine/tool/host/projection/canvas 等价校验）。

---

## 二、17 个 `checks/` 门禁脚本分级审计（实测 `verify.ts` = 3.23s）

| 级别 | 脚本（行数 / 耗时） | 裁决与原因 |
|---|---|---|
| **高杠杆硬锁（保留并强化）** | `module-boundaries.ts` (382L / 376ms)、`client-contracts.ts` (886L / 321ms)、`code-invariants.ts` 前 12 条零容忍 (1,847L / 795ms)、`bundle.ts` (847L / 519ms)、`archetypes.ts` (539L / 117ms)、`hygiene.ts` (45L / 7ms)、`private-paths.ts` (33L / 141ms) | 抓真安全、真契约、真 DSH 协议缺陷；`bundle.ts` 可适当放松对内部常量名（如 `readTool >= 8`）的硬绑 |
| **混合偏摩擦（收窄优化）** | `repo-layout.ts` (234L / 11ms)、`test-architecture.ts` (767L / 644ms)、`behavior-eval-evidence.ts` (230L / 10ms) | TS-only/顶层目录/`sleep()` 禁令有价值；但 `test-architecture.ts` 470 行 16-pass `knownBug()` 追踪器在 `xfail=0` 时吃掉 `verify` **20% 耗时**；`behavior-eval-evidence.ts` 14 天滚动过期迫使无意义续期 |
| **官僚 / Goodhart 摩擦（必须手术）** | [backlog.ts](../../../../checks/rules/backlog.ts) (1,047L / 228ms)、[verification-current.ts](../../../../checks/rules/verification-current.ts) (197L)、[docs-and-links.ts](../../../../checks/rules/docs-and-links.ts) (304L / 290ms)、`agent-notes.ts` (110L / 2ms)、`contract-map.ts` (406L / 4ms) | ① `backlog.ts:799` 硬拒 `L2` → 119/119 假 `L1`；② `verification-current.ts` 哈希 `_backlog/`/`notes/` → 写纯研究打红清洁 `HEAD`；③ `docs-and-links.ts` 锁死 17 个 `AGENTS.md` 与 `ROADMAP` 精确中文句子；④ `contract-map.ts` 锁 4 份设计文档 SHA-256（改错别字即红）；⑤ `agent-notes.ts` 锁死标题逐行排版语法 |
| **最大速度瓶颈（重构提速）** | [gate-negative.ts](../../../../checks/gate-negative.ts) (1,017L / **~3.5–4.5 分钟**) | 全仓 `cpSync` 到 `/tmp` 后串行 `spawnSync` **107+ 个 Node 子进程**（含 **70× 冷启动 `checks/verify.ts`**、21× `code-invariants.ts`、7× `client-contracts.ts`）。**改为进程内直调导出 `verify*()` + 2–3 条 CLI 烟测即可压到 <10 秒** |

---

## 三、3 个已埋下的日历定时炸弹

| 到期日 | 位置 | 规模与内容 | 建议拆弹方式 |
|---|---|---|---|
| **`2027-01-10`** | [behavior-eval-current.json](../../../../docs/verification/behavior-eval-current.json) | `MAX_UNVERIFIED_DAYS = 14` 滚动过期 | 改为 `triggerDigest` 驱动提示 + Smoke 档真实运行，取消每 14 天机械改日期 |
| **`2027-01-31`** | `checks/rules/code-invariants-ratchet.json`（Wave 2 已清零退役） | **仅余 1 条规则 `no-new-explicit-any` / 25 个非包文件 / 356 处 `any`**（`checks/` 141、`probes/` 159、`tools/` 56；**`packages/` 已清零为 0！**） | Wave 2 一次清零 356 处 `any` 并删除棘轮 JSON，彻底终结悬崖与 `actual < max` 报错摩擦 |
| **`2027-02-28`** | `repo-layout.ts:22-51` + `test-architecture.ts:37-62` | **45 个零交集遗留测试文件**同日爆炸（23 无类型后缀 + 22 批名测试） | Wave 2 按领域重命名合并迁入公开 Seam 测试，一次拆弹 |

---

## 四、42 个 `probes/` 文件（18,040L）重复与耗时审计

### 4.1 资产分布与严重重复

- `probes/e2e/`：8 文件 / 6,537L（opt-in 16 Story Charters）
- `probes/browser/`：8 文件 / 4,868L（5 个进 `check:runtime`）
- `probes/behavior-eval/`：11 文件 / 3,465L（opt-in LLM）
- `probes/dsh/`：5 文件 / 1,691L（4 个进 `check:runtime`）
- `probes/shared/`：7 文件 / 747L
- `probes/bundles/`：3 文件 / 732L

**三大重复浪费**：
1. **6 套手写重复 Chrome CDP / WebSocket / Harness 启动器**：`probes/browser/` 与 `probes/e2e/` 合计 **11,405L** 中，只有 `interaction-invariants.ts` 复用了 `probes/e2e/session.ts`；其余 5 个浏览器探针各自复制了 Chrome 寻址、WebSocket CDP、`evaluate()`、`startHarness`、`stopProc`、`dismissWelcome`，且 WCAG 对比度函数手写了两遍。
2. **多探针重复冷启动测同一表面**：`shared` 模式在 `check:runtime` 里被测 **2 遍**（`v2-page-e2e` + `interaction-invariants`），`empty-dir` 冷启动被测 **3 遍**（`page-states` + `v2-page-e2e` + `interaction-invariants`），抽屉/沙盒/工作室/mobile 390px 重复 **3–4 遍**；单 bug 回归 `ledger-quick-refresh.ts`（`BUG-132`）独占 1 次完整 DSH+Chrome 启动（**29s**）。
3. **反馈环实测耗时表**：

| 命令 | 实测 / 记录耗时 | 瓶颈来源 |
|---|---|---|
| `pnpm typecheck` | **5.32s** | 健康 |
| `pnpm verify` | **3.23s** | `code-invariants` 795ms + `test-architecture` 644ms + `bundle` 519ms |
| `pnpm test`（1,302 例） | **~34s** | `cpu-budget.ts` 限 4 核 + `nice 10`（预算 120s / CI 180s） |
| `pnpm gate:negative`（默认 `check` 内） | **~3.5–4.5 分钟** | 107+ 次串行 `spawnSync`（70× 冷启动 `verify.ts`） |
| `pnpm check:runtime`（9 探针） | **~330–340s** | 串行拉起 10–12 次独立 DSH + Chrome（`v2-page-e2e` 118s、`page-states` 43s、`interaction-invariants` 35–49s、`page-smoke` 34s、`ledger-quick-refresh` 29s、`harness-smoke` 27s、`schedule-smoke` 23s、`dsh-contract-smoke` 11s、`overlay-dump-smoke` 5s） |

**提速目标**：通过 `gate-negative` 进程内化（→ <10s）+ `check:runtime` 共享 CDP/Harness 复用与去重（→ <150s），让日常 `pnpm check` 稳定回到 **亚 45 秒** 的真正紧反馈环。
