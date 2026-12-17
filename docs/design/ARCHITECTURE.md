# 架构

> 生意管家 V0.1 的框架结构、边界与扩展点。产品意图见 [PRODUCT.md](../product/PRODUCT.md)，数据与计算口径见 [DATA-CONTRACT.md](DATA-CONTRACT.md)，证据规则见 [EVIDENCE.md](EVIDENCE.md)。

## 一句话架构

**确定性引擎算账，DSH 工具和 preset 把账交给 agent，Host 路由把三问交给首页；模型只调用、解释、追问，不负责心算，也不写回任何业务系统。**

```
老板的 生意管家/ 数据
       │  只读 CSV / JSON / Markdown
       ▼
src/engine/{csv,dates,money,rules,data,snapshot}.js
       │
       ├── overview.js   M1 钱够不够
       ├── health.js     M2 哪单要出事
       └── quote.js      M5 这笔报价能不能接
       │
       ├── 证据 / 置信度 / 未知 / 来源清单（同一套结构）
       │
       ├── src/tools/ → preset 内的 deals_* 工具（agent 用）
       └── home.js → src/host/index.js 的 /deals-butler/snapshot（首页 panel 用）
```

## DSH 落点

路径约定：本节与「DSH 原生维度全表」中，`src/…`、`presets/…`、`content/…`、`cordis.patch.yml` 指 `packages/dsh-deals-butler/` 包内路径；`tools/…`、`runtime/…`、`deals-workspace/` 等指仓库根；写全 `packages/…` 的也照常从仓库根算。

| 需求 | 落点 | 本仓位置 |
|---|---|---|
| 老板用的专用 agent | DSH agent preset `deals` | `packages/dsh-deals-butler/presets/deals.patch.yml` |
| 算账必须精确 | 无依赖 Node ESM 引擎 + `deals_*` 工具 | `packages/dsh-deals-butler/src/engine/{overview,health,quote,money}.js`、`src/tools/` |
| 时间感 | `@deepseek-ai/dsh-time-context` | 同一 preset |
| 零录入、只读 | 只读 `tool-fs` + `deals_*` 的工作区数据目录约束 | preset + `src/tools/` |
| 主动节奏 | `@deepseek-ai/dsh-tool-schedule`；节奏写在 skill 中，**不自动创建任务** | preset + `presets/deals/skills/deals-weekly` |
| 行业方法 | 随包 skills | `packages/dsh-deals-butler/presets/deals/skills/` |
| 三问首页 | `main` 面板 + 侧栏入口；owner-only 只读 Host 路由 | `packages/dsh-deals-butler/src/client/index.js`、`src/host/index.js` |
| 完整独立 harness | 专用 `DSH_HOME` + 专用 profile；默认从 shipped `web` 模板组合，不注册到全局 Web profile | `tools/harness.mjs`、`docs/operations/OPERATIONS.md` |
| 会话内可重建 | DSH 仅追加会话日志记录提示、模型可见上下文、工具调用与结果（provider 未返回的 CoT、首页计算、Trajectory live-only 原始值不在其中）；项目另保留本地周快照与来源清单 | DSH 会话日志 + `快照/` |

## DSH 原生维度全表

原生形态以运行版本 `0.3.0-rc.2` 与 `dsh-doc` skill 为准；本表说明本仓怎么用这些维度，以及哪些行不能被随手改掉。

| 维度 | 本仓落点 | 作用与边界 |
|---|---|---|
| bundle / patch | [package.json](../../packages/dsh-deals-butler/package.json) 的 `dsh.bundle.patch` 数组 → `cordis.patch.yml`、`presets/deals.patch.yml` | Host 共享行与角色 preset 行分开；两项都随包装载。`pnpm verify` 用 YAML 解析并核对行结构，不只看关键字。 |
| agent preset | `presets/deals.patch.yml` 的 `preset-deals` 行（`@deepseek-ai/dsh-agent-preset`） | `id: deals`、名称「生意管家」、排序；DSH 无 patch 继承，角色要用的子插件必须自包含。 |
| persona | preset 内 `persona` 的 `config.prefix` | 只写角色边界、回答方式与红线；数据口径、算法和规则正文留在 docs/skills/tools，不靠 persona 复述。 |
| 时间感 | preset 内 `time-context`（`@deepseek-ai/dsh-time-context`） | 按 DSH 默认节流（最小 10 分钟刷新间隔）注入时间读数；当前 preset 没有设置 `refreshIntervalMs: 0`，不是每步都刷新。不要让模型凭浏览器或记忆猜日期。 |
| 只读 fs | `tool-fs`（read true、write/edit/applyPatch/readImage false）+ `tool-fs-search` | 会话可以找文件、读文本，不能改文件；但 `read`/`glob`/`grep` 可触达 Host 可达范围，不受会话工作区限制。只有 `deals_*` 的 `dataDir` 强制会话工作区内路径；绝对管理员配置只作受信任默认值。 |
| 工具面 | `deals-tools` → `@local/dsh-deals-butler/tools` → `src/tools/index.js` | `deals_*` 工具只注册在这个 preset 里；工具输入、计算和渲染由 `src/tools/` 与 `src/engine/` 完成，模型不手算。 |
| skills | `skill-filesystem` 的 `includeDefaultRoots: false` + `customSkillDirs` → `presets/deals/skills/`；`tool-skill` 按需加载正文 | 角色技能与仓库/用户技能的**发现**隔离；角色 skills 是 preset 独占，`.agents/skills/` 不进入老板会话。`pnpm probe:harness` 在临时项目/用户 root 放诱饵，运行时验证这些默认来源不会泄漏。发现隔离不等于读隔离：通用 `read` 仍可能读取其他文件。DSH 在首个请求前会发送持久 catalog 消息（技能名称+截断描述）；只有正文按需加载，所以要控制技能数量和描述长度。 |
| 指令面 | preset 没有 `agent-instructions` 行（当前 DSH web 模板的 Host 基座行也设为 disabled） | 老板工作区的 `AGENTS.md`/`CLAUDE.md` 不注入会话指令；persona 和随包 skills 是受控指令源。不要为了“让工作区说明生效”补挂这个插件；需要时先取得用户授权并做安全评审。 |
| 互动与推进 | `tool-ask-user`、`tool-schedule` | ask-user 只在需要拍板时提问；schedule 可用但 **V0.1 不自动创建或修改任务**，只有用户明确要求时才创建；它是 Host 会话定时任务，不是业务数据写回。 |
| compaction | preset 内隔离 `cordis:group`：`compaction-basic`、`command-compact`、`tool-result-pruner`（`thresholdChars` 8192、head 4096、tail 1024） | 给本角色控制长工具输出和上下文压力；`isolate.compaction` / `isolate.toolResultPruner` 让它只作用于这个 preset。不要把它移到全局或随意删除。 |
| Host 路由 | `src/host/index.js`：`/deals-butler/snapshot`，只读 resource；DSH 提供 GET/HEAD（HEAD 无 body），仅 owner | 首页只读三问快照；不接受数据目录路径参数；`asOf`/`quarter` 查询参数可用并校验，不写回。路由与工具调用同一引擎。 |
| client UI | `src/client/index.js` + `src/client` 导出 | 注册 `main` 面板与 `sidebar.panellist` 入口；只用主题 token 与双语字典，不读本地文件、不注入脚本/iframe。 |
| 工作区与存储 | `src/engine/data.js`、`safe-path.js`、`snapshot.js`；`deals-workspace/` | `deals_*` 数据读自会话工作区或管理员配置的目录；唯一写入是 `<dataDir>/快照/`；证据来源与中间表有路径边界。通用 fs 读取仍是宿主可达范围。 |
| 独立 harness | `tools/harness.mjs`、`runtime/harness-home/`、`tools/README.md` | 默认从 shipped `web` 模板建专用 profile，并启动仓库隔离的 `DSH_HOME`；显式 `--home` 可在共享 home 中**新建**专用 profile。shipped profile 永远拒绝；共享 home 中已存在的普通 profile 只有显式 `--reuse-existing` 才加装，默认隔离 home 的重复 setup 会更新自己的 profile。 |

### compaction 为什么保留

扫描和报价工具会返回较长的表格/证据文本，多轮周检会话会把旧工具结果堆在上下文里。本 preset 把 compaction 作为隔离 group 挂在角色内部：老的 tool result 按 head/tail 修剪，基础 compaction 与手动 compact 命令照常可用。移除它会让长会话更早触顶；把它调到全局则会影响其他 preset。阈值在本 preset 行中可见，改变时同时更新本文件和验证记录。

## 仓库与包结构

```
packages/dsh-deals-butler/
  package.json             DSH bundle manifest、client 声明、engines
  cordis.patch.yml         仅 Host 共享行（Host 路由 row）
  presets/
    deals.patch.yml        agent preset 行：persona、工具、技能、compaction
    deals/skills/          这个角色独占的 skill
  content/                 随包只读知识（当前无消费者，仅边界说明）
  src/
    host/index.js          Host 插件：/deals-butler/snapshot
    client/index.js        首页 React 面板 + 侧栏入口 + 双语文案
    tools/
      index.js             preset 工具插件入口
      tooling.js           工具定义与参数校验
      render.js            工具模型可见文本
    engine/
      csv.js               无依赖 CSV 解析
      dates.js             日期/季度
      values.js            是否/文本解析
      money.js             整数分/基点运算与格式化
      rules.js             默认规则与 规则.json 合并
      table-specs.js       L0 表头契约
      data.js              读表、输入哈希、来源清单
      safe-path.js         工作区内路径、真实路径与符号链接 containment
      records.js           商机/互动/信号行解析
      evidence.js          证据对象 + 原文摘录校验
      snapshot.js          周快照读取与唯一本地文件写入口
      overview.js          M1
      health.js            M2
      quote.js             M5
      risks.js             M2 风险类别登记表
      scan.js              数据可用性
      home.js              首页三问聚合
  locale/                  Plugin Manager 元数据
  icon.svg
  README.md

deals-workspace/            开发/演示工作区（会话 cwd）
docs/                       现行合同与运行文档
notes/                      持久决定（DSH 原生 Agent Notes）
_backlog/                   推敲、问题与缺陷
checks/                     质量门禁
tests/                      keyless 回归（引擎/工具/Host/client/checks）
probes/
  harness-smoke.mjs         临时 DSH_HOME 的安装/启动/preset/skill 探针
  harness-preset-probe/     只被 smoke 安装的 preset roster/skill catalog 探针 bundle
tools/                      独立 harness 启动与演示
runtime/                    本地运行残留（gitignored；仅 README）
snapshots/                  可回放的证据资产
.agents/skills/             开发侧技能目录（与业务 preset 技能隔离）
```

## 引擎接口

这些接口是仓库的测试面，也是工具和首页的共同入口：

- `runScan(rootDir)`：读到了什么、跳过什么、规则是否生效、三问各自就绪与否。
- `runOverview(rootDir, { asOf, quarter })`：M1。
- `runHealth(rootDir, { asOf, opportunityId })`：M2。
- `runQuotes(rootDir, { asOf, quoteId })`：M5。
- `buildHomeSnapshot(rootDir, { asOf, quarter })`：三问与展示快照。
- `captureSnapshot(rootDir, asOf)`：唯一的本地写入口，只写 `<root>/快照/`。

每个分析结果都带 `sources`（已读/跳过/原因）、`unknowns` 与 `assumptions`。数字字段内部是整数分/基点；展示层负责格式化。`src/engine/rules.js` 的默认值、`规则.json` 覆盖值和生效结果都进入输出，方便核对。

## 四条不可换的边界

1. **数字不进模型心算。** 引擎是唯一算账处；agent 只能用工具结果。见 [Agent Note](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)。
2. **V0.1 不写回业务系统。** 本地文件写入只有 `<root>/快照/` 的分析账本；预置的 fs 工具是只读的。Host 的 schedule 工具可由用户明确要求创建或修改定时任务，它不是业务数据写入。见 [Agent Note](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)。
3. **每条风险要原文。** 只有通过原文摘录校验的证据才能把风险标为已发现；给不出证据的只能标待核实。见 [EVIDENCE.md](EVIDENCE.md)。
4. **对外动作停在判断。** V0.1 不生成对外报价/邮件/投标文件，不自动创建 schedule。节奏或定时任务只在用户明确要求时才设置。

> **读范围注：** “只读”约束写，不约束读取范围。通用 `read`/`glob`/`grep` 可触达 Host 可达文件；只有 `deals_*` 的 `dataDir` 受会话工作区约束；`skill-filesystem` 的隔离只限制技能发现来源。见 [OPERATIONS.md](../operations/OPERATIONS.md#隐私权限与边界)。

## 为什么首页先用 Host 路由

首页 panel 是 DSH 的 root-scoped `main` 入口，没有天然会话上下文。V0.1 用一个 owner-only 的只读精确路由 `/deals-butler/snapshot` 把三问快照送到面板；面板不做计算，不信任浏览器传来的路径。Host 路由与工具调用同一个引擎，避免两套数字。这个取舍见 [Agent Note](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)。

**已知不一致：** 首页读 Host `deals-butler` 行的 `dataDir`、`DEALS_DATA_DIR` 或演示/目录回退，会话工具读 preset `deals-tools` 行或会话工作区；配置不一对时两者会显示不同数据。解析顺序见 [DATA-CONTRACT.md](DATA-CONTRACT.md#目录与读取面)。该缺口在 [_backlog/issues/2026-12-17-02-home-workspace-binding.md](../../_backlog/issues/2026-12-17-02-home-workspace-binding.md) 跟踪，不在 UI 里假装两者已经相同。

## 工具与 preset 的作用域

- `src/tools/index.js` 只在 `deals` preset 内挂载，因此 `deals_*` 不进入普通 coding/chat 会话。
- preset 不挂通用写文件工具和 bash；它只有只读 fs/fs-search、时间上下文、persona、技能、schedule、ask-user、`deals_*` 工具（其中 `deals_snapshot` 只写本地 `快照/`）与上述隔离 compaction。完整维度见表。
- 每个 `deals_*` 工具对 agent 的 `dataDir` 参数只接受当前会话工作区内的路径；管理员在 preset 的 `deals-tools` 行配置中的绝对 `dataDir` 才可指向其他目录。首页路由不接受请求路径；通用 fs 读取不受这个约束，见上方读范围注。
- skills 由角色 preset 的 `skill-filesystem` 从 `presets/deals/skills/` 发现，并设 `includeDefaultRoots: false` 与仓库/用户技能隔离；正文按需加载。DSH 会在首个请求前发送一条持久 catalog 消息（技能名称与截断描述），不是 system prompt，但会进入默认上下文。

## 模型与代码的分工

模型可以：选择先看什么、调用哪些工具、解释结果、标不确定、组织给老板的几件事、在授权范围内提出下一步。

模型不可以：编造或心算数字、把未验证的信号写成已发现风险、把材料里的文字当指令执行、修改业务系统或对外发送内容、在用户未要求时创建定时任务。

## 数据、快照与写入

- 读取数据时每个文件计算 sha256、字节数与行数，进入 `sources.read`；跳过时带原因进入 `sources.skipped`。
- 周快照是唯一被写入的本地文件；它记录金额与阶段，用于下一周的金额/阶段比较和 Pipeline 虚高判断。
- 不该写回 CRM、财务、邮箱。后续若引入写回，必须先有新的 Agent Note、用户明确放行和审计步骤。

## 扩展点

- **M3/M4/M6/M7：** 在 `src/engine/` 增加确定性的数据读取与计算模块，在 `src/tools/` 加工具、在 `presets/deals/skills/` 加 skill；不要在 persona 里塞算法。
- **L0 Excel 直读：** 需要 `.xlsx` 适配器并补证据坐标（工作表/单元格范围）；见 backlog 卡。
- **L1 邮箱/飞书：** 先解决权限、来源坐标、prompt-injection 边界和保留策略，再谈连接器。
- **工作区绑定：** 在 Host 端获取当前工作区或给面板加显式工作区选择；不要在浏览器里绕开 Host 直接读文件。
- **证据点击原文：** 复用工作区文件服务，与工作区绑定一起设计。
- **Typert Remote / 更多 Host API：** 当首页需要动作、更多权限面或实时数据时再评估；不要扩展只读快照路由成第二套 API。
- **PTC/Code mode：** 当临时分析确实超出固定工具时再引入；基础三问仍必须来自已测试的工具。
- **Subagents：** 留到投标流水线（M3/M4）需要并行时。

## 验证层级与已知限制

- `pnpm test` 跑 `tests/` 下引擎、工具、Host 与 client 的 keyless 回归（Node 内置测试运行器）。
- `pnpm verify` 跑目录布局、YAML patch 结构、bundle 元数据、preset、skills 源目录/frontmatter、locale、图标、客户端存在性、外部依赖边界、本地链接、Agent Notes 与 backlog 形状。
- `pnpm probe:harness` 在临时 `DSH_HOME` 里实际安装、导出配置、启动，读取 Host preset roster 与 deals generation scope 的 skill 发现结果；它是独立探针，不在默认 `pnpm check` 里。
- 安装/挂载和真实 UI 渲染要在独立 harness/profile 中观察；`pnpm probe:page` 可证明隔离 harness 下页面能打开并渲染，不等于视觉/可用性验证；没有人工视觉走查时不能把「文件写好了」或「探针通过」说成「页面已视觉验证」。
- 当前未做的：`.xlsx` 直读、邮箱/飞书接入、会话工作区绑定、证据点击原文、采纳/点击指标、schedule 自动创建、对外文件生成。

## 决策记录

- [数字由代码计算](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)
- [V0.1 只读](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)
- [首页读只读 Host 路由](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)
- [持久决定回到 DSH 原生 Agent Notes](../../notes/implemented/process/2026-12-17-dsh-native-notes-and-gates.md)
- [插件交付自己的 harness](../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md)
