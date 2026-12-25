---
name: backlog-sweep
description: 用户说「收口 / 告一段落」或一段工作结束时清扫活跃 backlog：归档已结 issue、已修 bug 和无活跃消费者的 research，并同步两侧索引。
whenToUse: 用户说「收口」「告一段落」「把 backlog 打扫干净」之类的话，或准备宣布一段工作结束、发现已完成的卡仍在活跃区时。
---

# Backlog 收口清扫

**Input:** 活跃的 `_backlog/`，以及「收口 / 告一段落」的指令或一段工作结束的信号。
**Output:** 活跃区只剩还在办的事；已结 issue、已修 bug、没有活跃消费者的 research 都已归档；活跃与归档索引一致；`pnpm backlog:verify` 绿。

收口不是等用户逐张点名的审批，而是按已有状态机把已完成项归干净。平时每次 issue 落地或 bug 修复，已在同一次变更里按 [issue-to-landing](issue-to-landing.md) / [bug-to-fix](bug-to-fix.md) 归档；这里兜住先前漏掉的、跨轮次刚完成的，以及失去消费者的 research。不要因为「收口」重开或改写任何已归档卡。

## 1. 列出现有活跃项

- issues：`_backlog/issues/README.md` 指向的活跃卡；
- bugs：`_backlog/bugs/README.md` 活跃索引里的卡；
- research：`_backlog/research/README.md` 指向的活跃题名页，读每页的 `消费者`。

以盘上和索引实际列出的为准，不从记忆里挑卡名。缺证据、有 fail/blocked、仍是 human-pending 的卡继续留在活跃区。

## 2. 归档已落地的 issue

逐张核对活跃 issue：`status` 仍在 `待落地` 但 `## 落地记录` 已满足关闭条件的，按 [issue-to-landing](issue-to-landing.md) 第 5 节完成 `可关闭：是`、`status: 已结`，`git mv` 到 `_backlog/_archived/settled_issues/`，更新活跃与归档 issue 索引；若活跃 `待落地` 计数改变，同步 `docs/product/ROADMAP.md#当前阶段`。验收未全 pass、审查或证据未记的留在活跃区，不能因为「收口」洗白。

## 3. 归档已修的 bug

活跃 `修复落地` 卡若已有完整 `json fix-evidence`、`审查：` 和 `去向`，按 [bug-to-fix](bug-to-fix.md) 第 6 节逐张跑 `pnpm bug:archive <BUG-ID>`，让工具更新双索引。同组一次修几张就归几张；不能只归一部分。仍有 fail/blocked、缺审查或缺证据的不得归档。

## 4. 归档没有活跃消费者的 research

读每张活跃题名页的 `消费者` 链接：还指向活跃 issue/bug（或其他仍在办的工作）就保留，并让题名页继续写清；消费者全部已归档或不再需要时，整目录 `git mv` 到 `_backlog/_archived/research/<slug>/`，题名页补 `> 归档：YYYY-MM-DD`（`status` 保持 `已定性`），更新 `_backlog/research/README.md` 与 `_backlog/_archived/research/README.md`。issue 已归档而 research 仍活跃是本次清扫必须抓到的漏；共享题只等最后一个活跃消费者离开。仍 `调研中` 的题不能靠收口强行写成 `已定性`：先补结论，或留在活跃区作为剩余未决报告。

## 5. 索引与验证

issue 的活跃索引与 `_backlog/_archived/settled_issues/README.md` 同变更更新；bug 走 `pnpm bug:archive`（没走则 `pnpm bug:index`），活跃索引不得留旧行；research 两边题名索引同步，旧路径不再存在。

最后跑 `pnpm backlog:verify` 与 `pnpm verify`；移动造成相对链接层级变化时，按实际路径修复历史正文里的必要链接（归档正文不重写）。有剩余未决项就报告阻塞点，不要求用户逐张报卡名。
