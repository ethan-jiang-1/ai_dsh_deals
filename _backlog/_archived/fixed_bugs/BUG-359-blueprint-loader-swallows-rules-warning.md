---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-359：loadArchetypeBlueprints 吞掉 loadRules 的坏 JSON warning，overlayStatus=none 静默回退默认值

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane D：写坏 规则.json，loadRules 返回『不是合法 JSON』warning 但 loadArchetypeBlueprints warnings=[]、overlayStatus=none

## 症状

`loadArchetypeBlueprints` 吞掉 `loadRules()` 的 warning：坏的 `规则.json` 时 `loadRules` 有「不是合法 JSON」warning，但 loader `warnings=[]` 且 `overlayStatus='none'`（`blueprint-loader.ts:700-722`）。调用方因此不知道规则文件格式错误、回退到默认值。

## 分诊与授权

- 严重级：P2 — 重要输入的解析错误被吞（用户以为规则生效其实用了默认值）。
- 表面 / 边界：`engine/blueprint-loader.ts` loadRules 的 warning 传播 / ② 行为
- DSH 不变量：fail-loud；解析失败要有 warning
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/H10-rules-warning-swallow.ts`（lane D report D10）：坏 规则.json → loader warnings=[]、overlayStatus='none'；loadRules 本身返回「不是合法 JSON」warning。

## 根因（假设 → 已证）

`loadArchetypeBlueprints` 调 `loadRules()` 只看返回值，没有把其 warnings 并入 `loaded.warnings`。

## 牵出的失败类

下层 warning 在组合点被吞（warning swallow）｜处置：本轮仅建卡。

## 修法

loadArchetypeBlueprints 在 loadRules 后把 legacyRules.warnings 并入 loaded.warnings（此前吞掉坏 规则.json 的「读取规则文件失败」）。

## 修复判据

坏 规则.json → loaded.warnings 包含规则 warning（此前 []）。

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
    "command": "node --test --test-name-pattern='BUG-359' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-359 新回归断言在 7ca0e82 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-359' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "rules-warning-swallowed",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时校验/加载顺序与 CLI 行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
