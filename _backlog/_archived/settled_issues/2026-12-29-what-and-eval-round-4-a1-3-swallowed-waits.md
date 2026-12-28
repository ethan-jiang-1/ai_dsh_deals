---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A1-3：清零 probes 的 120 处独立 waitFor 吞超时并扩 rule 12

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A1-余）

**授权：** 用户 2026-12-29 goal 直派。改 `probes/**/*.ts` 的 120 处独立吞超时、`checks/rules/code-invariants.ts` 的 `no-discarded-wait-for-selector` 规则覆盖 `waitFor*`/`withDeadline`、相应单测；不改产品/preset、不新增依赖。

**问题与期望结果：** `probes/` 共 150 处 `waitFor*(...).catch(() => {})` / `.catch(() => false|null)` 吞超时（Round 2 卷二 §3.2 的洞）。其中 **120 处是独立表达式语句**（丢掉返回值：超时后静默继续，后续断言可能不查该元素 → 假绿，例：`v2-page-e2e` 等 `margin-ruler` 后只查 overlap，空集合也过）；**30 处把布尔赋给变量**（`if (!ready)` 分支/后续断言使用，保留）。期望：独立吞超时 **120→0**；所有被去掉的等待在真实探针下成立（超时应炸而不是静默）；规则 12 从只抓 `waitForSelector` 扩到 `waitFor*`/`withDeadline`，防回归。

**当前情况：** 改前 AST 计数：150 全量 / 120 standalone / 30 assigned；改后 30 全量 / 0 standalone。被删 120 分布在 10 个 probe 文件（`v2-page-e2e` 64、`page-smoke` 29、`e2e/runner` 12、`ledger-quick-refresh` 4、`connector-live-e2e` 3、`page-inspect` 3、`firefox-link-access` 2、`session` 1、`harness-smoke` 1、`behavior-eval/live-runner` 1）。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：[Round 2 卷二 §3.2](../research/what-and-eval-round-2-deep-reset/2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md)；`validation-design` 的 2 秒必红纪律。
- 不重复：本轮不再加 3s wait；直接去掉「超时被吞」这层。
- 负知识：30 处 assigned-boolean 的 `.catch(() => false)` 保留（它们不是丢弃返回，而是显式处理 false 的分支；若一刀切会黑掉 optional 状态）；不为它们在本卡再改。

## 方案与取舍

- **Behavioral What：** Current：120 处独立 `await waitFor*(...).catch(()=>{})` 超时可吞 → 条件永远不成立也继续跑；Desired：这些等待超时抛红；保留两类合理 handler——catch 内显式 `throw` 的错误包装（不吞）与赋给布尔并分支的 optional 回退。
- **Pre-Agreed Seam：** 既有 `waitFor*/withDeadline`（`probes/shared/wait-for.ts`）的 reject 语义；规则 `no-discarded-wait-for-selector` 扩面为所有 `waitFor*`/`withDeadline` 的 standalone `.catch`（无 handler 豁免）；ID 不变。
- **Out of Scope：** 不动 30 处 assigned 布尔；不改 `waitFor` 超时值；不新增等待；不碰产品代码。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 独立表达式语句的 `waitFor*`/`withDeadline` `.catch` 一律不再允许（规则 12，无 handler 豁免）；原 rethrow 包装已改 try/catch |
| 状态 | 只删吞 catch，不改等待条件/超时；每个 wait 的 predicate 原样 |
| 边界 | 30 处 assigned 布尔保留；恢复 4 个 optional 语义（connector hot-mount reload 回退、firefox-link 返回 undefined、returnToDealsPanel bool、inspector log 350ms 只采样）用 `.then().catch()` 布尔或 try/catch；check:runtime / e2e 与基线同 |
| 多出口 | `check:runtime`（page-smoke/v2/interaction/harness）全过；`e2e:run` 与 HEAD 同（15✓/6✗ 同一失败清单，pre-existing）；connector 探针同基线同成因 |
| 信任边界 | 仅测试/探针；零网络（除既有本地 harness） |
| 漂移 | rule 12 message 改「waitFor*/withDeadline(...)」；ID 保留，gate-negative 旧变异仍咬 |

## 真实面

真实面是 `pnpm check:runtime`（page-smoke/page-states/v2-page-e2e/interaction-invariants/harness-smoke 等，81.12s real exit 0）、`node probes/e2e/runner.ts`（与基线同 15✓/6✗）、`node probes/browser/connector-live-e2e.ts`（与 HEAD 同 pre-existing fail）。无模型行为评测可跑。

## 验收标准

1. **AC-1 · standalone 吞超时 120→0**：AST 口径改后 standalone silent-swallow waitFor=0；silent-swallow 总 150→32（32 全是 assigned 布尔：30 原 assigned + 2 新增显式布尔 fallback）；所有 waitFor catch 共 39 / standalone 0（6 个原 rethrow handler 已改 try/catch，不计）；被删的 120 分布在 10 文件。
2. **AC-2 · 真探针不回退**：`pnpm check:runtime` exit 0（含 page-smoke/v2-page-e2e/interaction-invariants）；`node probes/e2e/runner.ts` 与 HEAD 基线同结果（15 passed / 6 failed 同一清单 — 不改历史已知问题）；`node probes/browser/connector-live-e2e.ts` 同 HEAD 同 fail（pre-existing）；无新失败。
3. **AC-3 · rule 12 扩面**：`no-discarded-wait-for-selector` 由只抓 `waitForSelector` 扩到 `waitFor*`/`withDeadline`；单测新增 3 个 violation 用例 + 1 assigned 不报；原 waitForSelector 变异仍抓。
4. **AC-4 · 门禁不回退**：`pnpm typecheck`/`verify`/`test`/`gate:negative`/`check:full` exit 0；零改产品/preset/依赖。

## 落地记录

开工：2026-12-29。改动：10 个 probe 文件（去 120 处 standalone catch）、`checks/rules/code-invariants.ts`（rule 12 扩 waitFor*/withDeadline）、`tests/checks/code-invariants.contract.test.ts`（新增 test）。

- **先红/基线：** 改前 AST：150 吞 / 120 standalone；改后：30 吞（全 assigned 布尔）/ 0 standalone。
- **实现：** 用 TS AST 只删独立 ExpressionStatement 的 `AwaitExpression(...waitFor*.catch(空 arrow))` 的 `.catch(...)`，保留 await 语义（超时抛错）；规则 12 扩为 `calleeName.startsWith('waitFor') || calleeName === 'withDeadline'` 且**无 handler 豁免**（任何 standalone 都抓）。
- **审查驱动修复：** 首轮 Standards/Spec 抓出：① 扩名后误抓 6 个 rethrow 错误包装 + 1 个真丢 `waitForText(...).catch(()=>'')`；② 删 catch 会误杀 connector hot-mount reload 回退等 optional 语义；③ handler-aware 豁免（handler 任意位置含 throw 即放过）可被绕过。最终方案：rule 12 **严格**抓所有 standalone `waitFor*`/`withDeadline` `.catch`（无豁免）；6 个 rethrow handler 改 try/catch；删 runner 的 waitForText catch；恢复 4 处 optional 语义（connector reload fallback bool、firefox-link 返回 undefined、returnToDealsPanel bool、inspector log 350ms try）；最后 39 waitFor catch / standalone 0 / silent-swallow 32 全 assigned。
- **绿（最终）：** `pnpm check:runtime` exit 0（65.86s）；`node probes/e2e/runner.ts` 15✓/6✗ 同 HEAD 基线（US-V8-09 一次 flake：单跑 3.6s 通过、全量重跑同基线）；connector 同 HEAD 同 fail（pre-existing）；`tests/checks/code-invariants.contract.test.ts` 18/18（含 throw-handler 4 违例 + assigned 不报）；`pnpm test` **1358/1358**（55.13s in check:full）；`pnpm typecheck` exit 0；`pnpm verify` ok；`pnpm gate:negative` 109/65.1s；`npm_config_cache=<temp> pnpm check:full` exit 0；`behavior-eval-current.json` 已以 `--unverified` 重签 triggerDigest（live-runner 1 处改变触发面）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a1-3-spec-review` ∥ Standards `a1-3-standards-review`（2026-12-29，多轮）。
- **命令：** `git diff HEAD`；AST 计数（waitFor catch 39 / standalone 0 / silent-swallow 32 全 assigned）；`pnpm check:runtime`；`node probes/e2e/runner.ts` 与 HEAD baseline 对照；`node probes/browser/connector-live-e2e.ts` 与基线对照；`tests/checks/code-invariants.contract.test.ts`。
- **结果：** 初轮 Standards 找 P0（rule 12 扩面后 7 红）、P1（删 catch 误杀 optional 回退）→ 修；Spec P1（handler-aware 可绕过 + 计时口径）→ 改；最终 **Spec ∥ Standards 均 PASS**（0 P0/P1）。
- **发现：** ① 扩名误抓 6 个 rethrow 包装 + 1 个真丢 `waitForText(...).catch(()=>'')` → 全部 6 个改 try/catch、删 1 个；② handler-aware 豁免可绕过 → 放弃豁免，rule 12 严格；③ connector hot-mount reload、firefox waitForLanding undefined、returnToDealsPanel bool、inspector 350ms log 4 个 optional 语义恢复；④ 一次 e2e US-V8-09 flake 经单跑/重跑排除；⑤ verify triggerDigest 重签。
- **未覆盖：** 真实模型未跑（重签 unverified）；firefox-link 需 --url 未实跑；`32 assigned` 里 1 个是 arg handler、1 个 returned（Spec 记账 P2）；未逐一验证 30 个 assigned 布尔的使用。

审查：通过 — Spec (a1-3-spec-review) ∥ Standards (a1-3-standards-review) / 2026-12-29 / A1-3 swallowed waits.

```json issue-evidence
{
  "changes": [
    "probes/browser/v2-page-e2e.ts",
    "probes/browser/page-smoke.ts",
    "probes/e2e/runner.ts",
    "probes/browser/connector-live-e2e.ts",
    "probes/browser/firefox-link-access.ts",
    "probes/browser/ledger-quick-refresh.ts",
    "probes/browser/page-inspect.ts",
    "probes/dsh/harness-smoke.ts",
    "probes/e2e/session.ts",
    "probes/behavior-eval/live-runner.ts",
    "checks/rules/code-invariants.ts",
    "tests/checks/code-invariants.contract.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 standalone 吞超时 120→0；AST 后 standalone waitFor catch 0（39 waitFor catch 全部非独立；silent-swallow 32 全 assigned）", "result": "pass", "evidence": "AST 计数 150→32 swallow / 120→0 standalone；120 删除精确保留 await；6 个 rethrow handler 改 try/catch" },
    { "criterion": "AC-2 真探针不回退：check:runtime exit0；e2e 15✓/6✗ 同 HEAD baseline；connector 同基线", "result": "pass", "evidence": "runtime4 65.86s exit0；e2e4 15✓/6✗ 同集合；connector2 同基线（pre-existing fail）；US-V8-09 flake 单跑/重跑过" },
    { "criterion": "AC-3 rule 12 由 waitForSelector 扩到 waitFor*/withDeadline，无 handler 豁免；新测 4 违例 + 1 assigned 不报；旧用例仍抓", "result": "pass", "evidence": "checks/rules/code-invariants.ts:1560-1575；tests/checks/code-invariants.contract.test.ts 18/18；code-invariants rule 12=0" },
    { "criterion": "AC-4 typecheck/verify/test/gate-negative/check:full exit 0；零改产品/preset/依赖", "result": "pass", "evidence": "pnpm typecheck 0；verify ok；test 1358/1358；gate-negative 109/65.1s；npm_config_cache=<temp> pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 },
    { "command": "pnpm check:runtime", "exit": 0 }
  ],
  "unverified": [
    "真实模型未跑（behavior-eval-current.json 仍 unverified，triggerDigest 已重签）",
    "firefox-link-access 需 --url 未实跑",
    "e2e 基线已有 6 个已知 fail（不变）；一次 US-V8-09 flake 单跑/重跑过，不作稳健断言",
    "32 个 assigned swallow 未逐个验证其分支使用（1 arg handler、1 returned）"
  ]
}
```

## 关闭条件

- AC-1..AC-4 满足；门禁 + 双轴通过；归档本卡并标 research A1 进度。
