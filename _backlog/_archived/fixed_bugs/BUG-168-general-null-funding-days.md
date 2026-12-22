---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-168：general-fallback 的 knownFundingDays=null 被静默当作 0 融资：缺关键口径仍判 能接

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 未知降级：schema 的 knownFundingDays=null，看 verdict/confidence/financing。

## 症状

general-fallback 的 knownFundingDays=null 被静默当作 0 融资：analyze-schema 的 knownFundingDays 是 required 且描述「number 或 null」，null 是唯一合法表达「回款账期未知」的方式；但它使 financingCents=0、hasEconomicUnknown=false → verdict 能接（confidence 推断，margin 7808 bps），cashflow 还静默用 T+? 但 day 设 60。

## 分诊与授权

- 严重级：P1 — 未知的垫资天数被当作 0 天融资（填假 0），关键未知口径反被无视并给 能接（合同 260 的反自欺承诺）。
- 表面 / 边界：engine（deal-economics-core.ts evalGeneralFallback + analyze-schema）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/econ-followup/repro-general-null-funding-days-can-accept.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:260「general-fallback 在存在关键未知成本/口径时主判定锁死『待核实』」；analyze-schema.ts:219/226 的 knownFundingDays；engine AGENTS「缺…返回未知/待核实，不要补默认值」。

## 根因（假设 → 已证）

已证 — deal-economics-core.ts:1274-1276 fundingDays===null → financing=0n；:1279-1280 hasEconomicUnknown 不读 knownFundingDays===null，:1287-1298 → 能接。

## 修法

general-fallback 的 knownFundingDays === null 计入 hasEconomicUnknown → 待核实（confidence 缺失）；已知 0/90 天仍正常。

## 牵出的失败类

同「null 未知被当 0 并给 能接」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（knownFundingDays=null → 待核实 或要求 unknowns）；修前 exit 1。
- 负控/邻接：已知账期 0 天仍正常；已知有限账期正常。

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
    "command": "node tests/helpers/hunt2/econ-followup/repro-general-null-funding-days-can-accept.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-general-null-funding-days-can-accept.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
