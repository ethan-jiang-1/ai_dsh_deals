---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-373：companion kernel 忽略 customClauses 的 when 谓词：false 条件条款照常触发，能接→有条件接

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane M：同一 overlay customClauses(when:false) 分喂 companion kernel 与 builtin，companion 有条件接 [test.never] vs builtin 能接 []

## 症状

companion kernel 对 `overlay.customClauses` 忽略 `when` 谓词（也忽略 `enabled`/`label`）：`false` 条件的条款照常触发。`src/index.ts` 的 `for (const c of overlay?.customClauses ?? []) rawClauses.push(...)` 无条​​件加入，不评估 predicate。复现：`companion: 有条件接 ['test.never']` vs `builtin: 能接 []`——同一个 `when:false` 的自定义条款，内置核不触发，companion 触发。条款无 params 也影响 mustNegotiate 文案。

## 分诊与授权

- 严重级：P1 — 自定义 kernel 与内置对同一 overlay.customClauses 结论相反（误加必谈条款，能接→有条件接）。
- 表面 / 边界：`companion/src/index.ts` 自定义 kernel 的 customClauses 处理 / ② 行为
- DSH 不变量：同一事实同口径；条款谓词必须生效
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-m/repro-m2-custom-clause.ts`
边界：`companion/src/index.ts` 的 `overlay?.customClauses` 循环 — 实际输出：

```text
companion: 有条件接 [ 'test.never' ] test.never params= undefined
builtin  : 能接 []
```

## 根因（假设 → 已证）

companion kernel 直接 push 所有 customClauses，没有按 `when` predicate 求值（也没有遵守 enabled）并漏 params。

## 牵出的失败类

自定义 kernel 忽略条款谓词（custom clause when ignored）｜处置：本轮仅建卡。
