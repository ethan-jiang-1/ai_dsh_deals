---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-126：time-material 合法 base scaleBps=50000 被 lever patch clamp 到 30000：把原值原样回放，收入少 40% 且 isModified 变 true

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 幂等/ metamorphic：base scaleBps 的合法域 1000..50000 与 patch clamp 2500..30000 不一致；传 {scaleBps:50000} 应无变化。

## 症状

base timeMaterial scaleBps=50000（合法，:889 上界 50000）→ revExVat=84,905,660、isModified=false；同样输入加 `{scaleBps:50000}`（patch clamp 2500..30000）→ revExVat=50,943,396、isModified=true。

## 分诊与授权

- 严重级：P2 — 合法 base 值原样回放被 clamp，收入少 40%。
- 表面 / 边界：engine deal-economics-core / ② 行为（evaluateDealEconomics 直接调用）
- DSH 不变量：幂等（patch 与 base 同值不改变）+ 合法域一致
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-126/repro-tm-scale-clamp-idempotence.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:258「time-material 支持 scaleBps 规模调整」；现有 test #4 只测 scaleBps=15000（在 clamp 内）。

代码：deal-economics-core.ts:889（base 1000..50000）vs :915-917（patch clamp 2500..30000）、:931-935 isModified。

## 根因（假设 → 待证）

两套范围不一致；patch clampInt 用 lever 区间 2500..30000。修法：统一至 base 域或让 patch 与 base 同域。

## 修法

time-material 的 patch.scaleBps clamp 上界从 2500..30000 对齐 base 合法域 1000..50000，使 base 值原样回放不再被截断、isModified 不再误置 true。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-tm-scale-clamp-idempotence.ts](../../../tests/repro/BUG-126/repro-tm-scale-clamp-idempotence.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-126' tests/engine/deal-economics.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: 50943396n !== 84905660n (scaleBps=50000 replay clamped to 30000)"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-126' tests/engine/deal-economics.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
