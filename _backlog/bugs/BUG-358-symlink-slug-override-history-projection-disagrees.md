---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-358：软链 slug 目录被 loader 拒但 projection overrideHistory.hasOverrides=true、store 报 false（UI 撤销必失败）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D：建软链 slug 目录，对照 loadArchetypeBlueprints 投影 overrideHistory 与 getArchetypeOverrideHistory 的 hasOverrides

## 症状

软链的 `<slug>` 目录被 loader 拒（warning、threshold 未生效），但 projection 的 `overrideHistory.hasOverrides=true`；store 自己的 `getArchetypeOverrideHistory` 报 false。`readSlugHistorySummary:1138` 只查顶层两层、不查 slug。UI 会显示撤销按钮，但 store 会 `SYMLINK_REJECTED`。

## 分诊与授权

- 严重级：P2 — projection 与 store 对同一状态给出相反结论（撤销按钮可点但必失败）。
- 表面 / 边界：`engine/blueprint-loader.ts` readSlugHistorySummary × `archetype-override-store.ts` / ② 行为
- DSH 不变量：同一事实同源
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/H09-symlink-history.ts` 与 `H09b`（lane D report D9）：projection hasOverrides=true，getArchetypeOverrideHistory 报 false，loader warning。

## 根因（假设 → 已证）

`readSlugHistorySummary:1138` 只查顶层两层，不查 slug 的符号链接；store 的读取路径会逐级 lstat 拒软链。

## 牵出的失败类

历史摘要读取与写入路径的软链校验不对称（symlink check asymmetry）｜处置：本轮仅建卡。
