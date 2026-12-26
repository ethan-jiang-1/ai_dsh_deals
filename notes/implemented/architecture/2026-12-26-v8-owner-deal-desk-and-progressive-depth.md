# Agent Note: V8.2 眼前生意盘与渐进深潜（去周报节拍、跨季资金底座与 V6.1/V7.2 无损桥接）

Status: implemented

## Problem

V1 留下的首页门面以「本周三问 / 本周晨报 / 周报节奏 / W51」组织，把同一单生意撕裂在 `01/02/03` 三个折叠块里；顶栏主 Tab 暴露 `规则与血缘`、`周报节奏`，对第一次打开工具的小老板造成汇报压迫感和专业黑话阻力。与此同时，底层 [home.ts](../../../packages/dsh-deals-butler/src/engine/home.ts) 原先按单季切片，导致前期在手合同（如青禾一期 `¥520万`）、跨季未来回款（如宁海 `2027-01-15` `¥175万`）、全盘未排期余额（`¥840万`）、历史项目 `实际毛利率` 以及合同级 L1 原文证据在首屏缺失或不可见。

核心矛盾在于：既要让初见 10 秒完全照顾小老板心智（「眼前有几单生意、钱回不回得来、先盯哪几件」），又**不能把 V6.1（6+1 类单型经济引擎、`DealCanvasPanel`、`ConfigHubView`）与 V7.2（全 6 类生意 v2 多角色联审、`DealsWorkflowAuditToolView`、`dealsAudit` 投影、`ArchetypeHubView` 与 owner-only 保存路由）连孩子带盆一起泼掉**。

## Decision

1. **单一「眼前生意盘」主门面 + L0→L3 渐进深潜**：默认首屏从「本周三问 / 周报节奏」切换为 V8.2 眼前生意盘（[deal-board-view.ts](../../../packages/dsh-deals-butler/src/client/deal-board-view.ts) 与 [deal-brief-drawer.ts](../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts)），按 `negotiating` / `active` / `exploring` / `past`（默认折叠）排开，提供「清单 / 四列看板」切换、定心总调与可展开跨季回款轴；L0 执行扩展后的 `V8_L0_BANNED_JARGON`（`connector-model.ts`）零黑话门禁。`deals_overview` / `deals_health` / `deals_quote` 工具与 `snapshot.overview / health / quotes` 100% 保持向后兼容。
2. **Host 派生单一事实源 `snapshot.dealBoard`**：新增零 `node:fs`、纯 BigInt / 整数分模块 [deal-board.ts](../../../packages/dsh-deals-butler/src/engine/deal-board.ts)，在 `decorateEvidenceIds(snapshot)` 之前挂载，聚合跨全部季度的合同、回款、未排期余额（超排期钳零并记 `unknowns`，任意溢出降级为 `null`）、`overview.gapCoverage` 证据（保障与 `crossBrief.priorityAlerts` 同源）、报价合单与同名消歧（次要报价与赢/坏行商机关联报价不被静默丢弃），以及任意缺表优雅降级；[quote.ts](../../../packages/dsh-deals-butler/src/engine/quote.ts) 补齐 `actualMarginBps` 与可选历史列解析；[l1.ts](../../../packages/dsh-deals-butler/src/engine/l1.ts) 与 [health.ts](../../../packages/dsh-deals-butler/src/engine/health.ts) 对齐合同级 `contractId` 归属（含 `computeLedgerSignature()` 纳入 `原始资料/L1/`，拒符号链接）。
3. **钱包与单卡金额同口径、估算沙盒与真实沙盒隔离**：L0 卡片右侧金额统一取 `deal.amountCents`（与 `negotiatingTotalCents` 精确相等），报价与商机存在差异时在摘要行显式写出 `报价 ¥880万`；未挂正式报价的在谈单提供显式标注假设的「粗算估算沙盒」（安全 BigInt 缩放、绝不强制 100 人天，绝不回写 L0 已证实结论）；L2 探索摸底清单仅存浏览器 `localStorage`（按 `ledgerSignature` 隔离、容错 `SecurityError`、切账本自动清零），**零新增磁盘写路由**，严守只读边界。
4. **100% 保留并无损桥接 V6.1 与 V7.2 资产**：静态官方 slot 严格保持 **33 个不变**，**零改 `presets/deals.patch.yml`**。L1/L2 直接携带 `archetypeId` 与 `primaryWorkflowId` 拉起真实 `deals_audit_workflow` 与 `ArchetypeHubView`（`config-hub-view.ts` 保存后触发 `fusionStore.forceRefresh` 实时传导回 L0 `dealBoard` 与前台沙盒标尺）；Day 0 零表冷启动直接丢话发起真实 DSH 会话。
5. **与既有决定的关系（supersession check）**：
   - 更新 [PRODUCT.md](../../../docs/product/PRODUCT.md) 与 [DATA-CONTRACT.md](../../../docs/design/DATA-CONTRACT.md) 的首页入口包装（取代 V1 首屏「本周三问 / 周报节奏」作为默认 UI 门面），不推翻 [数字由代码算](2026-12-17-numbers-run-in-code.md)、[只读红线](2026-12-17-read-only-until-v1.md)、[老板专属保存](2026-12-24-owner-charter-override-persistence.md)、[V6.1 自适应单型引擎与画布](2026-12-21-v6-adaptive-deal-economics-and-canvas.md) 与 [V7.2 双模式联审与规程工作室](2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md)。

## Alternatives considered

- **在客户端直读原始 CSV 或用原型里的静态 4 关检查替代 V7.2 多角色流水线**：违反「数字由代码算 / 单一事实源」，且会丢弃 V7.2 真实多角色联审会签、翻锁对账与规程工作室，否决。
- **保留「本周三问」主 Tab 并把眼前生意盘做成第二个平行 Tab**：制造双重首页心智撕裂与双倍维护面，否决。
- **本期新增「任意单张综合 Excel 拆解器」与新的本地持久化写盘路由**：显著扩大信任与回归面，违反最小改动原则；改为「缺表优雅降级 + 既有 `数据源映射.json` + Day 0 零表会话起手 + 浏览器 `localStorage` 轻量摸底态」。

## Consequences

- **正向收益**：小老板前 10 秒零黑话、零周报压迫感即可掌握在谈/在手/探索全盘与跨季资金缺口；点开单子即可逐层进入真实 `quote-core.ts` 沙盒、原文高亮预览、V7.2 多角色联审会签与后台规程工作室；规程工作室改底线毛利率后实时传导回前台 L0/L2。
- **代价与约束**：
  - 注：单子抽屉查看原文的交互已由 [V9 跨页体验收口与单锚点导航](2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) 部分取代为抽屉内原地二级视图（`v8-drawer-original-view` + `← 返回单子详情`），不再叠开双层抽屉；首页顶栏在独立壳亦不再重复暴露配置入口。
  - 任何后续向 `HomeView` / `DealBoardHome` 新增 UI 必须同时维护 `V8_L0_BANNED_JARGON`、双语 EN 零中文与钱包—单卡同口径守恒。
  - `deal-board.ts` 对每份孤儿回款、跳过商机行与缺失金额必须写入 `unknowns`，禁止静默丢弃或用 `0` 占位。
  - 浏览器 `localStorage` 中的探索摸底勾选仅属当前浏览器轻量草稿，不跨设备同步、不写入工作区账本。
  - 未验证边界继续保留：接入远端模型凭据后的在线多轮流程遵循度、以及真实企业老板/真实经营数据下的可用性反馈。
