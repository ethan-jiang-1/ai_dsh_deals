---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-387：experience.json builtin clauseRules 与内核条款逻辑 6 处不一致，且 builtin 规则永不进 evaluateDealWithBlueprint

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane L：对拍 experience.json clauseRules 与内核条款逻辑 / declarative-eval:698 过滤只收 company-config

## 症状

`experience.json` 的 builtin `clauseRules` 与内核条款逻辑有 6 处不一致，且 builtin 规则从不进 `evaluateDealWithBlueprint`（`declarative-eval.ts:698` 只收 `company-config`；`05-milestone-mfg` 的 `mfg.bindMoqUnreachable` `when=always:false` 恒假）。这些规则永不触发。

## 分诊与授权

- 严重级：P2 — 声明了但永不生效的条款规则（数据/代码漂移）。
- 表面 / 边界：`archetypes/**/experience.json` × `engine/declarative-eval.ts` / ② 行为
- DSH 不变量：数据合同与实现同源
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`node /tmp/bughunt-r5/lane-l/check-...`（见 lane L report L2；compare clauseRules vs kernel clause logic）
