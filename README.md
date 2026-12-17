# 生意管家 V0.1

给老板本人用的只读生意参谋，装在 DeepSeek Harness（DSH）里。它从老板现有的文件夹里读商机、合同、回款、互动态、信号和报价单，回答三个问题：

1. **钱够不够**
2. **哪单要出事**
3. **这笔报价能不能接**

它不是一个聊天框，也不是一堆仪表盘：数字由确定性代码计算，每条判断带出处与置信度，读不到就明说读不到。V0.1 只读、只判断，不写回 CRM/财务/邮箱，不发邮件，不提交标书，也不生成对外文件。

> 当前阶段与下一步只从 [ROADMAP 的「当前阶段」](docs/product/ROADMAP.md#当前阶段) 读；本文件不复述状态。

## 当前交付

- 一个可安装的 DSH bundle：`packages/dsh-deals-butler`
  - 侧栏「生意管家」三问首页（`main` 面板）
  - agent preset「生意管家」：只读 fs、随包 skills、`deals_*` 工具
  - owner-only 只读 Host 路由 `/deals-butler/snapshot`
  - 双语 Plugin Manager 元数据与图标
- 确定性引擎：M1 生意总览、M2 商机体检、M5 报价算账、周快照、证据校验
- L0 演示工作区：`deals-workspace/`
- 独立 harness 启动脚本：`node tools/harness.mjs setup` / `start`（隔离的 `DSH_HOME` 与专用 profile，不修改全局 DSH profile）
- 文档、DSH 原生 Agent Notes、术语表、运行时单测与仓库结构检查

> 当前版本是脚手架：数据入口先读取 CSV/JSON/Markdown，`.xlsx` 直读、邮箱/飞书接入、工作区绑定、证据点开原文等仍在 backlog 中。V0.1 的边界见 [PRODUCT.md](docs/product/PRODUCT.md) 与 [ROADMAP.md](docs/product/ROADMAP.md)。

这里的「不要求老板填表」是指不新增业务录入动作；L0 的互动态/信号表目前是中间表，V0.1 还没有从邮箱、飞书或会议纪要自动抽取它们（见 [L1 采证边界](_backlog/issues/2026-12-17-05-l1-evidence-intake.md)）。这也是为什么它还不是一个端到端零录入的产品。

## 快速开始

需要已安装的 DSH（当前按 `0.3.0-rc.2` 验证）与 Node `>=22.19`；本机命令行可用 `pnpm`。

```sh
# 1. 建一个专用 harness：本地 DSH_HOME + 专用 profile + 本仓插件
node tools/harness.mjs setup

# 2. 启动
node tools/harness.mjs start
```

`start` 是前台长驻 Web 服务；自动化请放后台或另一个终端。默认 harness 在 `runtime/harness-home/`，有自己的 `DSH_HOME` 与 `business-butler` profile，不触碰全局 profile；`start` 未设 `DEALS_DATA_DIR` 时指向仓库演示目录。看真实数据设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家`。复用自己 DSH home 的登录态需用户明确授权并指定专用 profile；`web`/`desktop`/`sdk` 等 shipped profile 始终拒绝。更多安装、排障与回退见 [OPERATIONS.md](docs/operations/OPERATIONS.md)。

启动后打开终端打印的本机 URL；侧栏出现「生意管家」。新建会话时 Workspace 选 `deals-workspace/`，agent preset 选「生意管家」，直接问「跑本周三问」。

### 不用页面，先在终端看演示

```sh
node tools/demo.mjs --asOf 2026-12-17
```

它会用演示数据打印三问结果、证据和必须谈的条款。

### 开发验证

```sh
pnpm install                 # 首次运行：装门禁用的 YAML 与组件测试用 React/ReactDOM（插件运行时无依赖）
pnpm check                   # test + verify + gate-negative 的完整本地门禁
pnpm probe:harness           # 临时 DSH_HOME 的安装/启动/preset 挂载、实时 skill 发现与 preset 工具可见性（需要已安装 DSH）
pnpm probe:page              # 隔离 harness + 临时 Chrome profile 的页面渲染探针（需要 DSH 与 Chrome）
```

完整命令（test/verify/notes/backlog/gate:negative）见 [OPERATIONS.md](docs/operations/OPERATIONS.md#验证与开发)。`pnpm verify` 与 `pnpm test` 不能替代真安装与真页面观察；`pnpm probe:page` 只能证明页面能打开并渲染，视觉/可用性仍需按 [首页浏览器检查单](docs/verification/VERIFICATION.md#首页浏览器检查单) 人工检查；没有人工视觉走查时标为未验证。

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

演示数据在 `deals-workspace/生意管家/`。会话工具与首页面板的解析顺序见 [DATA-CONTRACT.md#目录与读取面](docs/design/DATA-CONTRACT.md#目录与读取面)；当前两者可能读不同目录（02 待落地会统一为单一公司目录 + `DEALS_DATA_DIR`）。字段、金额单位、规则文件、计算公式与快照格式见 [DATA-CONTRACT.md](docs/design/DATA-CONTRACT.md)；证据与置信度见 [EVIDENCE.md](docs/design/EVIDENCE.md)；安装、每周节奏与排障见 [OPERATIONS.md](docs/operations/OPERATIONS.md)。

## 目录结构

| 路径 | 作用 |
|---|---|
| [`packages/dsh-deals-butler/`](packages/dsh-deals-butler/README.md) | 唯一自写插件包；下面再分 host/client/tools/engine/presets/content |
| `deals-workspace/` | 开发与演示工作区（会话 cwd）；含 `生意管家/` L0 数据 |
| `docs/` | 现行产品、设计/合同、运营与验证记录；按 `product/`、`design/`、`operations/`、`verification/` 分层，子目录 README 是入口 |
| `notes/` | DSH 原生 Agent Notes：`proposed/implemented/rejected` × 六类的持久决定、被否决的方案与代价 |
| `_backlog/` | 推敲、问题、缺陷、研究与触发条件 |
| `checks/` | 质量门禁：布局、YAML patch、bundle/preset、skills、链接、notes、backlog、被跟踪文件卫生 |
| `tests/` | keyless 回归：引擎/工具/Host/client/checks |
| `probes/` | 运行态探针：`harness-smoke.mjs`、`page-smoke.mjs` 与 `harness-preset-probe/` |
| `tools/` | 独立 harness 启动与终端演示 |
| `runtime/` | 运行残留（harness `DSH_HOME`、日志），gitignored |
| `snapshots/` | 可回放的证据资产位置（当前仅 README，尚无资产） |
| `.agents/skills/` | 开发侧技能（`deals-issue-landing`、`deals-bug-fix`、`deals-gates`），和业务 preset 技能隔离 |

插件包内的职责见 [packages/dsh-deals-butler/README.md](packages/dsh-deals-butler/README.md)。

## 研发流程

仓库常驻指令见 [AGENTS.md](AGENTS.md)；backlog 流程见 [_backlog/README.md](_backlog/README.md) 与 [_backlog/AGENTS.md](_backlog/AGENTS.md)；持久决定见 [notes/](notes/README.md)，术语见 [GLOSSARY.md](docs/GLOSSARY.md)。当前交付验证见 [VERIFICATION.md](docs/verification/VERIFICATION.md)；操作授权见 [AGENTS.md 的操作权限矩阵](AGENTS.md#操作权限矩阵)。

## 边界

- 只读、只判断；本地文件只写周快照，Host 定时提醒只在用户明确要求时创建。
- 只读 fs 不是工作区读取隔离：通用 `read`/`glob`/`grep` 可触达 Host 可达文件，只有 `deals_*` 的 `dataDir` 受工作区约束。见 [ARCHITECTURE.md](docs/design/ARCHITECTURE.md)。
- 数字必须由代码算，模型不得心算，见 [Agent Note](notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)。
- 对外动作只停在内部判断与谈判要点；发邮件、发报价、提交标书必须由人操作。
- 不做 CRM、不做全自动投标、不管 HR/财务记账；V1 前不做多租户。
- 不承诺预测准确率；卖点是每条结论能查到出处。
