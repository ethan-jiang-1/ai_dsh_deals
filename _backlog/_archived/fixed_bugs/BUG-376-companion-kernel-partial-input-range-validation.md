---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-376：companion kernel 只校验 9 个字段：annualCapitalRateBps=-1000 得负融资、净利虚增，内置核会 throw

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane M：给 companion kernel 喂 annualCapitalRateBps=-1000 / surchargeRateBps=9999 等越界值，companion 接受并算错，内置 evalTradeEpc 全部 throw

## 症状

companion template 的自定义 trade-epc kernel 只校验 9 个字段，缺 `surchargeRateBps`/`rebateRateBps`/`upstreamPrepayBps`/`retentionExtraDays`/`annualCapitalRateBps`/`floorNetMarginBps`/`targetNetMarginBps`/`peakCashCapCents`/`logisticsVatRateBps` 的范围校验：`annualCapitalRateBps=-1000` 被接受 → `financing=-24,657,534`（负融资）、`netProfit=524,657,534`（虚增）；`surchargeRateBps=9999`、`rebateRateBps=9999`、`upstreamPrepayBps=99999`、`retentionExtraDays=-5`、`peakCashCapCents=-1`、`logisticsVatRateBps=99999` 全被接受，而内置 evalTradeEpc 全部 throw「超出允许范围」。工具 schema 只写 integer，无其它守卫。

## 分诊与授权

- 严重级：P1 — 非法范围输入不 fail-loud，负融资把净利虚增；同一输入内置核拒绝、companion 接受并给出错误结论。
- 表面 / 边界：`packages/dsh-deals-companion-template/src/index.ts` 自定义 kernel 的输入校验 / ② 行为
- DSH 不变量：数字由代码算 / 非法输入必须 fail-loud
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-m/repro-range.ts`
边界：`companion/src/index.ts` 的 `assertSafeInt` 只覆盖 9 个字段 — 实际输出：

```text
companion accepts: verdict= 有条件接 financing= -24657534 netProfit= 524657534 rev= 1000000000 peak= 500000000
builtin throws: annualCapitalRateBps 超出允许范围 [0, 5000]
companion ACCEPT surchargeRateBps 9999 ... (builtin THROW 超出允许范围 [0, 3000])
companion ACCEPT rebateRateBps 9999 ...      (builtin THROW [0, 5000])
companion ACCEPT upstreamPrepayBps 99999 ... (builtin THROW [0, 10000])
companion ACCEPT retentionExtraDays -5 ...   (builtin THROW [0, 730])
companion ACCEPT peakCashCapCents -1 ...     (builtin THROW [0, 100000000000000])
companion ACCEPT logisticsVatRateBps 99999 ...(builtin THROW [0, 5000])
```

## 根因（假设 → 已证）

companion kernel 开头只 `assertSafeInt` 了 quoteAmountCents/vatRateBps/bomCostCents/bomVatRateBps/logisticsAndInstallCents/supplierPayDays/customerPayDays/customerAdvanceBps/retentionBps；其余字段直接参与 BigInt 运算，负值与超界值被接受。

## 牵出的失败类

自定义 token 校验只覆盖部分字段（partial input validation in custom kernel）｜处置：本轮仅建卡。

## 修法

补全 trade-epc companion kernel 的输入范围校验：logisticsVatRateBps/surchargeRateBps/rebateRateBps/upstreamPrepayBps/retentionExtraDays/annualCapitalRateBps/floorNetMarginBps/targetNetMarginBps/peakCashCapCents 与 rebateLocked 类型，边界对齐 builtin。

## 修复判据

7 个越界样本逐一 throw（annualCapitalRateBps=-1000 等）；内置同样 throw；合法值通过。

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
    "output": "BUG-372 新回归断言在 76fbb79 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-372' tests/engine/phase2-audit-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/phase2-audit-fixes.contract.test.ts"
  },
  "mistakeClass": "companion-partial-input-range-validation",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时数值/校验/分支行为断言；无编译期类型或集中门禁可直接捕获"
}
```
