---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-293：映射unit:wan时剥离“元”字将12.34元放大10000倍；money.ts剥离中间符号

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.02 四向差分 CSV vs Mapped & money.ts Fuzz）

## 症状
1) 映射表 `unit: 'wan'` 下，单元格显式写 `"12.34元"` 时剥离「元」字后仍按万元放大 10,000×（存成 `12340000` 分 = 12.34 万）；
2) `money.ts` 全球剥离数字中间的货币/百分号符号，把 `"100元200"` 解析成 `10020000`、`"¥100¥200"` 解析成 `10020000`、`"1%2%"` 解析成 `1200`。

## 分诊与授权
- 严重级：P1 — 畸形金额/单位冲突未被拒绝反而被静默拼接或放大 10,000×
- 表面 / 边界：数据合同/引擎（`connector-mapping.ts:159`、`money.ts:69-70`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / 金额解析原语
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/01-four-way-diff.ts`
边界：`connector-mapping.ts:159`、`money.ts:69-70` — 实际输出：
```text
=== [mapped_wan_with_yuan_suffix] ===
CSV vs MAP DIFF:
  CSV:  {"status":"read","rows":[{"rowNumber":2,"id":"OPP-1","amountCents":10000000,...}]}
  MAP:  {"status":"read","rows":[{"rowNumber":2,"id":"OPP-1","amountCents":12340000,...}]}
money "100元200" => {"ok":true,"value":10020000}
money "¥100¥200" => {"ok":true,"value":10020000}
percent "1%2%" => {"ok":true,"value":1200}
```

## 根因（假设 → 已证）
`parseDecimalToScaledBigInt` 与 `parseScaledDecimal` 用全局正则 `.replace(/[¥￥元,\s，]/g, '')` 剥离符号，未限制仅去首尾且未拦截 `unit: 'wan'` 与显式「元」后缀冲突。

## 牵出的失败类
宽松全局字符剥离导致静默错数｜处置：本轮仅建卡。

## 修法

Replaced global symbol stripping in parseScaledDecimal with strict single leading ¥/￥, single trailing 元, and single trailing % stripping, rejecting any remaining mid-token or duplicated symbols.；Updated parseDecimalToScaledBigInt to accept explicit unit, reject bare 元 suffix when unit=wan (and 万/万元 when unit=yuan), reject percent signs anywhere, allow only leading optional sign + single leading ¥/￥, and reject any mid-token currency/unit symbols.

## 修复判据

- rejects '100元200', '¥100¥200', '¥¥100', '100元元', '元100', '100¥', '1%2%', '%9', '9%%'
- preserves '¥1,200,000.00', '1200元', '1200 元', '9%', '-¥500', '¥-500'
- 12.34元 under unit=wan returns null and blocks dryRun
- 100元200, ¥100¥200, 1%2%, and 100万元 under unit=yuan return null and block dryRun
- Valid 1200元 and scientific notation 1.2E+6 under unit=yuan continue to work

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/money.ts",
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-293: parseScaledDecimal rejects mid-token and duplicated currency/percent symbols: true !== false"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/money.test.ts"
  }
}
```
