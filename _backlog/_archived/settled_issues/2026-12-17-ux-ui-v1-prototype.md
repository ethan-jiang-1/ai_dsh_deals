---
status: 已结
opened: 2026-12-17
---

# 第一版 UX/UI 原型与界面方向

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：并入已有 ｜ 可关闭：是

去向：proposed — [阶段一计划](../../issues/2026-12-17-00-v01-stage-one-plan.md) · [01 第一版 UX 实现](../../issues/2026-12-17-01-first-version-ux.md) · [UI/UX 设计演进](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)

**问题与期望结果：** 框架已交付，但老板打开「生意管家」后看到的仍是一页偏工程化的三问快照：页首先出现标题、只读标记和数据条，再进入很长的卡片；三问的答案、证据、未知与下一步之间没有明确的阅读顺序，首页与「生意管家」会话也像两个产品。2026-12-17 用户要求先不进入插件细节，先在第一版 UX/UI 上讲清楚「老板怎么用、先看到什么、怎么看证据、怎么追问」。期望得到一份可评审的原型方向与第一版界面草案，之后才决定原型保真度和是否进入实现。
**当前情况：** 现有首页面板（`src/client/index.js`）已有三问、证据摘录、未知、假设、来源与刷新/失败态；产品、架构与证据合同已落地。UI/UX 评审遗留（周环比/回款证据、演示数据标识等）在[后续内容迭代](2026-12-17-post-framework-review-iteration.md)；首页与会话的数据源绑定仍在[首页工作区绑定](../../issues/2026-12-17-02-home-workspace-binding.md)；证据点开原文仍未实现（[证据打开原文](../../issues/2026-12-17-03-evidence-open-original.md)）。尚无浏览器视觉观察。
**未决问题：** 第一版的主入口是「本周简报页」「会话」还是两者同一体验？首屏是三问一览、逐问展开，还是一问一页？证据用什么方式呈现、在哪个层级？「追问」如何从面板接到生意管家会话，是否受工作区绑定阻塞？报价多于一笔、或首页读不到数据时如何降级？首版做到什么交互深度、用什么原型保真度和验证方式？
**下一步：** 第一轮可点击设计已落在 [round-one.html](../../research/ux-ui-v1-prototype/round-one.html)（01–08 八个 tab）；研究材料见 [原型方向草案](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-first-version.md)，DSH 能力依据见 [界面能力调研](../../research/ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md)。请用户 review 原型后确认研究材料第 14 节的方向问题。阶段一实现卡是 [01 第一版 UX 实现](../../issues/2026-12-17-01-first-version-ux.md)，顺序见 [阶段一计划](../../issues/2026-12-17-00-v01-stage-one-plan.md)；本卡是设计/决策输入，不占执行序号。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** [首页读只读 Host 路由](../../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md) 决定首版先做 root 面板读 Host 路由，不引入会话级面板；本轮 UX 研究可以提出改变该决定的条件，但不能把它当作已允许的改动。[数字由代码算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md) 与 [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) 仍是硬边界。
- **相关：** [首页工作区绑定](../../issues/2026-12-17-02-home-workspace-binding.md) · [证据打开原文](../../issues/2026-12-17-03-evidence-open-original.md) · [后续内容迭代](2026-12-17-post-framework-review-iteration.md) · [产品意图](../../../docs/product/PRODUCT.md)

## 方案与取舍

研究草案推荐的候选方向（待用户确认，不是实施授权）：

- 第一版以 root `main` 面板的「本周三问」简报页为入口；三问答案在一屏内同时出现，细节、证据、假设按需展开。
- 面板按答案层 → 依据层 → 证据抽屉分层；抽屉只展示摘录与出处，不做无法兑现的「打开原文」；演示数据和未知要显眼。
- 面板负责「看」，会话负责「问」。DSH 已有从面板发起带 `agentPreset` 与预填 `prompt` 的会话跳转能力，但首页与会话读的数据源尚未统一；是否把直接追问纳入第一版待用户拍板。
- 不采用：数据看板、聊天优先入口、一问一页（可作为后续下钻）、把工作区绑定与原文打开一起塞进第一版。

详细理由、界面草案与待拍板项见 [原型方向草案](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-first-version.md)。

## 验收标准

（待用户确认方向后补齐。）

## 关闭条件

用户确认第一版 UX/UI 方向，研究结论与产出卡落位；若决定进入实现，另开实现任务，不以本卡替代验收。
