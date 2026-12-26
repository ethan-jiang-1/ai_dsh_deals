---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-470：deals_audit_workflow.mode 非法/大小写值静默当 dry-run 且 ok:true

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

传 mode=LIVE/bogus/123/null/"" 均得到 ok true status dry-run，无 invalid argument

## 症状

`deals_audit_workflow` 的 `mode` 是 enum `['dry-run','live']`，但非法值全部静默当 dry-run 并返回 ok:true：`mode:"LIVE"`（大小写）、`"bogus"`、`123`、`null`、`""` 都得到 `ok true mode dry-run status dry-run`。调用者以为发起了 live 审校，实际只拿到预演结果且无任何错误。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-audit.ts
# AUDIT mode "bogus" → ok true mode dry-run status dry-run
# AUDIT mode 123 → ok true mode dry-run status dry-run
# AUDIT mode null → ok true mode dry-run status dry-run
```

## 预期合同

tooling.ts:1460 的 schema mode enum `['dry-run','live']`；非法输入应 fail-loud（invalid argument），不能伪装预演成功（同类先例 BUG-076）。

## 根因（已证）

`tooling.ts:1491`：`const mode = args.mode === 'live' ? 'live' : 'dry-run'`。

## 去重

无同条。


## 修法

`deals_audit_workflow` 入口在 workflowId 后校验 args.mode：undefined 默认 dry-run；否则必须精确等于 "dry-run" 或 "live"，其他（含大小写、数字、null、空串）抛 invalid argument。

## 牵出的失败类

同机制再次发生｜mistakeClass: dict-prototype-and-input-validation｜处置：L1 类修——mode 的唯一取值点先做 enum 校验，非法输入 fail-loud。

## 修复判据

mode=LIVE/bogus/123/null/"" 全 reject /invalid argument.*mode/；合法 dry-run 与 live 路径不变。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：5 种非法 mode 均 reject；合法 dry-run 返回 ok/mode dry-run；W2 tool 测试 6/6。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/input-contract-hardening.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 1,
    "output": "旧 mode \"bogus\" → ok true mode dry-run status dry-run；123/null 同样静默 dry-run"
  },
  "green": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/input-contract-hardening.tooling.test.ts"
  },
  "mistakeClass": "dict-prototype-and-input-validation",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 `args.mode === live ? live : dry-run` 的宽松三元能兜住坏输入；实测 LIVE/bogus/123/null/\"\" 全部 ok:true 当预演，已改为先校验 enum 再取值。"
}
```
