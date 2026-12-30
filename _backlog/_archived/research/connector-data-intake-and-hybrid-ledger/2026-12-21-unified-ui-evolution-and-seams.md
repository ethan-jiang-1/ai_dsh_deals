---
topic: connector-data-intake-and-hybrid-ledger
intent: 统一 V4 外壳指挥舱与连接器混合账本两份研究的 8 处矛盾，固化 5 条预留接缝契约、上游缺口编号与 2 张顺序 Issue 卡的边界
---

# 统一界面演进与 5 条预留接缝契约（Issue 01 → Issue 02）

> 本文档是 [V4 外壳与工作台研究](../../../_archived/research/executive-shell-and-workbench-ux/README.md) 与 [连接器接入与混合账本研究](README.md) 之间的**唯一跨研究裁决正本**。
> 2026-12-21 用户已按推荐 **A** 确认三项收口决策：① 左下保留 `... 更多`（保住 DeepSeek OAuth 云登录），在其正上方官方 `sidebar.footer.action` 放置可扩展「信任与数据源护照」；② Issue 02 首家真实试点优先打通 **Tier 1：腾讯文档（Hosted MCP OAuth）+ 1 个只读 CRM/财务 MCP**；③ 阶段 0 只统一两份研究并立出 2 张有序 `待落地` Issue 卡，保留现有两份离线 HTML 原型，不另合总原型。

---

## 一、8 处跨研究矛盾的唯一正式裁决

两份研究按时间先后完成（V4 外壳在先，连接器在后）。以下 8 处差异自 2026-12-21 起以本表为准，两份主文档中的冲突旧表述均已同步清理或注明已被取代：

| # | 冲突面 | 原研究 1（V4 外壳） | 原研究 2（连接器） | 唯一正式裁决（2026-12-21 定稿） |
|---|---|---|---|---|
| **1** | 左侧导航是否增设「数据连接器」一级项 | 无；保持安静侧栏 | 研究 2 内部冲突：§二/§五/§七.2 写「左侧一等阵地」，§九–§十一 已取消 | **不加**。以 §九–§十一 为准：左侧导航保持极简安静，由左下状态舱、输入框 `+` 菜单与 Settings 入口自然导流 |
| **2** | 左上绿框 1（`sidebar.session.action`） | 一体分体胶囊 **`⊕ 新议题 ｜ ⚡`**（4 组意图 + Draft Tray 蓝微点） | 原型简化为普通 `+ 新议题`，丢失 `⚡` 速启舱 | **保留 `⊕ 新议题 ｜ ⚡`**。Issue 01 交付，Issue 02 零结构改动继承（Seam #3） |
| **3** | 左下绿框 2（`sidebar.footer.action`）与 `... 更多` | 单源本地护照（演示/实时点、滞后灯、悬停 `↻`、2×2 本地覆盖与 3 底线格） | 多源摘要 `已连 N 处资料 · 只读保护中` + 独立 `⚙` + 多源列表 + 去第 2/3 层入口 | **统一为基于 `LedgerSourceSummary[]` 的可扩展「信任与数据源护照」**；正下方**保留 `... 更多`**（用户拍板 A，保 DeepSeek OAuth 登录）。Issue 01 渲染单本地源态，Issue 02 原位生长为多源态（Seam #1） |
| **4** | 中央画布 DSH 真实页面归属 | 明确区分 `本周三问`（`main` 面板，完整大盘）与空白 `deals` 会话 Hero（单行脉搏 + 3 张大数字卡 + 输入框） | 原型把 4-KPI 栏与 3 卡、输入框揉在同一屏「驾驶舱」 | **按 DSH 真结构归位**：`本周三问` 面板承接完整 4-KPI + 三问大盘；空白 `deals` 会话 Hero 承接单行脉搏 + 3 张大号 `tabular-nums` 零截断决策卡（`8.86%` / `900 万` / `75 万`）+ 按需 1 句人话单位确认 + 输入框 |
| **5** | 输入框底部 `+` 菜单与权限标 | 原生 `ui-input-trigger` + `ui-commands`（`/` 命令、`@` 对象）+ `🔒 只读保护` + `伴读台` | 只放 WorkBuddy 式「这次查哪些资料」开关，丢掉 `/`、`@` 与 `伴读台` | **同一个 `+` 菜单分段生长**：`[dataSourcesSection?, commandsSection, anchorsSection]`。Issue 01 落命令/对象/只读锁/伴读台；Issue 02 在同一菜单顶部插入「本次查哪些资料」会话级开关与 `接入更多资料来源 →`（离线态保留并灰化云端源），不动其余控件（Seam #2） |
| **6** | 右栏伴读工作台 vs「看原文」抽屉 | 三门伴读工作台：`deals-dossier` / `deals-sandbox` / `files` + `deals-evidence` | 轻量「看原文」抽屉（含 `会议原文 ｜ 口径对比` 双页签），缺试算台与台账 | **纯增量挂载**：Issue 01 交付三门工作台与 `deals-evidence`；Issue 02 给 `deals-evidence` 点亮远端来源头、外部非信任提醒与 `口径对比` 第二页签，给 `deals-dossier` 点亮待核实重授权入口（Seam #4） |
| **7** | Settings 页 vs 第 2 层「常用接入」vs 第 3 层「双视角配置舱」 | 在原生 Settings 弹窗注册 `settings.section`「生意管家」（规则预览/导出、目录核对、只读守卫） | 新增第 2 层「常用资料接入」与第 3 层「双视角配置舱（AI 代配顾问 × 高级控制台）」，未对齐 Settings | **职责唯一，绝不双头并立**：原生 `settings.section`「生意管家」主责经营规则/底线、本地目录与常规偏好，内嵌 `dataSourcesEntrySlot` 入口卡；Issue 02 注册独立轻视图承接第 2 层「常用资料接入」与第 3 层「双视角配置舱」，所有数据来源入口统一指向该视图（Seam #5） |
| **8** | 阶段路线与待拍板清单 | §6.1 `Wave 1–3` + §七 5 项待拍板 | §七.1 `Phase A–C` + §七.2 5 项待拍板（部分与 §九–§十一 冲突） | **合并为唯一 2-Issue 顺序交付序列**：[Issue 01](../../../_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)（已结）→ [Issue 02](../../../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)；全部已确认决策固化进本契约 |

---

## 二、5 条预留接缝契约（Issue 01 留口 → Issue 02 纯增量生长）

**硬性原则**：Issue 02 只能往以下 5 条接缝里填入数据或扩展组件，**不得推倒重画或删除** Issue 01 已验收的外壳结构、快捷键、分屏能力与视觉层级。

| 接缝编号 | DSH 宿主位置 / 组件 | Issue 01 交付形态（单源完整可用） | Issue 02 纯增量挂载形态（多源 + 双视角） | 严禁返工边界 |
|---|---|---|---|---|
| **Seam #1** | `sidebar.footer.action`（「信任与数据源护照」，正下方保留 `... 更多`） | 数据模型按 `LedgerSourceSummary[]` 数组定义；渲染 1 项本地目录源（蓝点区分演示/实时、L1 滞后琥珀灯、悬停 `↻` 快刷、2×2 本地覆盖格、3 底线阈值格、`打开生意管家设置`） | 无需改外框组件，直接把数组扩展为多源列表：标题平滑切换为 `已连 N 处资料 · 只读保护中` + 右侧低调 `⚙` + `管理常用资料来源 →` + `进入高级配置舱 →` | 不删 `... 更多`；不改 `position: fixed` 向右弹出测量几何与 56px 窄轨静默图标态；**绝不在老板层显示 `放行/写拦`、`MCP`、`BigInt`、`血缘`** |
| **Seam #2** | 空白会话 Hero（`inlinePromptSlot`、决策卡扩展字段）与输入框分段 `+` 菜单 | Hero 预留 `inlinePromptSlot`（默认不占高，返回 `null`）；决策卡 props 预留可选 `{ cacheTag?, conflictNote?, reconnectAction? }`；`+` 菜单结构固定为 `[dataSourcesSection?, commandsSection, anchorsSection]`（Issue 01 只填后两段） | `inlinePromptSlot` 在首次同步需核对单位时轻问 **1 句人话**（如 `960 是 960 万元对吗？`）；卡片按需填充平静冲突注记、缓存时间戳或待核实重连入口；`+` 菜单顶部填入会话级「本次查哪些资料」开关（离线态保留云端源并灰化标缓存时间戳）+ `接入更多资料来源 →` | 不在 Hero 上方重新堆叠大黄条或常驻 8–9 枚底部胶囊；不破坏 `/` 命令、`@` 对象锚定、静态 `🔒 只读保护` 与 `伴读台` 按钮；不触碰全局工具表以保证零 KV-Cache 击穿 |
| **Seam #3** | `sidebar.session.action`（独立壳分体速启舱 `⊕ 新议题 ｜ ⚡`） | 完整交付 4 组意图速启、Draft Tray 6px 蓝微点、向右展开 Portal 与 56px 窄轨竖排几何 | **零结构改动直接继承**；仅在需要时按真实混合账本快照更新「最急破底线单」与「底表已变」提示文本 | 不得退化回单按钮 `+ 新会话`；不得破坏 `.railIn` 动画与 `shellMode === 'shared'` 透明放行 |
| **Seam #4** | 右栏 `deals-evidence`（原文高亮页）与 `deals-dossier`（本单台账） | `deals-evidence` 预留可选 `provenanceHeader` 与隐藏式双 Tab 栏（只有单 Tab 时不渲染 Tab 栏）；`deals-dossier` 待核实行预留可选 `missingSourceReconnectSlot` | `deals-evidence` 启用远端来源头（平台、拉取时间、只读核验、回跳原平台、外部非信任提醒）与 `会议原文 ｜ 口径对比` 双页签；`deals-dossier` 接通「重连某源，仅补查本单近 30 天 →」 | 不改动 `deals-sandbox`（`keepMounted: true`）与 `files + ui-sidebar-documentpreview` 原生分屏跳转；共享 profile 下仍不得盲目接管 `sidebar.right.tab.guide` |
| **Seam #5** | 原生 Settings 弹窗一级页 `settings.section`（「生意管家」，`order: -5`） | 承接经营规则/底线预览与导出、`directory.browser` 目录核对、只读守卫状态，并在页面内预留 `dataSourcesEntrySlot`（Issue 01 显示「当前仅本机目录 · 后续接入云端资料来源」） | 填实 `dataSourcesEntrySlot`，直达 Issue 02 注册的独立轻视图：**第 2 层「常用资料接入」**（3×2 对称网格，零黑话）与 **第 3 层「双视角配置舱」**（隔离版 AI 代配顾问 × IT 高级控制台） | 不把规则设置与连接器双头并立；不在老板壳重新开启 `ui-plugin-manager` |

---

## 三、DSH `0.3.0-rc.4` 上游缺口统一编号台账

所有上游缺口统一采用单一连续编号，严禁使用脆弱 DOM / `MutationObserver` hack 绕过：

| 编号 | 实码位置（运行版 `@deepseek-ai/dsh@0.3.0-rc.4`） | 缺口本质 | 当前官方边界处理方式 | 关联 Issue |
|---|---|---|---|---|
| **缺口 #1** | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/tabs/guide/GuideBody.tsx:179` | `sidebar.right.tab.guide` chain 派发传空 `{}`，未透传 `{ sessionId }` | 仅在 `shellMode === 'standalone'` 时整页接管；共享 profile 安全退回 `sidebar.right.tab.guide.entry` | Issue 01 |
| **缺口 #2** | `@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/EmptyHero.tsx:151-159` | `EmptyHero` 标题 `探索未至之境 预览版` 写死，无公开定制 slot | 保留原生标题，不写脆弱 DOM 篡改脚本；仅留上游提案 | Issue 01 |
| **缺口 #3A** | `@deepseek-ai/dsh-cli-account/README.md` | `ctx.cliAccounts` 未向第三方插件暴露受控只读执行 API，且注册后无条件注入模型 `<name>:cli` Shell 上下文 | Tier 1 优先走 Hosted MCP OAuth / 企业只读 MCP；Tier 2（飞书/企微/钉钉/腾讯会议）绝不开裸 `bash`，仅走只读 MCP 包装或 Host 白名单适配 | Issue 02 |
| **缺口 #3B** | `@deepseek-ai/dsh-client-ui-connectors/README.md` | 官方连接器 + 自定义 MCP + Codex/Claude Code 导入 UI 耦合在 `plugins.tab`（开发者插件页）内部 | 继续禁用 `ui-plugin-manager`；第 2/3 层视图复用已解耦的 `connector.account` Component Factory 与 `ctx.remote.mcpManager` / `ctx.remote.connectors` | Issue 02 |

---

## 四、2 张顺序 Issue 卡与权限红线总览

| 顺序 | Issue 卡 | 定位 | 独立授权门 / 不越界红线 |
|---|---|---|---|
| **01** | [01：专属外壳去噪、四区协同老板指挥舱与连接器预留接缝](../../../_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)（已结） | 零上游阻塞；先把外壳去噪、双绿框、Hero 瘦身、三门伴读台、原生 Settings 与 5 条接缝一次性落地 | 仅改独立壳 `tools/harness.patch.yml`（不改 bundle `cordis.patch.yml` 与 `presets/deals.patch.yml`）；不写全局 `~/.dsh`；不做 `EmptyHero` DOM hack |
| **02** | [02：连接器只读接入、混合账本引擎与双视角配置舱（含 AI 代配顾问）](../../../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) | 严格排在 `01` 后；100% 挂在 Seam #1–#5 上生长，交付安全引擎、混合账本、Layer 1 零黑话增量、Layer 2 常用接入、Layer 3 AI 代配顾问 × 高级控制台 | **Layer B 仍须用户单独授权**：改动 `presets/deals.patch.yml`、写入真实企业 OAuth 凭据或已有/共享 profile、把 `schedule` 叠加到非信任远端源之上（须先过 Prompt Injection 评审） |
