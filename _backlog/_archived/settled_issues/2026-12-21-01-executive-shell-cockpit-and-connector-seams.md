---
status: 已结
opened: 2026-12-21
---

# 01：专属外壳去噪、四区协同老板指挥舱与连接器预留接缝

> 立卡：2026-12-21 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [独立壳去噪、四区协同指挥舱与连接器 5 条预留接缝 Note](../../../notes/implemented/architecture/2026-12-21-executive-shell-cockpit-and-seams.md) · [tools/harness.patch.yml](../../../tools/harness.patch.yml) · [packages/dsh-deals-butler/package.json](../../../packages/dsh-deals-butler/package.json) · [cockpit-seams.ts](../../../packages/dsh-deals-butler/src/client/cockpit-seams.ts) · [cockpit-dock.ts](../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts) · [session-fusion.ts](../../../packages/dsh-deals-butler/src/client/session-fusion.ts) · [toolview.ts](../../../packages/dsh-deals-butler/src/client/toolview.ts) · [sandbox-view.ts](../../../packages/dsh-deals-butler/src/client/sandbox-view.ts) · [client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) · [locales.ts](../../../packages/dsh-deals-butler/src/client/locales.ts) · [probes/overlay-dump-smoke.ts](../../../probes/overlay-dump-smoke.ts) · [probes/v2-page-e2e.ts](../../../probes/v2-page-e2e.ts) · [验证记录](../../../docs/verification/VERIFICATION.md)

**问题与期望结果：** 独立生意管家壳（`pnpm start`）当前仍被开发态外壳包围：右侧栏「开始」页挂着 `>_ 新建终端`（与只读心智正面冲突）、输入框左下显示 `工作区内修改 ⌄`（与上方 `只读不写回` 脚注自相矛盾）、左上主操作位仅是冰冷的 `⊕ 新会话`、左下底栏只剩含义模糊的 `... 更多`，中央空白会话 Hero 存在 6 层框套框与 `...` 截断，且右栏缺乏「本单台账 + 报价试算 + 原始资料」伴读工作台。期望在严格遵守 DSH `0.3.0-rc.4` 官方 slot 边界与共享 profile 零污染的前提下，一次性落地去噪后的四区协同老板指挥舱，并把 **Seam #1–#5 五条预留接缝**留稳，使 [Issue 02](2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) 能够纯增量生长而不推倒重画。
**当前情况：** 已于 2026-12-21 按用户授权自主落地收口：独立壳除终端与默认只读锁、30 个官方 slot 与 4 项可选原生服务、Seam #1–#5 五条预留接缝全部完成；经独立非实现者 `Adversarial Verifier` / `Adversarial Re-Verifier` 三轮审计（首轮 9 P1 + 8 P2、复审 1 P1 + 5 P2 全部先红后绿修复，终审 `PASS (0 P0 / 0 P1 / 0 P2)`），全部 6 项验证命令退出 `0`。
**未决问题：** 仅余真实 DeepSeek OAuth 云端登录全流程、真实远端 LLM 多轮问答质量、跨 macOS/Windows 桌面端原生文件夹弹框及真人老板最终视觉与品味走查（已诚实记录在 `unverified`）。
**下一步：** 已归档收口，Seam #1–#5 就绪供 [Issue 02](2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) 纯增量挂载。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [插件自带独立 harness](../../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md)：禁用终端与收束 `defaultPreset: read-only` 只允许写在 [tools/harness.patch.yml](../../../tools/harness.patch.yml)，严禁写进 bundle [cordis.patch.yml](../../../packages/dsh-deals-butler/cordis.patch.yml)。
  - [隔离验证与 profile 操作授权](../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：严禁修改全局 `~/.dsh` 或任何已有/共享 profile，严禁擅自改动 `presets/deals.patch.yml`。
  - [会话融合与零依赖 `dealsMatter` 投影](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)：沿用 `shellMode === 'standalone' | 'shared'` 隔离守卫，共享模式必须 100% 透传原生行为。
  - [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：浮层内不得新增写文件、自动建 `schedule` 或自动归档动作；答案后行动卡仅限 `writes: false` 纯视图跳转。
  - [无状态报价试算沙盒](../../../notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md)：右栏 `deals-sandbox` 必须直接复用零依赖 `quote-core.ts` / `rules-core.ts`，禁止第二套算账公式。
- **已确认上游缺口（禁止用 DOM / `MutationObserver` hack 绕过）：**
  - **缺口 #1**（`GuideBody.tsx:179`）：`sidebar.right.tab.guide` chain 派发未传 `{ sessionId }` → 仅在 `shellMode === 'standalone'` 时整页接管；共享 profile 安全退回 `sidebar.right.tab.guide.entry`。
  - **缺口 #2**（`EmptyHero.tsx:151-159`）：`探索未至之境 预览版` 无公开定制 slot → 保留原生标题，不篡改 DOM。

### 落地上下文与研究索引（开工必读）

- **研究与原型**：[统一界面演进与 5 条预留接缝契约](../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md) · [V4 研究题名页](../../research/executive-shell-and-workbench-ux/README.md) · [V4 主研究文档](../../research/executive-shell-and-workbench-ux/2026-12-20-executive-shell-and-workbench-ux.md)（含 §2.2 能力利用率审计与 §8 七项精雕）· [V4 离线原型](../../research/executive-shell-and-workbench-ux/prototype/executive-cockpit-v4.html) · [V4 原型说明](../../research/executive-shell-and-workbench-ux/prototype/README.md)。
- **仓内现行文件**：[tools/harness.patch.yml](../../../tools/harness.patch.yml) · [packages/dsh-deals-butler/package.json](../../../packages/dsh-deals-butler/package.json) · [src/host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts) · [src/client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [src/client/session-fusion.ts](../../../packages/dsh-deals-butler/src/client/session-fusion.ts) · [src/client/toolview.ts](../../../packages/dsh-deals-butler/src/client/toolview.ts) · [src/client/sandbox-view.ts](../../../packages/dsh-deals-butler/src/client/sandbox-view.ts) · [src/client/customization-view.ts](../../../packages/dsh-deals-butler/src/client/customization-view.ts) · [src/client/styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) · [src/client/locales.ts](../../../packages/dsh-deals-butler/src/client/locales.ts) · [probes/overlay-dump-smoke.ts](../../../probes/overlay-dump-smoke.ts) · [probes/v2-page-e2e.ts](../../../probes/v2-page-e2e.ts)。
- **上下游交接**：本卡为顺序起点（`01 / 02`）；交付完整四区指挥舱与 **Seam #1–#5**，直接供 [Issue 02](2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) 纯增量挂载连接器、混合账本与双视角配置舱。

## 方案与取舍

1. **独立壳止血去噪（仅改 [tools/harness.patch.yml](../../../tools/harness.patch.yml)）：**
   - 禁用 `ui-sidebar-terminal` 与 `terminal-controller`（一并移除 `terminal.new` / `Ctrl+\``）；
   - 配置 `permission` `defaultPreset: read-only`（开工先核 `@deepseek-ai/dsh-base/cordis.patch.yml:283-294` 精确结构，并扩展 [probes/overlay-dump-smoke.ts](../../../probes/overlay-dump-smoke.ts) 用真实 `dsh --dump-config` 验证）；
   - 独立壳 `conversation.input.permission`（`single` slot）渲染静态不可切换的 `🔒 只读保护` 徽标；共享 profile 100% 透传原生下拉。
2. **双绿框激活 + Seam #1 & Seam #3：**
   - **绿框 1（`sidebar.session.action`，Seam #3）**：独立壳渲染一体式分体胶囊 **`⊕ 新议题 ｜ ⚡`**，点击 `⚡` 向右弹出 Portal 菜单（4 组经营速启：最急破底线报价、本周三问周检、粘贴微信/纪要、Draft Tray 便签召回——有便签才亮 6px 蓝微点）；56px 窄轨严格对齐竖排 `36×36` 透明静默图标几何；共享模式原样透传原生新会话按钮。
   - **绿框 2（`sidebar.footer.action`，Seam #1）**：正下方**保留 `... 更多`**（已拍板 A，保 DeepSeek OAuth 云登录）；在其正上方放可扩展「信任与数据源护照」，数据结构按 `LedgerSourceSummary[]` 数组设计（Issue 01 填充 1 项本地目录源：蓝点区分演示/实时、琥珀灯标 L1 滞后、悬停单点 `↻` 快刷、向右弹出 Portal 含 2×2 本地覆盖格与 3 枚可点击底线阈值格、`打开生意管家设置` 与 V0.1 只读边界承诺）。
3. **中央画布瘦身 + Seam #2（严格按 DSH 真页面分工）：**
   - `本周三问`（`main` 面板）继续承接完整 4-KPI + 三问大盘；
   - 空白 `deals` 会话 Hero 从 6 层压为 3 层呼吸节奏：① 单行脉搏条（`deals-workspace` + 核心数字脉搏 + `看本周三问 →`）；② 3 张大号 `tabular-nums` 零截断决策卡（`8.86%` 江北机场 / `900 万` 岚山港 / `75 万` 宁海化工，一卡双路：点卡面问助理、点右下直开右栏对应页签）；③ 干净输入框（取消上方冗余脚注行，提供 `伴读台` 入口与未配模型克制引导）；
   - 保留既有 Paste-to-Anchor BigInt 预演，补齐 **Paste-to-Sandbox 4 实参透传**（报价额/质保年限/账期天数/预付比例直接灌入右栏 `deals-sandbox`）；
   - 接入原生 `dsh-client-ui-input-trigger` + `dsh-client-ui-commands`（`/` 命令与 `@` 业务对象），固定 `+` 菜单分段为 `[dataSourcesSection?, commandsSection, anchorsSection]`（Issue 01 填后两段）；
   - **预留 Seam #2**：Hero 预留 `inlinePromptSlot`（默认 `null` 不占高）；决策卡预留可选 `{ cacheTag?, conflictNote?, reconnectAction? }`。
4. **右栏三门伴读工作台 + Seam #4：**
   - 空白会话维持原生 `expanded: false` 默认收起（绝不强制三栏占满 13 寸屏）；
   - 注册 `deals-dossier`（本单台账，预留待核实行可选 `missingSourceReconnectSlot`）与 `deals-sandbox`（复用真 `quote-core.ts`、`keepMounted: true` 保试算输入、4 枚谈判情景胶囊、BigInt 四维成本堆叠条、`computeMustNegotiate` 必谈条款与「填入左侧对话草稿」零自动发送）；
   - 联动 `files` + 可选 `dsh-client-ui-sidebar-documentpreview` 原生分屏（`openResource` 打开表格/文档并支持本机打开，缺席时优雅退回摘录卡）；
   - 仅在 `shellMode === 'standalone'` 接管 `sidebar.right.tab.guide` 为三门伴读导览页（规避缺口 #1）；
   - **`deals-evidence` 预留 Seam #4**：可选 `provenanceHeader` 与隐藏式双 Tab 栏（单 Tab 时不渲染切换栏，供 Issue 02 点亮远端来源头与 `会议原文 ｜ 口径对比`）。
5. **原生 Settings 一级页 + Seam #5 + DSH 原生能力底座升级：**
   - 注册 `settings.section`（`id: 'deals-butler'`, `order: -5`）承接规则预览与增量 `规则.json` 导出（复用 `customization-view.ts`）、可选 `directory.browser` Factory 与只读守卫状态；预留 `dataSourcesEntrySlot`（Issue 01 显示「当前仅本机目录 · 后续接入云端资料来源」）；
   - 升级 `dsh.client.inject` 接入 `dsh-client-resources`（`dsh-resource://deals-ledger/current` 统一订阅替代手写 `inflight`）、`dsh-client-shortcuts`（`deals.sandbox` / `deals.weekly` / `deals.ledgerRefresh`）与 `dsh-client-ui-context-menu`（会话右键直达右栏 `本单台账 / 报价试算 / 原文资料`）；可选 `dsh-client-ui-action-cards`（纯跳转动作显式标 `writes: false`）；
   - `conversation.hero.frame` 在独立壳提供极克制静默底纹（无喧宾夺主动画）。
6. **主动否决的方案**：不在 bundle `cordis.patch.yml` 禁终端或改默认权限（会打残共享 profile）；不禁用 `ui-settings-account`（会丢 DeepSeek OAuth 登录）；不写 `EmptyHero` DOM hack；不在左导航加任何连接器入口；不在冷启动空目录泄漏任何演示单号或数字。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 强化 `docs/design/ARCHITECTURE.md`（新增槽位与 `shellMode` 边界）、`docs/operations/OPERATIONS.md`（独立壳除终端与只读锁）并同步 `docs/verification/CONTRACT-TEST-MAP.md` 条款 `AR-01` / `AR-02` / `OP-02` 与指纹；`dsh --dump-config` 校验 `tools/harness.patch.yml` 合法（防 `BUG-026`）。 |
| 状态 | 覆盖：桌面宽屏 ≥1440px、1280px 标屏、56px 窄轨、390px 窄屏、空目录冷启动、演示 vs 实时、L1 滞后、刷新失败沿用旧账、未配置模型、共享 profile（`shellMode=shared`）与切页签保草稿（`keepMounted`）。 |
| 边界 | `deals-sandbox` 4 情景与 Paste-to-Sandbox 实参全部走 `quote-core.ts` BigInt 校验（含无解/小数人天/负数/越界）；Portal 浮层用 `position: fixed` 测距避开侧栏 `overflow: hidden` 且不超出视口；`Escape` 归还焦点。 |
| 多出口 | 账本数据统一走 `dsh-resource://deals-ledger/current`（消除左下护照、Hero、右栏与 Settings 刷新不同步）；报价算账唯一 owner 为 `quote-core.ts`；5 条预留接缝以单一类型接口定义，供 Issue 02 直接消费。 |
| 信任边界 | 共享 profile 否定用例：不挂 `tools/harness.patch.yml` 时不得禁终端、不得抢 `sidebar.session.action`、不得隐藏权限切换下拉、不得接管 `sidebar.right.tab.guide`；行动卡 `writes: false`；`presets/deals.patch.yml` 零改动；冷启动零演示泄漏。 |
| 漂移 | 更新 `client-module.test.ts` 精确槽位清单与 disposer 计数；同步 `docs/verification/VERIFICATION.md`、`docs/design/ARCHITECTURE.md`、`docs/operations/OPERATIONS.md` 与架构 Note，标注未验证的真人视觉走查与上游缺口 #1/#2。 |

## 验收标准

| 行为 | 类别 | 输入 / 互补态 | 通过 / 失败信号 | 证据归属 | 未证明项 |
|---|---|---|---|---|---|
| 1. 独立壳除终端与只读权限锁真实生效 | Orchestration | 隔离 profile 挂 `tools/harness.patch.yml` vs 仅装 bundle | `dsh --dump-config` 校验 `ui-sidebar-terminal`/`terminal-controller` 禁用且 `permission.defaultPreset === 'read-only'`，零未知字段告警；独立壳显示静态 `🔒 只读保护`，共享模式保留原生下拉 | `probes/overlay-dump-smoke.ts` + `probes/harness-smoke.ts` + `tests/tools/harness-shell-fusion.tooling.test.ts` | 共享 `~/.dsh` 真机安装未执行 |
| 2. 左上 `⊕ 新议题 ｜ ⚡` 与左下可扩展护照（保留 `... 更多`） | Orchestration / Deterministic | 宽栏、56px 窄轨、390px 窄屏、有/无 Draft Tray、演示 vs 实时 vs 滞后 vs 刷新失败 | 展开态向右弹出不遮主栏；56px 窄轨为静默图标且无裁切；`... 更多` 仍可见；护照底层消费 `LedgerSourceSummary[]`（Seam #1）且 `Escape` 关闭还焦点 | `tests/client/` 新增外壳/护照状态测试 + `probes/v2-page-e2e.ts` | 真实 DeepSeek OAuth 云端登录全流程 |
| 3. Hero 瘦身、分段 `+` 菜单与 Paste-to-Sandbox 实参透传 | Deterministic / Orchestration | 真实演示快照 vs 空目录冷启动；粘贴含报价额/质保/账期/预付的文本 | 空白 Hero 无 4-KPI 重复堆叠、3 卡无 `...` 截断、一卡双路可用；冷启动零演示单号/金额泄漏；`+` 菜单保留分段结构（Seam #2）与 `/`·`@`；4 实参精确传入 `deals-sandbox` 并由 `quote-core.ts` 重算 | `tests/client/` + `tests/engine/quote-core.contract.test.ts` + `probes/v2-page-e2e.ts` | 真实远端 LLM 多轮问答质量 |
| 4. 右栏三门伴读台、独立壳导览页与 Seam #4 | Orchestration / Deterministic | 空白会话默认收起；展开后切页签、分屏开原表、未锚定态与缺 `documentpreview` 降级 | 空白态 `expanded: false`；`deals-sandbox` 切页签后草稿不丢（`keepMounted: true`）；独立壳无指南针/无终端；`deals-evidence` 支持单 Tab 隐藏切换栏与可选来源头（Seam #4）；`deals-dossier` 预留 `missingSourceReconnectSlot` | `tests/client/` + `probes/v2-page-e2e.ts`（含 2-pane 分屏与降级路径） | 真人老板分屏手感与可读性 |
| 5. 原生 Settings「生意管家」+ Seam #5 + 原生资源/快捷键/右键菜单 | Orchestration | 打开 Settings 一级页、缺 `directory.browser`/`action-cards` 降级、右键会话菜单、重载卸载 | `settings.section` 显示规则预览/导出与 `dataSourcesEntrySlot`；`dsh-resource://deals-ledger/current` 刷新同步多出口；卸载后无残留 slot/route/listener | `tests/client/client-module.test.ts` + `tests/client/` + `probes/page-smoke.ts` | 跨 macOS/Windows 桌面客户端原生文件夹弹框 |
| 6. 门禁与红线 | Orchestration | 全量仓库检查与 diff 核查 | `pnpm check`、`pnpm probe:overlay`、`pnpm probe:harness`、`pnpm probe:page` 全退 `0`；`presets/deals.patch.yml` 与 bundle `cordis.patch.yml` 零权限越界 | `pnpm check` 等命令 + `git diff presets/deals.patch.yml` | 人类老板视觉/品味最终验收 |

## 落地记录

**开工：** 2026-12-21；**完成：** 2026-12-21。按先红后绿完成实现与全部对抗复核修复：
- **红灯证据（首轮及复核回归）：** 在 `tests/client/executive-cockpit-seams.client.test.ts` 中使用真实 `buildHomeSnapshot(demoDataDir, { asOf: '2026-12-18', demo: true })` 先复现 `1,200万 !== 900万`、`buildSessionFileAddress` 未做段编码、负数成本未被 `normalizeQuoteCalcInput` 拒绝、`report..v2.csv` 误拒、`dataDir` 回退父目录、英文模式中文泄漏等失败，随后逐项最小修复转绿。
- **实时探针修复：** `probes/v2-page-e2e.ts` 新增 Step 10.1b 实机验证左下护照 → 「打开生意管家设置」→ `[data-shortcut-modal="settings"] [data-testid="deals-settings-section"]`，捕获并修复 `openSettingsSection` 的 3 处 DSH `0.3.0-rc.4` 运行时根因（`NormalizedBinding.modifiers`、popover 卸载延迟与精准 `AccountMenu` 选择器）。

审查：通过 — 独立非实现者 `Adversarial Verifier` / `Adversarial Re-Verifier` 三轮复核（首轮 9 P1 + 8 P2、二轮 1 P1 + 5 P2 全部先红后绿修复，终审 `PASS (0 P0 / 0 P1 / 0 P2)`）

```json issue-evidence
{
  "changes": [
    "tools/harness.patch.yml",
    "packages/dsh-deals-butler/package.json",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "tests/client/executive-cockpit-seams.client.test.ts",
    "tests/client/client-module.test.ts",
    "tests/client/session-fusion.client.test.ts",
    "tests/client/v2-session-toolview.client.test.ts",
    "tests/client/v2-seven-gaps-ui.client.test.ts",
    "probes/overlay-dump-smoke.ts",
    "probes/v2-page-e2e.ts",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "notes/implemented/architecture/2026-12-21-executive-shell-cockpit-and-seams.md"
  ],
  "criteria": [
    { "criterion": "1. 独立壳除终端与只读权限锁真实生效", "result": "pass", "evidence": "probes/overlay-dump-smoke.ts exit 0; tests/client/executive-cockpit-seams.client.test.ts (harnessPatch vs bundlePatch); probes/v2-page-e2e.ts (deals-readonly-permission-badge vs shared profile)" },
    { "criterion": "2. 左上 ⊕ 新议题 ｜ ⚡ 与左下可扩展护照（保留 ... 更多）", "result": "pass", "evidence": "tests/client/executive-cockpit-seams.client.test.ts (Seam #1/#3 wide/rail/draft-dot/reconnectAction); probes/v2-page-e2e.ts (Step 10.1 & 10.1b)" },
    { "criterion": "3. Hero 瘦身、分段 + 菜单与 Paste-to-Sandbox 实参透传", "result": "pass", "evidence": "tests/client/executive-cockpit-seams.client.test.ts (real buildHomeSnapshot 3 cards, coldstart zero leak, compactWanLabel carry, useInput draft preserve, EN zero CJK chrome); probes/v2-page-e2e.ts" },
    { "criterion": "4. 右栏三门伴读台、独立壳导览页与 Seam #4", "result": "pass", "evidence": "tests/client/executive-cockpit-seams.client.test.ts (keepMounted, Cordis actx scope, unsolvable/loss bar, unmounted rightbar guard, parseFileAddress round-trip, dataDir base, single/dual tab evidence); probes/v2-page-e2e.ts" },
    { "criterion": "5. 原生 Settings「生意管家」+ Seam #5 + 原生资源/快捷键/右键菜单", "result": "pass", "evidence": "tests/client/executive-cockpit-seams.client.test.ts (30 slots, dockLocalOnlyBadge, resources/triggers/shortcuts/contextMenus teardown); probes/v2-page-e2e.ts (live openSettingsSection -> deals-settings-section)" },
    { "criterion": "6. 门禁与红线", "result": "pass", "evidence": "pnpm check (299/299, verify, gate-negative 16), probe:overlay, probe:harness, probe:page, probe:page:states, probe:v2 all exit 0; git diff presets/deals.patch.yml & cordis.patch.yml empty" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:overlay", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:page:states", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 }
  ],
  "unverified": [
    "真实 DeepSeek OAuth 云端登录全流程",
    "真实远端 LLM 多轮问答与工具调用质量",
    "跨 macOS/Windows 桌面端原生文件夹弹框",
    "真人老板视觉/品味与 13 寸/窄屏实机可用性签收"
  ]
}
```

## 反例走查

- **执行者：** 独立只读非实现者 `Adversarial Verifier`（`8b013b54-e51b-4fe7-8d28-96b485acb0b9`）与 `Adversarial Re-Verifier`（`5261e913-7fd6-4eb3-8589-260d88fba7b8`）
- **命令 / 核查面：** 逐行核查 `cockpit-seams.ts`、`cockpit-dock.ts`、`toolview.ts`、`sandbox-view.ts`、`session-fusion.ts`、`index.ts`、`styles.ts`、`locales.ts`、`tests/client/executive-cockpit-seams.client.test.ts`、`probes/v2-page-e2e.ts`、保护文件 diff 与上游 `@deepseek-ai/dsh@0.3.0-rc.4` 真实源码（`NormalizedBinding`、`PickOutcome`、`sessionFileAddress`、`SettingsRoot`、`InputBar.module.css`、`sidebarRight.require()`）
- **结果：** 终审 `PASS (0 P0 / 0 P1 / 0 P2)`；全部红灯均先写复现再最小修复转绿
- **发现与处置：** 首轮 9 P1 + 8 P2（进位 bug、`collections.items` 字段名、`sessions.scope`、`PickOutcome`、`useInput`、`openSettingsSection`、未挂载 `sidebarRight` 守卫、`buildSessionFileAddress` 编码与穿越防护、`dataDir`、绝对定位弹窗、无解预设与亏损归一化、严格 `normalizeQuoteCalcInput`、默认 `6000` 阈值与演示+滞后、正则扩充、CSS token、`reconnectAction`、`dockLocalOnlyBadge`）及复审 1 P1 + 5 P2（`DealsDossierTab` 去除父目录回退、Hooks 无条件调用、去除 `quote.inputs` 旁路、压力胶囊文案与去 `Math.round`、EN 零 CJK UI chrome、`openSettingsSection` 精确选择器与延迟）均已修净
- **未覆盖：** 真实 DeepSeek OAuth 登录、真实远端 LLM 多轮会话、`.dbt-input-popover` 在 390px 极窄视口与短 Hero 下的肉眼视觉评审及真人老板可用性测试

## 关闭条件

全部 6 项验收标准通过（含先红后绿证据）、`pnpm check` / `pnpm probe:overlay` / `pnpm probe:harness` / `pnpm probe:page` 退出 `0`、独立非实现者完成反例走查且无未解决 P0/P1/P2、`审查：` 行与 `json issue-evidence` 齐备、Seam #1–#5 经核验可供 Issue 02 直接挂载、相关 `docs/` 与 Note 更新完毕并同步归档。
