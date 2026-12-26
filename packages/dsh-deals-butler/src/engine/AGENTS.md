# AGENTS.md — 确定性引擎

`src/engine/` 是纯 Node ESM 模块：CSV 与受限 xlsx 解析、整数分/基点算账、M1/M2/M5、证据校验与原文读取、周快照、首页 view-model。没有外部依赖，不读 DSH、不调模型、不写业务数据。

## 规则

- 金额用整数分、比例用基点；不要引入浮点金额/比例；舍入只在明确规则处发生。
- 数字/风险/报价的判断只能来自这里的确定性代码；不要让模型心算或把估算写进结论。
- 缺文件、缺列、解析失败、原文摘录找不到：返回未知/跳过/待核实，不要补默认值或静默忽略。
- xlsx 只用 Node 内置 ZIP/XML 读取；支持矩阵在 DATA-CONTRACT。只读缓存值，不求值；合并单元格、隐藏行列、加密、ZIP64、1904 日期系统、公式无缓存等要整表跳过并带原因，不静默回退 CSV。
- 证据只有在原文摘录校验通过后才能标「已发现」；校验目录逃逸、符号链接和自引用；中间表/快照不能当原文证据。
- `RISK_DEFINITIONS` 是风险类别登记表；`healthRiskMinRisks` 上限随登记表数量推导，不要手写另一个数字。`deals_health` 工具说明由它自动派生。
- `evaluateDealEconomics(input, patch, overlay)`（`deal-economics-core.ts`）是全部 7 个单型默认与 Layer 1 蓝图叠加（4 条警戒线、闭集 `costAdjusters`、`customClauses`、`disabledClauseIds` 与 `composite.childOverlays`）的唯一算账与判单入口；`declarative-eval.ts` 只做阈值水合、`resolveArchetypeIdAlias`（兼容 `01`/`01-fixed-delivery`/`fixed-delivery` 零影子归一化）与 `extractBlueprintOverlay`，不得在外层复制第二套 verdict 状态机。`blueprint-loader.ts` 负责 Layer 0 + Layer 1 + Layer 2 合并（仅实际偏离 `defaultThresholds` 的键标 `company-config`；Layer 1 硬拒 `.md`/`.js`/`.ts`/`.ptc.ts`/符号链接，并忽略 `.history/`）；`archetype-override-store.ts` 是后台老板专属 `定制叠加/` 保存与 `.history/`（最多 10 份）回退/恢复的唯一写入口（复用真实校验器、逐级拒软链、禁放宽 `invariant`、AI 工具绝不调用）；`archetype-registry.ts` 管理可信 Layer 2 伴生扩展（含 v2 多角色工作流与 `workflowOverrides`）并用 `assertValidEvaluationResult()` 校验自定义纯 BigInt 算子；`workflow-gate-core.ts` 提供零依赖浏览器安全的全 6 类生意 v2 多角色 DAG 拓扑分层、DSH 子集 JSON Schema 校验、Entry/Exit Gate、`invariant`/`policy` 单调覆盖、真实翻锁 `flippedLocks[]`、4 个闭集 `hostOperators`（未显式传阈值时消费 Layer 1 叠加）与零模型预演；`workflow-audit-core.ts` 是浏览器安全联审契约（零 `node:*`、零 `zod`、`WorkflowAuditMetaV2` 兼容 v1、`dealsAudit` fold 与 `subagentCatalog` 时间戳匹配）；`action-card-contract.ts` 提供零 `zod` 确认卡契约。`01-fixed-delivery` 叠加同步喂入 `quote.ts`。
- `deal-board.ts` 是 V8.2/V9 眼前生意盘 `snapshot.dealBoard` 的唯一 owner（纯 BigInt/整数分、零 `node:fs`、零 `any`、零缺失金额强转 `0`），跨季全量归并商机/报价/合同/回款/历史（含 `actualMarginBps` 与可选扩展列）及 `l1.ts` `contractId` 合同级原文证据，对同坐标表行证据规范去重（并与 `home.ts` `crossBrief.priorityAlerts` 对齐），`calmLead` / `cashTimeline` / `unscheduledCents` 均由此确定性产出；`ledger-signature.ts` 同步纳入本地 `原始资料/L1/`。
- 同一事实只有一个 owner（见 `docs/design/ARCHITECTURE.md` 的「同一事实一个 owner」）：复用 helper，不在写路径/工具/UI 另算一遍；新出口加跨出口等价断言。
- 改规则/阈值/口径时同步：`docs/design/DATA-CONTRACT.md`、`docs/design/EVIDENCE.md`、`docs/GLOSSARY.md`、`deals-workspace/生意管家/规则.json`、`presets/deals/skills/deals-health-triage/SKILL.md`、相关 tests。
- 表格字段/解析改动同步：`table-specs.ts`、`data.ts`、`records.ts`、`docs/design/DATA-CONTRACT.md`、`docs/design/EVIDENCE.md`、`deals-workspace/`、`tests/engine/`、`presets/deals/skills/deals-data-contract/SKILL.md`。

## 测试

- 测试在 `tests/engine/`；改行为先补失败样例/邻接变体/负控，再修实现。
- 只测确定性行为，不把测试通过当作 DSH 安装/模型/页面已验证。
- 跑 `pnpm test`；改首页 view-model 时也跑 `pnpm test` 里的 client 测试。
