---
status: 已修
severity: P2
opened: 2026-12-27
source: toolchain
---

# BUG-463：E2E CDP send() 无超时、ws 关闭不清 pending，Chrome 不回包会永久挂起

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

审计 session.ts send() promise 与 waitFor 实现：无 timeout 与 ws close/error 清理

## 症状

probes/e2e/session.ts 的 CDP `send()` 是裸 `new Promise`：没有 per-command 超时，也没有监听 websocket close/error 去 reject 所有 pending。`waitFor` 的 deadline 只有在 `await probe()` 返回之后才会被检查，所以 Chrome tab crash / page close / 不回包时整轮 E2E 会永久挂住（`session.step` 也没有 per-step deadline）。`waitForFrames`→`Runtime.evaluate awaitPromise` 同病。

## 复现

静态（可核对）：
```sh
grep -n 'const send = \|new Promise<Record<string, unknown>>' probes/e2e/session.ts   # → 685
grep -n "addEventListener('close'" probes/e2e/session.ts                                # → 无结果
```
`probes/e2e/session.ts:685-689` 无 setTimeout；`:639-683` 没有 ws close/error 的 pending 清理；`probes/shared/wait-for.ts:24-31` 的 timeout 在 `probe()` 之后。

## 预期合同

每个 CDP 命令有超时并 reject；websocket 关闭/错误要清空 pending；step 有总 deadline，不能让 runner 无限挂起（RE-61 Gate 03 的 bare sleep/无界等待卫生线）。

## 根因（已证）

`probes/e2e/session.ts:685-689,639-683,1006-1014`；`probes/shared/wait-for.ts:24-31`。

## 去重

无同题归档卡。


## 修法

新增 `CdpCommandQueue`（per-command timeout、settle、failAll，ws close/error 清 pending），替换裸 pending map；waitFor 用 Promise.race 让永不 settle 的 probe 也在 deadline reject；`withDeadline` 包住 session.step fn 总 deadline（120s 可配置）。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——每一条 CDP 命令、每次 probe 与每个 step 共享有界 deadline，连接断开会清空等待者。

## 修复判据

CdpCommandQueue 超时 reject、ws close failAll 清空、settle 清 timer；waitFor 永不 settle 也按 deadline reject；withDeadline 拒永不返回的 step 并在成功后清 timer；CDP timeout 常量 30s、step 120s。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：CDP queue 的 timeout/settle/failAll、waitFor 永不 settle 的 deadline、withDeadline 永不返回的 step 均按秒级通过；两个单测文件 all pass。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/session.ts",
    "probes/shared/wait-for.ts",
    "tests/probes/e2e-toolkit.unit.test.ts",
    "tests/probes/wait-for.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts tests/probes/wait-for.unit.test.ts",
    "exit": 1,
    "output": "旧实现：send() 的 new Promise 无 timeout；waitFor 在 probe 永不 settle 时挂住（新测试以 1s 兜底观察到 STILL_HANGING）"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts tests/probes/wait-for.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 CDP send 总会返回、waitFor deadline 在 await probe 后仍生效；实测无 timeout/无 pending 清空可永久挂起，已用 CdpCommandQueue + withDeadline 收口。"
}
```
