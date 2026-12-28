# 端到端探针资产台账（E2E Asset Map）

> 2026-12-25 起：每个 `check:runtime` 探针都要能回答「观察什么、为什么不能下沉、多贵」。本表是审计入口，只证观察面与成本，不证明探针语义充分。新增探针准入见 [probes/README.md](../../probes/README.md#新探针准入2026-12-25)。上次复核：2026-12-28。

## 盘点（2026-12-28）

| 探针 | 行数 | 观察面（不可替代） | 为什么不能下沉 | 实测耗时 |
|---|---|---|---|---|
| [dsh-contract-smoke.ts](../../probes/dsh/dsh-contract-smoke.ts) | 472 | 真 DSH `snapshotJsonValue()` 的 8 工具 + 14 个 v2 workflow `outputSchema` 契约 + 安装版 `design-platform.css` 240 `--dsw-*` 令牌 / `SlotMap` 138 槽位 / `ISidebarRight` 6 成员（TS AST） | 真 DSH 的值语义、主题令牌与槽位/服务接口不是纯函数测试能替代 | 11s |
| [harness-smoke.ts](../../probes/dsh/harness-smoke.ts) | 404 | 真安装 + preset/skill/工具可见性（含 child agent scope 与子角色 persona 隔离） | 真 DSH scope/挂载语义；BUG-025 类假绿只能在这里看见 | 27s |
| [overlay-dump-smoke.ts](../../probes/dsh/overlay-dump-smoke.ts) | 205 | 真 DSH Config schema | 真配置 schema 解析（BUG-026 类） | 5s |
| [page-smoke.ts](../../probes/browser/page-smoke.ts) | 883 | 真页面首屏、证据抽屉/原文、网络 200、runtime 零异常 | 真 DOM/路由/首屏旅程；纯文本断言可继续下沉 | 34s |
| [page-states.ts](../../probes/browser/page-states.ts) + [page-inspect.ts](../../probes/browser/page-inspect.ts) | 76 + 406 | 2 个非 demo 真页面状态（`empty-dir`、`imperfect-reality`） | 真数据读取→页面状态；`missing-opportunities` / `missing-quotes` 已下沉到快照 oracle + SSR 渲染 | 43s |
| [v2-page-e2e.ts](../../probes/browser/v2-page-e2e.ts) | 1794 | 4 套件：demo / empty / session-fusion / shared-profile（含 5 面零劫持与 `FAVICON_URL`）；暗色对比度、焦点、窄屏、FTS 搜索、会话融合 | 真 DOM/CSS/焦点/滚动/浏览器语义；纯文本/投影断言可继续下沉 | 118s |
| [interaction-invariants.ts](../../probes/browser/interaction-invariants.ts) | 689 | 第 5 支柱：7 条确定性物理不变量 × 9 类表面（含全部 5 个右栏子表面：`dossier`/`files`/`evidence-split`/`guide`/`sandbox`、Turn 12 行动卡、冷启动、`shared`）× 4 视口（`1346×779`/`1440×900`/`1024×700`/`390×844`）× 真亮暗双主题 `body[data-ds-dark-theme]` | 真 CDP 点击/滚轮/视口/裁切/`color(srgb)` 对比度与 React #300/#321/`chain` 槽位实跑；已捕获 7 个真运行态缺陷 | 35.1s–49.4s（2026-12-28 三连绿：49.4s / 38.1s / 35.1s） |
| [connector-live-e2e.ts](../../probes/browser/connector-live-e2e.ts) | 519 | 真 UI + 本地 Mock MCP + 真 DSH RPC | 真 RPC/协议/挂载 + 真页面 | —（不在 check:runtime） |
| [schedule-smoke.ts](../../probes/dsh/schedule-smoke.ts) | 188 | Host schedule service 的三任务语义 | 真 Host service + 真 DSH 会话 | 23s |
| [ledger-quick-refresh.ts](../../probes/browser/ledger-quick-refresh.ts) | 209 | 账本 dock 的重新读取入口（BUG-132） | 真页面点击入口；状态转移可继续下沉（候选） | 29s |
| [dist-smoke.ts](../../probes/dsh/dist-smoke.ts) | 422 | clean-profile TGZ 安装 + 页面 | 真打包/安装/启动 | —（check:full 的 probe:dist，未单测） |
| [firefox-link-access.ts](../../probes/browser/firefox-link-access.ts) | 292 | Firefox Fetch Metadata 403 入口 | Chrome 不能替代 Firefox 的 Fetch Metadata 行为；手工证据，不进 `check:runtime` | —（手工） |
| `behavior-eval-*.ts` | — | 真 DSH v4 日志 / 盲评 | opt-in，不进默认门 | — |
| [e2e/](../../probes/e2e/) (`charters` / `fixtures` / `oracles` / `recorder` / `replay-identity` / `runner` / `seeder` / `session`) | 6537 (568+555+389+675+145+2155+485+1565) | 按需 Story Charter 探索与回放工作台（16 条 V8/V7.2/EN/Session/XLSX/Scale/对抗场景、原生 DSH `locale.preference` 切换、LLM-free `seeder.ts` 会话注入含 `mode=long_thread&turns=12`、DSH 原生 Inspector `DSHInspector.getCordisTree` + `Log.enable` stall 采样、`slot-inspector` 挂载、脱敏 `trace.jsonl`/`receipt.json`/`failure-dump.json` 与 `--replay` 还原） | 探索/复现工作台，暂不进 `check:runtime`（待单项满足 3 连绿与用户批准） | ~6–13s/场景；Round 2 6 场景含 `--inspector` 70s，回放 `US-V8-16` 7.3s |

## 断言级 Top 候选（下一次下沉优先）

1. `page-states` 的 `missing-opportunities` / `missing-quotes` 文案 → **已下沉** 2026-12-25：`tests/engine/page-state-data-oracle.contract.test.ts` + `tests/client/view-render.test.ts` 的 SSR 渲染（周环比 reason）。`page-states` 4 → 2 fixtures。
2. `ledger-quick-refresh` 的刷新状态转移（client store → HomeView 同源快照）→ 候选；现在仍用真实点击保底。
3. `v2` 的 58 年不可解、alert/starter copy、零黑话字典类断言 → 候选（`quote-core` / 字典单测）；CSS 对比度、焦点、窄屏、真实 FTS 留下。
4. `connector-live-e2e` 的 Tab 1 21 词零黑话 → 候选（字典单测）；真实 `saveServer`/`mcpManager.probe`/防火墙留下。
5. `page-smoke` 的纯文案断言 → 候选（`tests/client/view-render.test.ts`）；首屏旅程、证据原文、网络 200 留下。

## 计时（2026-12-25）

- 宿主 load：改动前 80–120（10 核）；收口时 1min 51.7 / 15min 22.4（波动大，仅作量级参考）。
- `pnpm check:runtime` 整链（每段 `pnpm build` 计入）：改动前 **854s** 到 v2 的 Escape focus 假红中止（未跑 overlay/schedule/ledger；page-states 4 fixtures）；改动后 **290s 全绿**（page-states 2 fixtures，8/8 探针）。
- 收口单探针耗时（`date +%s`，含各自 `pnpm build`）：dsh-contract 11s、harness 27s、page 34s、page-states 43s、v2 118s、overlay 5s、schedule 23s、ledger-refresh 29s。
- 两次 load 不同，总时长差不能全归因于下沉；直接节省是 page-states 4→2 fixtures（少 2 次 harness+Chrome）。
- 未单测：connector-live-e2e（`pnpm probe:connector` 不在 `check:runtime`）、dist-smoke（`check:full` 的 `probe:dist`）。

## 边界

- 行数为 2026-12-28 `\n` 计数（`e2e-toolkit.unit.test.ts` 硬校验）；`check:runtime` 外的手工/opt-in 探针不承诺耗时。`interaction-invariants.ts` 耗时为 2026-12-28 连续 3 次真跑实测（`49.4s / 38.1s / 35.1s`），其余历史耗时为 2026-12-25 测量。
- 本表只证「观察面 + 成本」，不证明探针语义充分或视觉/可用性；语义充分性看各探针断言与 issue 证据。
