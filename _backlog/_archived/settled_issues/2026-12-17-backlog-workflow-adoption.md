---
status: 已结
opened: 2026-12-17
---

# 研发 backlog 工作流落地（参考 ai_dsh_deep_research）

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [backlog README](../../README.md) · [DSH 原生 Agent Notes](../../../notes/implemented/process/2026-12-17-dsh-native-notes-and-gates.md)

**问题与期望结果：** 生意管家要走敏捷迭代，框架落地前需要一套能长期追踪问题、证据、结论与去向的 backlog。它要支持普通 issue、bug、研究、方法和触发条件，状态可翻转、索引可维护、结构可机检。用户 2026-12-17 要求参考 `ai_dsh_deep_research/_backlog` 的做法建立本仓 backlog。
**当前情况：** 已读参考仓的入口、AGENTS、issues/bugs/research/methods 模板与脚本。本仓当前没有 backlog，也没有产品代码。DSH 运行版本为 `0.3.0-rc.2`，本仓正在新建。
**未决问题：** 是否一开始就启用参考仓的 L1/L2 冷归档账本与 `backlog:gc`。本卡先采用工作树归档 + Git 历史；归档增长到需要出树时再引入，不预先造一个没有消费者的账本。
**下一步：** 落盘 `_backlog` 目录、协议、卡片模板、方法与工具；用 `pnpm backlog:verify` 验证；把当前产品缺口登记为活跃卡。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 本卡最初落在已被删除的 ADR-0004；用户随后要求持久决定回到 DSH 原生 notes，流程以 [DSH 原生 Agent Notes](../../../notes/implemented/process/2026-12-17-dsh-native-notes-and-gates.md) 为准。
- **范围：** 只落本仓研发 backlog，不做通用 issue tracker，不做多租户，也不把 backlog 变成实施前置门。

## 方案与取舍

- 采用参考仓的状态机与卡片语言：issue `推敲中 / 待落地 / 等人拍板 / 已结`，bug `排查中 / 修复就绪 / 修复落地 / 等人拍板 / 已修`，研究题 `调研中 / 已定性`。
- 保留 `issues/`、`bugs/`、`research/`、`methods/`、`triggers.md`、`_archived/{settled_issues,suspended_issues,fixed_bugs,suspended_bugs,research}` 结构。
- backlog 只做推敲；持久决定按用户后续指示改用 DSH 原生 `notes/`，术语归 `GLOSSARY.md`，现行行为归 `docs/`。不再保留 `docs/adr/` 这一套决定账本。
- 用 `checks/backlog.mjs` 实现结构检查与 BUG 取号；不引入参考仓的 `ledger.json`、`backlog:gc` 与冷归档，直到有实际归档量。

## 验收标准

- `_backlog/` 的入口、协议、五个分类目录与归档池全部在场，链接可解析。
- 新 issue/bug/research 卡片有模板、frontmatter 字段顺序、状态行镜像与翻转守卫。
- `pnpm backlog:verify` 能检查形状、ready 门工件与索引；`pnpm backlog:next-bug-id` 能取下一个 BUG 编号。
- `pnpm verify` 包含 backlog 检查；根 `AGENTS.md` 与 `README.md` 指向这套流程。
- 初始产品缺口已登记为活跃卡，后续迭代可直接使用。

## 验收记录

- `_backlog` 的入口、协议、issue/bug/research/methods/triggers 与归档池均在场；`pnpm backlog:verify` 通过。
- `pnpm verify` 已包含 backlog、Agent Note 与本地链接检查；`checks/backlog.mjs` 负责形状检查与 BUG 取号。冷归档账本仍按本卡取舍暂不启用。
- 用户后续明确的持久决定载体是 DSH 原生 Agent Notes；本卡的 backlog 工作流保留，但不再以 `docs/adr/` 为决定载体。书面结论见 [DSH 原生 Agent Notes](../../../notes/implemented/process/2026-12-17-dsh-native-notes-and-gates.md)。
- `docs/`、根 `AGENTS.md`、`README.md`、backlog 方法与活跃卡已改链到 `notes/`。

## 关闭条件

上述验收项全部通过并记录验证命令；本卡从 `待落地` 翻为 `已结` 并归档。若因用户改主意而停止，转 `叫停` 归档并写清未完成项。
