# tools/ · 开发与运行操作

`tools/` 按任务分成 7 个子目录，根目录不再平铺脚本；对外命令一律以根 `package.json` 的 `pnpm` script 为稳定入口。`tools/` 只依赖 `packages/` 与 `checks/`，禁止反向导入 `probes/`。

| 目录 | 职责 | 文件 |
|---|---|---|
| `harness/` | 隔离 DSH 运行环境、启动、体检、模型继承与共享底层 | [harness.ts](harness/harness.ts)（`pnpm harness` / `pnpm start`）、[harness.patch.yml](harness/harness.patch.yml)、[doctor.ts](harness/doctor.ts)（`pnpm harness:doctor`）、[default-model-inherit.ts](harness/default-model-inherit.ts)、[inherit-policy.ts](harness/inherit-policy.ts)、[dsh-install.ts](harness/dsh-install.ts)（`resolveInstalledDshPackageDir()`）、[chrome.ts](harness/chrome.ts)（`findChromePath()`）、[pnpm-store.ts](harness/pnpm-store.ts) |
| `build/` | 插件编译、Client 打包与本地发布暂存 | [build-plugin.ts](build/build-plugin.ts)（`pnpm build`）、[build-dist.ts](build/build-dist.ts)（`pnpm build:dist`）、[dist-readme.template](build/dist-readme.template) |
| `test/` | 测试运行器、共享 CPU 预算、编译缓存、遥测 reporter 与内存 `.xlsx` 夹具构造器 | [run-tests.ts](test/run-tests.ts)（`pnpm test` / `pnpm test:raw`）、[cpu-budget.ts](test/cpu-budget.ts)、[compile-cache.ts](test/compile-cache.ts)、[telemetry-reporter.ts](test/telemetry-reporter.ts)、[xlsx-builder.ts](test/xlsx-builder.ts) |
| `deals/` | 面向生意管家引擎、工作流与管理员的只读 CLI | [demo.ts](deals/demo.ts)（`pnpm demo`）、[workflow-cli.ts](deals/workflow-cli.ts)（`pnpm wf:*`）、[export-overlay.ts](deals/export-overlay.ts)（生成 Cordis overlay YAML + `readonly-guard-policy.json`） |
| `governance/` | 仓库缺陷通道、评测证据与人工验收指标 CLI | [bugs.ts](governance/bugs.ts)（`pnpm bug:*`）、[behavior-eval-evidence.ts](governance/behavior-eval-evidence.ts)（`pnpm behavior-eval:evidence`）、[metrics.ts](governance/metrics.ts)（`pnpm metrics`） |
| `mock-mcp/` | 零依赖标准 MCP `2025-03-26` Streamable-HTTP 模拟企业服务端（双异构 Schema + 6 写陷阱 + 6 对抗模式） | [server.ts](mock-mcp/server.ts)（`pnpm mcp:sim`） |
| `verification/` | `pnpm check:full` 单生产者：串行编排真实门禁并在全绿后写 schema-3 机器回执 | [check-full.ts](verification/check-full.ts)（`pnpm check:full`） |

## 常用入口与边界

- `pnpm harness setup`、`pnpm start`、`pnpm harness:doctor`：默认使用仓库自有 `runtime/harness-home/` 与专用 profile `business-butler`，永远拒绝 shipped profile（`web`、`desktop`、`sdk` 等）；共享 home 中复用既有 profile 必须显式 `--reuse-existing`。
- `setup`/`start` 的 `dsh` 子进程带 `pnpm_config_store_dir=<repo>/.pnpm-store`（来自 [pnpm-store.ts](harness/pnpm-store.ts)），防止 workspace-write 沙箱写 `~/Library/pnpm/store` 失败。
- `start` 默认监听 `3087`（`DEALS_RUN_PORT` 或 `--port` 可改；`--port 0` 让系统分配空闲端口），不自动打开浏览器，只打印带 token 的本机 URL；同时叠加 [harness.patch.yml](harness/harness.patch.yml)（关闭首次登录引导、禁用终端与开发者 trajectory、独立壳默认只读），对默认 `runtime/harness-home/` 优先按最小 allowlist 只读继承 `~/.dsh` 内置 DeepSeek（`deepseek-official` / `deepseek-account`，无凭据再回退默认模型，`--no-inherit-model` 可关），并默认把 `DEALS_DATA_DIR` 指向 `deals-workspace/生意管家/`（`DEALS_DEMO=1`）。
- `start` 是前台长驻服务；自动化请放后台或另一个终端运行。
- [mock-mcp/server.ts](mock-mcp/server.ts)（`pnpm mcp:sim`）：零依赖标准 MCP `2025-03-26` Streamable-HTTP 模拟企业服务端（默认 `127.0.0.1:4310/mcp`，支持 `--schema cn-erp|en-saas`、6 写陷阱计数、`GET /health`、`GET /admin/stats`、`POST /admin/rug-pull`、`POST /admin/modes` 及 6 种对抗模式）；手工体验剧本与参数速查见 [MCP-SIMULATOR-PLAYBOOK.md](../docs/operations/MCP-SIMULATOR-PLAYBOOK.md)。
- [export-overlay.ts](deals/export-overlay.ts)：管理员只读 CLI，生成 DSH `0.3.0-rc.4` Cordis overlay YAML（LLM + 可选只读 MCP `${credential:REF}` + 默认禁用未守卫内置 preset）与校验通过的 `readonly-guard-policy.json`；拒绝明文密钥与写动作动词，不改任何 DSH profile。
- [workflow-cli.ts](deals/workflow-cli.ts)：零模型 v2 多角色工作流校验（`pnpm wf:check`）、一屏解析（`pnpm wf:explain`）、预演（`pnpm wf:dry-run`）与骨架生成（`pnpm wf:scaffold`）。
- [bugs.ts](governance/bugs.ts)：缺陷通道脚手架（`new` / `archive` / `index` / `stats`）；`--repro-file` 与 `tests/repro/` 已于 2026-12-22 退役，确定性缺陷用 `knownBug('BUG-NNN', ...)`。
- [behavior-eval-evidence.ts](governance/behavior-eval-evidence.ts)：在有凭据跑完 `behavior-eval`（模型行为评测）live 后写入 `triggerDigest`、按随机质量门槛（trial pass ≥95%、场景 `pass^k` ≥85%、逐场景至少 1/3 次通过）的 Release 报告与审阅说明；无凭据只允许 `--unverified`。
- [build-dist.ts](build/build-dist.ts)：按包 `files` 暂存到 `_dist/`（TGZ、`SHA256SUMS`、README）；本仓按 MIT 开源但暂未发布至公共 npm registry。
- [run-tests.ts](test/run-tests.ts) + [cpu-budget.ts](test/cpu-budget.ts)：统一限制并发为 `max(1, min(4, floor(cores / 2)))` 并幂等降为 `nice 10`（`DEALS_TEST_WORKERS` / `DEALS_TEST_NICE` 可覆盖），`--raw` 跳过横幅/遥测/预算检查。
- [compile-cache.ts](test/compile-cache.ts)：项目级 `NODE_COMPILE_CACHE` 解析器，仅在未显式设置且未设 `NODE_DISABLE_COMPILE_CACHE=1` 时回落 `${XDG_CACHE_HOME:-$HOME/.cache}/node-compile-cache`（或 `ephemeralDir`），不覆盖 CI 与显式 `""` 关闭。

本目录全部为 TypeScript；直接运行 `node tools/<dir>/<file>.ts` 前请先 `pnpm build`。`DEALS_DATA_DIR` 优先级与共享规则见 [DATA-CONTRACT.md](../docs/design/DATA-CONTRACT.md#目录与读取面)；操作授权边界见 [AGENTS.md 的操作权限矩阵](../AGENTS.md#操作权限矩阵)。
