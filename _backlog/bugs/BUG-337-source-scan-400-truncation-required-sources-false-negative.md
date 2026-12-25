---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-337：listWorkspaceSourceFiles 400 文件/深度 4 截断无提示，required-sources 对存在的文件报未找到

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane E：在 原始资料 下放 400 个 aaa-*.md + zz-required/required.md，entry gate required-sources 得到 block 实际 0，但文件存在

## 症状

`listWorkspaceSourceFiles` 400 文件 / 深度 4 截断没有提示：`MAX_SOURCE_SCAN_FILES=400`、`MAX_SOURCE_SCAN_DEPTH=4` 硬编码且不向调用方暴露截断标记；文件按 `readdirSync().sort()` 深度优先，超过 400 后的文件（含子目录）静默丢弃。entry gate 的 `required-sources` 只在 `context.sourceFiles` 里找前缀，找不到就 block 并说「未找到…实际 0」——即使该文件确实存在。

## 分诊与授权

- 严重级：P2 — 假阴性拦截；`required-sources` 是唯一使用 sourceFiles 的 entry check，逆序命名/大工作区会触发。
- 表面 / 边界：`tools/workflow-runner.ts` `listWorkspaceSourceFiles` × `engine/workflow-gate-core.ts` required-sources / ② 行为
- DSH 不变量：证据存在不得报未找到；截断需显式
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e2-e6-e7.ts`
边界：`workflow-runner.ts:47-48,215-259`（`:224` `out.length >= MAX_SOURCE_SCAN_FILES`）、`workflow-gate-core.ts:1130-1141` — 实际输出：

```text
[E6] list length= 400 has required= false
[E6] entry action= block failureDiffs= ["req-src: 未找到满足前缀 原始资料/zz-required/ 的源文档（需 ≥1，实际 0）"]
[E6] validate mutated wf ok= true
```

（dataDir/原始资料 下放 400 个 `aaa-*.md` + `zz-required/required.md`，entry gate required-sources 要求 `原始资料/zz-required/`。）

期望：存在文件就应被 required-sources 看到，或至少明确提示扫描被截断，不能报「实际 0」。

## 根因（假设 → 已证）

`listWorkspaceSourceFiles` 的 400/4 硬上限静默截断且不返回截断标志；`evaluateEntryGate` 的 required-sources 只看截断后的 `sourceFiles`。

## 牵出的失败类

有界扫描静默截断导致 required-sources 假阴性｜处置：本轮仅建卡。
