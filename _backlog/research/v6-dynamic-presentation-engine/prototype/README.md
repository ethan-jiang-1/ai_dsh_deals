# V6 自适应动态呈现引擎 · 单文件离线 HTML 底站

> 从 [V6 研究题名页](../README.md) 或 [V6 架构规格](../2026-12-21-v6-dynamic-presentation-engine.md) 进入。本原型为**零外部请求、严格 CSP 的单文件离线 HTML 底站**（`presentation-engine-v6.html`），直连仓库真实零依赖 `packages/dsh-deals-butler/src/engine/quote-core.ts`、`risks.ts`、`rules-core.ts` 与演示工作区 `deals-workspace/生意管家` 真实快照，并内嵌 6 类封闭正交商业基底的 BigInt 算子库与 8 积木通用渲染引擎。

## 3 分钟体验走查路线

1. **回归零误差验证（#1 定制交付）**：打开后默认展示仓库真实夹具 `BJ-2026-1201 江北机场智慧运维一期`，核对真实毛利率 `8.86%`、判定「不能接」与反自欺历史人天预警，与 V5 正式引擎 1 分不差。
2. **切遍 5 类跨度极大生意（左栏切换）**：依次点选 `设备贸易 (DEAL-EPC-204)` → `订阅 SaaS (DEAL-SAAS-308)` → `驻场 T&M (DEAL-TM-412)` → `定制 OEM (DEAL-OEM-509)` → `混合拆包 (DEAL-COMP-601)`，观察**同一套 8 积木渲染引擎**如何随单子性质动态切换红线量纲（毛利率% / 静态回本月数 / 平衡起订量）、筹码滑块、现金流瀑布与敏感度矩阵——无任何无关字段干扰。
3. **验证「交叉补贴陷阱」与「砍单冲击」**：
   - 在 `DEAL-COMP-601 滨海港混合大单` 中切换「3 年运维订阅子包：不可撤销锁约」开关，观察实锁毛利率与判定瞬间翻转；
   - 在 `DEAL-OEM-509` 中点击「客户砍单到 800 台」，观察开模/NRE 摊销立刻击穿红线。
4. **验证 100% Guaranteed Match（未知长尾强制兜底）**：点击 `DEAL-TAIL-999 跨境出海 GMV 抽佣代运营`，观察系统自动触发第 6 类保底合同、不填假 0、把退货率与对账周期标为「待核实」，并可点「模拟原生 `ask_user` 澄清」与顶部「切换镜头」。
5. **体验 3 种 DSH 原生承载面**：顶部切换「对话流 (`tool.call.toolview`)」粘贴任意一段新单口述立即算账并点击「在决策研判展开完整沙盒 →」跳转；再切换「双单分屏 (`sidebar.right`)」并排对照两笔不同性质单子；点击「协议 & 蓝图」核验实时 `PresentationSpecV2` JSON 与可复制的只读 `规则.json` 片段。

## 重建与自动化验证命令

```sh
node _backlog/research/v6-dynamic-presentation-engine/prototype/build.ts
node _backlog/research/v6-dynamic-presentation-engine/prototype/check/e2e.ts
```

## 参考截图索引（10 张）

- [01-fixed-delivery-real-bj1201.png](screenshots/01-fixed-delivery-real-bj1201.png) — #1 定制交付（真夹具 `BJ-2026-1201` 窄中栏回归验证）
- [02-trade-epc-cashflow-matrix.png](screenshots/02-trade-epc-cashflow-matrix.png) — #2 设备分销背靠背贸易（峰值垫资瀑布 + 账期×返点热力矩阵）
- [03-recurring-saas-payback.png](screenshots/03-recurring-saas-payback.png) — #3 订阅 SaaS（回本周期标尺 + 假 3 年真 1 年陷阱）
- [04-time-material-staffing.png](screenshots/04-time-material-staffing.png) — #4 按人月驻场 T&M（综合费率毛利 + 闲置率矩阵）
- [05-milestone-oem-cut-order.png](screenshots/05-milestone-oem-cut-order.png) — #5 定制 OEM（点击砍单 800 台实时 BigInt 爆红）
- [06-composite-cross-subsidy-trap.png](screenshots/06-composite-cross-subsidy-trap.png) — #6 混合拆包大单（多子包独立核算揭穿交叉补贴陷阱）
- [07-longtail-guaranteed-fallback.png](screenshots/07-longtail-guaranteed-fallback.png) — #6 未知长尾单强制兜底（100% Guaranteed Match + 待核实缺口）
- [08-chat-toolview-adhoc-paste.png](screenshots/08-chat-toolview-adhoc-paste.png) — DSH `tool.call.toolview` 粘贴任意新单实时路由与摘要卡
- [09-compare-sidebar-dark.png](screenshots/09-compare-sidebar-dark.png) — 暗色主题 + 右栏双单分屏对照
- [10-spec-inspector-and-blueprint.png](screenshots/10-spec-inspector-and-blueprint.png) — `PresentationSpecV2` 协议透视与只读 `规则.json` 蓝图片段

## 边界声明

- 本原型仅用于 V6 架构评审与交互拍板，**不是**正式 DSH 插件落地；未改动 `packages/`、`presets/*.patch.yml`、`tools/`、`docs/`、`notes/` 或任何 DSH profile。
- `BJ-2026-1201` 为真实演示工作区快照驱动；其余 6 笔高跨度样本为本地确定性商业试金石，未连接远端 LLM 或任何企业外部账号。
