---
status: 已定性
opened: 2026-12-17
---

# 第一轮 UX/UI 设计与迭代：老板先看哪三眼

> 状态：已定性 ｜ 问题：第一轮「生意管家」的老板体验应该是什么？入口、首屏、三问层级、证据、追问与缺数据状态怎样组织，才能既短又可信，而不是一页数据后台？按阶段一 01–08 的实现序号，界面每一步应怎样累加？ ｜ 消费者：[阶段一计划](../../settled_issues/2026-12-17-00-v01-stage-one-plan.md) · [01 第一版 UX 实现](../../settled_issues/2026-12-17-01-first-version-ux.md) ｜ 产出的卡：[01 第一版 UX 实现](../../settled_issues/2026-12-17-01-first-version-ux.md) ｜ 结论：第一轮「本周三问」界面方向已按 01–08 实现并收口，设计演进、截图与未决问题留在本研究历史中，不再服务活跃消费者。 ｜ 归档：2026-12-18

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-17-ux-ui-first-version.md](2026-12-17-ux-ui-first-version.md) | 原型思路、首屏草案、第一版范围与验证计划 | 2026-12-17 |
| [2026-12-17-dsh-ui-capabilities.md](2026-12-17-dsh-ui-capabilities.md) | DSH 0.3.0-rc.2 可用的界面载体、导航与会话能力及限制 | 2026-12-17 |
| [2026-12-17-ux-ui-design-evolution.md](2026-12-17-ux-ui-design-evolution.md) | 按实现序号 01–08 累加的 UI/UX 设计与验证台账（活账） | 2026-12-17 |

## 资产

| 文件 | 作用 | 日期 |
|---|---|---|
| [round-one.html](round-one.html) | 第一轮界面设计（01–08 八个 tab，累加展示三问、证据、来源、节奏与验收） | 2026-12-17 |
| [round-one.png](round-one.png) | 第一轮 08「加固」tab 的 1440 宽静态截图 | 2026-12-17 |
| [screenshots/01-home.png](screenshots/01-home.png) | 01 实现后的真实 DSH 首页（隔离 harness，深色，1440×1000） | 2026-12-17 |
| [screenshots/01-data-drawer.png](screenshots/01-data-drawer.png) | 01 实现后的数据与口径抽屉（同上环境） | 2026-12-17 |
| [screenshots/01-risk-evidence.png](screenshots/01-risk-evidence.png) | 01 实现后的风险证据抽屉（同上环境） | 2026-12-17 |
| [screenshots/03-evidence-original.png](screenshots/03-evidence-original.png) | 03 实现后的证据原文原地预览（同上环境） | 2026-12-17 |
| [screenshots/04-xlsx-data-drawer.png](screenshots/04-xlsx-data-drawer.png) | 04 实现后的 xlsx 数据源与数据口径抽屉（xlsx 数据目录） | 2026-12-17 |
| [screenshots/05-l1-data-drawer.png](screenshots/05-l1-data-drawer.png) | 05 实现后的 L1 来源与跳过原因（临时 L1 数据目录） | 2026-12-17 |
| [screenshots/08-rules-warnings.png](screenshots/08-rules-warnings.png) | 08 实现后的规则警告（数据与口径底部，临时规则文件） | 2026-12-17 |

> round-one.html 直接用浏览器打开即可；`?step=1`–`?step=8` 打开对应实现序号，`?view=empty`、`?theme=dark`、`?expand=all`、`?drawer=figures`、`?drawer=data`、`?drawer=rhythm`、`?original=1` 等查询参数用于直接打开审查状态。
