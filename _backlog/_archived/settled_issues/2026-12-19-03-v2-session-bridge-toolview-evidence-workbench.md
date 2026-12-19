---
status: 已结
opened: 2026-12-19
---

# V2-03：会话上下文桥、结构化工具账本卡与右侧原文工作台

> 立卡：2026-12-19 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [presentation-meta.ts](../../../packages/dsh-deals-butler/src/tools/presentation-meta.ts)、[toolview.ts](../../../packages/dsh-deals-butler/src/client/toolview.ts)、[session-bridge.ts](../../../packages/dsh-deals-butler/src/client/session-bridge.ts)、[EVIDENCE.md](../../../docs/design/EVIDENCE.md) 与 [会话桥与右栏证据 Note](../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md)

**问题与期望结果：** 即使晨报与报价沙盒已经好看好用，老板想继续追问「为什么这笔要拒接」「怎么跟宁海化工谈」时仍需手动切换会话并重新贴数字，而且会话内 `deals_*` 工具输出仍是纯文本长块，缺乏可点击证据芯片与右侧全文高亮联动。期望通过 DSH 0.3.0-rc.4 原生 `ctx.uiWorkspace.startSession`、`tool.call.toolview` 与 `ctx.sidebarRight` 打通「晨报/沙盒 → `deals` 只读会话 → 工具账本卡 → 同屏原文核对」完整闭环。
**当前情况：** 执行顺序 `03 / 04`（见 [V2 总计划](2026-12-19-00-v2-boss-harness-plan.md)），依赖 [V2-02](2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md)。交互原型已在 [prototype-v2](../research/boss-first-minute/prototype-v2/README.md) 模拟草稿保护、工具卡与原文联动，但尚未在真实 DSH 0.3.0-rc.4 会话运行时挂载。
**未决问题（已于 2026-12-19 拍板授权）：**
1. 用户已授权在 `deals_overview` / `deals_health` / `deals_quote` 上新增有界 **`output.presentationMeta(args, value)`**（`{ schemaVersion: 1, kind, asOf, quarter, dataDir, evidenceRouteCompatible, headline, confidence, rows <= 8, evidenceChips <= 12 }`，摘录截断 `<= 160` 字符，保持 `output.render` 模型可见文本逐字纯净）。
2. 用户已授权扩展 [bundle package.json](../../../packages/dsh-deals-butler/package.json) 的 `dsh.client.inject`（新增 `@deepseek-ai/dsh-client-ui-theme`、`@deepseek-ai/dsh-client-ui-workspace`、`@deepseek-ai/dsh-client-ui-tool`、`@deepseek-ai/dsh-client-ui-sidebar-right`）。不改 `presets/deals.patch.yml`。
3. 已查本机 DSH `0.3.0-rc.4` 源码确认：`sidebarRight.openContent` 避免 `openTab` 刷新后丢参数；Host `/deals-butler/snapshot` 须返回 `workspaceBinding: { dataDir, sharedViaEnv, expectedWorkspaceDir }` 解决默认 `pnpm start` 落到 `default-workspace` 的错配。
**下一步：** 待 `02` 完成后先写红灯测试 `tests/tools/toolview-contract.contract.test.ts` 与 `tests/client/v2-session-toolview.client.test.ts`，再实施并跑通隔离探针。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [单一公司数据目录](../../../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)：首页与会话工具可能因 Host/preset `dataDir` 未镜像而读到不同账本；本卡的会话桥必须校验一致性，禁止「首页看 A 账本、会话答 B 账本」。
  - [证据原文按 ID 从只读 Host 路由提供](../../../notes/implemented/architecture/2026-12-17-evidence-open-by-route.md)：此前工具输出不附 `evidenceId`；本卡在授权下复用同一个 owner helper 生成 `evidenceId` 供 `tool.call.toolview` 调 `/deals-butler/evidence`，不扩为通用文件 API。
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：`tool.call.toolview` 直接读取结构化结果字段，绝不正则 scrape 模型文字输出。
- **DSH 0.3.0-rc.4 已核实关键事实：**
  - **工具 UI 数据通路：** Built-in Web Client 不消费 Host `presentCall`/`presentResult`，也不会收到 `execute()` 的规范返回值；唯一持久进入 Client 的结构化通道是 **`output.presentationMeta(args, value)` → `tool/result` 的 `result.meta` → `ToolResultNode.meta`**（`ToolCallOwnerProps` 按 `phase: 'preparing' | 'start' | 'result'` 下发）。`output.render` 严禁混入 UI 格式化内容；定制 `tool.call.toolview` 对未知 `schemaVersion` 或缺失字段必须安全降级为通用行。
  - **右侧栏证据 tab：** 内置 `openResource('dsh-resource://file/...')` 受 Session 工作区授权限制，不能直接渲染 `/deals-butler/evidence`；会话内原文工作台须通过 `ctx.sidebarRightTabs.register({ id, kind, title, ... })` + `ctx.slots.inject('sidebar.right.pane.tab', ...)` 注册自定义 tab 类型，再在挂载 Session 内经 `ctx.sidebarRight.openContent` / `openTab` 打开。无 on-screen Session 时 `ctx.sidebarRight` 抛 `no session surface is mounted`（根 `main` 面板仍沿用 `02` 停靠工作台）。
  - **`startSession` 边界：** `ctx.uiWorkspace.startSession` 返回 `void`，只预填草稿不自动发送；root 面板通过标准 prop `useWorkspaces` 读取工作区路径，传 `agentPreset: 'deals'` 跳过其他 preset 的空白会话。

### 执行输入与研究定位（防上下文丢失）

| 类别 | 链接与定位 |
|---|---|
| 研究与蓝图 | [蓝图 §三 DSH 原生机制](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§3.2 #2–#3 会话桥与 toolview 拍板](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) · [§四 第四轮草稿与工具卡实录](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第四轮深度自审捕获与修复实录逐行审查发现-11-项问题全部闭环) · [DSH UI 能力调研 §2/§3/§4/§7](../research/ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md#2-会话跳转与-preset-选择) |
| 原型参考与断言 | [prototype-v2/cross-links.ts](../research/boss-first-minute/prototype-v2/cross-links.ts)（`buildSessionScenarios`） · [prototype-v2/app.ts](../research/boss-first-minute/prototype-v2/app.ts)（草稿保护、工具卡、原文联动与周报节奏预览） · [prototype-v2/check/red-team-e2e.ts](../research/boss-first-minute/prototype-v2/check/red-team-e2e.ts)（第 4–5 段断言） · [避坑表](../research/boss-first-minute/prototype-v2/README.md#迁入正式插件对照与避坑表0104-执行必读) |
| 视觉目标截图（3 张） | [v2-session-draft-guard.png](../research/boss-first-minute/prototype-v2/screenshots/v2-session-draft-guard.png) · [v2-session-toolcard.png](../research/boss-first-minute/prototype-v2/screenshots/v2-session-toolcard.png) · [v2-rhythm.png](../research/boss-first-minute/prototype-v2/screenshots/v2-rhythm.png) |
| 仓内源码与 DSH 0.3.0-rc.4 文档 | [src/tools/tooling.ts](../../../packages/dsh-deals-butler/src/tools/tooling.ts) · [src/tools/render.ts](../../../packages/dsh-deals-butler/src/tools/render.ts) · [src/engine/home.ts](../../../packages/dsh-deals-butler/src/engine/home.ts)（`evidenceIdOf`） · [src/host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts) · [bundle package.json](../../../packages/dsh-deals-butler/package.json) · [tools/harness.patch.yml](../../../tools/harness.patch.yml) · [tests/tools/tooling.test.ts](../../../tests/tools/tooling.test.ts) · [probes/harness-smoke.ts](../../../probes/harness-smoke.ts)；开工前加载 `dsh-doc` 复核 `docs/cookbook/adding-a-tool.zh.md`、`docs/subsystems/sidebar-right.zh.md` 与 `dsh-client-ui-{workspace,tool,sidebar-right}` README |

## 方案与取舍

1. **带上下文直达 `deals` 会话（`ctx.uiWorkspace.startSession`）：**
   - 从晨报 3 条警报卡与报价沙盒携带结构化摘要跳转 `agentPreset: 'deals'`（root 面板通过标准 prop `useWorkspaces` 读取工作区路径；注意 `startSession` 返回 `void` 且只预填草稿不自动发送）；
   - **`DEALS_DATA_DIR` / `workspaceId` 一致性守卫：** 跳转前对比面板快照 `dataDir` 与目标会话解析目录；若不一致则阻断跳转并明示两个目录来源差异，绝不静默带进错误账本；
   - **非破坏性草稿保护：** 复用官方 `whenDraftExists` 提供「替换 / 追加到末尾 / 保留」三选一，追加发送时完整保留原草稿换行；沙盒存在脏输入时按钮禁用，禁止把过期旧参数带入会话。
2. **持久化 `presentationMeta` 契约 + `tool.call.toolview` 账本卡：**
   - 从 `src/engine/home.ts` 抽出唯一共享 `evidenceIdOf` owner helper（放入共享引擎模块），供 `home.ts` 与工具 `output.presentationMeta(args, value)` 共用；
   - `deals_overview`、`deals_health`、`deals_quote` 在保持 `output.render` 模型可见文本纯净不变的前提下，通过 `output.presentationMeta(args, value)` 向持久化 `result.meta` 投影有界 `{ schemaVersion: 1, ... }` + `evidenceId`；
   - 注册定制 `tool.call.toolview`（接收 `ToolCallOwnerProps`：`phase: 'preparing' | 'start' | 'result'`，在 `phase === 'result'` 消费 `block.meta`）渲染紧凑业务账本卡（自然百分比格式、`nowrap` 标签防孤字折行、可点击 `evidenceId` 芯片）；遇未知 `schemaVersion` / 缺字段 / 错误态安全降级为通用只读摘要，零崩溃、零正则 scrape。
3. **会话级 `ctx.sidebarRight` 自定义证据 tab：**
   - 注册自定义 tab 类型（`ctx.sidebarRightTabs.register({ id, kind, title, ... })` + `ctx.slots.inject('sidebar.right.pane.tab', ...)`，key 为该 `id`）；在 `deals` 会话内点击 `evidenceId` 芯片时经 `ctx.sidebarRight.openContent(kind, content, options)` 或 `ctx.sidebarRight.openTab(kind, { params })` 打开，内部只按 `evidenceId` 调 owner-only `/deals-butler/evidence` 渲染全文 `<mark>` 高亮、SHA-256 与定位；遇 `EVIDENCE_NOT_FOUND` 诚实提示并保留摘录与定位；
   - 根 `main` 面板仍使用 `02` 的停靠原文工作台，不强制要求打开 session。
4. **周报节奏只读预览入口（承接原型 `rhythm` 视图）：**
   - 在 `deals` 面板内提供只读「周报节奏」预览卡片（周一/周三 08:30、周五 16:30 预览 + 说明「仅本机 Host 在线时触发」；注：[tools/harness.patch.yml](../../../tools/harness.patch.yml) 已隐藏通用 `ui-schedule`），按钮仅通过 `startSession` 预填 `deals-weekly` 提醒草稿，**绝不自动创建** `schedule` 任务。
5. **不采用方案：** 不依赖 `execute()` 规范返回值或 Host `presentResult` 传递 UI 数据（DSH 0.3.0-rc.4 Web Client 不接收）；不拿 `openResource('dsh-resource://file/...')` 充当 `/deals-butler/evidence` 通道（工作区文件授权模型不同）；不用正则从自然语言工具文本反抠数字或证据 ID（极易漂移且违背单 owner 原则）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 公共工具增加 `output.presentationMeta`（持久化 `result.meta` 含 `schemaVersion: 1` 与 `evidenceId`，须先获授权；不污染 `output.render`），同步 [EVIDENCE.md](../../../docs/design/EVIDENCE.md)、[ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)、[OPERATIONS.md](../../../docs/operations/OPERATIONS.md) 工具表与 `CONTRACT-TEST-MAP.md` 指纹。 |
| 状态 | 覆盖：目标目录一致/不一致阻断、无草稿/有草稿（替换/追加/保留）、沙盒脏输入禁跳、`toolview` 准备/执行/完成/`schemaVersion` 未知/字段缺失/工具报错、`evidenceId` 命中/`EVIDENCE_NOT_FOUND`、周报节奏只读预览不建任务；由 `tests/tools/`、`tests/client/` 与隔离 harness 探针验证。 |
| 边界 | 长文本换行（`pre-wrap`）、标签零孤字折行、自然百分比（不裸露 raw `bps`）、多证据切换、`Escape` 焦点恢复与 `EVIDENCE_NOT_FOUND` 不白屏。 |
| 多出口 | `evidenceId` 由从 `src/engine/home.ts` 抽出的唯一 `evidenceIdOf` owner helper 生成，补跨出口等价断言（`home.ts` 快照 ID === `deals_*` `presentationMeta` / `result.meta` ID，均能被 `/deals-butler/evidence` 解析或给出一致错误）。 |
| 信任边界 | 不新增路径参数或通用文件读取 API；`sidebarRight` 自定义 tab 仍只按 `evidenceId` 调 owner-only `/deals-butler/evidence`；提示文本只作草稿数据传递，严禁触发任何写/发/`schedule` 动作。 |
| 漂移 | 同步 `tests/tools/tooling.test.ts` 精确工具契约、相关 `SKILL.md`、Agent Note、`VERIFICATION.md` 与 `CONTRACT-TEST-MAP.md`。 |

## 验收标准

1. **授权与 API 核实：** `output.presentationMeta` 公共行为变更获明确授权，`dsh.client.inject` 扩张（候选 `@deepseek-ai/dsh-client-ui-workspace`、`@deepseek-ai/dsh-client-ui-tool`、`@deepseek-ai/dsh-client-ui-sidebar-right`）对照运行版本 DSH 0.3.0-rc.4 源码/文档核实；未获单独授权不改 `presets/deals.patch.yml`。
2. **目录一致性、草稿保护与节奏预览：** `tests/client/` 与隔离 harness 证明 `dataDir` 不一致时阻断跳转并给出清晰提示；`whenDraftExists` 替换/追加/保留三路径均不静默覆盖草稿；脏输入禁止跳转；周报节奏只读预览页仅预填 `deals-weekly` 草稿，绝不自动创建 `schedule`。
3. **持久化 `presentationMeta` 契约与等价断言：** `tests/tools/tooling.test.ts` 与新 `tests/tools/toolview-contract.contract.test.ts` 证明 `deals_overview`/`deals_health`/`deals_quote` 的 `output.presentationMeta(args, value)` 产出有界 `{ schemaVersion: 1, ... }` 且与 `home.ts` 共享同一 `evidenceIdOf`（ID 逐条一致）；`output.render` 原有模型可见文本零污染、回归全绿。
4. **`tool.call.toolview` 与 `sidebarRight` 自定义 tab 降级安全：** `tests/client/` 验证正常消费 `block.meta` 渲染账本卡、未知 `schemaVersion`/缺字段/工具错误安全降级为通用摘要、点击芯片经自定义 `sidebarRightTabs` tab 请求 `/deals-butler/evidence`（命中高亮 / `EVIDENCE_NOT_FOUND` 保留摘录）。
5. **隔离三面取证与边界诚实：** `pnpm check`、`pnpm probe:harness`、`pnpm probe:page` 与新增会话桥/toolview 隔离探针退出 0；若无真实 LLM key，真实模型会话响应行为必须列为 `unverified` / `human-pending`（不拿 mock 代替）。

## 落地记录

**开工：** 2026-12-19。**红：** 新建 `tests/tools/toolview-contract.contract.test.ts` 与 `tests/client/v2-session-toolview.client.test.ts` 跑 `node --test` → exit 1（0 pass / 4 fail）。

**变更：** 下沉 `EVIDENCE_ID_PATTERN`/`evidenceIdOf`/`decorateEvidenceIds` 至 `src/engine/evidence.ts`；新增 `src/tools/presentation-meta.ts` 并挂载到 `deals_overview`/`deals_health`/`deals_quote`（`output.render` 未改）；`/deals-butler/snapshot` 增量返回 `workspaceBinding`；更新 `package.json` `dsh.client.inject`；新增 `src/client/toolview.ts`（`tool.call.toolview` × 3 + `sidebarRight.openContent` 证据 tab）与 `src/client/session-bridge.ts`（`launchDealsSession`、`keep`/`append`/`replace` 草稿策略与只读 `周报节奏` 视图）；同步更新 `client-module.test.ts`、`v2-page-e2e.ts`、Agent Note、`ARCHITECTURE.md`、`EVIDENCE.md`、`OPERATIONS.md`、`CONTRACT-TEST-MAP.md`。

**逐条验收：**

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 1 授权与 API 核实 | pass | 对照 DSH `0.3.0-rc.4` 源码确认 `uiWorkspace.startSession(wsId, { agentPreset, prompt, whenDraftExists })`、`block.meta` 与 `openContent`；未改 `presets/deals.patch.yml` |
| 2 目录一致性、草稿保护与节奏预览 | pass | `v2-session-toolview.client.test.ts` 阻断 `WORKSPACE_MISMATCH`/空绑定/`create()` 返回 `null`；`probe:v2` 实填 `[data-composer-input]` |
| 3 持久化 `presentationMeta` 与等价断言 | pass | `toolview-contract.contract.test.ts` 验 `schemaVersion: 1`、`rows<=8`、`chips<=12`、`excerpt<=160`、同源 `evidenceIdOf`、`output.render` 纯净 |
| 4 `tool.call.toolview` 与 `sidebarRight` 降级 | pass | `schemaVersion: 99`/`isError`/缺 `meta`/`evidenceRouteCompatible: false`/`params === undefined` 全安全降级 |
| 5 隔离三面取证与边界诚实 | pass | `pnpm check`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:v2` 全 exit 0；真实 LLM 回合单列 `unverified` |

审查：通过 — 独立子代理 Adversarial Verifier（`ca062136-51e2-4f43-a017-56a9ba1e0bf4`，2026-12-19）；捕获空 `expectedWorkspaceDir` 误匹配 `/`、`workspaces.create()` 返回 `null` 崩溃与 prompt 浮点格式化；随后 `pnpm check:full` 的 `probe:v2` 进一步实测捕获 DSH `0.3.0-rc.4` `WorkspaceView` 字段名为 `workspaceId`（而非 `id`），均已修复并复跑全绿。

**未验证边界：** 无真实 LLM API Key，真实多轮模型会话下的 `tool.call.toolview` 渲染与 `sidebarRight.openContent` 实机交互未实跑。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/evidence.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/package.json",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/session-bridge.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/tools/toolview-contract.contract.test.ts",
    "tests/client/v2-session-toolview.client.test.ts",
    "tests/client/client-module.test.ts",
    "notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md",
    "probes/v2-page-e2e.ts"
  ],
  "criteria": [
    { "criterion": "授权与 API 核实", "result": "pass", "evidence": "DSH 0.3.0-rc.4 源码核实，presets/deals.patch.yml 未修改" },
    { "criterion": "目录一致性、草稿保护与节奏预览", "result": "pass", "evidence": "v2-session-toolview.client.test.ts + probe:v2 实填 composer 草稿" },
    { "criterion": "持久化 presentationMeta 与等价断言", "result": "pass", "evidence": "toolview-contract.contract.test.ts exit 0" },
    { "criterion": "tool.call.toolview 与 sidebarRight 降级", "result": "pass", "evidence": "v2-session-toolview.client.test.ts 覆盖 schemaVersion:99/isError/compat:false" },
    { "criterion": "隔离三面取证与边界诚实", "result": "pass", "evidence": "pnpm check + probe:harness + probe:page + probe:v2 exit 0" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 }
  ],
  "unverified": [
    "真实 LLM 多轮会话下的 tool.call.toolview 与 sidebarRight.openContent 实机交互（无 API key）",
    "真实用户会话内手动创建 schedule 任务"
  ]
}
```

## 反例走查

**执行者：** 独立子代理 Adversarial Verifier（`ca062136-51e2-4f43-a017-56a9ba1e0bf4`，非实现者）；日期 2026-12-19。

**命令与试过的输入/状态：** 构造 `binding: null` 配根路径 `/` 工作区、`workspaces.create()` 返回 `null`、`schemaVersion: 99`、`block.isError: true`、`evidenceRouteCompatible: false`、`navigation.params: undefined`、404 `EVIDENCE_NOT_FOUND`、脏输入禁用交接按钮。

**结果：** 捕获 1 个 P1（空 `expectedWorkspaceDir` 误匹配 `/` 及 `create()` 返回 `null` 抛 `TypeError`）与 1 个 P2（`buildQuoteHandoffPrompt` 浮点格式化），已全部先红后绿修复。

**发现：** 无未解决的 P0/P1/P2；确认未调用 `openTab` 且不自动创建 `schedule`。

**未覆盖：** 无真实 LLM key，未跑完整多轮 AI 对话工具卡点击流。

## 关闭条件

全部验收标准通过，`pnpm check` 与对应隔离探针退出 0，合同/文档/Agent Note 同步，非实现者反例走查与审查完成（无真实 LLM key 时如实标未验证），`去向` 换为 live Markdown 链接并与归档同变更。
