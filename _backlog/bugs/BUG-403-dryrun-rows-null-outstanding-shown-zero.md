---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-403：extractRealDryRunRows 把 null/缺失 outstandingCents 当 0n，显示 ¥0 / 正常账期

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：feed truncated snapshot with outstandingCents missing → outstandingYuan ¥0 note 正常账期

## 症状

`extractRealDryRunRows` 把 null/缺失/非安全整数 `outstandingCents` 当 `0n` → `outstandingYuan:"¥0"`、note「正常账期」（`connector-model.ts:763-781`），违反 0 与 null 不可混淆；仅字段缺失/截断快照可达。

## 分诊与授权

- 严重级：P2 — null 金额被当 0 显示（既有 0 容忍规则的邻近）。
- 表面 / 边界：`client/connector-model.ts` extractRealDryRunRows / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-4 / `probes2.ts`（null outstanding → ¥0 / 正常账期）。
