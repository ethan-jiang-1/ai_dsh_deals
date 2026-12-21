---
status: 调研中
opened: 2026-12-21
---

# V6 自适应动态呈现引擎：按单子性质驱动的 6 类封闭基底与声明式画布底站

> 状态：调研中 ｜ 问题：V1–V5 把所有单子硬套进「工程集成报价表单」（人天/质保/垫资/首付），换到贸易背靠背、SaaS 订阅、驻场 T&M、OEM 定制生产或混合大单时既出现无关字段又丢掉真正死穴；V6 要在不违反「数字代码算、零录入只读、零外部依赖、每单必有至少一个 Match 不做无限长尾」的前提下，构建按单子性质动态装配的声明式呈现引擎，并摸清 DSH `0.3.0-rc.4` 界面与后台原生的完整支撑边界 ｜ 消费者：[2026-12-21-v6-adaptive-deal-economics-and-canvas.md](../../issues/2026-12-21-v6-adaptive-deal-economics-and-canvas.md) ｜ 产出的卡：[2026-12-21-v6-adaptive-deal-economics-and-canvas.md](../../issues/2026-12-21-v6-adaptive-deal-economics-and-canvas.md) ｜ 结论：保留「6 类封闭正交基底 + 100% 保底覆盖 + 统一声明式画布」产品内核，经 2026-12-21 红队实码审计重塑为 V6.1 深模块架构（纯 BigInt 经济核与双语 6 积木渲染分离、`≤ 8 KB` 紧凑规范载荷、真实复合子包算子与反自欺通用兜底、零 hack `uiConversation.views.register` 跨视图聚焦跳转），已获用户授权直接落入 `packages/`

**先打开这个（V6 单文件离线 HTML 底站）：[prototype/presentation-engine-v6.html](prototype/presentation-engine-v6.html)**（零外部请求、严格 CSP，直连仓库真实 `quote-core.ts` / `risks.ts` / `rules-core.ts` 与 `deals-workspace/生意管家` 真实快照；同一套 8 积木通用渲染引擎驱动 6 类封闭基底 + 1 笔未知长尾单强制兜底共 7 笔样本，支持 3 种 DSH 承载面切换、实时粘贴新单路由测试、原生 `ask_user_question` 缺参澄清模拟、只读 `规则.json` 蓝图片段导出与 `PresentationSpec` JSON 协议透视）。

## 界面版本脉络

| 版本 | 研究题目录 | 离线 HTML 底站 | 核心主题 |
|---|---|---|---|
| V1 | [ux-ui-v1-prototype](../../_archived/research/ux-ui-v1-prototype/README.md) | `round-one.html` | 第一版三问简报与证据抽屉 |
| V2 | [boss-first-minute](../../_archived/research/boss-first-minute/README.md) | `prototype-v2/` | 老板第一分钟与右栏试算 |
| V3 | [session-management-fusion](../../_archived/research/session-management-fusion/README.md) | `prototype/` | 新会话融合与投影胶囊 |
| V4 | [executive-shell-and-workbench-ux](../../_archived/research/executive-shell-and-workbench-ux/README.md) · [connector-data-intake-and-hybrid-ledger](../connector-data-intake-and-hybrid-ledger/README.md) | `executive-cockpit-v4.html`、`hybrid-connectors-prototype.html` | 专属外壳去噪、四区协同与连接器分层 |
| V5 | [v5-decision-desk-and-workbench-elevation](../../_archived/research/v5-decision-desk-and-workbench-elevation/README.md) | `decision-desk-v5.html` | 决策研判取代轨迹、非首页工作台精修与默认模型继承 |
| **V6** | **本目录** | [prototype/presentation-engine-v6.html](prototype/presentation-engine-v6.html) | **6 类封闭正交商业基底 + 100% Guaranteed Match 路由器 + BigInt 经济算子 + 8 积木声明式动态呈现引擎** |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-21-v6-dynamic-presentation-engine.md](2026-12-21-v6-dynamic-presentation-engine.md) | V6 完整架构规格：5 项核心拍板、6 类正交基底与 3 段必中路由器、L1 BigInt 算子库、L2 `PresentationSpec` IR（8 积木白名单）、DSH `0.3.0-rc.4` 界面与后台实码支持审计与正式落地分期 | 2026-12-21 |
| [prototype/presentation-engine-v6.html](prototype/presentation-engine-v6.html) | V6 单文件离线可交互 HTML 底站（严禁覆盖 V5） | 2026-12-21 |
| [prototype/README.md](prototype/README.md) | 底站使用说明、3 分钟走查路线、重建与 CDP E2E 命令、10 张参考截图索引 | 2026-12-21 |
| [prototype/extract-snapshot.ts](prototype/extract-snapshot.ts) · [prototype/generated-data.ts](prototype/generated-data.ts) | 调用真实引擎提取 `BJ-2026-1201` 真实演示快照、全部已验证原件与规则口径 | 2026-12-21 |
| [prototype/economics-core.ts](prototype/economics-core.ts) · [prototype/samples.ts](prototype/samples.ts) | 零依赖 BigInt 6 类经济算子原型（#1 直连真 `quote-core.ts`）、3 段必中路由器、`PresentationSpec` 编译器/白名单校验器与 7 笔高跨度试金石样本 | 2026-12-21 |
| [prototype/widgets.ts](prototype/widgets.ts) · [prototype/styles.ts](prototype/styles.ts) · [prototype/app.ts](prototype/app.ts) · [prototype/build.ts](prototype/build.ts) | 8 积木声明式渲染器（full / toolview / sidebar 三密度共用）、响应式容器查询样式、DSH 承载面模拟器与严格 CSP 单文件构建器 | 2026-12-21 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · [prototype/screenshots/](prototype/screenshots/) | headless Chrome CDP 端到端断言（0 异常、0 外链、7 笔单子全匹配、真 `quote-core` 零误差、窄/宽零溢出、滑块重算与交叉补贴捕获）与 10 张参考截图 | 2026-12-21 |
