---
status: 推敲中
opened: 2026-12-17
---

# 首页三问与生意管家会话的数据源绑定

> 立卡：2026-12-17 ｜ 状态：推敲中 ｜ 类型：Feature ｜ 结论倾向：未定 ｜ 可关闭：否

**问题与期望结果：** 老板打开「生意管家」侧栏时，应该看到自己当前公司工作区的三问答案，而不需要先改 profile 配置。当前首页是 root-scoped 面板，按 Host `deals-butler` 行的配置（默认演示目录）读一个固定 `dataDir`；而会话内工具读的是该会话工作区的 `生意管家/`。两者可能看到不同数据。
**当前情况：** 在 DSH `0.3.0-rc.2` 中，`main` keyed slot 是 root-scoped；客户端有 workspace/session 选择和文件读取服务；Host 端有 `workspaceFiles` 等面向 session 的服务。V0.1 为尽快有可见首页，先用 Host 行配置指向一个数据目录，并把这个不一致写进交付说明。
**未决问题：** 老板应该有「一个公司目录」还是「多个公司/项目工作区」？首页应该以当前工作区、最近工作区还是显式配置为准？面板应留在全局 `main` 还是改为会话内视图？证据原文打开依赖哪条路径？
**下一步：** 等真实部署形态（单工作区还是多工作区、数据目录位置）明确后，在「插件配置固定目录」「首页主动读取当前工作区」「会话内面板」三条路线中选一条；结论更新 [首页读只读 Host 路由](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)。

**界面记录：** 本卡的界面变化按序号 02 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 首页用 Host 路由的现状见 [首页读只读 Host 路由](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)；没有历史否决记录。
- **证据：** 首页载荷与工具输出可以在同一演示数据上对齐，但当前不是同一个读取路径；这是行为缺口，不是 UI 文案问题。

## 相关

- [框架初始交付](../_archived/settled_issues/2026-12-17-v01-framework-initial-delivery.md)
- [证据打开原文](2026-12-17-03-evidence-open-original.md)
