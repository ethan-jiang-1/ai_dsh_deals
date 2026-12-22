---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-146：合同账只验命令形状：唯一证据换成 package.json 不存在的 `pnpm no-such-script-xyz` 仍 verifyContractTestMap 0 problems

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 双投影/门禁：把合同行证据换成一个不存在的 pnpm script 看 could pass。

## 症状

合同—测试追踪账的 hasCommand 只验命令形状（/^\s*(?:node --test|pnpm |npm run|npx )\S/）：把 DC-01 的两个证据链接删掉、唯一的命令证据换成 `pnpm no-such-script-xyz`（package.json 没有这个 script）后 verifyContractTestMap 仍 0 problems。

## 分诊与授权

- 严重级：P2 — 条款账的「已覆盖」可被虚构命令伪造（判断面假绿），BUG-079 残留缝。
- 表面 / 边界：gate（checks/contract-map.ts）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/gates-docs/repro-contract-map-fake-command.ts`（exit 1 = 缺陷复现）。

依据：docs/verification/CONTRACT-TEST-MAP.md「每行是一个可证伪的条款：…→ 断言/复跑」。

## 根因（假设 → 已证）

已证 — hasCommand 只做 pnpm/node/npx 前缀文本匹配，不查 package.json scripts。

## 修法

复跑命令不再只看形状：pnpm/npm run script 必须存在、node --test 目标须存在、npx 须在 node_modules/.bin；并修了原先 node --test 正则因空格匹配不上的旧缝。

## 牵出的失败类

同 BUG-079「合同账命令证据只看形状」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（不存在的 npm script 被拒）；修前 exit 1。
- 负控/邻接：真实存在的 node --test/pnpm 脚本继续通过。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/contract-map.ts",
    "tests/checks/contract-map.contract.test.ts",
    "checks/gate-negative.ts",
    "checks/README.md",
    "tests/checks/gate-integrity-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-contract-map-fake-command.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-contract-map-fake-command.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-integrity-edge.contract.test.ts"
  }
}
```
