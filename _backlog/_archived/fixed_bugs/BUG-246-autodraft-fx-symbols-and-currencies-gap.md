---
status: 已修
severity: P0
opened: 2026-12-23
source: contract
---

# BUG-246：外币符号与币种别名漏检，$/€/£/印尼盾/新西兰元等按人民币通过干跑

> 严重级别：P0｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04/Ch.02 外币表头定向 Fuzz）

## 症状
`FOREIGN_CURRENCY_HEADER_RE` 漏掉币种符号（`$`、`€`、`£`）及常见币种/别名（`IDR`、`印尼盾`、`马币`、`澳币`、`BRL`、`巴西雷亚尔`、`MXN`、`NZD`、`新西兰元`、`MOP`、`澳门元`、`ZAR`、`AED`、`SEK`）。当原值 ≥ 50,000 时，`dryRunMappingRows` 返回 `ok: true` 并直接按人民币整数分落库。

## 分诊与授权
- 严重级：P0 — 外币金额被静默当人民币汇总，造成严重金额失真
- 表面 / 边界：数据合同/引擎（`connector-mapping.ts`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / 外币排斥守卫
- 授权：用户 2026-12-23 明确授权推进全部 67 张活跃缺陷修复（「你来推动所有bug全部解决」）。

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/06-extra-repros.ts`（第 1 节）及 `node /tmp/round4-lane-f/05-deep-verify.ts`
边界：`packages/dsh-deals-butler/src/engine/connector-mapping.ts:214-218, 255, 292` — 实际输出：
```text
金额（IDR）: col=金额（IDR） unit=yuan dryRun.ok=true cents=10000000
金额（印尼盾）: col=金额（印尼盾） unit=yuan dryRun.ok=true cents=10000000
金额（马币）: col=金额（马币） unit=yuan dryRun.ok=true cents=10000000
金额（澳币）: col=金额（澳币） unit=yuan dryRun.ok=true cents=10000000
金额（BRL）: col=金额（BRL） unit=yuan dryRun.ok=true cents=10000000
金额（新西兰元）: col=金额（新西兰元） unit=yuan dryRun.ok=true cents=10000000
金额（澳门元）: col=金额（澳门元） unit=yuan dryRun.ok=true cents=10000000
金额（$）: col=金额（$） unit=yuan dryRun.ok=true cents=10000000
金额（€）: col=金额（€） unit=yuan dryRun.ok=true cents=10000000
金额（£）: col=金额（£） unit=yuan dryRun.ok=true cents=10000000
```

## 根因（假设 → 已证）
黑名单正则 `FOREIGN_CURRENCY_HEADER_RE` 未覆盖国际货币符号与全部常见币种/中文别名。

## 牵出的失败类
同机制第 3 次（继 BUG-128 `万美元`、BUG-209 `万美金/万港元/万新币/万越南盾` 后的黑名单遗漏）｜处置：本轮仅建卡，待修阶段宜改用「显式人民币/无币种白名单或完整 ISO 4217 + 符号表」。

## 修法

Expanded foreign currency detection into FOREIGN_CURRENCY_SYMBOL_RE, word-bounded case-insensitive FOREIGN_CURRENCY_ISO_RE, and FOREIGN_CURRENCY_CN_RE; blocked in autoDraftColumnMapping and dryRunMappingRows (code FOREIGN_CURRENCY_UNSUPPORTED, ok=false) and enforced in data.ts/remote-cache.ts while keeping CNY/RMB/人民币/元/万元/¥/￥ allowed.

## 修复判据

- All listed currency symbols ($, €, £, ₩, ₹, ₫, ₱, ฿, ₽, R$, S$, HK$, A$, C$, NZ$, NT$) are excluded and blocked
- Word-bounded case-insensitive ISO 4217 codes (USD..TRY etc.) are excluded and blocked
- Chinese currency aliases (美金/美元/印尼盾/马币/澳币/新西兰元/澳门元/etc.) are excluded and blocked
- CNY/RMB/人民币/元/万元/¥/￥ remain allowed

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "packages/dsh-deals-butler/src/engine/data.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-246: foreign currency symbols, ISO 4217 codes, and Chinese aliases are blocked in autoDraft and dryRun (0.240958ms)\n  AssertionError [ERR_ASSERTION]: BUG-246: 金额（$） must not auto-map\n  \n  '金额（$）' !== null"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-mapping.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "packages/dsh-deals-butler/src/engine/data.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-246: foreign currency symbols, ISO 4217 codes, and Chinese aliases are blocked in autoDraft and dryRun (0.240958ms)\n  AssertionError [ERR_ASSERTION]: BUG-246: 金额（$） must not auto-map\n  \n  '金额（$）' !== null"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-mapping.contract.test.ts"
  }
}
```
