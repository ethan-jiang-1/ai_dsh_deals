---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-520：宿主确定性步骤的出口门禁非 block 失败被吞：downgrade-unverified 后仍 completed/能接

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计 workflow-runner host 路径只处理 block；wf-fixed-delivery-sow-audit + Layer1 extraExitChecks(downgrade-unverified) 复现 status=completed verdict=能接

## 症状

宿主确定性步骤（host-deterministic）的出口门禁非 `block` 失败被吞。Layer 1 合法收紧的 `extraExitChecks`（`onFail: downgrade-unverified` 或 `escalate-boss`）在 host 步骤上失败后，工作流仍 `status=completed`、`verdict=能接`；宿主步骤记录也写 `completed`。LLM 路径对四种 exit action（retry/block/downgrade-unverified/escalate-boss）都处理，host 路径只处理 `block`。

复现构造：`wf-fixed-delivery-sow-audit` + 盈利 fixed 样例（quote×2, scopeDefined=true, advance 5000, warranty 1, funding 10）+ Layer1 `stepOverrides['host-economics-verdict'].extraExitChecks = [predicate when always=false, policy, onFail: downgrade-unverified]`（override warnings=0，合法收紧）；fake subagents 全 pass。探针输出：`host exit actions: [ 'downgrade-unverified' ]`、`failed checks: [ 'company-policy-hold:未满足策略条件：公司策略暂停放行' ]`、`status: completed verdict: 能接`。换 `escalate-boss` 同样 `completed/能接`。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test --test-name-pattern='HUNT-WF-1' /tmp/deals-hunt2-workflow/repro.test.ts
# host exit gate returned downgrade-unverified but workflow still reports status=completed verdict=能接
node /tmp/deals-hunt2-workflow/probe-host-exit-ignored.ts
```

## 预期合同及出处

DATA-CONTRACT:286「出口 Gate（output-schema/no-mental-math/evidence-verified/accounting-conserved/verdict-matches-clauses/predicate）…耗尽后自动 `downgrade-unverified` 并在宿主算子中翻回未锁状态、注入阻塞缺口」；:287「可…收紧 `policy` 级检查或追加闭集 `predicate`」。出口门禁失败必须降级为待核实，绝不能 completed/能接。

## 根因（假设 → 已证）

`src/tools/workflow-runner.ts:1192-1251`：1202 只认 `block`，1238 只按 block 改 verdict，1247 只按 block 标 blocked；`downgrade-unverified`/`escalate-boss`/`retry` 都不设置 hasDegraded/hasEscalated/hasBlocked → finalStatus=completed、finalVerdict=opRes.verdict。LLM 路径 801-847 行完整处理。

已证：`node --test tests/engine/workflow-gate-invariants.contract.test.ts` 中 BUG-520 三例均红；downgrade/escalate/retry 后仍 `status=completed verdict=能接`。

## 修法

host 步骤出口门禁按 LLM 路径同样处理 retry / block / downgrade-unverified / escalate-boss；retry 在 maxRetries 内重跑宿主算子，耗尽后由 `evaluateExitGate` 转为 downgrade-unverified。非 completed 且 verdict=能接 时降为待核实。

## 牵出的失败类

同机制第 1 次｜处置：类修。宿主确定性步骤与 LLM 步骤必须共用同一套 exit action → workflow status/verdict 处置。相邻：BUG-524/525/529/530。

## 去重

无同条；已修 BUG-312/316 是其它 exit gate fail-open 路径，不是 host 步骤非 block 失败。

## 修复判据

- exit action→workflow status/verdict 的处置抽成共享 helper 给 LLM/host 两条路径共用；
- host 步骤 `extraExitChecks` 参数化测试：downgrade/escalate/retry 各一；
- `downgrade-unverified` 后 verdict 不得为「能接」，status 不得 completed。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

host 步骤出口门禁与 LLM 路径共用 `applyWorkflowExitAction`：downgrade-unverified / escalate-boss / retry 不再被吞。验证：`node --test tests/engine/workflow-gate-invariants.contract.test.ts` 中 BUG-520 三例绿。未跑 `pnpm test` / `pnpm check` / harness / 页面。

审查：通过 — review-workflow4, 2026-12-27, BUG-520/524/525/529/530/532 interrogate；520 PASS。lead 复跑 workflow-gate-invariants 13/13 退出 0。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "tests/engine/workflow-gate-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-520 host-deterministic exit gate returned downgrade-unverified but workflow still reports status=completed verdict=能接"
  },
  "green": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts tests/engine/blueprint-overlay-and-id-alias.contract.test.ts tests/engine/e2e-hunt-known-bugs.contract.test.ts tests/tools/history-policy.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-invariants.contract.test.ts"
  },
  "mistakeClass": "declarative-workflow-gate-contract",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 host 步骤只需处理 block；实测 downgrade-unverified/escalate-boss/retry 被吞后仍 completed/能接，已让 host 与 LLM 共用同一套 exit action 处置。"
}
```
