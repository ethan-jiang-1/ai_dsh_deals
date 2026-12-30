# AGENTS.md — 确定性引擎

`src/engine/` 是零外部依赖的确定性计算内核：数据解析、整数分/基点算账、M1/M2/M5、单型与多角色工作流契约、证据校验与原文读取、周快照、首页 view-model。不读 DSH、不调模型、不写业务数据；模块清单与单一 owner 映射见 [ARCHITECTURE.md](../../../../docs/design/ARCHITECTURE.md#同一事实一个-owner)，数据与阈值合同见 [DATA-CONTRACT.md](../../../../docs/design/DATA-CONTRACT.md)，AST 与模块边界门禁见 [RULE-ENFORCER-MAP.md](../../../../docs/verification/RULE-ENFORCER-MAP.md)。

## 规则

- 金额用整数分、比例用基点；不要引入浮点金额/比例；舍入只在明确规则处发生。
- 数字/风险/报价的判断只能来自这里的确定性代码；不要让模型心算或把估算写进结论。
- 缺文件、缺列、解析失败、原文摘录找不到：返回未知/跳过/待核实，不要补默认值或静默忽略。
- xlsx 只用 Node 内置 ZIP/XML 读取缓存值，不求值；不支持特性（合并单元格、隐藏行列、加密、ZIP64、1904 日期、公式无缓存等）须整表跳过并带原因，不静默回退 CSV。
- 证据只有在原文摘录校验通过后才能标「已发现」；校验目录逃逸、符号链接和自引用；中间表/快照不能当原文证据。
- `RISK_DEFINITIONS` 是风险类别唯一登记表；上限与工具说明由此自动派生，不手写第二份数字。
- 同一事实只有一个 owner：算账、蓝图合并、工作流双门禁与眼前生意盘均在唯一内核 helper 内推导，外层不得复制第二套状态机；新出口加跨出口等价断言。
- 严守单向分层与浏览器安全：禁止从 `tools/`、`host/`、`client/` 导入，禁止 `export *` Barrel 与循环依赖（`checks/rules/module-boundaries.ts`）；被 `client/` 运行时引入及浏览器安全深模块入口（`policy/index.ts`、`workflow/{contract,waves,gates,override,runtime,schema}.ts`、`ledger/contract.ts`、`remote-cache-core.ts`、`deal-clause-text.ts`）均不得传递引入 `node:*`。
- **深模块 DAG 契约（Wave 3–4 + 连接器 MVP+）**：`policy/` 对外暴露 `index.ts`（浏览器安全，统一 `EffectivePolicy`、禁双标志 `respectInputThresholds`、`runMoqStressSweep` 默认 `company-policy-wins`）、`loader.ts`（Node 只读）与 `store.ts`（Node 原子写 `mutateCompanyOverlay`）；`workflow/` 对外暴露 `contract.ts`（纯叶，严禁导入 `policy/` 防 type-only 环）、`{waves,gates,override,runtime,schema}.ts`（浏览器安全子入口，与 `runner.ts` 共享单轨 `preflightWorkflowExecution` + `partitionWaveSteps`）与 `runner.ts`（Node 执行器，注入 `SubagentRunnerPort`）；`ledger/` 对外暴露 `contract.ts`（浏览器安全，含 `EvidenceLocator` 判别联合与不动点 `while (grew)` 版 `relatedEntityIds`）、`context.ts`/`evidence.ts`/`io.ts`（Node 底层读表与证据子入口，严禁导入 `l1.ts`/`snapshot.ts`/`remote-cache.ts`）与 `workspace.ts`（Node 聚合入口 `loadWorkspaceLedger`/`computeLedgerSignature`），保留 `BUG-523` 口径 B；`remote-cache-core.ts` 是零依赖浏览器安全叶模块（打破 `ledger/ <-> remote-cache.ts` 环依赖，含 SSRF 尾随点与十六进制 IPv4 映射 IPv6 校验）；`connectors/` 深模块（单公开入口 `connectors/index.ts`，不撑破 `ledger/` 导出基线）负责托管配置持久化、`.history/` 单事务回滚、两阶段受控同步与 9 出口混合合并，金额校验必须单源复用 `connector-mapping.ts`（`classifyAmountHeader`/`classifyRawAmountConflict`/`parseDecimalToScaledBigInt`，禁造影子正则）。共享纯文本格式化（`deal-clause-text.ts`）与结构化消息码（`i18n-codes.ts`）驻留 `engine/`。
- **结构化 i18n 与投影转发（Wave 4）**：引擎新增文案/原因/定位同步输出 `{ code, params }`、`*Code`、`locatorMeta` 与 `sourceCode`（`tableFieldCodeFromHeader` 优先于 `canonicalField` 防 `商机ID` 退回 `'id'`）；任何中间映射（如 `home.ts` `normalizeHealthForBoard`）必须转发 `sourceCode`/`locatorMeta`/`structuredFields`/`origin`/`sourceType`；`validateEvidenceLocator` 须先判 `typeof rec.file === 'string'` 再做词法校验。
- 私有 `lib/` 文件按高内聚拆分（软目标 ≤600 行，Rule 10 硬顶 800 行）；跨测试文件只准导入域根公开入口（Rule 9）。
- 改规则/阈值/口径时同步 `DATA-CONTRACT.md`、`EVIDENCE.md`、`docs/GLOSSARY.md`、`deals-workspace/生意管家/规则.json`、`presets/deals/skills/deals-health-triage/SKILL.md` 与测试。
- 改表格字段/解析时同步 `table-specs.ts`、`ledger/{contract,context,evidence,io,workspace}.ts`、`DATA-CONTRACT.md`、`EVIDENCE.md`、`deals-workspace/`、`tests/engine/` 与 `deals-data-contract/SKILL.md`。

## 测试

- 测试在 `tests/engine/`；改行为先补失败样例/邻接变体/负控，再修实现。
- 只测确定性行为，不把测试通过当作 DSH 安装/模型/页面已验证。
- 跑 `pnpm test`；改首页 view-model 时也跑 `pnpm test` 里的 client 测试。
