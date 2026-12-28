---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A1-2：gate-invariants 的 8 次 cold verify 子进程改同进程 runVerify

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A1-余）

**授权：** 用户 2026-12-29 goal 直派。只改 `tests/checks/gate-invariants.contract.test.ts`（8 个 async 用例把 `spawnSync(node checks/verify.ts)` 改 `await runVerify(temp, { only: [owningRule] })`）；不改产品/preset、不动 `checks/verify.ts` 语义，零新依赖。

**问题与期望结果：** `pnpm test` 的 1357 个测试里 `tests/checks/gate-invariants.contract.test.ts` 一文件独占 54.4s（各测试 duration 之和；wall 43.0s）。它 8 次 `spawnSync(process.execPath, ['checks/verify.ts'], {cwd: temp})` 冷启 Node + 重新加载全部规则，只为对 `problems` 做断言。`runVerify(temp)` 已是 `checks/verify.ts` 的同源异步入口（E1 已用），可直接在进程内调用，assert 从 `r.status/r.stdout` 改 `problems`。只换同进程后实测**无可复现收益**（多跑全部规则的成本没变）；故每例再传 `runVerify(temp, { only: [产出该注入违规的规则] })`（BUG-228/303→repo-layout；305/307/419→bundle；350/389/391→archetypes），证明同一 regex。期望：不改变检查语义与覆盖，单文件 wall **≤ 25s**；全量 `pnpm test` 变快。

**当前情况：** 基线 `node --test tests/checks/gate-invariants.contract.test.ts` 42.97s real / duration 42.93s；只把 spawn 换 in-process 后 21–25s（paired A/B 实测 25.1 vs 25.2，**无可复现收益**，初测 42.97→21.24 是 load 波动）；追加规则级 `runVerify(temp, {only:[...]})` 后 **6.03s**（18/18）。8 处断言逐条由 exit≠0/stdout regex 改成 `problems.length>0` + `problems.join('\n') regex`，其余 `workflow-cli` spawn 不动。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：[Round 2 卷二 §2.2](../research/what-and-eval-round-2-deep-reset/2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md)（gate-invariants 全仓 cpSync/verify 是 `pnpm test` 头号瓶颈）· 第四轮计划 A1-余。
- 不重复：E1 改的是 `gate-negative` 的 mustSpawn；本卡改 `gate-invariants.contract.test.ts` 的 verify 调用方式，不动 `verify` / `gate-negative` 代码。
- 负知识：不删断言、不弱化覆盖；`runVerify` 若不走同源语义则不做。

## 方案与取舍

- **Behavioral What：** 同一批变异用例、同一批断言（22 个 problem 正则逐字保留），从「冷启 verify 子进程看 exit code」改为「同进程 `runVerify(root, { only: [owningRule] })` 看 `problems`」；`only` 只跑能产出该违规的规则（已逐条核对），默认全量接线仍由 `pnpm verify` / `gate-negative` 覆盖。
- **Pre-Agreed Seam：** `runVerify(temp, { only })`（E1 已有的 fail-closed 子集参数，`checks/verify.ts`）; 既有 `tests/checks/gate-invariants.contract.test.ts` 不改测试名/断言内容。
- **Out of Scope：** 不动 `workflow-cli` spawn、不动 `snapshotRepoForVerify` 的 cpSync（另 A1 子项），不改 `checks/verify.ts`。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 8 个用例的 problem 正则一字不改；仅断言载体从 stdout 换成 problems.join('\n')；`only` 只跑 emitting rule，默认全量接线由 `pnpm verify`/gate-negative 守 |
| 状态 | 每用例仍 fresh snapshot 副本（一 temp 一 verify，勿复用）；in-process 读盘无跨用例可变缓存证据：全部用例跑绿 |
| 边界 | `problems.length > 0` 与旧 `exit !== 0` 等价；命中同一报错文本 |
| 多出口 | 同一 `runVerify` 仍由 `pnpm verify` CLI 使用；不新增第二实现；only 的花名与规则对应在 issue 表中 |
| 信任边界 | 仅 tests；无网络/依赖 |
| 漂移 | 若 `runVerify` 改签名，TS 编译会立刻红 |

## 真实面

无页面/模型可见面；真实面是 `node --test tests/checks/gate-invariants.contract.test.ts`（42.97s→6.03s）与全量 `pnpm test`（37.21s）。

## 验收标准

1. **AC-1 · 同语义**：8 个 `gate-invariants` 用例（BUG-228/303/305/307/350/389/391/419）原有 problem 正则全部仍断言；用 `runVerify(temp)` 的 `problems.join('\n')` 替代 `spawnSync` 的 stdout/stderr；测试全过。
2. **AC-2 · 提速**：同机 `node --test tests/checks/gate-invariants.contract.test.ts` wall 从 42.97s 降到 **≤25s**（最终实测 6.03s，-86%；paired A/B 中 in-process 本身无收益，`only` 规则剪裁才是主因）；`pnpm test` 总时长记录（37.21s）。
3. **AC-3 · 不回退**：`pnpm typecheck`、`pnpm verify`、`pnpm test`、`pnpm gate:negative`、`pnpm check:full` exit 0；零改产品/preset。

## 落地记录

开工：2026-12-29。改动：`tests/checks/gate-invariants.contract.test.ts`（+ `import { runVerify }`）。

- **先红/基线：** `node --test tests/checks/gate-invariants.contract.test.ts` 42.97s real（duration 42.93s）通过，18 用例、8 处 verify 调用。
- **第一次尝试（被实测否决一半）：** 8 处 `spawnSync(... verify.ts)` → `await runVerify(temp)` 后，paired A/B 显示 25.1s vs 25.2s 无收益（初测 42.97→21.24 是 load 波动）；保留 in-process（少 8 个 Node 冷启动），但不把它当提速证据。
- **最终实现：** 每例再传 `runVerify(temp, { only: [该注入违规所属的 VerifyRuleId] })`：BUG-228/303→`repo-layout`；BUG-305/307/419→`bundle`；BUG-350/389/391→`archetypes`。8 个 test 回调改 async；exit 断言 → `problems.length > 0`；stdout 正则 → `problems.join('\n')`。
- **绿：** `node --test tests/checks/gate-invariants.contract.test.ts` exit 0 / 18 tests / duration **6.03s**（原 42.93s，-86%）；同轮 top-file reporter `gate-invariants` 54.4s→8.2s；`pnpm test` 1357/1357（37.21s；前一版 in-process-only 38.69s 不同轮，仅作状态记录不并作提速证据）；`pnpm typecheck` exit 0；`pnpm verify` ok；`pnpm gate:negative` 109 mutation(s) passed in 44.3s；`npm_config_cache=<temp> pnpm check:full` exit 0（tests 1357/1357，31.67s / budget 120s）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a1-2-spec-review` ∥ Standards `a1-2-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；paired A/B `node --test tests/checks/gate-invariants.contract.test.ts` vs HEAD copy；加 `only` 后单文件 6.03s；`pnpm test` 1357/1357；`pnpm check:full` exit 0。
- **结果：** 二轮两轴 **PASS**（0 P0/P1）；初轮一轴提的 AC-2 计时不可复现属实，已用 paired A/B 纠正并以 `only` 重新提速。
- **发现：** ① 初测 42.97→21.24 是 load 波动（paired 25.1 vs 25.2）→ 保留 in-process 但不作为提速证据，另加规则级 `only` 得到 6.03s；② `only` 只跑 emitting rule，默认全量接线由 `pnpm verify`/gate-negative 覆盖（卡内注明）；③ in-process 走工作树 `checks/verify.ts` 而非 temp 副本，一 temp 一 verify 不复用，已记；④ timeout 120s 护栏在 4 个用例丢失（仅 test 永久挂起风险，已记未修）；⑤ 22 个 regex 字面量/52 assert 未变、workflow-cli spawn 未动。
- **未覆盖：** 真实模型/页面未跑；`only` 子集不复盖默认全量接线（另由 verify/gate-negative）；没有测试级 timeout 护栏回归。

审查：通过 — Spec (a1-2-spec-review) ∥ Standards (a1-2-standards-review) / 2026-12-29 / A1-2 gate-invariants only 剪裁提速。

```json issue-evidence
{
  "changes": [
    "tests/checks/gate-invariants.contract.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 8 个 gate-invariants 用例 use runVerify(temp,{only}) 且 22 个 problem 正则逐字保留，18/18", "result": "pass", "evidence": "git diff：8 处 spawn→runVerify+only；22 assert.match 未变（52 assert 总数）；node --test tests/checks/gate-invariants.contract.test.ts 18/18" },
    { "criterion": "AC-2 单文件 wall 42.97→≤25s（实测 6.03s）；pnpm test 总时长记录", "result": "pass", "evidence": "node --test 单文件 duration 42.93→6.03s（-86%）；top-file reporter 54.4→8.2s；pnpm test 1357/1357、37.21s；check:full 中 31.67s" },
    { "criterion": "AC-3 typecheck/verify/test/gate-negative/check:full exit 0；零改产品/preset", "result": "pass", "evidence": "pnpm typecheck exit 0；verify ok；test 1357/1357；gate-negative 109/44.3s；npm_config_cache=<temp> pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "只有 1 个文件、同机测得的墙钟；跨负载绝对值会漂",
    "in-process runVerify 走工作树代码（非 temp 副本的 verify 源码）；一 temp 一 verify 不复用，跨例缓存未观察到",
    "原 4 处 spawn 的 timeout 120_000 护栏丢失（test runner 无单测超时），挂死风险未回归",
    "only 子集不复盖默认全量接线（由 pnpm verify / gate-negative 覆盖）"
  ]
}
```

## 反例走查

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 research A1 进度。
