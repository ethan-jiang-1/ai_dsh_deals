# 合同—测试追踪账

本表把核心合同的规范句子钉到机器证据。新增或修改核心规则时，同步本表；无法用 keyless 测试证明的表面写明“未覆盖”，并指向真实探针或人工验收，不拿 mock 单测代替。

| 规范文件 | 规范依据 | 必须成立的行为 / 状态 | 机器证据 |
|---|---|---|---|
| [DATA-CONTRACT.md](../design/DATA-CONTRACT.md) | `## 目录与读取面` | Host、工具与 `DEALS_DATA_DIR` 的优先级与 basename 共享一致 | [tooling.test.ts](../../tests/tools/tooling.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts) |
| [DATA-CONTRACT.md](../design/DATA-CONTRACT.md) | `### 值的写法`、`## M1 生意总览` | 整数分/基点、半进舍入、溢出与缺列降级不静默改口径 | [money.test.ts](../../tests/engine/money.test.ts)、[overview.test.ts](../../tests/engine/overview.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts) |
| [DATA-CONTRACT.md](../design/DATA-CONTRACT.md) | `### 同名 .xlsx 工作簿` | 支持矩阵；不支持的工作簿整表跳过并说明原因；xlsx 优先于 CSV | [xlsx.test.ts](../../tests/engine/xlsx.test.ts) |
| [DATA-CONTRACT.md](../design/DATA-CONTRACT.md) | `### L1 本地只读导出` | 关键词规则、段落定位、不能归属/无日期的跳过；原文文字只是证据数据 | [l1.test.ts](../../tests/engine/l1.test.ts) |
| [DATA-CONTRACT.md](../design/DATA-CONTRACT.md) | `## 重复 ID、规则警告与异常隔离` | 重复 ID 首行胜出并进 unknown；规则越界警告；坏行隔离 | [hardening.test.ts](../../tests/engine/hardening.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts) |
| [DATA-CONTRACT.md](../design/DATA-CONTRACT.md) | `## 周快照` | 只写 `<dataDir>/快照/`；同日不覆盖；同一天快照不是前一周基线 | [snapshot.test.ts](../../tests/engine/snapshot.test.ts) |
| [DATA-CONTRACT.md](../design/DATA-CONTRACT.md) | `## M5 报价算账` | 四类成本、真实毛利、底线/目标价、无解降级与敏感性 | [quote.test.ts](../../tests/engine/quote.test.ts) |
| [EVIDENCE.md](../design/EVIDENCE.md) | `## 原文摘录怎么校验`、`## 打开原文` | 摘录字面校对、来源目录 allowlist、符号链接/大小 containment；按 evidenceId 开原文 | [hardening.test.ts](../../tests/engine/hardening.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts) |
| [EVIDENCE.md](../design/EVIDENCE.md) | `## 置信度三级`、`## 风险的证据规则` | 无 verified 原文只能待核实；缺表/缺字段不能显示健康 | [health.test.ts](../../tests/engine/health.test.ts)、[home.test.ts](../../tests/engine/home.test.ts) |
| [ARCHITECTURE.md](../design/ARCHITECTURE.md) | `## DSH 原生维度全表`、`## 工具与 preset 的作用域` | preset/patch 自包含；slot 和 locale 重载不重复；卸载撤掉 route/slot | [route-lifecycle.host.test.ts](../../tests/host/route-lifecycle.host.test.ts)、[client-module.test.ts](../../tests/client/client-module.test.ts)、[module-specifiers.test.ts](../../tests/checks/module-specifiers.test.ts) |
| [ARCHITECTURE.md](../design/ARCHITECTURE.md) | `## 四条不可换的边界`、`## 工具与 preset 的作用域` | 通用 read/glob/grep 只能在当前会话工作区；写工具被拒；证据路径校验 | [read-boundary.tooling.test.ts](../../tests/tools/read-boundary.tooling.test.ts)、[hardening.test.ts](../../tests/engine/hardening.test.ts) |
| [OPERATIONS.md](../operations/OPERATIONS.md) | `## 安装到 DSH` | 隔离 DSH_HOME / 专用 profile；真实 Loader 挂载 preset、工具、skills；拒绝 shipped profile | [harness.test.ts](../../tests/tools/harness.test.ts)、[harness-smoke.ts](../../probes/harness-smoke.ts) |
| [OPERATIONS.md](../operations/OPERATIONS.md) | `### 首页三问` | 空数据/缺商机/缺报价/首次失败/刷新变 stale 的首屏状态不冒充健康或成功 | [view-render.test.ts](../../tests/client/view-render.test.ts)、[page-smoke.ts](../../probes/page-smoke.ts) |
| [OPERATIONS.md](../operations/OPERATIONS.md) | `## 每周节奏` | 仅在用户明确要求后创建；三条任务回同一会话并正确删除 | [weekly-rhythm.test.ts](../../tests/checks/weekly-rhythm.test.ts)、[schedule-smoke.ts](../../probes/schedule-smoke.ts) |
| [OPERATIONS.md](../operations/OPERATIONS.md) | `## 隐私、权限与边界` | Host 路由 owner-only；数据目录共有默认；通用读取边界由 guard 固定 | [host-route.test.ts](../../tests/host/host-route.test.ts)、[read-boundary.tooling.test.ts](../../tests/tools/read-boundary.tooling.test.ts) |
| [OPERATIONS.md](../operations/OPERATIONS.md) | `## 卸载与回退` | 卸载/重载后 route、locale、slot 不残留；数据目录与周快照不被删 | [route-lifecycle.host.test.ts](../../tests/host/route-lifecycle.host.test.ts)、[client-module.test.ts](../../tests/client/client-module.test.ts) |
| [ARCHITECTURE.md](../design/ARCHITECTURE.md) | `## 仓库与包结构` | 当前验证 DSH 只有一个机器可读源；包清单、probe engines 与文档同步；source 打包先 build | [dsh-version.contract.test.ts](../../tests/checks/dsh-version.contract.test.ts)、[package-manifest.contract.test.ts](../../tests/checks/package-manifest.contract.test.ts) |

## 边界输入台账

| 边界类 | 固定输入/状态 | 应有结果 | 证据 |
|---|---|---|---|
| 金额与舍入 | 负数、分隔符、半进舍入、超过安全整数 | 不静默丢精度；溢出进入 unknown，不崩 | [money.test.ts](../../tests/engine/money.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts) |
| 日期/季度 | 低位四位数年份、非法日期、季度边界 | 合法值不 500；非法值 400/unknown | [bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts) |
| CSV/xlsx 解析 | 前导空行、额外列、单表回退、隐藏/加密/ZIP64 | 保留真实表头与行号；不支持整表跳过并给原因 | [csv.test.ts](../../tests/engine/csv.test.ts)、[xlsx.test.ts](../../tests/engine/xlsx.test.ts) |
| 重复 ID / 坏行 | 重复商机、重复报价、非契约布尔、坏相关信号 | 首行胜出且进 unknown；坏行不让风险误降级 | [hardening.test.ts](../../tests/engine/hardening.test.ts)、[bugfix.contract.test.ts](../../tests/engine/bugfix.contract.test.ts) |
| 路径与来源 | `../`、绝对路径、工作区外符号链接、非 `原始资料/` 来源 | read/search/证据读取拒绝且说明原因 | [read-boundary.tooling.test.ts](../../tests/tools/read-boundary.tooling.test.ts)、[hardening.test.ts](../../tests/engine/hardening.test.ts) |
| 页面缺失/失败 | 空数据、缺商机表、缺报价表、首次加载失败、刷新 stale | 明确空态/错误/重试；不宣称健康或成功 | [view-render.test.ts](../../tests/client/view-render.test.ts)、[page-smoke.ts](../../probes/page-smoke.ts) |

## 尚未由 keyless 测试证明的表面

- 真实模型是否遵守 persona/skill 措辞、能否拒绝提示注入：仍由真实“生意管家”会话观察；本表只固定确定性工具和页面契约。
- 视觉/可用性、浅色/窄屏/键盘焦点：按 [VERIFICATION.md](VERIFICATION.md#首页浏览器检查单) 的人工检查单验收，`probe:page` 只证明页面能打开并渲染。
- 真实老板数据/工作簿、真实外部来源授权：当前夹具是合成的；未验证，不把本表的 green 当成真实业务验收。
