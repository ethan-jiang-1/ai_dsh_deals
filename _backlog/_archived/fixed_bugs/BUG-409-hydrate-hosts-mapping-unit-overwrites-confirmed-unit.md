---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-409：hydrateFromHostSnapshot 用 host mappingUnit 覆盖老板刚确认的 unitConfirmed/mapping.unit

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane I：confirmUnit('yuan') 后 host hybrid 变化 → 单位回 wan

## 症状

`hydrateFromHostSnapshot` 用 host 的 `mappingUnit` 覆盖老板刚确认的 `unitConfirmed` / `mapping.unit`（`:1122-1129`）：`confirmUnit('yuan')` 后 host hybrid 变化 → 变回 wan。

## 分诊与授权

- 严重级：P2 — 用户确认的单位被 host 快照重置（与 BUG-282 相邻）。
- 表面 / 边界：`client/connector-model.ts` hydrateFromHostSnapshot / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane I report I-10。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

unitConfirmedByUser 标记：host hydration 不覆盖老板确认单位。

## 修复判据

回归测试 `tests/client/connector-state-guards.client.test.ts`（含 BUG-409）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "tests/client/connector-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-409' tests/client/connector-state-guards.client.test.ts",
    "exit": 1,
    "output": "BUG-409 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-409' tests/client/connector-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  },
  "mistakeClass": "hydration-overwrites-user-confirmed-unit",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
