---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-504：EVIDENCE.md 仍称 ledgerSignature 不含 原始资料/ 原文，与 BUG-451 修复后的实现矛盾

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

sed docs/design/EVIDENCE.md:25 仍写不含原始资料 md/txt；BUG-451 已要求受信任目录改动改变签名

## 症状

`docs/design/EVIDENCE.md:25` 仍写 ledgerSignature「不含 `原始资料/` 下除 `来源状态.json` 外的原始 `.md`/`.txt` 全文」，早被 BUG-451 的修复反证（952？实际修复表示原始资料证据应纳入签名）；现文档与实现/已修 bug 合同互相矛盾，读文档的人会认为原始资料改动不影响指纹。

## 复现

```sh
sed -n 25p docs/design/EVIDENCE.md
# ...以及 快照/ 与 缓存/L1/ 目录；不含 原始资料/ 下除 来源状态.json 外的原始 .md/.txt 全文...
```

## 预期合同及出处

证据文档是合同正本；BUG-451 的已修合同「凡会影响风险核验结果或原文高亮的受信任数据目录文件发生改动，ledgerSignature 必须改变」。文档需与实现同源。

## 根因（已证）

`docs/design/EVIDENCE.md:25` 未随 BUG-451 的 ledger-signature 扫描范围扩展同步。

## 去重

无同题（属同一批文档漂移）。


## 修法

`docs/design/EVIDENCE.md` 的 ledgerSignature 范围改为覆盖 24 个关键表/规则/状态/缓存 L0、快照/、缓存 L1/、定制叠加/archetypes/ 与 原始资料/ 全部可校验证据（含 L1、不限层数/文件数）；`CONTRACT-TEST-MAP.md` 增 EV-03 行并刷新 EVIDENCE 合同指纹。

## 牵出的失败类

同机制再次发生｜mistakeClass: doc-and-map-drift｜处置：L1 类修——证据合同文字与签名实现、合同地图、永久测试同源。

## 修复判据

EVIDENCE.md 不再出现「不含 原始资料/ 下除」旧句，且写明 原始资料/ 下全部可校验/不受层数或文件数上限；合同地图 EV-03 存在且 EVIDENCE 指纹匹配。

授权：用户 2026-12-27 /goal 直派（W3）

## 修复落地（2026-12-27）

验证：W3 文档测试 pass；contract-map 24 行 0 problem；合同指纹已更新；pnpm verify 全绿。

审查：通过 — interrogate-W3/2026-12-27（0 P0；1 P1/4 P2 全部已修并复测：ES2022 isWellFormed、presentationMeta 截断边界、duplicate issue 去重、subkernel reason sanitize；边界回归已补）

```json fix-evidence
{
  "changes": [
    "docs/design/EVIDENCE.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "tests/engine/ledger-evidence-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 1,
    "output": "旧 EVIDENCE.md 仍含「不含 `原始资料/` 下除 `来源状态.json` 外」与实现矛盾，W3 文档断言失败"
  },
  "green": {
    "command": "node --test tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/ledger-evidence-invariants.contract.test.ts"
  },
  "mistakeClass": "doc-and-map-drift",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 EVIDENCE.md 是证据合同正本；实测 line 25 仍称 ledgerSignature 不含 原始资料/ 原文，与 BUG-451 实现矛盾，已同步为覆盖全部可校验证据（含 L1，不限层数/文件数）并更新合同地图/指纹。"
}
```
