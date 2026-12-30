# 端到端旅程与历史坑位图（Feature Map）

> 把 7 条核心用户旅程的入口、前置条件、确定性契约测试、隔离运行态探针、历史高频坑位与未验证边界收成一张速查表。改任意旅程前先查本表 Gotchas，并按对应证据面验证；实时计数见 `docs/verification/current-verification.json` 与 `checks/gate-negative.ts`（不手抄静态总数）。

## 1. 核心旅程矩阵

| 旅程 | 核心入口（源码） | 确定性测试（L2/L3） | 运行态探针（真实 DSH/Chrome） | 历史高频坑位（Gotchas） |
|---|---|---|---|---|
| **J1 · 冷启动 / 演示隔离 / 独立外壳** | `src/host/index.ts`, `src/host/entry-bootstrap.ts`, `tools/harness/harness.patch.yml`, `tools/harness/harness.ts` | `tests/host/same-origin-entry.host.test.ts`, `tests/tools/harness-shell-fusion.tooling.test.ts`, `tests/tools/harness-doctor.tooling.test.ts` | `pnpm probe:harness`, `pnpm probe:page`, `pnpm probe:page:states`, `pnpm probe:v2` | ① 跨站点击带 token URL 触发 DSH 403 fence（由 `entry-bootstrap.ts` meta-refresh 解决，禁放宽 fence）；② 空目录冷启动不得泄漏 demo 数据或伪装成错误；③ `shared` 模式禁止注册 `deals-config-hub` 等独立壳 slot。 |
| **J2 · 三问首页与同日漂移刷新** | `src/engine/home.ts`, `src/engine/overview.ts`, `src/engine/health.ts`, `src/engine/quote.ts`, `src/engine/ledger/workspace.ts`, `src/client/session-store/index.ts`, `src/client/session-fusion.ts` | `tests/tools/cross-exit-oracle.contract.test.ts`, `tests/client/session-fusion.client.test.ts`, `tests/engine/l1-architecture-guards.contract.test.ts` | `pnpm probe:page`, `pnpm probe:ledger-refresh`, `pnpm probe:v2` | ① `ledgerSignature` 必须含 `quarter` 与 `缓存/L0`+`L1`，防同日改表漏报漂移（`BUG-093`）；② 空消息错误/`AbortError`/畸形 JSON 绝不能卡死在 `loading`；③ 慢请求必须受 `snapshotEpoch` 拦阻（含 `setSnapshot*` 直接写入）。 |
| **J3 · 会话融合与 6+1 形态决策画布** | `src/engine/deal-economics-core.ts`, `src/engine/deal-canvas-core.ts`, `src/engine/session-matter-core.ts`, `src/client/deal-canvas-view.ts` | `tests/engine/deal-economics-invariants.contract.test.ts`, `tests/engine/boundary-integrity.contract.test.ts`, `tests/client/deal-canvas.client.test.ts`, `tests/tools/deal-analyze.tooling.test.ts` | `pnpm probe:dsh-contract`, `pnpm probe:v2` | ① 禁止不可枚举隐藏属性（`BUG-092`，真 DSH `snapshotJsonValue` 会拒）；② 7 单型必过 `finalizeDealEvaluation()`（`能接` 必 0 条款、cashflow 终点=净利、breakdown 守恒、大额融资解析种子收敛）；③ 滑块 `[min,max]` 必经 `resolveCanvasLeverRange()`，防浏览器静默钳制（`BUG-272`）。 |
| **J4 · 原文与会话级证据抽屉** | `src/engine/ledger/{evidence,io}.ts`, `src/engine/session-evidence.ts`, `src/engine/safe-path.ts`, `src/host/index.ts` | `tests/tools/evidence-route-verified.contract.test.ts`, `tests/tools/cross-exit-oracle.contract.test.ts`, `tests/engine/l1-architecture-guards.contract.test.ts` | `pnpm probe:page`, `pnpm probe:v2` | ① 路径须先词法 containment 再对原始 `link/..` 做 `realpathIfExists`（防 `BUG-063` 逃逸）；② 会话级证据用两级 `Map`（`session\0<canonicalDataDir>` → `evidenceId`），防 `\0` 注入碰撞与别名失配；③ `?scope=session` 缺失须返回 `SESSION_EVIDENCE_EXPIRED`，不可用快照副本洗白 `verified:false` 摘录。 |
| **J5 · 混合/纯云端账本与托管连接器中心** | `src/engine/connector-mapping.ts`, `src/engine/connectors/index.ts`, `src/engine/remote-cache-core.ts`, `src/engine/remote-cache.ts`, `src/engine/guard-policy.ts`, `src/host/connector-{runtime,routes}.ts`, `src/tools/connector-guard-hooks.ts`, `src/client/{connector-host-api,connector-model,config-bay-view}.ts`, `tools/mock-mcp/server.ts`, `tools/deals/export-overlay.ts` | `tests/engine/connector-mapping.contract.test.ts`, `tests/engine/connector-sync-and-store.contract.test.ts`, `tests/engine/hybrid-ledger-all-exits.contract.test.ts`, `tests/engine/guard-policy-mvp-plus.contract.test.ts`, `tests/host/connector-runtime-and-routes.host.test.ts`, `tests/tools/connector-live-guards.tooling.test.ts`, `tests/tools/mock-mcp-sim.tooling.test.ts`, `tests/client/connector-mvp-plus-ui.client.test.ts` | `pnpm probe:overlay`, `pnpm probe:connector`（opt-in，不在 `check:full`；手工演练 `pnpm mcp:sim` + [MCP-SIMULATOR-PLAYBOOK](../operations/MCP-SIMULATOR-PLAYBOOK.md)） | ① 全部 L0 域金额校验须单源复用 `connector-mapping.ts`（`classifyAmountHeader`/`classifyRawAmountConflict`/`parseDecimalToScaledBigInt`，`quotes.dayRate` 锁元），禁造影子正则；② Host 探针强制 `redirect: 'error'` 与 4 MiB 流式截断、`creds.resolve()` 认证，单事务撤销同步清理 `session-scopes.json` 与内存态；③ `deals-tools` 四层活体防线（动态 `restrict` 防重入 + 0 字节指令剥离 + 32 KiB 包裹 + Rug-Pull 整服熔断）；④ 切换 `管家设置` 视角/页签或刷新即时重拉 `/deals-butler/connector-runtime` 显示隔离横幅。 |
| **J6 · 定时任务与隔离打包分发** | `probes/dsh/schedule-smoke.ts`, `tools/build/build-plugin.ts`, `tools/build/build-dist.ts`, `tools/test/run-tests.ts`, `probes/dsh/dist-smoke.ts` | `tests/tools/toolchain-anti-fake-green.tooling.test.ts`, `tests/tools/test-runner-budget.tooling.test.ts`, `tests/tools/tool-guard-regressions.tooling.test.ts`, `tests/probes/cleanup-evidence-survival.unit.test.ts` | `pnpm probe:schedule`, `pnpm probe:dist`, `pnpm harness:doctor` | ① `run-tests.ts` 禁混入 `skip`/`todo`（防假绿）；② `build-plugin.ts` 禁 `lib/` 符号链接并校验 `factory(require) {` 与 `vm.Script` 语法；③ `build-dist.ts` 校验 TGZ 必需入口且封杀 `AGENTS.md`；④ 截图证据不得放在待清理 scratch 目录内（`assertEvidenceSurvivedCleanup`）。 |
| **J7 · v2 多角色联审、后台工作室与 V8/V9/V10 旅程** | `src/engine/workflow/{contract,waves,gates,override,runtime,schema,runner}.ts`, `src/engine/policy/{index,loader,store}.ts`, `src/engine/archetype-override-store.ts`, `src/client/archetype-hub-view.ts`, `probes/e2e/` | `tests/engine/policy-effective-seam.contract.test.ts`, `tests/engine/workflow-seam.contract.test.ts`, `tests/engine/workflow-gate-core.contract.test.ts`, `tests/engine/workflow-execution-invariants.contract.test.ts`, `tests/tools/multi-role-workflow-runner.tooling.test.ts`, `tests/client/archetype-studio.client.test.ts` | `pnpm wf:check`, `pnpm e2e:charters`, `pnpm e2e:run`, `pnpm probe:v2` | ① 全部 6 个 v2 副角色收据必接入确定性算账，降级输出必剥离 `true` 标志防下游误读；② 后台 `定制叠加/` 保存走 owner-only 同源 POST + 原子落盘 + `schemaVersion: 1`，严禁开放给 LLM 工具；③ 浏览器 E2E 断言禁止空条件假通过，Chrome 子进程必走 `stopProcessTree`。 |

## 2. 运行前前提条件

- Node.js 24.x、pnpm 11.x、`pnpm install` 完成；全局/本地安装 `@deepseek-ai/dsh` 版本与 `docs/verification/current-verification.json` 一致。
- 浏览器探针（`probe:page*` / `probe:v2` / `probe:ledger-refresh` / `e2e:run`）需要本机可用 Chrome/Chromium；所有运行态探针仅使用隔离 `DSH_HOME`，不触碰 `~/.dsh`。
- 在线模型行为评测（`pnpm probe:behavior-eval:live`）需要显式模型凭据与 `--inherit-default-model`；无凭据环境只能跑离线判分器与协议自检（`probe:behavior-eval --self-check` / `probe:behavior-eval:compare`）。

## 3. 常用排障顺序

1. 只读诊断：`pnpm harness:doctor`（零写入、不碰 `~/.dsh`）。
2. 工具参数/输出异常：`pnpm probe:dsh-contract`（加载真实 `@deepseek-ai/dsh-tools` 与 `dsh-util-values`）。
3. 跨出口数字/状态打架：`node --test tests/tools/cross-exit-oracle.contract.test.ts`。
4. v2 多角色契约异常：`pnpm wf:check` 与 `pnpm wf:dry-run <workflowId>`。
5. 吞吐与退化：`pnpm bench --json`（explain-the-number 多轮中位/IQR 报告）。
6. 门禁本身失灵：`pnpm gate:negative`（全量变异负控，实时用例清单见 `checks/gate-negative.ts`）。

## 4. 明确未覆盖边界

- Headless Chrome 探针验证页面可开、DOM 契约与零报错，**不证明**视觉审美、排版可读性或真实老板业务满意度。
- 离线行为评测自检验证判分器与盲评协议，**不证明**真实在线模型在多轮对话中的实际合规率（真模型证据见 `docs/verification/behavior-eval-current.json`）。
- 仓库内夹具均为合成演示数据，真实企业经营数据表的质量与合规需在部署前按 `docs/verification/VERIFICATION.md` 现场核对。
