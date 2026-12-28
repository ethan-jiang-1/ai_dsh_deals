---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A1-1：verified 评测证据缺 timeout/error/input-required 计数时不能默认 0

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A1-余）

**授权：** 用户 2026-12-29 goal 直派。Round 2 卷二 §3.2 的第 4 个活跃假绿洞；只改 `checks/rules/behavior-eval-evidence.ts` 的 verified 计数严格性与新增一格单测；不改产品源码/preset，零新依赖。

**问题与期望结果：** `behavior-eval-evidence.ts` 的 `verified` 分支用 `Number(summary.timeoutCount ?? 0) !== 0`，**summary 里根本没有 `timeoutCount`/`errorCount`/`inputRequiredCount` 字段时被静默洗成 0 → 最高风险的 verified 记录可以缺字段通过**。`partial`/`failed` 分支已用 `readNonNegInt` 严格校验，两个分支不对称。期望：verified 的三项计数必须是**现存非负整数**；缺省/字符串/负数/NaN 都 fail，绝不默认 0；`isFullCleanReleaseReport`（partial 提示用）同口径。

**当前情况：** 红测已写：`tests/checks/behavior-eval-evidence-verified-counts.contract.test.ts` 在改前 `verifyBehaviorEvalEvidence(root).problems` 为 `[]`（missing timeoutCount 也绿）→ exit 1；修复后转绿。同文件断言完整 0 失败报告仍 pass。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：[Round 2 卷二 §3.2 假绿洞 #4](../research/what-and-eval-round-2-deep-reset/2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md) · 第四轮计划 A1-余。
- 不重复：Round 1 只处理了 `hasResidualSecret` 等；此洞仍在。
- 负知识边界：`partial`/`failed` 的既有严格校验原样保留；不改证据四态模型。

## 方案与取舍

- **Behavioral What：** Current = verified 分支 `.?? 0` 让缺计数变成 0；Desired = 三项 `summary.*Count` 必须是非负整数且为 0，否则 problems；`partial` 的 `isFullCleanReleaseReport` 也把缺字段当不完整，不再误报「已是完整 pass^3」。
- **Pre-Agreed Seam：** 既有 `verifyBehaviorEvalEvidence(root)` 与 `computeBehaviorEvalTriggerDigest(root)`，不新增函数；新增 `tests/checks/behavior-eval-evidence-verified-counts.contract.test.ts` 直接构造临时 root + report/record。
- **Out of Scope：** 不改 `partial`/`failed` 已有规则语义；不重签 `behavior-eval-current.json`（本片不改 trigger 面）；不做吞超时/测试提速（A1-余的其他子项）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | verified 证据必须三项计数存在且为整数 0；否则 problems |
| 状态 | 已用 `readNonNegInt` 的 partial/failed 不变；verified 改为同严格度 |
| 边界 | missing / string / negative / NaN 全 reject；完整 0 失败报告仍 pass |
| 多出口 | `isFullCleanReleaseReport`（partial 提示）与 verified 分支共用严格性，不再 `?? 0` |
| 信任边界 | 无新读/网络；临时 root 测试隔离 |
| 漂移 | 新测试锁住 missing 三字段与完整 0 报告两面 |

## 真实面

无页面/模型可见面；真实面是 `pnpm verify` 的 behavior-eval-evidence 规则与 `tests/checks/behavior-eval-evidence-verified-counts.contract.test.ts`。

## 验收标准

1. **AC-1 · 缺计数必红**：verified report 的 `summary.timeoutCount`/`errorCount`/`inputRequiredCount` 任一**缺省**时 `verifyBehaviorEvalEvidence(root).problems` 必须非空并点名字段；字符串、负数、NaN 同样红。
2. **AC-2 · 完整 0 报告仍绿**：三项为整数 0 的完整 verified 报告 problems 为 `[]`；`partial` / `failed` 既有测试不变绿。
3. **AC-3 · 门禁不回退**：`pnpm typecheck`、`pnpm verify`、`pnpm test`、`pnpm gate:negative`、`pnpm check:full` exit 0；零改产品源码/preset。

## 落地记录

开工：2026-12-29。改动（预期）：`checks/rules/behavior-eval-evidence.ts`、`tests/checks/behavior-eval-evidence-verified-counts.contract.test.ts`。

- **先红：** 新测试在 `HEAD` 上 `verifyBehaviorEvalEvidence` 对 missing timeoutCount 返回 problems=[] → assert 失败（exit 1）。
- **实现：** verified 分支把三项改为 `typeof value !== 'number' || !Number.isInteger(value) || value < 0` → fail（消息点名 `summary.*Count 必须是非负整数（verified 不得缺省为 0）`），0 以外的整数→「记录了 field」；`isFullCleanReleaseReport` 从 `Number(? ?? 0)` 改为严格 `=== 0`。
- **绿：** `node --test tests/checks/behavior-eval-evidence-verified-counts.contract.test.ts` 3/3（三字段 missing、`'0'`/`-1`/`0.5`/`true`/`null` 全拒、完整 0 报告仍 `problems=[]`）；`tests/checks/behavior-eval-evidence.contract.test.ts` 7/7；`pnpm typecheck` exit 0；`pnpm test` **1357/1357**；`pnpm verify` ok；`pnpm gate:negative` 109 mutation(s) passed in 48.0s；`npm_config_cache=<temp> pnpm check:full` exit 0（tests 1357/1357、check:runtime + dist-smoke 全过）。
- **同机制残留（未在本卡内）：** `tools/governance/behavior-eval-evidence.ts` 的 `--record` 仍 `Number(summary.*Count ?? 0)`；verify 已会拒绝其产物，`--record` 写入的 verified 记录随后必红，但写侧口径留在 A1-余后续。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a1-1-spec-review` ∥ Standards `a1-1-standards-review`（2026-12-29）。
- **命令：** `git diff HEAD` + 新测；`node --test tests/checks/behavior-eval-evidence-verified-counts.contract.test.ts`（3/3）；`node --test tests/checks/behavior-eval-evidence.contract.test.ts`（7/7）。
- **结果：** Standards 轴 **PASS**（0 P0/P1）；Spec 轴 AC-1/AC-2 行为通过（AC-3 记录/归档收口后通过）。
- **发现：** ① 首轮只缺门禁记录（已补）；② 补了 `'0'`/负/小数/`true`/`null` 非法值测试；③ `isFullCleanReleaseReport` 严格 `===0` 未被单测钉住（低风险）；④ `--record` CLI 同机制 `?? 0` 残留另记；⑤ 与 `readNonNegInt` 可去重（P2，未动）。
- **未覆盖：** 真实模型/页面（不改）；`--record` 写侧只由 verify 拦不发 record。

审查：通过 — Spec (a1-1-spec-review) ∥ Standards (a1-1-standards-review) / 2026-12-29 / A1-1 verified counter fail-open.

```json issue-evidence
{
  "changes": [
    "checks/rules/behavior-eval-evidence.ts",
    "tests/checks/behavior-eval-evidence-verified-counts.contract.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 缺 timeoutCount/errorCount/inputRequiredCount → problems 非空点名字段；string/负/小数/NaN 同样红", "result": "pass", "evidence": "新测 3/3：三字段缺省 + '0'/-1/0.5/true/null 全拒；实现 typeof/number.isInteger/<0 严格检查" },
    { "criterion": "AC-2 完整 0 报告 problems=[]；partial/failed 既有测试不变绿", "result": "pass", "evidence": "新测完整 0 报告为空数组；behavior-eval-evidence.contract.test.ts 7/7" },
    { "criterion": "AC-3 typecheck/verify/test/gate-negative/check:full exit 0；零改产品源码/preset", "result": "pass", "evidence": "pnpm test 1357/1357；typecheck exit 0；verify ok；gate-negative 109/48.0s；check:full exit 0；diff 仅 checks 规则/测试/记录" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实模型/页面未跑",
    "tools/governance/behavior-eval-evidence.ts --record 仍 ?? 0（verify 会拦，写侧后续收）",
    "isFullCleanReleaseReport 严格化未单独断言"
  ]
}
```

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 research A1 进度。
