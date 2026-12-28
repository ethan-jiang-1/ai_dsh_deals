---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C1-1：`deals_audit_workflow({ quoteId })` 自动从报价单水合 dealInput

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C1）

**授权：** 用户 2026-12-29 goal 直派（C1 首片；本片不改 preset）。只改 `packages/dsh-deals-butler/src/tools/tooling.ts`、`packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md`、`tests/tools/deal-analyze.tooling.test.ts`；不改只读/防注入红线。

**问题与期望结果：** `deals_audit_workflow` 目前只收黑盒 `dealInput`，没有 `quoteId`：标准 `报价单.csv` 的报价用户想跑多角色核查时，模型要手工把 18 个字段转成 `dealInput`，漏一个就吐 18 条 `ask_user_question`（违背「零录入」）。期望：新增可选 `quoteId`，从 `报价单.csv` 自动读该报价并水合成 `fixed-delivery` 的 canonical `dealInput`（`dealId/title/customer/fixedDelivery.quoteInput`）；`quoteId` 与 `dealInput` 互斥（同时传报错）；未知报价明确报错；dry-run 不再追问 `archetypeId`/`dealId`/`fixedDelivery.quoteInput.*`。

**当前情况：** `node /tmp/c1-probe.ts`：before（空 dealInput）askUserQuestions 有 `archetypeId`、`dealId`、`fixedDelivery.quoteInput.quoteAmountCents`…；after 传 `quoteId: 'BJ-2026-1201'`，`ok=true`、`quoteId` 回显、`askUserQuestions=[]`、headline「2 波次 / 2 子角色 / 动作 ready」。schema 变 37,606→37,824B（+218 quoteId 说明，后续 C1-2 再瘦身）。

**未决问题：** 无。

**下一步：** 测试 + 双轴 + 收口。

## 已知与未决

- 研究依据：卷四 §1.2（`deals_audit_workflow` 缺 quoteId、18 条重复英文键追问）。
- 不重复：E3/C2 改评分器；本片只改工具参数与自动水合。
- 负知识：不改只读边界；报价只从合法 dataDir/报价单.csv 读（经 runQuotes 既有安全 loader）；不传 quoteId 的旧行为原样保留；quoteId 与 dealInput 互斥。

## 方案与取舍

- **Behavioral What：** Current：无 quoteId，dealInput 缺失 → 18 条 ask；Desired：quoteId → 自动读表 → dry-run ready、无缺料追问；两参数互斥、未知报价报错。
- **Pre-Agreed Seam：** `deals_audit_workflow` 新增可选参数 `quoteId`（allowed + JSON schema）；复用水合后 `normalizeWorkflowDealInput` 与 dry-run/live 的既有 `dealInput` 通路。
- **Out of Scope：** 不做 schema 总字节 <10KB（C1-2）；不改 preset 提示词；不改 workflow 校验/打分。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | quoteId 水合后与手填 canonical dealInput 同形：dealId=quoteId、title=project、customer、archetypeId fixed-delivery、fixedDelivery.quoteInput=quote.inputs |
| 状态 | dry-run（ready）+ live 都走 rawDealInput；未知 quoteId throw；quoteId+dealInput throw |
| 边界 | 空/不存在的 quoteId：throw 未找到报价；quote.project 空时 title 退回 quoteId；customer 空不填 |
| 多出口 | dryRun、askUserQuestions、headline 用同一 hydrated input；schema allowed + properties 暴露 quoteId；skill 指路 |
| 信任边界 | 读 `报价单.csv` 走既有 runQuotes（同源安全加载），无新文件/网络/写权限 |
| 漂移 | 新测锁 schema.quoteId、无水合缺料、互斥/未知报价红；旧 audit 测试保持不变 |

## 真实面

真实面：`tests/tools/deal-analyze.tooling.test.ts`（含新 2 测试）、`pnpm test`、`pnpm verify`、`pnpm check:full`；`node /tmp/c1-probe.ts` 实测。

## 验收标准

1. **AC-1 · quoteId 水合**：`deals_audit_workflow` schema 暴露 `quoteId`；传 `BJ-2026-1201` + dry-run → ok、`quoteId` 回显、无 `archetypeId`/`dealId`/`fixedDelivery.quoteInput*` 追问、headline ready。
2. **AC-2 · 互斥与错误**：`quoteId` + `dealInput` 同时传 reject /互斥/；未知 quoteId reject /未找到报价/；无 quoteId 旧行为仍绿。
3. **AC-3 · 门禁**：`pnpm test` 1365/1365?（实际数看全量）、`verify` ok、`gate-negative` 106、`check:full` exit 0；只读/防注入红线不动。

## 落地记录

开工：2026-12-29。改动（预期）：`packages/dsh-deals-butler/src/tools/tooling.ts`、`packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md`、`tests/tools/deal-analyze.tooling.test.ts`。

- **先红依据：** 新测试断言 `audit.parameters.properties.quoteId` 且听 quoteId 后无缺料问题；HEAD 无该 schema 字段/不会水合，必红。
- **实现：** `allowed` + schema 加 `quoteId`；run 开头 `quoteId` 与 `dealInput` 互斥、`runQuotes(root,{asOf,quoteId})` 查 quote、组 `{dealId,title,customer,archetypeId:'fixed-delivery',fixedDelivery:{quoteInput:quote.inputs}}`，dry-run 与 live 的 dealInput 都改用 rawDealInput；dry-run 结果回显 quoteId；skill 增「报价单来源直接传 quoteId」。
- **绿：** `node --test tests/tools/deal-analyze.tooling.test.ts` **15/15**；`pnpm typecheck` exit 0；`pnpm test` **1366/1366**；`pnpm verify` ok（70 issues/24 contract rows）；`pnpm gate:negative` 106/34.1s；`DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full` exit 0（tests 29.24s、runtime/dist ok）。`behavior-eval-current.json` 因 quoteId/skill 触发面变化已 `--unverified` 重签（未跑真模型）。
- **审查驱动修复：** 初轮 Standards P1×2：① quoteId 仅 fixed-delivery 未限定 → skill 指引移入标准工程报价条目 + audit handler 对非 fixed 工作流 reject `quoteId 仅支持 fixed-delivery 工作流`；② 缺表/坏行误报未找到 → `!quotesTableRead` → 未读到报价单+headline，`invalidQuotes` → 报价 X 无法水合：reason，否则未找到；另加 canonical dryRun deepEqual/坏行/缺表/非 fixed 测试。Spec P2 同步修。另修复一次误插入 deals_archetypes 的缩进（已还原）。
- **已知 P2：** `deepEqual(value.dryRun, manual.dryRun)` 不能钉 title/customer（dryRun 输出不含输入）；value 有 `quoteId` 回显与全量 questions 对比；live 由路径共用 `rawDealInput`（未 mock subagents 的 live 单测）。**C1-2** 再做 schema <10KB 总目标；当前 37,824B（+218）。
- **未验证：** check:full 后只做空白缩进修正（typecheck+verify 重跑，check:full 结果语义不变）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `c1-1-spec-review` ∥ Standards `c1-1-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node --test tests/tools/deal-analyze.tooling.test.ts`（15/15）；`pnpm test` 1366/1366；`verify`；`gate:negative` 106；`check:full` exit 0；`node /tmp/c1-probe.ts` 实测 quoteId → ask=0、动作 ready。
- **结果：** 初轮 Standard P1 两处 → 已修；二轮两轴确认 **P1 关闭**、无新 P1（Spec PASS，Standards P1 全清）。
- **发现：** ① schema 暴露 quoteId，干跑 quoteId 水合后与手填 canonical dryRun deepEqual，无缺料追问；② 互斥/未知/坏行/缺表各自明确报错；③ 非 fixed 工作流拒绝；④ live 也用 rawDealInput；⑤ quoteId 仅 fixed-delivery 的 skill 指路修正。
- **未覆盖：** title/customer 无独立输出可钉（dryRun 不含输入）；live mock 未单测；C1 总目标 schema <10KB 未达（C1-2 继续）。

审查：通过 — Spec (c1-1-spec-review) ∥ Standards (c1-1-standards-review) / 2026-12-29 / C1-1 audit quoteId.

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md",
    "tests/tools/deal-analyze.tooling.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 quoteId 水合：schema 暴露 quoteId；BJ-2026-1201 dry-run ok、回显 quoteId、无缺料追问、ready；与手填 canonical dryRun deepEqual", "result": "pass", "evidence": "新 15/15 测试；quoteId probe ask=[] headline 动作 ready；manual dryRun deepEqual" },
    { "criterion": "AC-2 互斥与错误：quoteId+dealInput reject；未知 quoteId /未找到报价/；非 fixed 工作流 reject；缺表/坏行分报", "result": "pass", "evidence": "新增 reject 测试：互斥、未知、非 fixed、invalidQuotes 无法水合、删表未读到报价单" },
    { "criterion": "AC-3 门禁：test 1366/1366、verify ok、gate 106、check:full exit 0；只读/防注入不动", "result": "pass", "evidence": "typecheck 0；test 1366/1366；verify ok；gate 106/34.1s；check:full exit0；behavior-eval --unverified 重签" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "C1 总目标 schema <10KB 未达（当前 37,824B，C1-2 继续）",
    "title/customer 水合未独立输出可钉；live 未做 mock 单测（共享 rawDealInput 路径）",
    "check:full 后只做空白缩进修正（typecheck/verify 复跑）",
    "真实模型未跑"
  ]
}
```

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并进入 C1-2。
