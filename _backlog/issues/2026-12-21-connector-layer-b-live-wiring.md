---
status: 等人拍板
opened: 2026-12-21
---

# 连接器 Layer B（Phase B2）：按户授权的真实企业连接试点与隔离 AI 代配实测

> 立卡：2026-12-21 ｜ 状态：等人拍板 ｜ 类型：Feature ｜ 结论倾向：未定 ｜ 可关闭：否

**问题与期望结果：** 连接器底座的无外部账号工程部分已全部完成并归档——[Layer A（Issue 02）](../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)、[Phase B1](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md)、[Phase B1.5](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md) 与 **[连接器 MVP+（2026-12-30）](../_archived/settled_issues/2026-12-30-connector-mvp-plus-sim-mcp-and-hybrid-ledger.md)** 已完整交付内置标准 MCP `2025-03-26` 模拟企业服务端（`tools/mock-mcp/server.ts` / `pnpm mcp:sim`，手工剧本见 [MCP-SIMULATOR-PLAYBOOK.md](../../docs/operations/MCP-SIMULATOR-PLAYBOOK.md)）、独立深模块 `src/engine/connectors/` 贯通 9 出口混合/纯云端（0 本地 CSV）账本、owner-only 同源防 CSRF 托管路由（`ctx.mcpManager.register()` + `creds.resolve()` + `.history/` 单事务回滚）、`deals-tools` 四层活体防线（动态 `restrict` + `session-scopes.json` + 0 字节指令清洗 + 32 KiB 包裹与 Rug-Pull 整服熔断）、V10 3 Tab「管家设置」真连接向导与零作弊浏览器探针（`pnpm probe:connector`）。本卡仅保留依赖真实外部企业 OAuth 账号/远端 LLM 与用户显式授权的 **Phase B2**，待外部条件就绪后再启动（触发条件见 [triggers.md](../triggers.md)）。

**当前情况：**
- **已落地并归档（无需再做）：**
  - Layer A（[Issue 02](../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)）：只读防火墙加固、默认 `dsh-mcp-client`（`maxInstructionBytes: 1`）、混合账本映射/别名/冲突/SWR/L1 封顶内核及红队测试。
  - Phase B1（[Phase B1](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md)）：异构商机表读表、`scan.ts`/`health.ts` 消费 `aliases`/`l1Caps`、基础 DSH RPC 注入。
  - V6.1→V10「管家设置」（[V6.1 配置中心](../_archived/settled_issues/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) + [V10 导航与输入 Note](../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md)）：整合为独立壳全幅 3 Tab 主面板 `deals-config-hub`（资料来源与清单 / 生意规矩 / 高级接入）。
  - Phase B1.5（[Phase B1.5](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md)）：`deals-config-hub` 接入真实 DSH RPC、`缓存/L0/`+`缓存/L1/` 读路径与 `/deals-butler/evidence` `provenanceHeader`（≤ 32 KiB 截断）。
  - 连接器 MVP+（[2026-12-30 MVP+ 落地卡](../_archived/settled_issues/2026-12-30-connector-mvp-plus-sim-mcp-and-hybrid-ledger.md)）：内置模拟企业 MCP（`pnpm mcp:sim`，双异构 `cn-erp` + 2 页分页 `en-saas`、6 写陷阱、6 对抗模式）、Host 托管同步与 `.history/` 单事务撤销、9 出口混合/纯云端（0 CSV）统一账本、`deals-tools` 四层活体防线、V10 真连接向导（清零 `yonyou_fin`）与零作弊真浏览器探针 `pnpm probe:connector`。
- **本卡保留未开工（Phase B2-1 真实账号试点 / B2-2 preset 与远端 schedule 授权门）：**（零外部账号底座 **B2-0** 已落地归档，见 [2026-12-30-connector-b2-0-oauth-unified-mock-suite.md](../_archived/settled_issues/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md) · [B2-0 架构 Note](../../notes/implemented/architecture/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md)；**企业 IdP 异构仿真、无 DCR 预注册 `clientId`、回调复制、B2-2 本地防注入红队与 7 路 E2E 已于 2026-12-30 完成（commit `564498a`）**，见 [2026-12-30-enterprise-idp-readiness-and-ax-cutover.md](../research/connector-data-intake-and-hybrid-ledger/2026-12-30-enterprise-idp-readiness-and-ax-cutover.md) 与 [企业 IdP 就绪与 B2-2 本地红队 Note](../../notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md)）
  1. **Tier 1 首家真实试点：** 腾讯文档 Hosted MCP OAuth 真实登录 + 1 个真实企业只读 CRM/财务 MCP 端到端只读采证；
  2. **Tier 2 扩展取舍：** 飞书 / 企微 / 钉钉 / 腾讯会议的受控只读 MCP 包装（绝不开裸 `bash`），或明确 V0.1 暂不做 Tier 2；
  3. **隔离版 AI 代配顾问真接远端 LLM：** 真实模型多轮配置对话、提案确认与一键撤销验证（需授权新增/修改隔离 preset）；
  4. **受控写入与定时门：** 针对指定租户/profile 的 `presets/deals.patch.yml` / 凭据写入，以及在非信任远端源叠加 `schedule` 前的 Prompt Injection 专项评审。

**未决问题：**
- 首家真实租户试点选定的外部账号/只读 MCP 端点清单何时就绪（仅 Tier 1，还是包含 Tier 2 受控只读包装）？
- 启动时是否授权修改 `presets/deals.patch.yml`（及是否允许新增物理隔离的「AI 配置助手」preset）与指定目标 profile？

**下一步：** 本地可做的准备均已交付（企业 IdP 异构就绪、无 DCR 向导、B2-2 本地红队与 7 路 E2E）；本卡挂起等待外部环境与凭据就绪（已登记至 [triggers.md](../triggers.md)）；2026-12-30 用户确认保持本卡活跃等待真实试点、不按叫停归档。未经用户明确授权，不改 `presets/deals.patch.yml`、不写任何已有/共享 DSH profile 或凭据、不创建真实远端 `schedule`。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [连接器 MVP+ 架构 Note](../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)：固化了模拟企业 MCP 实证、托管同步与 `.history/` 单事务回滚、9 出口混合/纯云端账本、`deals-tools` 四层活体防线与 V10 真连接向导。
  - [Phase B1.5 架构 Note](../../notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md)：确认本地到 DSH RPC、`缓存/L0/`、`provenanceHeader` 与本地 Mock MCP 闭环已焊实，Phase B2 保留按户独立授权门。
  - [连接器接入、混合账本与双视角配置舱 Note](../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：固化了 Layer A 与 Layer B 分离、两类界面分家、只读防火墙与 `maxInstructionBytes: 1` 约束。
  - [V0.1 只读边界 Note](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：绝不开裸 CLI / `bash`、不写回 CRM/财务/邮箱、不静默保存明文密钥。
  - 授权正本：[AGENTS.md 操作权限矩阵](../../AGENTS.md#操作权限矩阵)——改 `presets/deals.patch.yml`、写入已有/共享/全局 DSH profile 与创建 `schedule` 均须用户明确授权。
- **研究依据：** [connector-data-intake-and-hybrid-ledger 题名页](../research/connector-data-intake-and-hybrid-ledger/README.md) · [2026-12-30 企业 IdP 异构就绪、B2-2 本地红队与 AX 切接检查点](../research/connector-data-intake-and-hybrid-ledger/2026-12-30-enterprise-idp-readiness-and-ax-cutover.md) · [2026-12-30 Phase B2 统一连接器平面与双轨 Mock Connector 架构](../research/connector-data-intake-and-hybrid-ledger/2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md) · [2026-12-30 Base 同步与 MVP+ 架构](../research/connector-data-intake-and-hybrid-ledger/2026-12-30-base-sync-and-mvp-plus-architecture.md) · [统一界面演进与 5 条预留接缝契约](../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md)。

## 方案与取舍

基于用户「长线正确 + AX 友好」原则，已先行拍板 **方案 A（零改 `presets/deals.patch.yml`，不塞空壳 `preset-deals-concierge` 进发布包）+ 方案 1 + AX 切接地图**，并已完成零真实账号的企业 IdP 异构仿真、外发动词 `share`/`export` 收口、本地防注入红队与 7 路全真 E2E（含桌面与 `390×844` 全幅视觉审查；详见 [检查点](../research/connector-data-intake-and-hybrid-ledger/2026-12-30-enterprise-idp-readiness-and-ax-cutover.md) · [架构 Note](../../notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md)）。等外部账号、真实只读 MCP 端点与远端 LLM 条件就绪后，按户分步推进剩余真实试点：

1. **Tier 1 优先：** 先接入腾讯文档 Hosted MCP OAuth + 1 个真实只读 CRM/财务 MCP，全链路复用既有 `guard-policy.ts` 只读防火墙、`缓存/L0/` 与 `provenanceHeader`；
2. **隔离 AI 代配实测：** 仅在用户明确授权后，以物理隔离的配置助手 preset（严禁读取业务群聊/邮件/经营原表，只保留 `AI_CONFIG_CONCIERGE_ALLOWLIST`）接入真实远端 LLM；
3. **Tier 2 与远端 `schedule` 后置门：** Tier 2（飞书/企微/钉钉/腾讯会议）绝不放开裸 `bash`，必须走受控只读包装；任何非信任远端源叠加 `schedule` 前必须单独完成 Prompt Injection 红队评审签收。

## 逃逸面清单

（Phase B2 获用户授权开工前按 [逃逸面清单](../methods/escape-surface.md) 逐项细化并补齐实测证据。）

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 待核：真实外部连接器拉取的字段映射、单位与证据坐标须严格符合 `DATA-CONTRACT.md` 与 `EVIDENCE.md` |
| 状态 | 待核：真实 OAuth 授权、过期重连、断网回退缓存与撤销恢复状态须与真实远端返回一致 |
| 边界 | 待核：真实企业大表、外币/单位错配、超大附件与长文本均受既有 `<= 32 KiB`、`l1Caps` 与安全整数边界约束 |
| 多出口 | 待核：真实远端拉取后首页简报、配置中心、证据抽屉与会话工具账本卡共享同一连接态与 `ledgerSignature` |
| 信任边界 | 本地红队部分已实证（`tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts` + 38/38 `test:teeth`：`mcp:<server>` 0 字节剥离、`<untrusted_remote_data>` 隔离包裹、图片屏蔽、32 KiB 截断、子代理禁 `schedule_create`/`schedule_edit`、`AI_CONFIG_CONCIERGE_ALLOWLIST` 默认拒绝）；真实远端 LLM 驱动 AI 代配与无人值守 `schedule` 签收仍待 B2-2 授权 |
| 漂移 | 待核：远端 MCP 工具定义变更（Rug-Pull）触发 `toolCatalogHash` 暂停；远端金额/阶段差异并列展示不覆写 |

## 验收标准

- 获用户按户授权且外部账号/端点就绪后：
  1. 完成 Tier 1（腾讯文档 Hosted MCP OAuth + 1 个真实只读 CRM/财务 MCP）端到端只读采证与实机验证；
  2. 完成隔离版 AI 代配顾问真实远端 LLM 多轮配置对话、提案确认、试拉验数与一键撤销验证（并验证无法读取业务群聊/邮件）；
  3. 完成非信任远端源叠加 `schedule` 前的 Prompt Injection 专项评审签收（若启用）；
  4. 全程守住 `pnpm check`、相关探针及只读/零明文密钥防线。

## 落地记录

（本卡验收范围的 Phase B2 真实试点等待外部环境、账号与用户授权就绪，尚未开工；零外部账号的本地准备与 B2-2 本地红队已落地，见 [企业 IdP 就绪与 B2-2 本地红队 Note](../../notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md)；触发条件见 [triggers.md](../triggers.md)。）

## 反例走查

（等待开工后由独立非实现者执行。）

## 关闭条件

- 外部条件就绪并经用户授权完成 Phase B2 交付（或由用户明确裁决永久不做/叫停归档）；
- 满足 `## 验收标准` 并补齐 `json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`（或按规写明跳过理由）。
