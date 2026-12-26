---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-503：computeWorkflowWaves 不识别重复 stepId：简单图 ok、真实图误报 cycle

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-waves-duplicate：dup 图 computeWorkflowWaves ok/误报 cycle detected，validateMultiRoleWorkflowSpec 已能报 duplicate

## 症状

导出的 `computeWorkflowWaves` 不识别重复 stepId：简单图（两个同 id 无依赖 step）返回 ok:true waves [['a','a']]；在带依赖的真实 workflow 上把首个 step 复制重复，入度账被算坏 → 误报 `cycle detected among steps: host-economics-verdict`（真实原因被掩盖），buildWorkflowSummaryProjection 仍报 stepCount 5；而 validateMultiRoleWorkflowSpec 能报 duplicate。

## 复现

```sh
node --experimental-strip-types /tmp/deals-hunt-engine-core/probe-waves-duplicate.ts
# validate ok? false 1
# computeWorkflowWaves ok? false wave sizes [] total 0 steps.length 5
# simple dup: true [ [ 'a', 'a' ] ] []
# dup issues [ 'cycle detected among steps: host-economics-verdict' ]
```

## 预期合同及出处

`workflow-gate-core.ts:818-822` 注释「Make every stepId unique within a workflow」；同一文件 validateMultiRoleWorkflowSpec 会报 duplicate stepId。computeWorkflowWaves 是导出 API 且 workflow-runner 直接调用。

## 根因（已证）

`workflow-gate-core.ts:637-645` 没有 seenStepId 集合，byId.set 直接覆盖、inDegree/dependents 被重复 set；重复检测只在 validateMultiRoleWorkflowSpec。

## 去重

无同条。


## 修法

`computeWorkflowWaves` 在 byId 构建前用 seenStepIds 报 `duplicate stepId`（同 validate 文案）；`validateMultiRoleWorkflowSpec` push waveCheck.issues 前按 `jsonPath\u0000message` 去重，避免同一根因两份诊断。

## 牵出的失败类

同机制再次发生｜mistakeClass: declarative-workflow-gate-contract｜处置：L1 类修——重复 stepId 在波次算法唯一入口先被识别为结构错误，不进入 inDegree 账。

## 修复判据

简单 dup 图 ok:false 报 duplicate（不报 cycle）；真实 workflow 复制 step 后 duplicate issue 恰 1 条（非 2）且不误报 cycle；合法图回归不变。

授权：用户 2026-12-27 /goal 直派（W3）

## 修复落地（2026-12-27）

验证：BUG-503 knownBug 转普通 test 通过；新增 validate duplicate issue count===1 断言；W3 测试 5 pass；pnpm test 1079/1079。

审查：通过 — interrogate-W3/2026-12-27（0 P0；1 P1/4 P2 全部已修并复测：ES2022 isWellFormed、presentationMeta 截断边界、duplicate issue 去重、subkernel reason sanitize；边界回归已补）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "tests/engine/ledger-evidence-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 1,
    "output": "旧 simple dup: computeWorkflowWaves ok true [[a,a]]；真实图误报 cycle detected among steps: host-economics-verdict；validate duplicate issue count 2"
  },
  "green": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  },
  "mistakeClass": "declarative-workflow-gate-contract",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 validateMultiRoleWorkflowSpec 会先拦重复 stepId，computeWorkflowWaves 直接调用不会遇到；实测简单重复图 ok:true，真实图误报 cycle，validate 又重复报两条 duplicate，已在 compute 入口检测并让 validate 按 jsonPath+message 去重。"
}
```
