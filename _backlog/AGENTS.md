# _backlog/ · 状态机与把门规则

> 本目录只收需要澄清、查证或判断的工作；它不是实施前置门，也不授予实施授权。用户直派的工作按授权范围直接执行。
> 本页 = agent 协议（frontmatter、状态机、翻转守卫、审查、归档）；工作路径与目录归属 = [README.md](README.md)；卡片模板 = [issues/README.md](issues/README.md) · [bugs/README.md](bugs/README.md) · [research/README.md](research/README.md)；方法 = [methods/](methods/README.md)。
> **推敲前先核已有决定**：读 `docs/` 与 [notes/](../notes/README.md) 中与问题相关的门牌；持久决定落在 DSH 原生 Agent Note 或所属 `docs/` 文档。推敲中证实走过一条诱人错路时，把否决理由写回 owner 文档或相关 Agent Note 的 `## Alternatives considered`；未采纳的提案才进 `notes/rejected/`。

## 默认路径

需要预研、调研、实验或补事实而结论未定 → 先立 [research](research/README.md) 题；研究吃透、结论稳定且是 `现在做` → 才 promote 成显式 [issue](issues/README.md)。issue 的去向按 [issue-to-note](methods/issue-to-note.md) 判，落地按 [issue-to-landing](methods/issue-to-landing.md) 做；不跳过研究，也不让研究没有去向。

## frontmatter（status 首字段）

- issue：`status`、`opened`。
- bug：`status`、`severity`、`opened`、`source`。
- research 题名页：`status`、`opened` + banner `> 状态：`；材料只带 `topic` 与 `intent`，**不设** `status`。
- `status` 是当前阶段的唯一家；卡片、题名页内的 `> …状态：` 行是镜像并保留历史。目录只分活跃与归档。

## 状态 = 门，不是计时器

| 段 | issue | bug | research 题 |
|---|---|---|---|
| 研究 | `推敲中` | `排查中` | `调研中` |
| 定性（ready） | `待落地` | `修复就绪` | `已定性` |
| 落地 | `待落地` 期间 | `修复落地` | 结论转卡或 Agent Note |
| 审查/验收 | `等人拍板`（按重要性） | `修复落地`（判据/证据） | `已定性`（证据评审） |
| 归档 | `已结` / `叫停` | `已修` / `待修` | 目录 + `> 归档：` |

侧态：`等人拍板`（任何活跃态等待用户；只有用户能移动）、`叫停`（issue 归档）、`待修`（bug 归档）。

## 状态即下一步

- `推敲中` → 查证/收敛；`现在做` 票齐 → `待落地`；`以后做/不做/并入已有` → `已结`（去向）；缺用户判断 → `等人拍板`。
- `待落地` 前先写去向（`proposed` 评审 / `implemented` 交付）与预约定公开 Seam（附 1 行权衡）；`待落地` 不是授权；交付/载体成立 → `已结`。
- `排查中` → `修复就绪`（根因 + 修法 + 判据；P1/P2 可按 [AGENTS 操作权限矩阵](../AGENTS.md#操作权限矩阵) 自授权，P0/矩阵列为需用户决定的触碰面 → `等人拍板`）；`修复落地` → 跑判据/记证据/审查 → `已修`。
- `调研中` → 结论写入 `> 结论：` + `产出的卡` → `已定性`；无活跃消费者 → 整目录归档。
- `已结/已修` 只在归档池；与去向载体同变更；永不重开（复发 = 引用旧卡的新卡）。

## 缺陷并组

修 bug 前先扫活跃 `bugs/`：同一根因、同一 `牵出的失败类`、同一机制或相邻表面，且一条修法与守卫能覆盖的，并成一组，一个 change 一起修（能并多少并多少）。每张卡仍各有复现、根因、判据和证据，同组互链；按 `mistakeClass` 分原子提交，按 [bug-to-fix](methods/bug-to-fix.md) 过批次 `interrogate`。没有可共享机制的只单修，不硬凑。

## 翻转守卫（缺一不翻）

- `待落地` = `结论倾向：现在做` + 非空 `## 验收标准` + `## 方案与取舍` + `## 关闭条件` + `## 落地记录`（开工/进行中）+ `去向`（proposed/implemented）+ 方案。只用于现在做。
- `修复就绪` = `## 复现` + `## 根因` + `## 修法` + `## 牵出的失败类` + 非空 `## 修复判据` + `授权：` 行；P1/P2 修理型的授权范围与不可自授权的触碰面以 [AGENTS 操作权限矩阵](../AGENTS.md#操作权限矩阵) 为准。
- `修复落地`/`已修` = 另有 `json fix-evidence` 块（changes/red/green/guard；`opened >= 2026-12-23` 另必填 `mistakeClass`、`leverageLayer` L1–L5，落 L3–L5 必填 `whyHigherLayerFailed`；同类 ≥2 次须升维至 L1/L2 并填 `premiseFalsified`，`opened >= 2026-12-28` 另必填 `structuralGuard`）、`## 修复落地` 与 `去向` 行（`none` 或 `implemented` + live Agent Note link）；`已修` 还要判据满足、证据记录、`审查：` 通过（P0/P1 与批次收口走 Fresh-Context `Spec ∥ Standards` 双轴审查，参考 [CODING_STANDARDS.md](../CODING_STANDARDS.md)）或跳过已记、去向成立，并与归档同变更。Notes 资格按 [notes/README.md](../notes/README.md#什么时候写)。
- `已结` = 有 `## 落地记录` 的卡另有非空 `## 验收标准` + `json issue-evidence`（changes/criteria/gates/unverified）+ `审查：` 行；`去向` 必须是 live Markdown link（载体成立）；审查或跳过已记 + 业务验收（如需）+ 归档同变更。活跃卡 `可关闭：否`，`是` 只随归档翻转。旧卡没有 `## 落地记录` 的按历史卡处理，不重写。
- issue `opened ≥ 2026-12-25` 另需非空 `## 真实面`（真实 DSH/页面面由哪条 probe 覆盖，或未验证及原因）；形状门见 `checks/rules/backlog.ts`。
- `已定性` = 结论 + 证据评审 + `产出的卡` 已链；归档靠目录，不设独立状态。
- 行为改动（代码或 agent 行为）的落地记录必须写出红样例/BDD 场景与绿证据；没有红证据不能以 `已结`/`已修` 归档。agent 行为按 [开发宪章](../CHARTER.md) 的 BDD 场景并在模型/页面真实可见面取证。

## 审查（可跳，不可静默）

机械门禁与测试不跳；语义自审按风险（入口链、门禁与验收合同、文档合同、公共行为、顶层架构决定、P0–P1 必审）；业务验收按重要性。`审查：` 行写在卡的落地记录/修复落地里；跳过写 `审查：跳过 — 理由`，通过写 `审查：通过 — 范围/日期`，都不写成 verified。验证节只收实际证据。

## 沉默与归档

沉默不翻转；只有用户答复移动 `等人拍板`，只有用户叫停/复活。归档 = `git mv`，文件名不改、正文不重写；状态行带 🔒 的触发只有用户能判。**归档是移动不是复制**：旧路径不再存在，`pnpm bug:index` 刷新的活跃索引不得再列这张卡；它只能出现在归档索引里，不能在活跃区留副本、摘要行或另一个索引条目。

**归档跟着完成走。** issue 落地同一次变更把 issue 卡与支撑它的 research 归档（共享 research 等最后一个活跃消费者离开）；bug 修好同一次变更逐张归档。用户说「收口 / 告一段落」→ 跑 [backlog 收口清扫](methods/backlog-sweep.md) 做全量对账：已结/已修与无活跃消费者的 research 一次归干净，不用用户逐张点名。

本仓归档暂只保留工作树（L0）与 Git 历史，不启参考仓的 L1/L2 冷账本；归档量增长后按参考仓引入 `ledger.json` 与 `backlog:gc`。`pnpm backlog:next-bug-id` 目前从盘上 BUG 卡取号。

机械契约由 [checks/rules/backlog.ts](../checks/rules/backlog.ts) 检查（`pnpm backlog:verify`）：文件名、frontmatter、状态行镜像、ready 门工件、索引点名。机器检查通过不证明判断、证据、授权或实施验收。
