---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-169：recurring-saas 的 financing 未计入自身垫资基数：peakCashOut 比自身 cashflow 最低点少 281163 分，floor=4520 能接应为 不能接

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 自洽不变量：peakCashOut vs -min(cashflow)；按真实 trough 重算 financing 看 verdict 翻转。

## 症状

recurring-saas 的 financing 未计入自身垫资基数：peakCashOut 比自己的 cashflow 最低点少 281163 分；按自身出现的最低累计重算融资 → profit 少 14136 → margin 4519 < floor 4520 → 能接 应为 不能接。代码用 financing 前的 year1Trough 算 peak 与 financing，却把扣完 financing 的 y1EndCum 写进 cashflow（M12 cumulative=−5873482=−peak−financing）。

## 分诊与授权

- 严重级：P1 — 同一结果内 peakCashOut 比自身 cashflow 最低累计小 financingCents；按合同 231 的真实垫资口径重算即把 floor 边界的 能接 翻成 不能接。
- 表面 / 边界：engine（deal-economics-core.ts evalRecurringSaas）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/econ-followup/repro-saas-financing-not-self-consistent.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:257「recurring-saas … 按 billingFrequency 核算真实首年现金缺口」；:231 资金成本口径；BUG-099 已确认的首年缺口口径（tests/engine/deal-economics.contract.test.ts 的现有断言）。

## 根因（假设 → 已证）

已证 — deal-economics-core.ts:781-783 用 financing 前的 year1Trough 算 year1PeakOut 与 financing；:788 y1EndCum=y1EndBeforeFinancing−financing；:794 写进 cashflow。融资成本被扣后的更深深谷没有回灌 financing（缺不动点）。

## 修法

recurring-saas 对「含 financing 的首年 trough」做不动点求解定 financing/peak/margin（peak=year1PeakOut=−minCum）；同步更新 BUG-099 的旧口径断言。

## 牵出的失败类

同 BUG-099「首年现金缺口未覆盖全年 trough」的残余（第 2 次）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（peak 覆盖扣融资后的 trough；margin 4519 → 不能接）；修前 exit 1。
- 负控/邻接：annual 计费原例不回归；其他 frequency 不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics.contract.test.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-saas-financing-not-self-consistent.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-saas-financing-not-self-consistent.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
