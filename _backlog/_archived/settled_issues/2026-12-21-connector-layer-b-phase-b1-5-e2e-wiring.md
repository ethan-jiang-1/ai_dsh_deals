---
status: 已结
opened: 2026-12-21
---

# 连接器 Layer B · Phase B1.5：无外部 OAuth 门槛的端到端运行态闭环（`缓存/L0/`、`provenanceHeader`、配置中心实接 RPC 与本地 Mock MCP 探针）

> 立卡：2026-12-21 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md)

**问题与期望结果：** [Phase B1](2026-12-21-connector-layer-b-phase-b1-live-wiring.md) 与 [V6.1 全幅配置中心](2026-12-21-v6-1-fullwidth-workspace-config-hub.md) 落地后，实码审计确认还有 4 处不依赖真实企业 OAuth 即可焊实的运行态断口：
1. `deals-config-hub`（Tab 1 / Tab 4）视图按钮仍主要调用内存态方法，`connector-model.ts` 中已实现的 `probeCustomMcp` / `toggleOfficialConnectLive` 调用数为 0，且尚未接入 `remote.connectors.saveServer` / `removeServer` / `setServerEnabled` 与 `remote.connectorAccounts`（`watch`/`start`/`cancel`）；
2. 引擎与 Host 尚未只读消费 `缓存/L0/` 远端缓存表与 `缓存/L0/来源元数据.json`，配置舱的跨源冲突面板仍用本地 `weekOverWeek` 模拟；
3. `/deals-butler/evidence` 与 `evidence-view.ts` 尚未返回带 `provenanceHeader`（含 `untrustedExternal: true` 与 `<= 32 KiB` 截断）的远端缓存证据，也未与前端 `DealsEvidenceTab` 打通；
4. 尚缺在隔离 DSH harness 中启用 `@deepseek-ai/dsh-client-ui-connectors` 并直连本地只读 Mock MCP Server（`streamable-http`）的端到端实机探针。

**当前情况：** 2026-12-21 已按用户方案 A 授权全部完成交付、实机探针验证与两轮独立反例走查；Phase B2（真实企业 OAuth 试点、改 `presets/deals.patch.yml`、写入共享 profile、远端 `schedule` Prompt Injection 评审）保留在 [总卡](../../issues/2026-12-21-connector-layer-b-live-wiring.md) 等待按户授权。

**未决问题：** 无。

**下一步：** 已归档收口。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [Phase B1 架构 Note](../../../notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md)：严格经 Cordis `ctx.inject(['remote.*'])` 注入，不静默写盘，不修改 `presets/deals.patch.yml`。
  - [V6.1 全幅配置中心 Note](../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)：所有连接器 UI 位于 `deals-config-hub`（Tab 1 与 Tab 4），Tab 1 严守 21 项老板层零黑话与 EN 零中文。
  - [V0.1 只读边界 Note](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：Host 仅提供 owner-only 只读 GET/HEAD 路由；自定义 MCP 变更仅经 DSH 官方 `remote.connectors` RPC，绝不自建写盘路由，绝不保存明文密钥。
- **研究依据：** [connector-data-intake-and-hybrid-ledger 题名页](../../research/connector-data-intake-and-hybrid-ledger/README.md)。

## 方案与取舍

1. **引擎与 Host 远端缓存及证据链（`engine/remote-cache.ts` + `evidence-view.ts` + `home.ts` + `ledger-signature.ts`）：**
   - 新增零依赖 `engine/remote-cache.ts`，严格通过逐段 `lstat`（阻断中间目录与叶节点符号链接）+ `realpath` + `isPathInside` + `O_NOFOLLOW` 句柄读取（并校验读后 `buffer.length <= maxBytes`）只读消费 `<rootDir>/缓存/L0/` 与 `缓存/L1/`；按与 `data.ts` 一致的映射优先级应用 `数据源映射.json` 并守卫 BigInt 安全整数区间，产出纯 BigInt 跨源 L0 冲突与 SWR 新鲜度；
   - `computeLedgerSignature()` 改为严格 containment + 逐段无符号链接校验，并纳入 `缓存/L0/` 与有界排序遍历的 `缓存/L1/`；
   - `/deals-butler/evidence` 解析快照中 `remote-table`/`remote-document` 证据并返回 `provenanceHeader`（`untrustedExternal: true`、`<= 32 KiB` UTF-8 截断），前端 `DealsEvidenceTab` 自动消费并渲染。
2. **客户端配置中心全量真实 DSH `0.3.0-rc.4` RPC 接线（`connector-model.ts` + `connector-intake-view.ts` + `config-bay-view.ts` + `locales.ts` + `helpers.ts`）：**
   - 严格注入 `remote.connectorAccounts`，按真实 DSH `ConnectorAccountEntry` 契约解析 `display.phase === 'connected'` 与 `LocalizedText`；
   - 实现 `enableConnectorsBundleLive()`、`saveCustomMcpLive()`、`setCustomMcpEnabledLive()`、`removeCustomMcpLive()`（对齐 DSH Typert `saveServer(draft, rev, undefined)` 3 参数 arity；以 `new URL()` 拒绝内嵌用户名/密码与非回环明文 `http://`；拒绝静默丢弃 `credRef`；流式 RPC 统一用 `readFirstStreamFrame()` 带超时与 `try/finally` `abort`+`dispose`+`return`；补齐 `syncQueued` 与 `connectors/conflict` 刷新）；
   - `probeCustomMcp()` 成功后把真实 `toolNames` 回填进服务列表，防火墙 Tab 立即按真实工具集执行 `evaluateGuardDecision()`；冲突 Tab 优先展示真实 `snapshot.remoteCache.conflicts`。
3. **本地只读 Mock MCP Server 端到端实机探针（`probes/connector-live-e2e.ts` / `pnpm probe:connector`）：**
   - 零外部依赖起本地 `http://127.0.0.1:<freePort>/mcp` Streamable-HTTP MCP 服务器（2 读工具 + 3 写陷阱），在临时隔离 DSH harness 中经真实 UI 按钮启用 `@deepseek-ai/dsh-client-ui-connectors` 后跑通 `saveServer` → `mcpManager.probe` → 防火墙 2 允许/3 拦截 → `缓存/L0/` 冲突 → `setServerEnabled` → `removeServer` → Tab 1 21 项零黑话闭环。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 已同步更新 `DATA-CONTRACT.md`、`EVIDENCE.md`、`ARCHITECTURE.md`、`CONTRACT-TEST-MAP.md` 与四份合同指纹，`pnpm verify` 绿灯 |
| 状态 | `tests/client/connector-phase-b1-5-rpc.client.test.ts` 与 `probes/connector-live-e2e.ts` 覆盖 `rpcStatus`/`connectorsServiceLive`/`canEnableConnectorsBundle`、真 `saveServer`/`setServerEnabled`/`removeServer`/`probe`、`connectorAccounts.watch` 与缺失 `缓存/L0/` 零回归 |
| 边界 | `tests/engine/remote-cache-and-provenance.contract.test.ts` 与 `probes/connector-live-e2e.ts` 验证中间目录/叶文件符号链接拒绝、`O_NOFOLLOW`、`<= 32 KiB` UTF-8 截断、BigInt 安全整数溢出跳过、`unit:'wan'` 映射、`new URL()` 嵌凭据阻断与非空 `credRef` 显式拒绝 |
| 多出口 | Host `/deals-butler/snapshot`、`/deals-butler/evidence`、`DealsEvidenceTab`、`deals-config-hub` Tab 1/Tab 4 与 `computeLedgerSignature` 共享同一远端缓存与 RPC 状态 |
| 信任边界 | `git diff ee504b8 -- packages/dsh-deals-butler/presets/deals.patch.yml` 为空；零写 `~/.dsh`；零新增 Host 写路由；远端证据固定 `untrustedExternal: true`；`guard-policy.ts` 单调阻断 3 个写动词陷阱；`ledgerSignature` 阻断跨目录符号链接哈希预言机 |
| 漂移 | `computeLedgerSignature` 感应 `缓存/L0/` 与 `缓存/L1/` 增改；本地与远端金额差额纯 BigInt 并列展示不覆写不求平均 |

## 验收标准

1. **受控 `缓存/L0/` 消费与真实跨源冲突（Engine + Host）：** `engine/remote-cache.ts` 安全读取可选 `缓存/L0/商机表.csv` 与 `缓存/L0/来源元数据.json`（符号链接/越界 fail-closed），产出纯 BigInt 跨源 L0 冲突与 SWR 状态并挂入 `buildHomeSnapshot().remoteCache`；`computeLedgerSignature()` 感应 `缓存/L0/` 变动；缺失 `缓存/L0/` 时既有演示/单测零回归。
2. **远端缓存证据 `provenanceHeader` 与 32 KiB 截断（Engine + Host + Client）：** `/deals-butler/evidence` 解析快照中远端证据 ID 返回带 `provenanceHeader`（`untrustedExternal: true`、`readOnlyVerified`、平台名与拉取时间）的只读正文，强制 `<= 32 KiB` 截断并拒绝符号链接/越界路径；前端 `DealsEvidenceTab` 自动消费并展示远端来源头与非信任提醒。
3. **配置中心真实 DSH RPC 全线接线（Client）：** `connectorStore` 严格注入 `remote.connectorAccounts` 并对接 `saveServer`/`removeServer`/`setServerEnabled`/`probe`/`toggleOfficialConnectLive`；Tab 4 IT 控制台可真实添加、探测、启停、移除自定义 MCP 并把真实探测到的工具列表送入 `guard-policy.ts` 评估；Tab 1 继续 100% 通过 21 项零黑话与 EN 零中文；无 RPC 时诚实降级不伪装持久化。
4. **本地 Mock MCP 实机端到端探针与全量门禁（Probes + Gates + Review）：** 新增 `probes/connector-live-e2e.ts`（`pnpm probe:connector`）在隔离 harness 启用 `@deepseek-ai/dsh-client-ui-connectors` 跑通真浏览器 + 本地 Mock MCP 端到端闭环，且 `pnpm check`、`pnpm notes:verify`、`pnpm backlog:verify`、`pnpm probe:v2`、`pnpm probe:harness`、`pnpm probe:page` 全部绿灯并完成独立反例走查；`presets/deals.patch.yml` 零改动。

## 落地记录

**开工：** 2026-12-21；**完成：** 2026-12-21。
- **红证据（先红后绿）：** 实现前运行 `node --test tests/engine/remote-cache-and-provenance.contract.test.ts tests/client/connector-phase-b1-5-rpc.client.test.ts` 确认 3/3 失败（`snapWithout.remoteCache?.configured` 为 `undefined`、`skipped` 无符号链接拒绝记录、`accountsAborted === false`）；实机探针另首次捕获真实 DSH Typert `connectors/saveServer expected 3 argument(s), got 2` 硬契约与真 Harness 下 `connectors` 未启用时的静默回退缺陷。
- **绿证据：** 落地后 `pnpm check`（`tsc` 0 errors、359/359 `node:test`、`verify: ok`、`gate-negative` 16/16）、`pnpm notes:verify`（28 篇）、`pnpm backlog:verify`、`pnpm probe:connector`（28s 退出 0：真实 `缓存/L0/` `delta=150000000`、`provenanceHeader` 32766B 截断、符号链接拦截、真实 `saveServer` + `mcpManager.probe` 5 工具 + 防火墙 2 读放行/3 写拦截 + `setServerEnabled` + `removeServer` + Tab 1 21 项零黑话）、`pnpm probe:v2`、`pnpm probe:harness`、`pnpm probe:page` 全部退出 `0`。

审查：通过 — 独立非实现者两轮反例走查（首轮 0 P0 / 5 P1 / 2 P2 全部先红后绿修复并补充永久回归单测，二轮终审 `PASS (0 P0 / 0 P1 / 0 P2)`，2026-12-21）

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "packages/dsh-deals-butler/src/engine/evidence-view.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "probes/connector-live-e2e.ts",
    "probes/README.md",
    "package.json",
    "tests/engine/remote-cache-and-provenance.contract.test.ts",
    "tests/client/connector-phase-b1-5-rpc.client.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/EVIDENCE.md",
    "docs/design/ARCHITECTURE.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md"
  ],
  "criteria": [
    { "criterion": "1. 受控 缓存/L0/ 消费与真实跨源冲突（Engine + Host）", "result": "pass", "evidence": "tests/engine/remote-cache-and-provenance.contract.test.ts (real BigInt L0 conflicts, unit:'wan' mapping precedence, BigInt overflow guard, intermediate & leaf symlink rejection, O_NOFOLLOW, ledgerSignature 缓存/L0/+L1/ sensitivity & no-symlink oracle); probes/connector-live-e2e.ts (delta=150000000)" },
    { "criterion": "2. 远端缓存证据 provenanceHeader 与 32 KiB 截断（Engine + Host + Client）", "result": "pass", "evidence": "tests/engine/remote-cache-and-provenance.contract.test.ts & probes/connector-live-e2e.ts (/deals-butler/evidence returns provenanceHeader with untrustedExternal:true, readOnlyVerified:true, truncated:true at 32766B <= 32 KiB, symlink escape blocked); src/client/toolview.ts consumes provenanceHeader + truncated note" },
    { "criterion": "3. 配置中心真实 DSH RPC 全线接线（Client）", "result": "pass", "evidence": "tests/client/connector-phase-b1-5-rpc.client.test.ts (real DSH ConnectorAccountEntry display.phase+LocalizedText, strict 3-arg saveServer arity, new URL() credential/port validation, explicit credRef refusal on new saveServer, real probed toolNames in Firewall, removeServer/setServerEnabled, Tab 1 21-term zero-jargon & EN zero-CJK)" },
    { "criterion": "4. 本地 Mock MCP 实机端到端探针与全量门禁（Probes + Gates + Review）", "result": "pass", "evidence": "pnpm probe:connector (exit 0 in 28s: live enable @deepseek-ai/dsh-client-ui-connectors, real saveServer, real mcpManager.probe hitting local HTTP Mock MCP Server returning 5 tools, Firewall 2-allow/3-block, real 缓存/L0/ conflict badge, setServerEnabled, removeServer, non-vacuous Tab 1 zero-jargon); pnpm check (359/359), pnpm notes:verify, pnpm backlog:verify, pnpm probe:v2, pnpm probe:harness, pnpm probe:page all exit 0; Round 2 review PASS (0 P0 / 0 P1 / 0 P2)" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm probe:connector", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 }
  ],
  "unverified": [
    "Phase B2：真实企业 OAuth 凭据联调（腾讯文档 Hosted MCP OAuth + 真实只读 CRM/财务 MCP + Tier 2 飞书/企微/钉钉/腾讯会议受控只读包装）",
    "Phase B2：修改 packages/dsh-deals-butler/presets/deals.patch.yml 或写入已有/共享/全局 DSH profile",
    "Phase B2：在非信任远端源上叠加 schedule 定时巡检（须先过 Prompt Injection 专项评审）",
    "真实远端 LLM 驱动的隔离版 AI 代配顾问多轮会话与真人浏览器最终视觉签收"
  ]
}
```

## 反例走查

- **执行者：** 独立只读非实现者 `Phase B1.5 Adversarial Reviewer`（`423d969a-eaf4-4b00-b3f5-a9f052eb3f39`）
- **命令 / 核查面：** 逐行核对自 `ee504b8` 起全部 13 个源码/探针/测试文件与安装版 `@deepseek-ai/dsh@0.3.0-rc.4`（`dsh-client-ui-connectors`、`dsh-client-ui-connector-account`、`dsh-mcp-manager`、`dsh-plugin-manager`）真实类型与实现，结合 `pnpm probe:connector` 实机验证，并确认 `presets/deals.patch.yml` diff 为空
- **结果：** 两轮终审 **`PASS (0 P0 / 0 P1 / 0 P2)`**
- **发现与处置：** 首轮捕获 0 P0 / 5 P1 / 2 P2：P1-1（`ledger-signature.ts` 符号链接跨目录哈希预言机 + 补齐 `缓存/L1/` 漂移遍历）、P1-2（`remote-cache.ts` 中间目录符号链接绕过 + `O_NOFOLLOW` 与读后 `buffer.length` 守卫）、P1-3（标准表头匹配 `数据源映射.json` `unit:'wan'` 优先级 + `!dryRun.ok` 全拦 + `isSafeBigInt` 防溢出）、P1-4（`connectorAccounts.watch` 对齐真 DSH `display.phase === 'connected'` 与 `LocalizedText`）、P1-5（`new URL()` 阻断嵌凭据/坏端口 + 拒绝静默丢弃 `credRef`）、P2-1（`readFirstStreamFrame` 统一 `try/finally` 流清理与超时、`syncQueued`、`remoteRevision` 守卫与 `connectors/conflict` 刷新、镜像 `pluginManager` 拒绝防假改）、P2-2（`openChrome` 早失败清理、无条件 `bay-rpc-status` 断言、Tab 1 非空防空转）；全部先红后绿修复并固化回归断言，二轮逐项复验 `PASS (0 P0 / 0 P1 / 0 P2)`
- **未覆盖：** Phase B2 全部按户授权事项（真实企业 OAuth 凭据、改 `presets/deals.patch.yml`、写入共享 profile、远端 `schedule` Prompt Injection 评审与真实远端 LLM 多轮 AI 代配）

## 关闭条件

- 4 条验收标准全部 `pass`，补齐红/绿证据、`json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 持久决定落入 `notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md` 并通过 `pnpm notes:verify`；
- `pnpm check`、`pnpm probe:connector`、`pnpm probe:v2`、`pnpm probe:harness`、`pnpm probe:page` 全绿且 `presets/deals.patch.yml` 零改动后归档。
