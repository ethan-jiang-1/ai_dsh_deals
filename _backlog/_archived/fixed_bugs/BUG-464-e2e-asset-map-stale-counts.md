---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-464：E2E-ASSET-MAP 行数/合计大面积过期（12/18 行不符）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

wc -l 对照 E2E-ASSET-MAP 行数，e2e 合计 4373→4460、10 行计数过期

## 症状

`docs/verification/E2E-ASSET-MAP.md` 的行数表大面积过期（12/18 行不符），e2e 合计差 87 行：文档写 e2e 合计 `4373 (490+514+401+297+1057+1614)`，实际 `4460`（session 1057→1120、runner 1614→1638）；另有 dsh-contract-smoke 165→282、harness-smoke 396→400、page-smoke 637→816、page-inspect 380→406、v2-page-e2e 1540→1684、connector-live-e2e 533→519、schedule-smoke 192→188、ledger-quick-refresh 207→209、dist-smoke 323→420、firefox-link-access 270→292 等；仅 6 行仍对。表头仍写“上次复核 2026-12-25”。

## 复现

```sh
wc -l probes/e2e/*.ts probes/browser/*.ts probes/dsh/*.ts
# 逐行对照 docs/verification/E2E-ASSET-MAP.md:9-21
```

## 预期合同

资产台账是审计入口，计数/耗时/复核日期要可直接复核；过期应同步或标注“截至日期”（文档自身边界节第 41 行也写 `行数为 2026-12-25 wc -l`）。

## 根因（已证）

`docs/verification/E2E-ASSET-MAP.md:9-21,41`：文档停在 25 日，源码 26 日继续变更（V9/hardening/refactor）。

## 去重

无同题归档卡。


## 修法

按 2026-12-27 `wc -l` 重算每个探针行数与 e2e 合计（4927，含新 oracles.ts），更新复核日期/边界措辞；新增按资产表解析所有 probe 链接并核对实际行数的测试。

## 牵出的失败类

同机制再次发生｜mistakeClass: doc-and-map-drift｜处置：L1 类修——资产表的每行行数由测试与 wc 真值对账，不再只手填。

## 修复判据

E2E-ASSET-MAP 所有 probe 行数等于 wc -l（18 行 + e2e 合计 4927 / 7 文件），复核日期 2026-12-27；测试 E2E asset map line counts match the working tree 通过。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：wc 全量重算（e2e 498+514+633+299+1206+1751+26=4927），资产表更新日期/边界；解析式行数守卫通过；单测 17/17。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "docs/verification/E2E-ASSET-MAP.md",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "✖ E2E asset map line counts match the working tree — expected 637 actual 879（page-smoke 等 12/18 行）"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "doc-and-map-drift",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设资产台账行数可一次手填并长期保持；实测 18 行大面积过期、记录停在 25 日，已按 2026-12-27 wc -l 全量重算并加可执行行数守卫。"
}
```
