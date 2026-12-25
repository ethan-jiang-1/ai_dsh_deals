---
status: 排查中
severity: P2
opened: 2026-12-25
source: toolchain
---

# BUG-352：Layer 2 同 id 覆写 workflow 后 wf:explain 的 Directory/可改文件仍指向 Layer 0 base

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane H：临时 companion 同 id workflow 改 title，wf:explain 显示 companion 标题但 Directory 仍为 01-fixed-delivery base

## 症状

Layer 2 同 id 覆写 workflow 后 `wf:explain` 仍报 Layer 0 的目录/可改文件：标题/steps 来自 companion（显示 COMPANION OVERRIDE TITLE），但 `Directory` 指向 `packages/.../archetypes/01-fixed-delivery/...` 的 base。`workflow-cli.ts:38-60` 先 `walk(ARCH_ROOT)` 建目录，`blueprint-loader.ts:691` 同 id 替换后 CLI 的 directory 查表未跟新。

## 分诊与授权

- 严重级：P2 — explain 输出误导 AI/维护者去改不生效的 base 文件。
- 表面 / 边界：`tools/workflow-cli.ts` explain × blueprint-loader 同 id 覆盖 / ② 行为（CLI）
- DSH 不变量：一屏解析的可改本地文件必须正确
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — 临时 companion 放同 id workflow 改 title → `wf:explain` 显示 companion 标题但 Directory=base 路径。脚本见 lane H report H5 复现节。

## 根因（假设 → 已证）

`walk(ARCH_ROOT)` 先建 base 目录表，同 id companion 覆盖后 CLI 的 directory lookup 未更新。

## 牵出的失败类

覆盖后目录元数据未随实体更新（override directory resolution stale）｜处置：本轮仅建卡。
