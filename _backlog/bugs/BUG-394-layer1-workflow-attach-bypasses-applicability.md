---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-394：Layer1 手写 workflows.override attach 绕过 applicableArchetypes：loader 接受、studio 保存同 payload 却拒

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane L：手写 attach 一个不适用本生意的流程，loader attached=true warnings=0，而同 payload 的 saveArchetypeOverride 拒绝

## 症状

Layer 1 手写 `workflows.override.json` 的 `attach` 绕过 `applicableArchetypes`：loader `attached=true`/warnings=0，而 `saveArchetypeOverride` 同 payload 拒「不适用于本生意」。

## 分诊与授权

- 严重级：P2 — 绕过 studio 的适用性校验（手写文件可挂不适用流程）。
- 表面 / 边界：`engine/blueprint-loader.ts` × `engine/archetype-override-store.ts` / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane L report L9（loader attach 通过 vs saveArchetypeOverride 拒绝）。
