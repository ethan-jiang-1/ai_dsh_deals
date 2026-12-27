# Agent Note: 持久决定回到 DSH 原生 Agent Notes

Status: implemented

## Problem

本仓先借用了参考仓的 backlog 协议，并临时用 `docs/adr/` 承载持久决定。backlog 适合推敲「要不要做、做什么」，但它不是长期决定理由的家；把两者混在一起会出现两套事实源，也不符合 DSH 自身的开发方式。用户明确要求：backlog 只做推敲，持久决定用 DSH 原生 notes，质量控制与门禁同样按 DSH 的做法来；用户还要能在仓库根直接看到 `notes/`，隐藏路径不算交付。

## Decision

本仓采用仓根可见的 `notes/`：`proposed/`、`implemented/`、`rejected/` 三个生命周期，`feature`、`bug-fix`、`simplification`、`architecture`、`process`、`testing` 六类，统一头部和格式。规则见 [notes/README.md](../../README.md)。

backlog 仍是问题、证据和未决判断的唯一入口；结案时若产生了长期决定理由，就按 [_backlog/methods/issue-to-note.md](../../../_backlog/methods/issue-to-note.md) 写成 Note。`docs/` 继续拥有现行行为、合同和运行手册。`docs/adr/` 中的前三条决定迁入 Note；「不复制 notes 树」的旧 ADR-0004 被本篇取代并删除。

质量门禁移植 DSH 上游的 Agent Note 格式与目录检查：`checks/rules/agent-notes.ts` 检查生命周期、类别、文件名、状态行和必需章节；`pnpm notes:verify` 与 `pnpm verify` 都会执行。没有解决的判断仍在 backlog，不先把它们包装成已实现 Note。

## Alternatives considered

**继续使用 `docs/adr/`，不引入 notes。** 改动最小，但把「为什么」和「现在是什么」继续分开，且与用户要求的 DSH 原生流程相反；拒绝。

**沿用 DSH 上游的隐藏路径 `.agents/notes/`。** 机制上与上游最一致，但用户明确要求在仓库根看到 `notes/`；隐藏目录会让决定记录看不见；拒绝。

**保留 ADR 与 notes 两套决定记录。** 会产生重复和漂移；拒绝。

**一次性移植 DSH 上游的英文/中文配对、i18n sidecar 和归档封存。** 当前只有一个语言的读者，门槛远高于收益；先采用核心生命周期和格式门禁，归档层在需要时再补。

## Consequences

所有长期决定的链接从 `docs/adr/` 迁到 `notes/`；文档、backlog 和 README 的旧链接必须同时更新。

本仓的 Note 正文是中文单语，机器 token 保持英文；没有 i18n 配对门禁。归档封存暂未启用，这不是「可以随意改 Note」的许可；实现归档层前必须补上封存规则。

以后新增类别或改变生命周期需要改闭集与 `checks/rules/agent-notes.ts`，不能把门禁当成装饰。
