---
status: 已结
opened: 2026-12-31
---

# Minke UI/UX 1.0 (V12)：左栏「知识地图 + 数据助手」升级、外部源头工作台与对话活体联动落地

> 立卡：2026-12-31 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [Minke UI/UX 1.0 架构 Note](../../../notes/implemented/architecture/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md)

**问题与期望结果：** V11 方案 A 把左栏拆为 4 项（`眼前生意` / `资料账本` / `生意规矩` / `接入与高级`），虽解决了蓝框拥挤，但「接入与高级」将 `Streamable-HTTP MCP`、`服务英文标识`、`凭据变量名` 与平级 `高级控制台` 直接推到老板主导航，造成强烈技术压迫感；同时老板需要清晰感知「数据不仅在本机，而是来自共享目录、办公云文档（Data Connector）、公司业务系统（MCP）与外部只读 Agent」，并与底层 DSH 对话无缝联动。经 [Minke UI/UX 1.0 (V12) 研究题](../research/boss-knowledge-map-and-data-assistant/README.md) 深度推敲、红蓝对抗裁决、7 场景 CDP 模拟演练及用户 2026-12-31 明确授权，本卡将 `Minke UI/UX 1.0 (V12)` Phase 1 正式落地到生产客户端代码（零改 `presets/deals.patch.yml`、零改后端安全守卫、零改面板 ID）。

**当前情况：** 已完成全部生产客户端实现、先红后绿测试、独立 Fresh-Context `Spec ∥ Standards` 双轴审查并修清全部实证 P0/P1/P2，全门禁与真浏览器探针全绿，产出架构 Agent Note 并同变更双归档。

**未决问题：** 无阻塞项；Phase B2 真实外部企业 OAuth 试点与物理隔离 AI 对话配置副手继续留驻 [连接器 Layer B 挂起卡](../../issues/2026-12-21-connector-layer-b-live-wiring.md) 独立授权门。

**下一步：** 已结案归档；后续由用户在真实隔离 harness 页面做商业视觉与交互终审。

## 已知与未决

- **已确认设计基线**：[研究题名页](../research/boss-knowledge-map-and-data-assistant/README.md)、[红蓝对抗裁决纪要](../research/boss-knowledge-map-and-data-assistant/2026-12-31-red-blue-review-and-ui-ux-1-0-verdict.md)、[地上接地下对话联动架构](../research/boss-knowledge-map-and-data-assistant/2026-12-31-agent-dialogue-and-dsh-runtime-bridge.md) 与 [UI/UX 1.0 离线 HTML 基线](../research/boss-knowledge-map-and-data-assistant/prototype/minke-ui-ux-1.0-baseline.html)。
- **已确认工程不变量**：保持 `deals-ledger`（order 10）、`deals-rules`（order 15）、`deals-integrations`（order 20）面板 ID、40 独立壳 / 27 `shared` 槽位及既有 `wizard-*` / `intake-*` / `bay-*` 关键 `data-testid` 向后兼容；`locales.ts` 100% ZH+EN 双语对称（EN 零 CJK 泄漏）；`presets/deals.patch.yml` 与 15 条 Host 路由零改动。

## 方案与取舍

1. **左栏 4 项按老板心智定名（纯净无开发版本号）**：
   - `deals`：`眼前生意` / `Deals`
   - `deals-ledger`：`知识地图` / `Knowledge Map`
   - `deals-rules`：`生意规矩` / `Deal Rules`
   - `deals-integrations`：`数据助手` / `Data Assistant`
   - 生产侧栏品牌维持纯净 `Minke 生意管家` / `Minke`，绝不挂 `V12`/`1.0` 开发版本号。
2. **`deals-ledger`（知识地图）升维**：
   - 首屏呈现 5 块生意家底覆盖卡（目标与签单账 / 在途商机与报价盘 / 回款与实收账 / 客户往来与风险信号 / 历史参照与周度变化），由 `snapshot` 真实文件与 `remoteCache`/`hostManagedServers` 确定性推导亮绿/半亮/暂停态及源头位置标（含纯云端文案）；
   - 原有本机目录英雄条、已连云端列表与 `LineageCardView` 完整保留并默认折叠收纳至下方 `<details data-testid="hub-sources-lineage">`，冷启动保留两步引导；
   - 严格 0 命中 21 词 `BOSS_BANNED_JARGON`（ZH & EN 均不含 `MCP` / `CRM` / `.json` / `.csv`）。
3. **`deals-integrations`（数据助手）三段式精致工作台**：
   - **上半区（控制中枢）**：紧凑 4 列交互式源头聚焦条（`共享/同步目录` · `办公云文档 Data Connector` · `公司业务系统 MCP` · `外部专业助手 Agent`，点击筛选下方清单）+「已接入的数据源头」控制中枢（真实 `offlineMode` 离线镜像开关、全部同步 `wizard-sync-btn`、带 `revokeOAuthGrant` 勾选的整包撤回 `wizard-undo-btn`、覆盖全状态的单源行内操作与接入 `dialog-focus-trap.ts` LIFO 模态栈的右侧「源头详情抽屉」）；
   - **下半区（统一接入工作台 · 3 Tab）**：
     - Tab 1 `共享目录与云办公（Data Connector）`：真实工作区扫描（无假 NAS 开关）+ 5 项官方办公软件（已装一键连/断，未装安静折叠，移除重复云端源列表）；
     - Tab 2 `公司业务系统（MCP）`：2 选 1 切换「直接连接外部系统」vs「发微信请 IT / 软件商开通」（口语交办单 + `buildVendorReadonlyBrief` 规范清单），完整保留真实 `probe` / OAuth 3 步（含 No-DCR 回调复制 + `connector.account` 槽位 + `inspect-live`）/ 3 行样本验货 / `commit` 闭环及全部既有 `wizard-*` `data-testid`，并在 `openOAuthForServer` 时自动切回直连子页；
     - Tab 3 `外接只读 Agent`：诚实三道只读安检门（随时断开并清理本地镜像）+ 标准只读通道挂载入口 + 轻灰规划注记；
   - **页底（静默 IT 护栏折叠条）**：默认收起为单行状态条（动态显示真实 `{passed}/{total}` 防护或 `{count}` 隔离告警），点击展开原地呈现完整 4-Tab IT 控制台（复用全部既有 `bay-*` 控件），默认态 0 底层运维黑话外露。
4. **对话 ↔ 数据助手活体联动**：
   - 复用 `conversation.composer.dock` 槽位：在已有 `excludedSources` 胶囊基础上，当开启 `offlineMode`、存在 `quarantined` 安全暂停源或 `waiting-authorization` 待授权源时自动显示 1 行轻量提示（`role="alert"|"status"`）并携带会话标题作为 `deepLinkOrigin` 直达「数据助手」及上下文感知返回条。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 面板 ID（`deals-ledger`/`deals-rules`/`deals-integrations`）、`BOSS_BANNED_JARGON`（21 词在 `deals-ledger` 0 命中）、EN 模式 0 CJK 泄漏与 Host 15 路由契约保持 100% 兼容 |
| 状态 | 离线镜像开关、`waiting-authorization`、`quarantined`、单源启停/移除二次确认、`adopted` 只读态、`historyCount` + `revokeOAuthGrant`、OAuth 3 步自动切页与 `dialog-focus-trap.ts` LIFO 模态栈全覆盖 |
| 边界 | 空盘冷启动（0 本地文件纯云端）、无外部源、56px 窄轨、1346×779 亮/暗全 DOM WCAG AA ≥ 4.5:1 与 390×844 响应式零溢出、IME 中文回车防护（`isImeEnter`）与顶层无条件 Hook 调用 |
| 多出口 | 侧栏导航、知识地图 5 块家底、数据助手控制中枢/详情抽屉/IT 折叠区、对话输入框状态条与 `commandUi` `+` 菜单共享同一 `fusionStore` + `connectorStore` 单源状态 |
| 信任边界 | 主会话零写配置权（`presets/deals.patch.yml` 零改动）；所有写动作仍经 owner-only 防 CSRF Host POST；`detectPlaintextSecret` 与 10,000× 单位防错继续阻断非法提交；`shared` 宿主零新增槽位 |
| 漂移 | `onPolicyChanged` / `ledgerSignature` 刷新同步更新知识地图与对话漂移态；`data-testid` 兼容既有 7 路 `connector-live-e2e` 与全部 9 路 `check:runtime` 探针 |

## 真实面

- `pnpm check:full`（`typecheck` + `build` + 全量单测 + `verify` + `gate:negative` + `test:teeth` + 全部 9 路运行时/真浏览器探针含 `interaction-invariants` 亮暗全 DOM WCAG AA + `build:dist` + `dist-smoke`）；
- `pnpm probe:connector`（真实 7 路零作弊模拟 MCP + OAuth + OIDC + No-DCR + Rug-Pull + 混合/纯云端 E2E 探针）；
- `pnpm e2e:charters`（16 条旅程契约结构检查）；
- 隔离 harness 重启并通过 `pnpm probe:page` 实测首屏与 `/deals-butler/snapshot` 200（真实页面渲染验证；主观商业视觉终审由用户人工确认）。

## 验收标准

1. **左栏 4 项定名与纯净品牌**：独立壳左栏 4 项更新为 `眼前生意` / `知识地图` / `生意规矩` / `数据助手`（EN：`Deals` / `Knowledge Map` / `Deal Rules` / `Data Assistant`），侧栏不露开发版本号，面板 ID 与 40/27 槽位契约及 56px 窄轨行为零回归。
2. **知识地图（`deals-ledger`）升维与净词门禁**：基于真实 `snapshot` 与远端源状态渲染 5 块生意家底（亮绿/半亮/暂停态 + 源头位置标 + 原件折叠 + 补齐直达数据助手），冷启动正常，ZH/EN 均 0 命中 `BOSS_BANNED_JARGON` 且 EN 0 中文泄漏。
3. **数据助手（`deals-integrations`）三段式工作台与单源全生命周期**：渲染紧凑 4 源头交互聚焦条（可筛选清单）、已接入源头控制中枢（真实离线镜像开关、全部同步、带 `revokeOAuthGrant` 撤回确认、单源详情抽屉含安全锁明细/暂停/二次确认移除且对宿主接管源防误删）、3-Tab 统一接入台（共享目录与办公 Data Connector / 公司业务系统 MCP 含直连与微信·软件商交办切换及完整 OAuth 3 步兼容 / 外接只读 Agent）与页底默认折叠的 4-Tab IT 控制台（默认态 0 底层运维黑话，展开后全部 IT 功能可用）。
4. **对话 ↔ 数据助手活体联动**：对话输入框上方在离线镜像、安全暂停、待授权或单轮排除源时自动展示 1 行轻量态条并支持直达数据助手或恢复源；深链进数据助手显示返回条。
5. **全量门禁与真实探针绿灯**：新增先红后绿行为契约测试，同步受影响测试，`pnpm check:full`、`pnpm probe:page` 与 `pnpm probe:connector` 全绿；独立 Fresh-Context `Spec ∥ Standards` 双轴审查通过。

## 落地记录

- **开工与收口日期**：2026-12-31（用户明确拍板授权 promote 并静默自主推动落地）。
- **先红后绿证据**：
  - **RED**：新增 `tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts` 在修改任何生产代码前运行 `node --test tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts`，4/4 失败（实际侧栏为 `资料账本`/`接入与高级`，缺失 `knowledge-map-hero` 与 `assistant-source-topology`，`deals-chat-connector-status` 未渲染）。
  - **GREEN**：实现生产客户端并完成双轴审查全部 P0/P1/P2 修复后，`node --test tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts` 5/5 通过（含 LIFO 模态栈 `Escape`、筛选、3-Tab 切换、Hub Undo + `revokeOAuthGrant`、Chat `deepLinkOrigin`），`node checks/verify.ts --only=client-contracts` exit 0，全量门禁与真浏览器探针全绿。
审查：通过 — 独立 Fresh-Context `Spec`（`50f721ca`）∥ `Standards`（`cb4b8b78`）双轴审查共检出 1 项 P0（详情抽屉未接 `dialog-focus-trap.ts` LIFO 栈）、12 项 P1（Hub 缺失 Undo+`revokeOAuthGrant`、`office-compact` 重复云端列表、Chat 深链缺 `deepLinkOrigin` 与错位返回文案、`openOAuthForServer` 切 Tab、`detailCustomRecord` 滞后兜底、向导老板向文案柔化、`probes/e2e/runner.ts` 选择器、`.dbt-da-intake-tab.is-active` 暗黑 WCAG AA 对比度 + `interaction-invariants` 补齐 `deals-integrations` 暗黑核验、390px URL/分段换行、IT 折叠徽章动态计数、`<button>` 内 `<div>` 改 `<span>`、补齐有状态交互单测）及全部实证 P2 均已修清并复验通过。
- **验收标准逐条结果**：
  1. 左栏 4 项定名与纯净品牌：`pass` — `ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts`、`sidebar-ia-and-minke-brand.client.test.ts`、`v2-page-e2e.ts`、`interaction-invariants.ts`。
  2. 知识地图升维与净词门禁：`pass` — `ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts`、`config-hub.client.test.ts`、`v2-page-e2e.ts`、`interaction-invariants.ts`。
  3. 数据助手三段式工作台与单源全生命周期：`pass` — `ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts`、`v2-page-e2e.ts`、`interaction-invariants.ts`（含暗黑全 DOM WCAG AA）、`connector-live-e2e.ts`（7 路全绿 `writes=0`）。
  4. 对话 ↔ 数据助手活体联动：`pass` — `ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts`（`deals-chat-connector-status`、`role="status"`、`deepLinkOrigin` 上下文返回条）与 `session-fusion.ts`。
  5. 全量门禁与真实探针绿灯：`pass` — `pnpm check:full`、`pnpm probe:connector`、`pnpm e2e:charters` 与隔离 harness `pnpm probe:page` 实测全绿（详数见 `docs/verification/VERIFICATION.md`）。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/client/handoff-prompts.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts",
    "tests/client/config-hub.client.test.ts",
    "tests/client/deal-drawer-and-config-hub.client.test.ts",
    "tests/client/sidebar-ia-and-minke-brand.client.test.ts",
    "probes/browser/v2-page-e2e.ts",
    "probes/browser/ledger-quick-refresh.ts",
    "probes/browser/interaction-invariants.ts",
    "probes/browser/connector-live-e2e.ts",
    "probes/e2e/runner.ts",
    "notes/implemented/architecture/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md",
    "docs/product/PRODUCT.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json"
  ],
  "criteria": [
    {
      "criterion": "左栏 4 项定名与纯净品牌（40/27 槽位与 56px 窄轨零回归）",
      "result": "pass",
      "evidence": "tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts + tests/client/sidebar-ia-and-minke-brand.client.test.ts + probes/browser/v2-page-e2e.ts + probes/browser/interaction-invariants.ts"
    },
    {
      "criterion": "知识地图（deals-ledger）5 块家底覆盖与 0 BOSS_BANNED_JARGON / EN 0 CJK",
      "result": "pass",
      "evidence": "tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts + tests/client/config-hub.client.test.ts + probes/browser/v2-page-e2e.ts"
    },
    {
      "criterion": "数据助手（deals-integrations）三段式工作台、单源详情抽屉（LIFO Escape）与折叠 IT 护栏",
      "result": "pass",
      "evidence": "tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts + probes/browser/interaction-invariants.ts (light+dark) + probes/browser/connector-live-e2e.ts (7 paths, writes=0)"
    },
    {
      "criterion": "对话 <-> 数据助手活体联动（conversation.composer.dock + deepLinkOrigin 上下文返回条）",
      "result": "pass",
      "evidence": "tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts + packages/dsh-deals-butler/src/client/session-fusion.ts"
    },
    {
      "criterion": "全量门禁与真实探针绿灯 + 独立双轴审查通过",
      "result": "pass",
      "evidence": "pnpm check:full exit 0 + pnpm probe:connector exit 0 + pnpm e2e:charters exit 0 + isolated harness pnpm probe:page exit 0 + Fresh-Context Spec(50f721ca) || Standards(cb4b8b78)"
    }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm probe:connector", "exit": 0 },
    { "command": "pnpm e2e:charters", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 }
  ],
  "unverified": [
    "真实外部企业 OAuth 授权联调（Phase B2，保留在独立授权卡）",
    "物理隔离 AI 对话配置副手独立 preset（保留在 Phase B2 独立授权卡）",
    "真实远端 LLM 多轮会话直调与人工桌面端视觉审美终审"
  ]
}
```

## 反例走查

- **执行者**：独立 Fresh-Context Spec Reviewer（`50f721ca`）∥ Fresh-Context Standards Reviewer（`cb4b8b78`）+ 实机 headless Chrome CDP 探针。
- **命令**：`pnpm check:full`、`node probes/browser/interaction-invariants.ts`（含 `deals-integrations` 亮/暗主题全 DOM WCAG 对比度）、`node probes/browser/connector-live-e2e.ts`、`node --test tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts`、`pnpm e2e:charters`。
- **结果**：首轮双轴审查检出 1 P0 + 12 P1 + 若干 P2；全部修复后 `interaction-invariants`（22/22 含 `config-hub-advanced@1346x779` 亮/暗双模式）、`v2-page-e2e`、`connector-live-e2e`（7 路 `writes=0`）与 `pnpm check:full` 全绿通过。
- **发现**：首轮成功拦截详情抽屉缺 `dialog-focus-trap.ts` LIFO 模态栈、`.dbt-da-intake-tab.is-active` 暗黑对比度不足、`office-compact` 重复渲染已连云端列表、Hub 缺失 Undo+`revokeOAuthGrant`、Chat 跳数据助手缺 `deepLinkOrigin`、`openOAuthForServer` 未自动切回直连 Tab、`<button>` 非法嵌套 `<div>` 以及 `probes/e2e/runner.ts` 遗留旧导航标签等 13 处实证问题，均在收口前逐一补齐并回归验证。
- **未覆盖**：真实外部企业 IdP/OAuth 生产租户联调、真实在线远端 LLM 多轮对话、用户本人桌面端视觉审美验收。

## 关闭条件

- 满足全部 5 条 `## 验收标准`；
- 补齐红/绿证据、`json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与独立双轴 `审查：通过`；
- 产出架构 Agent Note（`notes/implemented/architecture/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md`），同变更归档本卡与支撑研究题 `boss-knowledge-map-and-data-assistant/` 并同步 `ROADMAP.md`、`PRODUCT.md`、`VERIFICATION.md` 与索引。
