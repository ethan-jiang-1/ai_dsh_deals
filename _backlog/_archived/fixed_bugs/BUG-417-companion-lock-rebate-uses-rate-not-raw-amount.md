---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-417：companion kernel 用 rebateRateBps>0 代替 rawRebate>0：rawRebate=0 仍发 lockRebate danger 并降级

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane M：rawRebate=0 输入 companion 有条件接 [trade.lockRebate] vs builtin 能接

## 症状

companion kernel 用 `rebateRateBps>0` 代替 `rawRebate>0`（`:223`）：`rawRebate=0` 仍发 `trade.lockRebate`（danger）并降级。复现：companion 有条件接 [trade.lockRebate] vs builtin 能接 []。

## 分诊与授权

- 严重级：P2 — 假必谈条款（rawRebate 0 却报锁返点）。
- 表面 / 边界：`companion/src/index.ts` 自定义 kernel / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

`node /tmp/bughunt-r5/lane-m/repro-lockrebate.ts`

## 根因（假设 → 已证）

companion 用 `rebateRateBps > 0` 判断是否发 trade.lockRebate，而 builtin BUG-255 用 `rawRebate > 0n`（bom=0 或舍入后返点为 0 时不应生成该必谈条款）；条件抄成了比率而不是绝对返点额。

## 牵出的失败类

比例阈值与绝对金额混用；bom=0 时发出永不兑现的必谈条款，使能接被降成有条件接/不能接。

## 修法

companion kernel 的 lockRebate 条件用 rawRebate>0n 代替 rebateRateBps>0（bom 0 时 rawRebate=0 不再发 lockRebate）。

## 修复判据

bomCostCents=0 + rebateRateBps=400 + rebateLocked=false → companion 不出 trade.lockRebate（与 builtin 同）。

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
  "mistakeClass": "companion-rebate-rate-vs-raw-amount",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时数值/校验/分支行为断言；无编译期类型或集中门禁可直接捕获"
}
```
