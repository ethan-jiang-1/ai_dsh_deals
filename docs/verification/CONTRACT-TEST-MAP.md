# 合同—测试追踪账

本表把核心合同的规范句子钉到机器证据。每行是一个可证伪的条款：合同 anchor → 必须成立的行为 → 断言/复跑；不能证明的写「未覆盖 + 原因」，不拿 mock 单测代替。

`verify` 检查：每行有可解析的合同 anchor（链接到四份合同之一的具体标题）、有断言/命令或未覆盖原因、条款 ID 唯一，四份合同均被覆盖，且合同正文的 SHA-256 与本文件末尾的「合同指纹」一致。改合同必须同改本表并重算指纹；它只证明账的形状，不证明断言语义足够——语义仍由评审与独立反例走查负责。

## 条款账

| 条款 | 合同 anchor | 必须成立的行为 / 状态 | 断言 / 复跑 | 未覆盖原因 |
|---|---|---|---|---|
| DC-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | Host、工具与 `DEALS_DATA_DIR` 的优先级与 basename 共享一致 | [tooling.test.ts](../../tests/tools/tooling.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts) | — |
| DC-02 | [值的写法](../design/DATA-CONTRACT.md#值的写法) · [M1 生意总览](../design/DATA-CONTRACT.md#m1-生意总览) | 整数分/基点、半进舍入、溢出、回款明细与通用 `crossBrief` 联动不静默改口径 | [money.test.ts](../../tests/engine/money.test.ts)、[overview.test.ts](../../tests/engine/overview.test.ts)、[home.test.ts](../../tests/engine/home.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts) | — |
| DC-03 | [同名 .xlsx 工作簿](../design/DATA-CONTRACT.md#同名-xlsx-工作簿) | 支持矩阵；不支持的工作簿整表跳过并说明原因；xlsx 优先于 CSV | [xlsx.test.ts](../../tests/engine/xlsx.test.ts) | — |
| DC-04 | [L1 本地只读导出](../design/DATA-CONTRACT.md#l1-本地只读导出) · [混合账本映射、显式别名与双平面封顶](../design/DATA-CONTRACT.md#混合账本映射显式别名与双平面封顶) | 关键词规则、段落定位、不能归属/无日期的跳过；原文文字只是证据数据；`数据源映射.json` 10,000× 单位守卫与外币排除、严格单命中 `实体别名`、不覆盖不平均冲突仲裁、SWR 离线隔离与 fail-closed L1 30天/5段/2 MiB 封顶 | [l1.test.ts](../../tests/engine/l1.test.ts)、[connector-mapping.contract.test.ts](../../tests/engine/connector-mapping.contract.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts) | — |
| DC-05 | [重复 ID、规则警告与异常隔离](../design/DATA-CONTRACT.md#重复-id规则警告与异常隔离) | 重复 ID 首行胜出并进 unknown；规则越界警告；坏行隔离 | [hardening.test.ts](../../tests/engine/hardening.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts) | — |
| DC-06 | [周快照](../design/DATA-CONTRACT.md#周快照-快照yyyy-mm-ddjson) | 只写 `<dataDir>/快照/`；同日不覆盖；同一天快照不是前一周基线 | [snapshot.test.ts](../../tests/engine/snapshot.test.ts) | — |
| DC-07 | [M5 报价算账](../design/DATA-CONTRACT.md#m5-报价算账) | 四类成本、真实毛利、底线/目标价、无解降级与敏感性 | [quote.test.ts](../../tests/engine/quote.test.ts)、[quote-core.contract.test.ts](../../tests/engine/quote-core.contract.test.ts) | — |
| EV-01 | [原文摘录怎么校验](../design/EVIDENCE.md#原文摘录怎么校验) · [打开原文](../design/EVIDENCE.md#打开原文) | 摘录字面校对、来源目录 allowlist、符号链接/大小 containment；按 evidenceId 开原文（与 `presentationMeta` 同源，含 `ledgerSignature`、`anchor*` 与有界 `compareRows`）；右栏证据标签支持可选远端来源头、外部非信任提醒与双页签 | [hardening.test.ts](../../tests/engine/hardening.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts)、[toolview-contract.contract.test.ts](../../tests/tools/toolview-contract.contract.test.ts)、[presentation-meta-fusion.contract.test.ts](../../tests/tools/presentation-meta-fusion.contract.test.ts)、[v2-session-toolview.client.test.ts](../../tests/client/v2-session-toolview.client.test.ts)、[executive-cockpit-seams.client.test.ts](../../tests/client/executive-cockpit-seams.client.test.ts) | — |
| EV-02 | [置信度三级](../design/EVIDENCE.md#置信度三级) · [风险的证据规则](../design/EVIDENCE.md#风险的证据规则) | 无 verified 原文只能待核实；缺表/缺字段不能显示健康 | [health.test.ts](../../tests/engine/health.test.ts)、[home.test.ts](../../tests/engine/home.test.ts) | — |
| AR-01 | [DSH 原生维度全表](../design/ARCHITECTURE.md#dsh-原生维度全表) · [工具与 preset 的作用域](../design/ARCHITECTURE.md#工具与-preset-的作用域) | preset/patch 自包含；31 个官方 slot（含 Seam #1–#5、根 `shell.overlay` `deals-connector-overlay`、`dealsMatter` 零依赖投影、独立壳动态 `conversation.input.permission` 只读锁及可选 `resources`/`inputTriggers`/`shortcuts`/`contextMenus`）与 locale 重载不重复；独立壳与共享 profile `shellMode` 隔离；卸载撤掉 route/slot | [route-lifecycle.host.test.ts](../../tests/host/route-lifecycle.host.test.ts)、[session-projection.host.test.ts](../../tests/host/session-projection.host.test.ts)、[client-module.test.ts](../../tests/client/client-module.test.ts)、[session-fusion.client.test.ts](../../tests/client/session-fusion.client.test.ts)、[executive-cockpit-seams.client.test.ts](../../tests/client/executive-cockpit-seams.client.test.ts)、[connector-intake-and-config-bay.client.test.ts](../../tests/client/connector-intake-and-config-bay.client.test.ts)、[harness-shell-fusion.tooling.test.ts](../../tests/tools/harness-shell-fusion.tooling.test.ts)、[overlay-dump-smoke.ts](../../probes/overlay-dump-smoke.ts)、[module-specifiers.test.ts](../../tests/checks/module-specifiers.test.ts) | — |
| AR-02 | [四条不可换的边界](../design/ARCHITECTURE.md#四条不可换的边界) · [工具与 preset 的作用域](../design/ARCHITECTURE.md#工具与-preset-的作用域) | 通用 read/glob/grep 只能在当前会话工作区；`ctx.tools.restrict` + `ctx.tools.guard` 双层默认拒绝未授权继承工具与外部 MCP（含 +20 副作用动词、`add`、前缀与紧凑形式、`load_tools` 原子校验、fail-closed `toolCatalogHashes`/`exec.definition`、`sessionConnectorScopes` 默认拒绝、目录/文件符号链接约束热策略、CJK/全角/`github_pat_` 明文密钥拦截、闭集 `AI_CONFIG_CONCIERGE_ALLOWLIST` 与默认 `dsh-mcp-client` `maxInstructionBytes: 1`）；证据路径校验 | [read-boundary.tooling.test.ts](../../tests/tools/read-boundary.tooling.test.ts)、[mcp-readonly-guard.tooling.test.ts](../../tests/tools/mcp-readonly-guard.tooling.test.ts)、[dual-guard-and-overlay-cli.tooling.test.ts](../../tests/tools/dual-guard-and-overlay-cli.tooling.test.ts)、[overlay-dump-smoke.ts](../../probes/overlay-dump-smoke.ts)、[hardening.test.ts](../../tests/engine/hardening.test.ts) | — |
| OP-01 | [安装到 DSH](../operations/OPERATIONS.md#安装到-dsh) | 隔离 DSH_HOME / 专用 profile；真实 Loader 挂载 preset、工具、skills；拒绝 shipped profile；给用户启动只出 URL、不自动 `--open`；启动 URL 的聊天点击经 same-origin bootstrap 到首屏（不再被 DSH Host/Origin fence 403） | [harness.test.ts](../../tests/tools/harness.test.ts)、[harness-smoke.ts](../../probes/harness-smoke.ts)、[page-diagnostics.unit.test.ts](../../tests/probes/page-diagnostics.unit.test.ts)、[firefox-link-access.ts](../../probes/firefox-link-access.ts)、[link-access-diagnostics.unit.test.ts](../../tests/probes/link-access-diagnostics.unit.test.ts)、[same-origin-entry.host.test.ts](../../tests/host/same-origin-entry.host.test.ts) | — |
| OP-02 | [首页三问](../operations/OPERATIONS.md#首页三问) | 空数据/缺商机/缺报价/首次失败/刷新变 stale/报价沙盒小数人天与无解脏输入/48h 临期警报/宿主主题与双语零漏网/窄屏防溢出/Seam #1–#5 护照与右栏伴读台/原生 Settings 直达/Layer 2–3 叠加层、21 项老板层零黑话门禁、WCAG 对比度、初始聚焦/Tab 环/Escape 归还与离线禁点 | [view-render.test.ts](../../tests/client/view-render.test.ts)、[v2-brief-sandbox.client.test.ts](../../tests/client/v2-brief-sandbox.client.test.ts)、[v2-seven-gaps-ui.client.test.ts](../../tests/client/v2-seven-gaps-ui.client.test.ts)、[executive-cockpit-seams.client.test.ts](../../tests/client/executive-cockpit-seams.client.test.ts)、[connector-intake-and-config-bay.client.test.ts](../../tests/client/connector-intake-and-config-bay.client.test.ts)、[page-smoke.ts](../../probes/page-smoke.ts)、[v2-page-e2e.ts](../../probes/v2-page-e2e.ts) | — |
| OP-03 | [每周节奏](../operations/OPERATIONS.md#每周节奏) | 仅在用户明确要求后创建；三条任务回同一会话并正确删除 | [weekly-rhythm.test.ts](../../tests/checks/weekly-rhythm.test.ts)、[schedule-smoke.ts](../../probes/schedule-smoke.ts) | 「用户未要求时不创建」是模型行为，keyless 测试不能证明；证据只覆盖约束文案与 Host schedule 服务 |
| OP-04 | [隐私、权限与边界](../operations/OPERATIONS.md#隐私权限与边界) | Host 路由 owner-only；数据目录共有默认；通用读取边界由 guard 固定 | [host-route.test.ts](../../tests/host/host-route.test.ts)、[read-boundary.tooling.test.ts](../../tests/tools/read-boundary.tooling.test.ts) | — |
| OP-05 | [卸载与回退](../operations/OPERATIONS.md#卸载与回退) | 卸载/重载后 route、locale、slot 不残留；数据目录与周快照不被删 | [route-lifecycle.host.test.ts](../../tests/host/route-lifecycle.host.test.ts)、[client-module.test.ts](../../tests/client/client-module.test.ts) | route/slot 生命周期有测试；数据目录与周快照不被删尚未有机器断言，属未覆盖 |
| AR-03 | [仓库与包结构](../design/ARCHITECTURE.md#仓库与包结构) | 当前验证 DSH 只有一个机器可读源；包清单、probe engines 与文档同步；source 打包先 build | [dsh-version.contract.test.ts](../../tests/checks/dsh-version.contract.test.ts)、[package-manifest.contract.test.ts](../../tests/checks/package-manifest.contract.test.ts) | — |
| AR-05 | [同一事实一个 owner](../design/ARCHITECTURE.md#同一事实一个-owner) | 同一事实只由一个 engine helper 推导；新出口复用或加跨出口等价断言（含 `ledgerSignature`、`dealsMatter` 与跨出口待办计数一致性） | [same-fact.contract.test.ts](../../tests/engine/same-fact.contract.test.ts)、[projection-coverage.contract.test.ts](../../tests/engine/projection-coverage.contract.test.ts)、[quote-core.contract.test.ts](../../tests/engine/quote-core.contract.test.ts)、[customization-ports.contract.test.ts](../../tests/engine/customization-ports.contract.test.ts)、[seven-gaps-core.contract.test.ts](../../tests/engine/seven-gaps-core.contract.test.ts)、[session-matter.contract.test.ts](../../tests/engine/session-matter.contract.test.ts)、[session-fusion.client.test.ts](../../tests/client/session-fusion.client.test.ts) | — |
| AR-04 | [模型与代码的分工](../design/ARCHITECTURE.md#模型与代码的分工) | 真实模型是否遵守 persona/skill 措辞、能否拒绝提示注入 | 未覆盖 | 只能由真实「生意管家」会话观察；keyless 测试不能证明模型行为 |
| OP-06 | [每天怎么用](../operations/OPERATIONS.md#每天怎么用) | 视觉/可用性、浅色/窄屏/键盘焦点 | 未覆盖 | 人工浏览器检查单；`probe:page` 只证明页面能打开并渲染 |
| DC-08 | [输入格式](../design/DATA-CONTRACT.md#输入格式) | 真实老板数据/工作簿、真实外部来源授权 | 未覆盖 | 当前夹具是合成的；真实数据未提供 |

## 边界输入台账

| 边界类 | 固定输入/状态 | 应有结果 | 证据 |
|---|---|---|---|
| 金额与舍入 | 负数、分隔符、半进舍入、超过安全整数 | 不静默丢精度；溢出进入 unknown，不崩 | [money.test.ts](../../tests/engine/money.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts)、[property-boundary-guards.contract.test.ts](../../tests/engine/property-boundary-guards.contract.test.ts) |
| 日期/季度 | 低位四位数年份、非法日期、季度边界 | 合法值不 500；非法值 400/unknown | [bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts) |
| CSV/xlsx 解析 | 前导空行、额外列、单表回退、隐藏/加密/ZIP64 | 保留真实表头与行号；不支持整表跳过并给原因 | [csv.test.ts](../../tests/engine/csv.test.ts)、[xlsx.test.ts](../../tests/engine/xlsx.test.ts)、[property-boundary-guards.contract.test.ts](../../tests/engine/property-boundary-guards.contract.test.ts) |
| 重复 ID / 坏行 | 重复商机、重复报价、非契约布尔、坏相关信号 | 首行胜出且进 unknown；坏行不让风险误降级 | [hardening.test.ts](../../tests/engine/hardening.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts) |
| 路径与来源 | `../`、绝对路径、工作区外符号链接、非 `原始资料/` 来源 | read/search/证据读取拒绝且说明原因 | [read-boundary.tooling.test.ts](../../tests/tools/read-boundary.tooling.test.ts)、[hardening.test.ts](../../tests/engine/hardening.test.ts) |
| 页面缺失/失败 | 空数据、缺商机表、缺报价表、首次加载失败、刷新 stale | 明确空态/错误/重试；不宣称健康或成功 | [view-render.test.ts](../../tests/client/view-render.test.ts)、[page-smoke.ts](../../probes/page-smoke.ts) |

## 尚未由 keyless 测试证明的表面

见条款账的 AR-04、OP-06、DC-08 行；原因写在最后一列。它们不能由 mock 单测替代：模型走真实 preset 会话，视觉走人工浏览器检查单，真实数据/来源授权等用户提供。

## 合同指纹

改合同必须同改条款账并重算指纹。`node checks/contract-map.ts --print-fingerprints` 打印当前值。

```json contract-map-fingerprints
{
  "docs/design/DATA-CONTRACT.md": "a7a418d95baa5e7b50d6b9013abe477469271754941df56d88ba138d2d89ff78",
  "docs/design/EVIDENCE.md": "f3d7126b4966f6eb2d5dce7a61a5fe78dae45b3db3ccc28198dbc48bd2030723",
  "docs/design/ARCHITECTURE.md": "32ec1ac047774e349cb9d4d16fc30ab6bbc6112131b75c73b560b8470d31f2c8",
  "docs/operations/OPERATIONS.md": "2035f63abac8b4e7c8cae2754b157370268c0268dd13d5569b0c63514607690a"
}
```
