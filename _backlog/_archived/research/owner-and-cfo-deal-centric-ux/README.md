---
status: 已定性
opened: 2026-12-26
---

# 老板视角 × CFO 视角：告别「周报节拍」、回到「眼前几单生意」的用户体验研究

> 状态：已定性 ｜ 归档：2026-12-26 ｜ 问题：当前首页以「本周三问 / 本周晨报 / 周报节奏」为入口，反而用时间节拍抢走了老板注意力、且把同一单生意切碎在不同问题块里；从真实小老板（眼前几单生意一目了然：在探索/在谈、正在做/待回款、过去已结）与 CFO/财务（真钱、全成本、现金流与风控）双视角出发，产品体验到底应该按谁的心智组织，如何自然回答「该不该探索、该不该做、赚不赚钱、有没有机会、钱回不回得来」？ ｜ 消费者：[V8 眼前生意盘与渐进深潜](../../settled_issues/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)（`已结`） ｜ 产出的卡：[V8 眼前生意盘与渐进深潜](../../settled_issues/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) ｜ 结论：2026-12-26 已完成四轮 UX 推敲（V8.2 原型通过 CDP 断言与 10 张截图目视复核）及底层引擎实码审计，确立「小老板的皮 × CFO 的骨、L0→L3 渐进深潜、绝不连孩子带盆泼掉 V6.1/V7.2 全部流程资产」并由 Owner 拍板 3 项取舍；对应 Feature issue 已全量落地并同变更归档。

## 一句话方向判断（初稿，待用户拍板）

**不要二选一，而是「小老板的眼睛 × CFO 的脑子」，并按「L0 照顾人 → L1 简明账 → L2 专业深潜 → L3 角落定制」渐进展开**：首页大门与信息组织必须 100% 顺着小老板的**「眼前生意盘」**（按单子生命周期一眼看清 **在谈/待拍板 · 正在做/等回款 · 在探索/观望 · 过去已结**），彻底把「本周三问 / 周报节奏 / 规则与血缘」请下主门面；只有当老板点开某单并主动说“我有兴趣看细节/按规矩过一遍”时，才平滑展开 CFO 谈判沙盒、4 关审单查漏、探索摸底清单与回款核对提纲。

**先打开这个（V8 单文件离线可交互体验原型）：[prototype/owner-deal-desk-v8.html](prototype/owner-deal-desk-v8.html)**（零外部请求、严格 CSP，内嵌仓库真实 `deals-workspace/生意管家` 14 单生意、56 份已核对原件与真实 `quote-core.ts` BigInt 整数算账引擎；支持浅/深色、日常扫盘 vs 第 0 天零表冷启动、L0→L1→L2→L3 全链路可交互遍历）。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| **直接动手试手感（V8 离线 HTML 原型）** | [prototype/owner-deal-desk-v8.html](prototype/owner-deal-desk-v8.html) · [遍历说明](prototype/README.md) |
| 现状痛点拆解：为什么「本周三问 / 周报节奏」让老板头疼、演示数据里的单子怎么被切碎 | [§一 现状病灶诊断](2026-12-26-owner-and-cfo-mental-models.md#一现状病灶为什么本周三问--周报节奏让老板头疼) |
| 外部调研：小微老板每天真看什么 vs. CFO/财务看生意的底层框架与视角对照表 | [§二 小老板 vs. CFO 视角调研](2026-12-26-owner-and-cfo-mental-models.md#二多源调研小老板与-cfo财务到底怎么看一单生意) |
| 模拟访谈实录：3 位不同业态小老板 + 1 位外包 CFO 打开工具时的真实心声（拟真推演） | [§三 四角色模拟访谈](2026-12-26-owner-and-cfo-mental-models.md#三四角色模拟访谈打开页面后前-30-秒的内心独白) |
| 核心体验结论：「小老板的皮 × CFO 的骨」+ 单子全生命周期四问 + 周报节拍退位方案 | [§四 核心体验结论](2026-12-26-owner-and-cfo-mental-models.md#四核心体验结论小老板的皮--cfo-的骨) |
| 三种候选信息架构对比（纯 UX 线框与取舍，不谈技术） | [§五 三种候选体验方向](2026-12-26-owner-and-cfo-mental-models.md#五三种候选体验方向纯-ux-对比) |
| **二轮深挖**：小老板前 10 秒心理现场、L0→L3 渐进深潜模型、Day 0 零表冷启动、现存 11 组黑话大白话翻译表、4 条自然转场剧本与 3 大排雷 | [二轮深挖：初见照顾人，问细节再进专业流程](2026-12-26-empathy-first-and-progressive-depth.md) |

## 材料

| 文件 / 资产 | 作用 | 日期 |
|---|---|---|
| [2026-12-26-owner-and-cfo-mental-models.md](2026-12-26-owner-and-cfo-mental-models.md) | 首轮用户心智与 UX 调研正文：现状体验诊断、小老板 vs. CFO 外部调研、四角色拟真访谈、核心体验主张、三种候选 IA 与待拍板问题 | 2026-12-26 |
| [2026-12-26-empathy-first-and-progressive-depth.md](2026-12-26-empathy-first-and-progressive-depth.md) | 二轮深挖正文：小老板初见心理与放弃率机制、「高情商懂财务副手」隐喻、L0→L3 四层渐进深潜、Day 0 零表冷启动、现存文案黑话净化表与四条转场剧本 | 2026-12-26 |
| [2026-12-26-v8-empathy-critique-and-v8-1-tuning.md](2026-12-26-v8-empathy-critique-and-v8-1-tuning.md) | 三轮换位自审与 V8.1 调优：对 V8 首版揪出 7 处小老板与 CFO 真实盲区（¥840万未排期对账、非报价单粗算沙盒、四列看板、单内顺口问管家、叠加全盘资金提醒、活态四关拍板、Day 0 纯净起步）并落地升级 | 2026-12-26 |
| [2026-12-26-v8-2-ultimate-craft-polish.md](2026-12-26-v8-2-ultimate-craft-polish.md) | 四轮极致打磨（V8.2）：1.5 秒一句定心总定调、按需展开未来回款进账轴、0.3 秒卡片微视觉标尺、沙盒理想vs老账双标尺与明早谈单底牌一页纸、单间扑克牌连翻与沉浸预览 | 2026-12-26 |
| [2026-12-26-data-and-engine-support-audit.md](2026-12-26-data-and-engine-support-audit.md) | **Promote 前置底层数据与引擎实码审计**：揪出跨季合同/回款被截断、历史毛利率未解析、缺 Host `dealBoard` 单一事实源、L1 缺合同归属、与 V6.1/V7.2 零影子复用接线及 Wave 1–3 推进蓝图 | 2026-12-26 |
| [prototype/owner-deal-desk-v8.html](prototype/owner-deal-desk-v8.html) | **V8.2 单文件离线可交互 HTML 体验原型**（零外部请求、严格 CSP、直连真 `quote-core.ts` 与 14 单真实样例 + 56 份原文证据） | 2026-12-26 |
| [prototype/README.md](prototype/README.md) · [prototype/extract-data.ts](prototype/extract-data.ts) · [prototype/styles.ts](prototype/styles.ts) · [prototype/app.ts](prototype/app.ts) · [prototype/build.ts](prototype/build.ts) | V8 原型遍历指南、真实数据提取器、样式表、交互视图与单文件构建器 | 2026-12-26 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · [prototype/screenshots/](prototype/screenshots/) | 无头 Chrome CDP 端到端断言（0 JS 异常、0 外部请求、0 横向溢出、L0 零黑话、真算账重算验证）与 10 张参考截图 | 2026-12-26 |

## 调研边界与下一步说明

- **本轮边界**：研究阶段仅产出原型与文档，正式实现见 [已结 issue](../../settled_issues/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) 与 [架构 Note](../../../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)；模拟访谈已明确标注为基于公开调研的拟真推演，不冒充真人实测记录。
- **归档说明**：已随 V8.2 落地收口整目录归档冻结（2026-12-26）。
