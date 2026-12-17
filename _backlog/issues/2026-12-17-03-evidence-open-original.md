---
status: 推敲中
opened: 2026-12-17
---

# 证据从面板点开真实原文

> 立卡：2026-12-17 ｜ 状态：推敲中 ｜ 类型：Feature ｜ 结论倾向：未定 ｜ 可关闭：否

**问题与期望结果：** 信任机制要求每条结论的证据能点开回到原文：表格哪一行、邮件第几段、纪要哪一句。当前三问首页会展示出处坐标与摘录，摘要可展开，但还不能从面板直接打开原件。老板需要能核对，而不是只能相信摘录。
**当前情况：** 引擎的证据结构包含 `file / locator / excerpt / verified`；原始文本的摘录已校验存在。Host 路由只返回摘要与摘录。DSH 有 workspaceFiles、Session 文件打开等能力，但 root-scoped 面板没有自然的 session 上下文；这与 [首页工作区绑定](2026-12-17-02-home-workspace-binding.md) 是同一个根问题。
**未决问题：** 是在面板内嵌预览、跳转到文件面板，还是打开对应会话？权限与来源校验怎么兜底？证据摘要是否足够，还是必须完整显示原句？飞书/邮箱接入后如何处理远程原文？
**下一步：** 等工作区绑定路线确定后，复用同一服务实现「点开证据」；在此之前不在 UI 中放不能兑现的按钮。验收时应能记录证据点击率（另见验收指标卡）。

**界面记录：** 本卡的界面变化按序号 03 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 只读边界见 [V0.1 只读](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)；首页现状见 [首页读只读 Host 路由](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)。
