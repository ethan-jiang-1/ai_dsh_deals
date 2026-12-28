# _backlog/ · 状态机与把门规则

> 本目录只收需要澄清、查证或判断的工作；不是实施前置门，也不授予实施授权。用户直派的工作按授权范围直接执行。
> 工作路径/目录归属见 [README.md](README.md)；卡片模板见 [issues](issues/README.md) · [bugs](bugs/README.md) · [research](research/README.md)；方法见 [methods](methods/README.md)。
> 推敲前先读 `docs/` 与 [notes/](../notes/README.md) 的现行门牌；持久决定落在 Agent Note 或所属 `docs/`。走过的诱人错路把否决理由写回 owner 文档/Note 的 `## Alternatives considered`。

## 默认路径与 frontmatter

- 结论未定先立 [research](research/README.md) 题；吃透、结论稳定且「现在做」→ 才 promote 成 [issue](issues/README.md)（去留见 [issue-to-note](methods/issue-to-note.md)，落地见 [issue-to-landing](methods/issue-to-landing.md)）。不跳过研究，也不让研究没有去向。
- issue：`status`、`opened`；bug：`status`、`severity`、`opened`、`source`；research 题名页：`status`、`opened` + banner `> 状态：`；材料只带 `topic` 与 `intent`，**不设** `status`。
- `status` 是当前阶段的唯一家；卡/题名页内的状态行是镜像并保留历史。目录只分活跃与归档。

## 状态 = 门（不是计时器）

| 段 | issue | bug | research 题 |
|---|---|---|---|
| 研究 | `推敲中` | `排查中` | `调研中` |
| 定性 | `待落地` | `修复就绪` | `已定性` |
| 落地 | `待落地` 期间 | `修复落地` | 结论转卡或 Agent Note |
| 审查/验收 | `等人拍板`（按重要性） | `修复落地` | `已定性` |
| 归档 | `已结` / `叫停` | `已修` / `待修` | 目录 + `> 归档：` |

侧态：`等人拍板`（任何活跃态等待用户，只有用户能移动）、`叫停`（issue 归档）、`待修`（bug 归档）。`已结`/`已修` 只在归档池且永不重开（复发 = 引用旧卡的新卡）。

## 缺陷并组

修 bug 前先扫活跃 `bugs/`：同根因、同 `牵出的失败类`、同机制或相邻表面，且一条修法+守卫能覆盖的，并成一组一起修（能并多少并多少）。每张卡仍各有复现、根因、判据和证据，同组互链；按 `mistakeClass` 分原子提交，按 [bug-to-fix](methods/bug-to-fix.md) 过批次 `interrogate`。无共享机制的不硬凑。

## 翻转守卫（缺一不翻）

- **`待落地`** = `结论倾向：现在做` + 非空 `## 验收标准` + `## 方案与取舍` + `## 关闭条件` + `## 落地记录`（开工/进行中）+ `去向`（proposed/implemented）+ 方案。只用于现在做；`待落地` 不是授权。
- **`修复就绪`** = `## 复现` + `## 根因` + `## 修法` + `## 牵出的失败类` + 非空 `## 修复判据` + `授权：` 行；P1/P2 授权范围以 [AGENTS 操作权限矩阵](../AGENTS.md#操作权限矩阵) 为准。
- **`修复落地`/`已修`** = 另有 `json fix-evidence`（changes/red/green/guard；`opened >= 2026-12-23` 另需 `mistakeClass`、`leverageLayer` L1–L5，L3–L5 需 `whyHigherLayerFailed`；同类 ≥2 次升维 L1/L2 + `premiseFalsified`；`opened >= 2026-12-28` 需 `structuralGuard`）、`## 修复落地`、`去向`（`none` 或 `implemented` + live Agent Note link）、`审查：`（P0/P1 与批次收口走 Fresh-Context `Spec ∥ Standards` 双轴，参考 [CODING_STANDARDS.md](../CODING_STANDARDS.md)）。
- **`已结`** = 有 `## 落地记录` 的卡另有非空 `## 验收标准` + `json issue-evidence`（changes/criteria/gates/unverified）+ `审查：` 行；`去向` 必须是 live Markdown link；活跃卡 `可关闭：否`，`是` 只随归档翻转。`opened ≥ 2026-12-25` 另需非空 `## 真实面`。旧卡没有 `## 落地记录` 按历史处理。
- **`已定性`** = 结论 + 证据评审 + `产出的卡` 已链；归档靠目录。
- 行为改动（代码/agent 行为）必须写红样例或 BDD 场景与绿证据；无红证据不能归档。形状门见 `checks/rules/backlog.ts`。

## 审查、沉默与归档

- `审查：` 行写卡的落地记录/修复落地；`审查：跳过 — 理由` 或 `审查：通过 — 范围/日期`，不写 verified。验证节只收实际证据。
- 机械门禁与测试不跳；语义自审按风险（入口链、门禁与验收合同、文档合同、公共行为、顶层架构决定、P0–P1 必审）；业务验收按重要性。`已修` 还需判据满足、证据记录、审查通过或跳过已记、去向成立、与归档同变更。
- 沉默不翻转；只有用户答复移动 `等人拍板`，只有用户叫停/复活。归档 = `git mv`，文件名不改、正文不重写；状态行带 🔒 只有用户能判。**归档是移动不是复制**：旧路径不再存在，活跃索引不得再列，不能留副本/摘要行。
- **归档跟着完成走。** issue 落地同变更归档卡与无其他活跃消费者的 research；bug 修好同变更逐张归档。用户说「收口 / 告一段落」→ 跑 [backlog 收口清扫](methods/backlog-sweep.md) 全量对账。
- 归档暂只留工作树与 Git 历史（不启 L1/L2 冷账本）；`pnpm backlog:next-bug-id` 从盘上 BUG 卡取号。

机械契约由 `checks/rules/backlog.ts` 检查（`pnpm backlog:verify`）：文件名、frontmatter、状态行镜像、ready 门工件、索引点名。机器通过不证明判断、证据、授权或验收。
