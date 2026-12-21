---
status: 等人拍板
opened: 2026-12-21
---

# 连接器 Layer B：真实运行态接线与按户授权接入

> 立卡：2026-12-21 ｜ 状态：等人拍板 ｜ 类型：Feature ｜ 结论倾向：未定 ｜ 可关闭：否

**问题与期望结果：** [Issue 02（Layer A）](../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) 已完成只读防火墙加固、混合账本纯内核、Layer 2/3 双视角界面与 21 项零黑话门禁，但 2026-12-21 实码审计确认：真实远端 RPC 接线、运行时远端账本采证与按户授权的 Layer B 试点尚未实现。本卡用于显式跟踪剩余范围，避免活跃研究题在 `0` 张活跃卡状态下悬空。

**当前情况：**
- **已落地（Layer A，见已归档 [Issue 02](../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)）：** `guard-policy.ts` 只读防火墙加固、默认 `dsh-mcp-client`（`maxInstructionBytes: 1`）、`connector-mapping.ts` 映射/冲突仲裁/SWR、`l1.ts` 中的 `resolveEntityAlias` 与 `enforceL1FetchCaps`、`host/index.ts` 读取 `数据源映射.json`、31 个官方 slot、Layer 2/3 界面与红队测试。
- **未落地（2026-12-21 实码审计证据）：**
  1. `packages/dsh-deals-butler/src/client/` 对 `remote.connectors`、`remote.mcpManager` 与 `connector.account` 的引用为 **0 处**：[connector-intake-view.ts](../../packages/dsh-deals-butler/src/client/connector-intake-view.ts)、[config-bay-view.ts](../../packages/dsh-deals-butler/src/client/config-bay-view.ts) 与 [connector-model.ts](../../packages/dsh-deals-butler/src/client/connector-model.ts) 对 5 个常见办公软件、自定义 MCP `probe()` 与 AI 代配确认仍运行在内存态干跑，未接真实 DSH 远端 RPC 与持久化 overlay/凭据流程。
  2. 运行时引擎与 Host 链路尚未接通真实远端数据流：[scan.ts](../../packages/dsh-deals-butler/src/engine/scan.ts) 与 [health.ts](../../packages/dsh-deals-butler/src/engine/health.ts) 尚未消费真实远端 `aliases` / `caps` 与 `缓存/L0/` 远端拉取落盘；[host/index.ts](../../packages/dsh-deals-butler/src/host/index.ts) 尚未将远端原文接入 `/deals-butler/evidence` 的 `provenanceHeader` 完整证据链。
  3. Layer B 按户授权交付物全部未实施：Tier 1 腾讯文档 Hosted MCP OAuth 与 1 个真实只读 CRM/财务 MCP 试点、Tier 2（飞书/企微/钉钉/腾讯会议）受控只读 MCP 包装（绝不开裸 `bash`）、真实远端 LLM 驱动的隔离版 AI 代配顾问多轮验证、受控 `presets/deals.patch.yml`/profile/凭据写入，以及非信任远端源启用 `schedule` 前的 Prompt Injection 安全评审。

**未决问题：**
- 是否把「无需企业 OAuth 即可完成的运行态真实接线（Phase B1）」拆出单独排期落地，还是等首家真实租户凭据就绪后与 Layer B 试点（Phase B2）一起推进？
- 推进优先级上，是优先处理本卡 Phase B1，还是先推进 V6（按单子性质驱动的动态呈现引擎）？

**下一步：** 2026-12-21 已按用户授权将无需企业 OAuth 凭据的 **Phase B1** 拆出至 [2026-12-21-connector-layer-b-phase-b1-live-wiring.md](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md) 并已全部落地归档（见 [架构 Note](../../notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md)）；本卡保留 **Phase B2**（真实企业 OAuth 试点、受控 `presets/deals.patch.yml`/profile 写入与远端 `schedule` Prompt Injection 评审）继续 `等人拍板` 按户授权。未经用户明确授权，不改 `presets/deals.patch.yml`、不写任何已有/共享 DSH profile 或凭据、不创建真实远端 `schedule`。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [连接器接入、混合账本与双视角配置舱 Note](../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：固化了 Layer A 与 Layer B 的分离、两类界面分家、只读防火墙与 `maxInstructionBytes: 1` 约束。
  - [V0.1 只读边界 Note](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：绝不开裸 CLI / `bash`、不写回 CRM/财务/邮箱、不静默保存明文密钥。
  - 授权正本：[AGENTS.md 操作权限矩阵](../../AGENTS.md#操作权限矩阵)——改 `presets/deals.patch.yml`、写入已有/共享/全局 DSH profile 与创建 `schedule` 均须用户明确授权。
- **研究依据：** [connector-data-intake-and-hybrid-ledger 题名页](../research/connector-data-intake-and-hybrid-ledger/README.md) · [统一界面演进与 5 条预留接缝契约](../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md)。

## 方案与取舍

为避免把无需授权的工程接线和按户授权的外部凭据混在一张卡里阻塞，建议拆为两段：

1. **Phase B1（无企业 OAuth 门槛的运行态真实接线）：**
   - 客户端接入真实 DSH `ctx.remote.connectors` / `ctx.remote.mcpManager` / `connector.account` Factory（替换内存态干跑，并做好服务缺失时的优雅降级）；
   - [scan.ts](../../packages/dsh-deals-butler/src/engine/scan.ts) 与 [health.ts](../../packages/dsh-deals-butler/src/engine/health.ts) 接入真实 `aliases` / `caps` 与 `缓存/L0/` 远端拉取落盘语义；
   - [host/index.ts](../../packages/dsh-deals-butler/src/host/index.ts) 打通远端原文进入 `/deals-butler/evidence` 与 `provenanceHeader` 的只读证据链路（继续严格校验目录越界/符号链接与 `32KB` 非信任边界）。
2. **Phase B2（按户授权的真实企业连接与配置写入，必须用户按户单独拍板）：**
   - **Tier 1 首家试点：** 腾讯文档 Hosted MCP OAuth + 1 个真实只读企业 CRM/财务 MCP；
   - **Tier 2 扩展：** 飞书 / 企微 / 钉钉 / 腾讯会议受控只读 MCP 包装；
   - **隔离 AI 代配实测：** 真实远端 LLM 驱动的多轮配置对话、提案确认与一键撤销验证；
   - **受控写入与定时门：** 针对指定租户/profile 的 `presets/deals.patch.yml` / 凭据写入，以及非信任远端源叠加 `schedule` 前的 Prompt Injection 专项评审。

**待拍板选项：**
- **A：** 先拆出 Phase B1 立为 `待落地`（用隔离 harness 与假/本地 MCP 服务器跑通真 RPC 与 `缓存/L0/` 链路），Phase B2 继续留在本卡等租户凭据。
- **B：** 整体保持 `等人拍板`，等首家真实租户授权与凭据到位后再统一实施。
- **C：** 先推进 V6 动态呈现引擎，本卡顺延。

## 逃逸面清单

（开工前按 [逃逸面清单](../methods/escape-surface.md) 逐项细化并补齐实测证据。）

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 待核：远端 `aliases` / `caps`、`缓存/L0/` SWR 与 `provenanceHeader` 必须与 `DATA-CONTRACT.md`、`EVIDENCE.md` 同步，禁止影子口径 |
| 状态 | 待核：远端连接态（未连/授权过期/离线缓存/撤销恢复）必须以真实 RPC 返回为准，不与内存干跑状态分叉 |
| 边界 | 待核：`l1.ts` 抓取封顶、远端原文 `32KB` 截断、符号链接/路径逃逸及大表单位 `10,000×` 错配拦截 |
| 多出口 | 待核：首页简报、左下护照计数、`+` 菜单开关、`deals-evidence` 与工具账本卡须共享同一连接态与快照签名 |
| 信任边界 | 待核：严禁在聊天/overlay/日志落盘明文密钥；严禁放行写动词或裸 `bash`；非信任远端源进 Prompt 前必须走只读防火墙与注入评审 |
| 漂移 | 待核：远端 schema 变更（Rug-Pull）与本地/云端字段单位漂移须触发待核实降级而非静默升格为结论 |

## 验收标准

- （待用户拍板拆分 A/B/C 后冻结最终判据；基线要求如下：）
- Phase B1：客户端不再依赖内存假状态，`remote.connectors` / `remote.mcpManager` / `connector.account` 在隔离 harness 中走真实 RPC 并支持缺服务降级；`scan.ts` / `health.ts` 消费 `aliases` / `caps` 与 `缓存/L0/`；`/deals-butler/evidence` 返回带 `provenanceHeader` 的远端只读原文并有越界/符号链接负测。
- Phase B2：获用户按户授权后，完成 Tier 1（腾讯文档 + 1 个只读 CRM/财务 MCP）端到端只读采证、真实远端 LLM 多轮 AI 代配验证，以及远端源 `schedule` 的 Prompt Injection 专项评审签收。
- 全程守住 `pnpm check`、相关探针与只读/零明文密钥防线。

## 落地记录

（等人拍板，尚未开工。）

## 反例走查

（等人拍板，尚未开工。）

## 关闭条件

- 用户拍板并完成本卡最终保留范围（若拆分 B1，本卡仅在 B2 全部交付或明确转入归档/叫停时关闭）；
- 满足 `## 验收标准` 并补齐 `json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`（或按规写明跳过理由）。
