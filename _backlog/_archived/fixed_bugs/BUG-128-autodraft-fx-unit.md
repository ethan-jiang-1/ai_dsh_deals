---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-128：autoDraftColumnMapping 把「金额（万美元）」自动判为人民币 unit:'wan'，干跑也因外币排除而不拦 → 50 万美元静默变 50,000,000 分

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 单位守卫边界：对表头「金额（万美元）」调 autoDraftColumnMapping+dryRunMappingRows，判为 yuan/wan、ok=true，无外币单位告警。

## 症状

对表头 `金额（万美元）` 自动草稿给出 `unit='wan'`、`amountMultiplierToCents=1000000`，`dryRunMappingRows` 返回 `ok=true, unitAlert=null`，50 → 50,000,000n 分（人民币口径），外币币种被彻底丢失。detectedUnit 只看 matched.includes('万')，未复用 isForeignCurrency；dryRun 的外币排除只决定「不报单位错配」，不等于该列可用人民币单位缩放。

## 分诊与授权

- 严重级：P2 — 自动草稿对外币列静默当人民币万元（autoDraft 主要在客户端 demo/导出 API 接线）。
- 表面 / 边界：engine connector-mapping / ② 行为（autoDraft+dryRun 直接调用）
- DSH 不变量：外币不得混入人民币口径
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-128/repro-autodraft-fx-unit.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:111「…排除外币列（如 美元/欧元/日元/新加坡元/澳元/韩元 等），遇 万元 与 元 10,000× 错配即返回 UNIT_MISMATCH_10000X 阻断保存。」

代码：connector-mapping.ts:211-213（matched.includes('万') → wan）、:242 isForeignCurrency、:291+。

## 根因（假设 → 待证）

autoDraftColumnMapping 检测单位只看表头是否含「万」，未复用 isForeignCurrency；dryRun 的外币排除不报错不等于可缩放。

## 修法

抽出 FOREIGN_CURRENCY_HEADER_RE / isForeignCurrencyHeader 共用（dryRun 原先的内联正则也复用）；autoDraftColumnMapping 在 amount 列命中外币表头时把 matched 置 null（status=unmapped），不再 unit='wan' 按人民币万元缩放；dryRun 的 missingColumns 会列出 金额 供人工映射。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-autodraft-fx-unit.ts](../../../tests/repro/BUG-128/repro-autodraft-fx-unit.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-128' tests/engine/connector-mapping.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: '金额（万美元）' !== null (foreign-currency amount auto-mapped as CNY wan)"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-128' tests/engine/connector-mapping.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-mapping.contract.test.ts"
  }
}
```
