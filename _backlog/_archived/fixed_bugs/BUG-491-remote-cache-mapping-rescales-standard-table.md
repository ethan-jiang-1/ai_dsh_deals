---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-491：远端缓存被数据源映射把标准中文商机表按 wan 缩放，120 元→1,200,000 元（BUG-259 复发）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

对照 data.ts 的 BUG-259 missing-gate 修复；remote-cache 独立路径在 hasStandard 时仍激活 mapping。probe-remote-mapping：local 120 vs remote 120000000

## 症状

远端缓存仍被 `数据源映射.json` 覆盖完整标准中文商机表，造成 10,000 倍量级的金额误读（BUG-259 复发）：本地标准商机表 `销售/商机表.csv` 直读为 120 元（mappingApplied false）；同一份标准表在 `缓存/L0/商机表.csv` 中却被按 `unit:"wan"` 缩放并把本地 120 元与远端 1,200,000 元标为「冲突」：local 12000 分 vs remote 120000000 分，delta 119988000。BUG-259 的修复只在 `data.ts` 的 missing 分支生效，`remote-cache.ts` 有独立路径没有同样判断。

## 复现

```sh
node /tmp/deals-hunt-data-evidence/probe-remote-mapping.ts
# local status read mappingApplied false amount 120
# conflict local 12000 remote 120000000 delta 119988000
# remote evidence excerpt ... 金额=120 ...
```

## 预期合同及出处

DATA-CONTRACT.md:114「标准中文表头继续优先直读」；:119 远端缓存与本地 `销售/商机表` 按整数分对账。已存在 mapping 但标准表头齐全时不得再缩放。

## 根因（已证）

`packages/dsh-deals-butler/src/engine/remote-cache.ts:475-483` 在 `hasStandard` 已为真时仍只要 5 个 core 映射列存在就 `activeMapping = hybrid.mapping`（注释还称 “Match data.ts precedence”）；本地正确写法 `data.ts:292-301`。

## 去重

BUG-259 已修但只改 data.ts；archive 中 remote+mapping 无其他命中 → 这是旧问题在 remote-cache 的复发。


## 修法

remote-cache 的 hasStandard 改用 `requiredHeaders("opportunities")`（完整必需列，与 data.ts 同源）；仅当缺标准必需列时 `!hasStandard` 才允许 hybrid.mapping 生效；部分列的旧测试夹具补全必需列以符合标准表。

## 牵出的失败类

同机制再次发生｜mistakeClass: unit-currency-and-scale-guard｜处置：L1 类修——remote-cache 与 data.ts 共用 requiredHeaders 标准表判定，标准表头优先直读。

## 修复判据

完整标准中文商机表 + 数据源映射 unit wan 读 120 元不缩放；缺标准必需列时 mapping 仍生效；旧 partial-header 测试更新为完整 8 列表。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：491 knownBug 转普通 test 通过；remote-cache-and-provenance 7/7（旧 partial-header 夹具补全 8 列必需列）；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/remote-cache-and-provenance.contract.test.ts",
    "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 1,
    "output": "旧标准远端 ledger 被映射缩放：localCents=12000, remoteCents=120000000, deltaCents=119988000（BUG-491 已知）"
  },
  "green": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  },
  "mistakeClass": "unit-currency-and-scale-guard",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 remote-cache 的 hasStandard（5 列）时仍可按 5 个 core 映射列激活 mapping 来对齐 data.ts；实测标准中文商机表被 unit:wan 缩放 120→1,200,000，已改为按 requiredHeaders 的完整标准表头优先直读。"
}
```
