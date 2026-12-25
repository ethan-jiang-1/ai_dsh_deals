---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-328：validateDshSubsetValue 与真实 DSH 值校验不一致：integer 拒 1e20 却接受 -0

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane A：用本机真实 DSH validateJsonSchemaValue 对拍 validateDshSubsetValue 的 integer/number 边界值

## 症状

`validateDshSubsetValue` 与真实 DSH `validateJsonSchemaValue` 的值判定不一致：`integer` 用 `Number.isSafeInteger` 会拒绝 `1e20` 与 `MAX_SAFE_INTEGER+1`（真实 DSH 的 `Number.isInteger` 接受）；`number`/`integer` 接受 `-0`，而 DSH 的 `isJsonNumber` 明确排除 `-0`。前者会让本可通过 DSH 的结构化输出在 exit gate 被误判（假失败/假降级），后者让本应被 DSH 拒绝的值通过本校验器。当前 10 个内置 workflow 无此场景，低频。

## 分诊与授权

- 严重级：P2 — 值校验器与真实 oracle 的边界偏差，当前内置 workflow 不触发。
- 表面 / 边界：`engine/workflow-gate-core.ts` 的 DSH 子集值校验 / ② 行为
- DSH 不变量：fail-loud / 与 DSH oracle 同判
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-schema-diff.ts`（末尾 value 段；DSH oracle）
边界：`workflow-gate-core.ts:626-627`；DSH `json-schema.ts:543-553` — 实际输出：

```text
value 100000000000000000000 ours= ["value.x must be an integer"] dsh= []
value 9007199254740992 ours= ["value.x must be an integer"] dsh= []
value 0 (即 -0)            ours= [] dsh= ["\"value.x\" must be an integer"]
value 1.5                  ours= ["value.x must be an integer"] dsh= ["\"value.x\" must be an integer"]
```

## 根因（假设 → 已证）

`:626-627` 的 `number` 只 `Number.isFinite`，`integer` 用 `Number.isSafeInteger`；真实 DSH 用 `Number.isInteger` + `isJsonNumber`（`!Object.is(value,-0)`）的组合。

## 牵出的失败类

浏览器安全值校验器与真实 DSH oracle 的数值边界漂移｜处置：本轮修复（dsh-value-validator-boundary-drift）。

## 修法

`validateDshSubsetValue` 的 number/integer 对齐 DSH `isJsonNumber`：有限且非 -0；integer 用 `Number.isInteger`（去掉 Number.isSafeInteger 上限）。

## 修复判据

-0 被拒；1e20 通过；1.5 拒；42 通过（与真实 DSH `validateJsonSchemaValue` 同判）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-a（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch A（首轮 1 P1 同波 block 计数已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "tests/engine/workflow-gate-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-328' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-328 新回归测试在修复前失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-328' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "dsh-value-validator-boundary-drift",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态校验/行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
