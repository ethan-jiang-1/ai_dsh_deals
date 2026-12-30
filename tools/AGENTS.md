# AGENTS.md — 开发与运行工具

目录分工与脚本说明见 [README.md](README.md)（子目录：`harness/`、`build/`、`test/`、`deals/`、`governance/`、`mock-mcp/`）；本页只放 agent 操作规则。

- 默认用仓库内 `runtime/harness-home/` 与专用 profile `business-butler`；拒绝 shipped profile；共享 home 的已有 profile 需要用户明确授权 + `--reuse-existing`。不要手写 profile 的 package.json/cordis.patch.yml；不要装进全局 web profile。
- `tools/` 保持单向依赖，禁止从 `probes/` 导入代码（浏览器查找复用 [chrome.ts](harness/chrome.ts)）。
- 源码只用 TypeScript；插件/探针的 `lib/` 是 `pnpm build` 生成的 gitignored 构建产物，不要手改或提交。
- `start` 是前台长驻，自动化放后台或另一个终端；未设 `DEALS_DATA_DIR` 时默认指向仓库演示目录。
- 改 harness 参数/默认值同步 `docs/operations/OPERATIONS.md`、根 `README.md`、`tools/README.md`、`tests/tools/harness.tooling.test.ts` 与 `probes/browser/page-smoke.ts`；保留 shipped profile/既有 profile 的拒绝测试。重复 `setup` 要刷新已安装插件（remove + add），`start` 默认不自动打开浏览器并叠加 `tools/harness/harness.patch.yml`。
- `tools/deals/workflow-cli.ts`（`pnpm wf:check` / `explain` / `dry-run` / `scaffold`）是零模型 v2 多角色工作流 CLI；对外稳定入口一律走 `package.json` 的 `pnpm` script。
- `tools/mock-mcp/`（`server.ts` / `pnpm mcp:sim`）是统一零依赖标准 MCP `2025-03-26` Streamable-HTTP 模拟套件（4 场景：`cn-erp` / `en-saas` / `oauth-docs` Loopback OAuth 2.1 / `cli-office` 只读 CLI-to-MCP OAuth 桥，配 `lib/{mcp-core,oauth-provider,cli-bridge-runtime}.ts` 与 `fixtures/mock-office-cli.ts`，演练见 [MCP-SIMULATOR-PLAYBOOK.md](../docs/operations/MCP-SIMULATOR-PLAYBOOK.md)）；严禁在 `packages/` 引擎/Host/前端中对模拟服务端或特定厂商做任何特判。
- 不引入外部依赖、不发网络请求；默认隔离 `runtime/harness-home/` 启动时优先按最小 allowlist 只读继承 `~/.dsh` 内置 DeepSeek（无凭据再回退默认 provider，`--no-inherit-model` 可关），自定义 `--home` 默认不读真实凭据（仅显式 `--inherit-default-model` 才读）；测试用临时 home 和 fake dsh。
