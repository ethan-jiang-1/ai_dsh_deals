---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-347：规则.json 变更不触发 archetype skill provider invalidate，watcher 只 watch 定制叠加/archetypes

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D：写 规则.json 后 500ms invalidations=0，下一次 get 才 1；读 ensureWatcher 只 watch overlayDir

## 症状

`规则.json` 变更不触发 skill provider 的 `control.invalidate()`：skill watcher 只 `watch(overlayDir, {recursive:true})`（`archetype-skill-provider.ts:225-244`），而 `规则.json` 的 `quote.*` 会改变 fixed-delivery 的生效阈值、进而改变 archetype skill 附录；写规则 500ms 后 invalidations=0，只有下一次 `list/get` 才顺带发现。若 overlay 目录不存在，`ensureWatcher` 直接 return，连 watcher 都没有。

## 分诊与授权

- 严重级：P2 — 热刷新合同缺口（目录缓存可能保持旧内容，依赖下次主动拉取）。
- 表面 / 边界：`tools/archetype-skill-provider.ts` watcher/invalidate / ② 行为
- DSH 不变量：文件变化应使缓存失效
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/D04-rules-watch.ts`
边界：`archetype-skill-provider.ts:225-244`、`:246-252`（`observeStamp` 比较 `computeArchetypeOverlayStamp`，含 规则.json 的 stat，但只在 list/get 时）— 实际：写规则 500ms 后 invalidations=0，再 get 才 1。

## 根因（假设 → 已证）

`ensureWatcher` 只 watch overlayDir；规则.json 不在 watch 范围；observeStamp 的延迟检测只发生在 list/get。

## 牵出的失败类

watcher 监视范围小于依赖集（watch scope missing rule file）｜处置：本轮仅建卡。
