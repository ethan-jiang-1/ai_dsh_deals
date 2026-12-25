# tools/ · 开发与运行操作

`tools/` 放会启动进程或改变本地运行状态的操作脚本。

| 文件 | 作用 |
|---|---|
| [harness.ts](harness.ts) | 建/启动独立 harness：默认 `runtime/harness-home` + 专用 `business-butler` profile；默认不读 `~/.dsh`，只有显式 `--inherit-default-model` 才继承最小 provider 凭据，不触碰全局 DSH profile |
| [pnpm-store.ts](pnpm-store.ts) | harness 与探针共用的 pnpm store 固定：`pnpm_config_store_dir=<repo>/.pnpm-store`，沙箱内外一致 |
| [default-model-inherit.ts](default-model-inherit.ts) | 显式 opt-in 时只读提取 `~/.dsh` 当前默认 provider 的模型/配置与最小凭据引用到隔离 home；外部 provider 以纯文件 host-only 副本暂存挂载并锁定只读开关 |
| [l4-evidence.ts](l4-evidence.ts) | 在有凭据跑完 L4 live 后，把当前 `triggerDigest`、8/8 pass^3 报告和人工 transcript 审阅说明写进 `docs/verification/l4-current.json`；无凭据时只允许写 `--unverified`，不得伪造 pass |
| [harness.patch.yml](harness.patch.yml) | `start` 叠加的 DSH 配置层：关闭 `ui-settings-models` 的首次自动登录引导、禁用开发者 `ui-trajectory` 与终端，锁定独立壳默认只读 |
| [demo.ts](demo.ts) | 用 `deals-workspace/生意管家/` 在终端打印三问结果 |
| [metrics.ts](metrics.ts) | 只读汇总人工验收记录：显式 `--input` 的 JSON 数组；不自动记录、不读默认目录、不写文件 |
| [bugs.ts](bugs.ts) | 缺陷通道工具：`new` 自动取号/写 frontmatter（含 `source`）/更新索引与来源计数（`--repro-file` 已退役）；`archive` 原子归档（校验无残留 `knownBug()`、`git mv`、更新双索引并校验 backlog）；`index` 重建索引；`stats` 汇总来源/严重级/状态与 `reproHealth` 负债水位 |
| [cpu-budget.ts](cpu-budget.ts) | `node:test` 与门禁子进程共享 CPU 预算：`testWorkerBudget()` 限制并发为 `max(1, min(4, floor(cores / 2)))`（`DEALS_TEST_WORKERS` 可覆盖），`applyProcessNice()` 幂等降优先级为 `nice 10`（`DEALS_TEST_NICE` 可调/设 `0` 关闭，避免嵌套 runner 叠加） |
| [run-tests.ts](run-tests.ts) | 带 CPU 预算与耗时预算的 `node:test` 运行器（`pnpm test` 与 `pnpm test:raw` 共用入口）：默认限制 `--test-concurrency` 并幂等降为 `nice 10`（主动让路给同机宿主/多仓），`--raw` 跳过横幅/遥测/预算检查；普通模式并行输出 `spec` 与 `test-telemetry-reporter.ts` 遥测，打印单行 `health:` 并强拦总耗时/单测耗时超限（默认 120s / 25s） |
| [test-telemetry-reporter.ts](test-telemetry-reporter.ts) | `node:test` 自定义 reporter：汇总叶子测试数、最慢 Top 5 与 `XFAIL BUG-NNN:` 诊断计数为单行 JSON |
| [build-plugin.ts](build-plugin.ts) | 编译插件 TS 并将 `src/client/*.ts` 打包为单一 classic script `lib/client/index.js`（仅外部 `react`） |
| [export-overlay.ts](export-overlay.ts) | 管理员只读 CLI：生成 DSH `0.3.0-rc.4` Cordis overlay YAML（LLM + 可选只读 MCP `${credential:REF}` + 默认禁用未守卫内置 preset）与校验通过的 `readonly-guard-policy.json`；拒绝明文密钥与写动作动词，不改任何 DSH profile |
| [build-dist.ts](build-dist.ts) | 按包 `files` 把 DSH bundle 暂存到 `_dist/`，生成 npm 风格 TGZ、`SHA256SUMS` 与发布 README；不对外发布 |

常用入口：`pnpm harness setup`、`pnpm start`、`pnpm demo -- --asOf 2026-12-17`、`pnpm metrics -- --input <records.json>`、`pnpm bug:new ...`、`pnpm bug:archive <BUG-ID>`、`pnpm bug:stats`、`pnpm bench`、`pnpm build:dist`。默认 harness 的会话状态、模型登录与临时文件都在 `runtime/`（gitignored）。

`bugs.ts` 是缺陷报告与收口通道的脚手架：`pnpm bug:new --title ... --severity P0|P1|P2 --source runtime|e2e|contract|audit|toolchain|gate --how ... (--symptom ... | --body-file ...)` 会分配下一个 BUG 编号、生成 `排查中` 卡、更新 `_backlog/bugs/README.md` 的索引和来源计数；同一活跃标题默认拒绝新建，相近标题打印候选。`--repro-file` 已于 2026-12-22 退役（零 `tests/repro/` 架构）：确定性缺陷在所属测试文件中用 `knownBug('BUG-NNN', ...)`，跨边界缺陷在卡内 `## 复现` 写参数化探针命令。`pnpm bug:archive <BUG-ID> [--to fixed|suspended] [--reason ...] [--date YYYY-MM-DD]` 负责校验无残留 `knownBug()`、移动卡片到归档目录、更新归档与活跃双索引并校验 `backlog:verify`。

本目录和插件源码都是 TypeScript；`pnpm harness setup` 与 `pnpm start` 会先 `pnpm build`，直接运行 `node tools/harness.ts ...` 前需先构建。DSH 加载的 JS 只存在于 gitignored 的 `lib/` 构建产物。

`setup` 永远拒绝 shipped profile（`web`、`desktop`、`sdk` 等）。在共享 DSH home 中复用已存在的 profile 必须显式传 `--reuse-existing`；默认的仓库隔离 home（`runtime/harness-home/`）重复 `setup` 只更新自己的 profile。它会对已安装的本仓插件先 remove 再 add，避免 pnpm 对未改版本的 `file:` 依赖跳过快照、留在旧代码上。可用 `--home <dir>` 指向另一个专用 home。

`setup`/`start` 的 `dsh` 子进程带 `pnpm_config_store_dir=<repo>/.pnpm-store`，把 pnpm store 固定在仓库内：workspace-write 沙箱写不了 `~/Library/pnpm/store`，不固定时 pnpm 会退回仓库 store，并因旧 `node_modules` 来自另一个 store 而报 `ERR_PNPM_UNEXPECTED_STORE`。

`start` 在 `DEALS_DATA_DIR` 未设置时把首页面板的数据默认指向本仓 `deals-workspace/生意管家/`，并设置 `DEALS_DEMO=1`；看真实数据时设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家` 后再启动。演示标记由 Host `config.demo` 或 `DEALS_DEMO` 提供，不按路径猜。

`start` 默认让 DSH 监听系统分配的空闲端口（`--port 0`），所以本机别的 DSH Web UI 占着默认端口时也能启动；不要为它停掉别的 DSH。需要固定端口时加 `--port <port>`。它默认不自动打开浏览器，只打印带 token 的本机 URL；给用户启动时只出 URL，不要加 `--open`（只有用户当次明确要求才加）。`start` 同时叠加 [harness.patch.yml](harness.patch.yml)，只关闭首次自动弹出的模型登录引导，不动 profile 文件；登录/API key 仍在设置里配置。

`DEALS_DATA_DIR` 是 V0.1 的单一公司数据目录设置：首页 Host 路由与会话 `deals_*` 工具都读它（各自更高优先级配置除外）。如果只设置 Host `deals-butler` 行的 `dataDir` 而不镜像 preset `deals-tools` 行或环境变量，两边仍不保证一致；见 [数据合同](../docs/design/DATA-CONTRACT.md#目录与读取面) 与 [V0.1 单一公司数据目录](../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)。

`start` 是前台长驻服务，会阻塞当前终端直到 Ctrl+C；自动化和 agent 请在后台任务或另一个终端运行，不要等待它自行退出。

默认 harness 和临时 `DSH_HOME` 的验证可直接使用；对已有、共享或全局 DSH profile 的写入（含 `--home ~/.dsh`、`--reuse-existing`）必须获得用户明确授权，边界见 [AGENTS.md 的操作权限矩阵](../AGENTS.md#操作权限矩阵)。
