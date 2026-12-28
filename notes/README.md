# Agent Notes

这里只放一种设计文档：**Agent Note**。一篇 Note 记录一个影响本仓的长期决定——为什么选它、放弃了什么、后果是什么。代码和现行合同解释不了的部分写在这里。

机制参考 DSH 仓库的 `.agents/notes/README.md`（上游文档不在本仓，只作来源；本仓格式以本文件与 `pnpm notes:verify` 为准）；本仓保留相同的生命周期、分类和格式，偏差登记在文末。

## 与 backlog、`docs/` 的分工

- **`_backlog/`**：推敲与待办。问题、证据、选项、验收和没定的判断住在这里。
- **`docs/`**：现行行为、合同与运行手册。它回答「现在是什么」。
- **`notes/`**：持久决定的理由与代价。它回答「为什么这样，放弃了什么」。

backlog 里走完推敲后，只有需要长期解释的决定理由才成为 Note；机械改动、局部修复、流程小调整不写 Note。backlog 的结案去向按 [_backlog/methods/issue-to-note.md](../_backlog/methods/issue-to-note.md) 选择。

**issue / bug 的落地必须做一次 `去向` 判断。** 够格就写或改这里的 Agent Note，并在同一次变更里与代码/文档/卡闭合；不够格就由代码、测试和现行 `docs/` 承载，卡上记 `去向：none` 与判断依据。不是每个 issue 都变 Note，但每个 issue 都不能绕过 notes 的资格判断。资格按本文件「什么时候写」，查重与取代按 [AGENTS.md](AGENTS.md)。

## 布局与命名

每篇 Note 的路径同时编码生命周期和类别：

```text
notes/{lifecycle}/{class}/yyyy-mm-dd-topic-title.md
```

- **`proposed/`**：实现前需要评审的提案，尚未落地。
- **`implemented/`**：已经交付的决定，保持与真实落点同步；改路径、名字、默认值等事实时同一次修改更新，不改决定本身。
- **`rejected/`**：考虑过并否决的提案。只保留能防止一个可信错误的否决件；须写清重启条件。

日期是主题第一次被提出的日期。Note 之间用相对 Markdown 链接，不写裸文字或编号；不建中央索引。

## 分类

每篇 Note 属于一个闭集类别，类别由路径表达：

| Class | 覆盖 |
|---|---|
| `feature` | 新的用户面或模型面能力。 |
| `bug-fix` | 修正缺陷或复盘揭出的缺口。 |
| `simplification` | 删代码、删行为、删表面而不加能力。 |
| `architecture` | 发布的源码结构、运行时边界、数据合同与拓扑。 |
| `process` | 围绕代码的工装、流程、门禁、文档与安装方式。 |
| `testing` | 测试基础设施与测试策略。 |

## 什么时候写

只在**持久决定理由不能被代码、测试和现行文档解释**时写或改 Agent Note，并且和代码/合同在同一个变更里：代码和 `docs/` 无法承载的「为什么选它、主动放弃了什么」。这按决定是否需要留下长期理由判断，不按缺陷严重级、改动大小或「这个问题很重要」判断。

机械性、局部性修改（包括局部 UI 呈现和交互调整）豁免，由代码、测试、守卫或所属 `docs/` 承载。需要 Note 的缺陷修复放进 `notes/` 的 `bug-fix` 类目；不要为了每一个已修 bug 写 Note。

写或改前先按 [AGENTS.md](AGENTS.md) 查重与取代：同一决定更新现有 owner Note，不另建重复；一篇 Note 不能被改成相反决定，新决定另写并互链。每篇新 Note 都做 supersession check；实现后的 Note 要同步真实落点（路径、名字、默认值等事实）。

动笔前问三句，答案写不出就不写：

1. 删掉这张 backlog 卡、本次改动、测试和现行文档之后，还剩哪一条规则或代价？
2. 剩下的是一条未来容易违反的规则，还是一个输掉的方案及理由？只描述改了什么、改在哪、怎么验，归卡和 `docs/`。
3. 这条规则约束谁——合同、门禁、测试还是安装路径？用它链接被约束的位置，不抄当前现状。

## 文件格式

头部是写作约定（Status 行与目录互验；门禁不锁空行/行号，标题与 Status 可自由排布）：

```markdown
# Agent Note: <标题>

Status: <status>
```

`Status:` 取值：`proposed` · `implemented` · `rejected — <一行理由>`。状态行不带日期、不带括号。机器 token 保持英文，正文中文。

空行和行号不锁：门禁只要求存在 `# Agent Note: <title>` 标题与恰好一条合法 `Status:` 行，`## Problem` 仍是首个二级章节；标题、状态与正文之间的空行可自由排布。

正文以 `## Problem` 开篇，然后按生命周期满足骨架：

- **`proposed/`**：`## Proposal`、`## Alternatives considered`、`## Acceptance criteria`、`## Risks`。
- **`implemented/`**：`## Decision`、`## Alternatives considered`、`## Consequences`。提案期的 `## Proposal`、`## Plan`、`## Migration plan`、`## Acceptance criteria` 不写进 implemented。
- **`rejected/`**：`## Proposal`、`## Alternatives considered`、`## 重启条件`。`Status:` 行写拒绝理由。

每篇 Note 都必须有 `## Alternatives considered`，记录真正比较过的方案和它为什么输了。没记下击败了什么的决定会重开争论。

## 生命周期之间搬家

搬家和改状态必须在同一个变更里：`proposed/` → `implemented/` 把 `## Proposal` 改写成现在的时态 `## Decision`，把验收标准和风险折进 `## Consequences` 或现在的验证事实；`proposed/` → `rejected/` 改状态行、写 `## 重启条件`，并在所属活 `docs/` 挂链。

## 门禁

`pnpm notes:verify`（也包含在 `pnpm verify` 中）执行生命周期/类别/内容骨架检查（不锁空行/行号排版），对应 DSH 上游的 `verify-agent-note-classification` 与 `verify-agent-note-format`。检查实现见 `checks/rules/agent-notes.ts`。

## 与 DSH 上游的偏差

| 维度 | 上游 DSH | 本仓 | 理由与边界 |
|---|---|---|---|
| 语言 | 英文 + `.zh.md` + `.i18n.yaml` 三件套 | 中文正文、单语；机器 token 英文 | 当前只有一个读者语言；不引入配对/翻译门禁。 |
| 归档封存 | `archived/` + sha256 manifest + 封存门禁 | 暂不启用归档层；所有 Note 留在活跃生命周期 | 初始框架不需要；启用前必须补上封存与不可变规则，不把「冻结」当口头约定。 |
| 入口 | 上游根 `.agents/notes/` | 仓根 `notes/`（可见） | 用户要求 `notes/` 在仓库根可见；内部目录网格仍与上游同构。 |
