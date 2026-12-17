---
status: 待落地
opened: 2026-12-17
---

# 首页三问与生意管家会话的数据源绑定

> 立卡：2026-12-17 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：proposed — [V0.1 单一公司数据目录](../../notes/proposed/architecture/2026-12-17-single-company-data-directory.md)

**问题与期望结果：** 老板打开「生意管家」侧栏时，应该看到自己当前公司工作区的三问答案，而不需要先改 profile 配置。当前首页是 root-scoped 面板，按 Host `deals-butler` 行的配置（默认演示目录）读一个固定 `dataDir`；而会话内工具读的是该会话工作区的 `生意管家/`。两者可能看到不同数据。
**当前情况：** 在 DSH `0.3.0-rc.2` 中，`main` keyed slot 是 root-scoped；客户端有 workspace/session 选择和文件读取服务；Host 端有 `workspaceFiles` 等面向 session 的服务。V0.1 为尽快有可见首页，先用 Host 行配置指向一个数据目录，并把这个不一致写进交付说明。
**未决问题（owner 2026-12-17 已决定）：** V0.1 用单一公司数据目录，`DEALS_DATA_DIR` 是统一设置；root `main` 面板保留，不做当前工作区自动发现、多公司/多工作区或会话内面板；直接追问入口不在 02。决定与替代方案见 [V0.1 单一公司数据目录](../../notes/proposed/architecture/2026-12-17-single-company-data-directory.md)。实现细节待做：tools 的 `DEALS_DATA_DIR` 回退、测试、文档同步。
**下一步：** 按 owner 决定实现 `DEALS_DATA_DIR` 的统一读取：会话工具在 preset 配置之后、工作区回退之前读环境变量；同步 DATA-CONTRACT/OPERATIONS/ARCHITECTURE/README 与测试；把 proposed Note 搬到 implemented，再关闭本卡。

**界面记录：** 本卡的界面变化按序号 02 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 首页用 Host 路由的现状见 [首页读只读 Host 路由](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)；没有历史否决记录。
- **证据：** 首页载荷与工具输出可以在同一演示数据上对齐；owner 2026-12-17 决定单一公司目录 + `DEALS_DATA_DIR`，实现待做；这是行为缺口，不是 UI 文案问题。

## 方案与取舍

- **单一公司目录：** `DEALS_DATA_DIR` 是 V0.1 的统一设置；`tools/harness.mjs start` 未设置时指向仓库演示目录。Host `deals-butler` 行的 `dataDir` 保留为高级覆盖；若只设置它，owner 必须在 preset `deals-tools` 行镜像同一目录，否则不保证两边一致。
- **会话工具解析顺序：** 调用参数 `dataDir`（只能工作区内）→ preset `deals-tools` 行 `config.dataDir` → `DEALS_DATA_DIR`（管理员受信任默认）→ `<workspace>/生意管家/`。环境变量不是模型可控参数。
- **面板：** 保留 root `main`；V0.1 不做当前工作区自动发现、多公司/多工作区、会话内面板或直接追问入口。
- **只读边界不变：** Host 路由仍不接受路径参数、不做写入；不改公共工具 schema；不把环境变量变成会话参数。

## 验收标准

- `DEALS_DATA_DIR` 设置时，首页 Host 路由与会话 `deals_*` 工具读同一目录；测试证明环境变量在 preset 配置之后、工作区回退之前生效。
- `pnpm check`、`pnpm probe:harness` 绿；`tools/harness.mjs start` 未设置时仍指向演示目录。
- `DATA-CONTRACT`、`OPERATIONS`、`ARCHITECTURE`、根 `README` 的读取面描述一致，不再把「两本账」写成当前已知缺口。
- 没有新增请求路径参数、写入面、对外动作、多公司/会话内面板或直接追问入口。
- 若只设置 Host `dataDir` 而不镜像 preset 配置，文档明确说明两边不保证一致。

## 关闭条件

实现、测试与文档同步完成；proposed Note 搬到 implemented；02 的 UI 记录（无 UI 变化也写）追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)；没有未说明的交叉。

## 落地记录

待开始；owner 2026-12-17 决定见 [V0.1 单一公司数据目录](../../notes/proposed/architecture/2026-12-17-single-company-data-directory.md)。开工后在这里记录变更、逐条验收结果、验证命令、审查与未验证边界；收口时补 `json issue-evidence` 和 `审查：` 行。

## 相关

- [框架初始交付](../_archived/settled_issues/2026-12-17-v01-framework-initial-delivery.md)
- [证据打开原文](2026-12-17-03-evidence-open-original.md)
