# _backlog · 问题、证据与去向

这里记录尚待弄清的问题、缺陷与依据。卡片承载问题边界、查证结果、判断和去向；它不是实施授权，也不是所有开发任务的前置门。用户直派且已授权的工作按授权范围执行；需澄清、查证或持久记录时再使用对应载体。协议门牌 = [AGENTS.md](AGENTS.md)（状态机、frontmatter、翻转守卫）；本页 = 工作路径、关闭/归档与载体导航。

**与 `docs/` 的边界。** backlog 负责问题、证据与结论；结论是否需要持久记录、进入哪个载体，按 [结论去向](methods/issue-to-note.md) 选择。持久决定用 DSH 原生 Agent Notes（[notes/](../notes/README.md)），已确认术语写 [GLOSSARY.md](../docs/GLOSSARY.md)，现行行为写所属 `docs/`。backlog 只做推敲；只有难以回退、缺少背景就会令人意外、且经过真实取舍的决定才立 Agent Note。

## 工作路径

1. **入口与范围：** 需要预研、调查或实验而结论未定，默认先立 [research](research/README.md) 题；调研吃透、结论稳定且确定「现在做」，再 promote 成显式 [issue](issues/README.md)。然后找相关 issue；确认是缺陷且本次不修的，使用 [bug](bugs/README.md)——当场修掉的不建档。没有合适的记录才新建。直派实现任务可直接按用户授权执行；已获用户授权的任务内，职责范围内的即时修复随任务执行，不需要另建缺陷卡。
2. **澄清与证据：** 缺事实时读代码、查资料、看 DSH 文档或做可逆试验；缺用户判断时提交清楚的选择与影响。短结论回卡，较长依据放 [research](research/README.md)。方法步骤见 [methods](methods/README.md)。
3. **综合与定性：** 记录真实考虑过的选项、取舍、结论、范围与关闭条件。`现在做` 写非空 `## 验收标准`，票齐后翻 `待落地`（准备进开发，**不是授权**）；延后或不做的事项记录条件或理由，不伪造实现计划。
4. **去向与关闭：** 在翻 `待落地` 前按 [结论去向](methods/issue-to-note.md) 选 `去向`（`proposed` 评审 / `implemented` 交付；`none` / `deferred` / `rejected` 为关闭出口），在卡上记一行 `去向：` 与目标；翻到 `待落地` 后按它推进。交接期目标写计划路径（inline code），关闭/载体成立时换 live link；`implemented` 留到交付并与载体同变更关闭。满足关闭条件后归档；issue 的支撑 research 在最后一个活跃消费者离开时同一次变更归档。

## 入口两张票

两条轨道共用同一道加工入口票，随格式承载、缺一不入：

1. **问题清楚**——问题、范围、排除项与当前情况写在卡上，与假设和建议分开；
2. **验收手段在场**——issue 卡结论倾向为「现在做」时写 `## 验收标准`（[验收设计](methods/validation-design.md)，翻 `待落地` 前非空）；缺陷卡翻「修复就绪」前写 `## 修复判据`（[bugs](bugs/README.md)）。

**落地与收口：** `待落地` 卡开工时在 `## 落地记录` 写开始日期、范围与预期触及面；实现后按 [issue 落地](methods/issue-to-landing.md) 填逐条验收结果、`json issue-evidence`、`审查：` 行与未验证边界，再关闭并归档。缺陷卡按 [修复本仓 DSH 插件缺陷](methods/bug-to-fix.md) 的 `json fix-evidence` 与 `审查：` 行走完 `修复落地 → 已修`。机械门禁只查形状，不证明判断、证据质量或业务验收。

**关就是归，不等收口。** issue 落地时同一次变更归档到 [_archived/settled_issues](_archived/settled_issues/README.md)，并归档已无其他活跃消费者的支撑 research；bug 修好时同一次变更归档到 [_archived/fixed_bugs](_archived/fixed_bugs/README.md)。用户说「收口 / 告一段落」→ 按 [backlog 收口清扫](methods/backlog-sweep.md) 做全量对账，把已结、已修与无消费者的 research 一次归干净；不用用户逐张点名。

## 缺陷修复通道

缺陷卡沿 **排查中 → 修复就绪 → 修复落地 → 已修**；方法 = [bug-to-fix](methods/bug-to-fix.md)，模板/守卫 = [bugs](bugs/README.md)。`修复就绪` 的 P1/P2 自授权、公共行为与即时修复以 [授权说明](../docs/operations/AUTHORIZATION.md) 与根矩阵为准；P0 或需用户决定的触碰面转 `等人拍板`。修复后复发 = 引用旧卡的新卡，不重开已修卡。

**内容迭代边界：** 非缺陷型工作（新能力、业务规则/口径、内容/文案、UI/UX、重构、无对应缺陷卡的测试补充）需用户直派或明确授权；`待落地` 只表示票齐，不是授权。其余操作授权见 [授权说明](../docs/operations/AUTHORIZATION.md) 与根矩阵。

**根因纪律：** 模板里的根因是假设，直到证据确认；被证伪的假设连撤回记录一起留在卡上——撤回本身是证据。

## 状态生命周期

状态机、frontmatter 与翻转守卫 = [AGENTS](AGENTS.md)（唯一正本）。本页只记工作路径与关闭/归档：目录只分活跃/归档；`status` 单值、状态行镜像、沉默不翻转、退出值随归档翻转、已结/已修永不重开。

## 关闭与归档

关闭是一项**推敲/去向状态**，不是实施验收：结论明确、需要的用户确认已获得、`去向` 已记录且载体成立，或结论已可直接回答且留有依据，方可关闭。`proposed` 卡在评审成立时关闭；`implemented` 卡留到交付，载体与卡关闭同变更。若实施仍在进行或尚待技术验收，卡片须明确保留该缺口；不得用归档暗示交付已验收。

| 结果 | 处理 |
|---|---|
| 有结论 | 迁至 [_archived/settled_issues](./_archived/settled_issues/README.md)，保留文件名与讨论正文，补状态、去向并更新索引 |
| 用户明确叫停但尚无结论 | 迁至 [_archived/suspended_issues](./_archived/suspended_issues/README.md)，重新讨论需新的明确决定 |
| 缺陷已修 | 迁至 [_archived/fixed_bugs](./_archived/fixed_bugs/README.md) |
| 缺陷确认但未修 | 迁至 [_archived/suspended_bugs](./_archived/suspended_bugs/README.md) |
| 不再有活跃消费者的研究题 | 整目录迁至 [_archived/research](./_archived/research/README.md)（题名页补归档行） |

搬迁用 `git mv`，保留历史正文，修复必要的相对链接并更新来源和目标索引。旧记录不为适配新模板而重写。研究题仍被活跃 issue、bug 或已授权工作消费时，留在活跃 research 并登记消费者。

**归档保留：** 本仓归档暂全部留在工作树，可随时检索；参考仓的 L0/L1/L2 分级代谢与 `ledger.json` 冷账本尚未启用。归档量增长到需要出树时，再按参考仓的做法引入 `backlog:gc` 与 `backlog:history`，并保持 `nextBugIdFloor` 单调。

## 载体导航

| 载体 | 用途 | 主要约定 |
|---|---|---|
| [issues](./issues/README.md) | 未结束的问题及决定过程 | 新卡 `YYYY-MM-DD-<slug>.md`；活跃状态、结论倾向与可关闭边界见模板 |
| [bugs](./bugs/README.md) | 已知但决定不当场修复的缺陷 | `BUG-<NNN>-<slug>.md`；保留编号与严重级 |
| [research](./research/README.md) | 服务卡片的较长证据材料 | 按研究题分目录；题名页记状态 / 问题 / 消费者 / 结论 / 产出的卡 / 材料；材料只带 `topic`、一行 `intent` |
| [methods](./methods/README.md) | 澄清、查证、综合、验收与结论去向方法 | 按当前缺口选择，不默认每卡走完整流程 |
| [triggers](./triggers.md) | 会自然遇到、可能改变旧决定的具体观察 | 可选短索引，完整理由留 owner |
| [_archived](./_archived/README.md) | 已离开活跃区的卡片与研究 | 按结果分池；归档 = `git mv`，正文不重写 |

新 issue frontmatter 顺序为 `status`、`opened`；bug 为 `status`、`severity`、`opened`、`source`；research 题名页为 `status`、`opened`。各 README 是对应文件清单；`pnpm backlog:verify` 只证明机械形状，不证明卡片判断、证据质量、用户授权或实施验收。

## 常用命令

- `pnpm backlog:verify` — 检查 frontmatter、状态行、ready 门工件、索引和本地链接。
- `pnpm backlog:next-bug-id` — 取下一个 BUG 编号（从盘上活跃与归档卡取最大号 + 1）。
- `pnpm bug:new ...` — 建一张 `排查中` bug 卡，自动更新 `_backlog/bugs/README.md` 索引与来源计数。
- `pnpm bug:index` / `pnpm bug:stats [--all]` — 重建 bug 索引；按来源/严重级/状态汇总。
- `pnpm verify` — 一次跑本仓框架检查、Agent Notes、backlog 检查与文档链接检查。

需要用户判断时，写清已知事实、选择的影响、建议和具体问题，等答复后再继续依赖该答复的部分。事实查证由 agent 完成；人的业务选择、品味和授权不能靠猜测补齐。
