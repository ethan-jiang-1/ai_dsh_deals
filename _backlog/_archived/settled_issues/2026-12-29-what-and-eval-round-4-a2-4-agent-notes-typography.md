---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A2-4：拆 agent-notes 的固定行号/空行排版锁

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A2）

**授权：** 用户 2026-12-29 goal 直派（A2：拆 `agent-notes` 排版锁）。改 `checks/rules/agent-notes.ts`、`tests/checks/agent-notes.contract.test.ts`、`notes/README.md`、`checks/README.md`；不改产品/preset/依赖。

**问题与期望结果：** `verifyAgentNotes` 把排版当硬门：line1 必 `# Agent Note:`、line2 必空、line3 必 Status 且需与同字符串相等、line4 必空。写一篇 Note 要先背行号与空行，内容相同只因少一个空行就红；A2 定为官僚锁。期望：保留**内容骨架**（生命周期/类别目录、`# Agent Note: <title>` 标题、恰好一条合法 `Status:` 行、`## Problem` 首个二级标题、必需章节、implemented 禁 proposal 期标题、Alternatives considered），只删固定行号/空行排版锁：标题/Status/章节可自由排布，空行不强制。

**当前情况：** 新测 `Agent Note gate accepts a compact note without blank-line or fixed-line typography`：紧凑 note（无空行、Status 紧邻标题/章节）改前红（line 2/3/4 与 only Status line 四处 error），改后 `errors=[]`。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：第四轮计划 A2；Round 2 卷三 §2 的「排版空行」锁。
- 不重复：A2-1/2/3 分别拆 contract-map 指纹、digest 散文哈希、AGENTS/ROADMAP 锁；本卡只拆 agent-notes 行号/空行。
- 负知识：**不删**生命周期/类别目录、必需章节、Status 语法、implemented 禁 proposal 标题、Alternatives considered。`notes/README.md` 是格式说明，同步加「空行/行号不锁」。

## 方案与取舍

- **Behavioral What：** Current：紧凑 note 因 line2/3/4 与 Status 位置被拒；Desired：同内容紧凑 note 通过；错误 Status 语法/缺章节/缺标题仍拒。
- **Pre-Agreed Seam：** `verifyAgentNotes(root)` 返回值不变；仍返回 `{errors, notes, root}`。
- **Out of Scope：** 不取消生命周期/类别目录、必需章节、Status 语法、proposal 标题禁令、Alternatives considered；不动 notes 内容。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 空行/行号不再锁；`# Agent Note:` 标题存在（任意行）、恰好一条 `Status:` 且匹配生命周期语法、首个 `## ` 是 Problem、必需章节仍查 |
| 状态 | `verifyAgentNotes` 仍走目录/生命周期，输出结构不变；notes 计数不变 |
| 边界 | 紧凑 note 绿；旧 fixture 绿；错误 Status（bogus）仍 `status grammar` 报；两个 Status 仍 `only Status line` 报；缺 Alternatives 仍报 |
| 多出口 | `notes:verify`/`verify` 调用同一函数；README 说明同步 |
| 信任边界 | 只放松文档排版门；无运行时/安全变化 |
| 漂移 | 新测锁紧凑 note 可过；gate-negative 的 `agent-notes 拦截非法 Status` mutation 保留（106 不变） |

## 真实面

真实面：`tests/checks/agent-notes.contract.test.ts`、`pnpm notes:verify`、`pnpm test`、`pnpm verify`、`pnpm gate:negative`（106）。

## 验收标准

1. **AC-1 · 红→绿**：紧凑 note（标题/Status/章节相邻、无空行）及标题/Status 后置的 note 改前红 → 改后 `errors=[]`；文件内 6 个 agent-notes 测试（5 旧 + 1 新，含 BUG-309）与 gate-invariants BUG-226 全绿。
2. **AC-2 · 只拆排版**：`agent-notes.ts` 无 `line 2 must be blank`/`line 4 must be blank`/`line 3 must match`/`line-3 Status` 固定行号；保留 title/status/章节/生命周期检查；README 同步。
3. **AC-3 · 门禁不回退**：`pnpm typecheck`/`test`/`verify`/`gate:negative`/`check:full` exit 0；gate-negative 106 不变。

## 落地记录

开工：2026-12-29。改动（预期）：`checks/rules/agent-notes.ts`、`tests/checks/agent-notes.contract.test.ts`、`notes/README.md`、`checks/README.md`。

- **先红：** 新测紧凑 note 在 HEAD 上红（line 2 must be blank / line 3 must match ... / line 4 must be blank / line-3 Status line must be the only...）。
- **实现：** 去 `lines` 索引检查；改为 `prose.some(^# Agent Note:)` + `statusLines.length===1` + 语法检查；保留 `headings[0]==='## Problem'`/必需节/禁用项。
- **绿：** `tests/checks/agent-notes.contract.test.ts` 6/6 + `tests/checks/gate-invariants.contract.test.ts` 全部 18（含 BUG-226，共 24/24）；`pnpm notes:verify` 46 篇绿；`pnpm typecheck` exit 0；`pnpm test` **1362/1362**；`pnpm verify` ok；`pnpm gate:negative` 106/52.3s；`DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full` exit 0（tests 33.01s）。
- **审查驱动修复：** 二轮 P2 补：README 把「头部是状态面」改为写作约定、门禁只保 Status 语法/唯一与章节骨架；新测加「Status 前、标题在后」正例；0 条 Status 与多条 Status 分报（0 报 `missing a Status: line`、多报 `only Status line`）；checks/README 补 Status 语法/唯一；卡面计数口径修正（文件内 6 = 5 旧 + 1 新；另有 BUG-226）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a2-4-spec-review` ∥ Standards `a2-4-standards-review`（2026-12-29）。
- **命令：** `git diff HEAD`；`node --test tests/checks/agent-notes.contract.test.ts`（6/6）；`pnpm notes:verify`；`pnpm test` 1362/1362；`verify`；`gate:negative` 106；`check:full` exit 0。
- **结果：** 两轴无 P0/P1；Spec AC-1/AC-2 通过，AC-3 收口后通过；Standards Approve（P2 已补）。
- **发现：** ① 紧凑 note/标题後置 note 改前红、改后绿；② 生命周期/目录/必需章节/Problem 首节/禁用提案标题/Status 语法/唯一性均保留；③ gate 106 不变（非法 Status mutation 仍咬）；④ README 口径同步；⑤ 0 条与多条 Status 分报。
- **未覆盖：** 不锁空行/行号后，笔记可读性靠作者/评审；不锁标题唯一性（HEAD 本未锁）；真实模型未跑。

审查：通过 — Spec (a2-4-spec-review) ∥ Standards (a2-4-standards-review) / 2026-12-29 / A2-4 agent-notes typography.

```json issue-evidence
{
  "changes": [
    "checks/rules/agent-notes.ts",
    "tests/checks/agent-notes.contract.test.ts",
    "notes/README.md",
    "checks/README.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 红→绿：紧凑 note 与标题/Status 后置 note 改前红、改后 errors=[]；既有 agent-notes 测试与 BUG-226 仍绿", "result": "pass", "evidence": "HEAD 紧凑 note 4 个旧排版错；现 6/6 agent-notes + gate-invariants BUG-226 共 24/24" },
    { "criterion": "AC-2 只拆排版：无 line2/line3/line4 固定行号；保留 title/status/章节/生命周期；README 同步", "result": "pass", "evidence": "agent-notes.ts 无固定行号串；prose 搜索 title + 唯一合法 Status；README/checks README 更新" },
    { "criterion": "AC-3 typecheck/test/verify/gate-negative/check:full exit0；gate 106 不变", "result": "pass", "evidence": "typecheck 0；test 1362/1362；verify ok；gate 106/52.3s；check:full exit0" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "不锁空行/行号后 note 可读性靠作者/评审",
    "标题唯一性未锁（HEAD 亦未锁）",
    "真实模型未跑"
  ]
}
```

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A2 进度。
