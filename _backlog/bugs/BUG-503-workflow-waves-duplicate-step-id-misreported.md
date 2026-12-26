---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-503：computeWorkflowWaves 不识别重复 stepId：简单图 ok、真实图误报 cycle

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`workflow-gate-core.ts:637-645` 没有 seenStepId 集合，byId.set 直接覆盖、inDegree/dependents 被重复 set；重复检测只在 validateMultiRoleWorkflowSpec。

## 去重

无同条。
