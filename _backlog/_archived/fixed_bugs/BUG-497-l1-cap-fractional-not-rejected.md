---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-497：L1 上限传非整数 1.5 天不回退默认，按 1.5 天窗口/2 段生效

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-serial60 下半段：maxDays 1.5、maxSegmentsPerDeal 1.5 → kept a,b dropped 超出近 1.5 天窗口

## 症状

L1 上限参数传非整数（`maxDays:1.5`、`maxSegmentsPerDeal:1.5`）不会按合同「非法值回退默认上限」，而是按进位方式生效：1.5 天窗口 + `curSegs >= 1.5` 变成最多 2 段（`kept ['a','b']`、dropped '超出近 1.5 天窗口'）。预期应回退默认 30 天/5 段。

## 复现

```sh
node /tmp/deals-hunt-data-evidence/probe-serial60.ts   # 下半段
# fractional maxDays=1.5 maxSegments=1.5 kept: [ 'a', 'b' ] dropped: [ '超出近 1.5 天窗口' ]
```

## 预期合同及出处

DATA-CONTRACT.md:117「maxDays/maxSegmentsPerDeal/maxBytesPerDeal 非法值回退默认上限」；天数与段数应为非负整数。

## 根因（已证）

`engine/connector-mapping.ts:881-883` 只判 Number.isFinite && >= 0，不判 Number.isSafeInteger。

## 去重

BUG-104/142 是 scan 忽略整个 l1Caps，不是参数校验，无同条。


## 修法

`enforceL1FetchCaps` 的 maxDays/maxSegmentsPerDeal/maxBytesPerDeal 三处校验由 `Number.isFinite && >=0` 改 `Number.isSafeInteger && >=0`；非法（含小数）回退 L1_FETCH_LIMITS 默认。

## 牵出的失败类

同机制再次发生｜mistakeClass: serialization-and-budget-bounds｜处置：L1 类修——上限参数在唯一入口用整数类型守卫，非法即回退默认预算。

## 修复判据

maxDays=1.5/maxSegmentsPerDeal=1.5/maxBytesPerDeal=1.5 时按默认 30 天/5 段，3 条近窗 items 全 kept；正常整数 cap 仍生效。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：新增 1.5 小数 cap 回退默认测试通过（kept a,b,c）；engine 输入合同测试 2/2；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/input-contract-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/input-contract-hardening.contract.test.ts",
    "exit": 1,
    "output": "旧 fractional maxDays=1.5 maxSegments=1.5 kept [\"a\",\"b\"] dropped [\"超出近 1.5 天窗口\"]"
  },
  "green": {
    "command": "node --test tests/engine/input-contract-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/input-contract-hardening.contract.test.ts"
  },
  "mistakeClass": "serialization-and-budget-bounds",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 Number.isFinite && >=0 足以校验 L1 cap；实测 1.5 天 cap 被接受并按 1.5 天/2 段生效，已改 Number.isSafeInteger，小数回退默认 30/5/2MiB。"
}
```
