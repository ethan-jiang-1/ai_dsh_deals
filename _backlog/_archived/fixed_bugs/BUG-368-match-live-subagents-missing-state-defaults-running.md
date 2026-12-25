---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-368：matchLiveWorkflowSubagents 对无显式状态的 catalog 条目仍点亮 running（契约要求 only explicit status）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane B：按真实 DSH rc.4 subagentCatalog 条目（无 state）调 matchLiveWorkflowSubagents，输出 phase:'running' 而非 waiting

## 症状

`matchLiveWorkflowSubagents` 对**无显式状态**条目仍点亮为 `running`：`workflow-audit-core.ts:503-519` 在 `statusRaw===''` 时落到 `running`/`retrying`。但 Note:19 与源码注释（`:466-476`）都写「仅当投影条目带显式状态与合法时间戳时才点亮」。真实 DSH 0.3.0-rc.4 `subagentCatalog` 条目只有 `id/createdAt/mode/label/name?`、**无 state/status**（`projection-types.ts:10-43`），所以任何匹配到的条目都会被当成 running。当前被 BUG-360 的 null 早退掩盖（修了 startedAt 后立刻暴露）。

## 分诊与授权

- 严重级：P2 — fail-closed 合同被破：无状态的 catalog 条目被当成 running（虚假点亮）。
- 表面 / 边界：`engine/workflow-audit-core.ts` matchLiveWorkflowSubagents / ② 行为
- DSH 不变量：fail-closed（无显式状态应保持 waiting）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-b/repro-b2-no-state.ts`
边界：`workflow-audit-core.ts:503-519`、`:466-476` — 实际输出：

```text
without explicit state : {"sow-scope-audit":{"stepId":"sow-scope-audit","phase":"running","attempt":0,"subagentName":"w1-aaaa-sow-scope-auditor-a0"}}
with state=running      : ... phase running ...
```

期望：无 state 的条目（真实 rc.4 catalog 形状）应保持 waiting；只有带显式状态+合法时间戳才点亮。

## 根因（假设 → 已证）

`statusRaw === ''` 分支缺省落到 running/retrying，与注释/Note 的「显式状态才点亮」相反。

## 牵出的失败类

缺省状态落到 running 的 fail-open（missing status defaults to running）｜处置：本轮仅建卡。

## 修法

matchLiveWorkflowSubagents 对无显式 state 的 catalog 条目保持 waiting。

## 修复判据

回归测试 `tests/engine/workflow-audit-core.contract.test.ts`（含 BUG-368）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-368' tests/engine/workflow-audit-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-368 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-368' tests/engine/workflow-audit-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-audit-core.contract.test.ts"
  },
  "mistakeClass": "missing-status-defaults-running",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
