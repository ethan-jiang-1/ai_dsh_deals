---
status: 已定性
opened: 2026-12-28
---

# 对外根部 README、品牌叙事升级与视觉门面重塑：五类 DSH 风格样板与本仓实码盘点

> 状态：已定性 ｜ 问题：优秀 DSH 插件/发行版根部 README 有哪些成熟风格与生态底线？本仓当前根部 README、包内元信息、品牌标识、视觉资产与开源/私有门禁之间有哪些具体差距，该如何收敛为一套符合「生意管家」V9 真实能力的对外门面与可拍板方案？ ｜ 消费者：[2026-12-28-public-readme-and-brand-showcase.md](../../settled_issues/2026-12-28-public-readme-and-brand-showcase.md) ｜ 产出的卡：[2026-12-28-public-readme-and-brand-showcase.md](../../settled_issues/2026-12-28-public-readme-and-brand-showcase.md) ｜ 结论：已定性并完成落地——采用「风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑」的纯中文门面方案（沿用蓝青简约账本图标母题派生明暗 Hero Banner、采出 5 张 1440×900 合成演示实拍图、补齐仓根 MIT LICENSE 与顶层 assets/），随消费者卡结案一并归档冻结。 ｜ 归档：2026-12-28

当前仓根 [README.md](../../../../README.md) 仍停留在「生意管家 V0.1 · 阶段一已交付 · 三问首页」的开发便签形态，未能体现仓库已经落地的 V6.1–V9 产品能力（眼前生意盘 L0→L3 渐进深潜、纯 BigInt 6+1 生意原型经济核、局部性优先多角色联审会签、前台纯净跑单 ⇄ 后台规程工作室、单层抽屉原地原文视图、决策研判利润拆解桥与纯本单伴读台），也缺少 Hero Banner 与脱敏界面实拍图。同时，本仓与开源 DSH 插件发行版不同，存在 `UNLICENSED`、`@local/`、`ALLOWED_ROOT_DIRS` 与 `package-manifest.contract.test.ts` 等多处私有仓硬锁与机械门禁，因此需要把风格调研、实码差距与 6 项授权拍板集中收敛后交由 Owner 定夺。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 五类 DSH 插件 README 风格横向对比表（A–E） | [五类风格横向对比表](2026-12-28-dsh-readme-style-library-and-conventions.md#一五类风格横向对比表) |
| A–E 逐类适用画像、结构配方与避坑要点 | [逐类核心结构配方与取舍要点](2026-12-28-dsh-readme-style-library-and-conventions.md#二逐类核心结构配方与取舍要点) |
| 不挑风格的 DSH 生态 7 条共性底线与 5 分钟选型树 | [生态 7 条共性底线](2026-12-28-dsh-readme-style-library-and-conventions.md#三不挑风格的-dsh-生态-7-条共性底线) · [选型决策树](2026-12-28-dsh-readme-style-library-and-conventions.md#四5-分钟选型决策树) |
| 本仓 7 项实码现状盘点（叙事滞后、命名与图标优势、私有硬锁等） | [本仓 7 项实码现状盘点](2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md#一本仓-7-项实码现状盘点改造前事实基线) |
| 必守门禁与历史 Agent Notes 约束 | [机械门禁与历史决定约束](2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md#二本仓机械门禁与历史-agent-notes-约束清单) |
| 「A 为骨 + C 为魂 + B 补安装防坑」9 段蓝图与 5 张实拍清单 | [风格选型与 9 段推荐蓝图](2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md#三风格选型与根部-readme-9-段推荐蓝图) |
| 待 Owner 拍板的 6 项核心决策（含选项与推荐） | [待 Owner 拍板的 6 项核心决策](2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md#四待-owner-拍板的-6-项核心决策) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-28-dsh-readme-style-library-and-conventions.md](2026-12-28-dsh-readme-style-library-and-conventions.md) | 提炼 DSH 插件与开源 AI 桌面项目的五类根部 README 风格（A–E）、生态 7 条共性底线与跨仓 5 分钟选型决策树 | 2026-12-28 |
| [2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md](2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md) | 对本仓根部 README、包内元信息、蓝青账本图标、视觉资产、门禁红线与私有/开源冲突做只读实码盘点，并给出 V9 9 段门面蓝图、5 张实拍清单与 6 项待拍板决策 | 2026-12-28 |

## 调研边界

- 本轮参考了兄弟 DSH 插件仓已归档的 README 风格调研方法与 DSH 上游生态实践（正文仅作一般性引用，不建立跨仓相对链接或本机私有路径）。
- 对本仓的盘点均为只读核验，未修改 `README.md`、`AGENTS.md`、`packages/`、`checks/`、`tests/`、`presets/deals.patch.yml` 或任何 DSH profile，未新建顶层目录 `assets/` 或 `LICENSE`，也未执行 `git commit` / `git push`。
- 蓝图中提到的 `assets/`、`LICENSE` 等尚不存在的目标路径均以行内代码反引号标注，不写成可点击死链。
