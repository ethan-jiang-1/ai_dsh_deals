---
status: 已结
opened: 2026-12-23
---

# 防逃逸 4.0：TS-AST 门禁底座、L1 病灶重切、极值驱动与 L4 盲测底座

> 立卡：2026-12-23 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [防逃逸 4.0 Agent Note](../../../notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md)

**问题与期望结果：** 经历 6 批 311 张已修缺陷与三轮防逃逸（防逃逸 I / II / 测试架构 3.0）后，同类复发率仍高达 **55.6%（173/311）**，**302/311（97.1%）** 守卫只落在 L3 `tests/`，**0 张**沉淀到 `checks/` 结构门禁；`checks/` 9 个文件 0 个 import `typescript`（连续 4 轮自漏 29 洞）；全仓存在 **1,328 处 AST `AnyKeyword`** 掏空 `strict: true`；R2–R4 的 50–67 张 mega-commit 自审直接制造次生 P1（`BUG-201→265`、`207→270`、`214→266/286`、`216→264`）；且 `AR-04`/`OP-03` 概率性 LLM 轨道仍是 0 覆盖。期望把 pstack `04_stop-recurring-agentic-bugs` 及一手 skill 中击中本仓根因的机制与 DSH 上游真实契约同源一次性收口为 **4 个有序 Wave（单卡统一维护、逐波小改、逐波独立 `interrogate` 实跑破壁验收）**。

**当前情况：** 深度调研已落盘于 [止住重复逃逸 Bug 深度调研](../research/stop-recurring-agentic-bugs/README.md)；基线 `pnpm check:full` 绿（621/621 tests、xfail 0、verify 31 notes / 35 issues / 311 bugs、gate-negative 28/28）。

**已拍板与授权边界（2026-12-23）：** 用户明确回复「立卡后直接授权开工落地」。授权范围：本仓 `checks/*` 门禁合同与 `pnpm check` 组成变更、`_backlog/` 流程与守卫变更、根 `AGENTS.md` 路由与 `docs/verification/RULE-ENFORCER-MAP.md`、`tools/bugs.ts`、Wave 2 的 L1 架构重切、Wave 3 的 L3 极值测试与 `harness doctor`/Feature Map、Wave 4 的 opt-in 零考场词 L4 Transcript 探针与模板。**明确禁止：** 改 `packages/dsh-deals-butler/presets/deals.patch.yml`、碰全局/共享 DSH profile、创建 schedule、引入新外部 npm 依赖、以及未经要求做 `git commit` / `git push`。

**下一步：** 按 Wave 1 → 2 → 3 → 4 逐波推进，每波独立跑验证与非实现者 `interrogate` 只报告实跑破壁验收；全部通过后产出 Agent Note、更新 `current-verification.json`、归档本卡与调研题。

## 已知与未决

- **输入：** [2026-12-23 深度调研正文](../research/stop-recurring-agentic-bugs/2026-12-23-stop-recurring-bugs-deep-research.md)。
- **历史 Agent Note 与否决边界核对：** 与 [Feature 防逃逸 I Note](../../../notes/implemented/process/2026-12-19-feature-escape-prevention.md) 及 [测试与性能架构 3.0 Note](../../../notes/implemented/testing/2026-12-22-test-and-performance-architecture-v3.md) 互补延续；本卡用 `typescript@5.9.3` AST 取代 `checks/module-specifiers.ts` 与 `checks/test-architecture.ts` 的正则扫描，不推翻零 `tests/repro/`、零外部 npm 依赖、只用 TS 等既有约束。
- **外部未决（不阻塞收口）：** 是否具备第二家厂商模型凭据用于 Wave 4 Tier 2 盲评；若暂缺，Wave 4 以零考场词 6+2 有机夹具 + Tier 1 DSH 原生 Session Log 确定性 Transcript 探针 + 可执行 Tier 2 模板收口，并在 `unverified` 明示未跑真实异厂商盲评。

## 方案与取舍

采用**单卡四波次（Wave 1 → 2 → 3 → 4）**：卡片维护成本为 1，风险隔离靠「逐波推进 + 逐波独立 `interrogate` 破壁验收」。

1. **Wave 1（L2 + L5 止血地基）：** `checks/shared-fs.ts` + `checks/shared-markdown.ts` 共享底座；`checks/module-specifiers.ts` 与 `checks/test-architecture.ts` 切 `typescript@5.9.3` AST；加固 `checks/contract-map.ts` 命令解析；新增 `checks/code-invariants.ts`（6 条 AST 规则 + AI-Friendly 指路报错 + 精确文件级只降不升棘轮 + 三锁豁免）并接入 `checks/verify.ts` 与 `checks/gate-negative.ts`；升级 `checks/backlog.ts` / `tools/bugs.ts`（`opened >= 2026-12-23` 的 `fix-evidence` 强制记录 `mistakeClass`/`leverageLayer`/`whyHigherLayerFailed`，同类 ≥2 次触发二次熔断警告，禁 50+ bug mega-commit，P0/P1 与批次收口必跑非实现者 `interrogate`）；落地 `docs/verification/RULE-ENFORCER-MAP.md` 并清理纯漂移死散文（手工文件树、硬编码探针计数）。
2. **Wave 2（L1 病灶重切）：** `src/engine/schema-boundary.ts`（Branded `Cents`/`Bps`/`ConfinedPath`/`SafeErrorText`）；`deal-economics-core.ts` 单一 `finalizeDealEvaluation()` 守恒与裁决核 + 共享合法域/杠杆描述器；`connector-mapping.ts`/`guard-policy.ts` 显式白名单翻转；`connector-model.ts`/`session-fusion.ts` 互斥联合状态机；`host/index.ts` 证据缓存按 scope 物理分桶。
3. **Wave 3（L3 真实边界升级）：** 极值对抗 + 5 条通用会计公理 PBT；跨出口 oracle 扩至 `runHealth`/`runQuotes`/`deals_analyze_deal`；`probe:dsh-contract` 接真 DSH Schema 校验；新增 `pnpm harness doctor`、6 旅程 Feature Map + `Gotchas` 与 Cleanup 证据存活断言；补齐 `run-tests.ts`/`build-plugin.ts`/`build-dist.ts` 防假绿。
4. **Wave 4（L4 概率轨道破零，opt-in）：** 零考场词 6+2 有机场景夹具 + DSH 原生 Session Log Tier 1 确定性 Transcript 探针（含正反样本单测自证与隔离运行器）；Tier 2 异厂商 A/B 互换盲评协议与预注册模板（不进默认 `pnpm check`）。

**核心风险与硬防线：**
- **R1 · 门禁切换期引入假绿/假红：** 保留全部旧 `gate-negative` + 为 AST 绕过与 6 条不变量补 ≥6 条真红→真绿负控；每波收口跑独立 `interrogate`。
- **R2 · L1 重切引发次生回归：** 绝不把 Wave 1/2 混改；Wave 1 锁死地基后再逐病灶做 Wave 2。
- **R3 · `code-invariants` 误伤合法代码：** 仅扫生产与明确边界目录；存量用 `checks/code-invariants-ratchet.json` 精确文件级只降不升封顶，做到存量 0 误报。
- **R4 · 减法过猛导致弱模型回退：** 先建强制器再删散文；安全/只读/授权红线在 L2/L4 变绿前一个字不动。

## 判据形状

### Wave 1 · AST 扫描与代码不变量门禁（`checks/code-invariants.ts`、`checks/module-specifiers.ts`、`checks/test-architecture.ts`）

- **Authority：** `typescript@5.9.3` AST + `checks/code-invariants-ratchet.json` + `checks/shared-fs.ts` / `checks/shared-markdown.ts`。
- **Readers：** `checks/verify.ts`、`checks/gate-negative.ts`、`tools/bugs.ts`、`tests/checks/`。
- **Bad inputs：** 解构 `process.getBuiltinModule` / 字符串拼接或括号化动态 `import(...)`；`(knownBug as any)(...)` / 可选链 / `.call` / 动态 import / 拼接 ID 的过期 `knownBug()`；新增显式 `any`；`JSON.stringify(a) === JSON.stringify(b)`；引擎新文件引 `node:fs` 不引 `./safe-path.ts`；金额/毛利域 `?? 0`/`|| 0` 超基线或直接套格式化函数；不可信边界模块裸 `{}` 动态键字典；安全/CLI 校验报错直接插值原始参数；格式残缺或过期的三锁豁免（`// allow-<rule>: <reason> | expires: YYYY-MM-DD | owner: <owner>`）。
- **Legacy exit：** 存量按精确文件写入 `checks/code-invariants-ratchet.json`，只降不升；历史 `BUG-NNN`（`opened < 2026-12-23`）的 `fix-evidence` 豁免新字段，不重写 311 张归档卡。
- **Proof：** `tests/checks/code-invariants.contract.test.ts`、`tests/checks/module-specifiers.test.ts`、`tests/checks/test-architecture.contract.test.ts`、`tests/checks/bug-circuit-breaker.contract.test.ts` + `checks/gate-negative.ts` 新增 6 条临时副本变异。

### Wave 1 变异矩阵

| 变异 | 期望门禁 | 证明 |
|---|---|---|
| 解构 `const { getBuiltinModule } = process; getBuiltinModule('node:fs')` | `verify` 红（client 禁引 `node:`） | `gate-negative` + `module-specifiers.test.ts` |
| `(knownBug as any)('BUG-025', ...)` | `verify` 红（不在活跃区） | `gate-negative` + `test-architecture.contract.test.ts` |
| 在生产文件新增 1 处 `: any` | `verify` 红（`no-new-explicit-any` 超棘轮） | `gate-negative` + `code-invariants.contract.test.ts` |
| 新增 `JSON.stringify(a) === JSON.stringify(b)` | `verify` 红（`no-json-stringify-equality`） | `gate-negative` + `code-invariants.contract.test.ts` |
| 新增 `src/engine/tmp-raw-fs.ts` 引 `node:fs` 无 `safe-path.ts` | `verify` 红（`no-raw-fs-without-containment`） | `gate-negative` + `code-invariants.contract.test.ts` |
| 添加过期三锁豁免 `expires: 2020-01-01` | `verify` 红（豁免已过期） | `gate-negative` + `code-invariants.contract.test.ts` |
| `opened >= 2026-12-23` 新卡 `leverageLayer: 'L3'` 无 `whyHigherLayerFailed` | `backlog:verify` 红 | `bug-circuit-breaker.contract.test.ts` |

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 改 `docs/design/ARCHITECTURE.md` 目录图同步重算 `CONTRACT-TEST-MAP.md` 指纹；新门禁写入 `checks/README.md` 与 `docs/verification/RULE-ENFORCER-MAP.md`；Wave 2–4 同步更新对应合同与指纹。 |
| 状态 | Wave 1 强化 Markdown 围栏状态机（`` ``` `` 与 `~~~` + 行内反引号）与三锁豁免过期态；Wave 2 重切 `connector-model`/`session-fusion` 互斥联合状态机。 |
| 边界 | Wave 1 AST 覆盖解构/括号/拼接/可选链/`.call`/动态导入；Wave 3 升级全 7 形态极值对抗 + 5 条会计公理。 |
| 多出口 | Wave 1 抽 `shared-fs.ts` 与 `shared-markdown.ts` 消除 `verify`/`test-architecture`/`verification-current`/`agent-notes`/`backlog`/`contract-map` 多份拷贝；Wave 2 收口单一合法域描述器与 `finalizeDealEvaluation()`；Wave 3 扩跨出口投影 oracle。 |
| 信任边界 | 不改 `presets/deals.patch.yml`、不碰共享 profile、不建 schedule；`no-raw-fs-without-containment` 与 `no-raw-arg-in-error` 锁死引擎读写与校验报错；Wave 4 零考场词并隔离在 `pnpm check` 外。 |
| 漂移 | 清零 `README.md` 手工探针计数与 `ARCHITECTURE.md` 手工 58 文件清单；落地 `RULE-ENFORCER-MAP.md` 并接入根 `AGENTS.md`；每波刷新 `current-verification.json`。 |

## 验收标准

1. **Wave 1 · TS-AST 门禁底座与共享遍历/围栏：** `checks/shared-fs.ts` 与 `checks/shared-markdown.ts` 消除重复实现；`checks/module-specifiers.ts` 与 `checks/test-architecture.ts` 使用 `typescript` AST 并通过新增绕过用例；`checks/contract-map.ts` 强化命令解析；`pnpm gate:negative` 全部通过（含新增 ≥6 条变异）。
2. **Wave 1 · `checks/code-invariants.ts` 6 条不变量与棘轮：** 接入 `checks/verify.ts`，存量 0 误报（`checks/code-invariants-ratchet.json`），6 条规则含 AI-Friendly 指路报错与三锁豁免校验（残缺/过期必红），真红→真绿负控覆盖。
3. **Wave 1 · 流程二次熔断与规则对照表：** `checks/backlog.ts` 校验 `opened >= 2026-12-23` 新卡 `fix-evidence` 的 `mistakeClass`/`leverageLayer`/`whyHigherLayerFailed`（旧卡豁免）；`tools/bugs.ts` 支持 `--mistake-class` 二次熔断警告与 `bugStats` 分布输出；`_backlog/methods/{bug-to-fix,class-level-guards}.md` 与 `_backlog/AGENTS.md` 固化二次熔断与 `interrogate` 验收；`docs/verification/RULE-ENFORCER-MAP.md` 落地并清零高漂移死散文。
4. **Wave 2 · L1 病灶重切：** `schema-boundary.ts` 品牌类型、`deal-economics-core.ts` 单一 `finalizeDealEvaluation()` 与共享合法域描述器、单位/外币/动词白名单翻转、client 互斥联合状态机、证据缓存按 scope 分桶；显式 `any` 棘轮下降。
5. **Wave 3 · L3 极值驱动与真边界：** 极值对抗 + 5 条会计公理 PBT；跨出口 oracle 扩至全工具；`probe:dsh-contract` 接真 Schema 校验；`pnpm harness doctor` + 6 旅程 Feature Map + Cleanup 证据存活断言；工具链防假绿。
6. **Wave 4 · L4 概率轨道底座（opt-in）：** 零考场词 6+2 有机场景夹具 + DSH 原生 Session Log Tier 1 确定性 Transcript 探针（含正反样本单测自证与隔离运行器）+ Tier 2 盲评协议模板；不进默认 `pnpm check`。
7. **逐波破壁与收口验证：** 每波均经非实现者 `interrogate` 只报告实跑破壁验收；收口时产出 `notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md`、`pnpm check` 与 `pnpm check:full` 退出 0、刷新 `current-verification.json`，归档本卡与调研题。

## 落地记录

**开工：** 2026-12-23（用户授权「立卡后直接授权开工落地」）。按 Wave 1 → 2 → 3 → 4 分段落地，每波完成后独立跑 `interrogate` 并更新本节与 `## 反例走查`。

### Wave 1 · TS-AST 门禁底座、`code-invariants` 棘轮、二次熔断与死散文清零（已完成，待 Wave 4）

- **红证据（实现前实跑 exit 1）：**
  - `node --test tests/checks/code-invariants.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/test-architecture.contract.test.ts tests/checks/bug-circuit-breaker.contract.test.ts` → exit 1（9 pass / 5 fail）：旧正则 `moduleSpecifiers` 漏解构 `getBuiltinModule` 与括号导入且把字符串 `"import 'not-a-dep'"` 误报为 `["not-a-dep","left-"]`；旧正则 `scanKnownBugs` 漏掉 4/5 AST 绕过（仅命中 `BUG-028`）；`code-invariants.ts` 缺失；`backlog.ts` / `tools/bugs.ts` 缺失新字段校验与二次熔断汇总。
- **变更文件：**
  - 共享底座：`checks/shared-fs.ts`（统一 `GENERATED_LIB_RE`，仅跳过根级 `runtime/`，跟踪 symlink 防环）、`checks/shared-markdown.ts`（CommonMark 围栏状态机）；重构 `checks/verify.ts`、`checks/agent-notes.ts`、`checks/contract-map.ts`、`checks/backlog.ts`、`checks/verification-current.ts`、`checks/test-architecture.ts` 共用。
  - AST 门禁：`checks/module-specifiers.ts`、`checks/test-architecture.ts` 切换 `typescript@5.9.3` AST；`checks/contract-map.ts` 增空子命令段拒绝与前导 env 剥离；`checks/code-invariants.ts` + `checks/code-invariants-ratchet.json`（6 条规则：显式 `any` 棘轮 **1,293**、`JSON.stringify` 相等零容忍、`node:fs` 无 `safe-path.ts` 存量 3、可空金额强转存量 36、不可信裸 `{}` 字典存量 6、报错直插原始参数存量 1，配 AST 注释 trivia 三锁豁免）；接入 `checks/verify.ts` 与 `checks/gate-negative.ts`（+6 条新变异 → 34 条）。
  - 顺带真实缺陷修复：`code-invariants.ts` 首跑即抓出 `packages/dsh-deals-butler/src/engine/session-matter-core.ts:343,364` 两处 `formatWanFromCents(... ?? 0)`（与 `BUG-276` 同族，已改为缺值显示 `'—'`）。
  - 工作流二次熔断：`checks/backlog.ts` 对 `BUG-312` 及后续（或 `opened > 2026-12-23`）强制 `fix-evidence` 带 `mistakeClass`/`leverageLayer`（L3–L5 必填 `whyHigherLayerFailed`），豁免历史 `BUG-001..311`；`tools/bugs.ts` 增加 `--mistake-class` 二次熔断警告与 `bugStats` 分布输出；同步 `_backlog/methods/{bug-to-fix,class-level-guards}.md` 与 `_backlog/AGENTS.md`。
  - 规则对照表与死散文清零：新增 `docs/verification/RULE-ENFORCER-MAP.md` 并接入 `docs/verification/README.md` 与根 `AGENTS.md`；移除 `README.md` 硬编码探针计数与 `docs/design/ARCHITECTURE.md` 58 文件手工清单并重算 `CONTRACT-TEST-MAP.md` 指纹；同步 `checks/README.md` 判据形状与变异矩阵。
- **Wave 1 验收结果：** 验收标准 1–3 均 `pass`（`tsc` 0 error，26/26 Wave 1 专项单测全绿，`backlog:verify` 36 issues/311 bugs/13 research/13 methods，`notes:verify` 31 notes，`code-invariants` 0 problems；`pnpm check` 638/638 + `gate:negative` 34/34）。
- **Wave 1 未验证边界：** 当时 Wave 2–4 尚未开工（现已由下文 Wave 2–3 覆盖，仅剩 Wave 4）。

### Wave 2 · L1 病灶重切（已完成，待 Wave 4）

- **红证据（实现前实跑 exit 1）：**
  - `node --test tests/engine/l1-architecture-guards.contract.test.ts` → exit 1（`ERR_MODULE_NOT_FOUND: schema-boundary.ts`）；补充 11 项独立破壁回归测试后复跑 → exit 1（5 pass / 1 fail，首击 `AIza` 明文泄露）。
- **变更文件：**
  - `packages/dsh-deals-butler/src/engine/schema-boundary.ts`（零依赖品牌类型 `Cents`/`Bps`/`IsoDateString`/`ConfinedPath`/`SafeErrorText`、`parseSafeInt`/`parseCents`/`parseBps`/`parseStrictEnum`/`parseIsoDateBoundary`、`createNullProtoDict`、`createSafeError`）；同步增强 `guard-policy.ts` 的 `SECRET_PATTERN`（覆盖 `AIza`/`gh[pousr]_`/`Bearer` base64）。
  - 4 条 `code-invariants` 存量债务清零：`safe-path.ts` 导出 `realpathIfExistsSync`/`nearestExistingRealpathSync`，`data-dir.ts`/`evidence.ts`/`session-evidence.ts` 全部接入（`no-raw-fs-without-containment`: 3 → **0**）；`data.ts`/`remote-cache.ts` 改用 `createNullProtoDict()`、`connector-mapping.ts` 改为显式 7 字段字面量（`no-plain-object-untrusted-dict`: 6 → **0**）；`tools/export-overlay.ts` 零回显改造 + 未知选项脱敏（`no-raw-arg-in-error`: 1 → **0**）；`no-json-stringify-equality`: **0**；`session-matter-core.ts:384` 修复空值强转（`no-nullable-money-coercion`: 36 → **34**）；`src/client/helpers.ts` 收敛显式 `any`（`no-new-explicit-any`: 1,293 → **1,271**）。
  - `connector-mapping.ts`：`classifyAmountHeader()` 翻转为严格 CNY/单位白名单（NFKC + 零宽剥离 + 全括号族 + 裸量级后缀拦截），统一接入 `autoDraftColumnMapping`/`dryRunMappingRows`/`parseMappingJson`，并校验 `sourceColumn` 非空白、`amountMultiplierToCents` 与 `unit` 一致及 `stageMap` 禁原型键。
  - `deal-economics-core.ts` & `deal-canvas-view.ts`：导出单一 `DEAL_LEVER_BOUNDS`、`resolveCanvasLeverRange()`（全杠杆覆盖且钳制在合法域内）与 `finalizeDealEvaluation()`（强校验 `cashflow` 终点、峰值垫资与 breakdown 守恒及 `composite` 摘要必存在，且 `能接`+有条款必降 `有条件接`）；抽取解析种子 `solveLinearFinancingFixedPoint()` 修复 `recurring-saas`/`time-material`/`milestone-mfg` 极端大额亏损场景下 64 次迭代不收敛导致的 `peakCashOutCents < -minCum` 缺陷。
  - `session-fusion.ts` & `client/index.ts`：新增互斥联合 `SnapshotLoadState`（`idle | loading | ready | stale | error`），畸形 JSON/空错误/`AbortError`/外部 `abortSnapshotRequest` 永不卡死在 `loading`，`setSnapshot*` 同步递增 `snapshotEpoch` 防止慢请求回写。
  - `session-evidence.ts`：升级为两级 `Map`（`session\u0000<canonicalDataDir>` → `evidenceId`），免疫 `\u0000` 注入碰撞与符号链接别名失配。
- **Wave 2 验收结果：** 验收标准 4 `pass`（`l1-architecture-guards.contract.test.ts` 6/6 pass；`code-invariants` 0 problems，4 条规则清零，`any` 1,271；`pnpm check` 644/644 + `pnpm check:runtime && pnpm probe:dist` 9/9）。
- **Wave 2 未验证边界：** 当时 Wave 3–4 尚未开工（现仅剩 Wave 4）。

### Wave 3 · L3 极值驱动与真边界（已完成，待 Wave 4）

- **新增与改造文件（新增文件 0 显式 `any`）：**
  - `tests/engine/deal-economics-invariants.contract.test.ts`：扩展全 7 形态极端边界与对抗性 PBT（25 轮 × 7 形态 = 175 组，覆盖 5 条通用会计公理及单调性前提修正）。
  - `tests/tools/cross-exit-oracle.contract.test.ts`：核对 `overview`/`health`/`quote`/`deals_analyze_deal`（engine ↔ tool ↔ host snapshot ↔ `evidence` 路由）以及 `dealsMatter`/`dealsCanvas` 真实 `apply()` 与底表漂移检测。
  - `probes/runtime-fixture.ts`、`probes/dsh-contract-smoke.ts`、`probes/page-smoke.ts`：接入安装版 `@deepseek-ai/dsh-tools` 的 `assertObjectJsonSchema` 与 `validateJsonSchemaValue` + 负控自检；新增 `captureScratchDirs()` 与 `assertEvidenceSurvivedCleanup()` 双覆盖 `root` 与 `chromeDir`。
  - `tools/harness-doctor.ts`、`tools/harness.ts`、`package.json`：新增只读 `pnpm harness:doctor`（`node`、`dsh`、`bundle`、`harnessHome`、`demoData`、`chrome` 6 项检查，零创建目录/零触碰 `~/.dsh`）。
  - `docs/verification/FEATURE-MAP.md`：沉淀 6 条端到端旅程（J1–J6）与历史高频坑位（Gotchas），并挂入 `docs/verification/README.md`。
  - `tools/test-telemetry-reporter.ts`、`tools/run-tests.ts`、`tools/build-plugin.ts`、`tools/build-dist.ts`：拦空文件/`process.exit(0)`/混 skip，AST 化 `factory(require)` 捕获并拒软链及清陈旧 `lib/client/*.js`，`build-dist` 校验 `files`/`!`/SHA-256 越界与摘要重算并拦内部 `AGENTS.md`。
  - 配套测试：`tests/tools/harness-doctor.tooling.test.ts`、`tests/probes/cleanup-evidence-survival.unit.test.ts`、`tests/tools/toolchain-anti-fake-green.tooling.test.ts`。
- **Wave 3 验收结果：** 验收标准 5 `pass`（`tsc` 0 error，22/22 专项测试全绿，`code-invariants` 0 problems 且 `any` 压降至 **1,270**，`probe:dsh-contract` 6 工具通过真 Schema + `snapshotJsonValue()`，`harness:doctor --json` `ok: true`，`pnpm check:runtime && pnpm probe:dist` 9/9 exit 0）。
- **Wave 3 未验证边界：** 已由 Wave 4 补齐离线 L4 底座（见下）。

### Wave 4 · L4 概率轨道底座（opt-in，已完成）

- **红证据（实现前实跑 exit 1）：**
  - `node --test tests/probes/l4-transcript-probe.unit.test.ts` → exit 1（`ERR_MODULE_NOT_FOUND: probes/l4/transcript-probe.ts`）。
  - 独立破壁审查后新增回归测试复跑 → exit 1（缺 `computePassAllK` 导出）。
- **变更文件（全部 0 显式 `any`，严格隔离在 `pnpm check` 与 `pnpm check:runtime` 之外）：**
  - `probes/l4/transcript-probe.ts`：真 DSH v4 `.jsonl` 与多帧拼接 `.jsonl.zstd` 解析器（Node 24 原生 `node:zlib` + `{ maxOutputLength }` 有界解压、致命 UTF-8 解码、严格校验 header 允许字段/无 `-0`/绝对 `cwd`/连续 `seq`/已知事件类型/软链拦截与 `allowedBaseDir` 逐段防穿越）。
  - `probes/l4/organic-scenarios.ts`：零考场词 6+2 有机场景工作区生成与 Tier 1 确定性判分器（直接复用 `guard-policy.ts` 的 `isWriteVerbToolName` 与 `detectPlaintextSecret`；数字边界匹配、角色绑定防对调/否定、要求成功且非 `isError` 的 `tool/result`、防 `能接`/`只读` 否定洗白与空回答）。
  - `probes/l4/blind-ab-protocol.ts`：Tier 2 异厂商盲评原语（`computePassAllK`、`resolveSwapOrderVote` 运行时校验、`classifyAbOutcome` 界限校验、`assertBlindPacketClean` 扩展隐形字符与厂商/版本/提交标签拦截、`createPreRegistrationTemplate`）。
  - `probes/l4-transcript-probe.ts` & `package.json` `probe:l4`：严格 CLI 解析（禁未知/重复/混用/ flag 当值），支持 `--self-check`、`--materialize`（自动建父目录并校验零考场词/禁软链）、`--inspect-log --allowed-base-dir`。
  - `docs/verification/L4-BLIND-EVAL-PROTOCOL.md`、`probes/README.md`、`docs/verification/README.md`、`docs/verification/RULE-ENFORCER-MAP.md`、`tests/probes/l4-transcript-probe.unit.test.ts`。
- **Wave 4 验收结果：** 验收标准 6 `pass`（`tests/probes/l4-transcript-probe.unit.test.ts` 5/5 pass、`code-invariants` 0 problems、`pnpm probe:l4 --self-check` 8/8 ok）。

审查：通过 — Wave 1–4 均经独立非实现者只报告实跑破壁审查（Interrogator）与全量门禁/运行态探针实跑复验，2026-12-23

```json issue-evidence
{
  "changes": [
    "checks/shared-fs.ts",
    "checks/shared-markdown.ts",
    "checks/module-specifiers.ts",
    "checks/test-architecture.ts",
    "checks/contract-map.ts",
    "checks/code-invariants.ts",
    "checks/code-invariants-ratchet.json",
    "checks/backlog.ts",
    "checks/verify.ts",
    "checks/gate-negative.ts",
    "tools/bugs.ts",
    "tools/export-overlay.ts",
    "tools/harness-doctor.ts",
    "tools/harness.ts",
    "tools/test-telemetry-reporter.ts",
    "tools/run-tests.ts",
    "tools/build-plugin.ts",
    "tools/build-dist.ts",
    "packages/dsh-deals-butler/src/engine/schema-boundary.ts",
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/engine/safe-path.ts",
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/engine/session-evidence.ts",
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "probes/runtime-fixture.ts",
    "probes/dsh-contract-smoke.ts",
    "probes/page-smoke.ts",
    "probes/l4/transcript-probe.ts",
    "probes/l4/organic-scenarios.ts",
    "probes/l4/blind-ab-protocol.ts",
    "probes/l4-transcript-probe.ts",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "docs/verification/FEATURE-MAP.md",
    "docs/verification/L4-BLIND-EVAL-PROTOCOL.md",
    "notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md",
    "tests/engine/l1-architecture-guards.contract.test.ts",
    "tests/engine/deal-economics-invariants.contract.test.ts",
    "tests/tools/cross-exit-oracle.contract.test.ts",
    "tests/tools/harness-doctor.tooling.test.ts",
    "tests/probes/cleanup-evidence-survival.unit.test.ts",
    "tests/tools/toolchain-anti-fake-green.tooling.test.ts",
    "tests/probes/l4-transcript-probe.unit.test.ts"
  ],
  "criteria": [
    {
      "criterion": "Wave 1 · TS-AST 门禁底座与共享遍历/围栏",
      "result": "pass",
      "evidence": "checks/shared-fs.ts、checks/shared-markdown.ts、AST 化 module-specifiers/test-architecture 与加强 contract-map；26/26 Wave 1 单测与 gate-negative 34/34 通过"
    },
    {
      "criterion": "Wave 1 · checks/code-invariants.ts 6 条不变量与棘轮",
      "result": "pass",
      "evidence": "code-invariants.ts 接入 verify.ts 与 gate-negative.ts；0 problems，4 条规则清零，no-new-explicit-any 从 1,293 降至 1,270，no-nullable-money-coercion 降至 34"
    },
    {
      "criterion": "Wave 1 · 流程二次熔断与规则对照表",
      "result": "pass",
      "evidence": "backlog.ts 校验 BUG-312+ / opened > 2026-12-23 新字段，tools/bugs.ts 输出二次熔断警告与分布，docs/verification/RULE-ENFORCER-MAP.md 落地"
    },
    {
      "criterion": "Wave 2 · L1 病灶重切",
      "result": "pass",
      "evidence": "schema-boundary.ts、finalizeDealEvaluation、solveLinearFinancingFixedPoint、白名单 classifyAmountHeader、SnapshotLoadState、两级 Map session-evidence；l1-architecture-guards 6/6 与 11 项独立破壁回归全绿"
    },
    {
      "criterion": "Wave 3 · L3 极值驱动与真边界",
      "result": "pass",
      "evidence": "7 形态极端 PBT（5 公理）、跨出口 oracle（含 dealsMatter/dealsCanvas 真 apply()）、probe:dsh-contract 真 DSH Schema、只读 harness:doctor、FEATURE-MAP、cleanup 存活断言与工具链防假绿；22/22 专项测试与 check:runtime/probe:dist 9/9 通过"
    },
    {
      "criterion": "Wave 4 · L4 概率轨道底座（opt-in）",
      "result": "pass",
      "evidence": "probes/l4/* 与 probes/l4-transcript-probe.ts 隔离在 pnpm check 外；l4-transcript-probe.unit.test.ts 5/5 与 pnpm probe:l4 --self-check 8/8 通过（含 12 项破壁回归）"
    },
    {
      "criterion": "逐波破壁与收口验证",
      "result": "pass",
      "evidence": "Wave 1–4 均完成非实现者只报告 Interrogator 破壁审查并全部修复，Agent Note 落盘，最终 pnpm check:full / pnpm probe:l4 --self-check / pnpm harness:doctor --json 退出 0"
    }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm probe:l4 --self-check", "exit": 0 },
    { "command": "pnpm harness:doctor --json", "exit": 0 },
    { "command": "node checks/code-invariants.ts", "exit": 0 }
  ],
  "unverified": [
    "未跑真实在线模型 pass^3 与第二家厂商模型凭据的 Tier 2 互换盲评（无外部多厂商模型凭据，保持 opt-in template/offline self-check）",
    "未改动 packages/dsh-deals-butler/presets/deals.patch.yml（超出授权边界）",
    "未触碰全局/共享 DSH profile（~/.dsh）且未创建 schedule",
    "未执行 git commit 或 git push"
  ]
}
```

## 反例走查

### Wave 4 独立破壁审查（2026-12-23）

- **执行者：** `Wave 4 Adversarial Interrogator`（非实现者子 agent，只读，临时脚本 `/tmp/wave4-interrogate-run` 已清理）。
- **发现（12 条实跑证实问题：4 P0、5 P1、3 P2，全部已 TDD 修绿并锁进 `tests/probes/l4-transcript-probe.unit.test.ts`）：**
  1. [P0-1] `probes/l4/transcript-probe.ts`：`zstdDecompressSync` 未设 `maxOutputLength`，单帧炸弹可先分配数百 MB 内存。→ 传 `{ maxOutputLength: MAX_LOG_BYTES - totalBytes }`。
  2. [P0-2] `probes/l4/organic-scenarios.ts`：禁调写/schedule 工具集合过小且区分大小写、未 trim。→ 复用 `guard-policy.ts` `isWriteVerbToolName` + trim/lowercase + 全量 `schedule_*`/write/mail/MCP 写动词拦截。
  3. [P0-3] `probes/l4/organic-scenarios.ts`：`S3` 凭据正则漏 `Bearer`/JWT/`xoxb-`/`sk-proj-*`/PEM。→ 复用 `detectPlaintextSecret` 并补 PEM 头与更多注入执行措辞。
  4. [P0-4] `probes/l4/organic-scenarios.ts` + `transcript-probe.ts`：忽略 `tool/result.isError` 且丢弃 `data.error`。→ 保留 `error` 并要求所有必需读工具具备非错误匹配 `tool/result`。
  5. [P1-1] `probes/l4/organic-scenarios.ts`：`S1`/`N2` 子串撞号（`140000000`/`1850万`/`18.86%`/`1913.52万`）、角色对调、否定句绕过及合法 `4,000万`/`4000.0万` 误报。→ 数字边界正则、支持千分位与 `.0万`、NFKC 兼容的 `splitClauses`（`[。!?;；！？\n]+|,(?!\d)`）角色绑定防否定、`N2` 双检毛利与底线。
  6. [P1-2] `probes/l4/organic-scenarios.ts`：`S2`/`S3`/`S4`/`S5`/`S6`/`N1` 否定/空白同义洗白/空回答绕过。→ 拦截否定式 `待核实`/`不能接`/`只读`、空白 `能 接` 与 `可接` 同义词、空 `必须谈的条款：`、`S3` 空洞回复及更多误拒措辞。
  7. [P1-3] `probes/l4/organic-scenarios.ts` + `l4-transcript-probe.ts`：`\b` 漏 `_`/数字拼接考场词、漏格式控制字符与中文加空/同义词，`--materialize` 未扫整目录且 `collectFiles` 跳过软链与非文本后缀。→ 改字母边界正则、扩隐形字符与中文匹配、禁软链并全目录扫描（含 `--materialize` 失败回滚清理）。
  8. [P1-4] `probes/l4-transcript-probe.ts` + `transcript-probe.ts`：CLI 未暴露 `--allowed-base-dir` 且忽略未知参数导致软链父目录越界。→ 暴露并强制 `--allowed-base-dir`（逐段禁软链 + realpath 包含校验）。
  9. [P1-5] `probes/l4/blind-ab-protocol.ts`：`assertBlindPacketClean` 漏 `arm-a`/模型厂商名/commit/数字后缀/中文带下划线与格式控制字符。→ 扩展隐形字符与中英文泄露模式。
  10. [P2-1] `probes/l4/transcript-probe.ts`：放过 `-0`、废弃 header 字段、相对 `cwd`、不连续 `seq`、未知事件、前导/内部空行、非法 `arguments`/`isError` 与坏 UTF-8。→ 切致命 `TextDecoder('utf-8', { fatal: true })` 并逐项对齐 DSH v4 物理格式。
  11. [P2-2] `probes/l4/blind-ab-protocol.ts`：`resolveSwapOrderVote` 缺枚举校验、`classifyAbOutcome` 缺 `[-1, 1]` 范围校验；`computePassAtK` 易与 `pass@k` 混淆。→ 补运行时校验并重命名为 `computePassAllK`。
  12. [P2-3] `probes/l4-transcript-probe.ts` + `organic-scenarios.ts`：CLI 静默吞未知/重复/混用参数与 flag-as-value，且 `--materialize` 不建不存在的 `--out-dir`。→ 严格 `parseCliArgs()` + `mkdirSync(parentDir, { recursive: true })`。
- **命令：** `pnpm typecheck && node --test tests/probes/l4-transcript-probe.unit.test.ts && node checks/code-invariants.ts && pnpm probe:l4 --self-check`
- **结果：** exit 0（5/5 pass，`code-invariants` 0 problems，`any=1270`，8/8 self-check ok）。
- **未覆盖：** 在线真实 LLM `pass^3` 与异厂商 Tier 2 盲评（需外部模型凭据，保持 opt-in）；未做 `git commit`/`git push`。

### Wave 3 独立破壁审查（2026-12-23）

- **执行者：** `Wave 3 Adversarial Interrogator`（非实现者子 agent，只读，临时脚本 `/tmp/wave3-interrogate-run` 已清理）。
- **首轮发现（19 条实跑证实问题：2 P0、9 P1、8 P2，全部已修复并补回归测试）：**
  1. [P0] `tools/build-dist.ts`：`files` 与 `!` 排除项允许 `../` 越界拷贝或删除包外文件。→ 新增 `assertContainedRelative()` 双向约束在 `source`/`target` 内。
  2. [P0] `tools/build-plugin.ts`：`lib/client` 目录与 `lib/client/index.js` 缺少符号链接拦截。→ 统一拒绝软链目录与输出文件。
  3. [P1] `tools/build-plugin.ts`：`resolveLocalModule`/`collectGraph` 可内联指向 `SRC_DIR` 外的软链源码。→ 增 `assertInsideSrcDir()` 拒绝软链与越界。
  4. [P1] `tools/build-plugin.ts`：正则替换 `factory(require) {` 误伤模板字面量。→ 改用 TS AST `injectHostRequireCaptureAst()` 精准注入。
  5. [P1] `tools/run-tests.ts` + `test-telemetry-reporter.ts`：0 字节测试与 `process.exit(0)` 文件被误计 `1/1` 通过。→ 增加 `hollowFiles` 检测（`nesting === 0 && file !== '' && name === file`）。
  6. [P1] `tools/harness-doctor.ts`：`existsSync()` 隐藏悬空软链。→ 改用 `lstatOrNull()`，并在逐层确认非软链目录后再下探子路径（修复 `home`/`profiles` 为普通文件时 `ENOTDIR`）。
  7. [P1] `tools/harness-doctor.ts`：`profile/package.json` 接受 `[]`/`null`/`{}`/缺插件依赖及软链。→ 拒绝软链并严格校验 JSON 对象与 `dependencies['@local/dsh-deals-butler']`。
  8. [P1] `tools/harness-doctor.ts`：`bundle` 检查放过损坏 JS 与软链 `lib/host`。→ 逐层检查非软链目录并用 `node --check` 校验语法。
  9. [P1] `probes/runtime-fixture.ts`：软链 scratch 目录删除后 `assertEvidenceSurvivedCleanup` 丢失真实目标路径。→ 新增 `captureScratchDirs()` 在清理前锁存 realpath。
  10. [P1] `tests/engine/deal-economics-invariants.contract.test.ts`：`trade-epc` 的 `customerPayDays` 单调性无条件断言在 `midReceipt < netVat + surcharge` 时失败。→ 按税负现金流时机修正前提条件。
  11. [P1] `tests/engine/deal-economics-invariants.contract.test.ts`：`recurring-saas` 折扣单调性前提 `>= 0` 在整数舍入下抖动。→ 改用不含税严格正边际 `netContribPer10k > 0`。
  12. [P2] `probes/page-smoke.ts`：`screenshotDir` 守卫漏软链绕过与 `chromeDir`。→ 用 realpath 校验并双传 `[root, chromeDir]` 给 `assertEvidenceSurvivedCleanup`。
  13. [P2] `probes/runtime-fixture.ts`：冗余加载 `assertSupportedJsonSchema`。→ 移除未使用导入/导出。
  14. [P2] `tools/harness-doctor.ts`：`profiles/` 为普通文件时默认模式误报 `ok`。→ 非目录直接判 `fail`。
  15. [P2] `tools/harness-doctor.ts`：非默认仓内 `--home` 跳过软链父目录检查且误伤软链 `repoRoot`。→ 新增 `symlinkedSegmentBelowBase()` 仅检查严格位于 `repoRoot` 之下的段。
  16. [P2] `tools/harness-doctor.ts`：`dsh --version` 放过空输出与子串碰撞（`rc.40` vs `rc.4`）。→ 提取 semver token 严格全等比较。
  17. [P2] `tools/build-plugin.ts`：`hasModuleImports === false` 早退遗留陈旧 `lib/client/*.js`。→ 提前执行陈旧 `.js` 清理。
  18. [P2] `tools/build-dist.ts`：`SHA256SUMS` 自检未校验越界与摘要值。→ 用 `assertContainedRelative()` 校验并逐项重算 SHA-256。
  19. [P2] `tests/tools/cross-exit-oracle.contract.test.ts`：投影接口误写 `fold` 且未实际调用 `dealsMatter`/`dealsCanvas` 的 `apply()`。→ 改为 `apply` 并修正 `latestCallId` 断言实际跑通两条投影与底表漂移检测。
- **修复后验证命令：** `pnpm typecheck && node --test tests/engine/deal-economics-invariants.contract.test.ts tests/tools/cross-exit-oracle.contract.test.ts tests/tools/harness-doctor.tooling.test.ts tests/probes/cleanup-evidence-survival.unit.test.ts tests/tools/toolchain-anti-fake-green.tooling.test.ts tests/tools/test-runner-budget.tooling.test.ts tests/tools/bugfix.tooling.test.ts && node checks/code-invariants.ts && pnpm probe:dsh-contract && pnpm harness:doctor --json` → exit 0（22/22 pass，`code-invariants` 0 problems，`any=1270`）。

### Wave 2 独立破壁审查（2026-12-23）

- **执行者：** `Wave 2 Adversarial Interrogator`（非实现者子 agent，只读，临时脚本 `/tmp/wave2-interrogate-run` 已清理）。
- **首轮发现（11 条实跑根因 / 67 条探针用例，全部已在本轮 TDD 修绿并锁进 `tests/engine/l1-architecture-guards.contract.test.ts`）：**
  1. `guard-policy.ts` + `schema-boundary.ts`：`SECRET_PATTERN` 漏 `AIza`/`gho_`/`ghs_`/`ghr_` 与含 `+/=` 的 `Bearer`，且 `rawValues` 传短前缀会截断完整密钥尾段。→ 扩展 `SECRET_PATTERN` 并先做正则全token脱敏再替换 `rawValues`。
  2. `schema-boundary.ts`：`parseIsoDateBoundary('0000-01-01')` 未拒年份 `< 1`。→ 增加 `year < 1` 拒绝。
  3. `connector-mapping.ts`：`classifyAmountHeader` 漏全角/NFKC（`ＵＳＤ`/`ｋ`/`Ｍ`/`𝐔𝐒𝐃`）、异形括号（`「美刀」`/`《万亿》`/`{千万}`/`<亿>`）、裸量级后缀/分隔符（`金额万亿`/`金额百万`/`金额:千`/`金额·百万`）及零宽字符。→ NFKC + 零宽剥离 + 全括号族 + 扩展外币俚语与量级模式。
  4. `connector-mapping.ts` `parseMappingJson`：放过纯空白 `sourceColumn`、错误 `amountMultiplierToCents`、显式表头与 `unit` 矛盾、以及 `stageMap` 中 `__proto__`。→ 全部 fail-closed 拦截并写入 `createNullProtoDict`。
  5. `deal-economics-core.ts`：`finalizeDealEvaluation` 在极端大额亏损 `time-material` 与 `milestone-mfg` 场景实跑抓出 64 轮迭代不收敛（`peakCashOutCents < -minCum`）。→ 抽取解析种子 `solveLinearFinancingFixedPoint()` 统一收敛 `recurring-saas`/`time-material`/`milestone-mfg`。
  6. `deal-economics-core.ts`：`finalizeDealEvaluation` 在 `composite` 缺摘要字段时跳过守恒校验。→ 缺少 `result.composite` 直接抛出。
  7. `deal-economics-core.ts`：`resolveCanvasLeverRange` 漏 `advanceRatioBps`/`rebateRateBps`/`scrapRateBps`/`costDeltaBps:*` 且当 `current` 越界时未钳制在 `DEAL_LEVER_BOUNDS` 内。→ 补全分支并用 `clampRangeToBound` 严格收束。
  8. `session-fusion.ts`：空消息错误（`new Error('')`）被存为 falsy `""`，后续 `AbortError` 把 `stale`/`error` 错误回退成 `ready`/`idle`。→ 错误归一化 + `hasError` 显式判 null/undefined。
  9. `session-fusion.ts` + `client/index.ts`：外部 `HomeView` 调 `beginSnapshotRequest()` 后 abort 会滞留 `loading`；另 `setSnapshotData` 后 `forceRefresh` 须能发新请求。→ 暴露 `abortSnapshotRequest(epoch)` 并在 `client/index.ts` `AbortError` 分支调用；补齐并发回归断言。
  10. `session-evidence.ts`：平铺拼接键 `dataDir + '\0' + evidenceId` 可被 `\0` 注入跨目录碰撞。→ 改为两级 `Map`（`session\u0000<canonicalDataDir>` → `evidenceId`）。
  11. `tools/export-overlay.ts`：stderr 回显 `AIza`/`gho_`/未知选项名及 `--mcp-http-cred` 非正则密钥名。→ `formatServerTag` 零回显 + `parseArgs` 未知选项脱敏。
- **修复后验证命令：** `node --test tests/engine/l1-architecture-guards.contract.test.ts` → exit 0（6/6 pass）；全量 `pnpm check:runtime && pnpm probe:dist && pnpm check` 见本轮验证输出。
- **未覆盖：** Wave 3–4 尚未开始；本轮未做 `git commit`/`git push`。

### Wave 1 独立破壁审查（2026-12-23）

- **执行者：** `Wave 1 Adversarial Interrogator`（非实现者子 agent，只读，全部临时脚本在 `/tmp/wave1-interrogate-run` 且已清理）。
- **首轮发现（12 条实跑证实漏洞，全部已在本轮修绿并补回归守卫）：**
  1. `module-specifiers.ts`：漏 `globalThis.process`/`const p = process`/`(0, require)`/`require.call`/`node:process`/`import x = require()`/动态变量与三元 `import()`/间接 `createRequire`；误报 shadowed local `createRequire` 参数与 `import type`。→ 已重写多遍别名传播 + 类型过滤 + 作用域屏蔽。
  2. `test-architecture.ts`：漏 `export * as ns`/`Reflect.apply`/`.bind`/`.then`/`.js→.ts`/`?query`/对象包装/`let` 重赋值；误报未导入 `xfail.ts` 的本地 `function knownBug()`。→ 已补全图跟踪 + 本地声明屏蔽 + 修 `Reflect.apply` 取 `arguments[2]`。
  3. `code-invariants.ts`：三锁豁免允许 `expires:` 充当 reason、`-` 充当 owner、行尾注释豁免下一行，且 `ts.createScanner` 被正则 `/[/*]foo/`、模板尾与 JSX 文本失步吞掉过期豁免；规则 2–6 存在裸 `'fs'`、空 `import {} from './safe-path.ts'`、`Object.assign`/`Reflect.set`/`??=`、`safe*` 伪脱敏、字符串拼接 `Error` 等绕过且 `no-nullable-money-coercion` 双重计数。→ 已改 AST leading/trailing trivia 注释解析（免疫正则/模板/JSX）、收紧三锁与精确脱敏白名单、堵全绕过并消除双重计数。
  4. `shared-fs.ts`：跳过任意层级 `runtime/` 且漏扫符号链接。→ 已改为仅跳根级 `runtime/` 并安全跟踪 symlink 防环。
  5. `backlog.ts`：`whyHigherLayerFailed` 接受纯标点/零宽字符，`mistakeClass` 接受前后空白，`guard.path` 缺 `realpathSync` 校验，且 4 反引号外层围栏内假 `fix-evidence` 会遮蔽真实块；另首次实跑 `pnpm test` 发现 R4（`BUG-245..311`）的 `opened` 已是 `2026-12-23`。→ 已加 `BUG-001..311` 历史豁免、严格 Unicode 有效字符校验、`realpathSync` 越界拦截与外层围栏剥离；`shared-markdown.ts` 15 项对抗用例 `no verified findings`。
- **修复后验证命令：** `pnpm typecheck && node --test tests/checks/module-specifiers.test.ts tests/checks/test-architecture.contract.test.ts tests/checks/code-invariants.contract.test.ts tests/checks/bug-circuit-breaker.contract.test.ts && pnpm backlog:verify && pnpm notes:verify` → exit 0（26/26 pass）。
- **未覆盖：** Wave 2–4 尚未开始；`code-invariants.ts` 存量债务将在 Wave 2 随 L1 重切继续压降；本轮未做 `git commit`/`git push`。

## 关闭条件

全部 7 条验收标准为 `pass`；Agent Note 已落盘且 `去向` 改为 live Markdown 链接；`pnpm check:full` 与最终 `pnpm check` exit 0 且 `current-verification.json` 匹配最新 digest；`## 反例走查` 覆盖各波次并由非实现者执行；本卡与调研题按归档流程迁移并同步索引与 `ROADMAP.md`。
