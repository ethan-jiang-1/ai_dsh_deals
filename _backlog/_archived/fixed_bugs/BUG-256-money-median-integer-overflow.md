---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-256：money.ts medianInteger对合法安全整数数组相加溢出抛错

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 BigInt 边界与溢出检测）

## 症状
`medianInteger([Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER])` 抛出 `Error: numerator 必须是安全整数`，尽管输入与真实中位数均为合法安全整数。

## 分诊与授权
- 严重级：P1 — 违背硬约束 1（大额整数用 BigInt），合法大额历史基线计算崩错
- 表面 / 边界：数据合同/引擎（`money.ts:188`） / ② 行为
- DSH 不变量：不适用（算账 BigInt 硬约束 1）
- 触及面：公共行为 / 数学原语
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/money.ts:188` — 实际输出：
```text
BUG-J money.ts medianInteger overflow:
THREW: numerator 必须是安全整数
```

## 根因（假设 → 已证）
第 188 行用 JS `Number` 计算 `sorted[middle - 1] + sorted[middle]`，超过 `2^53 - 1` 后丢失精度/安全整数属性才传给 `divRound`。

## 牵出的失败类
BigInt 精确算术缺口（邻接 BUG-014/029/056）｜处置：本轮仅建卡。

## 修法

Computed medianInteger even-length average using BigInt addition and roundedDiv(..., 2n) with assertSafeResult.

## 修复判据

- medianInteger([MAX_SAFE_INTEGER - 1, MAX_SAFE_INTEGER]) === MAX_SAFE_INTEGER
- negative extreme safe integers round symmetrically half away from zero

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/money.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-256: medianInteger uses BigInt and never overflows valid safe integers: Error: numerator 必须是安全整数"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/money.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/money.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-256: medianInteger uses BigInt and never overflows valid safe integers: Error: numerator 必须是安全整数"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/money.test.ts"
  }
}
```
