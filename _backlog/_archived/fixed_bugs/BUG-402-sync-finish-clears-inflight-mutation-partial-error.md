---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-402：同步收尾的 partialError=null 覆盖了进行中 mutation 的错误（policy denied switch 被清掉）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane I：在 sync 进行中写入 mutation 错误，并观察 sync 收尾把 partialError 清 null

## 症状

同步进行中写入的 mutation 错误（如 toggle 被拒）被该次 sync 收尾的 `partialError=null` 覆盖清掉（`connector-model.ts:492-494` + `:1503-1510`）：`node /tmp/bughunt-r5/lane-i/probes2.ts` 输出 `rpcError "policy denied switch"` → sync 后 `null`。

## 分诊与授权

- 严重级：P2 — 错误信息被清掉（用户看不到为何切换失败）。
- 表面 / 边界：`client/connector-model.ts` partialError / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

`cd /tmp/bughunt-r5/lane-i && node probes2.ts`


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

sync 收尾 live 的 partialError 不覆盖同步期间 mutation 错误。

## 修复判据

回归测试 `tests/client/connector-state-guards.client.test.ts`（含 BUG-402）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-402' tests/client/connector-state-guards.client.test.ts",
    "exit": 1,
    "output": "BUG-402 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-402' tests/client/connector-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  },
  "mistakeClass": "sync-settle-wipes-mutation-error",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
