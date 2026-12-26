---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-492：金额/百分比解析吞任意位置逗号空白，"1,2,3"→123、"1 2 3"→123、9 5%→9500bp

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-lax 调 parseMoneyToCents/parsePercentToBps/parseInteger 传非法分组值，全部 ok:true

## 症状

金额/百分比/整数解析会删除任意位置的逗号和空白，非法数字静默通过：`parseMoneyToCents("1,2,3") => 12300` 分、`"1 2 3"`、`"1\n000"` => 100000 分、`"12,34"`、`"9 5%"` => 9500bp、`parseInteger("1 2") => 12`；无任何「无法解析为数字」提示。千分位写错被吞后数值可为真实值的 10 倍。

## 复现

```sh
node /tmp/deals-hunt-data-evidence/probe-lax.ts
# "1,2,3" money {"ok":true,"value":12300} pct {"ok":true,"value":12300}
# "1 2 3" … # "1\n000" … # "9 5%" pct 9500
```

## 预期合同及出处

DATA-CONTRACT.md:59-60 只约定 `¥1,200,000.00`/`1200000` 写法；:42「无法解析为数字的业务值会被报告」。千分位写错/数字中间换行不应静默通过。

## 根因（已证）

`money.ts:73` `input.replace(/[,\s，]/g,'')`；`:162` parseInteger 同；`connector-mapping.ts:198` 映射金额 `replace(/[,，]/g,'')`。

## 去重

archive 千分位/逗号仅命中 BUG-106/130（会话内手输金额）与 BUG-293（映射符号），无同条。


## 修法

money.ts 新增 `normalizeGroupedDecimalText`（仅接受 plain digits 或 1–3 位首段+3 位千分位组，可选小数/指数）；parseScaledDecimal 与 parseInteger 改用它；connector-mapping 的金额 parser 复用同一 helper。

## 牵出的失败类

同机制再次发生｜mistakeClass: money-arithmetic-and-coercion｜处置：L1 类修——金额/百分比/整数的分组校验共用单一 helper，错位逗号与内部空白 fail-closed。

## 修复判据

1,2,3 / 1 2 3 / 1\n000 / 12,34 / 1 000.5 及 9 5% / 12,34% / 1 2% 全 ok:false；合法 ¥1,200,000.00 与 1200 元仍 ok；parseInteger("1 2") false。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：492 knownBug 转普通 test 通过；money/quote 相关测试全过；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/money.ts",
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 1,
    "output": "旧 lax numeric grouping accepted for money \"1,2,3\": {\"ok\":true,\"value\":12300}；parseInteger(\"1 2\") 接受"
  },
  "green": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  },
  "mistakeClass": "money-arithmetic-and-coercion",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设千分位/空白可以在解析前统一删除；实测 \"1,2,3\"→12300、\"1 2 3\"→12300、\"9 5%\"→9500bp、parseInteger(\"1 2\")→12，已改为只在合法千分位分组时剥逗号并拒绝内部空白。"
}
```
