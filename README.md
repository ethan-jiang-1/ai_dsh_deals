# 生意管家 V0.1

给老板本人用的只读生意参谋，装在 DeepSeek Harness（DSH）里。它从老板现有的文件夹里读商机、合同、回款、互动态、信号和报价单，回答三个问题：

1. **钱够不够**
2. **哪单要出事**
3. **这笔报价能不能接**

它不是一个聊天框，也不是一堆仪表盘：数字由确定性代码计算，每条判断带出处与置信度，读不到就明说读不到。V0.1 只读、只判断，不写回 CRM/财务/邮箱，不发邮件，不提交标书，也不生成对外文件。

> 当前阶段与下一步只从 [ROADMAP 的「当前阶段」](docs/ROADMAP.md#当前阶段) 读；本文件不复述状态。

## 当前交付

- 一个可安装的 DSH bundle：`packages/dsh-deals-butler`
  - 侧栏「生意管家」三问首页（`main` 面板）
  - agent preset「生意管家」：只读 fs、随包 skills、`deals_*` 工具
  - owner-only 只读 Host 路由 `/deals-butler/snapshot`
  - 双语 Plugin Manager 元数据与图标
- 确定性引擎：M1 生意总览、M2 商机体检、M5 报价算账、周快照、证据校验
- L0 演示工作区：`deals-workspace/`
- 独立 harness 启动脚本：`node tools/harness.mjs setup` / `start`（隔离的 `DSH_HOME` 与专用 profile，不修改全局 DSH profile）
- 参考外部研究项目 `ai_dsh_deep_research` 的 backlog 做法（仅历史参考；本仓协议以 `_backlog/README.md` 为准）：`_backlog/`
- 文档、DSH 原生 Agent Notes、术语表、运行时单测与仓库结构检查

> 当前版本是脚手架：数据入口先读取 CSV/JSON/Markdown，`.xlsx` 直读、邮箱/飞书接入、工作区绑定、证据点开原文等仍在 backlog 中。V0.1 的边界见 [PRODUCT.md](docs/PRODUCT.md) 与 [ROADMAP.md](docs/ROADMAP.md)。

这里的「不要求老板填表」是指不新增业务录入动作；L0 的互动态/信号表目前是中间表，V0.1 还没有从邮箱、飞书或会议纪要自动抽取它们（见 [L1 采证边界](_backlog/issues/2026-12-17-05-l1-evidence-intake.md)）。这也是为什么它还不是一个端到端零录入的产品。

## 快速开始

需要已安装的 DSH（当前按 `0.3.0-rc.2` 验证）与 Node `>=22.19`；本机命令行可用 `pnpm`。

```sh
# 1. 建一个专用 harness：本地 DSH_HOME + 专用 profile + 本仓插件
node tools/harness.mjs setup

# 2. 启动
node tools/harness.mjs start
```

`start` 是前台长驻的 Web 服务，会占用当前终端直到 Ctrl+C；自动化和 agent 请在后台任务或另一个终端运行，不要等待它自行退出。停止服务不会自动清理 `runtime/harness-home/` 里的登录态和会话数据。

默认 harness 放在仓库内的 `runtime/harness-home/`：它有自己的 `DSH_HOME` 和 `business-butler` profile，不触碰现有全局 DSH profile，也不要求把插件装进当前 Web profile。模型登录/凭据在这个 harness 内配置；首启不需要凭据，跑会话需要。

`tools/harness.mjs start` 在 `DEALS_DATA_DIR` 未设置时，会把本仓 `deals-workspace/生意管家/` 交给首页面板作为演示数据；要看真实数据，设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家` 后再启动。

如果你确实想复用自己 DSH home 的登录态，可以先取得用户明确授权，再显式指定 `--home ~/.dsh` 和一个尚不存在的专用 profile 名；脚本只会在那里新建 profile。共享 DSH home 中目标 profile 已存在时，`setup` 会拒绝，除非显式加 `--reuse-existing`；`web`、`desktop`、`sdk` 等 shipped profile 始终拒绝。不要把插件装进全局的 `web` profile。

启动后打开终端打印的本机 URL；侧栏会出现「生意管家」，首页读取 Host `deals-butler` 行的 `dataDir` 或 `DEALS_DATA_DIR`（本仓 harness 的 `start` 默认注入演示目录）。新建会话时，Workspace 选 `deals-workspace/`，agent preset 选「生意管家」，直接问「跑本周三问」。

### 不用页面，先在终端看演示

```sh
node tools/demo.mjs --asOf 2026-12-17
```

它会用演示数据打印三问结果、证据和必须谈的条款。

### 开发验证

```sh
pnpm install                 # 首次运行：装门禁用的 YAML 与组件测试用 React/ReactDOM（插件运行时无依赖）
pnpm test                    # 引擎、工具、快照与客户端组件渲染的确定性测试
pnpm verify                  # 目录布局、YAML patch 结构、preset、skills 源目录、locale、图标、链接、notes、backlog
pnpm notes:verify            # DSH 原生 Agent Note 生命周期/类别/格式门禁
pnpm check                   # test + verify 的完整本地门禁
pnpm backlog:verify          # 只检查 backlog 结构
pnpm gate:negative           # 临时副本里确认门禁会抓住计数、索引/活跃倾向、外部 import 和 agent-instructions 的反例
pnpm probe:harness           # 临时 DSH_HOME 的安装/启动/preset 挂载与实时 skill 发现（需要已安装 DSH）
```

`pnpm verify` 与 `pnpm test` 不能替代真安装与真页面观察；当前环境若没有浏览器控制，页面渲染的结论只能标为未验证。真实页面按 [首页浏览器检查单](docs/VERIFICATION.md#首页浏览器检查单) 逐项检查。

## 为什么是这个结构

四条产品原则对应四个工程约束：

| 原则 | 工程落点 |
|---|---|
| 零录入 | 只读现有文件；缺文件/缺列/原文找不到都报告出来，不用默认值填 |
| 有账本 | 数字与判断进入同一套证据结构；只有原文校验通过的风险才能标为已发现 |
| 懂分寸 | 预设不挂通用写文件工具（`deals_snapshot` 只写本地 `快照/`）；对外动作停在内部判断；只读边界见 [Agent Note](notes/implemented/architecture/2026-12-17-read-only-until-v1.md) |
| 有节奏 | 节奏写在 skill 里；schedule 工具只在用户明确要求时使用 |

详细分层、DSH 映射与已知不一致见 [ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 数据在哪里

演示数据在 `deals-workspace/生意管家/`。真实使用时：

- **会话工具**默认读当前会话工作区的 `生意管家/`；优先级是工具参数 `dataDir`（只能工作区内相对路径）→ preset 的 `deals-tools` 行 `config.dataDir` → 工作区 `生意管家/`。
- **首页面板**读 Host `deals-butler` 行的 `config.dataDir`，否则 `DEALS_DATA_DIR`，再按仓库演示目录 / `<cwd>/生意管家` 回退。`tools/harness.mjs start` 在未设置时会自动指向 `deals-workspace/生意管家/`；直接以 `dsh --profile ...` 启动时请显式设置环境变量或由管理员配置 Host 行，不保证能找到演示目录。Host 行 `dataDir` 属于专用 profile 的管理员配置，开发 agent 不手改 profile。它不接受数据目录路径参数；Host 路由的 `asOf`/`quarter` 查询参数可用。完整解析顺序见 [DATA-CONTRACT.md](docs/DATA-CONTRACT.md#目录与读取面)。
- 两边暂时是两个读取面，可能指向不同目录；这是已知缺口，见 [backlog](_backlog/issues/2026-12-17-02-home-workspace-binding.md)。

字段、金额单位、规则文件、计算公式和快照格式见 [DATA-CONTRACT.md](docs/DATA-CONTRACT.md)；证据与置信度见 [EVIDENCE.md](docs/EVIDENCE.md)；安装、每周节奏与排障见 [OPERATIONS.md](docs/OPERATIONS.md)。

## 目录结构

| 路径 | 作用 |
|---|---|
| [`packages/dsh-deals-butler/`](packages/dsh-deals-butler/README.md) | 唯一自写插件包；下面再分 host/client/tools/engine/presets/content |
| `deals-workspace/` | 开发与演示工作区（会话 cwd）；含 `生意管家/` L0 数据 |
| `docs/` | 现行产品、架构、数据、证据、运营、路线图与验证记录 |
| `notes/` | DSH 原生 Agent Notes：持久决定、被否决的方案与代价 |
| `_backlog/` | 推敲、问题、缺陷、研究与触发条件 |
| `checks/` | 质量门禁：布局、YAML patch、bundle/preset、skills 源目录、链接、notes、backlog |
| `tests/` | keyless 回归：引擎/工具/Host/client/checks |
| `probes/` | 运行态探针：`harness-smoke.mjs` 与 `harness-preset-probe/` |
| `tools/` | 独立 harness 启动与终端演示 |
| `runtime/` | 运行残留（harness `DSH_HOME`、日志），gitignored |
| `snapshots/` | 可回放的证据资产位置（当前仅 README，尚无资产） |
| `.agents/skills/` | 开发侧技能目录（当前仅 README），和业务 preset 技能隔离 |

插件包内的职责：

```text
packages/dsh-deals-butler/
  cordis.patch.yml              Host 共享行
  presets/
    deals.patch.yml             「生意管家」agent preset
    deals/skills/               角色独占的 skills
  src/host/                     Host 路由 /deals-butler/snapshot
  src/client/                   三问首页面板与侧栏入口
  src/tools/                    preset 工具适配与渲染
  src/engine/                   确定性算账、数据、证据、快照
  content/                      随包只读知识（当前无消费者，仅 README）
  locale/                       中英 Plugin Manager 元数据
```

## 研发流程

直接由用户授权的工作按授权范围执行，backlog 不是实施前置门。需要澄清、查证或留下判断的事记在 `_backlog/`：先找已有 issue；缺事实就查证/做探针；结论与验收写回卡片；按去向关闭。已结卡用 `git mv` 进入归档池，不重开。详见 [_backlog/README.md](_backlog/README.md) 与 [_backlog/AGENTS.md](_backlog/AGENTS.md)。

仓库常驻指令（给接手的 agent）见 [AGENTS.md](AGENTS.md)。术语见 [GLOSSARY.md](GLOSSARY.md)。持久决定见 [notes/](notes/README.md)。

当前交付实际跑过的验证与未验证边界见 [VERIFICATION.md](docs/VERIFICATION.md)。

操作授权（隔离验证、profile 写入、提交/推送）见 [AGENTS.md 的操作权限矩阵](AGENTS.md#操作权限矩阵)。

## 边界

- 只读、只判断；本地文件只写周快照，Host 定时提醒只在用户明确要求时创建。
- 只读 fs 不是工作区读取隔离：通用 `read`/`glob`/`grep` 可触达 Host 可达文件，只有 `deals_*` 的 `dataDir` 受工作区约束。见 [ARCHITECTURE.md](docs/ARCHITECTURE.md)。
- 数字必须由代码算，模型不得心算，见 [Agent Note](notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)。
- 对外动作只停在内部判断与谈判要点；发邮件、发报价、提交标书必须由人操作。
- 不做 CRM、不做全自动投标、不管 HR/财务记账；V1 前不做多租户。
- 不承诺预测准确率；卖点是每条结论能查到出处。
