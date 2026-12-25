---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-359：loadArchetypeBlueprints 吞掉 loadRules 的坏 JSON warning，overlayStatus=none 静默回退默认值

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D：写坏 规则.json，loadRules 返回『不是合法 JSON』warning 但 loadArchetypeBlueprints warnings=[]、overlayStatus=none

## 症状

`loadArchetypeBlueprints` 吞掉 `loadRules()` 的 warning：坏的 `规则.json` 时 `loadRules` 有「不是合法 JSON」warning，但 loader `warnings=[]` 且 `overlayStatus='none'`（`blueprint-loader.ts:700-722`）。调用方因此不知道规则文件格式错误、回退到默认值。

## 分诊与授权

- 严重级：P2 — 重要输入的解析错误被吞（用户以为规则生效其实用了默认值）。
- 表面 / 边界：`engine/blueprint-loader.ts` loadRules 的 warning 传播 / ② 行为
- DSH 不变量：fail-loud；解析失败要有 warning
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/H10-rules-warning-swallow.ts`（lane D report D10）：坏 规则.json → loader warnings=[]、overlayStatus='none'；loadRules 本身返回「不是合法 JSON」warning。

## 根因（假设 → 已证）

`loadArchetypeBlueprints` 调 `loadRules()` 只看返回值，没有把其 warnings 并入 `loaded.warnings`。

## 牵出的失败类

下层 warning 在组合点被吞（warning swallow）｜处置：本轮仅建卡。
