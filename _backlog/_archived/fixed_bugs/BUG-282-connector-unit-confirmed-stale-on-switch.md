---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-282：connector-model切换映射单位不清unitConfirmed，状态与倍率差一万倍

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.04 配置状态机转换检测）

## 症状
用户在配置中心确认 `unitConfirmed = 'wan'` 后，再通过 `setMappingUnit('yuan')` 把单位切为元（倍率从 `1,000,000` 变为 `100`），`unitConfirmed` 仍保持 `'wan'`，造成已确认标签与实际缩放倍率差 10,000 倍。

## 分诊与授权
- 严重级：P1 — 10,000× 单位防错确认态在切换单位后未失效
- 表面 / 边界：client 面板（`connector-model.ts:1575`） / ② 行为
- DSH 不变量：fail-closed
- 触及面：公共行为 / 映射配置状态机
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-2.ts`（CHECK 7a）
边界：`packages/dsh-deals-butler/src/client/connector-model.ts:1575` — 实际输出：
```text
7a. After confirmUnit(wan) + setMappingUnit(yuan): { unitConfirmed: 'wan', mappingUnit: 'yuan', multiplier: 100 }
```

## 根因（假设 → 已证）
`setMappingUnit` 更新了 `mapping.unit` 与 `amountMultiplierToCents`，未将 `unitConfirmed` 重置为 `'pending'`。

## 牵出的失败类
关键配置变更未失效旧确认态｜处置：本轮仅建卡。

## 修法

Reset unitConfirmed to 'pending' in setMappingUnit whenever unit !== state.mapping.unit (keeping same-unit calls idempotent).

## 修复判据

- confirmUnit('wan') then setMappingUnit('yuan') sets mapping.unit='yuan', multiplier=100, unitConfirmed='pending'.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "tests/client/connector-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/connector-state-guards.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: actual 'wan' !== expected 'pending'"
  },
  "green": {
    "command": "node --test tests/client/connector-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  }
}
```
