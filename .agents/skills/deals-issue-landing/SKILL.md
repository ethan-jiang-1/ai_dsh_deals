---
name: deals-issue-landing
description: Land an approved 待落地 issue in this repository with per-criterion evidence, review, and archive. Use when an issue card is ready and authorized, or when a repair is in scope under the operation-permission matrix.
whenToUse: The issue card is 待落地 and the user authorized the work, or the repair is in scope under the operation-permission matrix. Not for a 推敲中 card and not for an unapproved content iteration.
---

# 生意管家 issue 落地

先读 [issue-to-landing](../../../_backlog/methods/issue-to-landing.md) 与根 [AGENTS.md](../../../AGENTS.md#操作权限矩阵)。

1. **确认授权与范围。** 卡的 `待落地` 只是票齐，不是授权。看 `## 验收标准`、`## 方案与取舍`、`## 关闭条件`、`## 去向`；需要改公共行为、门禁/验收合同、已记录决定或 preset 声明而没授权时，停在卡上等用户。
2. **写 `## 落地记录`。** 开工时写日期、范围、预期触及面；保持 `status: 待落地`，卡就是进度记录。
3. **按表面改，可按 Wave 并行。** 引擎/测试 → tools → host → client → preset/skills；改 DSH 结构前加载 `dsh-doc`。文件归属零重叠的多张 `待落地` 卡可按 Wave 前沿并行落地（`Wave 0 地基 → [1A ∥ 1B ∥ 1C] → Wave 2 汇合`），收口前逐张合入主线并跑集成验证。同步 owning docs、skills、夹具与 Note；禁为几行改动拆成多张纯仪式/记账微卡。
4. **逐条验收。** 每条验收标准对应真实证据面：内环快速定位（定向 `node --test`、`pnpm verify --only=<rule,...>`），外环收口（`pnpm check` 含 `pnpm test:teeth`、`pnpm check:full`、`pnpm probe:harness`、`pnpm probe:page`、真实会话/页面）；没跑就写未验证，不写 verified。
5. **收口。** 代码改动卡（`opened >= 2026-12-29`）必须经独立 Fresh-Context `Spec ∥ Standards` 双轴审查并修清实证 P0/P1（禁填 `审查：跳过`）；在 `## 落地记录` 填变更、逐条结果（pass/fail/blocked/human-pending）、验证命令（含实测耗时与负载）、`审查：通过 — ...`、未验证边界，并放 `json issue-evidence`（changes/criteria/gates/unverified）。有 fail/blocked 不关。
6. **归档。** `可关闭：是`、`status: 已结`、`git mv` 到 `_backlog/_archived/settled_issues/`，更新 issue 索引、归档索引、`docs/product/ROADMAP.md#当前阶段`；UI 变化追加设计演进；持久决定写 Agent Note；交付证据更新 `docs/verification/VERIFICATION.md`。同一次变更里，把题名页 `消费者` 指向这张 issue 且已无其他活跃消费者的支撑 research 整目录 `git mv` 到 `_backlog/_archived/research/`，补 `归档：` 行并更新两侧索引；共享 research 仍留。不确定是否还有消费者时按 [backlog 收口清扫](../../../_backlog/methods/backlog-sweep.md) 全量扫，不等用户点名。

Retro 不是每张卡的必做步骤：仅在人类明确要求时做（人工触发；[bug-to-fix 的 Batch Retro](../../../_backlog/methods/bug-to-fix.md#7-batch-retro-absorbed-from-retro) 另按批次触发条件）。

机械门禁只查形状，不证明判断或证据质量；业务验收由用户拍板。
