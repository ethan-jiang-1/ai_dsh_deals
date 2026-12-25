---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-335：重试被丢弃轮的 evidenceChips 占满 12 上限，最终通过轮的 verified 证据被挤掉

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane E：构造首轮 evidence 失败 → retry → 次轮通过，检查最终 evidenceChips 是否 12 条 verified:false / 真证据被挤掉

## 症状

重试被丢弃的上一轮证据仍进入跨 attempt 共享的 `evidenceChips` 并占满 12 个上限，最终通过轮的 verified 证据被挤掉：`preVerifyStepEvidence` 每轮都把候选（含 `verified:false` 的伪造摘录）推进外层 `chipsOut`；达到 `MAX_META_CHIPS=12` 后，下一轮（被接受、真正 verified）的证据因 `chipsOut.length < 12` 不再加入。结果 `status=completed` 的最终结果里 12 条 chips 全是已丢弃轮的伪造摘录（verified:0），真正通过核验的证据一条都不在。

## 分诊与授权

- 严重级：P2 — 结论由宿主算账仍正确，属丢证据/展示面（若按「丢证据」升 P1 亦可）。
- 表面 / 边界：`tools/workflow-runner.ts` 证据芯片跨 attempt 生命周期 / ② 行为
- DSH 不变量：证据芯片 ≤ 12（DATA-CONTRACT:277）且必须指向最终 accepted 轮
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e5-retry-chips.ts`
边界：`workflow-runner.ts:350-391`（`chipsOut`/`chipIds` 在 runLlmStep 外跨 attempt 共享，`:377` `chipsOut.length < MAX_META_CHIPS`）、`:461-462`、`:644` — 实际输出：

```text
scopeAttempts= 2 status= completed verdict= 不能接
chips count= 12 verified= 0
chips sample= [{"excerpt":"伪造摘录-0-不存在","verified":false}, ...]
scope exit actions= [ 'retry', 'pass' ]
```

期望：最终 accepted attempt 的 `evidenceChips` 应含该轮 verified 摘录（≥1 条 verified）；上一轮被丢弃的候选不应占满 12 个芯片位。

## 根因（假设 → 已证）

`chipsOut` / `chipIds` 建在 `runLlmStep` 之外跨 attempt 共享；失败 attempt 的 `verified:false` 候选先入；成功 attempt 的候选被上限挤掉。`retry→pass` 的 exit actions 表明最终轮确实 pass。

## 牵出的失败类

重试轮次间共享的投影数组未按 attempt 重置（cross-attempt projection bleed）｜处置：本轮仅建卡。

## 修法

evidence chips 按 attempt 隔离，只提交最终 accepted attempt 的 chips。

## 修复判据

回归测试 `tests/tools/multi-role-workflow-runner.tooling.test.ts`（含 BUG-335）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/engine/workflow-audit-core.ts",
    "tools/workflow-cli.ts",
    "checks/verify.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-335' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 1,
    "output": "BUG-335 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-335' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/multi-role-workflow-runner.tooling.test.ts"
  },
  "mistakeClass": "cross-attempt-chip-bleed",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
