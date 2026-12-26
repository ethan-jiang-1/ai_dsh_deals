# Agent Note: 后台工作室老板专属规程保存与一键回退通道

Status: implemented

## Problem

在 V6.1 之前，企业要调整生意审单阈值、条款或工作流策略，必须手工编写 `*.override.json` 并放进 `<dataDir>/定制叠加/archetypes/<slug>/`。对于不懂 AI/JSON 的老板而言，系统在体感上是「完全只读、不能按自家规矩定制」；同时，早期只读边界（[V0.1 只读，不写回业务系统](2026-12-17-read-only-until-v1.md)）禁止的其实是写回外部 CRM/财务/邮箱及修改业务事实表，以及让 AI/LLM 越权改盘。

## Decision

在严守「业务事实表、外部系统与 AI/LLM 工具永远 100% 只读」的前提下，开放两条**仅老板本人在后台工作室页面显式点击触发**的 Host `WebRoute`（`POST`）：

1. `POST /deals-butler/archetype-override`：仅接受 `{ archetypeId, economics?, experience?, workflows? }`，服务端复用真实 `ARCHETYPE_DIR_SLUGS`、`ARCHETYPE_THRESHOLD_LIMITS`、`validateCostAdjuster`、`validateClauseRule` 与 `applyWorkflowOverride` 校验（零影子 schema），**拒绝任何放宽/关闭 `invariant` 硬底线锁的请求**；
2. `POST /deals-butler/archetype-override/reset`：支持 `mode: 'undo'`（回退上一份快照）与 `mode: 'reset'`（先备份再恢复 Layer 0 出厂默认，确保误点恢复也可撤销）。

双层防护强制执行：
- **鉴权与防 CSRF**：使用 DSH `WebRoute`（`auth: 'required'`），强验 `peer.principal.kind === 'owner'`、`x-deals-butler-intent` 自定义头、`sec-fetch-site`（且缺少 `Origin` 时要求 `sec-fetch-site === 'same-origin'`）、`origin === host`、`application/json` 及 `<= 64 KiB` 流式请求体上限（`413` 响应附加 `connection: close` 并排空流）；
- **文件系统 containment 与并发/校验加固**：路径死锁 `<dataDir>/定制叠加/archetypes/<slug>/{economics,experience,workflows}.override.json`，复用 `safe-path.ts` 与逐级 `lstat` 拒符号链接（含目标文件与 `.history/` 快照读取，统一返回 `403 SYMLINK_REJECTED`）、拒深度 > 10 原型键、拒跨生意工作流修改/解绑核心 v2 流程/停用 v2 流程/未知键与未知步骤、强验 `floor <= target`（及 SaaS `targetPayback <= maxPayback`）、基于 `skipLayer1: true` 纯净基线执行手术式合并（保留未编辑的 `costAdjusters`/`customClauses`/其他工作流配置；经济阈值仅当保存或撤销值与含 `规则.json` 的 Layer-0 + `规则.json` 基线（不含 Layer 2）一致时才自动修剪，并清理仅含 `archetypeId` 的空存根文件，避免 `规则.json` 覆盖时回弹）。写入按 `(dataDir, slug)` 串行互斥并先预检与落临时文件再原子 `rename`；`undo` 仅接受 `undo`/`reset` 显式 `mode` 并在落盘前全量重校历史快照（防篡改回退）；每次写前自动快照至 `<dataDir>/定制叠加/.history/<slug>/`（有界保留最近 10 份，`blueprint-loader.ts` 与 `ledger-signature.ts` 严格忽略 `.history/`）。

## Alternatives considered

**继续只提供 JSON 导出下载，不开任何页面保存路由。** 保住了最窄写入面，但老板每次调整底线仍需手动找文件夹、覆写文件、再回页面刷新，无法形成可用闭环；拒绝。

**给 `deals-tools` 增加写 `定制叠加/` 的 AI 工具，让对话直接改规则。** 会让不可信的外部材料提示注入有机会诱导模型放松公司审单底线（违反硬约束 9 与防自欺边界）；坚决拒绝。

**直接允许页面写回 `规则.json` 或业务 CSV。** 破坏单一事实源与回退原子性，混同了「业务账本」与「审单规程」；拒绝。

## Consequences

- 业务数据、外部系统与 AI/LLM 工具的只读边界毫不动摇；AI 仍然无法修改 `定制叠加/`、`规则.json` 或任何原始资料。
- 老板在后台「审单规程工作室」修改阈值与可调策略后，可一键保存立即生效（同时刷新 `ledgerSignature` 使旧缓存自检漂移），也可随时撤销回退或一键恢复出厂默认。
- Host 路由测试与 `archetype-override-store.contract.test.ts` 永久锁定越权、CSRF、符号链接、超限、非白名单与放宽 `invariant` 锁负向矩阵；真实隔离 harness 的 `probe:page` 实测保存→重载→撤销/恢复闭环。
