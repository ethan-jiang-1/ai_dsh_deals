---
status: 已结
opened: 2026-12-21
---

# 连接器 Layer B · Phase B1：混合账本引擎接线与 DSH 远端 RPC 接入

> 立卡：2026-12-21 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md)

**问题与期望结果：** 从 [连接器 Layer B 总卡](../../issues/2026-12-21-connector-layer-b-live-wiring.md) 拆出无需企业 OAuth 凭据即可交付的运行态真实接线（Phase B1）：让 `engine/data.ts` 真实消费 `数据源映射.json` 映射异构商机表、`scan.ts`/`health.ts` 真实消费 `aliases` 与 `l1Caps`、`ledger-signature.ts` 纳入映射与守卫策略指纹，并让 `client/connector-model.ts` 接入真实 DSH `0.3.0-rc.4` `remote.pluginManager` / `remote.connectors` / `remote.mcpManager` RPC 与 `snapshot.hybridSources`（缺服务优雅降级、RPC 拒绝如实报错，不再停留在纯内存干跑）。Phase B2（企业 OAuth 凭据、改 `presets/deals.patch.yml`、远端 `schedule` PI 评审）保留在原卡等按户授权。

**当前情况：** 2026-12-21 用户已明确授权按 V6.1 → Phase B1 顺序直接实施；V6.1 已全部落地并通过 344/344 测试与全部门禁。

**未决问题：** 无。

**下一步：** 按先红后绿完成引擎混合账本接线、客户端 DSH 远端 RPC 接入、文档合同更新与独立反例走查。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [连接器接入、混合账本与双视角配置舱 Note](../../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：严守只读防火墙、零明文密钥、不改 `presets/deals.patch.yml` 与 21 项零黑话门禁。
  - [V0.1 只读边界 Note](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：不新增浏览器静默写盘路由，只读消费 `数据源映射.json` 与远端 RPC。

## 方案与取舍

1. **引擎接线（`data.ts`、`scan.ts`、`health.ts`、`ledger-signature.ts`）**：
   - `loadTable(rootDir, 'opportunities')` 在缺失标准中文表头且存在合法 `<rootDir>/数据源映射.json`（经符号链接与目录边界校验）时，复用 `connector-mapping.ts` 纯 BigInt 缩放映射列（`wan`/`yuan`、阶段映射、缺列降级待核实绝不填默认是/否）。
   - `loadHybridIntakeConfig(rootDir)` 读取可选 `aliases`（`confirmed: true`）与 `l1Caps`，接入 `scan.ts` 与 `health.ts` 对 `loadL1Sources` 的调用；未配置 `l1Caps` 时保持本地 L1 既有行为零回归。
   - `ledger-signature.ts` 将 `数据源映射.json` 与 `readonly-guard-policy.json` 纳入 16 位 SHA-256 账本指纹。
2. **客户端真实 DSH `0.3.0-rc.4` RPC 接入（`connector-model.ts`、`index.ts`）**：
   - `connectorStore.bindContext(ctx)` 接入 `ctx.remote.pluginManager.listBundles`/`setBundleEnabled`、`ctx.remote.connectors.watchServers`/`saveServer`/`removeServer`/`setServerEnabled` 与 `ctx.remote.mcpManager.probe`，并从 Host `snapshot.hybridSources` 同步真实落盘状态；服务缺失时降级 `rpcStatus: 'unavailable'`，RPC 拒绝/失败时如实记录 `rpcError` 不伪装连接成功。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 同步更新 `DATA-CONTRACT.md`、`ARCHITECTURE.md`、`CONTRACT-TEST-MAP.md` 指纹，确保 `数据源映射.json` 异构读表与 `aliases`/`l1Caps` 行为和文档一致 |
| 状态 | 覆盖标准表优先、异构表命中映射、坏映射安全降级、`rpcStatus`（`idle`/`live`/`unavailable`/`error`）与 `probe` 态流转 |
| 边界 | `数据源映射.json` 经 `realpath` + `isPathInside` 阻断目录逃逸与符号链接；缺列严格降级为未知（不填是/否）；L1 封顶拒绝非法/超窗/未来日期 |
| 多出口 | Host `snapshot.hybridSources`、`ledgerSignature`、`scan.ts`、`health.ts` 与客户端 `connectorStore` 共享同一配置与指纹 |
| 信任边界 | 零写盘、零修改 `presets/deals.patch.yml`、零明文密钥落盘、RPC 失败绝不伪装成功、老板层继续通过零黑话门禁 |
| 漂移 | `数据源映射.json` 与 `readonly-guard-policy.json` 变动触发 `ledgerSignature` 漂移提示，不静默沿用旧口径 |

## 验收标准

1. **异构表映射与指纹接线（Engine）**：`loadTable(rootDir, 'opportunities')` 消费受控 `<rootDir>/数据源映射.json`（含 `wan`/`yuan` 纯 BigInt 缩放、`stageMap`、缺列降级 `null`/待核实与符号链接逃逸拒绝），标准中文表头零回归；`computeLedgerSignature` 感应 `数据源映射.json` 与 `readonly-guard-policy.json` 变动。
2. **L1 别名与封顶接线（Engine）**：`scan.ts` 与 `health.ts` 消费 `数据源映射.json` 中的已确认 `aliases`（单命中解析、未确认/歧义拒绝）与可选 `l1Caps`（按 `asOf` 截断超 30 天/超段/超字节导出）；未配置时既有 L1 测试零回归。
3. **客户端 DSH 远端 RPC 与 `hybridSources` 接线（Client）**：`connectorStore` 接入 `ctx.remote.pluginManager`、`ctx.remote.connectors`、`ctx.remote.mcpManager.probe` 与 Host `snapshot.hybridSources`；远端成功时更新真实状态、远端拒绝/失败时报错不伪装成功、服务缺失时优雅降级 `unavailable`，且共享模式零泄漏、全量 Layer A 门禁与 21 项零黑话零回归。
4. **文档、合同指纹与全量门禁探针（Gates）**：更新 `DATA-CONTRACT.md`、`ARCHITECTURE.md`、`CONTRACT-TEST-MAP.md`，通过 `pnpm check`、`pnpm probe:harness`、`pnpm probe:page` 与 `pnpm probe:page:states` 并完成独立反例走查。

## 落地记录

**开工：** 2026-12-21；**完成：** 2026-12-21。按先红后绿完成连接器 Layer B · Phase B1 全部引擎混合账本接线与客户端真实 DSH `0.3.0-rc.4` 远端 RPC 接入（Phase B2 真实企业 OAuth 凭据、改 `presets/deals.patch.yml` 与远端 `schedule` PI 评审继续留在原卡等待按户授权）：
- **引擎实接：** `engine/data.ts` 新增受控 `loadHybridIntakeConfig(rootDir)`（经 `confineToDirectory` + `stat <= 512 KiB`），在读取 `opportunities`（CSV 与 `.xlsx` 均先注入映射额外列）时应用 `数据源映射.json` 的 BigInt `wan`/`yuan` 缩放、`stageMap` 与 `UNIT_MISMATCH_10000X` 10,000× 单位守卫，保留已有标准列 `已见预算口`/`已见决策人` 且缺列严格降级为空；`scan.ts` / `health.ts` 接入已确认 `aliases` 与可选 `l1Caps`；`ledger-signature.ts` 纳入 `数据源映射.json` 与 `readonly-guard-policy.json` 指纹；`host/index.ts` 复用 `loadHybridIntakeConfig` 并在读策略文件前加 `stat <= 512 KiB` 校验。
- **客户端真实 DSH `0.3.0-rc.4` RPC 实接（经真浏览器 `probe:v2` 实测校验）：** `connector-model.ts` 通过 Cordis 严格注入 `ctx.inject(['remote.pluginManager' | 'remote.connectors' | 'remote.mcpManager'], ...)` 接入真实 `@deepseek-ai/dsh-*` 官方包（兼容 `availability: 'installation'`）、`remote.connectors.watchServers(signal)`（消费真实 `CustomServerView` 并在首帧后中止流）、`remote.mcpManager.probe(name, signal)`（解析真实 `McpProbeResult.toolNames` 与 `value.ok === false`）与 Host `snapshot.hybridSources`；Layer 2 按钮保持会话级无副作用切换（不静默改写 `cordis.patch.yml` 或触发宿主重载），`toggleOfficialConnectLive` 如实上报 RPC 拒绝且不伪装成功；并在 `tests/client/connector-rpc.client.test.ts` 用严格 Cordis Proxy 守卫封死未注入访问。

审查：通过 — 独立非实现者三轮对抗审计（首轮真实 DSH 包名/`watchServers`/`McpProbeResult`/`.xlsx`+10,000× 守卫/`stat` 512 KiB 校验，实机 `probe:v2` 捕获 Cordis 严格注入与 `stageMap` 缺省空解引用，二轮标准列覆写均已先红后绿修复，三轮终审 `PASS (0 P0 / 0 P1 / 0 P2)`）

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/data.ts",
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "packages/dsh-deals-butler/src/engine/scan.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/engine/connector-phase-b1.contract.test.ts",
    "tests/client/connector-rpc.client.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/ARCHITECTURE.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md"
  ],
  "criteria": [
    { "criterion": "1. 异构表映射与指纹接线（Engine）", "result": "pass", "evidence": "tests/engine/connector-phase-b1.contract.test.ts (heterogeneous CSV & .xlsx wan BigInt scaling, canonical-header wan + preserved budgetSeen/decisionMakerSeen, UNIT_MISMATCH_10000X fail-closed block, escaping symlink rejection, computeLedgerSignature sensitivity to 数据源映射.json & readonly-guard-policy.json)" },
    { "criterion": "2. L1 别名与封顶接线（Engine）", "result": "pass", "evidence": "tests/engine/connector-phase-b1.contract.test.ts (scan.ts & health.ts confirmed alias resolution + 30d l1Caps truncation while keeping unconfigured L1 tests zero-regression)" },
    { "criterion": "3. 客户端 DSH 远端 RPC 与 hybridSources 接线（Client）", "result": "pass", "evidence": "tests/client/connector-rpc.client.test.ts (strict Cordis ctx.inject proxy guard, snapshot.hybridSources hydration, rpcStatus=unavailable fallback, real pluginManager availability:'installation', connectors.watchServers + CustomServerView + AbortSignal cleanup, mcpManager.probe toolNames & value.ok=false, honest refusal handling); probes/v2-page-e2e.ts (4/4 live suites zero exceptions, 21-term zero-jargon, shared isolation)" },
    { "criterion": "4. 文档、合同指纹与全量门禁探针（Gates）", "result": "pass", "evidence": "pnpm check (352/352 tests, strict tsc 0 errors, verify ok, gate-negative 16/16), pnpm notes:verify (26 notes), pnpm backlog:verify, pnpm probe:harness, pnpm probe:overlay, pnpm probe:page, pnpm probe:page:states, pnpm probe:v2, pnpm probe:schedule, pnpm probe:dist all exit 0; git diff presets/deals.patch.yml empty" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:overlay", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:page:states", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm probe:schedule", "exit": 0 },
    { "command": "pnpm probe:dist", "exit": 0 }
  ],
  "unverified": [
    "Phase B2：真实企业 OAuth 凭据联调（腾讯文档 Hosted MCP OAuth + 只读 CRM/财务 MCP + Tier 2 飞书/企微/钉钉/腾讯会议）",
    "Phase B2：修改 packages/dsh-deals-butler/presets/deals.patch.yml 或写入已有/共享/全局 DSH profile",
    "Phase B2：在非信任远端源上叠加 schedule 定时巡检（须先过 Prompt Injection 评审）",
    "真实远端 LLM 驱动的隔离版 AI 代配顾问多轮会话与真实试点公司脏表全集"
  ]
}
```

## 反例走查

- **执行者：** 独立只读非实现者 `Adversarial Counterexample Reviewer`（`c4f50a95-b3a7-4bff-bfbb-c2a4f82dd15c`）与 `Round 2 Adversarial Reviewer`（`bd843103-bd80-4efb-92e7-6683d78d8d33`，含 Round 3 终审）
- **命令 / 核查面：** 逐行核对 `git diff 4639249` 全部 Phase B1 改动文件与安装版 `@deepseek-ai/dsh@0.3.0-rc.4`（`dsh-official-bundles`、`dsh-plugin-manager`、`dsh-client-ui-connectors`、`dsh-mcp-manager`）真实导出与运行态契约，结合 `pnpm probe:v2` 真浏览器实测验证，并确认 `presets/deals.patch.yml` diff 为空
- **结果：** 三轮终审 `PASS (0 P0 / 0 P1 / 0 P2)`；全部跨轮发现均已先红后绿修复并固化永久回归断言
- **发现与处置：** 首轮捕获并修复：官方包名对齐真实 `@deepseek-ai/dsh-*` 与 `availability: 'installation'`（P1-1）、改用真实 `remote.connectors.watchServers(signal)` 与 `CustomServerView`（P1-2）、对齐真实 `McpProbeResult` `toolNames` 与 `value.ok === false`（P1-3）、`loadTable` 提前加载映射以支持 `.xlsx` 额外列 + 规范表头 `unit: 'wan'` + `UNIT_MISMATCH_10000X` 守卫（P1-4）、`host/index.ts` 复用 `loadHybridIntakeConfig` 与 `stat <= 512 KiB` 守卫（P2-5）；实机 `probe:v2` 另捕获并修复：Cordis 严格注入 `ctx.inject(['remote.*'])`（避免运行时 `cannot get property "remote.pluginManager" without inject`）、`dryRunMappingRows` 缺省 `stageMap` 防空解引用、Layer 2 切换不触发 `setBundleEnabled` 宿主重载；二轮捕获并修复：`sourceColumn: null` 不得覆写表中已有的标准 `已见预算口`/`已见决策人` 列（P2-2）；三轮全部复验通过
- **未覆盖：** Phase B2 全部按户授权事项（真实企业 OAuth 凭据、改 `presets/deals.patch.yml`、写入共享 profile、远端 `schedule` Prompt Injection 评审）与真实远端 LLM 多轮 AI 代配

## 关闭条件

- 4 条验收标准全部 `pass`，补齐红/绿证据、`json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 持久决定落入 `notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md` 并通过 `pnpm notes:verify`；
- `pnpm check`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:page:states` 全绿后归档。
