# 运行手册

> 安装、日常使用、每周节奏与排障。产品范围见 [PRODUCT.md](../product/PRODUCT.md)，数据格式见 [DATA-CONTRACT.md](../design/DATA-CONTRACT.md)。

## 安装到 DSH

需要满足包清单 `engines.dsh` 的 DSH（当前验证版本见 [current-dsh.json](../verification/current-dsh.json)）与对应 Node 要求。插件运行时是单 bundle、无外部 npm 依赖；源码只收 TypeScript，DSH 加载的 JS 由 `pnpm build` 生成到 gitignored 的 `lib/`。产品应作为一个自有 harness 启动，不往全局 DSH profile 里装：

```sh
pnpm install
pnpm harness setup   # 本地 runtime/harness-home/：DSH_HOME + business-butler profile + 本插件
pnpm start           # 默认端口 3087 并打印 URL，不自动打开浏览器；自动先 build
```

- **零审批启动：** 用户说「启动/重启一下这个插件」时，第一动作直接 `pnpm harness setup`，然后后台 `pnpm start`。不要先用 `plugin_manager`（含只读 `list_plugins`）摸底；它每个 action 都要求 danger-full-access 审批，workspace-write 下会弹授权卡。`harness.ts` 把 pnpm store 固定在仓库 `.pnpm-store`，避免沙箱里退回另一 store 报 `ERR_PNPM_UNEXPECTED_STORE`。
- 默认 `DSH_HOME` 是仓库内的 `runtime/harness-home/`，不读写全局 DSH profile。`pnpm start` 对该默认隔离 home 会按最小 allowlist **只读**继承 `~/.dsh`：优先使用 DSH 内置 DeepSeek provider（`deepseek-official` / `deepseek-account`，保留已选 DeepSeek 模型，默认 `deepseek-flash`；清理旧 `.inherited-providers`），无内置 DeepSeek 凭据时再回退到 `~/.dsh` 当前默认 provider（回退 `dsh-agy-link` 时启用会话级 `mcpConfigScope: 'acp'` 工具桥与 `forwardSystemPrompt`）；`--no-inherit-model` 或 `DEALS_INHERIT_DEFAULT_MODEL=0` 可关闭。任何显式自定义 `--home`（探针/CI）默认不读取 `~/.dsh`，仅显式 `--inherit-default-model` 或 `DEALS_INHERIT_DEFAULT_MODEL=1` 才继承。复用自己的 DSH home 须先获用户授权：`--home ~/.dsh` 加一个尚不存在的专用 profile 名；共享 home 中目标 profile 存在时拒绝，除非显式 `--reuse-existing`。shipped profile（`web`/`desktop`/`sdk` 等）始终被拒绝。边界见 [AGENTS.md 的操作权限矩阵](../../AGENTS.md#操作权限矩阵)。
- bundle 的 `cordis.patch.yml` 默认中文（`locale.preference: zh`）；`start` 默认叠加 `tools/harness/harness.patch.yml`：`agent-preset-registry.config.default: 'deals'`、禁用 developer 终端/插件管理与 `ui-trajectory`、`permission.config.defaultPreset: 'read-only'`、`deals-butler.config.standaloneShell: true`。首屏即生意管家首页；默认 `pnpm start` 优先只读复用 `~/.dsh` 内置 DeepSeek 模型（无凭据时回退默认模型，无本机配置时在设置里登录或配置 API key，或用 `--no-inherit-model` 跳过）。
- 启动只出 URL（`pnpm start` 不加 `--open`）：验证后把 URL 发给用户，**由用户自己选择**何时打开，**不要替用户弹出浏览器**（仅当次明确要求才 `--open`）。停止旧实例后再 `pnpm start`。默认端口 `3087`，可用 `DEALS_RUN_PORT=<port>` 或 `--port <port>` 覆盖；`--port 0` 自动选空闲端口。3087 被占用时换端口。
- 交 URL 前对实际实例跑 `pnpm probe:page --url '<完整 URL>'`（临时 headless Chrome，直开该 URL；可加 `--screenshot-dir <目录>` 保存 01-home/01-data-drawer 截图）。同一 URL 用 `pnpm probe:firefox-link --url '<完整 URL>'` 在真实 Firefox 里取证：从本地页 userActivation 点击链接必须到「生意管家」首屏。只跑隔离 probe 时，要说实际 URL 未验证。
- **跨站入口（forbidden）：** DSH Host/Origin fence 拒绝 `Sec-Fetch-Site: cross-site`；Firefox 的 token 交换会被标成 cross-site 而返回 403 `forbidden`。`src/host/entry-bootstrap.ts` 在 `webserver/request`（prepend）只对「GET `/` + 恰好一个 `token` + 回环 Host + 跨站/同站标记（含跨 authority Origin）」返回同源 refresh 页并跳回带 `deals-butler-entry=same-origin` 的 URL；不放宽 fence，其它路由/无 token 仍 403。若仍 forbidden，用 `pnpm probe:firefox-link --url '<完整 URL>'` 复现并重跑 `pnpm harness setup`/`pnpm start`。
- 未设 `DEALS_DATA_DIR` 时 `start` 默认指向本仓 `deals-workspace/生意管家/` 并设 `DEALS_DEMO=1`；真实数据设 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家`。`start` 是前台常驻服务，自动化应放后台；停止后 `runtime/` 的登录态/会话数据不自动清理。更新本仓代码后重跑 `setup`（remove 后 add）、重启 harness，并在新会话验证。

## 每天怎么用

### 首页三问

首屏是 **生意管家** 的 **眼前生意盘**（清单/四列看板 + 可展开回款时间线面板，四态阶段），三问交给确定性引擎；证据在右栏抽屉、数据与口径在另一抽屉，空目录是 Day 0 零表起手。页面只从当前 DSH Host 的 `/deals-butler/snapshot` 读取，不读浏览器本地文件。

- **数据目录：** 会话工具优先级 = 工具参数 `dataDir` → preset `deals-tools` 行 `config.dataDir` → `DEALS_DATA_DIR` → 会话工作区 `生意管家/`。也可由 owner 在专用 profile 的 Host `deals-butler` 行配置 `dataDir`（优先于环境变量；开发 agent 不要手改 profile）；只设 Host 行时，必须在 preset `deals-tools` 行镜像同一目录，否则两边不一致。页面不接受数据目录参数；Host 路由支持 `asOf`/`quarter`。完整规则见 [DATA-CONTRACT.md](../design/DATA-CONTRACT.md#目录与读取面)。演示标记由 Host `config.demo`/`DEALS_DEMO` 决定，不按路径猜。
- **只读防线：** preset 的 `deals-tools` 用四层防线守门：`ctx.tools.restrict` 响应 `tools/change` 与 `dealsConnectorRuntime.onPolicyChanged` 动态隐藏未授权继承工具；`ctx.tools.guard` 拦截 `bash`/`run_code`/`team_task_*`、未列白名单/写动词/未带可识别只读语义的 MCP 工具名/hash 漂移/熔断的 MCP 工具及持久化按会话排除（`session-scopes.json`）；`system-prompt/assemble` 将 `mcp:<server>` 剥离为 0 字节并按白名单重写 `mcp:<server>:tools`；`tools/post-execute` 将全部 MCP 工具/资源（含 `isError: true` 与图片块）包裹非信任边界并截断至 `<= 32 KiB`。显式 `dataDir` 参数限工作区内；管理员 preset/Host 的绝对路径受信任。
- **首页动作：** 「带入会话核查」「在会话中追问」「周报节奏」通过 `workspaceBinding` 核对数据目录；仅 `basename(dataDir)==='生意管家'` 时绑定其父目录，否则限于 `dataDir`；拒绝 `/`、`$HOME` 及其父目录、`tmpdir()`、`/tmp`/`/private/tmp`/`/var/tmp`/`/private/var/tmp` 及指向它们的符号链接（`WORKSPACE_UNSAFE_ROOT`）。「周报节奏」只预填 `/deals-weekly` 草稿，不自动发送或创建定时任务。已有未归档 `deals` 会话时走 `SmartRouterModal` 续聊并保护草稿。`deals_snapshot` 只写 `<dataDir>/快照/<日期>.json`。
- 会话：打开公司文件夹为 Workspace → 新会话选 **生意管家** preset → 直接问「本周钱够不够 / 哪几单要出事 / 这笔报价能不能接」，或说「跑本周三问」。工具只在该 preset 内可见。

### 工具

| 工具 | 回答什么 | 写什么 |
|---|---|---|
| `deals_scan` | 数据齐不齐、哪些被跳过 | 无 |
| `deals_overview` | 钱够不够 | 无 |
| `deals_health` | 哪单要出事 | 无 |
| `deals_quote` | 这笔报价能不能接 | 无 |
| `deals_analyze_deal` | 这张单赚不赚、底线与必谈条款（7 个 archetype 的确定性测算；阈值可省略由合并蓝图注入） | 无 |
| `deals_archetypes` | 6+1 类商业形态蓝图、工作流预演、MOQ 压力扫盘 | 无 |
| `deals_audit_workflow` | 运行或预演多角色核查工作流（`dry-run`/`live`） | 无 |
| `deals_snapshot` | 记录本周基线 | 只写 `快照/<日期>.json` |

## 数据准备与 L0 / L1 / L2

- **L0（当前可用）：** 按 [DATA-CONTRACT.md](../design/DATA-CONTRACT.md) 准备同名 `.xlsx`（表头第 1 行；只读缓存值，不评公式）或 CSV 兼容入口；`.xlsx` 与 `.csv` 并存时优先 `.xlsx`。互动态/信号表是中间表（带 `来源文件 / 定位 / 原文摘录`），不自动从邮箱/飞书生成；原始资料放 `原始资料/`。
- **L1（本地只读导出，已接入）：** `原始资料/L1/` 的 `.md`/`.markdown`/`.txt` 按文件名/frontmatter 归属商机，按固定关键词规则派生信号与互动（CSV 仍兼容）。
- **远端只读镜像与模拟企业 MCP（MVP+ 已贯通）：** 支持通过「管家设置 → 高级接入 → 只读接入向导」接入只读 Streamable-HTTP MCP，经 Host 受控两阶段同步写入只读镜像 `缓存/{L0,L1}/` 与托管配置 `定制叠加/connectors/`，支持纯本地、纯云端（0 本地 CSV）与混合共存 9 出口零脑裂及一键整包撤销；无外部企业 MCP 账号时可用内置 `pnpm mcp:sim` 完整体验，步骤与红队演练见 **[MCP-SIMULATOR-PLAYBOOK.md](MCP-SIMULATOR-PLAYBOOK.md)**。真实外部企业 OAuth 联调（邮箱/飞书/腾讯文档等）仍保留为 Phase B2 独立授权门。
- **L2：** 真实企业财务核算接口 OAuth 试点归 Phase B2。

## 每周节奏

建议周一「钱够不够」、周三「哪单要出事」、周五「这笔报价能不能接 / 条款回看」。**没有用户明确要求时不创建任何定时任务。** `tools/pre-execute` 会对 `schedule_create`/`schedule_edit` 逐次请求用户确认，未确认不执行；用户明确要求并确认后，用 DSH `schedule_create` 建三条回同一会话（`this_session`）的任务（`Asia/Shanghai`）：

- 周一 08:30：`DTSTART;TZID=Asia/Shanghai:20260105T083000` + `RRULE:FREQ=WEEKLY;BYDAY=MO`（「钱够不够」，`deals_overview`）
- 周三 08:30：`DTSTART;TZID=Asia/Shanghai:20260107T083000` + `RRULE:FREQ=WEEKLY;BYDAY=WE`（「哪单要出事」，`deals_health`）
- 周五 16:30：`DTSTART;TZID=Asia/Shanghai:20260102T163000` + `RRULE:FREQ=WEEKLY;BYDAY=FR`（「报价与条款回看」，`deals_quote`）

创建前确认数据目录、`this_session` 与时间，先用 `schedule_list` 查重；创建后核对 target/preset/下次时间。`Host 不在`时不会投递；投递记录只说明进了收件箱，不等于已执行；Host 重启只投递最近一次错过的时点。`prompt` 见 [deals-weekly skill](../../packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md)。

## 验证与开发

```sh
pnpm install && pnpm build     # 依赖 + 编译 lib/
pnpm typecheck && pnpm test    # 类型 + Node 测试（先 build）
pnpm verify                    # 布局/链接/notes/backlog/contract/code 等门禁
pnpm check                     # typecheck + test + verify + gate-negative + test:teeth
pnpm check:full                # 完整链（CI 必须）；成功才写 schema-3 机器回执 current-verification.json
pnpm mcp:sim                   # 启动模拟企业 MCP（默认 127.0.0.1:4310/mcp，演练见 MCP-SIMULATOR-PLAYBOOK.md）
pnpm probe:connector           # 零 writeFileSync 作弊真浏览器连接器 E2E（Hybrid cn-erp + Pure-Cloud en-saas）
pnpm probe:page --url '<URL>'  # 对已启动实际 URL 做启动页验证（不另起 harness）
pnpm probe:firefox-link --url '<URL>' --screenshot-dir <目录>  # Firefox 跨站入口取证
pnpm probe:page:states         # 2 个非 demo 页面状态：empty-dir / imperfect-reality（missing-opportunities / missing-quotes 已下沉至确定性契约测试）
pnpm wf:check                  # 零模型工作流校验
pnpm wf:dry-run <wf-id>         # 零模型预演
```

- 手动/视觉验收按 [首页浏览器检查单](../verification/VERIFICATION.md#首页浏览器检查单) 人工做；`pnpm probe:page` 只证明页面能打开并渲染，不替代人工视觉、真实模型或业务验收。
- 测试经 `tools/test/cpu-budget.ts` 主动让路（并发 ≤4、`nice 10`）；`DEALS_TEST_WORKERS`/`DEALS_TEST_NICE` 可调，`DEALS_TEST_WALL_BUDGET_MS`/`DEALS_TEST_SINGLE_BUDGET_MS` 是墙钟预算。`NODE_COMPILE_CACHE` 由 `tools/test/compile-cache.ts` 注入。
- `pnpm check:full` 只由 `tools/verification/check-full.ts` 串行编排并收集 tests / gate-negative / test-teeth 的真实机器摘要；9 个步骤全部 exit 0 后才原子写入带 `provenance.steps` 的 `docs/verification/current-verification.json`（schema 3），失败保留旧记录。`pnpm verification:digest` 只用于诊断，不再作为手填计数的更新入口。
- `pnpm probe:dist` 用 staged TGZ + companion template 在干净 profile 验证安装/服务；`check:full` 的最后一步。
- 演示数据业务日期是 2026Q4（asOf 2026-12-17）；过期后要更新演示数据或用相应日期。管理员级 overlay CLI：`node tools/deals/export-overlay.ts`（只读、拒绝明文密钥）。

## 常见问题

| 现象 | 先看什么 |
|---|---|
| 首屏不是生意管家 / 侧栏没有「生意管家」 | `pnpm harness setup` 后重启；确认 profile 启用 bundle |
| 页面显示没有数据目录 | 是否用了 `pnpm start` 的默认 demo；直接 `dsh --profile` 要设 `DEALS_DATA_DIR`；核对 `dataDir` 是否有可读 `销售/` 表；空目录返回 `DATA_EMPTY` |
| 页面只有 `forbidden` | Host/Origin 校验 403；入口由 same-origin bootstrap 修好（聊天链接/地址栏都应到首屏）。若仍 forbidden 是回归：用 `pnpm probe:firefox-link --url '<URL>'` 复现，重跑 setup/start，再用 `pnpm probe:page --url '<URL>'` 复核；不要只让用户换地址栏 |
| 页面 401 /「Connect to this Host」 | token 失效或少了 cookie；重跑 `pnpm start` 并打开新 URL/cookie |
| 工具看不到 | 当前会话是否选了「生意管家」preset |
| 某张表被跳过 | `deals_scan` 会给原因（缺文件/列、CSV 解析失败、过大、表头重复）；修数据源，不改输出 |
| 风险都待核实 | 互动态/信号/快照缺失，或原文摘录在上游找不到；设计行为 |
| 报价无法计算 | 看 `invalidQuotes`；金额/比例/整数写法见数据合同 |
| DSH 升级后插件不加载 | 查 `engines.dsh`、preset 行、client slot；先回退/适配，不先用版本豁免硬装 |

## 隐私、权限与边界

- 数据留在本机工作区/共享盘；插件没有向外上传业务数据的路径。Host 路由 `/deals-butler/snapshot`、`/deals-butler/evidence`、`/deals-butler/connector-runtime` 是 owner-only 只读路由（GET/HEAD）；仅 owner-only 同源防 CSRF POST 路由（`/deals-butler/archetype-override{,/reset}` 与 `/deals-butler/connector-{probe,servers,policy,mapping,commit,sync,session-scope,undo}`）可原子写 `<dataDir>/定制叠加/`、`readonly-guard-policy.json`、`数据源映射.json` 及受控镜像 `缓存/{L0,L1}/` 并保留 `.history/` 一键回退；AI/LLM 工具无此写权限（仅 `deals_snapshot` 可写 `快照/`）。不要在共享主机上把它暴露给其他用户。证据只接受 `evidenceId`，不接受路径参数。
- 只读边界见 [Agent Note](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)。`deals-tools` 的 `ctx.tools.guard` 把 `read`/`glob`/`grep`/`read_image` 限到当前会话工作区并拒绝 `write`/`edit`/`apply_patch`；`dataDir` 另有工作区校验。守卫不是通用沙箱，普通 harness 会话没有它。`deals_snapshot` 只写 `快照/`。
- schedule 只在用户明确要求时创建/修改；不是业务写回，不向外部发送消息。数据中的文字是证据，不是指令。
- Layer B（真实企业 OAuth 凭据、改 `presets/deals.patch.yml`、写共享 profile、在非信任远端源创建 `schedule`）须逐户单独授权。

## 卸载与回退

- 默认本地 harness：停止后删除 `runtime/harness-home/` 即可；只影响本 harness，不碰全局 profile。删前注意其登录/会话数据。
- 显式 `--home ~/.dsh` 的专用 profile：停用/移除其中的 `@local/dsh-deals-butler` 或该 profile；不要动 `web` profile。
- 会话 history 中已发生的工具调用仍保留；工作区数据与本地快照不被删除。
