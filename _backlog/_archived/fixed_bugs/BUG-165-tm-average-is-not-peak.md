---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-165：time-material 用 totalPayroll/maxMonths 的月均当峰值：多角色工期不等时垫资被低估并翻 verdict

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 独立 oracle：按月展开每个角色薪资现金流求首周期真实峰值，与 monthlyCashOut×days/30 对拍。

## 症状

time-material 用 totalPayroll / maxMonths 的「月均」当峰值：roles=[lead 1人×12月 成本 10,000,000 分/月; jr 12人×1月 成本 1,000,000 分/月]、billingCycleDays=90（各角色无起始月字段，T0 同开工）时，前 90 天真实薪资占用 42,000,000，实际报告 monthlyCashOut=11,000,000×90/30=33,000,000、financing 488,219；用 42M 重算 financing=621,370，margin 6149 < floor 6153 → 不能接，但代码给 margin 6153 → 能接。

## 分诊与授权

- 严重级：P1 — 峰值垫资与融资被低估（42M→33M），floor 边界那单从 不能接 翻成 能接。
- 表面 / 边界：engine（deal-economics-core.ts evalTimeMaterial）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/econ-followup/repro-tm-average-is-not-peak.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:258「time-material（按人月驻场）：…一致口径闲置损耗 idle/(1-idle) 计入现金占用」；:231 资金成本口径；字段语义 peakCashOutCents「峰值净垫资」。

## 根因（假设 → 已证）

已证 — deal-economics-core.ts:961-964：maxMonths=Math.max(roles.months)，monthlyCashOut=roundedDiv(totalPayrollCash, maxMonths)，peakCashOut=monthlyCashOut×billingCycleDays/30；月均只对单角色/等工期成立，多角色 months 不等的月峰值（Σ_{months≥m} count×cost）未算。

## 修法

time-material 峰值改首结算周期真实应付薪资（按角色 months 展开逐月累加），等工期/单角色走原月均路径；亏损 trough 对 financing 不动点。

## 牵出的失败类

同「用月均当峰值」失败类（等价 BUG-101/BUG-127 峰值口径家族的邻接）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（按首周期真实峰值算 financing，margin 6149 < floor → 不能接）；修前 exit 1。
- 负控/邻接：等工期/单角色原值不变；1 月 order 边界不回归。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-tm-average-is-not-peak.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-tm-average-is-not-peak.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
