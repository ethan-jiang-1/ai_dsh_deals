---
status: 排查中
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-369：Note/注释称 delivery:caller 不写 subagentCatalog 与 DSH rc.4 实际相反（spawn 本地仍写）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane B：读本机 DSH subagent manager/catalog 源码与 Note:19 / workflow-audit-core.ts:469-471 对拍，发现语义写反

## 症状

Note/注释把 DSH rc.4 `subagentCatalog` 语义写反：Note:19 与 `workflow-audit-core.ts:469-471` 称「`delivery:'caller'` 不写 subagentCatalog」，实际 `spawn` 是 continuable 本地 provider（spawn-in-process:43；subagent/index.ts:287 → startLocal），`manager.ts:430` 无条件 `establishCatalogChild`（catalog.ts:149-160 写 version 3 + name）；只有 external 的 caller 才不写（manager.ts:452）。这是 B2 fail-closed 依据，写反后「运行中默认诚实呈现骨架」的结论不成立。

## 分诊与授权

- 严重级：P2 — 合同/注释/依据与 DSH 实际语义相反（audit 文档错误，导致错误设计依据）。
- 表面 / 边界：`engine/workflow-audit-core.ts` 注释 × Agent Note × DSH subagentCatalog / ④ 文档
- DSH 不变量：docs = reality
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`grep -n 'caller' notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md packages/dsh-deals-butler/src/engine/workflow-audit-core.ts | head`，对照本机 DSH `dsh-subagent/src/manager.ts:430,452`、`catalog.ts:149-160`、`spawn-in-process:43`。见 lane B report B3 的引文。

## 根因（假设 → 已证）

把 external caller 的「不写 catalog」推广成所有 `delivery:'caller'`；`spawn` 是本地 continuable provider，会写 catalog。

## 牵出的失败类

对 DSH 运行版语义的注释写反（subagentCatalog semantics inverted）｜处置：本轮仅建卡。
