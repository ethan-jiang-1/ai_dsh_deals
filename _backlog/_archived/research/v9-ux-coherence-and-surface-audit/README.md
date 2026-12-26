---
status: 已定性
opened: 2026-12-26
---

# V9 跨页体验收口与防困惑走查：从 V8 首页延伸到抽屉、配置中心、会话转化与右边 VIEW

> 状态：已定性 ｜ 归档：2026-12-26 ｜ 问题：V8.2 首页「眼前生意盘」已成型，但离开首页后的单子抽屉、配置中心/规程工作室、页间转化与会话右栏/副视图存在多代叠层割裂与直接 UX/UI 缺陷；如何系统盘点逐页现状并制定清晰收口路径，消除用户困惑？ ｜ 消费者：[V9 跨页体验收口、单锚点导航、人机唯一编码与底层缺陷闭环](../../settled_issues/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)（`已结`） ｜ 产出的卡：[2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md](../../settled_issues/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) ｜ 结论：2026-12-26 已完成 35 屏实机走查、DSH 源码与双规则引擎深潜及 6 轮单文件离线原型打磨，经用户拍板 4 项取舍后 Promote 为 V9 Feature 卡并全量落地归档，持久决定见 [V9 架构 Note](../../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)。

一句话总判断：**首页本身已经足够克制清晰，真正制造困惑的是「离开首页半步」**——用户一旦点进单子抽屉、配置中心/规程工作室、新/旧会话或右侧边栏 VIEW，就会穿越回 V1「本周三问」+ V2 会话融合 + V6.1 全幅配置中心 + V7.2 审单规程工作室四代功能的拼接层，产生命名打架、视图重复、内部细节直漏和直接交互 Bug。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| **直接动手试手感（V9 单文件离线 HTML 原型）** | [prototype/v9-coherence-prototype.html](prototype/v9-coherence-prototype.html) · [遍历说明](prototype/README.md) |
| **Pass #1 → Pass #5 截图自查、单锚点导航与视觉清晰度重构闭环** | [2026-12-26-v9-empathy-critique-and-refinement.md](2026-12-26-v9-empathy-critique-and-refinement.md) |
| 为什么「首页很好，离开首页就开始困惑」（4 类根因病灶） | [§一 总判断与根因画像](2026-12-26-v9-ux-coherence-and-surface-audit.md#一总判断与根因画像) |
| 首页与左栏框架的接缝问题 | [§二.1 首页「眼前生意盘」与左栏框架](2026-12-26-v9-ux-coherence-and-surface-audit.md#1-首页眼前生意盘与左栏框架) |
| 单子抽屉、原文抽屉与智能路由弹窗 | [§二.2 单子详情抽屉、原文抽屉与智能路由弹窗](2026-12-26-v9-ux-coherence-and-surface-audit.md#2-单子详情抽屉原文抽屉与智能路由弹窗) |
| 全站困惑最重区域：配置中心 / 规程工作室 / 原生 Settings | [§二.3 配置中心--审单规程工作室与原生-settings](2026-12-26-v9-ux-coherence-and-surface-audit.md#3-配置中心--审单规程工作室与原生-settings全站困惑最重区域) |
| 页间转化与会话页（空白 Hero、快捷菜单、活跃会话） | [§二.4 页间转化与会话页](2026-12-26-v9-ux-coherence-and-surface-audit.md#4-页间转化与会话页空白-hero--快捷菜单--活跃会话) |
| 右边 VIEW 三套平行副视图（伴读台 × 会话面板 × 决策研判） | [§二.5 右边-view-三套平行副视图](2026-12-26-v9-ux-coherence-and-surface-audit.md#5-右边-view-三套平行副视图伴读工作台--会话面板--顶部决策研判) |
| **底层地基深潜：DSH `0.3.0-rc.4` 边界、双套规则传导与 33-slot 影响矩阵** | [2026-12-26-v9-foundation-dsh-engine-contract-deep-dive.md](2026-12-26-v9-foundation-dsh-engine-contract-deep-dive.md) |
| Wave A / Wave B / Wave C 分层收口路径 | [§三 分层收口建议](2026-12-26-v9-ux-coherence-and-surface-audit.md#三分层收口建议wave-a--wave-b--wave-c) |
| 需要拍板的 4 个核心取舍问题 | [§四 待用户拍板的-4-个核心取舍问题](2026-12-26-v9-ux-coherence-and-surface-audit.md#四待用户拍板的-4-个核心取舍问题) |

## 材料

| 文件 / 资产 | 作用 | 日期 |
|---|---|---|
| [2026-12-26-v9-ux-coherence-and-surface-audit.md](2026-12-26-v9-ux-coherence-and-surface-audit.md) | 35 屏实机走查 + client 源码交叉核对后的逐页 UX/UI 缺陷台账、根因定位与分层收口方案 | 2026-12-26 |
| [2026-12-26-v9-foundation-dsh-engine-contract-deep-dive.md](2026-12-26-v9-foundation-dsh-engine-contract-deep-dive.md) | DSH `0.3.0-rc.4` 实码边界、双套规则参数归属与 5 项隐性引擎 Bug、数学守恒桥、33-slot/契约/E2E 影响矩阵及右栏下部行动舱规格 | 2026-12-26 |
| [2026-12-26-v9-empathy-critique-and-refinement.md](2026-12-26-v9-empathy-critique-and-refinement.md) | V9 原型 Pass #1 → Pass #5 视觉清晰度重构与导航收口记录（含单锚点空间契约、12 项老板视角消惑改造、利润拆解桥与 12 组 CDP 防回归断言） | 2026-12-26 |
| [prototype/v9-coherence-prototype.html](prototype/v9-coherence-prototype.html) | V9 单文件离线可交互体验原型（零外链、严格 CSP、直连真 `quote-core.ts` 与 `deals-workspace/生意管家/` 20 份文件、50 份原件，去重 24 条重复表行） | 2026-12-26 |
| [prototype/README.md](prototype/README.md) · [prototype/extract-data.ts](prototype/extract-data.ts) · [prototype/styles.ts](prototype/styles.ts) · [prototype/app.ts](prototype/app.ts) · [prototype/build.ts](prototype/build.ts) | 原型遍历指南、真实数据提取器、双主题样式、严格 TS 交互实现与单文件构建器 | 2026-12-26 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · [prototype/screenshots/](prototype/screenshots/) | 无头 Chrome CDP 端到端断言（12 组全绿、含单锚点去重门断言、0 报错、0 外链、0 溢出）与 12 张参考截图 | 2026-12-26 |

## 调研边界

- **走查与原型验证面**：基于隔离 `business-butler` 演示实例（`deals-workspace/生意管家/`，默认中文、`1440×900` 35 屏 + `390×844` 窄屏补测）与本机安装的 `@deepseek-ai/dsh@0.3.0-rc.4` 源码核查；V9 原型通过无头 Chrome CDP 12 组断言（含 `1440×900` 与 `390×844` 双视口、单锚点导航去重门、0 console error、0 外部请求）与 12 张高分目视复核截图。
- **落地与归档说明**：生产实现已通过 [V9 已结 issue](../../settled_issues/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) 全量落地（含 EN 零中文门禁、对抗审查与 14 张实机截图复核），持久架构决定见 [V9 架构 Note](../../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)；本研究目录已随 issue 同变更归档冻结（2026-12-26）。真实远端 LLM 多轮会话与真实外部企业 OAuth 连接器流继续作为未验证边界与独立授权门保留。
