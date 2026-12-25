---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-416：companion kernel 所有 clauses 无 params，mustNegotiateText/客户端渲染退化为「—」或裸 id

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane M：companion 与 builtin 的 clauses params 对拍（companion 当前返点 — vs builtin 4.00%）

## 症状

companion kernel 返回的所有 clauses 无 `params`（`src/index.ts:223-229`）→ `mustNegotiateText` / 客户端渲染退化为「—」/裸 id：复现输出 companion「当前返点 —」vs builtin「4.00%」，4 条全 —。

## 分诊与授权

- 严重级：P2 — 必谈条款文案丢参数（展示退化）。
- 表面 / 边界：`companion/src/index.ts` 自定义 kernel 的 clauses / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`node /tmp/bughunt-r5/lane-m/repro-m5-clause-params.ts`
