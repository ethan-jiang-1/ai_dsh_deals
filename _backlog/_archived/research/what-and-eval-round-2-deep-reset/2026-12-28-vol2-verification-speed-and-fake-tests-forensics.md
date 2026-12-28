---
topic: what-and-eval-round-2-deep-reset
intent: 卷二：POST-0a2eb43 验证速度、假测试与门禁剧场全量取证——53 份测试纯 git mv 零删除、22 份 client-hooks.ts、93 份 readFileSync、3+ 分钟耗时解剖与 7 个活跃假绿洞
---

# 卷二：验证速度、假测试与门禁剧场全量取证（`0a2eb43` 工作树）

> 快照基准：`HEAD = 0a2eb43`（2026-12-28）。Waves 1–5 结束后：**`tests/` 从 `186` 份 `.test.ts`（`54,001L`）涨到 `192` 份（`55,959L`；含 3 helpers = `56,480L`）**；**`checks/*.ts` 从 `9,677L` 涨到 `10,393L`（`+716L`）**；全防御层代码（`tests/` + `checks/` + `probes/` + `tools/test/`）达到 **`86,703L`（生产代码 `63,152L` 的 `1.37×`）**。

---

## 一、`tests/` 反模式审计：Wave 2 究竟做了什么？

### 1.1 「53 份测试收编」= 53/53 纯 `git mv` 改名、0 删除

对 `0a2eb43 -- tests/` 执行 `git show --name-status -M` 的铁证：
- **删除文件（`D`）：`0`**。
- **新增文件（`A`）：`6`**。
- **重命名（`R`）：`53`**——[shared-markdown.ts](../../../../checks/lib/shared-markdown.ts) `:95-149` 的 `CONSOLIDATED_GUARD_REDIRECTS` 53 个键映射到 **53 个互不相同的新路径（0 合并）**：
  - **`38/53`（71.7%）为 `R100`（字节完全相同）**；
  - **`11/53`（20.8%）为 `R099`（仅改 import 路径）**；
  - `2/53` 为 `R096–R097`；仅 **`2/53`** 有实质改动（`workflow-execution-invariants` `R087`、`en-locale-and-a11y-contracts` `R050`）。

**15 份 `*-regressions*` 文件（`2,277L` / `106` 用例）**全部是 `bugfix`/`hunt`/`wave` 换皮躲开 `BATCH_TEST_NAME_RE`（[test-architecture.ts](../../../../checks/rules/test-architecture.ts) `:47` 未封 `-regressions`）：
- `backlog-and-gate-regressions.contract.test.ts`（11L，`R100` 自 `bugfix.contract.test.ts`）：仅 grep `EVIDENCE.md` 散文；
- `doc-and-link-regressions.contract.test.ts`（129L，`R100` 自 `hunt-doc-fixes`）：14 条 Markdown 正则断言；
- `locale-and-focus-regressions.client.test.ts`（113L，`R100`）、`panel-and-drawer-regressions.client.test.ts`（66L，`R100`）、`browser-state-regressions.client.test.ts`（273L，`R099`）；
- `tests/engine/*-regressions.contract.test.ts`（5 文件 / 1,249L）、`tests/host/*-regressions.host.test.ts`（2 文件 / 83L）、`tests/tools/*-regressions.tooling.test.ts`（3 文件 / 353L）。
- 其他 `R100` 改名文件原封保留最差实现耦合：`deal-board-modal-state.client.test.ts:58-159` **内嵌 102 行手写 TS 打包器 + 假 DOM**；`session-desk-and-dock-state.client.test.ts:731-744` 保留 `'Wave 2 static guard:'` 标题；`configbay-and-command-state.client.test.ts:378-387` 硬扫 `probes/e2e/runner.ts` 局部变量名；`controls-and-state-sync.client.test.ts:275,295` 保留 `(P1 #2, #3, Nit #16)` 等审查考古编号。

### 1.2 全部 22 份 `client-hooks.ts` 真实导入者（`9,821L`）与 3 层零依赖替代路径

精确核对：`rg -l 'client-hooks' tests/` 命中 25 处 = 2 文档 + 1 自夸注释（`session-store.client.test.ts:3`）+ **22 份真实导入者**（20 静态 + 2 动态：`boss-brief-and-sandbox.client.test.ts:179`、`deal-canvas.client.test.ts:445`；含 `tests/engine/session-matter-invariants.contract.test.ts:34`）。Wave 4 新增 1 个纯 Node store 测试后，**未迁移 22 份旧套件中的任何一份**（连 Wave 4 重写的 `focus-anchor-session-isolation` 和 `en-locale-and-a11y-contracts` 仍在用它）。

[tests/helpers/client-hooks.ts](../../../../tests/helpers/client-hooks.ts)（246L）用扁平 `rt.hooks[]` 伪造 React Hook 并用 `useState+useEffect` 假造 `useSyncExternalStore`，**系统性遮蔽 5 类真实运行态故障**：
1. **React #300**（条件/不一致 hook 数）——漏掉 `DealsComposerDock`，逼出 `archetype-studio.client.test.ts:418-421` 用 `indexOf('if (!selected) return null')` 查源码的怪招；
2. **React #321**（事件回调内非法调用 hook）——漏掉 `replaceGuideTab()`；
3. **React 19 concurrent fiber lanes 饥饿（`lanes: 32`）**——漏掉 `SlotOutlet` 兄弟槽位停滞；
4. **子组件生命周期、Portal、事件冒泡、IME `isComposing`、焦点陷阱**；
5. **真实 CSS/布局/对比度/滚动几何**。

**零新增运行时依赖的 3 层替代路径**：① **纯状态机/Store**（替代 ~12 份，参考 `session-store.client.test.ts`）→ ② **真 React 19 `renderToStaticMarkup`**（替代 ~7 份，`react@19.3.1`/`react-dom@19.3.1` 已在 `devDependencies`，真会抓 #300/#321）→ ③ **共享 Chrome CDP**（替代 ~3 份真多槽/焦点/Escape 交互套件）。

### 1.3 93 份 `readFileSync` 测试精确分类与最糟重构杀手

| 分类 | 文件数 | 说明 |
|---|---:|---|
| **(a) 真源码/CSS/散文/配置正则刮取（抗重构差！）** | **37** | `23` 份刮 `.ts`/CSS/`SKILL.md` + `14` 份刮 `.md`/`package.json`/`verify.yml`（其中 5 份与 vm-bundle 重叠） |
| **(b) `vm.runInNewContext` 加载构建产物** | **25** | 20 份纯 vm + 5 份与 (a) 重叠（含 102L 手写打包器） |
| **(c) 纯夹具/临时输出/门禁变异 I/O** | **33** | 合成 CSV/XLSX/临时仓库变异 |
| **(d) 仅测试字符串字面量中出现 `readFileSync`** | **3** | `code-invariants`、`module-boundaries`、`module-specifiers` 契约测 |

最糟 (a) 类样本：`archetype-studio.client.test.ts:418-421`（源码 `indexOf` 查 hook 顺序）、`nullable-money-zero-tolerance.contract.test.ts:144-149`（断言 `health.ts` 含字面量 `"if (days === null)"`）、`configbay-and-command-state.client.test.ts:378-387`（断言 `runner.ts` 局部变量名）、`session-desk-and-dock-state.client.test.ts:731-744`、`studio-lineage-drawer-state.client.test.ts:197-205`、`controls-and-state-sync.client.test.ts:130-137,275-292`、`session-state-guards.client.test.ts:211-216,249-251`、`config-hub.client.test.ts:298-323`、`workflow-audit-core.contract.test.ts:22-28`（正则重复 AST 门禁）、`archetype-blueprints.contract.test.ts:503-513`、`page-states.contract.test.ts:37-43`（读另一份测试文件源码！）、`e2e-toolkit.unit.test.ts:567,862,874,903,910`、`en-locale-and-a11y-contracts.client.test.ts:28-39`（正则锁死 `#b45309`）。

### 1.4 内部耦合、隐藏 `any` 与同义反复/纯回声测试

- **内部耦合**：`138/192` 测试直引 `src/*`；`63` 份引 `>3` 个、`38` 份引 `>5` 个、`19` 份引 `>=8` 个（最高：`cross-exit-oracle` **16**、`archetype-studio` **14**、`deal-drawer-and-config-hub` **13**、`deal-analyze` **11**）；**`11` 份测试穿过宽桶直引私有 helper**（含 Wave 3 自建的 `policy-effective-seam.contract.test.ts` 与 1,812L 的 `workflow-gate-core.contract.test.ts`）。
- **隐藏的 `1,731` 处 `any`（TS AST 复算）**：`code-invariants.ts:1713-1727` 排除了 `tests/`，导致 **`103` 份测试文件仍藏着 `1,731` 处显式 `any`**（见 [卷五 §1.1](2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md)）。
- **典型同义反复与纯散文回声测试**：`workflow-audit-core.contract.test.ts:27-28`（常量等于自身）、`rules.unit.test.ts:19,23,42-44,57`（自比 `DEFAULT_RULES`）、`parser-edge-regressions.contract.test.ts:56`（自调 `parsePercentToBps` 比对自身）、`ledger-refresh-wiring.contract.test.ts`（硬锁冗余 29s 探针阻挠去重！），以及 `backlog-and-gate-regressions` / `doc-and-link-regressions` / `development-charter` / `backlog-lifecycle` / `weekly-rhythm` / `zero-approval-startup` / `deep-module-and-fast-gates:249-273` / `cliffs-and-cdp-governance:183-198`（纯回声 Markdown 或重复 `REQUIRED_METHODS`）。

---

## 二、反馈环速度解剖：为什么 `pnpm check` 仍 ~3+ 分钟？

### 2.1 `checks/gate-negative.ts`（1,197L / 109 变异）：为何停在 82–115s 而非 <15s？
1. **开局全仓 `cpSync` 到 `/tmp`**（`:150`）；
2. **仍串行启动 `21` 个 `spawnSync` 子进程**，含 **`15` 次冷启完整 `node checks/verify.ts`（跑 15×15=225 轮规则！）**：`verify.ts` 无 `--only` CLI 参数；且 `mustSpawn`（`:121-127`）**误关了 5 个根本不做动态 archetype import 的变异**（`L660,674,870,956,963`）；另 `:155` 重复跑了一次已被 `verify.ts` 包含的 `backlog.ts verify`；
3. **1 处无 `only` 的内联全量 `runInProcess`**（`:724`）；
4. **单轮重扫全仓 `verifyCodeInvariants` TS AST `44` 次**（29 次进程内 + 15 次冷启内），每次解析全部 ~200+ 文件而非只扫变异的 1 个文件（约 `23s` 纯浪费）。

### 2.2 `tools/test/run-tests.ts`：为何 `pnpm test` 从 ~34s 涨到 `74.46s`？
1. **串行 5 步 `pnpm build`** 每次前置执行；
2. **`cpu-budget.ts:16,19`** 硬限 `4` 核 + `PRIORITY_BELOW_NORMAL`（`nice 10`），并发负载下被严重抢占；
3. **`tests/` 内嵌 `129` 个 `spawnSync`/`execFileSync` 子进程（横跨 41 文件）**：
   - 头号瓶颈 **`tests/checks/gate-invariants.contract.test.ts`**（411L / 18 用例）：**9× 全仓 `cpSync` + 8× 冷启 `verify.ts` + 7× `workflow-cli.ts`**（单 worker 独占 30–45s，而 [telemetry-reporter.ts](../../../../tools/test/telemetry-reporter.ts) `:62-64` 只报最慢叶子用例而非最慢**文件**，25s 单测超时完全抓不到！）；
   - `toolchain-anti-fake-green`（17 spawn）、`harness.tooling`（13 spawn）、`behavior-eval-transcript-probe`（11 spawn）、`cpu-budget.tooling`（8 嵌套 `run-tests.ts`）、`code-invariants.contract`（3 次已死 `--print-ratchet` spawn + 20 次全仓扫）、`scale-bench.tooling`（单测内跑性能基准）；
   - Wave 1–5 让 `packages/` TS 文件 `+38%`（`86 → 119`），放大了所有全仓拷贝/编译/扫描成本。

### 2.3 `check:runtime`（`2m09s`）+ `probe:dist`（`1m22s`）= `3m31s`
Wave 2 后全链 `pnpm check:full` 仍执行：**`8` 次 setup/install、`14` 次 DSH 服务器冷启、`10` 次无头 Chrome 启动、`3` 次完整 `pnpm build`**：
- `demo` standalone 被启动 **`5×`**（`page-smoke`、`v2-page-e2e`、`ledger-quick-refresh`、`interaction-invariants`、`dist-smoke` 再次 `spawn` 整套 801L `page-smoke.ts`）；
- `empty-dir` 仍启动 **`2×`**（`page-states` + `interaction-invariants`）；
- `ledger-quick-refresh.ts`（`BUG-132` 单按钮）仍独占 **`29s`** DSH+Chrome 冷启，且被 `ledger-refresh-wiring.contract.test.ts` 锁死在 `package.json`；
- `overlay-dump-smoke.ts` 串行执行 `4×` 冷 `dsh --dump-config`。

---

## 三、`checks/`（22 文件 / 10,393L）：真护栏 vs 2,116L 官僚剧场 & 7 个活跃假绿洞

### 3.1 全部 15 条规则模块分级（合计 `7,875L`）

| 级别 | 模块（行数） | 占比与价值裁决 |
|---|---|---|
| **(a) 高杠杆防真 Bug** | `code-invariants.ts` (1,847L，核心 12 条)、`client-contracts.ts` (1,014L)、`archetypes.ts` (539L)、`module-boundaries.ts` (454L，Rules 1–7)、`hygiene.ts` (45L)、`private-paths.ts` (33L) | **3,932L (49.9%)**：抓真安全、真 DSH 协议、真算账/路径/XSS/暗色缺陷（注：`code-invariants` 残留 ~100L 死棘轮代码） |
| **(b) 混合（真安全 + 过度工程/锁散文）** | `bundle.ts` (869L)、`repo-layout.ts` (200L)、`test-architecture.ts` (775L)、`behavior-eval-evidence.ts` (341L) | **2,185L (27.7%)**：YAML/权限/TS-only/`sleep()` 禁令有价值；但 `bundle.ts` 硬绑内部常量名并伸手进 `workflow/lib/role-prompt.ts`，`test-architecture.ts` 花 ~580L 在 `xfail=0` 上跑 16 遍别名追踪，`behavior-eval-evidence.ts:299-318` 锁协议散文 |
| **(c) 官僚/散文锁剧场** | [backlog.ts](../../../../checks/rules/backlog.ts) (1,085L, **+38L**)、[contract-map.ts](../../../../checks/rules/contract-map.ts) (413L, **+7L**)、[docs-and-links.ts](../../../../checks/rules/docs-and-links.ts) (304L)、[verification-current.ts](../../../../checks/rules/verification-current.ts) (198L, **+1L**)、[agent-notes.ts](../../../../checks/rules/agent-notes.ts) (116L, **+6L**) | **2,116L (26.9%)**（外加 `shared-markdown.ts` 163L 映射表与 ~20 个保卫官僚的测试）：锁 frontmatter 键序、4 份文档逐字节 SHA-256、17 个 `AGENTS.md`、精确中文句式、排版空行，几乎零防用户 Bug 价值 |

### 3.2 当前活跃的 7 个假绿 / Goodhart 漏洞（`0a2eb43`）
1. **具名宽桶绕过 Rules 2/8/9**（`module-boundaries.ts:276-318`）：只禁 `export *` 与 `*/lib/**` import，64/63/68 导出宽桶全绿；Rule 10 豁免所有 `lib/` 外 1,000–2,155L 巨石。
2. **手填假绿 `current-verification.json`**（`verification-current.ts:10-12,134-169`）：改代码后不跑 `check:full`，仅跑 `verification:digest` 粘贴新哈希、保留旧 `exit: 0, pass: 1335`，`pnpm verify` 100% 通过；且 `CODING_STANDARDS.md` 未入哈希。
3. **`142` 处被吞掉的 `waitFor`/`waitForDom` 超时**（`code-invariants.ts:1550-1565`）：Rule 12 只抓 `waitForSelector(...).catch(...)`；全 `probes/` 有 **`142` 处** `waitFor`/`waitForDom` `.catch(() => {}|false|null)`（`v2-page-e2e.ts` **64**、`page-smoke.ts` **35**、`e2e/runner.ts` **23** 等）零报错通过。
4. **`verified` 分支 `?? 0` fail-open**（[behavior-eval-evidence.ts](../../../../checks/rules/behavior-eval-evidence.ts) `:268-270`）：`partial`/`failed` 严格校验整数计数，但最高风险的 `verified` 分支却用 `Number(summary.timeoutCount ?? 0) !== 0`（`errorCount`/`inputRequiredCount` 同理），字段缺失时静默洗为 `0`！
5. **`tests/` 豁免 `no-new-explicit-any`**（`code-invariants.ts:1713-1727`）：103 文件藏 1,731 处 `any`。
6. **`BATCH_TEST_NAME_RE` 纯改名逃逸**（`test-architecture.ts:47`）：未封 `-regressions`，诱发 53 份纯 `git mv` 零删除。
7. **`structuralGuard` 存在性剧场**（`backlog.ts:843-863`）：只校验字符串指向**任意一个存在的文件**（甚至填 `checks/verify.ts` 也通过），不验证该文件是否改动或真的守住该失败类。
