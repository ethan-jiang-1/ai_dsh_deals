---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-195：数据源映射后的金额解析器不认 1.2E+6 与 1200元：标准路径合法的金额在映射后变空、行失效

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 同一金额两条路径差分：标准 CSV/parseMoneyToCents 接受 1.2E+6、1200元，映射后 parseDecimalToScaledBigInt 返回空，逐格对拍

## 症状

同一金额字符串在标准路径与数据源映射路径的解析口径不同。parseMoneyToCents('1.2E+6') = {ok:true,value:120000000}，标准 CSV 读取 amount='1.2E+6'；映射 CSV 读取同一 cell 得到 amount=''。'1200元' 同样标准路径可读、映射后变空；映射 xlsx 的科学计数数字也丢成 amount=''。金额变空后行被判无效或降级。DATA-CONTRACT.md:59 的金额写法（如 ¥1,200,000.00 或 1200000）与 :73 的 xlsx 数字支持是同一口径。

## 分诊与授权

- 严重级：P1 — 标准路径合法、映射后静默丢金额（映射是 B1 新主路径）；同一输入两出口不同值。
- 表面 / 边界：engine connector-mapping / data 金额解析 / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-mapped-amount-parser.ts（lead 复跑 exit 0）关键输出：

  parseMoneyToCents("1.2E+6") = {ok:true,value:120000000}
  mapped CSV scientific: amount ""
  mapped xlsx scientific status read amount ""

期望：映射路径复用同一金额口径，amount 应为 1200000.00 / 1200.00。

## 根因（假设 → 已证）

connector-mapping.ts:158-171 的 parseDecimalToScaledBigInt 只接受 ^[+-]?\d+(\.\d+)?$，剥 ¥￥, 空白，但不剥 元、不认 e/E；data.ts:248-256 用它。标准口径 money.ts:78-104 支持 e/E 与 元。BUG-032 已确立 xlsx 数值的科学计数法是合法写法。

## 牵出的失败类

同一金额解析两口径，第 1 次｜BUG-032 的 xlsx 读取器邻接（未涉及映射解析器）｜处置：待用户决定修复；类级守卫：映射前后同一 cell 的 parseMoneyToCents 结果全等。


## 修法

parseDecimalToScaledBigInt 对齐 money.ts 口径：剥离 元 与处理纯字符串科学计数法展开，保持 BigInt 精度。

## 修复判据

映射路径对 1.2E+6 与 120000元/1200元 的解析结果与标准路径 parseMoneyToCents 一致。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-195

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-195: 标准读取 amount=\"1.2E+6\"，映射后 amount=\"\""
  },
  "green": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/intake-boundary.contract.test.ts"
  }
}
```
