---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-357：只注册自定义 kernel 的 Layer 2：kernel 生效但 origin=builtin、customized=false，/deal 仍称标准口径

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D：registry 只注册自定义 kernel，loadArchetypeBlueprints 后看 overlayStatus/applied、origin、projection.customized 与 kernelApplied=true

## 症状

只注册自定义 kernel 的 Layer 2 → `overlayStatus='applied'` 但 `origin='builtin'`、projection `customized=false`，`/deal` 仍说「使用随包标准口径」，而 kernel 实际生效（H08：`kernelApplied=true`）。`blueprint-loader.ts:665-666` + `:945-1032` 未为 kernel 设 origin。

## 分诊与授权

- 严重级：P2 — 投影/文案说「标准口径」但实际已用自定义 kernel（假「标准」标示）。
- 表面 / 边界：`engine/blueprint-loader.ts` 的 origin/customized 投影 / ② 行为
- DSH 不变量：来源标注必须与实际生效一致
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/H08-kernel-only-origin.ts`（见 lane D report D8）：kernelApplied=true 而 origin=builtin、customized=false。

## 根因（假设 → 已证）

kernel 注册分支未设置 origin/customized 标记，只有 threshold/override 分支会设。

## 牵出的失败类

自定义 kernel 的来源标注漏写（kernel origin unset）｜处置：本轮仅建卡。
