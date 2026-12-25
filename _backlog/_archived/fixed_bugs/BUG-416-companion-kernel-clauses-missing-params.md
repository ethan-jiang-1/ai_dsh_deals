---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-416：companion kernel 所有 clauses 无 params，mustNegotiateText/客户端渲染退化为「—」或裸 id

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane M：companion 与 builtin 的 clauses params 对拍（companion 当前返点 — vs builtin 4.00%）

## 症状

companion kernel 返回的所有 clauses 无 `params`（`src/index.ts:223-229`）→ `mustNegotiateText` / 客户端渲染退化为「—」/裸 id：复现输出 companion「当前返点 —」vs builtin「4.00%」，4 条全 —。

## 分诊与授权

- 严重级：P2 — 必谈条款文案丢参数（展示退化）。
- 表面 / 边界：`companion/src/index.ts` 自定义 kernel 的 clauses / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

`node /tmp/bughunt-r5/lane-m/repro-m5-clause-params.ts`

## 根因（假设 → 已证）

companion kernel 自建 clauses 数组时只填 key/severity，没有从 builtin trade-epc 的 clause 参数字典（rebateRateBps/customerPayDays/supplierPayDays/retentionBps/targetNetMarginBps）与 customClauses 的 label/negotiationScript 复制；assertValidEvaluationResult 也不要求 params，所以缺失未被拦下。

## 牵出的失败类

自定义 kernel 自拼 DealEvaluationResult 的子结构与 builtin 漂移 → mustNegotiateText/客户端显示退化成「—」；凡 kernel 自返 clause 结构都要与 builtin 逐项对拍，不能只对 verdict/金额。

## 修法

companion kernel 生成 clauses 时补 params（返点/账期/质保金/目标净利/自定义条款 label·demand），与 builtin clause params 相同。

## 修复判据

DEAL-EPC-204 的 companion clauses params 与 builtin deepEqual；mustNegotiateText 不再显示「—」。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-c1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch C1（三轮：首轮 4 P1+2 P2 → 修 → 复审 2 P1 → 修 → PASS；收尾修 1 P2 Intl trim）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-companion-template/src/index.ts",
    "tests/engine/phase2-audit-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-372' tests/engine/phase2-audit-fixes.contract.test.ts",
    "exit": 1,
    "output": "首次 /tmp/c1-red 的同一测试未含 416/417 两条断言（仅 372/373/374/376）；补断言后在 76fbb79 基线代码复验仍红：416 params deepEqual 失败、417 zeroRebate 仍出 trade.lockRebate"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-372' tests/engine/phase2-audit-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/phase2-audit-fixes.contract.test.ts"
  },
  "mistakeClass": "companion-clauses-missing-params",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时数值/校验/分支行为断言；无编译期类型或集中门禁可直接捕获"
}
```
