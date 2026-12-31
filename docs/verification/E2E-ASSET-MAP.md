# 端到端探针资产台账（E2E Asset Map）

> 2026-12-25 起：每个 `check:runtime` 探针都要能回答「观察什么、为什么不能下沉、多贵」。2026-12-28（Wave 2）：移除脆性 `\n` 精确行数硬锁（改为校验链接真实性、`probes/e2e/` 文件枚举完整性与 `check:runtime` 全覆盖），并统一 Chrome CDP / 隔离 Harness / WCAG 对比度算子至 [probes/shared/cdp-driver.ts](../../probes/shared/cdp-driver.ts)。

## 盘点（2026-12-28）

| 探针 | 角色 / 分组 | 观察面（不可替代） | 为什么不能下沉 | 实测耗时 |
|---|---|---|---|---|
| [dsh-contract-smoke.ts](../../probes/dsh/dsh-contract-smoke.ts) | `check:runtime` · DSH | 真 DSH `snapshotJsonValue()` 的 8 工具 + 14 个 v2 workflow `outputSchema` 契约 + 安装版 `design-platform.css` 240 `--dsw-*` 令牌 / `SlotMap` 138 槽位 / `ISidebarRight` 6 成员（TS AST） | 真 DSH 的值语义、主题令牌与槽位/服务接口不是纯函数测试能替代 | 11s（2026-12-25 基线） |
| [harness-smoke.ts](../../probes/dsh/harness-smoke.ts) | `check:runtime` · DSH | 真安装 + preset/skill/工具可见性（含 child agent scope 与子角色 persona 隔离） | 真 DSH scope/挂载语义；BUG-025 类假绿只能在这里看见 | 27s（2026-12-25 基线） |
| [overlay-dump-smoke.ts](../../probes/dsh/overlay-dump-smoke.ts) | `check:runtime` · DSH | 真 DSH Config schema | 真配置 schema 解析（BUG-026 类） | 5s（2026-12-25 基线） |
| [page-smoke.ts](../../probes/browser/page-smoke.ts) | `check:runtime` · Browser | 真页面首屏、证据抽屉/原文、网络 200、runtime 零异常（复用 `cdp-driver.ts`） | 真 DOM/路由/首屏旅程；纯文本断言可继续下沉 | 34s（2026-12-25 基线） |
| [page-states.ts](../../probes/browser/page-states.ts) + [page-inspect.ts](../../probes/browser/page-inspect.ts) | `check:runtime` · Browser | 2 个非 demo 真页面状态（`empty-dir`、`imperfect-reality`），单次模板 setup + `cloneReusableProfile()` 隔离（零 welcome 串味） | 真数据读取→页面状态；`missing-opportunities` / `missing-quotes` 已下沉到快照 oracle + SSR 渲染 | `check:runtime` 总链 `2m08.92s`（2026-12-28） |
| [v2-page-e2e.ts](../../probes/browser/v2-page-e2e.ts) | `check:runtime` · Browser | 2 套件：demo / session-fusion（单次模板 setup + `cloneReusableProfile()` 隔离 seeder 与 welcome 态）；暗色对比度、焦点、窄屏、FTS 搜索、会话融合（`empty-dir` 新会话与 `shared` 标准预设新会话已收编 `interaction-invariants.ts`） | 真 DOM/CSS/焦点/滚动/浏览器语义；纯文本/投影断言可继续下沉 | `check:runtime` 总链 `2m08.92s`（2026-12-28） |
| [interaction-invariants.ts](../../probes/browser/interaction-invariants.ts) | `check:runtime` · Browser | 第 5 支柱：7 条确定性物理不变量 × 9 类表面（含全部 5 个右栏子表面、`empty-dir` 首页+新会话零泄露、`shared` 五面零劫持+标准预设新会话）× 4 视口 × 真亮暗双主题 `body[data-ds-dark-theme]` | 真 CDP 点击/滚轮/视口/裁切/`color(srgb)` 对比度与 React #300/#321/`chain` 槽位实跑；已捕获 7 个真运行态缺陷 | `60.4s`（2026-12-28 吸收 coldstart/shared 后） |
| [connector-live-e2e.ts](../../probes/browser/connector-live-e2e.ts) | opt-in · Browser | 零 `writeFileSync` 作弊真浏览器双通道（Hybrid `cn-erp` + Pure-Cloud 0 CSV `en-saas` 2 页分页）：真实 `tools/mock-mcp/server.ts` + Host `/deals-butler/connector-*` 探测/注册/同步 + SSE Rug-Pull 熔断重钉 + 单会话 `+` 排除 + 刷新持久 + 单事务一键撤销且 `writeAttemptCount === 0`（复用 `cdp-driver.ts`） | 真 Streamable-HTTP MCP 协议 + 真 DSH `mcpManager.register()` + 真浏览器 DOM/刷新/撤销闭环 | `32.44s`（2026-12-30 基线；不在 `check:runtime`） |
| [schedule-smoke.ts](../../probes/dsh/schedule-smoke.ts) | `check:runtime` · DSH | Host schedule service 的三任务语义 | 真 Host service + 真 DSH 会话 | 23s（2026-12-25 基线） |
| [ledger-quick-refresh.ts](../../probes/browser/ledger-quick-refresh.ts) | `check:runtime` · Browser | 账本 dock 的重新读取入口（BUG-132，复用 `cdp-driver.ts`） | 真页面点击入口；状态转移可继续下沉（候选） | 29s（2026-12-25 基线） |
| [dist-smoke.ts](../../probes/dsh/dist-smoke.ts) | `probe:dist` · DSH | clean-profile TGZ 安装 + 页面 | 真打包/安装/启动 | —（`check:full` 的 `probe:dist`） |
| [firefox-link-access.ts](../../probes/browser/firefox-link-access.ts) | 手工 · Browser | Firefox Fetch Metadata 403 入口 | Chrome 不能替代 Firefox 的 Fetch Metadata 行为；手工证据 | —（手工） |
| [cdp-driver.ts](../../probes/shared/cdp-driver.ts) | shared · CDP 驱动 | 统一 `CdpCommandQueue`、`createCdpPage`（含 `/json/new`/WS 超时、`JSON.parse` 防护、`forbiddenScratchDirs`）、`startIsolatedHarness`、`runHarnessSetup`、`cloneReusableProfile` 与 WCAG 对比度算子（零 `any`） | 消除 6+1 套手写重复 CDP / WebSocket / Harness 启动器（含 `probes/e2e/session.ts` `openE2eSession`） | 共享库 |
| [e2e/](../../probes/e2e/) (`charters` / `fixtures` / `oracles` / `recorder` / `replay-identity` / `runner` / `seeder` / `session` / `snapshot-read`) | opt-in · Story Charters | 16 条 V8/V7.2/EN/Session/XLSX/Scale/对抗场景、原生 DSH `locale.preference` 切换、LLM-free `seeder.ts`、Inspector/slot-inspector、脱敏 `trace.jsonl`/`receipt.json`/`failure-dump.json` 与 `--replay` | 探索/复现工作台，暂不进 `check:runtime` | ~6–13s/场景 |

## 断言级 Top 候选（下一次下沉优先）

1. `page-states` 的 `missing-opportunities` / `missing-quotes` 文案 → **已下沉** 2026-12-25：`tests/engine/page-state-data-oracle.contract.test.ts` + `tests/client/view-render.client.test.ts` 的 SSR 渲染（周环比 reason）。`page-states` 4 → 2 fixtures。
2. `ledger-quick-refresh` 的刷新状态转移（client store → HomeView 同源快照）→ 候选；现在仍用真实点击保底。
3. `v2` 的 58 年不可解、alert/starter copy、零黑话字典类断言 → 候选（`quote-core` / 字典单测）；CSS 对比度、焦点、窄屏、真实 FTS 留下。
4. `connector-live-e2e` 的 Tab 1 零黑话与 EN 零中文 → 已同步有 `tests/client/connector-mvp-plus-ui.client.test.ts` 单测守卫；真实 `tools/mock-mcp/server.ts` + Host `connector-*` 探测/同步/SSE Rug-Pull 熔断重钉/单会话排除/Pure-Cloud 2 页分页/单事务撤销必须留在真浏览器探针。
5. `page-smoke` 的纯文案断言 → 候选（`tests/client/view-render.client.test.ts`）；首屏旅程、证据原文、网络 200 留下。

## 边界

- 本表不再硬锁精确 `\n` 行数；`tests/probes/e2e-toolkit.unit.test.ts` 校验链接真实存在、`probes/e2e/` `.ts` 文件全枚举、`check:runtime` 全部探针均在表内且有观察面与不可下沉说明。
- 本表只证「观察面 + 成本」，不证明探针语义充分或视觉/可用性。
