# 生意管家 V0.1

给老板本人用的只读生意参谋，装在 DeepSeek Harness（DSH）里。它从老板现有的文件夹里读商机、合同、回款、互动态、信号和报价单，回答三个问题：

1. **钱够不够**
2. **哪单要出事**
3. **这笔报价能不能接**

它不是一个聊天框，也不是一堆仪表盘：数字由确定性代码计算，每条判断带出处与置信度，读不到就明说读不到。V0.1 只读、只判断，不写回 CRM/财务/邮箱，不发邮件，不提交标书，也不生成对外文件。

> 当前阶段与下一步只从 [ROADMAP 的「当前阶段」](docs/product/ROADMAP.md#当前阶段) 读；本文件不复述状态。

## 当前交付

- 一个可安装的 DSH bundle：`packages/dsh-deals-butler`
  - 「生意管家」三问首页（`main` 面板；启动时默认选中，侧栏可切换）
  - agent preset「生意管家」：只读 fs、随包 skills、`deals_*` 工具
  - owner-only Host 路由：只读 `/deals-butler/snapshot` 与 `/deals-butler/evidence`（证据抽屉按 ID 打开原文），以及 owner-only 同源防 CSRF 的 `POST /deals-butler/archetype-override` 与 `POST /deals-butler/archetype-override/reset`（经校验原子写入 `定制叠加/` 并支持回退）
  - 随仓 Layer 2 伴生模板：`packages/dsh-deals-companion-template/`（零运行时依赖、不覆盖 `preset-deals`）
  - 双语 Plugin Manager 元数据与图标
- 确定性引擎：CSV 与受限 `.xlsx` 解析、M1 生意总览、M2 商机体检、M5 报价算账、L1 本地导出关键词派生、周快照、证据校验与原文读取
- L0/L1 演示工作区：`deals-workspace/`
- 独立 harness：`pnpm harness setup` 建好隔离的 `DSH_HOME` 与专用 profile，`pnpm start` 启动并直接进入首页（自动选端口、不自动打开浏览器、不修改全局 DSH profile）
- 仓库源码全部 TypeScript；`pnpm build` 生成 DSH 加载的 `lib/`（构建产物，gitignored）
- 周节奏创建流程：`deals-weekly` skill / OPERATIONS 写明专用会话 `this_session` 与三条时间；隔离 schedule 探针；不自动创建真实任务
- 验收指标：V0.1 纸面/JSON 模板与只读统计工具；不自动记录点击/采纳、不落本地账本、不做仪表盘
- 文档、DSH 原生 Agent Notes、术语表、运行时单测与仓库结构检查

> V0.1 阶段一已交付：L0 读取 CSV、同名 `.xlsx`（受限）、JSON 与 Markdown，L1 读取 `原始资料/L1/` 的本地只读导出；证据可打开原文；周节奏创建流程与隔离探针、验收纸面载体已交付。邮箱/飞书连接器等仍在 backlog；真实老板数据/真实来源授权/真实用户 schedule 创建等未验证。V0.1 的边界见 [PRODUCT.md](docs/product/PRODUCT.md) 与 [ROADMAP.md](docs/product/ROADMAP.md)。

这里的「不要求老板填表」是指不新增业务录入动作；本地 `原始资料/L1/` 的会议纪要/邮件导出已能由引擎按关键词规则只读派生信号与互动（见 [L1 采证边界](_backlog/_archived/settled_issues/2026-12-17-05-l1-evidence-intake.md)）。邮箱/飞书连接器与真实来源授权仍未接入，所以它还不是端到端零录入的产品。

发布暂存：`pnpm build:dist` 生成 `_dist/`（可安装 bundle 目录、npm 风格 TGZ、发布 README 与 `SHA256SUMS`）；`_dist/README.md` 是生成物，运行后读取。私有仓，不对外发布。

## 快速开始

需要已安装的 DSH（当前验证版本读 [current-dsh.json](docs/verification/current-dsh.json)，安装门槛见包清单的 `engines.dsh`）与对应的 Node 要求；本机命令行可用 `pnpm`。源码是 TypeScript，先安装根依赖（构建用 TypeScript，运行时插件无外部依赖）：

```sh
# 0. 若尚未安装 DSH（当前验证版本 0.3.0-rc.4）
npm install --global @deepseek-ai/dsh@0.3.0-rc.4

pnpm install

# 1. 建一个专用 harness：本地 DSH_HOME + 专用 profile + 本仓插件（首次）
pnpm harness setup

# 2. 启动；自动选空闲端口并打印 URL（不自动打开浏览器）
pnpm start
```

`pnpm harness setup` 与 `pnpm start` 都会先 `pnpm build`。若直接运行 `node tools/harness/harness.ts`，请先自己跑 `pnpm build`。手写源码、测试、工具和探针只收 `.ts`/`.d.ts`；DSH 插件要加载的 JS 是 `lib/` 构建产物，不提交、不手改。

`start` 是前台长驻 Web 服务；默认不打开浏览器，只打印本机 URL。**给用户的启动只出 URL，由用户自己选择打开**：用 `pnpm start`，不要加 `--open`（只有用户当次明确要求才自动打开）。自动化请放后台或另一个终端。它默认用系统分配的空闲端口，不抢占本机其他 DSH 的端口；需要固定端口时用 `pnpm start --port <port>`。默认 harness 在 `runtime/harness-home/`，有自己的 `DSH_HOME` 与 `business-butler` profile，不触碰全局 profile；`start` 未设 `DEALS_DATA_DIR` 时指向仓库演示目录。看真实数据设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家`。默认不读取 `~/.dsh` 的凭据；只有显式 `--inherit-default-model`（或 `DEALS_INHERIT_DEFAULT_MODEL=1`）才按最小 allowlist 只读继承当前默认模型 provider 的凭据引用到隔离 home，`--no-inherit-model` 优先。把插件装进已有/共享/全局 profile 仍需用户明确授权；`web`/`desktop`/`sdk` 等 shipped profile 始终拒绝。更多安装、排障与回退见 [OPERATIONS.md](docs/operations/OPERATIONS.md)。

把打印的 URL 交出去之前，先跑 `pnpm probe:page --url '<完整 URL>'` 验证这个实际实例的首屏；它不另起 harness，token 不落盘、日志脱敏。启动 URL 从聊天里点（同站/跨站）或地址栏直开都应到「生意管家」首屏：host 的 same-origin bootstrap 处理 token 入口的跨站标记。若页面只有 `forbidden`，那是回归（DSH Host/Origin fence，不是插件报错），用 `pnpm probe:firefox-link --url '<完整 URL>'` 复现并报告。

harness 的 `start` 会叠加 `tools/harness/harness.patch.yml`，不自动弹出模型登录引导；打开修复后的 URL 首屏就是「本周三问」首页。默认不继承 `~/.dsh` 登录态；要跑模型会话请在设置里登录或配置 API key（显式 `--inherit-default-model` 时才按最小 allowlist 继承当前默认 provider）。更新插件文件后先重跑 `pnpm harness setup`（会重新安装本包），再重启 harness。

打开终端打印的本机 URL；首屏是「生意管家」首页，侧栏也能切换。新建会话时 Workspace 选 `deals-workspace/`，agent preset 选「生意管家」，直接问「跑本周三问」。

### 不用页面，先在终端看演示

```sh
node tools/deals/demo.ts --asOf 2026-12-17
```

它会用演示数据打印三问结果、证据和必须谈的条款。

### 开发验证

```sh
pnpm install                 # 首次运行：TypeScript 编译器、YAML、React/ReactDOM（插件运行时无依赖）
pnpm typecheck               # 全部 TS 源的类型检查
pnpm build                   # 编译插件与探针到 gitignored lib/
pnpm check                   # typecheck + test + verify + gate-negative 的快速静态门禁
pnpm check:full              # check + probe:dsh-contract/harness/page/page:states/v2/overlay/schedule/ledger-refresh + staged TGZ 的完整首跑门禁
pnpm probe:harness           # 临时 DSH_HOME 的安装/启动/preset 挂载、实时 skill 发现与 preset + 真实 deals agent 工具可见性（需要已安装 DSH）
pnpm probe:page              # 隔离 harness + 临时 Chrome profile 的页面渲染探针（需要 DSH 与 Chrome）
pnpm probe:page --url '<URL>'  # 对已启动的实际 URL 做启动页验证（不另起 harness；需要 Chrome）
pnpm probe:page:states       # 非 demo 页面状态门：missing-opportunities、empty-dir、missing-quotes、imperfect-reality
pnpm probe:page:inspect --fixture missing-quotes   # 真实页面状态探索（fixture/自定义 data dir/离线刷新）
pnpm bug:new ...             # 建缺陷卡（自动取号、写 source、更新索引；见 _backlog/bugs/README.md）
pnpm bug:stats               # 按来源/级别/状态汇总活跃 bug
```

完整命令（test/verify/notes/backlog/gate:negative）见 [OPERATIONS.md](docs/operations/OPERATIONS.md#验证与开发)。`pnpm verify`、`pnpm check` 不能替代真安装与真页面观察；`pnpm check:full` 还会跑 `probe:dsh-contract`、`probe:harness`、`probe:page`、`probe:page:states`、`probe:v2`、`probe:overlay`、`probe:schedule`、`probe:ledger-refresh` 与 staged TGZ，CI 也跑这一条。`pnpm probe:page` 只能证明页面能打开并渲染，视觉/可用性仍需按 [首页浏览器检查单](docs/verification/VERIFICATION.md#首页浏览器检查单) 人工检查；没有人工视觉走查时标为未验证。

`pnpm test` 与 `pnpm test:raw` 默认限制 `node:test` 并发并幂等降为 `nice 10`，给同机多仓、DSH 与浏览器让路；`DEALS_TEST_WORKERS` / `DEALS_TEST_NICE` 可覆盖，细节见 [tests/README.md](tests/README.md)。

## 为什么是这个结构

四条产品原则对应四个工程约束：

| 原则 | 工程落点 |
|---|---|
| 零录入 | 只读现有文件；缺文件/缺列/原文找不到都报告出来，不用默认值填 |
| 有账本 | 数字与判断进入同一套证据结构；只有原文校验通过的风险才能标为已发现 |
| 懂分寸 | 预设不挂通用写文件工具（`deals_snapshot` 只写本地 `快照/`）；对外动作停在内部判断；只读边界见 [Agent Note](notes/implemented/architecture/2026-12-17-read-only-until-v1.md) |
| 有节奏 | 节奏写在 skill 里；schedule 工具只在用户明确要求时使用 |

详细分层、DSH 映射与已知不一致见 [ARCHITECTURE.md](docs/design/ARCHITECTURE.md)。

## 数据在哪里

演示数据在 `deals-workspace/生意管家/`。会话工具与首页面板的解析顺序见 [DATA-CONTRACT.md#目录与读取面](docs/design/DATA-CONTRACT.md#目录与读取面)；V0.1 用单一公司目录 + `DEALS_DATA_DIR` 作为统一设置（只设置 Host `dataDir` 时需镜像 preset 行，否则不保证两边一致）。字段、金额单位、规则文件、计算公式与快照格式见 [DATA-CONTRACT.md](docs/design/DATA-CONTRACT.md)；证据与置信度见 [EVIDENCE.md](docs/design/EVIDENCE.md)；安装、每周节奏与排障见 [OPERATIONS.md](docs/operations/OPERATIONS.md)。

## 目录结构

| 路径 | 作用 |
|---|---|
| [`packages/dsh-deals-butler/`](packages/dsh-deals-butler/README.md) | 唯一主插件包；下面再分 host/client/tools/engine/presets/archetypes |
| `packages/dsh-deals-companion-template/` | Layer 2 伴生 bundle 零依赖模板（接入 `ctx.dealsArchetypes`，不覆盖 `preset-deals`） |
| `deals-workspace/` | 开发与演示工作区（会话 cwd）；含 `生意管家/` L0 数据 |
| `docs/` | 现行产品、设计/合同、运营与验证记录；按 `product/`、`design/`、`operations/`、`verification/` 分层，子目录 README 是入口 |
| `notes/` | DSH 原生 Agent Notes：`proposed/implemented/rejected` × 六类的持久决定、被否决的方案与代价 |
| `_backlog/` | 推敲、问题、缺陷、研究与触发条件 |
| `checks/` | 质量门禁：根入口 `verify.ts`/`gate-negative.ts`，下分 `lib/` 与 `rules/`（详见 [`checks/README.md`](checks/README.md)） |
| `tests/` | keyless 回归：引擎/工具/Host/client/checks |
| `probes/` | 运行态探针：按 `dsh/`、`browser/`、`e2e/`、`behavior-eval/`、`bundles/`、`shared/` 分层（详见 [`probes/README.md`](probes/README.md)） |
| `tools/` | 开发与运行工具：按 `harness/`、`build/`、`test/`、`deals/`、`governance/` 分层（详见 [`tools/README.md`](tools/README.md)） |
| `runtime/` | 运行残留（harness `DSH_HOME`、日志），gitignored |
| `.agents/skills/` | 开发侧技能（`deals-bug-fix`、`deals-bug-hunt`、`deals-gates`、`deals-issue-landing`、`deals-run`、`deals-tdd-bdd`），和业务 preset 技能隔离 |

插件包内的职责见 [packages/dsh-deals-butler/README.md](packages/dsh-deals-butler/README.md)。

## 研发流程

仓库常驻指令见 [AGENTS.md](AGENTS.md)；开发宪章（先红后绿、agent 行为 BDD）见 [CHARTER.md](CHARTER.md)；backlog 流程见 [_backlog/README.md](_backlog/README.md) 与 [_backlog/AGENTS.md](_backlog/AGENTS.md)；持久决定见 [notes/](notes/README.md)，术语见 [GLOSSARY.md](docs/GLOSSARY.md)。当前交付验证见 [VERIFICATION.md](docs/verification/VERIFICATION.md)；操作授权见 [AGENTS.md 的操作权限矩阵](AGENTS.md#操作权限矩阵)。

## 边界

- 只读、只判断：不写回 CRM/财务/邮箱；AI/LLM 工具的本地写入只有周快照，另有老板在后台工作室显式点击触发的 owner-only Host POST 保存 `定制叠加/`（AI 工具不可调用）；Host 定时提醒只在用户明确要求时创建。
- 通用 `read`/`glob`/`grep` 由会话语义 guard 限制在当前工作区内；写工具被拒绝，`deals_*` 的 `dataDir` 另有工作区校验。见 [ARCHITECTURE.md](docs/design/ARCHITECTURE.md)。
- 数字必须由代码算，模型不得心算，见 [Agent Note](notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)。
- 对外动作只停在内部判断与谈判要点；发邮件、发报价、提交标书必须由人操作。
- 不做 CRM、不做全自动投标、不管 HR/财务记账；V1 前不做多租户。
- 不承诺预测准确率；卖点是每条结论能查到出处。
