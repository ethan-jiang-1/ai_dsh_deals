---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-209：外币列别名漏识别：金额（万美金/万港元/万新币/万越南盾）被 autoDraft 当人民币万元

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 单位守卫边界：对 金额（万美金/万港元/万新币/万越南盾） 调 autoDraftColumnMapping+dryRun，看是否被当人民币 unit=wan 且无 alert

## 症状

autoDraftColumnMapping 对表头 金额（万美金）、金额（万港元）、金额（万新币）、金额（万越南盾） 都给出 amount source 该列、unit='wan'、dryRun ok=true、unitAlert=null、amountCents=50000000（把 50 当人民币万元）；对照 金额（万美元） 正确会排除。FOREIGN_CURRENCY_HEADER_RE 漏了 美金/港元/新币/越南盾。DATA-CONTRACT.md:113 要求排除外币列。

## 分诊与授权

- 严重级：P2 — 与 BUG-128 同级（自动草稿把外币当人民币）；接受草稿会静默错金额。
- 表面 / 边界：engine connector-mapping 自动草稿 / ② 行为
- DSH 不变量：外币不得混入人民币口径
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-fx-alias-gap.ts（lead 复跑 exit 0）：

  金额（万美金） => amount source "金额（万美金）" unit wan dryRun ok true alert null amountCents 50000000
  万港元、万新币、万越南盾 同样；对照 金额（万美元） 正确 sourceColumn null / unit yuan

期望：这些同为外币列，应像 万美元 一样不自动映射（或给 UNIT_MISMATCH_10000X）。

## 根因（假设 → 已证）

connector-mapping.ts:196 的 FOREIGN_CURRENCY_HEADER_RE 缺 美金/港元/新币/越南盾；:222-245 自动映射、:274-276,323-335 干跑。

## 牵出的失败类

外币列别名漏识别第 2 次｜BUG-128 残留（只修列表内币种）｜处置：待用户决定修复。


## 修法

扩展 FOREIGN_CURRENCY_HEADER_RE 覆盖 美金/港元/新币/新元/越南盾/泰铢/卢比/卢布/瑞士法郎/瑞郎/林吉特/比索 及对应 ISO 码。

## 修复判据

金额（万美金/万港元/万新币/万越南盾）均不被 autoDraftColumnMapping 误映射为人民币万元。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-209

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-209|BUG-210|BUG-211|BUG-212\" tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "BUG-209: 金额（万美金） must not auto-map as CNY ('金额（万美金）' !== null)"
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
