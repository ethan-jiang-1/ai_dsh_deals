---
status: 排查中
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-014：合法分值的商机求和超过安全整数时，overview 直接抛错而非报告未知

> 严重级别：P2｜发现：2026-12-18｜状态：排查中

## 抓法

两行超大商机金额跑 runOverview，捕获 formatCents 抛出的安全整数错误。

## 症状

两单商机金额各为 `50000000000000` 元，单行 `parseMoneyToCents` 均返回合法的整数分 `5000000000000000`；`runOverview` 在累加高置信在途（或已签/目标/回款）后生成超过 `Number.MAX_SAFE_INTEGER` 的和，最终 `formatCents` 抛 `金额必须是安全整数分`，整个首页 / `deals_overview` 没有返回，也没有 `unknowns`。合同强调金额用整数分、除法与大额乘法用 BigInt（`docs/design/DATA-CONTRACT.md` M5 段），不能靠 JS Number 的隐式精度丢失/崩溃。

## 分诊与授权

- 严重级：P2 — 需要超大金额输入；但输入在解析层被接受且没有越界提示，实际导致整个 M1 崩溃。
- 表面 / 边界：engine/overview（累加）+ money 格式化 / ② 行为
- DSH 不变量：fail-loud（要么算出安全数，要么显式未知/错误，不出现未捕获异常）
- 触及面：现有 M1 数字合同
- 授权：自授权（P1/P2 修理型；本轮只报不修）

## 复现

复现状态：稳定 — 临时引擎脚本

```sh
node /tmp/engine-core-probe/overview-overflow.ts
```

观测：

```text
parseMoneyToCents each: {"ok":true,"value":5000000000000000}
THREW: 金额必须是安全整数分
```

边界：`parseMoneyToCents` 接受单笔 >MAX_SAFE 之前的安全整数，但多笔相加/回款相加超过 MAX_SAFE；未涉及浮点金额，也不改变正常范围结果。

## 根因（已证）

`parseContracts`/`computeOverview`/`parseReceivables` 用 JS `+=` 累加金额并通过 `formatCents` 输出；`formatCents` 对安全整数之外抛错。没有在聚合层检查 safe integer，也没有把溢出转成 unknown/错误。

## 牵出的失败类

同一机制第 1 次：单值安全不等于聚合安全；`overview` 的已签、目标、高置信在途、回款与合计都可能共享这个缺陷。

## 修法（初步）

在聚合层用 BigInt 或显式安全范围校验；超出可报告范围时记录 unknown/fail-loud 而不是抛未捕获异常；补多行累加溢出测试。
