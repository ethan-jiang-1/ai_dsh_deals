---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-371：首次 listBundles 未回前点连接：officialEpoch 让在途 truth 整包丢失，fake connected 持续到下次 sync

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane I：pending listBundles 期间先 toggleOfficialConnect，再 resolve 为 missing，观察 phase=connected / bundleStatus=undefined / rpcStatus=live

## 症状

首次 `listBundles` 未回前点「连接」：`toggleOfficialConnect` 无条件 `officialEpoch += 1`（`connector-model.ts:2036`），使在途 `listBundles` 的 `epochBefore === officialEpoch` 检查（`:1362`）失败 → answer 的整份 official 合并被跳过（`:1363-1384`）；`anyOk` 已在 `:1357` 置 true → 最终 `kind:'live'` 且 UI 显示 connected。下一次 sync 才纠正。复现：pending promise 先 toggleOfficialConnect('tencent-docs') 再 resolve 为 availability:'missing' → 仍 `phase=connected enabledForTurn=true bundleStatus=undefined activeSourceCount=1`；再 sync 才 disconnected/missing。

## 分诊与授权

- 严重级：P1 — 同一「假连接」的竞态根因：在途 `listBundles` 的 truth 被整包丢弃；开常用资料 overlay 自动 sync 后抢在回复前点卡片即可达。合同「listBundles 真相必须能纠正状态」「绝不伪装连接成功」。
- 表面 / 边界：`client/connector-model.ts` 的 officialEpoch / in-flight official 合并 / ② 行为
- DSH 不变量：fail-closed / truth 不得被 stale 数据覆盖
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-i/probes3.ts`
边界：`connector-model.ts:1354-1362`（epochBefore/officialEpoch 守卫）、`:1363-1384`（被跳过的 official 合并）、`:2035-2046`（local toggle 无条件 bump epoch）、`:1426-1465`（watchServers 继续成功 → anyOk true）— 实际输出：

```text
before reply: bundleStatus= undefined phase= disconnected
after intake click (bundleStatus undefined path): phase= connected enabledForTurn= true bundleStatus= undefined
after listBundles says missing: phase= connected enabledForTurn= true bundleStatus= undefined
rpcStatus= live kind= live activeSourceCount= 1
extraSources= ["tencent-docs"]
after another sync: phase= disconnected bundleStatus= missing enabledForTurn= false
```

（I-20 变体 availability:'installation'、enabled:false 同样 connected/undefined；I-21 真实 enabled:true 也留下 bundleStatus undefined。）
期望：在途 listBundles 的 truth 不应被一次内存 toggle 整包丢弃；至少 `bundleStatus` 应写入，或未确认前不允许内存 toggle。

## 根因（假设 → 已证）

`toggleOfficialConnect` 无条件 `officialEpoch += 1`，令在途 listBundles 的 epoch guard 失效并整包 skip 合并；`anyOk` 仍为 true → live。

## 牵出的失败类

epoch 守卫在成功路径上把真相丢掉（epoch guard drops in-flight truth）｜处置：本轮仅建卡（BUG-109 修复的邻接漏洞）。

## 修法

legacy toggleOfficialConnect 仅在 bundleStatus 已确认 installed/enabled 时才翻转并 bump officialEpoch；undefined（首次 listBundles pending）时 fail-closed 不动作，在途 listBundles 的 truth 得以正常落地（bundleStatus 写入，phase/enabledForTurn 按真值）。

## 修复判据

pending listBundles 期间 toggleOfficialConnect：phase 仍 disconnected/enabledForTurn false；resolve missing→bundleStatus missing+disconnected；installed+disabled→installed+disconnected；enabled→enabled+connected。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-f1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch F1（PASS；P2 显式 packageName 无 RPC 回退已修）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "tests/client/connector-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-371' tests/client/connector-state-guards.client.test.ts",
    "exit": 1,
    "output": "BUG-371 新回归断言在 a2ae02d 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-371' tests/client/connector-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  },
  "mistakeClass": "epoch-guard-drops-inflight-truth",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "client 状态机 fail-closed 与异步竞态；无编译期类型或集中门禁可直接捕获"
}
```
