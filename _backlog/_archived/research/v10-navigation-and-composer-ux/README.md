---
status: 已定性
opened: 2026-12-29
---

# V10 导航归位与输入框去噪：把设置放回「眼前生意」下方、彻底重做聊天输入框红框

> 状态：已定性 ｜ 问题：历史上已经历 9 个正式界面大版本（V1→V9）及 V9.1 体检，为何用户仍觉得「借全局设置页配生意管家很别扭」，且会话输入框红框里的 `[🔒 只读保护]` 与 `[📖 快捷]` 令人困惑？在 DSH `0.3.0-rc.4` 原生边界内如何彻底重构？ ｜ 消费者：[V10 落地 issue](../../settled_issues/2026-12-29-v10-navigation-and-composer-ux.md) ｜ 产出的卡：[2026-12-29-v10-navigation-and-composer-ux.md](../../settled_issues/2026-12-29-v10-navigation-and-composer-ux.md) ｜ 结论：2026-12-29 用户拍板全部 4 项决策（管家设置 / 3 Tab / 旧入口退场 / 多源方案 A）并已完成落地与双归档（见 [V10 架构 Note](../../../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md)） ｜ 归档：2026-12-29

一句话总判断：**两条痛点都不是「局部样式丑」，而是 V4–V9 期间留下的两处信息架构错位**——把业务级配置塞进了全局「设置」弹窗的二跳广告牌 + 左下角工具条；把产品级只读承诺和重复的命令菜单塞进了每条消息都在看的输入框底栏。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| **直接动手试手感（V10 离线可交互 HTML 原型）** | [prototype/v10-ux-prototype.html](prototype/v10-ux-prototype.html) · [体验说明](prototype/README.md) |
| **历史界面到底有几个版本（V1 → V9.1 完整谱系）** | [§一 历史界面版本谱系](2026-12-29-v10-navigation-and-composer-ux.md#一历史界面版本谱系v1--v91共-9-个正式大版本) |
| **反馈 1：左栏「眼前生意」下方设置入口 + 中间全幅 Tab 页** | [§二 反馈 1 推敲：业务设置归位左侧栏](2026-12-29-v10-navigation-and-composer-ux.md#二反馈-1-推敲把生意管家设置放到眼前生意下面--中间全幅-tab-页) |
| **反馈 2：彻底重做输入框红框（`只读保护` + `快捷`）** | [§三 反馈 2 推敲：重做聊天输入框红框](2026-12-29-v10-navigation-and-composer-ux.md#三反馈-2-深度-ux-推敲彻底重做输入框红框只读保护--快捷) |
| **DSH `0.3.0-rc.4` 原生实码证据** | [§二.2](2026-12-29-v10-navigation-and-composer-ux.md#2-dsh-030-rc4-原生实码核实) · [§三.2](2026-12-29-v10-navigation-and-composer-ux.md#2-dsh-030-rc4-实码核实两条干净原生通道) |
| **爆炸半径与待拍板的 4 个决策点** | [§五 爆炸半径门禁清单与待拍板决策](2026-12-29-v10-navigation-and-composer-ux.md#五爆炸半径门禁清单与待拍板-4-项核心决策) |

## 材料

| 文件 / 资产 | 作用 | 日期 |
|---|---|---|
| [2026-12-29-v10-navigation-and-composer-ux.md](2026-12-29-v10-navigation-and-composer-ux.md) | 历史 9 版谱系复盘、两大反馈第一性原理诊断、DSH `0.3.0-rc.4` 实码核实、V10 方案对比、爆炸半径与 4 项待拍板决策 | 2026-12-29 |
| [prototype/v10-ux-prototype.html](prototype/v10-ux-prototype.html) | V10 单文件离线可交互 HTML 基线原型（零外链、严格 CSP、直连 `deals-workspace/生意管家/` 真实数据与 `quote-core.ts`，支持 V10/V9 实时对照、命名/Tab/多源/暗亮主题切换） | 2026-12-29 |
| [prototype/README.md](prototype/README.md) · [prototype/build.ts](prototype/build.ts) | 原型体验指南与单文件构建器 | 2026-12-29 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · `prototype/screenshots/` | headless Chrome CDP 自动化断言脚本与本地视觉复核截图目录（PNG 由 `.gitignore` 保持本地） | 2026-12-29 |

## 调研边界

- **本轮范围**：仅产出研究文档与离线可交互原型，**不修改** `packages/`、`tools/`、`tests/`、`probes/`、`presets/` 生产代码。
- **验证面**：基于仓库现有源码、历史 9 版归档研究与本机安装的 `@deepseek-ai/dsh@0.3.0-rc.4` 客户端包源码核实；原型经 `prototype/check/e2e.ts`（headless Chrome CDP，`1440×900` 暗/亮色与 `390×844` 窄屏）及目视复核。
- **未验证**：用户最终审美与 4 项决策拍板；未动生产代码前，真机插件效果与全套 20 个关联测试/探针的迁移均待拍板 promote 为 issue 后实施。
