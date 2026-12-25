---
status: 排查中
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-362：走查清单/ARCHITECTURE 的 Tab 名仍写 6+1 生意类型/业务规则口径，实际 locale 是「生意模型与口径」

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane H（文档对拍）：grep 走查清单与 ARCHITECTURE 的 Tab 名，对照 locales.ts hubTabRules 实际值

## 症状

V7.2 改名后走查清单 `docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md:11` 仍写「第 3 页签『6+1 生意类型』」，实际 locale `hubTabRules='生意模型与口径'`（`locales.ts:1526`）；`ARCHITECTURE.md:66` 表里仍写 Tab 名「业务规则口径」（同文件 `:161` 已是「生意模型与口径」）。

## 分诊与授权

- 严重级：P2 — 文档/走查清单名称漂移（会让人找不到页签）。
- 表面 / 边界：docs 的 walkthrough 清单 / ④ 文档
- DSH 不变量：文档与 locale 一致
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现：`grep -n "6+1 生意类型\|业务规则口径" docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md docs/design/ARCHITECTURE.md` 对照 `locales.ts:1526` 的 `hubTabRules` 实际值「生意模型与口径」。

## 根因（假设 → 已证）

V7.2 把 Tab 改名并新增 6+1 工作室时，这两处旧名未同步。

## 牵出的失败类

改名后文档引用未同步（stale UI label references）｜处置：本轮仅建卡。
