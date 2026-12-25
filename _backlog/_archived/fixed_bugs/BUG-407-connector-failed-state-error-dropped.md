---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-407：DSH state:failed 的 error 原因被丢弃，UI 还把 failed 显示成停用

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane I：mapRemoteServerRows 丢 state failed 的 error 字段，config-bay 显示停用

## 症状

DSH `state:'failed'` 的 `error` 原因被丢弃（`RemoteServerRowLike` 无 error 字段，`:230-239`、`:1400-1407`），UI 还把它显示成「停用」（`config-bay-view.ts:338`）。

## 分诊与授权

- 严重级：P2 — 失败原因不可见、状态文案错（failed 显示停用）。
- 表面 / 边界：`client/connector-model.ts` mapRemoteServerRows × `config-bay-view.ts` / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane I report I-8。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

捕获 DSH state:failed 的 error；新增 failed phase 与 UI 失败展示。

## 修复判据

回归测试 `tests/client/connector-state-guards.client.test.ts`（含 BUG-407）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-407' tests/client/connector-state-guards.client.test.ts",
    "exit": 1,
    "output": "BUG-407 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-407' tests/client/connector-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  },
  "mistakeClass": "failed-state-dropped-as-disabled",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
