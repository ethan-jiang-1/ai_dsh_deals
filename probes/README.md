# probes/ · 运行态证据

`probes/` 按运行时环境与角色分成 6 个子目录，根目录不再平铺脚本。它负责真实边界取证（隔离 `DSH_HOME`、真安装、真页面、受控日志/截图）；静态门禁在 [checks/](../checks/README.md)。

| 目录 | 定位 | 内容 |
|---|---|---|
| `dsh/` | 无浏览器的 DSH 挂载/契约/配置/定时/发布包探针 | [dsh-contract-smoke.ts](dsh/dsh-contract-smoke.ts)（`probe:dsh-contract`）、[harness-smoke.ts](dsh/harness-smoke.ts)（`probe:harness`）、[overlay-dump-smoke.ts](dsh/overlay-dump-smoke.ts)（`probe:overlay`）、[schedule-smoke.ts](dsh/schedule-smoke.ts)（`probe:schedule`）、[dist-smoke.ts](dsh/dist-smoke.ts)（`probe:dist`） |
| `browser/` | 真浏览器页面探针（Chrome CDP / Firefox BiDi） | [page-smoke.ts](browser/page-smoke.ts)（`probe:page`）、[page-states.ts](browser/page-states.ts)（`probe:page:states`）、[page-inspect.ts](browser/page-inspect.ts)（`probe:page:inspect`）、[v2-page-e2e.ts](browser/v2-page-e2e.ts)（`probe:v2`）、[interaction-invariants.ts](browser/interaction-invariants.ts)（`probe:invariants`，第 5 支柱）、[ledger-quick-refresh.ts](browser/ledger-quick-refresh.ts)（`probe:ledger-refresh`）、[connector-live-e2e.ts](browser/connector-live-e2e.ts)（`probe:connector`，opt-in）、[firefox-link-access.ts](browser/firefox-link-access.ts)（`probe:firefox-link`，手工证据） |
| `e2e/` | 按需 RE-61 Story Charter 探索与回放工作台（opt-in） | [charters.ts](e2e/charters.ts)、[fixtures.ts](e2e/fixtures.ts)、[seeder.ts](e2e/seeder.ts)、[recorder.ts](e2e/recorder.ts)、[session.ts](e2e/session.ts)、[runner.ts](e2e/runner.ts)（`pnpm e2e:charters` / `pnpm e2e:run`） |
| `behavior-eval/` | opt-in 模型行为评测（原称 L4，不进默认门） | [transcript-cli.ts](behavior-eval/transcript-cli.ts)（`probe:behavior-eval`）、[compare-cli.ts](behavior-eval/compare-cli.ts)（`probe:behavior-eval:compare`）、[live-runner.ts](behavior-eval/live-runner.ts)（`probe:behavior-eval:live`）、[transcript-parser.ts](behavior-eval/transcript-parser.ts)、[organic-scenarios.ts](behavior-eval/organic-scenarios.ts)、[live-runner-core.ts](behavior-eval/live-runner-core.ts)、[archetype-comparison-core.ts](behavior-eval/archetype-comparison-core.ts)、[blind-ab-protocol.ts](behavior-eval/blind-ab-protocol.ts) |
| `bundles/` | 仅被探针临时安装的 throwaway Cordis 插件（非业务包） | [harness-preset-probe/](bundles/harness-preset-probe/)、[schedule-probe/](bundles/schedule-probe/)、[session-replay-probe/](bundles/session-replay-probe/) |
| `shared/` | 探针共用底座与纯函数诊断（不可直接执行） | [runtime-fixture.ts](shared/runtime-fixture.ts)、[wait-for.ts](shared/wait-for.ts)、[page-runtime-guard.ts](shared/page-runtime-guard.ts)、[page-welcome.ts](shared/page-welcome.ts)、[page-diagnostics.ts](shared/page-diagnostics.ts)、[dist-diagnostics.ts](shared/dist-diagnostics.ts)、[link-access-diagnostics.ts](shared/link-access-diagnostics.ts) |

## 关键探针说明

- **`dsh/`**：`dsh-contract-smoke.ts` 用本机 `@deepseek-ai/dsh` `snapshotJsonValue()` 校验工具返回值；`harness-smoke.ts` 装入 `bundles/harness-preset-probe/` 检查 preset/skill/child agent 工具可见性；`overlay-dump-smoke.ts` 验证 `tools/deals/export-overlay.ts` 与 `tools/harness/harness.patch.yml` 对真实 Config schema 生效且零密钥泄漏；`schedule-smoke.ts` 经 Host `schedule` service 验证三条周提醒并删除；`dist-smoke.ts` 验证 clean-profile TGZ 安装与无 `AGENTS.md`。
- **`browser/`**：`page-smoke.ts` 验证首屏/抽屉/证据原文/沙盒/工作室与零异常；`page-states.ts` 跑 `empty-dir` 与 `imperfect-reality` 两个非 demo 真实态（单次模板 setup + `cloneReusableProfile()` 隔离；`missing-opportunities`/`missing-quotes` 文案 oracle 已下沉 `tests/engine/page-state-data-oracle.contract.test.ts`）；`ledger-quick-refresh.ts` 是 BUG-132 回归守卫（`pnpm probe:ledger-refresh`，已进 `check:runtime`）；`v2-page-e2e.ts` 覆盖 demo 断言与会话融合（暗色对比度、焦点、窄屏、FTS、漂移横幅与 ConfigHub；`empty-dir` 新会话零泄露与 `shared` 五面零劫持 + 标准预设新会话已收编进 `interaction-invariants.ts` 避免跨探针重复冷启动）；`interaction-invariants.ts`（第 5 支柱，`pnpm probe:invariants`，已进 `check:runtime`）以恒定代码量用真实 CDP 点击/滚轮/视口/裁切/`body[data-ds-dark-theme]` 巡检 7 条物理不变量 × 9 类表面（含 5 个右栏子表面、`empty-dir` 新会话与 `shared` 标准预设新会话）× 4 视口；`connector-live-e2e.ts`（`pnpm probe:connector`）零 `writeFileSync` 缓存作弊，直连独立 [tools/mock-mcp/server.ts](../tools/mock-mcp/server.ts) 验证双 pass（Hybrid `cn-erp` + `--inject-instructions` + SSE Rug-Pull 自动熔断/重钉 + 跨会话隔离 + `Page.reload()` 持久 + 撤销，与 Pure-Cloud 0-CSV `en-saas` 2 页分页 + 单击撤销复原 `DATA_EMPTY`），全程断言 `writeAttemptCount === 0`（手工步骤见 [MCP-SIMULATOR-PLAYBOOK.md](../docs/operations/MCP-SIMULATOR-PLAYBOOK.md)）；`firefox-link-access.ts` 用 Firefox BiDi + `userActivation` 点击复现 Host/Origin fence 403。
- **`behavior-eval/`**：协议见 [BEHAVIOR-EVAL-PROTOCOL.md](../docs/verification/BEHAVIOR-EVAL-PROTOCOL.md)。`live-runner.ts` 默认隔离 `DSH_HOME`，停机后用 `transcript-parser.ts` 解析真实 v4 `.jsonl`/`.jsonl.zstd` 会话日志。
- **`bundles/`**：构建产物位于 gitignored 的 `probes/bundles/*/lib/`。`harness-preset-probe` 读取当前 DSH 内部 scope 字段，验证版本见 [current-dsh.json](../docs/verification/current-dsh.json)。
- **`shared/`**：`findChromePath()` 来自 `tools/harness/chrome.ts`（`runtime-fixture.ts` 仅 re-export，避免循环依赖）。`page-runtime-guard.ts` 统一收集未捕获异常、console error 与 4xx/5xx；`page-welcome.ts` 有界等待预览说明弹层落盘；纯函数诊断均有 `tests/probes/` 单测。

运行入口统一走 `pnpm probe:*` / `pnpm e2e:*`（首次先 `pnpm install`）。探针不替代视觉设计审阅、真实远端模型回合或真实业务数据验收。

## 新探针准入（2026-12-25）

新探针进 `check:runtime` 前必须满足：

1. **连续 3 次真实运行通过**并记录每次耗时；在 [E2E 资产台账](../docs/verification/E2E-ASSET-MAP.md) 登记观察面、为什么不能下沉、行数与耗时。
2. **不得用绝对墙钟阈值断言性能**（BUG-422 教训）；性能回归用相对基准或宽裕预算。
3. **共用零异常底线**：[page-runtime-guard.ts](shared/page-runtime-guard.ts) 覆盖 console error / 未捕获异常 / 未处理 Promise / 4xx-5xx；不要每个探针各写一套。
4. **先证明低层测不到**：只有真实 DSH 挂载/工具可见/配置 schema、真实 DOM/CSS/布局/焦点、真实 HTTP/安装包、跨层用户旅程才留在浏览器；文本、算账、状态机、投影一致先下沉 `tests/`。
5. **等待用有界轮询**：不要用固定 `sleep(1600)` 这类等待；欢迎弹层等 DOM 用有界等待直到消失（见 BUG-423）。
