---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-314：assertDshSubsetObjectSchema 放行 11 类真实 DSH assertObjectJsonSchema 会拒的 workflow outputSchema（关键字错位/enum/const/annotation）

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane A（RE-31 差分对拍）：以本机真实 @deepseek-ai/dsh-tools assertObjectJsonSchema 为 oracle 逐样例对拍 assertDshSubsetObjectSchema

## 症状

`assertDshSubsetObjectSchema()` / `validateMultiRoleWorkflowSpec()` 接受大量真实 DSH `0.3.0-rc.4` 的 `assertObjectJsonSchema()` 会直接拒绝的 schema。用本机真实 `@deepseek-ai/dsh-tools` oracle 对拍 15 个样例，我们 `ok:true` 而 DSH 抛 `UNSUPPORTED_SCHEMA` 的有一大把：`enum` 标在 object 上、`items` 标在 object 上、`required` 标在 string 上、空 enum、enum/const 类型不匹配、`const` 不在 enum 内、`description` 非 string、`default` 非 lossless JSON、标量上的 `additionalProperties` 等。因此 Layer 2 工作流能通过 `validateMultiRoleWorkflowSpec` 与 loader 校验，到 live `subagents.startActivation({ outputSchema })` 才被 DSH 拒（"校验通过 ≠ 真能跑"）。

## 分诊与授权

- 严重级：P1 — 工作流 v2 `outputSchema` 硬门禁的合同是"与真实 `dsh-tools` `assertObjectJsonSchema()` 对拍"（`workflow-gate-core.ts:549-551` 注释 + DATA-CONTRACT:273）；现有校验器放行 11 类非法 schema，且 `probes/dsh-contract-smoke.ts` 的交叉校验只覆盖仓库内 10 个合法 workflow，所以门禁不会发现。
- 表面 / 边界：`engine/workflow-gate-core.ts`（DSH 子集 schema 校验） / ② 行为
- DSH 不变量：fail-loud；校验通过必须真能在 DSH 使用
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-schema-diff.ts`（加载本机真实 DSH oracle 逐条对拍）
边界：`workflow-gate-core.ts:402-547` 的 `checkDshSchemaNode` 只查未知关键字/type 与 oneOf 互斥/object 的 properties+required/array 的 items，未查关键字与 type 错位、enum/const 类型、annotation 类型 — 实际输出（节选）：

```text
enum on object type        ours=true   dsh=THREW ... enum is not supported on type "object"
items on object type       ours=true   dsh=THREW ... items is not supported on type "object"
required on string type    ours=true   dsh=THREW ... required is not supported on type "string"
empty enum                 ours=true   dsh=THREW ... enum must be a non-empty array of string values
enum type mismatch         ours=true   dsh=THREW ... enum must be a non-empty array of number values
const type mismatch        ours=true   dsh=THREW ... const must be a string value
const not in enum          ours=true   dsh=THREW ... const must be one of ... enum
description non-string     ours=true   dsh=THREW ... description must be a string
additionalProperties on scalar ours=true dsh=THREW ... additionalProperties is not supported on type "string"
valid baseline             ours=true   dsh=ok
```

例：`{ type:'object', properties:{ x:{ type:'object', enum:[{a:1}] } } }` → `assertDshSubsetObjectSchema(...).ok === true`，真实 DSH 抛 `UNSUPPORTED_SCHEMA`；同一 schema 塞进 `steps[0].outputSchema` 时 `validateMultiRoleWorkflowSpec(...).ok === true`。

## 根因（假设 → 已证）

浏览器安全镜像 `checkDshSchemaNode`（`workflow-gate-core.ts:402-547`）只做了"表层关键字存在性"校验，没有实现真实 DSH `json-schema.ts` 的 `UNSUPPORTED_SCHEMA` 规则：`is not supported on type`（`:320` 附近）、enum 非空且类型匹配（`:358`）、const 类型/在 enum 内（`:365`）、`description` 必须 string（`:270`）、annotation 必须 lossless JSON（`:261`）。`assertDshSubsetObjectSchema`（`:552-567`）只补 root type 校验。

## 牵出的失败类

浏览器安全镜像校验器与真实 DSH oracle 漂移（mirror drift）｜处置：本轮修复（dsh-schema-mirror-drift）。

## 修法

`checkDshSchemaNode` 补齐真实 DSH `assertObjectJsonSchema` 的规则：`properties`/`required`/`additionalProperties` 仅 object、`items` 仅 array、`enum`/`const` 仅标量；标量 enum 非空且类型匹配、const 类型匹配且在 enum 内、`description`/`title` 必须 string、annotation 必须 lossless JSON（新增 `isLosslessJsonValue`）；保留原有未知关键字 / depth / oneOf 校验。

## 修复判据

11 类 DSH 拒的样例（enum on object、items on object、required on string、空 enum、enum/const 类型错配、const 不在 enum、description 非 string、default 非 lossless、标量 additionalProperties）`assertDshSubsetObjectSchema.ok === false`；合法 baseline true；7 条内置 workflow 的 outputSchema 仍过 validate。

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
    "command": "node --test --test-name-pattern='BUG-314' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-314 新回归测试在修复前失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-314' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "dsh-schema-mirror-drift",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态校验/行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
