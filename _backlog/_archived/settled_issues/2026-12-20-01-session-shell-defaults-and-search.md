---
status: 已结
opened: 2026-12-20
---

# 会话融合-01：专属壳默认 deals 预设、撤除侧栏 CSS 遮蔽与全文检索恢复

> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)、[OPERATIONS.md](../../../docs/operations/OPERATIONS.md)、[tools/harness.patch.yml](../../../tools/harness.patch.yml)、[host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts)、[styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) 与 [overlay-dump-smoke.ts](../../../probes/overlay-dump-smoke.ts)

**问题与期望结果：** 独立生意管家壳（`pnpm start`）当前未覆盖 `agent-preset-registry.config.default`（仍为 `standard` 编程助手），侧栏「新会话」与品牌点击调用无参 `uiWorkspace.startSession()` 直接掉进编程助手与 `default-workspace`；`SHELL_CSS` 隐藏了 `[data-sidebar-workspace-header]` 与 `[data-row-key^="workspace:"]`，造成宽栏搜索框与 `ViewOptionsMenu`（归档筛选）彻底失踪且窄栏 rail 搜索按钮成死按钮；同时 `session-query-sqlite.config.openAt` 为 `never`，默认关闭全文历史检索。期望在不污染共享 DSH profile 的前提下，让专属壳新建会话默认落入 `deals` 预设与受信任业务工作区，恢复原生搜索与归档筛选，并按需开启全文检索。
**当前情况：** 根因已对照 [tools/harness.patch.yml](../../../tools/harness.patch.yml)、[styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) 与 DSH `0.3.0-rc.4` 源码确认（`$DSH/node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml:27-29,711-714`、`SidebarRoot.tsx:194,314,332`、`WorkspaceBrowser.tsx:58,1268,1300,1333,1368`）。原型对照见 [07-phase1-slot-xray.png](../research/session-management-fusion/prototype/screenshots/07-phase1-slot-xray.png) 与 [08-current-pain-contrast.png](../research/session-management-fusion/prototype/screenshots/08-current-pain-contrast.png)。尚未获实施授权，未改任何运行代码。
**未决问题：** 依赖 [00 总计划](2026-12-20-00-session-fusion-plan.md) 决策 #1（专属壳是默认 `deals` 并禁用 5 套开发预设，还是仅改默认保留可见）及决策 #4（品牌点击硬编码行为本卡仅做文档/上游需求登记还是额外兼容）。
**下一步：** 等待 `00` 获批与用户授权后翻为 `待落地`，先补失败探针/测试（红）再实施并验证隔离 harness 与真实页面。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [隔离验证与 profile 操作授权](../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：所有安装/启动验证仅使用仓库自有隔离 `DSH_HOME`，不改全局/共享 profile，不改 `presets/deals.patch.yml`。
  - [插件自带独立 harness](../../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md)：专属壳配置放在 `tools/harness.patch.yml`，不写入 bundle `cordis.patch.yml`。
  - [生意管家产品壳（已归档）](2026-12-18-bilingual-brand-harness-shell.md)：撤除 `SHELL_CSS` 隐藏规则须同时说明取代了该卡当时的侧栏瘦身折中，避免出现“静默回退”。
  - [研究主文档 §二 源码级诊断](../research/session-management-fusion/2026-12-20-session-management-fusion.md#二源码级诊断7-处结构性割裂全部核对实码)。

### 落地上下文与研究索引（开工必读）

- **研究与原型直达**：[00 总计划](2026-12-20-00-session-fusion-plan.md) · [研究题名页](../research/session-management-fusion/README.md) · [§1.5 空间与共享边界](../research/session-management-fusion/2026-12-20-session-management-fusion.md#15-信任防呆空间体验与共享-dsh-用户视角) · [§五.1 Host 配置](../research/session-management-fusion/2026-12-20-session-management-fusion.md#51-配置与-host-侧原生能力) · [§6.1 双层解耦铁律](../research/session-management-fusion/2026-12-20-session-management-fusion.md#61-双层解耦铁律专属壳-vs-共享插件) · [原型迁入避坑表](../research/session-management-fusion/prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · 目标截图：[07-phase1-slot-xray.png](../research/session-management-fusion/prototype/screenshots/07-phase1-slot-xray.png) · [08-current-pain-contrast.png](../research/session-management-fusion/prototype/screenshots/08-current-pain-contrast.png) · [09-dark-theme-rail.png](../research/session-management-fusion/prototype/screenshots/09-dark-theme-rail.png)。
- **仓内现行文件与同步测试/探针**：[tools/harness.ts](../../../tools/harness.ts) · [tools/harness.patch.yml](../../../tools/harness.patch.yml) · [cordis.patch.yml](../../../packages/dsh-deals-butler/cordis.patch.yml) · [styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts)（L799–801 `SHELL_CSS`）· [client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts)（L1068–1072 `data-deals-butler-shell`）· [data-dir.ts](../../../packages/dsh-deals-butler/src/engine/data-dir.ts) · [overlay-dump-smoke.ts](../../../probes/overlay-dump-smoke.ts) · [harness-smoke.ts](../../../probes/harness-smoke.ts) · [page-smoke.ts](../../../probes/page-smoke.ts) · [client-module.test.ts](../../../tests/client/client-module.test.ts)（精确校验注册槽位清单与 disposer 计数）。
- **DSH `0.3.0-rc.4` 运行版一手源码位置**：`$DSH/node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml`（L27–29 `session-query-sqlite.openAt: never`，L711–714 `agent-preset-registry.default: standard`）、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx`（L194, L314, L332）、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/rows/WorkspaceBrowser.tsx`（L58, L1268, L1300, L1333, L1368 附近）、`$DSH/node_modules/@deepseek-ai/dsh-api-workspace-controller/src/default-directory.ts`（L76）。
- **上下游交接与已否决路线**：本卡为序列起点；交付专属壳 overlay（默认 `deals`、`openAt: first-search`）、已撤除 `SHELL_CSS` 的侧栏容器与共享 profile 隔离守卫，供 [02](2026-12-20-02-intent-launcher-and-paste-to-anchor.md) 挂载空白会话槽位。**严禁**：改 bundle `cordis.patch.yml` 劫持共享 profile、伪造脱离原生索引的假搜索框、照搬原型 `styles.ts` 的 `:root` 覆写变量表。

## 方案与取舍

1. **专属壳配置（仅改 [tools/harness.patch.yml](../../../tools/harness.patch.yml)，绝不改 bundle [cordis.patch.yml](../../../packages/dsh-deals-butler/cordis.patch.yml)）：**
   - 配置 `agent-preset-registry.config.default = 'deals'`；按 `00` 决策 #1 决定是否禁用 `preset-standard / chat / ptc / minimal / cordis`。
   - 将 `session-query-sqlite.config.openAt` 设为 `'first-search'`，零启动开销启用按需 SQLite 全文索引。
   - 确保专属启动壳首用即绑定受信任 `expectedWorkspaceDir`，降低冷启动自动生成 `~/Documents/deepseek-harness/default-workspace` 的时序竞态。
2. **`sidebar.session.action` HOC 守卫（礼貌兼容共享 profile）：**
   - 在专属生意管家模式下包裹原生「新会话」按钮，确保始终携带 `agentPreset: 'deals'` 与经校验的受信任业务工作区 ID 启动会话；
   - 在非专属 / 共享 profile 或未配置 `deals` 默认预设时**原样透传原生行为**，绝不劫持其他编程预设。
3. **撤除 `SHELL_CSS` 遮蔽，恢复搜索与归档筛选：**
   - 移除 [styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) 中隐藏 `[data-sidebar-workspace-header]` 与 `[data-row-key^="workspace:"]` 的 rules；
   - 恢复宽栏搜索输入框、`ViewOptionsMenu`（隐藏/显示/仅看已归档）、工作区折叠/展开，同时自然修复窄栏 rail 搜索放大镜（`WorkspaceBrowser.tsx:1368` 附近）展开后无输入框的死按钮。
4. **元数据与可选依赖：** 若需要接入 `@deepseek-ai/dsh-client-ui-conversation` 相关服务，按 [package.json](../../../packages/dsh-deals-butler/package.json) 现有规范优雅可选注入，保持 `inject: ['slots', 'locale', 'layout']` 最小启动集。
5. **不采用方案：** 不把默认 preset 改写进 bundle `cordis.patch.yml`（会破坏共享 profile）；不靠 CSS 伪造一个脱离原生索引的假搜索框；不在未授权前提下修改 `presets/deals.patch.yml`。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 专属壳配置与 [OPERATIONS.md](../../../docs/operations/OPERATIONS.md) 对齐；确认 `dsh --dump-config` 校验 `tools/harness.patch.yml` 新增 config 字段合法（避免类似 `BUG-026` schema 不生效）。 |
| 状态 | 覆盖：冷启动 0 workspace、已有受信任 workspace、宽栏与 56px 窄栏折叠态、有/无已归档会话、空搜索与命中关键词、共享 profile 未设默认 `deals` 态。 |
| 边界 | 窄栏点击放大镜必须展开侧栏且聚焦可见搜索框；`openAt: first-search` 仅在首次搜索建索引，不阻塞冷启动；工作区路径仍经 `data-dir.ts` 安全校验（拒 `/`、`$HOME`、`/tmp`）。 |
| 多出口 | 专属壳默认工作区与 `launchDealsSession` 共享唯一 `resolveExpectedWorkspaceDir` / `data-dir.ts` owner helper；bundle `cordis.patch.yml` 与专属 `tools/harness.patch.yml` 职责分离。 |
| 信任边界 | 共享 profile 否定用例：未启用专属 overlay 时，本 bundle 不得劫持默认 preset、不得禁用其他 preset、不得劫持非 `deals` 的新会话按钮；不碰全局 `~/.dsh`。 |
| 漂移 | 撤除 `SHELL_CSS` 后同步 [VERIFICATION.md](../../../docs/verification/VERIFICATION.md)、[OPERATIONS.md](../../../docs/operations/OPERATIONS.md)、`probes/harness-smoke.ts` 与 `probes/page-smoke.ts` 断言，避免旧测试仍断言 header 被隐藏。 |

## 验收标准

1. **配置 schema 真实生效：** 在隔离 profile 通过 `dsh --patch tools/harness.patch.yml --dump-config` 校验 `agent-preset-registry.config.default === 'deals'` 与 `session-query-sqlite.config.openAt === 'first-search'`（并按决策 #1 核对开发预设状态），零未知字段告警。
2. **专属壳新建会话不穿帮：** `probe:harness` 与 `probe:page` 实测点击侧栏「新会话」始终落入 `deals` 预设与受信任业务工作区，不出现 `standard` 编程助手或 `default-workspace`。
3. **搜索、归档与窄栏搜索恢复：** `probe:page` 实测宽栏下搜索输入框与 `ViewOptionsMenu`（隐藏/显示/仅看已归档）可见且可用；折叠为窄栏后点击搜索放大镜可展开侧栏并聚焦可见输入框（非死按钮）；能搜出正文历史关键词并找回已归档会话。
4. **共享 profile 零劫持：** 单元/探针否定用例证明只装 bundle、不挂专属 `tools/harness.patch.yml` 时，`cordis.patch.yml` 未改变默认 preset 且 `sidebar.session.action` 在非专属模式下原样放行。
5. **门禁通过：** `pnpm check`、`pnpm probe:harness`、`pnpm probe:page` 均退出 `0`；`presets/deals.patch.yml` 零改动。

## 落地记录

**开工：** 2026-12-20；**完成：** 2026-12-20。先红后绿落地 `tools/harness.patch.yml`（`default: deals`、禁用 5 套内置 preset、`session-query-sqlite: { path: ':memory:', openAt: 'first-search' }`、`standaloneShell: true`）、Host `resolveShellMode`、`styles.ts` 移除 `[data-sidebar-workspace-header]` 与 `[data-row-key^="workspace:"]` 隐藏规则、`sidebar.session.action` HOC（仅 `shellMode === 'standalone'` 接管，共享模式透传）及 `apply(ctx)` 幂等 `ensureLoaded`（修复直接刷新会话 URL 丢失 `shellMode` 的 P1 #5）。

审查：通过 — 独立非实现方反例走查 `Adversarial Verifier`；P1 #5 已先红后绿修复，`presets/deals.patch.yml` 零改动

```json issue-evidence
{
  "changes": [
    "tools/harness.patch.yml",
    "packages/dsh-deals-butler/package.json",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/session-bridge.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "probes/overlay-dump-smoke.ts",
    "probes/v2-page-e2e.ts",
    "tests/tools/harness-shell-fusion.tooling.test.ts"
  ],
  "criteria": [
    { "criterion": "配置 schema 真实生效（default: deals, openAt: first-search）", "result": "pass", "evidence": "pnpm probe:overlay exit 0 (dsh --profile web --patch --dump-config)" },
    { "criterion": "专属壳新建会话落入 deals 预设与受信任工作区", "result": "pass", "evidence": "pnpm probe:v2 与 harness-shell-fusion.tooling.test.ts" },
    { "criterion": "搜索与归档菜单恢复，侧栏头部可见", "result": "pass", "evidence": "pnpm probe:v2 校验 [data-sidebar-workspace-header] 可见；SHELL_CSS 移除隐藏规则" },
    { "criterion": "共享 profile 零劫持与 shellMode 隔离", "result": "pass", "evidence": "harness-shell-fusion.tooling.test.ts + cordis.patch.yml 未改" },
    { "criterion": "门禁通过且 presets/deals.patch.yml 零改动", "result": "pass", "evidence": "pnpm check:full exit 0; git diff presets/deals.patch.yml 空" }
  ],
  "gates": [
    { "command": "pnpm probe:overlay", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "窄栏折叠后点击放大镜聚焦输入框的真实浏览器交互尚未单列自动断言",
    "共享 ~/.dsh profile 真机安装未执行（按授权边界禁止写入）"
  ]
}
```

## 反例走查

- **执行者：** `Adversarial Verifier`（独立只读非实现方 `research` 子代理，`daeb5a0d-4d5d-4b7a-81ee-12366746f055`）
- **命令 / 核查面：** 审阅 `tools/harness.patch.yml`、`cordis.patch.yml`、`presets/deals.patch.yml` diff、`styles.ts`、`host/index.ts` 与 `session-fusion.ts`
- **结果：** 发现 1 个 P1（直接刷新会话 URL 时 `Home` 未挂载导致未请求 snapshot、`shellMode` 停在 `'shared'`）与 1 个 P2（`shellMode` 粘性不可回退 `'shared'`、包装 div 冗余 `aria-label`）；均已先红后绿修复
- **发现与处置：** 在 `apply(ctx)` 调用幂等 `fusionStore.ensureLoaded(fetch, SNAPSHOT_URL)`，允许显式 `'shared'` 覆盖，并移除包装 div 的冗余 `aria-label`
- **未覆盖：** 窄栏放大镜聚焦及跨已归档正文检索的真实浏览器键鼠回放、共享 `~/.dsh` 真机验证

## 关闭条件

全部验收标准通过、独立反例走查无未解决 P0/P1/P2、`审查：` 行与 `json issue-evidence` 齐备、去向载体已更新且同步归档。
