# Agent Note: 连接器 Layer B · Phase B1 混合账本引擎接线与 DSH 远端 RPC 接入

Status: implemented

## Problem

[Issue 02（Layer A）](../../../_backlog/_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) 交付了混合账本纯内核（`connector-mapping.ts`）、只读防火墙与 Layer 2/3 双视角界面，但 2026-12-21 实码审计确认三处运行态断口：读表逻辑（现收敛于 `src/engine/ledger/io.ts`）完全忽略 `<dataDir>/数据源映射.json`、`scan.ts` 与 `health.ts` 调用 `loadL1Sources` 时未传入已确认 `aliases` 与 `l1Caps`、账本签名（现收敛于 `src/engine/ledger/index.ts`）未覆盖 `数据源映射.json` 与 `readonly-guard-policy.json`，且客户端 `connector-model.ts` 对官方连接器、自定义 MCP 与探针停留在内存态干跑，未接入 DSH `0.3.0-rc.4` 的 `remote.pluginManager` / `remote.connectors` / `remote.mcpManager` RPC 与 Host `snapshot.hybridSources`。

## Decision

1. **拆分 Phase B1（无企业 OAuth 门槛的运行态接线）与 Phase B2（按户授权的真实企业连接）：**
   - Phase B1 专注打通本地混合账本与 DSH 远端 RPC 真实接线，零修改 `presets/deals.patch.yml`，零写入已有/共享 DSH profile 或明文凭据；Phase B2（企业 OAuth 凭据、受控 preset 写入、远端 `schedule` Prompt Injection 评审）保留在原 `等人拍板` 卡。
2. **引擎混合账本与 L1 接线（`src/engine/ledger/{io,index}.ts` + `scan.ts` + `health.ts`，Wave 4 由原 `data.ts`/`ledger-signature.ts` 收敛）：**
   - `loadHybridIntakeConfig(rootDir)` 在目录边界内（`lstat`/`realpath` + `isPathInside`，≤512 KiB，fail-closed 阻断符号链接逃逸）安全读取 `<rootDir>/数据源映射.json`，复用 `parseMappingJson()` 提取映射规格、已确认 `aliases` 与可选 `l1Caps`。
   - `loadTable(rootDir, 'opportunities')` 在缺失标准中文表头且存在合法映射时，复用 `applyConfirmedMappingDeterministic()` 做纯 BigInt `wan`/`yuan` 缩放与 `stageMap` 转换，未映射字段保持空值自然降级为待核实（绝不填默认「是/否」）；标准中文表头继续优先直读零回归。
   - `scan.ts` 与 `health.ts` 将已确认 `aliases` 与可选 `l1Caps`（按 `asOf`）传入 `loadL1Sources()`；未配置 `l1Caps` 时保持既有本地 L1 行为不变。
   - `computeLedgerSignature()` 纳入 `数据源映射.json` 与 `readonly-guard-policy.json`，使映射或守卫变动即时触发非破坏性漂移提示。
3. **客户端真实 DSH `0.3.0-rc.4` RPC 与 `hybridSources` 接线（`src/client/connector-model.ts` + `connector-intake-view.ts` + `index.ts`）：**
   - `connectorStore.bindContext(ctx)` 自动同步 Host `snapshot.hybridSources`（含 `hasMapping`/`mappingUnit`/`hasGuardPolicy`/`allowlistedMcpCount`），并在打开 Layer 2/3 叠加层或显式调用 `syncRemoteRuntime()` 时对接 `ctx.remote.pluginManager.listBundles`/`setBundleEnabled`、`ctx.remote.connectors.listServers` 与 `ctx.remote.mcpManager.probe`。
   - 严格诚实降级：远端服务缺失时标 `rpcStatus: 'unavailable'` 不抛异常；远端拒绝开关或探针失败时记录 `rpcError` / `probeStates[name].status = 'failed'`，绝不伪装连接成功。

## Alternatives considered

**等待首家真实租户企业 OAuth 凭据到位后再做任何运行态接线。** 会让 Layer A 的映射/别名/封顶内核与客户端 RPC 长期悬空在内存态干跑，增加后续联调风险；拒绝，拆出 Phase B1 先打通无凭据门槛的真实链路。

**在浏览器端新增写入 `<dataDir>/数据源映射.json` 或 `readonly-guard-policy.json` 的 Host 写路由。** 违反 [V0.1 只读边界 Note](2026-12-17-read-only-until-v1.md) 中「本地唯一写入口为 `deals_snapshot` → `快照/`」硬约束；拒绝，继续保持只读消费与预览导出。

## Consequences

- 异构导出的商机 CSV/XLSX 只要配有受控 `数据源映射.json`，即可零改表直接进入 M1/M2 确定性算账；L1 文档支持已确认别名归属与可选封顶裁剪。
- 客户端配置舱在挂载真实 DSH `remote` 服务的 harness 中走真实 RPC，在无远端服务的隔离/离线环境中优雅降级且不破坏既有 Layer A 交互。
- 未验证边界：真实企业 OAuth 授权（腾讯文档 / 企业 CRM / 财务 MCP）、远端 `connectors.watchServers` 持续流式推送、Tier 2 只读 MCP 包装及非信任远端源 `schedule` 的 Prompt Injection 安全评审仍属 Phase B2 按户授权门。
