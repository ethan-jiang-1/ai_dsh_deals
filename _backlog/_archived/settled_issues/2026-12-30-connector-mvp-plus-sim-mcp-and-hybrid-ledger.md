---
status: 已结
opened: 2026-12-30
---

# 连接器 MVP+：内置模拟企业 MCP 实证、真混合账本闭环与 V10 接入落地

> 立卡：2026-12-30 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

**问题与期望结果：** 2026-12-21 归档的 Phase B1.5 仅焊通了前端 RPC 壳与手工写盘的 `缓存/L0/` 对账，在 2026-12-30 的 V10 Base 上暴露出 8 处「Demo 断口」：从未实际调用 MCP `tools/call` 同步数据、`dealBoard`/`overview`/`health`/`quote`/`scan`/`snapshot` 无视远端缓存导致纯云端（0 本地 CSV）返 `DATA_EMPTY` 且首页与对话工具脑裂、策略/映射/别名/会话 `+` 开关均无法持久化或执行、视角 A 仍是写死 `yonyou_fin` 假模板、`pnpm start` 缺少连接器托管服务，且现有 `probe:connector` 已挂。本卡目标是在**无外部真实企业 MCP 的前提下**，自建一个标准 MCP `2025-03-26` Streamable-HTTP **模拟企业 MCP 服务（支持双异构 Schema 与对抗故障模式）**，彻底打通并实证 **MVP+ 级** 混合账本、只读安全防线、V10 界面融合与可撤销持久化闭环。

**当前情况：** 已完成 Wave 1–5 全部落地、双轮独立 Fresh-Context `Spec ∥ Standards` 双轴审查（终审双轴一致 `PASS`，0 未修 P0/P1/P2）、全仓门禁 `pnpm check:full` 与零作弊真浏览器端到端探针 `pnpm probe:connector`（Hybrid `cn-erp` + Pure-Cloud 0-CSV `en-saas` 2 页分页）全绿验证。

**未决问题（已获用户拍板授权 · 2026-12-30）：**
1. **授权 1（核心 · 扩展 owner-only Host POST 写入面）**：用户已明确授权，沿用 V7.2 `POST /deals-butler/archetype-override` 同等级防线持久化 `<dataDir>/定制叠加/connectors/{servers,session-scopes}.json`、`readonly-guard-policy.json`、`数据源映射.json` 及只读镜像缓存 `缓存/{L0,L1}/`（外部系统、本地原表与 AI 工具保持 100% 只读）。
2. **决策 2（混合账本冲突默认主口径）**：采用推荐方案 `prefer-newer-verified`（并列披露差异、绝不静默覆盖）。
3. **决策 3（Tab 3 视角 A 深度）**：采用推荐方案 **A（零改 `presets/deals.patch.yml`）**，移除 `yonyou_fin` 假模板，升级为真探测→真验数→真生效同步→真整包一键撤销向导。

**下一步：** 归档本卡；真实外部企业 OAuth 联调与真实多轮远端 LLM 观察留归 [Phase B2](../../issues/2026-12-21-connector-layer-b-live-wiring.md) 按户独立授权门。

去向：implemented — [连接器 MVP+ 架构 Note](../../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)

## 已知与未决

- **研究支撑：** [2026-12-30 Base 同步与 MVP+ 架构](../../research/connector-data-intake-and-hybrid-ledger/2026-12-30-base-sync-and-mvp-plus-architecture.md) · [研究题名页](../../research/connector-data-intake-and-hybrid-ledger/README.md)（共享研究，仍由 Phase B2 消费故保留活跃）。
- **关联现有卡：** [连接器 Layer B（Phase B2）](../../issues/2026-12-21-connector-layer-b-live-wiring.md) 专注真实外部企业 OAuth 试点；本卡已用自建标准协议模拟企业 MCP 实证全链路达到 MVP+，换接真实 MCP 零架构改动。
- **既有 Note 与边界核对：**
  - [V10 导航归位与输入框去噪 Note](../../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md)；
  - [后台工作室老板专属规程保存 Note](../../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)；
  - [Phase B1.5 Note](../../../notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md)（已与 2026-12-30 新 Note 互链演进）。

## 方案与取舍

完整红蓝对抗与架构图见 [2026-12-30 Base 同步与 MVP+ 架构](../../research/connector-data-intake-and-hybrid-ledger/2026-12-30-base-sync-and-mvp-plus-architecture.md)。5 波落地：

1. **Wave 1 · 模拟企业 MCP（`tools/mock-mcp/server.ts` / `pnpm mcp:sim`）与安全/破环基座**：标准 MCP `2025-03-26` Streamable-HTTP（`cn-erp` + 2 页分页 `en-saas`、6 写陷阱计数 `writeAttemptCount`、6 对抗模式 + SSE `notifications/tools/list_changed`）；抽出零依赖叶模块 `src/engine/remote-cache-core.ts`；加固 `guard-policy.ts`。
2. **Wave 2 · Hybrid Ledger 统一合并层（`src/engine/connectors/`）**：独立深模块保持 `ledger/` 既有导出宽度，支持纯本地 / 纯云端（0 本地 CSV）/ 混合共存与 9 出口零脑裂；单源复用 `connector-mapping.ts`（`classifyAmountHeader`/`classifyRawAmountConflict`/`parseDecimalToScaledBigInt`）实施全行/全表 10,000× 与外币阻断、`quotes.dayRate` 锁元、零静默丢行、SWR 分域保留与 `.history/` 单事务回滚。
3. **Wave 3 · Host 托管注册/同步路由 + `deals-tools` 活体四层防线**：`src/host/{connector-runtime,connector-routes}.ts` 复用 `ctx.mcpManager.register()`（`toolLoading: 'eager'`）与 `creds.resolve()`；`deals-tools` 落地动态 `tools.restrict` 重算（防重入 + 异常退 `{ allow: [] }`）、`system-prompt/assemble` 0 字节指令清洗、`tools/post-execute` 保留下游 `block`/`additionalContexts` + 32 KiB 截断 + 图片剥离、`agent/disposed` 不删持久化 `session-scopes.json`。
4. **Wave 4 · V10 界面全面接真**：`眼前生意` 云端条 + 冲突/云端标签 + `DealBriefDrawer` 并列对比与远端原文头；Tab 1 已连云端源 + 本地化状态横幅；Tab 3 视角 A 彻底删除 `yonyou_fin` 假模板并升级为实时只读向导；`DealsComposerDock` 与 `+` 菜单 `deals-sources` 按 `sessionId` 严格隔离。
5. **Wave 5 · 零作弊真浏览器 E2E 与双轴复审收口**：升级 `probes/browser/connector-live-e2e.ts`（0 `writeFileSync` 作弊）验证 Hybrid + Pure-Cloud 双 pass 全闭环并完成两轮 Fresh-Context `Spec ∥ Standards` 双轴审查。

**Out of Scope：** 真实外部商业账号 OAuth 联调（留给 [Phase B2](../../issues/2026-12-21-connector-layer-b-live-wiring.md)）、写回任何外部业务系统、对非信任远端源自动创建 `schedule`、改动 `presets/deals.patch.yml` 或共享/全局 `~/.dsh` profile。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 已验证：`sync-normalize.ts` 单源复用 `connector-mapping.ts`（`classifyAmountHeader`/`classifyRawAmountConflict`/`parseDecimalToScaledBigInt`），阻断全部 L0 域表头/单元格 10,000× 错配与外币、`quotes.dayRate` 锁元、零静默丢行；`remote-cache.ts` 与 `evidence-workbench.ts` 双端对齐 `provenanceHeader` 与 `truncated: true`（`tests/engine/connector-sync-and-store.contract.test.ts`、`tests/engine/hybrid-ledger-all-exits.contract.test.ts`、`tests/client/connector-mvp-plus-ui.client.test.ts`）。 |
| 状态 | 已验证：纯本地（1423 单测零回归）、纯云端 0 本地 CSV（`en-saas` 2 页分页 `SF-CLOUD-3001`/`3002` + `OPP-1101`）、混合共存（`cn-erp`）、SWR 分域超时保留旧缓存、浏览器 `Page.reload()` 刷新持久、单事务 `.history/` 一键撤销（Pure-Cloud 1 击复原 `DATA_EMPTY`）、Host 重启 `ensureSessionScopesHydratedSync()` 与 `agent/disposed` 不删 `session-scopes.json`（`pnpm probe:connector` + `tests/tools/connector-live-guards.tooling.test.ts`）。 |
| 边界 | 已验证：同步 4 MiB / 15s / 10 页 / 2,000 行 / 50 文档 / 2 MiB 单文件上限、探针 `redirect: 'error'` 与 4 MiB 流式读取中止、`<= 32 KiB` UTF-8 截断、BigInt 精确 `1.2345万 → 12345元`（零丢分）、确认别名仅在 `via === 'alias'` 对齐不吞并同客户新单（`tests/engine/connector-sync-and-store.contract.test.ts`、`tests/host/connector-runtime-and-routes.host.test.ts`、`tests/engine/hybrid-ledger-all-exits.contract.test.ts`）。 |
| 多出口 | 已验证：`眼前生意`（`dealBoard`）、`DealBriefDrawer`、`deals_scan`/`overview`/`health`/`quote`/`snapshot`、`/deals-butler/evidence`（全部 4 张受控 `缓存/L0/*.csv` 与 `缓存/L1/*.md`）与 `ledgerSignature` 共享同一混合账本，零脑裂（`tests/engine/hybrid-ledger-all-exits.contract.test.ts` + `pnpm probe:connector`）。 |
| 信任边界 | 已验证：owner-only 同源 CSRF POST + 传输头覆盖拦截 + `creds.resolve()` 凭据解析、逐级 `lstat` 禁软链、6 写陷阱全拦（`writeAttemptCount === 0`）、强制 64-hex `toolCatalogHash` 锁定与 Rug-Pull 整服熔断、SSRF 尾随点/十六进制 IPv4 映射 IPv6/307 重定向阻断、`mcp:<server>` + `mcp:<server>:tools` 0 字节清洗、`tools/post-execute` 覆盖 `isError: true`/图片块并保留下游 `block`/`additionalContexts`、CSV 公式与 Frontmatter 防伪、老板层 21 词零黑话 + EN 零中文、`presets/deals.patch.yml` 零改动（`tests/engine/guard-policy-mvp-plus.contract.test.ts`、`tests/host/connector-runtime-and-routes.host.test.ts`、`tests/tools/connector-live-guards.tooling.test.ts`、`pnpm probe:connector`）。 |
| 漂移 | 已验证：远端同步/策略/映射/撤销即时刷新 `ledgerSignature`；`tools/change` 与 `dealsConnectorRuntime.onPolicyChanged` 动态重算活跃 `deals` Agent `tools.restrict`（防重入 + 先释放后 `getAll()`）；`mcpManager` 重载清空 `managedDisposers` 重注册；`mockMcp.triggerRugPull()` + SSE `notifications/tools/list_changed` 即时触发整服熔断并可一键重钉恢复（`tests/tools/connector-live-guards.tooling.test.ts`、`pnpm probe:connector`）。 |

## 真实面

- 真实 DSH `0.3.0-rc.4` 运行时挂载、`dsh-mcp-manager` 连接/列工具/调用、`tools/change` + SSE Rug-Pull 熔断、owner-only CSRF 路由、跨会话隔离与 Chromium 浏览器闭环由 `pnpm probe:connector`（`probes/browser/connector-live-e2e.ts`，直连独立进程 `tools/mock-mcp/server.ts`，0 `writeFileSync` 作弊）及 `pnpm check:full` 9 项运行时探针（`dsh-contract-smoke`、`harness-smoke`、`page-smoke`、`page-states`、`v2-page-e2e`、`overlay-dump-smoke`、`schedule-smoke`、`ledger-quick-refresh`、`interaction-invariants`、`dist-smoke`）全量实证；
- 未验证表面：真实外部企业商业账号 OAuth 联调、真实多轮远端 LLM 会话调用模拟 MCP 工具与拒绝会议纪要提示注入的行为实测（留待真实 API 凭据与 Phase B2）、人工浏览器视觉与业务体验验收。

## 验收标准

| # | 验收标准 | 证据所有者 | 通过判据 |
|---|---|---|---|
| 1 | `pnpm mcp:sim` 可独立启动标准 MCP `2025-03-26` Streamable-HTTP 服务，支持 `cn-erp` 与 `en-saas` 双异构 Schema、6 个写陷阱计数与 6 种对抗模式 | `tests/tools/mock-mcp-sim.tooling.test.ts` + `pnpm probe:connector` | 真实 DSH `dsh-mcp-manager` 连接/列工具/调用成功；全流程 `writeAttemptCount === 0` |
| 2 | 真实同步闭环（零手工 `writeFileSync` 作弊）：Host 经 DSH 传输调用审批通过的只读 MCP 工具并按通用映射落盘 `缓存/L0/` 与 `缓存/L1/`，同时跑通 `cn-erp` 与 `en-saas` 两套异构 Schema | `tests/engine/connector-sync-and-store.contract.test.ts` + `pnpm probe:connector` | 同步后自动产出多域 `缓存/L0/*.csv` 与 `缓存/L1/*.md`；局部超时保留其他域旧缓存；非法单位/外币/超大载荷/路径穿越/公式注入全部被拦 |
| 3 | 纯云端（0 本地 CSV）与混合模式全出口零脑裂：`眼前生意`、`DealBriefDrawer`、`deals_scan`/`overview`/`health`/`quote`/`snapshot` 与 `/deals-butler/evidence` 一致呈现云端新单、并列冲突对比与核验通过的远端 L1 风险（带 `provenanceHeader` 与 `<= 32 KiB` 截断） | `tests/engine/hybrid-ledger-all-exits.contract.test.ts` + `pnpm probe:connector` | 0 本地 CSV 目录 `snapshot.ok === true` 且全算账非空；混合态 `OPP-1101` 并列展示 `+150万` 差额、`OPP-CLOUD-2001` 在首页与 `deals_health` 同现；纯本地模式 0 回归 |
| 4 | 运行态安全红线零绕过：恶意 `serverInfo.instructions` 与 `mcp:<server>:tools` 描述 0 字节进入系统提示；`tools/post-execute` 对全部 MCP 工具/资源（含 `isError: true` 与图片块）完成边界包裹与截断；Rug-Pull 即时触发整服熔断；`+` 菜单按会话排除在 `tools.guard` 物理生效且重启不 fail-open、零 KV-Cache 击穿 | `tests/tools/connector-live-guards.tooling.test.ts` + `tests/host/connector-runtime-and-routes.host.test.ts` + `pnpm probe:connector` | 全部对抗用例在真实 DSH 运行态与合约测试中 100% 拦截通过 |
| 5 | V10 界面零假模板、零黑话、可持久、可整包撤销：Tab 1 显示已连云端源与一键同步；Tab 3 视角 A 跑通真探测→真验数→真生效同步→刷新持久→真一键整包撤销；老板层严格通过 21+ 词黑话门与 EN 零中文；`shared` 零污染 | `tests/client/connector-mvp-plus-ui.client.test.ts` + `pnpm probe:connector` + `pnpm check` | 刷新后配置/缓存保留，一键撤销后 `眼前生意` 云端单据消失且策略/映射复原；零黑话/零 EN CJK |
| 6 | 全仓门禁与双轴复审收口 | `pnpm check:full` + `pnpm probe:connector` + Fresh-Context `Spec ∥ Standards` | 全门禁 exit 0；无 `any`/导出棘轮/环依赖回归；双轴复审 `审查：通过` |

## 落地记录

- **开工与授权（2026-12-30）**：已获用户明确授权扩展 owner-only 同源防 CSRF Host POST 写入面（复用 `archetype-override` 同等级防线 + `.history/` 单事务回滚），冲突默认主口径取 `prefer-newer-verified`，Tab 3 视角 A 取方案 A（不改 `presets/deals.patch.yml`）。
- **核心变更**：
  - Wave 1：`tools/mock-mcp/server.ts`（`pnpm mcp:sim`）、`packages/dsh-deals-butler/src/engine/remote-cache-core.ts`、`guard-policy.ts`、`connector-mapping.ts`（导出单源 `parseDecimalToScaledBigInt` / `classifyRawAmountConflict` 并补齐标准英文财务表头词）；
  - Wave 2：`packages/dsh-deals-butler/src/engine/connectors/{index.ts,lib/{types,validate,store,sync-normalize,sync,hybrid-merge}.ts}` 及 9 出口接线（`deal-board.ts`、`home.ts`、`overview.ts`、`health.ts`、`quote.ts`、`scan.ts`、`snapshot.ts`、`evidence-view.ts`、`remote-cache.ts`、`l1.ts`、`ledger/lib/{signature,tables,evidence}.ts`）；
  - Wave 3：`packages/dsh-deals-butler/src/host/{connector-runtime,connector-routes,index}.ts`、`packages/dsh-deals-butler/src/tools/{connector-guard-hooks,tooling}.ts`；
  - Wave 4：`packages/dsh-deals-butler/src/client/{connector-host-api,connector-model,cockpit-seams,deal-command-ui,deal-board-view,deal-brief-drawer,evidence-workbench,connector-intake-view,config-bay-view,config-hub-view,session-fusion,index,locales,styles}.ts`；
  - Wave 5：`probes/browser/{connector-live-e2e,v2-page-e2e}.ts`、`probes/e2e/runner.ts`、7 份新增/扩展回归测试、持久架构 Note 与设计/验证文档同步。
- **红绿实证**：
  - 红阶段：Wave 1–4 均先落失败红测（`mock-mcp-sim`、`guard-policy-mvp-plus`、`connector-sync-and-store`、`hybrid-ledger-all-exits`、`connector-runtime-and-routes`、`connector-live-guards`、`connector-mvp-plus-ui`）再补最小实现转绿；首轮 Fresh-Context 双轴审查检出 3 P0 + 5 P1 + 4 P2、二轮 Delta 双轴审查检出 `sync-normalize.ts` `500元`/`合同金额（元）` 在 `unit: 'wan'` 下 10,000× 错配与第 4+ 行静默丢行（实测复现红）+ 8 项 P2，均先补红测再修至全绿（`46/46` 连接器专项、`1423/1423` 全量单测）。
- **验证命令与实测结果（`loadavg 8.23 9.03 10.97 → 7.21 10.72 11.56`）**：
  - `pnpm check:full`：exit 0（`3:32.22`，`sourceDigest: 86dfde498e47a90852e97944462dd8a9f22e0ded8ad4f8f0afdc6c580d7450be`、`tests 1423/1423`、`209` test files、`verify ok`、`gate-negative 114/114`、`test-teeth 25/25`、9 项运行时与浏览器探针含 `interaction-invariants 22/22 23.3s`、`build-dist 208`、`dist-smoke` 全绿）；
  - `pnpm probe:connector`：exit 0（`32.44s`，零 `writeFileSync` 作弊：`hybrid(cn-erp): reads=10, writes=0, rugPullQuarantined+repinned=ok, sessionScope=ok, undo=ok | pure-cloud(en-saas, 0 local CSVs): reads=9, writes=0, deals=[OPP-1101,SF-CLOUD-3001,SF-CLOUD-3002], 1-click-undo=DATA_EMPTY`）。
审查：通过 — 两轮独立 Fresh-Context `Spec ∥ Standards` 双轴审查（首轮 Spec `0cedd8c9` / Standards `62e2bcb7` 检出 3 P0 + 5 P1 + 4 P2 全部闭环；二轮 Delta Spec `b843d4bd` / Standards `02f256aa` 复核检出 `sync-normalize.ts` 1 P1 + 8 P2 全部闭环后终审双轴一致 `PASS`，0 未修 P0/P1/P2，全部 12 条硬约束通过且 `presets/deals.patch.yml` 零改动）

```json issue-evidence
{
  "changes": [
    "package.json",
    "tools/mock-mcp/server.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache-core.ts",
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "packages/dsh-deals-butler/src/engine/connectors/index.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/types.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/validate.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/store.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/sync-normalize.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/sync.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/hybrid-merge.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/engine/scan.ts",
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "packages/dsh-deals-butler/src/engine/evidence-view.ts",
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/engine/ledger/lib/signature.ts",
    "packages/dsh-deals-butler/src/engine/ledger/lib/tables.ts",
    "packages/dsh-deals-butler/src/engine/ledger/lib/evidence.ts",
    "packages/dsh-deals-butler/src/host/connector-runtime.ts",
    "packages/dsh-deals-butler/src/host/connector-routes.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/tools/connector-guard-hooks.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/client/connector-host-api.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/client/deal-command-ui.ts",
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "probes/browser/connector-live-e2e.ts",
    "probes/browser/v2-page-e2e.ts",
    "probes/e2e/runner.ts",
    "tests/tools/mock-mcp-sim.tooling.test.ts",
    "tests/tools/connector-live-guards.tooling.test.ts",
    "tests/host/connector-runtime-and-routes.host.test.ts",
    "tests/engine/guard-policy-mvp-plus.contract.test.ts",
    "tests/engine/connector-sync-and-store.contract.test.ts",
    "tests/engine/hybrid-ledger-all-exits.contract.test.ts",
    "tests/client/connector-mvp-plus-ui.client.test.ts",
    "notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md"
  ],
  "criteria": [
    {
      "criterion": "1. pnpm mcp:sim 标准 MCP 2025-03-26 Streamable-HTTP 双异构 Schema、6 写陷阱计数与 6 对抗模式",
      "result": "pass",
      "evidence": "tests/tools/mock-mcp-sim.tooling.test.ts + pnpm probe:connector（cn-erp reads=10, en-saas reads=9, writeAttemptCount=0）"
    },
    {
      "criterion": "2. 零 writeFileSync 作弊真实同步闭环（cn-erp + en-saas 分页 + SWR + 单源全行 10,000x/外币/公式/穿越拦截）",
      "result": "pass",
      "evidence": "tests/engine/connector-sync-and-store.contract.test.ts + pnpm probe:connector"
    },
    {
      "criterion": "3. 纯云端（0 本地 CSV）与混合模式 9 出口零脑裂（含 provenanceHeader 与双端 <= 32 KiB 截断提示）",
      "result": "pass",
      "evidence": "tests/engine/hybrid-ledger-all-exits.contract.test.ts + pnpm probe:connector（Pure-Cloud 0 CSV 渲染 OPP-1101/SF-CLOUD-3001/SF-CLOUD-3002）"
    },
    {
      "criterion": "4. 运行态安全红线零绕过（0 字节指令清洗、post-execute 边界包裹/图片剥离/isError/下游 block 保留、Rug-Pull 熔断、持久化按会话排除不 fail-open）",
      "result": "pass",
      "evidence": "tests/tools/connector-live-guards.tooling.test.ts + tests/host/connector-runtime-and-routes.host.test.ts + tests/engine/guard-policy-mvp-plus.contract.test.ts + pnpm probe:connector"
    },
    {
      "criterion": "5. V10 界面零假模板、零黑话、EN 零中文、刷新持久与一键整包撤销、shared 零污染",
      "result": "pass",
      "evidence": "tests/client/connector-mvp-plus-ui.client.test.ts + pnpm probe:connector（Reload 持久 + Pure-Cloud 1 击复原 DATA_EMPTY）+ pnpm verify"
    },
    {
      "criterion": "6. 全仓门禁与双轴复审收口",
      "result": "pass",
      "evidence": "pnpm check:full + pnpm probe:connector + Fresh-Context Spec(b843d4bd) ∥ Standards(02f256aa) 双轴终审 PASS"
    }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm probe:connector", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 }
  ],
  "unverified": [
    "真实外部企业账号 OAuth 联调（留归 Phase B2 按户独立授权门）",
    "真实远端 LLM 多轮会话直接调用模拟 MCP 工具与抗会议纪要提示注入实测（需有效远端模型凭据）",
    "人工真实浏览器视觉审美与业务体验验收"
  ]
}
```

## 反例走查

- **执行者**：独立只读红队架构师（`009a8457`）+ 两轮独立 Fresh-Context 双轴审查（首轮 Spec `0cedd8c9` / Standards `62e2bcb7`；二轮 Delta Spec `b843d4bd` / Standards `02f256aa`，均对照已安装 `@deepseek-ai/dsh@0.3.0-rc.4` 源码）
- **命令**：`pnpm build && pnpm typecheck && pnpm test:nobuild && pnpm verify --only=code-invariants,client-contracts,module-boundaries,repo-layout && pnpm probe:connector && pnpm check:full`
- **结果**：通过（两轮独立反例共捕获 3 P0 + 6 P1 + 12 P2 真实可复现缺口，已全部先红后绿修复并经终审双轴一致 `PASS`）
- **发现**：
  1. `dsh-tools` `agentTools.getAll()` 按当前 `restrict()` 过滤且 `restrict()` 同步派发 `tools/change`：旧顺序导致重算死循环/看不到新连工具；已改 `reconcilingRestrict` + 先 `prevDispose()` 再 `getAll()` + 异常退 `{ allow: [] }` 并补 DSH 保真回归测。
  2. `dsh-agent` `agent/disposed` 在卸载/重载时也会触发：旧代码误删持久化 `session-scopes.json`；已改为仅清内存且同步水合启动态 `ensureSessionScopesHydratedSync()`。
  3. `dsh-credentials-local` 真 API 为 `creds.resolve(ref)`（非 `.get()`），且探测 `fetch` 缺 `redirect: 'error'` 与 4 MiB 流式中止、SSRF 缺尾随点与十六进制 `::ffff:a9fe:a9fe` 阻断；已全部补齐并经 `--require-token` / `307` / `>4 MiB` 真 HTTP 反例验证。
  4. `sync-normalize.ts` 原独立正则与 `parseScaledDecimal(..., { currency: true })` 允许 `500元` 或 `合同金额（元）` 在 `unit: 'wan'` 下 10,000× 错配并在 `opportunities` 第 4+ 行静默丢行；已删除影子正则改为单源复用 `connector-mapping.ts`（`classifyAmountHeader`/`classifyRawAmountConflict`/`parseDecimalToScaledBigInt`）并补 6 条跨表反例测。
  5. `remote-cache.ts` 仅把 `truncated: true` 放在 `provenanceHeader` 内而 `OriginalContent` 仅读顶层，且 Tab 3 视角 A 残留旧 `yonyou_fin` 假模板与「演示样例」标签；已全量清理并双端对齐 32 KiB 截断提示。
  6. `connector-model.ts` 原共享全局 `sourceToggleOverrides` 存在跨会话排除串台与慢 GET 覆写新 commit 竞态；已改 `sessionExclusionsBySession` + 单调 `hostRuntimeEpoch` + `hostActionPending` 互斥并补回归测。
- **未覆盖**：真实外部企业 OAuth 服务端联调、真实远端 LLM 多轮会话工具调用对抗与人工视觉走查（已诚实登记于 `unverified` 与 Phase B2）。

## 关闭条件

- 获用户明确授权并完成 Wave 1–5 落地；
- `## 验收标准` 逐项有实跑证据且无 `fail`/`blocked`；
- 补齐 `## 落地记录`、`json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查`、`审查：通过` 与对应 Agent Note / 文档更新后归档。
