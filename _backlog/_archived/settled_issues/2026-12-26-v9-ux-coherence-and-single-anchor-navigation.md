---
status: 已结
opened: 2026-12-26
---

# V9 跨页体验收口、单锚点导航、人机唯一编码与底层缺陷闭环

> 立卡：2026-12-26 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [V9 跨页体验收口、单锚点导航与人机通用唯一编码](../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)

**问题与期望结果：** V8.2 首页「眼前生意盘」已建立老板视角，但离开首页后的单子抽屉、配置中心/规程工作室、页间转化与会话右栏/副视图仍残留四代功能叠层——同一去处开出十余扇重复门、Tab 3 百分数标签配基点输入框（`1200` 陷阱）且与旧 V1 `规则.json` 并列冲突、Tab 4 未问先摆写死的「用友财务待确认方案」、抽屉双层硬叠且存在会议纪要误标「已签合同表」与重复事实卡/重复商机表行、`伴读台` 与 `决策研判` 重影且右栏 `原始资料库` 暴露 `AGENTS.md`/`README.md`，同时底层存在 5 处真实引擎/覆盖缺陷。期望在**零改 `presets/deals.patch.yml`、严格维持 33 个官方静态 slot**的前提下，按 Wave A → Wave B → Wave C 完成底层修补、单层抽屉、浅色一体「资料与规程」（含人机通用唯一编码显性化）、单锚点左栏导航、首页 3 层视觉清晰度升级、`决策研判` 真 BigInt 利润拆解桥 + 三条达线路径，以及纯本单右栏行动舱与只读业务资料视图。
**当前情况：** Wave A → Wave B → Wave C → Wave D 已全部先红后绿落地，独立只读对抗审查（两轮终审 `PASS`）、隔离实机重启 14 张高分截图目视复核与 `pnpm check:full` + `pnpm probe:connector` 全门禁均通过；V9 架构 Note 与历史 Note 双向取代交叉引用已同步，本卡与支撑研究目录 [v9-ux-coherence-and-surface-audit](../research/v9-ux-coherence-and-surface-audit/README.md) 同步归档。
**未决问题：** 零未决产品或工程项；接入真实远端 LLM 凭据后的在线多轮遵循度（`behavior-eval-current.json` 明确标 `unverified`）、真实企业 OAuth 连接器（Layer B 独立授权门）及真实企业老板现场使用反馈留作未验证边界如实记录。
**下一步：** 已结归档；不执行 `git commit` / `git push`（保留干净工作区待用户核验）。

## 已知与未决

- **历史 Agent Note 与授权边界核对：**
  - [数字由代码算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：所有利润拆解桥、三条达线谈判路径、万元换算与百分比输入转换全部复用零依赖纯 BigInt `quote-core.ts`（`computeQuoteCostsBig` / `evaluateQuoteSandbox` / `formatWanFromCents` / `parsePercentInputToBps`），绝不浮点算账；
  - [只读红线](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) 与 [老板专属保存 Note](../../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)：继续严守不写业务表、AI 零写权限、仅后台 owner-only 同源路由写 `定制叠加/`，零改 `presets/deals.patch.yml`、不碰 `~/.dsh`；
  - [V6.1 全幅配置中心](../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)、[V7.2 规程工作室](../../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md)、[V8.2 眼前生意盘](../../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) 与 [连接器接入与配置舱](../../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：静态官方 slot 严格保持 **33 个不变**、`sidebar.panellist` 严格保持 **1 项不变**；下述 4 项局部演进已获用户 2026-12-26 明确授权，已写入 [V9 架构 Note](../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) 并在 4 篇旧 Note 中补齐取代交叉链接，同时同步更新对应单测与探针断言。
- **用户已拍板的 4 项契约取舍（2026-12-26 授权）：**
  1. **单层抽屉内钻原文**：点击单子证据「看完整原文 →」在同一 `DealBriefDrawer` 内切换至二级原文视图（带 `← 返回单子详情`），取代 V8.2 的双抽屉硬叠契约（同步更新 `page-smoke.ts` / `v2-page-e2e.ts`）；
  2. **Tab 4「AI 代配与高级」默认干净空态**：默认不再展示硬编码「用友财务待确认方案」假卡，改为显式点击才展开离线演练示例，并默认折叠 IT 红队自检（局部更新 `2026-12-21` 连接器 Note）；
  3. **规则双源收口**：常规毛利/规矩编辑统一走百分数 `%` 输入写入 `定制叠加/`，把包含阶段成交概率/停滞天数等全局参数的旧 V1 `规则.json` 预览收折进底部 `<details>`（不删能力，保留 `rules-json-preview` DOM 兼容）；
  4. **单锚点导航 + `决策研判` / `伴读台` 分工**：桌面端全站仅左侧栏负责一级空间切换（删尽首页顶栏/配置页/会话顶栏/右栏跨页重复门；配置中心改为浅色一体顶栏；移动端 `<=720px` 保留清爽底部导航）；`决策研判` 做一屏真 BigInt 利润拆解桥 + 三条达线路径对比并自动收起右栏防重影；右栏 `伴读台` 跳过镜像 `开始` 页直达 `本单台账`，`业务资料` 仅展示 `生意管家/` 经营文件（零 `AGENTS.md` / `README.md`），右栏靠下端只做本单收尾动作。

## 方案与取舍

### 分波执行计划（Wave A → Wave C）

- **Wave A · 底层引擎 5 项隐性缺陷与人机唯一编码闭环（先红后绿）**
  1. `workflow-gate-core.ts` / `workflow-runner.ts`：透传 `explicitThresholdKeys`，堵住 `deals_audit_workflow` 条件性绕过 Layer 1 `定制叠加/` 的漏洞；
  2. `blueprint-loader.ts`：仅当 `规则.json` 的 `quote.*` 值与随包默认值真正不同（`v !== defaultThresholds[k]`）时才标 `origin = 'company-config'` 并记入 `overriddenThresholdKeys`，消除演示目录 `01-fixed-delivery` 假「已定制」与坏掉的「恢复默认」；
  3. `deal-board.ts`：在 `decorateEvidenceIds()` 前对 `kind === 'table'` 证据按 `${kind}\0${file}\0${sheet ?? ''}\0${locator}` 单源去重并保留列最宽摘录，根治同单 4–5 条重复 `商机表.csv`；
  4. `declarative-eval.ts` / `tooling.ts` / `workflow-runner.ts` / `render.ts`：零影子 ID 新增 `resolveArchetypeIdAlias()`（支持 `01`、`01-fixed-delivery`、`fixed-delivery` 归一化至唯一正主 `DealArchetypeId`），并在 `deals_archetypes` / `deals_analyze_deal` / `render.ts` 稳定回显分类唯一编码（`01-fixed-delivery`）与条款编码（`fixed.warranty` 等）；
  5. `customization-view.ts`：`LineageCardView` / `DataDrawer` 合并展示 `overview` / `health` / `quotes` 的真实 `rulesSource`，避免 `quotes.rulesSource` 中的 `定制叠加/` 被 `overview.rulesSource` 遮蔽。

- **Wave B · 单层沉浸式抽屉 & 统一浅色「资料与规程」工作区（含人机唯一编码显性化）**
  1. `deal-brief-drawer.ts`：修 `friendlySourceLabel`（先判 `document`/`snapshot` 再按文件名匹配，消灭北岸纪要错标 `已签合同表`）、消双卡重复、未解决争议改琥珀 `warn`（绝不标绿）、人话化 `拍板人`/`预算口`、表格依据结构化键值展示、动态人天问句（去写死 `1000 天`）、诚实 `复制催款提纲`、顶栏标 `01 · 定制交付`、原地二级原文视图（`← 返回单子详情`）取代双抽屉硬叠；
  2. `config-hub-view.ts` / `connector-intake-view.ts` / `archetype-hub-view.ts` / `config-bay-view.ts` / `cockpit-dock.ts`：全站统一名「资料与规程」与浅色一体顶栏，重写原生 `settings.section` 研发日志文案；Tab 1 升格「本机资料文件夹」主卡 + 紧凑安静未安装办公软件列表（保留 fail-closed `disabled` 与单 AI 按钮）；Tab 2 中文 `已读取` + 精确 `8 + 10 + 2 = 20` 守恒 + 中文业务名；Tab 3 百分数 `%` 输入（`12`/`18`/`30`）转整数 bps、7 类卡显性标 `01` + `fixed-delivery` + 在跑单数、一键复制 `唯一编码：01-fixed-delivery`、参数键标与 26 条可复制条款规矩编码 + 关联流程编码、按单型诚实试算预览、折叠旧 `规则.json` 至 `<details>`；Tab 4 默认干净空态 + 显式演练开关 + 折叠 IT 红队自检；`390px` 窄屏 2×2 Tab 零裁切。

- **Wave C · 单锚点导航、首页 3 层视觉清晰度、`决策研判` 利润桥与右栏纯本单行动舱**
  1. `deal-board-view.ts` / `index.ts`：首页顶栏去重复 `资料与规程` 按钮（左栏左下成为全站唯一入口），压缩顶部多层条幅为「今日先盯 3 件事」红/琥珀行动卡 + 3 钱袋卡（突出 `含逾期 ¥75 万` 与 `距本季目标差 ¥850 万`）+ 清晰单子列表（明确区分 `商机 ¥1,200 万 / 首版报价 ¥880 万`、去重复单型药丸）、中文本地化时间格式、去掉 `0 条等我回复`；
  2. `session-fusion.ts` / `cockpit-dock.ts` / `styles.ts`：修左栏 Dock 副标题截断与统一行样式；会话 Hero/脉搏条/快捷菜单对齐 V8 语境并脱敏 `#YYYY-MM-DD#N` 与 `Pipeline 虚高`；`快捷` 弹层锚定输入框整体上方零遮挡零裁切；会话顶栏去 `↗ 回首页` 与重复入口；宿主会话面板 `本单账本` 瘦身为轻量 `关联会话`；
  3. `session-desk-view.ts` & 右栏 `cockpit-dock.ts` / `toolview.ts`：`伴读台` 跳过 `开始` 页直达 `本单台账`（若手动开 `开始` 页点卡传 `{ replaceTab: true }`）；右栏 `本单台账` 统一万元读数 + 条款红线基准 + 分类/条款唯一编码 + 「顺手可问管家」+ 吸底纯本单 CTA（去跨页底轨）；`报价试算` 补一键预设与吸底实时 BigInt 结论/重置/填入草稿；新增只读 `业务资料` Tab 仅列 `生意管家/` 经营文件中文名 + 停靠文件速览 + 单按钮 `引用到对话`（屏蔽 `AGENTS.md`/`README.md`）；`决策研判` 切入时自动收起右栏，呈现真 BigInt **报价利润拆解桥** + **三条达线谈判路径对比** 与防裁切漂移横幅。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 零改 `presets/deals.patch.yml`、静态官方 slot 严格维持 `33`、`sidebar.panellist === 1`；工具入参仅增量兼容 `code`/`slug` 别名归一化，不破坏既有 `archetypeId` 枚举契约；同步更新 `docs/product/PRODUCT.md`、`docs/design/ARCHITECTURE.md`、`docs/operations/OPERATIONS.md`、`docs/verification/CONTRACT-TEST-MAP.md` 与 V9 架构 Note |
| 状态 | 覆盖演示 14 单、缺表/空目录 Day 0 冷启动、单层抽屉 L1↔L2 往返、Tab 3 百分数非法/保存/撤销/恢复默认、Tab 4 空态↔演练示例、会话空白/活跃/决策研判/右栏三 Tab 与 `1440×900` / `390×844` 双视口、ZH/EN 双语及明暗主题 |
| 边界 | 百分数输入严格走 `parsePercentInputToBps`（拒浮点漂移与超界）；`computeQuoteCostsBig` 利润桥严守会计恒等式；`deal-board.ts` 去重保持 `evidenceId` 有效且不越界；`业务资料` 仅枚举受信任快照 `sources.read` 内的业务文件，绝不暴露工作区根 `AGENTS.md`/`README.md` 或本机私路 |
| 多出口 | 规则阈值编辑传导至 `snapshot.dealBoard`、`snapshot.quotes`、`QuoteSandboxPanel`、`deals_audit_workflow` 与 `LineageCardView` 全部吃同一合并结果；分类/条款唯一编码在 UI（抽屉/台账/Tab 3）与 Agent 工具（`deals_archetypes` / `deals_analyze_deal` / `render.ts`）同源一致 |
| 信任边界 | 业务文件 100% 只读；连接器未安装态保持 fail-closed 禁用；Tab 4 演练示例明确标示非真实系统且不写盘；AI 工具零写盘权限；不碰 `~/.dsh` 或任何全局/共享 profile |
| 漂移 | `blueprint-loader.ts` 修正真差异判定避免默认态假漂移；`code-invariants-ratchet.json`、`CONTRACT-TEST-MAP.md` 与 `current-verification.json` 随全门禁实跑同步刷新 |

## 真实面

- **真实 DSH 挂载、33-slot 守恒、工具可见与配置 Schema 面**：由 `pnpm check`（含 `pnpm typecheck`、`pnpm test`、`pnpm verify`、`pnpm gate:negative`）与 `pnpm probe:harness` 在隔离 `DSH_HOME` 的真实 `@deepseek-ai/dsh@0.3.0-rc.4` 中实测覆盖。
- **真实浏览器页面与跨页交互面**：由更新后的 `pnpm probe:page`、`pnpm probe:v2-page`、`pnpm probe:ledger-refresh`、`pnpm probe:connector`（本地只读 Mock MCP）与真机隔离实例重启后多屏截图目视复核覆盖。
- **未验证边界（须如实保留）**：接入真实远端 LLM 凭据后的在线多轮对话遵循度、真实外部企业 OAuth 连接器流（仍留 Layer B 独立授权门），以及真实企业老板现场使用反馈。

## 验收标准

1. **AC-1（Wave A 引擎 5 项隐性缺陷清零）**：`deals_audit_workflow` 不再绕过 Layer 1 `定制叠加/`；演示目录默认 `01-fixed-delivery` 不再假标 `已定制`；`deal-board.ts` 同行 CSV 表证据单源去重留最宽列；`LineageCardView` / `DataDrawer` 合并透出 `定制叠加` 来源；以上均有先红后绿单测护航。
2. **AC-2（人机通用唯一编码全链路同源）**：`resolveArchetypeIdAlias()` 零影子 ID 支持 `01` / `01-fixed-delivery` / `fixed-delivery` 归一化并在 `deals_archetypes` / `deals_analyze_deal` / `render.ts` 稳定回显；Tab 3、单子抽屉与右栏 `本单台账` 显性展示分类唯一编码、真实参数键与 26 条必谈条款编码且支持一键复制。
3. **AC-3（单层抽屉与数据纠偏）**：北岸医院纪要正确标为 `沟通纪要`、无重复 `眼下卡点与风险` 卡、争议条件不标亮绿、表格依据结构化可读化、人天问句动态计算、在手合同按钮诚实标 `复制催款提纲`；点击「看完整原文 →」在同一抽屉内展示高亮全文/原表并支持 `← 返回单子详情`（零双抽屉硬叠）。
4. **AC-4（统一浅色「资料与规程」与 390px 零裁切）**：全站统一名「资料与规程」与浅色一体顶栏，清除 Settings 研发日志口吻；Tab 1 突出本机主卡 + 紧凑未安装办公软件列表（保持 fail-closed）；Tab 2 全中文 `已读取` 且精确守恒；Tab 3 百分数 `%` 输入（`12`/`18`）实时 BigInt 重算、按单型诚实预览、旧 `规则.json` 收折进 `<details>`；Tab 4 默认干净空态；`390×844` 窄屏零裁切零溢出。
5. **AC-5（单锚点导航与首页 3 层视觉清晰度）**：桌面端首页顶栏 0 跨页导航按钮、左栏左下唯一 `资料与规程` 入口、去左栏 Dock 截断；首页呈现「今日先盯 3 件事」+ 钱袋逾期/缺口标牌 + 清晰区分商机/首版报价金额 + 本地化时间戳；静默遵循 33-slot 守恒与 `sidebar.panellist === 1`。
6. **AC-6（会话页 V8 对齐、`决策研判` 利润桥与纯本单右栏）**：空白会话 Hero/脉搏条/快捷菜单对齐 V8、去 `#YYYY-MM-DD#N` 与 `Pipeline 虚高`、弹层不遮挡输入框；`伴读台` 直达 `本单台账`（去镜像 `开始` 页）、统一万元与条款基准线、只读 `业务资料` 隔离 `生意管家/` 文件中文名（零 `AGENTS.md`/`README.md`）、吸底纯本单行动舱无跨页底轨；`决策研判` 展示真 BigInt 利润拆解桥 + 三条达线路径并自动收起右栏防重影。
7. **AC-7（双语、黑话守卫、探针与全门禁通过）**：ZH/EN 字典键 100% 一致、EN 零中文、老板视图严过黑话守卫；`pnpm check:full`、`pnpm probe:harness`、`pnpm probe:page` 与 `pnpm probe:v2-page` 全绿，完成独立只读对抗审查与真机截图复核。

## 落地记录

- **2026-12-26 开工（已获用户明确授权按 Wave A → B → C 推进生产落地）：**
  - 范围：`packages/dsh-deals-butler/src/{engine,tools,client}/`、对应 `tests/`、`probes/browser/`、`docs/`、`notes/` 与 `_backlog/`；严格不改 `presets/deals.patch.yml`，静态官方 slot 保持 33、`sidebar.panellist` 保持 1。
- **Wave A · 底层引擎 5 项隐性缺陷与人机唯一编码闭环（先红后绿，已完成）：**
  - **红命令与失败信号**：`node --test tests/engine/blueprint-overlay-and-id-alias.contract.test.ts`（初写 5/5 fail）：
    1. A-1：`origin` 实际 `'company-config'` 预期 `'builtin'`（演示目录默认 `规则.json` 误标 `01-fixed-delivery` 已定制）；
    2. A-2：`OPP-1101 emitted duplicate table evidence row: 销售/商机表.csv 第 2 行`；
    3. A-3：`verdict` 实际 `'能接'` 预期 `'不能接'`（`runHostDeterministicOperator` 传 `respectInputThresholds: true` 且无 `explicitThresholdKeys`，令旧入参阈值绕过 Layer 1 `25%` 底线）；
    4. A-4：`declarative-eval.ts` 缺少 `resolveArchetypeIdAlias` 导出；
    5. A-5：`snapshot-summary.ts` 缺少 `resolveDisplayRulesSource` 导出。
  - **最小实现改动**：
    - `packages/dsh-deals-butler/src/engine/blueprint-loader.ts`：`cloneBlueprint` 保留 `defaultThresholds`，仅 `v !== fixedState.defaultThresholds[k]` 时才记入 `overriddenKeys` 与 `origin = 'company-config'`；
    - `packages/dsh-deals-butler/src/engine/deal-board.ts`：`dedupeEvidences` 对 `kind === 'table'` 按 `(kind, file, sheet, locator)` 去重并优先保留 `verified` 及最宽 `excerpt`；
    - `packages/dsh-deals-butler/src/engine/workflow-gate-core.ts` & `packages/dsh-deals-butler/src/tools/workflow-runner.ts`：`runHostDeterministicOperator` 支持可选 `explicitThresholdKeys` / `explicitSubKeys`，未显式传参时默认 `respectInputThresholds: false`，堵住 Layer 1 叠加被旧入参阈值绕过；
    - `packages/dsh-deals-butler/src/engine/declarative-eval.ts`、`src/tools/tooling.ts`、`src/tools/render.ts`：新增零影子 ID 的 `resolveArchetypeIdAlias()`（支持 `01` / `01-fixed-delivery` / `fixed-delivery` 归一化），接入 `deals_archetypes` 与 `deals_analyze_deal`，并在 `renderDealAnalysis` 与 `renderArchetypes` 稳定回显规范 `slug` 与条款 `[c.id]`；
    - `packages/dsh-deals-butler/src/engine/home.ts`：`deriveCrossBrief` 将 `gap-hero-danger` 表证据 ID 对齐到 `dealBoard` 去重后的规范表行 `evidenceId`（保住 `BUG-059` 不变式）；
    - `packages/dsh-deals-butler/src/client/snapshot-summary.ts`、`customization-view.ts`、`evidence-workbench.ts`：新增共享 `resolveDisplayRulesSource()`，透出含 `定制叠加/` 的有效规则来源，不再被 `overview.rulesSource` 遮蔽。
  - **绿命令与退出码**：`pnpm typecheck && pnpm build && node --test tests/engine/blueprint-overlay-and-id-alias.contract.test.ts tests/client/hunt-client-fixes.client.test.ts tests/engine/home.test.ts tests/tools/deal-analyze.tooling.test.ts`（退出码 `0`）；`pnpm backlog:verify`（退出码 `0`）。（注：全量 `pnpm test` 仅剩 `BUG-147` 因 V9 尚未完成 Wave D 刷新 `behavior-eval-current.json` / `current-verification.json` 触发的基线 digest 提醒，无功能回归。）
- **Wave B · 单层沉浸式抽屉与统一浅色「资料与规程」工作区（先红后绿，已完成）：**
  - **红命令与失败信号**：`node --test tests/client/deal-drawer-and-config-hub.client.test.ts`（2/2 fail）：
    1. B-1：`OPP-1104` 抽屉重复渲染 2 张 `眼下卡点与风险` 卡（`expected 1 眼下卡点与风险 tile, got 2`），且存在纪要误标 `已签合同表`、争议条件标绿、缺少单层内钻原文与动态人天问句；
    2. B-2：命名分散（`'资料与配置' !== '资料与规程'`），Tab 3 仍为基点 `1200` 输入且无唯一编码/折叠旧 `规则.json`，Tab 4 默认躺着未请求的用友待确认方案卡。
  - **最小实现改动**：
    - `packages/dsh-deals-butler/src/client/helpers.ts`：修复 `formatEvidenceScopeLabel` 双斜杠，新增共享 `friendlyFileTitle()` 与 `parseTableExcerptKvs()`；
    - `packages/dsh-deals-butler/src/client/deal-brief-drawer.ts` & `index.ts`：修复 `friendlySourceLabel`（先判 `document`/`snapshot`）、消除双卡重复并人话化 `拍板人/预算`、未解决争议降琥珀 `is-warn`、结构化 KV 依据标签、动态 5/6 人天快捷问句、诚实 `复制催款提纲`、顶栏标 `01 · 固定交付`，以及原地单层二级原文视图（`v8-drawer-original-view` + `← 返回单子详情`，零双抽屉硬叠）；
    - `packages/dsh-deals-butler/src/client/config-hub-view.ts`、`connector-intake-view.ts`、`customization-view.ts`、`archetype-hub-view.ts`、`config-bay-view.ts`、`connector-model.ts`、`locales.ts`、`styles.ts`：全站统一名「资料与规程」与浅色一体顶栏、清除 Settings 研发日志口吻；Tab 1 升格本机文件夹主卡 + 安静未安装列表 + 单 AI 按钮；Tab 2 本地化 `已读取` 与业务名；Tab 3 改为百分数 `%` 输入（`parsePercentInputToBps`）、显性展示 `01`/`fixed-delivery`/可复制 `01-fixed-delivery`/参数键/26 条条款编码/流程编码与在跑单数、折叠旧 `规则.json` 进 `<details>`；Tab 4 默认 `pendingProposal: null` 空态 + 显式 `loadDemoProposal()` 演练入口 + 折叠红队自检；补齐 `<=720px` 2×2 Tab 网格防裁切。
  - **绿命令与退出码**：`pnpm typecheck && pnpm build && node --test tests/client/*.test.ts`（213/213 client tests 全绿，含新增 `tests/client/deal-drawer-and-config-hub.client.test.ts` 与已按用户拍板 4 项取舍同步的 6 份单测，退出码 `0`）。
- **Wave C · 单锚点导航、首页 3 层视觉清晰度、`决策研判` 利润桥与右栏纯本单行动舱（先红后绿，已完成）：**
  - **红命令与失败信号**：`node --test tests/client/navigation-desk-and-rightbar.client.test.ts`（初写 5/5 fail）：
    1. C-1：独立壳首页顶栏仍渲染重复 `v8-open-studio-btn`，缺少 `v8-urgent-focus-cards` 顶部 3 件事行动卡、钱袋逾期/缺口标牌与江北双金额区分；
    2. C-2：`session-fusion.ts` 锚点仍露 `#2026-12-15#2` 后缀与旧 `本周三问` / `0 条等我回复` 文案；
    3. C-3：`cockpit-seams.ts` 缺少纯 BigInt `buildQuoteDecisionBrief()` 利润拆解桥与三条达线路径对比，切入 `决策研判` 未自动收起右栏；
    4. C-4：`DealsDossierTab` 缺少 `本单台账 | 业务资料 (N)` 分段切换、`01-fixed-delivery`/条款编码与底部纯本单行动舱，`伴读台` 未跳过镜像 `开始` 页；
    5. C-5：EN 视图存在 `万` / `已发现` / 原文中文判定泄漏。
  - **最小实现改动**：
    - `packages/dsh-deals-butler/src/client/deal-board-view.ts` & `index.ts`：首页顶栏在独立壳隐藏重复 `v8-open-studio-btn`（左栏左下成为桌面唯一入口）、新增 `v8-urgent-focus-cards`（今日先盯 3 件事）、钱包卡突出「含逾期」与「距本季目标差」、单子卡明确区分「商机 / 首版报价」、弱化 `.dbt-demo-banner.is-quiet`、`formatDateTime` 改用确定性 `YYYY-MM-DD HH:mm`、`<= 720px` 新增 `deals-mobile-bottom-nav`；
    - `packages/dsh-deals-butler/src/client/session-fusion.ts` & `cockpit-seams.ts` & `session-desk-view.ts`：新增 `formatAnchorDisplayId` 脱敏 `#YYYY-MM-DD#N`、对齐 V8 文案并隐藏 0 计数；新增纯 BigInt `buildQuoteDecisionBrief()`（严守会计恒等式的利润拆解桥 + 三条达线谈判路径，含动态 Path C 标签、Path A `>= baseAmtBig` + `ensureStrictMarginPrice`、Path B 安全截断、负向 credit `+` 符号）；切入 `决策研判` 挂载时通过真实 DSH `0.3.0-rc.4` `sidebarRight.isExpanded()` + `sidebarRight.toggleExpanded()` 自动收起已展开右栏防重影；
    - `packages/dsh-deals-butler/src/client/cockpit-dock.ts` & `styles.ts` & `locales.ts`：修左栏 Dock 副标题截断；`DealsInputQuickMenu` 智能 `.is-below` 视口定位防裁切；`DealsCompanionToggleButton` 用真实 `sr.isExpanded()` 在收起态跳过镜像 `开始` 页直开 `deals-dossier`；`DealsDossierTab` 内置 `本单台账 | 业务资料 (N)` 分段子视图（**零新增静态 slot，保持精确 33 个**），展示 `01-fixed-delivery` + 条款编码 + 条款底线基准 + 吸底纯本单 `dossier-bottom-dock`，`业务资料` 只读枚举 `collectSnapshotSources(snapshot)` 中的 `生意管家/` 业务文件中文名并原地速览/引用（零暴露 `AGENTS.md`/`README.md`）；全视图通过 EN 零中文门禁；
    - 顺带修通真实 DSH `0.3.0-rc.4` `CustomServerView` 线协议兼容（`packages/dsh-deals-butler/src/client/connector-model.ts`）：无 `enabled` 字段时将 `state: 'off' | 'disabled'` 正确映射为 `enabled: false, phase: 'disconnected'`（同时保住 `state: 'failed'` 为 `enabled: true`），修复 `pnpm probe:connector` 实机禁用态检测超时并补单测 `tests/client/wave2-configbay-and-command.client.test.ts`。
  - **绿命令与退出码**：`pnpm typecheck && pnpm build && node --test tests/client/navigation-desk-and-rightbar.client.test.ts tests/client/deal-drawer-and-config-hub.client.test.ts`（退出码 `0`）。
- **Wave D · 探针/文档/Note 同步、独立只读对抗审查、实机 14 屏截图复核与全门禁收口（已完成）：**
  - **探针与文档/Note 同步**：更新 `probes/browser/{page-smoke,v2-page-e2e}.ts`（覆盖单层抽屉内钻原文、浅色「资料与规程」、Tab 3 百分数 `%` 保存/恢复、Tab 4 默认空态 + opt-in 演练、390px 移动底部导航与暗黑 WCAG >= 4.5）；写入 [V9 架构 Note](../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) 并在 4 篇旧 Note 补齐双向取代交叉链接；同步 `docs/product/{PRODUCT,ROADMAP}.md`、`docs/design/ARCHITECTURE.md`、`docs/verification/{CONTRACT-TEST-MAP,VERIFICATION}.md`、`packages/dsh-deals-butler/src/{engine,tools,client}/AGENTS.md`；收紧 `checks/rules/code-invariants-ratchet.json`（`no-new-explicit-any`: `1069 → 1064`）；刷新 `docs/verification/behavior-eval-current.json`（如实标 `unverified`）与 `docs/verification/current-verification.json`。
  - **真机重启与 14 张高分截图目视复核**：按 `deals-run` 零审批隔离流程重启 `runtime/harness-home` `business-butler` 实例（后台守护进程运行，零 `--open`，未碰 `~/.dsh`），`pnpm probe:page --url ...` exit 0；并逐张目视复核 14 张无头 Chrome 高分截图（首页、单子抽屉、内嵌二级原文、配置中心 4 Tab、空白会话、活跃对话 + 右栏 `本单台账`/`业务资料`、`决策研判` 自动收起右栏后的全幅利润拆解桥 + 三路径对比、以及 `390×844` 移动首屏与底部导航）——0 console error、0 横向溢出，且在目视复核中揪出并修复真实 DSH `sidebarRight.isExpanded()`/`toggleExpanded()` API 差异，二拍确认 `决策研判` 右栏干净自动收起。
审查：通过 — 独立只读对抗审查（Adversarial V9 Reviewer，`4b09a7e4-ce84-4099-adc7-c3401e7373bb`）首轮检出 1 P0 / 4 P1 / 4 P2 / 3 Nit，全部先红后绿修复后二轮复审 PASS
  - **未验证边界：** 接入真实远端模型凭据后的在线多轮对话与工具调用遵循度（`behavior-eval-current.json` 明确记录 `unverified`）；真实外部企业 OAuth 连接器流（保留在 Layer B 独立授权门）；真实企业老板与真实经营数据下的长期可用性反馈；未执行 `git commit` / `git push`。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/engine/AGENTS.md",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/tools/AGENTS.md",
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/snapshot-summary.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/AGENTS.md",
    "checks/rules/code-invariants-ratchet.json",
    "tests/engine/blueprint-overlay-and-id-alias.contract.test.ts",
    "tests/client/deal-drawer-and-config-hub.client.test.ts",
    "tests/client/navigation-desk-and-rightbar.client.test.ts",
    "tests/client/archetype-studio.client.test.ts",
    "tests/client/config-hub.client.test.ts",
    "tests/client/connector-intake-and-config-bay.client.test.ts",
    "tests/client/hunt-client-fixes.client.test.ts",
    "tests/client/session-fusion.client.test.ts",
    "tests/client/wave2-configbay-and-command.client.test.ts",
    "tests/client/wave2-studio-lineage-drawer.client.test.ts",
    "probes/browser/page-smoke.ts",
    "probes/browser/v2-page-e2e.ts",
    "docs/product/PRODUCT.md",
    "docs/product/ROADMAP.md",
    "docs/design/ARCHITECTURE.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/behavior-eval-current.json",
    "docs/verification/current-verification.json",
    "notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md",
    "notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md",
    "notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md",
    "notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md",
    "notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md"
  ],
  "criteria": [
    { "criterion": "AC-1 Wave A 引擎 5 项隐性缺陷清零", "result": "pass", "evidence": "tests/engine/blueprint-overlay-and-id-alias.contract.test.ts (5/5) + tests/client/hunt-client-fixes.client.test.ts + tests/engine/home.test.ts" },
    { "criterion": "AC-2 人机通用唯一编码全链路同源", "result": "pass", "evidence": "tests/engine/blueprint-overlay-and-id-alias.contract.test.ts + tests/client/deal-drawer-and-config-hub.client.test.ts + tests/client/navigation-desk-and-rightbar.client.test.ts（01/01-fixed-delivery/fixed-delivery 归一化与 UI/工具同源回显）" },
    { "criterion": "AC-3 单层抽屉与数据纠偏（零双抽屉硬叠）", "result": "pass", "evidence": "tests/client/deal-drawer-and-config-hub.client.test.ts + probes/browser/page-smoke.ts（v8-drawer-original-view 与 2 步 Escape 焦点恢复）+ 实机抽屉/二级原文截图" },
    { "criterion": "AC-4 统一浅色「资料与规程」与 390px 零裁切", "result": "pass", "evidence": "tests/client/deal-drawer-and-config-hub.client.test.ts + probes/browser/page-smoke.ts + probes/browser/v2-page-e2e.ts（百分数 % 保存含负值支持、Tab 4 空态/演练切换、390px 零溢出）" },
    { "criterion": "AC-5 单锚点导航与首页 3 层视觉清晰度（33 slot，零改 presets）", "result": "pass", "evidence": "tests/client/navigation-desk-and-rightbar.client.test.ts + tests/client/client-module.test.ts（33 静态官方 slot、sidebar.panellist===1）+ presets/ git diff 为空 + 1440/390 实机首页截图" },
    { "criterion": "AC-6 会话页 V8 对齐、决策研判真 BigInt 利润桥与纯本单右栏+业务资料", "result": "pass", "evidence": "tests/client/navigation-desk-and-rightbar.client.test.ts (6/6) + probes/browser/v2-page-e2e.ts + 实机 11a/11b 截图（右栏自动收起、利润拆解桥守恒、业务资料零 AGENTS.md）" },
    { "criterion": "AC-7 双语、黑话守卫、对抗审查与全门禁通过", "result": "pass", "evidence": "pnpm check:full + pnpm probe:connector 全部 exit 0；独立对抗审查二轮复审 PASS；14 张隔离实机截图目视复核" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "node checks/rules/code-invariants.ts", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm probe:connector", "exit": 0 }
  ],
  "unverified": [
    "接入真实远端模型凭据后的在线多轮对话遵循度（docs/verification/behavior-eval-current.json 明确记录 unverified）",
    "真实外部企业 OAuth 连接器流（保留在 Layer B 独立授权门）",
    "真实企业老板与真实经营数据下的长期可用性反馈",
    "git commit / git push（按操作权限矩阵未执行）"
  ]
}
```

## 反例走查

- **执行者：** 独立只读对抗审查子代理（Adversarial V9 Reviewer，`4b09a7e4-ce84-4099-adc7-c3401e7373bb`，`research` 只读沙箱，未修改任何文件）
- **命令：** 全面审阅 Wave A–D 全部新增/变更源码、测试、探针、文档与 V9 Note 的 `git diff`，针对窄屏 CSS 注入、KV 截断与解析序、纯 BigInt 利润桥与三条谈判路径极值/负 credit 符号、Tab 3 负数 `%` 阈值输入、EN 双语泄漏、Tab 2 单源计数、OS 本地化时间格式、`BigInt`/`Number.isSafeInteger` 精度边界、以及 `workflow-runner` 别名解析执行静态与反例推导核查；并结合隔离真机 14 张无头 Chrome 高分截图实测验证
- **结果：** 首轮检出 **1 P0 / 4 P1 / 4 P2 / 3 Nit** 共 12 项有效问题；全部先在 `tests/client/navigation-desk-and-rightbar.client.test.ts` 与 `tests/client/deal-drawer-and-config-hub.client.test.ts` 补红测并修复至绿，二轮独立复审裁决 **`PASS`**；另在实机 14 屏视觉核查中揪出并修复真实 DSH `0.3.0-rc.4` `sidebarRight.isExpanded()`/`toggleExpanded()` API 差异与 `CustomServerView state='off'` 映射
- **发现与修复：** P0 `.dbt-mobile-bottom-nav` 缺失于 `SHELL_CSS` 且 `<= 720px` `.dbt-root` 保持横排 → 补入 `SHELL_CSS` 并切 `flex-direction: column`；P1 `formatReadableExcerpt` 先剥 `=` 致 `parseTableExcerptKvs` 失灵 → 先解析 KV 再格式化值；P1 Path A/B/C 边界与负 credit 双负号 → Path A `>= baseAmtBig` + `ensureStrictMarginPrice`、Path B 安全截断、Path C 动态标签与正/负 credit 分流；P1 Tab 3 负值 bps `%` 解析被拒 → 导出 `parseThresholdInputDisplay` 在 `range.min < 0` 时允许负百分比；P1 EN 模式泄漏 `万`/`已发现`/中文判定 → 全部经 `isEn` 分流与词典本地化；P2 Tab 2 `lineageCount` `18` vs `20` 影子计数 → 统一取 `sources.length`；P2 `formatDateTime` 受宿主 locale AM/PM 漂移 → 改确定性 `YYYY-MM-DD HH:mm`；P2 `.dbt-canonical-id` 无样式与未定义 `--dbt-ok` → 补样式与合法主题变量；P2 `Number.isSafeInteger` 与 `bigint` `formatWanLabel` → 全程 `BigInt` 安全换算；Nit 补齐 `workflow-runner.ts` `resolveArchetypeIdAlias` 与 V9 Note 措辞准确化
- **未覆盖：** 接入真实远端 LLM 凭据后的在线多轮会话遵循度、真实外部企业 OAuth 授权流、真实企业老板现场使用走查

## 关闭条件

- AC-1 至 AC-7 全部为 `pass`（零 `fail` / `blocked`）；
- `pnpm check:full`、`pnpm probe:connector`、`pnpm probe:harness`、`pnpm probe:page` 与隔离真机重启 14 屏截图核验通过；
- 完成独立只读对抗审查并修复全部有效 P0/P1/P2 问题（二轮复审 `PASS`）；
- 已写入 [V9 架构 Note](../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)、刷新 `VERIFICATION.md` / `current-verification.json` / `ROADMAP.md`，并同步归档本 issue 与支撑研究目录 [v9-ux-coherence-and-surface-audit](../research/v9-ux-coherence-and-surface-audit/README.md)。
