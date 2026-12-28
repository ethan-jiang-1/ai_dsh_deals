# _backlog · 问题、证据与去向

记录尚待弄清的问题、缺陷与依据；卡片承载问题边界、查证结果、判断和去向，**不是实施授权**，也不是所有开发任务的前置门。用户直派且已授权的工作按授权范围执行；需澄清、查证或持久记录时再用对应载体。协议门牌 = [AGENTS.md](AGENTS.md)（状态机、frontmatter、翻转守卫）；本页 = 工作路径、关闭/归档与载体导航。

## 工作路径

1. **入口：** 结论未定先立 [research](research/README.md) 题；结论稳定且「现在做」再 promote 成 [issue](issues/README.md)。缺陷且本次不修 → [bug](bugs/README.md)；当场修掉的不建档。没有合适的记录才新建；用户已授权任务内职责范围内的即时修复随任务执行，不必建缺陷卡。
2. **澄清与证据：** 缺事实就读代码/资料/DSH 文档/可逆试验；缺用户判断就给出清楚的选择与影响。短结论回卡，较长依据放 [research](research/README.md)，步骤见 [methods](methods/README.md)。
3. **综合与定性：** 记录真实考虑过的选项、取舍、结论、范围与关闭条件。`现在做` 写非空 `## 验收标准`，票齐后翻 `待落地`（准备开发，**不是授权**）；延后/不做记条件或理由。
4. **去向与关闭：** 翻 `待落地` 前按 [结论去向](methods/issue-to-note.md) 选 `去向`（`proposed`/`implemented` 或关闭出口 `none`/`deferred`/`rejected`）并记 `去向：`；`implemented` 留到交付并与载体同变更关闭。满足关闭条件后归档；支撑 research 在最后一个活跃消费者离开时同变更归档。

## 入口两张票

1. **问题清楚** — 问题、范围、排除项与当前情况写在卡上，与假设和建议分开；
2. **验收手段在场** — `现在做` 的 issue 写 `## 验收标准`（[验收设计](methods/validation-design.md)）；缺陷卡翻 `修复就绪` 前写 `## 修复判据`（[bugs](bugs/README.md)）。

**落地与收口：** `待落地` 卡开工时在 `## 落地记录` 写日期/范围/预期触及面；实现后按 [issue 落地](methods/issue-to-landing.md) 填逐条验收、`json issue-evidence`、`审查：` 与未验证边界，再关闭并归档。缺陷卡按 [修复本仓 DSH 插件缺陷](methods/bug-to-fix.md) 走 `修复落地 → 已修`。**关就是归，不等收口。** issue 落地同变更归档到 [_archived/settled_issues](_archived/settled_issues/README.md)，bug 修好同变更归档到 [_archived/fixed_bugs](_archived/fixed_bugs/README.md)。用户说「收口 / 告一段落」→ 按 [backlog 收口清扫](methods/backlog-sweep.md) 全量对账。

**内容迭代边界：** 非缺陷型工作（新能力、业务规则/口径、内容/文案、UI/UX、重构、无缺陷卡的测试补充）需用户直派或明确授权；`待落地` 只表示票齐，不是授权。授权见 [授权说明](../docs/operations/AUTHORIZATION.md) 与根 [AGENTS.md](../AGENTS.md#操作权限矩阵)。**根因纪律：** 根因是假设，直到证据确认；被证伪的假设连撤回记录留在卡上。

## 缺陷修复通道

缺陷卡沿 **排查中 → 修复就绪 → 修复落地 → 已修**；方法 = [bug-to-fix](methods/bug-to-fix.md)，模板/守卫 = [bugs](bugs/README.md)。`修复就绪` 的 P1/P2 自授权与 P0 转 `等人拍板` 以根矩阵为准。修复后复发 = 引用旧卡的新卡，不重开已修卡。

## 状态生命周期

状态机、frontmatter 与翻转守卫 = [AGENTS](AGENTS.md)（唯一正本）。本页只记：目录只分活跃/归档；`status` 单值、状态行镜像、沉默不翻转、退出值随归档翻转、已结/已修永不重开。

## 关闭与归档

关闭是**推敲/去向状态**，不是实施验收：结论明确、需要的用户确认已获得、`去向` 已记录且载体成立，或结论已回答且有依据，方可关闭。`proposed` 卡在评审成立时关闭；`implemented` 卡留到交付并与载体同变更关闭。实施仍在进行或待技术验收时保留缺口，不得用归档暗示已验收。

| 结果 | 处理 |
|---|---|
| 有结论 | [_archived/settled_issues](./_archived/settled_issues/README.md)（保留正文，补状态/去向/索引） |
| 用户叫停但无结论 | [_archived/suspended_issues](./_archived/suspended_issues/README.md) |
| 缺陷已修 | [_archived/fixed_bugs](./_archived/fixed_bugs/README.md) |
| 缺陷确认未修 | [_archived/suspended_bugs](./_archived/suspended_bugs/README.md) |
| 无活跃消费者的研究题 | 整目录 [_archived/research](./_archived/research/README.md)（题名页补归档行） |

搬迁用 `git mv`，保留历史正文、修复必要相对链接并更新两侧索引；旧记录不为适配新模板改写。研究题仍被活跃 issue/bug/已授权工作消费 → 留在活跃 research 并登记消费者。归档暂全部留在工作树，不启冷账本。

## 载体导航

| 载体 | 用途 | 主要约定 |
|---|---|---|
| [issues](./issues/README.md) | 未结束的问题及决定过程 | `YYYY-MM-DD-<slug>.md`；活跃状态/结论倾向/关闭条件见模板 |
| [bugs](./bugs/README.md) | 已知但不当场修的缺陷 | `BUG-<NNN>-<slug>.md`；保留编号与严重级 |
| [research](./research/README.md) | 服务卡片的较长证据 | 按题分目录；题名页记状态/问题/消费者/结论/产出的卡/材料 |
| [methods](./methods/README.md) | 澄清、查证、综合、验收与去向方法 | 按当前缺口选用，不默认每卡走全套 |
| [triggers](./triggers.md) | 可能改变旧决定的具体观察 | 可选短索引 |
| [_archived](./_archived/README.md) | 已离开活跃区 | 按结果分池；归档 = `git mv`，正文不改 |

新 issue frontmatter 顺序：`status`、`opened`；bug：`status`、`severity`、`opened`、`source`；research 题名页：`status`、`opened`。各 README 是文件清单；`pnpm backlog:verify` 只证明机械形状。

## 常用命令

- `pnpm backlog:verify` — frontmatter、状态行、ready 门工件、索引与本地链接；
- `pnpm backlog:next-bug-id` / `pnpm bug:new ...` / `pnpm bug:index` / `pnpm bug:stats [--all]`；
- `pnpm verify` — 全仓框架、Agent Notes、backlog、文档链接。
