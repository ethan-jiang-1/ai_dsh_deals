# Agent Note: V12 现实走查整改 — 数据源台账单一真源、e2e 快照契约、Escape/离线/过渡边界

Status: implemented

## Problem

[2026-12-31 真机走查](../../../_backlog/_archived/research/ui-1-0-reality-e2e-audit/README.md) 在 V12 之后对真实 harness 逐页走查，撞出 10 个口子（R-01…R-10），归为 4 条断层：

1. **「数据源真相」有多份**：知识地图 hero 的「外部同步」只读 connector host state，而同页云端列表来自 `snapshot.remoteCache` → `v8-xlsx-mapped` 上写「外部同步 0 处」却列出「已接通的云端业务系统 / CRM 缓存镜像」；「已读资料」同一页是 20 / 19 / 18 三种加法。
2. **旧约束被新拼装绕开**：21 词禁词门在 demo fixture 上绿，一换有 `providerLabel` 的 fixture 就 `CRM` 泄漏；EN 侧栏字形 `Quote` 31px 塞进 15px 座。
3. **交互状态边界不闭合**：页面加载后打开抽屉，第一次 Escape 被关闭按钮的 tooltip 吃掉（要两次）；离线缓存开关刷新即复位、开启后标题还写「1 处在线」；`check:runtime` 的对比度不变量在 `aria-expanded` 的 120ms 过渡中间帧上偶发 1.18。
4. **验证契约漂移**：e2e runner 把 snapshot 的 `sources`（`{read, skipped}`）当数组展开 → `US-V8-11` EN 巡检 V10 起 TypeError，EN 的三段 V12 页面一直没被巡到；`e2e:charters` 是纯结构门。

## Decision

四张 issue 一起落地（[source-ledger](../../../_backlog/_archived/settled_issues/2026-12-31-v12-source-ledger-single-truth.md)、[e2e snapshot](../../../_backlog/_archived/settled_issues/2026-12-31-e2e-snapshot-contract-en-sweep.md)、[escape/offline/transition](../../../_backlog/_archived/settled_issues/2026-12-31-v12-escape-offline-transition-boundaries.md)、[EN glyph](../../../_backlog/_archived/settled_issues/2026-12-31-v12-en-sidebar-glyph.md)）：

1. **`source-ledger.ts` 统一投影**：`deriveSourceLedger(snapshot, connectorState)` 汇总本地表/文档/快照/规则 + `remoteCache` + host-managed/official（按 id 去重），`local.total` 与 `externalCount` 两量。知识地图 hero（`config-hub-view.ts`）、数据助手 topo 徽标（`config-bay-view.ts`）、`connector-intake-view.ts` 的本机计数都改读它。**已读资料 = 8 表 + 10 纪要 + 1 快照 + 1 规则 = 20**；`v8-xlsx-mapped` 上 externalCount 1（与同页云端列表一致）。
2. **禁词门按数据掩码**：`probes/e2e/snapshot-read.ts` 的 `maskSnapshotDataText` 把 snapshot 携带的全部字符串（providerLabel、文件名、doc 友好标题等）先掩掉再判断 chrome 的 21 词；与 CJK oracle 同一思路——数据不是界面文案。`US-V8-14` 转绿。
3. **e2e snapshot reader**：`readSnapshotSources(section)` 只读 `{read, skipped}`，把「把对象当数组」变成显式错误；`US-V8-11` 三步全走。同时给 EN 巡检补上「先展开 `hub-sources-lineage` 的 `<details>` 再读血缘」——V12 把它默认折叠了，旧 runner 的 `innerText` 读到 0。
4. **Escape 属于 dialog**：`handleStackedDialogKeyDown` 不再让 `escapeDismissibles`（tooltip 的 Esc）抢在栈顶 dialog 前；tooltip 仍由自己的 `handleEscapeDismissibleKeyDown` 在没有 dialog 时关。`focusInitialInsideDialog` 结束还会 `dismissEscapeDismissibles()`（清理被初始 focus 带出来的遗留 tooltip）。配套测试改为「dialog Escape 优先」。
5. **离线持久 + 措辞**：`offlineMode` 初值读 `localStorage['deals-butler.offline-cache-mode.v1']`，`setOfflineMode` 写；读失败按 false 回退。离线时「已接入的数据源头」后缀用新 locale `daHubOfflineCountSuffix`（zh「处 · 离线镜像」/ EN `cached offline`）。
6. **过渡审计等待**：`probes/e2e/session.ts` 的 `auditContrast` 先等 `document.getAnimations()` 里 `CSSTransition` 全停（`waitFor` ≤1.2s，超时仍量），不再抓 120ms 中间帧。
7. **EN 侧栏字形用宿主 slot 宽**：宿主 `sessionRow` 的 leading slot 是固定 16px，光把 glyph 的 `width:15px` 改成自适应没有用（被 flex 槽位卡住）。`styles.ts` 用 `span:has([data-testid="deals-row-glyph"]) { width:auto; min-width:16px }` 放开该 slot，glyph 自己 `min-width:15px; width:max-content; padding:0 2px`；实测 EN `Quote` 35/35、`Ask` 23/23，中文仍 15。
8. **没有做**：数据助手默认 tab 的 `dir-office` 试改——11 个既有 client 测试把 MCP 向导当默认工作台，全部红；回退，默认仍 `mcp-system`，留用户拍板（记录在 [EN glyph 卡](../../../_backlog/_archived/settled_issues/2026-12-31-v12-en-sidebar-glyph.md)）。新会话无 sessionId 所以 connector 状态条不显示（R-10）——按设计边界，不立卡不改。

## Alternatives considered

- **两处 sum 各改一下**：最小，但两处独立 sum 就是病因；下次新页又会各算一份。选 helper。
- **改 fixture 的 `CRM 缓存镜像` 避禁词**：掩耳盗铃——真实公司名可能就含 CRM；选数据掩码。
- **把 tooltip 的 Escape 优先级改回去（按旧测试）**：旧测试把「tooltip 先吃 Esc」写成契约；但那是被 focus/指针带出来的被动提示，不是用户打开的层。modal dialog 的 Escape 应该关 dialog。改契约并留注释。
- **给 EN 字形改短标签（Q / ?）**：丢语义；CSS 解决（含宿主 slot 宽 override）更干净。
- **默认 tab 换 Tab1**：试了，11 个既有测试红，说明它不是一处初值。回退，由用户拍板。

## Consequences

- 跨页的「已读 / 外部同步」计数同源同值；`v8-xlsx-mapped` 上 hero 与云端列表一致；21 词门在数据掩码后仍严。
- `US-V8-11`/`US-V8-14` 复绿（12-29 后首次），`US-V8-02` 新增「加载 → 开抽屉 → 单次 Esc」步并绿。`--scenario all` 仍要 `--inspector`（US-V8-10/16 的 charter 设计）且 `US-V8-12-shared` 仍受无模型凭据的「开始使用」模态所阻（12-29 起既有，未在本轮修）。
- 离线选中状态是浏览器本地偏好（reload 保留；不跨浏览器/设备）。
- 对比度 flake：`pnpm check:full` 的 `interaction-invariants` 71.8s 通过；另单跑 `pnpm probe:invariants` 两次通过（loadavg 16–25）。不宣称永不 flake。
- 未验证：真人键盘/视觉签收、真实企业数据、真实 LLM 多轮、`check:full` 之外的安装/打包面。
