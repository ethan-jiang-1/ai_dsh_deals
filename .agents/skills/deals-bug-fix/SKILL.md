---
name: deals-bug-fix
description: "Route a defect through this repository's bug channel: 排查中 → 修复就绪 → 修复落地 → 已修, with red/green evidence, a permanent guard, review, and archive. Use when a bug is observed, a bug card exists, or a P1/P2 repair needs the card channel."
whenToUse: A defect is reported or a bug card exists and the work is to triage, reproduce, fix, guard, and archive it. Not for an in-scope immediate repair inside an already user-authorized task.
---

# 生意管家缺陷通道

先读 [bug-to-fix](../../../_backlog/methods/bug-to-fix.md)、[_backlog/bugs/README.md](../../../_backlog/bugs/README.md) 与根 [AGENTS.md](../../../AGENTS.md#操作权限矩阵)。

1. **先判是否当场修。** 已获用户授权任务内、职责范围内的即时修复随任务执行，不要求先建卡。延后且需要自授权处理的缺陷才建卡。
2. **先找组。** 修前扫活跃 [bugs](../../../_backlog/bugs/README.md)：同根因、同失败类、同机制或相邻表面，能共用一条修法与守卫的合成一组，一个 change 一起修，能并多少并多少；每张卡仍各留复现、根因、判据、证据并在 `牵出的失败类` 互链。没有可共享机制的才单修，不硬凑。按 `mistakeClass` 分原子提交，批次过独立 `interrogate`。
3. **建卡（`排查中`）。** 写症状、入口、严重级（P0/P1/P2）、表面/边界（engine/tools/host/preset/client/安装/DSH 版本）、触及面与授权。编号用 `pnpm backlog:next-bug-id`。
4. **到 `修复就绪`。** 补 `## 复现`、`## 根因`、`## 修法`、`## 牵出的失败类`、`## 修复判据` 与 `授权：` 行。根因是假设直到有证据；P0 或矩阵右侧/门禁/验收合同/公共行为/已记录决定 → `等人拍板`。
5. **红 → 绿 → 守卫。** 在同一判据/边界上先红（exit≠0），修 owning 机制后绿（exit 0），加永久守卫；把结果写进 `json fix-evidence`（`changes`/`red`/`green`/`guard`，`opened >= 2026-12-23` 另必填规范闭集 `mistakeClass`、`leverageLayer`［L3–L5 必填 `whyHigherLayerFailed`］，复发卡须升维至 `L1|L2` 并填 `premiseFalsified`，`opened >= 2026-12-28` 另必填真实存在的 `structuralGuard`）。守卫可用 `notMechanizable + trigger`，但不能空。
6. **到 `已修`。** 过 Fresh-Context `Spec ∥ Standards` 双轴审查（参考 [CODING_STANDARDS.md](../../../CODING_STANDARDS.md)）并写 `审查：通过 — …` 或 `审查：跳过 — 理由`；进入 `修复落地` 前补 `去向` 行：通常 `none`，只有修复留下代码、测试和现行文档解释不了的持久决定理由时才写/改 Agent Note 并写 `去向：implemented — [Agent Note](...)`。资格按 [notes/README.md](../../../notes/README.md#什么时候写)（不按严重级/大小；机械性/局部修改豁免），写前按 [notes/AGENTS.md](../../../notes/AGENTS.md) 查重/取代并做 supersession check。先把任何 `knownBug('<BUG-ID>', ...)` 原地转正为普通 `test()`，再用 `pnpm bug:archive <BUG-ID>` 原子归档（校验无残留 `knownBug()`、`git mv` 到 `_backlog/_archived/fixed_bugs/`、更新双索引）；同组每张都归档，不能只归一部分。复发 = 引用旧卡的新卡，不重开已修卡。

`pnpm check`（typecheck + test + verify + gate-negative）必须绿；`pnpm test` 会先 `pnpm build`；`pnpm backlog:verify` 只查形状，不证明根因或证据质量。
