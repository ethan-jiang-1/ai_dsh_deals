---
status: 排查中
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-451：computeLedgerSignature 遗漏 原始资料/ 根目录证据文件，修改被引用原文后账本指纹不变

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

读 ledger-signature.ts 后修改演示目录 原始资料/2026-11-25-岚山港-竞品邮件.md 对比签名

## 症状

修改 `原始资料/` 根目录下的被引用证据文件（例如 `原始资料/2026-11-25-岚山港-竞品邮件.md`，会直接将 `岚山港` 竞品风险从「已发现」变为「待核实」）后，`computeLedgerSignature` 返回的 16 位指纹**完全不变**，导致打开中的会话与看板无法触发底表/原文变更漂移告警。

## 复现

1. 复制 `deals-workspace/生意管家` 到临时目录。
2. 计算 `sig1 = computeLedgerSignature(dir, { asOf: '2026-12-17' })`。
3. 覆写 `原始资料/2026-11-25-岚山港-竞品邮件.md` 内容。
4. 计算 `sig2 = computeLedgerSignature(dir, { asOf: '2026-12-17' })`。
5. 实测输出：`sig1=0c1f0b5dac11236a, sig2=0c1f0b5dac11236a`（完全相等）。

## 根因定位

`packages/dsh-deals-butler/src/engine/ledger-signature.ts:17-50, 56-100` 仅扫描 `SIGNATURE_FILES`、`原始资料/L1/`、`缓存/L1/`、`定制叠加/archetypes/` 与 `快照/`，未扫描 `原始资料/` 根目录（而演示工作区及 `信号.csv`/`互动态.csv` 引用的原文正存放于此）。

## 预期合同

凡会影响风险核验结果或原文高亮的受信任数据目录文件发生改动，`ledgerSignature` 必须改变。

## 牵出的失败类

mistakeClass: ledger-signature-drift

指纹收集器只覆盖了 `原始资料/L1/` 子目录，遗漏了非 L1 的 `原始资料/` 证据文档目录。

## 证据面与未验证边界

- 已证：`computeLedgerSignature` 引擎定向脚本复现。
- 未证：大体积 `原始资料/` 目录（如数百 MB PDF）的扫描耗时边界（修复时须复用文件大小与扩展名上限）。

## 修复判据

1. 修改 `原始资料/2026-11-25-岚山港-竞品邮件.md` 后 `sig2 !== sig1`，同时保持防符号链接逃逸与体积上限保护。
