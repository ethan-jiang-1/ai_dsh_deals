---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-143：check:runtime 新接入的 probe:dsh-contract 不在接线 pin 清单里（删掉全绿）；同一 pin 的 CI 正则也接受 `pnpm check:full || true`

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 门禁变异反审：在 /tmp 副本删掉 check:runtime 的新 probe 段 / 把 workflow 改成 || true 看 pin 是否仍绿。

## 症状

`check:runtime` 里 3.0 新接入的 `pnpm probe:dsh-contract` 不在接线 pin 闭集（tests/checks/page-states.contract.test.ts 的 required 只有 6 个 probe）里：从 check:runtime 删掉这一段，pin 测试仍 exit 0、verify 仍 ok。同一 pin 的 CI 正则是 `/run:\s*pnpm check:full/` 子串匹配，把 workflow 改成 `run: pnpm check:full || true` 也仍绿。

## 分诊与授权

- 严重级：P2 — 判断面假绿（新接入的真 DSH snapshotJsonValue 契约探针可被静默删掉；CI 可被改成 fail-open），当前树未发生。
- 表面 / 边界：gate（接线 pin 测试 / CI workflow）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/gates-docs/repro-wiring-pins-gap.ts`（exit 1 = 缺陷复现；在 /tmp 副本里删 check:runtime 的 probe:dsh-contract 段并改 workflow）。

依据：docs/verification/VERIFICATION.md 称把 `pnpm probe:dsh-contract` 接入 `check:runtime`；tests/checks/page-states.contract.test.ts:14 的 required 闭集只有 6 个 probe；:18 的 CI 正则只做子串匹配。

## 根因（假设 → 已证）

已证 — 3.0 新接入的 probe 没有列进 pin 的 required；CI 正则未锚定整行。同 BUG-086 的「接线 pin」失败类复发。

## 修法

required probe 闭集补 probe:dsh-contract；CI 断言改整行锚定拒 || true；gate-negative 补 2 个变异；repro-runner 剥掉 NODE_TEST_CONTEXT（否则内层 node --test 被递归跳过假绿）。

## 牵出的失败类

同 BUG-086「check:runtime 接线 pin 漏新段」失败类（第 2 次）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（删 dsh-contract 段让 pin 测试红；`|| true` 的 workflow 让 pin 红）；修前 exit 1。
- 负控/邻接：正常 check:runtime 接线保持绿。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tests/checks/page-states.contract.test.ts",
    "checks/gate-negative.ts",
    "tests/helpers/hunt2/repro-runner.ts",
    "checks/README.md",
    "tests/checks/gate-integrity-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-wiring-pins-gap.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-wiring-pins-gap.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-integrity-edge.contract.test.ts"
  }
}
```
