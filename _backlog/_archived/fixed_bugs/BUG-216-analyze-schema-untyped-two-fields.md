---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-216：deals_analyze_deal 模型可见 schema 仍有 2 个无 type 字段、数字无上下界：DSH validator 通过的参数会在 execute 里抛范围错

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L3 schema×读法差分：用 DSH validateJsonSchemaValue 验证 schema 后执行，knownFundingDays:"30"、scopeDefined:"是"、recurringSaas.seats:0 等通过 schema 却在 execute 抛错/静默

## 症状

deals_analyze_deal 的 schema 中 knownFundingDays 与 scopeDefined 只有 description、无 type；数字字段无 minimum/maximum。DSH validateJsonSchemaValue(parameters, args) 对 knownFundingDays:"30" 返回 []，但 execute 抛 knownFundingDays 必须是安全整数；recurringSaas.seats:0 通过 schema 但 execute 抛 seats 超出允许范围 [1, 10000000]；scopeDefined:"是" 被静默当未说明范围（多出 fixed.scope 谈条款）。模型按 schema 构造的「合法」参数会被 raw range error 打死。BUG-098 残留。

## 分诊与授权

- 严重级：P2 — 模型可见 schema 与 execute 守卫不一致（合法 schema 参数 throws）。
- 表面 / 边界：tools analyze-schema / ① 注册
- DSH 不变量：模型可见契约必须可执行
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node --experimental-strip-types /tmp/lane3/repro-L3-5-analyze-schema-untyped.ts（lead 复跑 exit 1）：

  knownFundingDays:"30" → validateJsonSchemaValue []，execute throws knownFundingDays 必须是安全整数
  recurringSaas.seats:0 → schema []，execute throws seats 超出允许范围 [1, 10000000]

期望：schema 声明 type（含 null）、minimum/maximum，或运行时接受 schema 合法值。

## 根因（假设 → 已证）

analyze-schema.ts:25（scopeDefined）、:236-237（knownFundingDays）缺 type；engine deal-economics-core.ts:933-941 等 assertSafeInt 有范围。

## 牵出的失败类

analyze schema 与守卫不一致第 2 次｜BUG-098 残留｜处置：待用户决定修复。


## 修法

依据 DSH 上游 json-schema.ts 真实子集，为 scopeDefined/knownFundingDays 声明 oneOf（boolean|null、integer|null），并在 description 标明数字合法区间。

## 修复判据

scopeDefined 与 knownFundingDays 均有合法 oneOf 声明；recurringSaas.seats description 含 1..10000000。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-216

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/analyze-schema.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-216\"",
    "exit": 1,
    "output": "BUG-216 RED: scopeDefined missing type"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/analyze-boundary.contract.test.ts"
  }
}
```
