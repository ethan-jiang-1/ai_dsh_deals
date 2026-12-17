# tools/ · 开发与运行操作

`tools/` 放会启动进程或改变本地运行状态的操作脚本。

| 文件 | 作用 |
|---|---|
| [harness.mjs](harness.mjs) | 建/启动独立 harness：默认 `runtime/harness-home` + 专用 `business-butler` profile，不触碰全局 DSH profile |
| [demo.mjs](demo.mjs) | 用 `deals-workspace/生意管家/` 在终端打印三问结果 |
| [metrics.mjs](metrics.mjs) | 只读汇总人工验收记录：显式 `--input` 的 JSON 数组；不自动记录、不读默认目录、不写文件 |
| [build-dist.mjs](build-dist.mjs) | 按包 `files` 把 DSH bundle 暂存到 `_dist/`，生成 npm 风格 TGZ、`SHA256SUMS` 与发布 README；不对外发布 |

常用入口：`pnpm harness setup`、`pnpm harness start`、`pnpm demo -- --asOf 2026-12-17`、`pnpm metrics -- --input <records.json>`、`pnpm build:dist`。默认 harness 的会话状态、模型登录与临时文件都在 `runtime/`（gitignored）。

`setup` 永远拒绝 shipped profile（`web`、`desktop`、`sdk` 等）。在共享 DSH home 中复用已存在的 profile 必须显式传 `--reuse-existing`；默认的仓库隔离 home（`runtime/harness-home/`）重复 `setup` 只更新自己的 profile。可用 `--home <dir>` 指向另一个专用 home。

`start` 在 `DEALS_DATA_DIR` 未设置时把首页面板的数据默认指向本仓 `deals-workspace/生意管家/`，并设置 `DEALS_DEMO=1`；看真实数据时设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家` 后再启动。演示标记由 Host `config.demo` 或 `DEALS_DEMO` 提供，不按路径猜。

`DEALS_DATA_DIR` 是 V0.1 的单一公司数据目录设置：首页 Host 路由与会话 `deals_*` 工具都读它（各自更高优先级配置除外）。如果只设置 Host `deals-butler` 行的 `dataDir` 而不镜像 preset `deals-tools` 行或环境变量，两边仍不保证一致；见 [数据合同](../docs/design/DATA-CONTRACT.md#目录与读取面) 与 [V0.1 单一公司数据目录](../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)。

`start` 是前台长驻服务，会阻塞当前终端直到 Ctrl+C；自动化和 agent 请在后台任务或另一个终端运行，不要等待它自行退出。

默认 harness 和临时 `DSH_HOME` 的验证可直接使用；对已有、共享或全局 DSH profile 的写入（含 `--home ~/.dsh`、`--reuse-existing`）必须获得用户明确授权，边界见 [AGENTS.md 的操作权限矩阵](../AGENTS.md#操作权限矩阵)。
