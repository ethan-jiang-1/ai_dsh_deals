---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-408：并发两次 toggleOfficialConnectLive 都按旧 phase 算 nextEnabled=true：双击只开一次

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane I：并发两次 toggleOfficialConnectLive（await 前读旧 phase）→ 两次都开，calls=2

## 症状

并发两次 `toggleOfficialConnectLive` 都按旧 phase 算 `nextEnabled=true`（`:1612` 在 await 前、无锁）→ 双击只开一次，最终 connected；`probes1.ts` I10 复现（calls=2）。

## 分诊与授权

- 严重级：P2 — 双击开关竞态（两次只能开、不能关）。
- 表面 / 边界：`client/connector-model.ts` toggleOfficialConnectLive / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane I report I-9 / `probes1.ts` I10（calls=2）。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

toggleOfficialConnectLive 串行队列；第二次读新 phase。

## 修复判据

回归测试 `tests/client/connector-state-guards.client.test.ts`（含 BUG-408）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-408' tests/client/connector-state-guards.client.test.ts",
    "exit": 1,
    "output": "BUG-408 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-408' tests/client/connector-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  },
  "mistakeClass": "concurrent-toggle-stale-phase",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
