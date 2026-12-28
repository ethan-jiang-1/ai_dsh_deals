---
name: backlog-sweep
description: 用户说「收口 / 告一段落」或一段工作结束时清扫活跃 backlog：归档已结 issue、已修 bug 和无活跃消费者的 research，并同步两侧索引。
whenToUse: 用户说「收口」「告一段落」「把 backlog 打扫干净」之类的话，或准备宣布一段工作结束、发现已完成的卡仍在活跃区时。
---

# Backlog 收口清扫

**Input:** 活跃 `_backlog/` + 收口指令或工作结束信号。
**Output:** 活跃区只剩还在办的事；已结 issue、已修 bug、无活跃消费者的 research 归清；活跃/归档索引一致；`pnpm backlog:verify` 绿。

平时每次落地/修复已在同一次变更归档；这里兜住漏掉的、跨轮完成的与失去消费者的 research。不要因为收口重开或改写已归档卡。

1. **列出现有活跃项：** `_backlog/issues/README.md` 的活跃卡、`_backlog/bugs/README.md` 活跃索引、`_backlog/research/README.md` 的活跃题名页（读 `消费者`）。以盘上/索引为准，不从记忆挑卡名；缺证据/fail/blocked/human-pending 的留在活跃区。
2. **归档已落地 issue：** 按 [issue-to-landing](issue-to-landing.md) 第 5 节 `可关闭：是`、`status: 已结`，`git mv` 到 `_backlog/_archived/settled_issues/`，更新活跃与归档 index。
3. **归档已修 bug：** 有完整 `json fix-evidence`、`审查：`、`去向` 的 `修复落地` 卡，逐张 `pnpm bug:archive <BUG-ID>`（工具更新双索引）；不能只归一半。
4. **归档无消费者的 research：** 读每张活跃题名页 `消费者`；全部已结或不再需要时，整目录 `git mv` 到 `_backlog/_archived/research/<slug>/`，补 `> 归档：YYYY-MM-DD`（status 保持 `已定性`），更新 `_backlog/research/README.md` 与归档 index。共享题等最后一个活跃消费者离开；仍 `调研中` 的不能强行写 `已定性`。
5. **索引与验证：** 更新活跃与 `_backlog/_archived/settled_issues/README.md`；bug 走 `pnpm bug:archive`（否则 `pnpm bug:index`）；research 两侧 index 同步。最后跑 `pnpm backlog:verify` 与 `pnpm verify`；残留阻塞点直接报告。
