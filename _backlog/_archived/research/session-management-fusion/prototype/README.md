# 新会话融合与突破性会话管理 · 可交互 UI/UX 研究原型

> 从 [研究题名页](../README.md)、[主研究文档](../2026-12-20-session-management-fusion.md) 或 [00 会话融合总计划](../../../settled_issues/2026-12-20-00-session-fusion-plan.md) 进入。本原型为**单文件离线研究原型**（零外部请求、严格 CSP），直接消费仓库真实演示工作区 `deals-workspace/生意管家` 的 `buildHomeSnapshot` / `readOriginalEvidence`（56 份已验证原件）与零依赖真实报价引擎 `packages/dsh-deals-butler/src/engine/quote-core.ts`，**无手抄假数字、无影子算术**。

## 打开方式

直接用浏览器打开单文件：[session-fusion-prototype.html](session-fusion-prototype.html)

## 推荐的 3 分钟 Review 路线

1. **体验默认「Phase 2 · 活议题工作台」的发起台（新会话）**：默认按事聚合零重复行（待处理筛选胶囊 + 卷宗头标直接显示 `待拍板` / `未读` / `底表变`），`待发便签` 无缝贴合输入卡底缘。点击 **「试贴一段压价微信」** 实时触发 `quote-core.ts` BigInt **即时试算预览**（`原 8.86%(不能接) → 935万/3年/150天：14.18%(有条件接) · ⚠ 历史1,600人天 5.78%`）；点击 **「📎 附纪要」** 挂载沟通纪要筹码并发送进入工具卡；点击证据芯片打开右侧原文高亮，按 `Escape` 关闭并恢复焦点。
2. **体验会话内交互式拍板与「本单账本」**：切到 **江北机场压价到 880 万怎么谈**，在琥珀色 `待拍板` 卡片中直接点选 **「先守 920 万底线价，不降质保」**，观察侧栏徽标清除、执行清单生成，并同步写入右侧 **「本单账本」** 4 格实时指标与 `已拍板要点`。
3. **切到「12-20 底表更新」并点「按新账本续问对比」**：观察江北机场 12-17 旧消息原样保留不篡改，新回复内嵌真实 `quote-core.ts` 精确算出的 **Delta 对比条**（`880 万 → 925 万`、`180天 → 150天`、`8.86% → 13.31%`、`不能接 → 有条件接 · 已过底线`）。
4. **点「本周三问」首页**：查看顶部轻量活跃汇总条（`活跃 N 条议题 · M 条待拍板 · K 条未读 · 直达待拍板 →`）与卡片关联会话徽标；点击追问弹出 **对象级智能路由浮层**（未发草稿自动泊车保护提示）。
5. **切到「3个月压力 (44条)」+「DSH Slot 透视」+「现状痛点对照」**：在搜索框输入 **`垫资`** 命中历史正文摘录；切到 **「Phase 1 · 原生增强」** 开启 **「DSH Slot 透视」** 核对零遮挡的真实 DSH `0.3.0-rc.4` 槽位；切到 **「现状痛点对照」** 查看 `标准编程页` 与本周三问子页暴露 `draftMode: keep/append/replace` 的工程痛点。

## 迁入正式插件对照与避坑表（01–04 执行必读）

> 离线原型为了单文件零依赖评审，采用了少量不可原样照搬的展示捷径。正式迁入 `packages/dsh-deals-butler/` 与 `tools/harness.patch.yml` 时，执行 Agent 必须按本表严格区分「复用」与「严禁照搬」：

| 原型文件 | 对应卡 | 可复用 / 借鉴 | 严禁照搬与必改点 |
|---|---|---|---|
| [sessions-model.ts](sessions-model.ts) | [02](../../../settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) · [03](../../../settled_issues/2026-12-20-03-smart-router-bidirectional-links-and-drift.md) · [04](../../../settled_issues/2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | 纯 BigInt `parseWanToCents`、泛化后的 Paste-to-Anchor 关键词匹配、复用 `quote-core.ts` 的 `previewPastedQuote`、`isSessionDrifted` 判定、有界 `compareRows` 对比结构 | **严禁照搬** `buildSimulatedReply` 假回复路由器、演示场景造假数据（`createScenarioSessions`）、以及硬编码演示 ID（`BJ-2026-1201`、`OPP-1102`、`HT-2026-047`、`OPP-1105`、`OPP-1107`）；正式环境必须 100% 消费 `/deals-butler/snapshot` 与真实 LLM/工具会话 |
| [styles.ts](styles.ts) | [01](../../../settled_issues/2026-12-20-01-session-shell-defaults-and-search.md) · [02](../../../settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) · [04](../../../settled_issues/2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | 无缝附着 `.draft-tray-attached`、`.preflight-pill`、`.delta-strip`、悬停浮层 `.row-acts`（收回 ~58px 标题宽度）、`40px` 单行可滚动移动端顶栏布局思路 | **严禁照搬** `:root` / `html[data-theme]` 宿主变量覆写表、`.review-bar` 样式与 `data-slot-xray` 透视规则；正式插件必须直接消费 DSH 原生 `--dsw-alias-*` token 与宿主主题 |
| [app.ts](app.ts) | [02](../../../settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) · [03](../../../settled_issues/2026-12-20-03-smart-router-bidirectional-links-and-drift.md) · [04](../../../settled_issues/2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | `Draft Tray` 泊车保护交互、Paste-to-Anchor 不丢焦点局部刷新、对象级路由浮层文案、2 秒摘要卡（含点击/键盘信息入口）与 `Escape` 焦点恢复 | **严禁照搬**假 `<aside class="sidebar">`（真实左侧栏由 DSH `dsh-client-ui-sidebar` 托管）、顶部 `.review-bar` 评审切换条、以及 `root.replaceChildren()` 命令式 DOM 渲染（正式插件必须使用 React `React.createElement`） |
| [extract-snapshot.ts](extract-snapshot.ts) · [build.ts](build.ts) | [02](../../../settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) · [03](../../../settled_issues/2026-12-20-03-smart-router-bidirectional-links-and-drift.md) | TS API 将零依赖 `quote-core.ts` 打包进客户端经典脚本的思路（与仓内现行 `tools/build-plugin.ts` 一致） | **严禁把**静态 `generated-data.ts` 演示快照打包进正式插件；正式客户端永远只通过 owner-only `/deals-butler/snapshot` 与 `/deals-butler/evidence` 读取实时数据 |
| [check/e2e.ts](check/e2e.ts) | [01](../../../settled_issues/2026-12-20-01-session-shell-defaults-and-search.md) · [02](../../../settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) · [03](../../../settled_issues/2026-12-20-03-smart-router-bidirectional-links-and-drift.md) · [04](../../../settled_issues/2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | 零重复行 ID、即时试算等价、历史消息不可变、窄栏搜索聚焦、`Escape` 焦点恢复与 `<= 48px` 移动端几何断言思路 | **严禁把**依赖本机 Chrome 与 `file://` 原型 HTML 的脚本放进 keyless `tests/`（`pnpm check`）；真实浏览器探针必须归入 `probes/`（`pnpm probe:page` / `probes/v2-page-e2e.ts`） |

## 源文件与重建 / 验证命令

- [extract-snapshot.ts](extract-snapshot.ts) → 生成 [generated-data.ts](generated-data.ts)（56 份已验证原件）
- [sessions-model.ts](sessions-model.ts) — 4 套场景数据集、`pendingAsk` 拍板项、Paste-to-Anchor + `previewPastedQuote` 即时试算、`buildDriftComparisonReply` 新旧对比与全文检索（全部复用真实 `quote-core.ts`）
- [styles.ts](styles.ts) — 浅/深双主题设计系统（变量对齐 DSH `--dsw-alias-*`）、无缝 Draft Tray、Delta 条、悬停操作浮层、Slot 透视与 40px 移动端单行评审条
- [app.ts](app.ts) — 三架构态 × 四数据态交互视图
- [build.ts](build.ts) — 一键提取 + 编译真实 `quote-core.ts` + 打包单文件 HTML（390,233 字节，严格 CSP）
- [check/e2e.ts](check/e2e.ts) — 真实 headless Chrome CDP 键鼠验证（含零重复行、即时试算、附件传递、拍板落账本、Delta 精确数值、移动端评审条高度 `<= 48px`）与 10 张高分辨率截图

```sh
node _backlog/research/session-management-fusion/prototype/build.ts
node _backlog/research/session-management-fusion/prototype/check/e2e.ts
```

## 截图证据

位于 [screenshots/](screenshots/)（共 10 张）：
- [01-launcher-phase2-light.png](screenshots/01-launcher-phase2-light.png)
- [02-paste-to-anchor-light.png](screenshots/02-paste-to-anchor-light.png)
- [03-active-session-evidence.png](screenshots/03-active-session-evidence.png)
- [04-drift-banner-12-20.png](screenshots/04-drift-banner-12-20.png)
- [05-brief-smart-router.png](screenshots/05-brief-smart-router.png)
- [06-scale-3months-search.png](screenshots/06-scale-3months-search.png)
- [07-phase1-slot-xray.png](screenshots/07-phase1-slot-xray.png)
- [08-current-pain-contrast.png](screenshots/08-current-pain-contrast.png)
- [09-dark-theme-rail.png](screenshots/09-dark-theme-rail.png)
- [10-mobile-390.png](screenshots/10-mobile-390.png)

## 边界声明

- 仅用于设计评审与交互推敲，不是正式 DSH 插件代码落地；未改动 `packages/`、`presets/*.patch.yml`、`docs/`、`checks/`、`tests/`、`tools/` 或任何 DSH profile。
- 会话回复为本地确定性规则与真实 `quote-core.ts` 计算驱动，未连接远端 LLM 或外部企业邮箱/ERP/IM 账号。
