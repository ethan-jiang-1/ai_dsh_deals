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
- 严守单向分层与浏览器安全：禁止从 `tools/`、`host/`、`client/` 导入，禁止 `export *` Barrel 与循环依赖（`checks/rules/module-boundaries.ts`）；被 `client/` 运行时引入的 `*-core.ts` / `workflow-contract.ts` 不得引入 `node:*`。
- 改规则/阈值/口径时同步 `DATA-CONTRACT.md`、`EVIDENCE.md`、`docs/GLOSSARY.md`、`deals-workspace/生意管家/规则.json`、`presets/deals/skills/deals-health-triage/SKILL.md` 与测试。
- 改表格字段/解析时同步 `table-specs.ts`、`data.ts`、`records.ts`、`DATA-CONTRACT.md`、`EVIDENCE.md`、`deals-workspace/`、`tests/engine/` 与 `deals-data-contract/SKILL.md`。

## 测试

- 测试在 `tests/engine/`；改行为先补失败样例/邻接变体/负控，再修实现。
- 只测确定性行为，不把测试通过当作 DSH 安装/模型/页面已验证。
- 跑 `pnpm test`；改首页 view-model 时也跑 `pnpm test` 里的 client 测试。
