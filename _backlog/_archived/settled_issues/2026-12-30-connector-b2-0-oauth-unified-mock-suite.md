---
status: 已结
opened: 2026-12-30
---

# 连接器 B2-0：OAuth 2.1 契约、`*:cli` 作用域遮蔽、原生账号槽与统一 `tools/mock-mcp/` 套件

> 立卡：2026-12-30 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — 见 [连接器 B2-0 架构 Note](../../../notes/implemented/architecture/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md)

**问题与期望结果：** 在 MVP+（`2568bd5` + `e455072` 门禁加固）已打通 `auth: 'none' | bearer-ref` 的基础上，补齐真实 DSH 连接器所缺的 OAuth 2.1 全链路状态机、`connector.account` 原生账号槽透传与 4 触点前端 UI/UX（Option A）、共享 profile 下的 `adopt-readonly` 与 `*:cli` 作用域遮蔽，并将所有非 bundle 高保真模拟统一收敛到 `tools/mock-mcp/`（含 `oauth-docs` 与走标准 Loopback OAuth 2.1 的 `cli-office`），共存测插件放在 `probes/bundles/connector-coexistence-probe/`。全程零改动 `presets/deals.patch.yml`、零触碰 `~/.dsh`、零厂商/Mock 特判进入发布包。

**当前情况：** 已全部落地并完成独立双轴审查（`Spec ∥ Standards`，0 P0 / 6 个去重 P1 + 关键 P2 全部先红后绿修复）、Option A 4 触点前端 UI/UX 与 1440×900 桌面视觉走查（并修复 3 处截图发现的细节）、5 路零作弊真浏览器 `pnpm probe:connector`（exit 0）、`pnpm test:teeth`（33/33 killed）与 `pnpm check:full`（见 `docs/verification/current-verification.json`）。

**未决问题：** 生产企业 IdP 异构差异留待 B2-1；物理隔离 `preset-deals-concierge` 与远端 `schedule` 无人值守防注入留待 B2-2（见 [Phase B2 母卡](../../issues/2026-12-21-connector-layer-b-live-wiring.md)）。

**下一步：** 已归档收口，无需继续动作。

## 已知与未决

- **上游与门禁硬约束（已满足）：**
  - `src/engine/connectors` 唯一出口保持 `57/57`（`checks/rules/module-boundaries.ts`），`lib/*.ts` 单文件均 `<= 800` 行。
  - `@deepseek-ai/dsh-credentials/src/index.ts` `parseCredentialKey` 仅允许 `/^[a-z][a-z0-9-]*$/`；`credentialKey` 由 `sha256Hex` 单射生成 `mcp-client/deals-<slug>-<sha256_8>`。
  - `@deepseek-ai/dsh-system-prompt/src/index.ts` 的 `refreshContext()` 会覆写 `system-prompt/assemble` 的清理结果，已通过 `agent.ctx.systemPrompt.context()` 作用域遮蔽并在 `sanitizeMcpSystemPromptAssembly` 克隆清空作双保险。
  - 上游 `@deepseek-ai/dsh-mcp-client/src/oauth-credentials.ts` 的 `assertOAuthUrl()` / `oauthFetch()` 未做内网 CIDR/DNS 阻断，Host 预发现 SSRF 校验（含 `allowLoopback` 跨源回环拦截）仅作前置卫生，已诚实记录于架构 Note。
  - `checks/lib/shared-fs.ts` 仅豁免 `packages/*/lib`、`probes/bundles/*/lib`、`lib` 的编译 JS，共存插件位于 `probes/bundles/connector-coexistence-probe/`。
- **未动范围：** `presets/deals.patch.yml` 零 diff；未删 Tab 1 既有 5 张 `state.official` 卡片；未引入 `ConnectorProviderProfile` 空转抽象；未触碰 `~/.dsh`；未执行 `git commit` / `git push`。

## 方案与取舍

1. **Engine（零膨胀拆叶）**：新增 `lib/server-validation.ts` 承接校验与单射 `buildOAuthCredentialKey()`，`store.ts` 保持 re-export；`ManagedMcpServerRecord` 支持可选 `authMode` 与 inline `oauth`（兼容旧 `servers.json` 自动推断）；`commitConnectorWizardBundle` 支持 `{ reuseLatestHistory?: boolean }` 将 Step 1/3 折叠为单快照撤销。
2. **Host 运行时与路由**：软注入 `mcpAccounts`（无 `packageName` 且容错碰撞）；`reconcileManagedServersNow` 纳入 `disposedManagedThisPass` 避免异步卸载误判 `adopt-readonly`；`probeMcpEndpoint` 支持 401 `WWW-Authenticate` + RFC 9728/8414 发现与 `allowLoopback` 跨源回环 SSRF 拦截；`connector-oauth-stage` 清理孤儿 `toolCatalogHashes` 并捕获策略保存异常（含 `EACCES`）回滚 `servers.json` 返回 HTTP 500；`connector-inspect-live` 专用只读采样器含硬超时 race 与超限告警、诚实报告 `on-demand`；`connector-undo` 先验快照与还原后再 diff 仅 `signOut` 受影响的托管非接管 OAuth 服务（默认 `revokeOAuthGrant: false`）。
3. **`*:cli` 作用域遮蔽**：`deals` agent scope 动态注册 `required: true, text: ''` 遮蔽 provider 并在 `agent/disposed` 清理；`sanitizeMcpSystemPromptAssembly` 改为克隆 `assembly.contexts`（不原地 mutate）并修复返回 `resultAssembly`。
4. **Client（Option A 4 触点 UI/UX）**：`dsh.client.inject` 补充 `@deepseek-ai/dsh-client-ui-connector-account`；经 `DealsConfigHubPanel` / `DealsConnectorOverlay` / `ConfigHubView` 透传 `renderFactorySlot`；新建 `connector-oauth-flow.ts`；提取 `toHostManagedServerInput` 修复 IT 增删改丢 `authMode`/`oauth`；加 `wizardEpoch` 防竞态；清空向导预填默认值并补齐 4 个可见 `<label>`、3 步进度条（互斥折叠、Step 3 自动同步绿徽章 `已授权，可检视`、`3. 一键生效并立即同步`）、`wizard-go-home-btn`、撤销复位；Tab 1 消除重复 pill 并提供「去完成授权」直达 Step 2 与「前往处理」；首页/`+` 菜单保留过期 OAuth 源提醒；IT 子页区分 `isAdopted` 与 `inherited`（保 `BUG-446`），`connector.account` 移入全宽 `.dbt-it-row-account`。
5. **统一 Mock 与共存探针**：`tools/mock-mcp/` 拆分为 `lib/{mcp-core,oauth-provider,cli-bridge-runtime}.ts`、`scenarios/{cn-erp,en-saas,oauth-docs,cli-office}.ts`、`fixtures/mock-office-cli.ts`（强化 `client_id`、`redirect_uri` 协议/白名单与 `refresh_token` 校验/防复用）；`probes/bundles/connector-coexistence-probe/` 零竞态复现官方 `mcpManager` + `mcpAccounts` 碰撞并轮询 `adopted === true`。

## 逃逸面清单

| 逃逸面 | 落地防线与验证 |
|---|---|
| 合同 | Legacy `servers.json` 兼容、单射 `credentialKey` 符合 `/^mcp-client\/[a-z][a-z0-9-]*$/`、`oauth` 与 `Authorization`/`credentialRef` 严格互斥、重复 key 拒绝；`src/engine/connectors` 维持 `57/57` 唯一出口（`connector-oauth-contract.contract.test.ts`） |
| 状态 | Step 1（`oauth-stage`）→ Step 2（授权）→ Step 3（`commit` + `reuseStagedHistory: true`）折叠为 1 个 `.history/` 快照；`disposedManagedThisPass` 修异步卸载误判 `adopt-readonly`；`wizardEpoch` 防过期响应覆盖；`undo` 先验快照再 diff 仅吊销受影响的托管非接管 OAuth Grant；IT 增删改保留 `authMode`/`oauth` |
| 边界 | `scope` 控制字符与明文密钥拒收；只读采样器强限 8s 硬超时 race / 4 MiB / 非写动词并打告警；`on-demand` 外接服如实返回 `readTools: []`；`eager` 且 0 只读工具禁点生效；`cli-office` 拒前导 `-`、控制字符、未知键与 `>256` 字符；`mock-mcp` 拒未注册 `client_id`、非 `http:/https:` 或未注册 `redirect_uri`、及 `refresh_token` 复用/错 `client_id` |
| 多出口 | `getRuntimeSnapshot`（`parseManagedServerView` 过滤、`isAdopted ? 'unknown' : 'eager'`）、首页/`+` 菜单（保留过期 OAuth 源与 `reconnectAction`）、Tab 1 `'status'`（单一状态无重复 pill、零黑话）、Tab 3 向导 Step 2/3 进度条与 IT 子页全宽 `.dbt-it-row-account`（区分 `isAdopted` 与 `inherited`） |
| 信任边界 | Step 1–2 策略零白名单 fail-closed 且 `oauth-stage` 清孤儿 `toolCatalogHashes`、策略写失败回滚 `servers.json` 返回 500；OAuth 发现 `allowLoopback` 阻断跨源回环 SSRF 并 `res.body?.cancel()`；`*:cli` 在 `refreshContext()` 后仍为 0 字节且 sibling `standard` 保留原文；`deals-butler` 零接触/零落盘 token；诚实声明上游 `oauthFetch` SSRF 边界 |
| 漂移 | `authMode`/`oauth` 纳入签名防止配置变更漏触发或误抖动；`oauth-docs` 写陷阱计数与 `cli-office` 独立写计数文件全程断言 `=== 0`；`pnpm test:teeth` 33/33 变异全杀（含新增 4 个 B2-0 变异） |

## 真实面

- 真实隔离 DSH `0.3.0-rc.4` + headless Chromium 5 路 E2E（`pnpm probe:connector`，零 `writeFileSync` 缓存作弊）：`hybrid(cn-erp)`、`pure-cloud(en-saas, 0 CSV)`、`oauth-docs(PKCE S256 + refresh_token rotation + single snapshot + revoke-undo)`、`cli-office(Loopback OAuth + mock-office-cli, cliWrites=0)`、`coexistence(adopted=true + dealsCli=0B + standardCli=preserved)` 全绿退出 0。
- 1440×900 桌面真实浏览器截图视觉走查（4 张：`oauth-step2-desktop.png`、`oauth-step3-desktop.png`、`tab1-oauth-desktop.png`、`tab3-it-oauth-desktop.png`）全部核验通过。
- 未验证边界：真实生产企业 IdP（如腾讯文档/飞书/企微真实账号）留待 B2-1；上游 `oauthFetch` DNS Rebinding/CIDR 限制属 DSH 上游边界；390×844 CDP 窄屏截图因上游 DSH 桌面侧栏未随视口自动收起而遮挡左半部，窄屏全幅真机视觉未验证。

## 验收标准

1. `ManagedMcpServerRecord` 支持 `authMode: 'none' | 'bearer-ref' | 'oauth'`（兼容旧 `servers.json`），单射 `oauth.credentialKey` 满足 DSH `parseCredentialKey` 语法且拒绝互斥头、明文密钥与重复 key；`src/engine/connectors` 唯一出口 `<= 57`、`lib/*.ts` `<= 800` 行。
2. Host 支持 OAuth 托管注册（无 `Authorization` 头）、`ctx.mcpAccounts.register`（无 `packageName` 且容错碰撞）、防抖 `reconcileManagedServers`、`adopt-readonly`、OAuth 预发现（前置 SSRF/DNS/`allowLoopback`/`redirect: 'error'`/4 MiB）、`connector-oauth-stage` + `connector-inspect-live`（含 `on-demand`）与单快照 `connector-undo`（默认保留 Grant，可选 `revokeOAuthGrant: true` 精确吊销）。
3. `deals` agent scope 动态注册 `*:cli` 作用域遮蔽 provider，经 `refreshContext()` 复刻与真实 coexistence 探针验证 `deals` 为 0 字节、sibling `standard` preset 保留原文，且 `agent/disposed` 完整清理 disposer。
4. Client 透传 `renderFactorySlot` 并接入 `connector.account`（Tab 1 `'status'` 单状态无黑话、Tab 3 `'section'` 全宽槽位），保留 `state.official` 既有 5 张卡，OAuth 3 步状态逻辑拆出 `connector-oauth-flow.ts`，完成 Option A 4 触点 UI/UX 与 1440×900 桌面视觉走查。
5. `tools/mock-mcp/` 模块化并交付 `oauth-docs` 与标准 Loopback OAuth 2.1 `cli-office`（含 `mock-office-cli.ts` 与写陷阱计数），`probes/bundles/connector-coexistence-probe/` 零竞态验证共享 profile 官方包与 `cli-account` 共存（`adopted: true`）。
6. 零作弊浏览器 E2E、变异牙测试、Fresh-Context `Spec ∥ Standards` 双轴审查（含全部 P1/P2 修复复核）、架构 Note 与 `pnpm check:full` 全绿，且 `presets/deals.patch.yml` 零改动。

## 落地记录

- **红灯先行（双轴审查修复 + Option A UI/UX 回归）：**
  - 命令：`node --test tests/host/connector-oauth-and-adopt.host.test.ts tests/client/connector-oauth-ui-and-slot.client.test.ts tests/tools/mock-mcp-oauth-and-cli.tooling.test.ts`
  - 失败信号：19 项中 10 项如期全红（P1-1 `1 !== 2`、P1-2 误签出 `['srv_a', 'ext_c', 'srv_b']`、P1-3 孤儿 hash 未清、P1-4 `authMode` 丢失为 `undefined`、P1-5 返回 `OAUTH_DISCOVERY_FAILED` 而非 `SSRF_DISCOVERY_BLOCKED`、P2-5 `wizardEpoch` 未防回写、P2-5/6 `eager !== unknown`、Option A 默认值/标签/进度条/单状态/过期提醒/IT 锁定失败、P2-8 `302 !== 400`）。
- **绿灯验证与中间修复：**
  - 修复 `connector-guard-hooks.ts` `return resultAssembly`、`connector-routes.ts` 捕获 `saveConnectorGuardPolicy` 抛出的 `EACCES` 后回滚 `servers.json`、`config-bay-view.ts` 区分 `isAdopted` 与 `inherited`（保护 `BUG-446`）、及 `tests/client/{configbay-and-command-state,connector-state-guards}.client.test.ts` 局部 `reactStub` 补 `useEffect: () => {}` → 定向 57/57 pass。
  - 修复 `probes/browser/connector-live-e2e.ts` `captureUiScreenshot` 读 `shot.result.data`、加固 Pass 1 `clickWhenEnabled` / reload 40s 等待；修复 `probes/bundles/connector-coexistence-probe/index.ts` 启动竞态（先注册外部 `mcpManager` + `mcpAccounts` 后写碰撞 OAuth 配置触发 `reconcileManagedServers()`）。
  - 首轮截图审查抓出 3 个 UI 细节（Step 3 下方 Step 2 徽章滞留 `等待授权`、OAuth 生效按钮编号 `2.` 与进度条 `3.` 不一致、IT 截图未滚至 `bay-oauth-account-oauth_docs`），修正并复拍确认 4 张 1440×900 桌面图全部整洁无误。
- **最终门禁结果：**
  - `pnpm test:teeth` → exit 0（`33/33 mutation(s) killed in 34.17s`）
  - `DEALS_CAPTURE_UI_DIR=... pnpm probe:connector` → exit 0（`hybrid`: reads=10 writes=0; `pure-cloud`: reads=9 writes=0 1-click-undo=DATA_EMPTY; `oauth-docs`: reads=15 writes=0 singleSnapshot=ok grantRevoked=ok; `cli-office`: reads=8 mcpWrites=0 cliWrites=0 deal=OPP-OFFICE-401; `coexistence`: adopted=true listed=coex_ext_docs dealsCli=0B standardCli=preserved）
  - `pnpm backlog:verify && pnpm notes:verify` → exit 0
  - `pnpm check:full` → exit 0（精确计数与指纹见 [current-verification.json](../../../docs/verification/current-verification.json)）
  - `git diff --stat packages/dsh-deals-butler/presets/` → 空

````json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connectors/lib/server-validation.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/types.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/store.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/sync.ts",
    "packages/dsh-deals-butler/src/engine/connectors/lib/sync-normalize.ts",
    "packages/dsh-deals-butler/src/host/connector-runtime.ts",
    "packages/dsh-deals-butler/src/host/connector-routes.ts",
    "packages/dsh-deals-butler/src/tools/connector-guard-hooks.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/client/client-types.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/connector-host-api.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/connector-oauth-flow.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/package.json",
    "tools/mock-mcp/server.ts",
    "tools/mock-mcp/lib/mcp-core.ts",
    "tools/mock-mcp/lib/oauth-provider.ts",
    "tools/mock-mcp/lib/cli-bridge-runtime.ts",
    "tools/mock-mcp/fixtures/mock-office-cli.ts",
    "tools/mock-mcp/scenarios/cn-erp.ts",
    "tools/mock-mcp/scenarios/en-saas.ts",
    "tools/mock-mcp/scenarios/oauth-docs.ts",
    "tools/mock-mcp/scenarios/cli-office.ts",
    "probes/bundles/connector-coexistence-probe/package.json",
    "probes/bundles/connector-coexistence-probe/tsconfig.build.json",
    "probes/bundles/connector-coexistence-probe/cordis.patch.yml",
    "probes/bundles/connector-coexistence-probe/index.ts",
    "probes/browser/connector-live-e2e.ts",
    "checks/test-teeth.ts",
    "notes/implemented/architecture/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md"
  ],
  "criteria": [
    { "criterion": "Engine OAuth contract, legacy compatibility, injective key, mutual exclusivity, <=57 exports, <=800 lines", "result": "pass", "evidence": "tests/engine/connector-oauth-contract.contract.test.ts; pnpm check:full" },
    { "criterion": "Host OAuth register, mcpAccounts omit packageName, reconcile non-churn, adopt-readonly, SSRF discovery, stage/inspect-live, scoped revokeOAuthGrant undo", "result": "pass", "evidence": "tests/host/connector-oauth-and-adopt.host.test.ts; pnpm probe:connector" },
    { "criterion": "deals agent scope *:cli shadowing survives refreshContext() while standard keeps original text and disposes cleanly", "result": "pass", "evidence": "tests/tools/connector-cli-context-shadow.tooling.test.ts; pnpm probe:connector (coexistence dealsCli=0B)" },
    { "criterion": "Client renderFactorySlot forwarding, native connector.account, Option A 4-touchpoint UI/UX, 1440x900 visual audit, 5 official cards intact", "result": "pass", "evidence": "tests/client/connector-oauth-ui-and-slot.client.test.ts; 4 desktop PNGs audited in session scratch" },
    { "criterion": "Unified tools/mock-mcp/ 4 scenarios + standard Loopback OAuth cli-office + zero-race coexistence probe bundle", "result": "pass", "evidence": "tests/tools/mock-mcp-oauth-and-cli.tooling.test.ts; pnpm probe:connector (cliWrites=0, adopted=true)" },
    { "criterion": "5-pass live E2E, 33/33 mutation teeth, Fresh-Context dual-axis review fixes, Note, check:full, zero presets diff", "result": "pass", "evidence": "pnpm test:teeth (33/33); pnpm probe:connector (exit 0); pnpm check:full (exit 0)" }
  ],
  "gates": [
    { "command": "pnpm test:teeth", "exit": 0 },
    { "command": "pnpm probe:connector", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "Real enterprise IdP OAuth providers (Tencent Docs/Feishu/WeCom production accounts) deferred to B2-1",
    "Upstream @deepseek-ai/dsh-mcp-client oauthFetch DNS rebinding / internal CIDR filtering boundary",
    "390x844 CDP narrow-viewport full-width layout screenshot (upstream DSH desktop sidebar remained expanded over left ~280px during viewport override)"
  ]
}
````

## 反例走查

- **执行者：** 独立只读 Fresh-Context 双轴审查子代理 — Spec Reviewer (`9cd019db-c0bf-4af5-972f-58d628faaf1c`) 与 Standards Reviewer (`1f5ff78c-bc2f-4c49-a97d-e4368dc6601b`)；后续修复均经红→绿单测、真浏览器 5 路 E2E 与 1440×900 视觉截图走查复核。
- **命令：** `node --test tests/host/connector-oauth-and-adopt.host.test.ts tests/client/connector-oauth-ui-and-slot.client.test.ts tests/tools/mock-mcp-oauth-and-cli.tooling.test.ts`、`pnpm test:teeth`、`DEALS_CAPTURE_UI_DIR=... pnpm probe:connector`、`pnpm check:full`。
- **结果：** 首轮双轴审查均为 `CHANGES REQUIRED`（0 P0 / 6 个去重 P1 + 若干 P2）；全部 6 个 P1 与关键 P2 修复后定向测试全绿、33/33 变异全杀、5 路真浏览器 E2E exit 0、桌面 4 张截图干净通过。
- **发现与修复：**
  1. `connector-runtime.ts` 变更配置 `reconcileManagedServersNow` 未把刚 `dispose` 的托管服排除出 `externalNames`（Spec P1-1）→ 加 `disposedManagedThisPass` 并以异步保留 fake 测绿。
  2. `connector-routes.ts` `connector-undo` 在 `revokeOAuthGrant: true` 时先 `signOut` 再验快照且误吊销无关/接管 OAuth 授权（Spec + Standards P1-2）→ 改为先验快照还原后再 diff 仅吊销受影响的托管非接管 OAuth 服务。
  3. `connector-routes.ts` `connector-oauth-stage` 漏清孤儿 `toolCatalogHashes` 且忽略/未捕获 `saveConnectorGuardPolicy` 失败（Standards P1-3）→ 纳入孤儿 hash 判断并用 `try/catch` 捕获 `EACCES` 等失败后回滚 `servers.json` 返回 500。
  4. `connector-model.ts` Tab 3 IT 增删改丢失 `authMode`/`oauth`（Standards P1-4）→ 抽出 `toHostManagedServerInput` 在 3 处复用。
  5. `connector-runtime.ts` OAuth 发现允许跨源回环 SSRF 且部分非 2xx 响应未取消 body（Standards P1-5）→ 增加 `allowLoopback` 限制并补 `res.body?.cancel()`。
  6. 共存探针预置 `authMode: 'none'` 且依赖 1500ms 盲等（Spec P1-6）→ 改为先注册外部 `mcpManager`+`mcpAccounts` 后写 OAuth 碰撞配置并轮询 `adopted === true`（已在 Pass 5 实证）。
  7. 关键 P2：`sync.ts` `redactErrorText`、`connector-guard-hooks.ts` 克隆 `contexts` 并修 `return resultAssembly`、`invokeReadOnlySampleTool` 硬超时 race 与超限告警、`toolLoading: isAdopted ? 'unknown' : 'eager'`、`parseRuntimeSnapshot` 过滤、`wizardEpoch` 防回写、`mock-mcp` OAuth `client_id`/`redirect_uri`/`refresh_token` 加固、及截图走查抓出的 3 处 UI 细节。
- **未覆盖：** 见上方 `unverified` 三项（真实企业 IdP、上游 `oauthFetch` CIDR/DNS 边界、390×844 侧栏收起态窄屏全幅截图）。

审查：通过 — 独立双轴审查（`9cd019db-c0bf-4af5-972f-58d628faaf1c` / `1f5ff78c-bc2f-4c49-a97d-e4368dc6601b`）检出的 0 P0 / 6 P1 与关键 P2 均已先红后绿修复，经 33/33 `test:teeth`、5 路零作弊 `pnpm probe:connector`（含 `adopted: true`）、1440×900 桌面视觉走查与 `pnpm check:full` 实证闭环，`presets/deals.patch.yml` 零改动。

## 关闭条件

- 6 条验收标准全部通过并提供真实命令与退出码证据（已补齐 `json issue-evidence`）；
- 已新建并更新 [连接器 B2-0 架构 Note](../../../notes/implemented/architecture/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md)；
- 已完成独立双轴审查与全量修复，记 `审查：通过 — …`，`presets/deals.patch.yml` 零改动，已归档至 `_backlog/_archived/settled_issues/`。
