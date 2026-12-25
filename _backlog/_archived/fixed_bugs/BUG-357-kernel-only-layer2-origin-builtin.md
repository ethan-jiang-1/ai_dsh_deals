---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-357：只注册自定义 kernel 的 Layer 2：kernel 生效但 origin=builtin、customized=false，/deal 仍称标准口径

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane D：registry 只注册自定义 kernel，loadArchetypeBlueprints 后看 overlayStatus/applied、origin、projection.customized 与 kernelApplied=true

## 症状

只注册自定义 kernel 的 Layer 2 → `overlayStatus='applied'` 但 `origin='builtin'`、projection `customized=false`，`/deal` 仍说「使用随包标准口径」，而 kernel 实际生效（H08：`kernelApplied=true`）。`blueprint-loader.ts:665-666` + `:945-1032` 未为 kernel 设 origin。

## 分诊与授权

- 严重级：P2 — 投影/文案说「标准口径」但实际已用自定义 kernel（假「标准」标示）。
- 表面 / 边界：`engine/blueprint-loader.ts` 的 origin/customized 投影 / ② 行为
- DSH 不变量：来源标注必须与实际生效一致
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/H08-kernel-only-origin.ts`（见 lane D report D8）：kernelApplied=true 而 origin=builtin、customized=false。

## 根因（假设 → 已证）

kernel 注册分支未设置 origin/customized 标记，只有 threshold/override 分支会设。

## 牵出的失败类

自定义 kernel 的来源标注漏写（kernel origin unset）｜处置：本轮仅建卡。

## 修法

l2Snapshot.activeKernels 的每个 archetype 在 loadArchetypeBlueprints 里把 blueprint state.origin 置 company-config（此前只有 overrides/workflows 才置），customized//deal 不再说标准口径。

## 修复判据

只注册 kernel 的 Layer2 → blueprint.origin company-config、buildArchetypeProjection customized true。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b2（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B2（首轮 5 P2 已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "tests/engine/workflow-gate-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-357' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-357 新回归断言在 7ca0e82 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-357' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "kernel-only-layer2-origin-builtin",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时校验/加载顺序与 CLI 行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
