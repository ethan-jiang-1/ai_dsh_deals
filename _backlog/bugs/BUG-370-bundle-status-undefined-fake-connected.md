---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-370：listBundles 失败后 bundleStatus 仍 undefined，资料卡「连接」内存 toggle 假造 connected 并进入本次提问来源

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I（RE-31 状态机/差分）：listBundles 返回 ok:false 后点 intake 的 连接 → phase=connected、bundleStatus=undefined、extraSources 计入；BUG-108 的 undefined 相邻变体

## 症状

`listBundles` 失败/缺失后 `bundleStatus` 仍为 `undefined`，常用资料卡「连接」直接走内存 `toggleOfficialConnect` 假造 `connected` 并进入本次提问来源：`connector-intake-view.ts:79-87` 只对 `bundleStatus === 'missing'` disabled；`undefined` 落到 `connectorStore.toggleOfficialConnect(app.id)`，`connector-model.ts:2035-2047` 直接 `phase:'connected', enabledForTurn:true` 无 RPC。复现（listBundles 返回 `{ok:false,error:{message:'offline'}}`、无 connectors 服务）：失败 sync 后 `kind=error rpcStatus=error rpcError=offline`，`tencent-docs: undefined disconnected false active=0`；点 intake 后 `phase=connected enabledForTurn=true bundleStatus=undefined active=1`、`extraSources=['tencent-docs']`、菜单 checked=true。是 BUG-108（只堵 missing）的 undefined 相邻变体。

## 分诊与授权

- 严重级：P1 — 在「连接器服务在、但 listBundles 失败」的真实降级路径上，老板点一下「连接」就得到一个从未发过 RPC 的 connected 来源并进入本次提问资料（假连接）；合同 client/AGENTS.md:10-11「不放当前不能兑现的按钮/不放假会话入口」、B1 Note:20「绝不伪装连接成功」。
- 表面 / 边界：`client/connector-intake-view.ts` × `client/connector-model.ts` / ② 行为
- DSH 不变量：fail-closed / 未知必须显式可见
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-i/probe5.ts`（另有 probes4.ts：connectors.watchServers 成功、listBundles 失败 → live + rpcError）
边界：`connector-intake-view.ts:79-87`、`connector-model.ts:2035-2047`、`:1500-1533`、`:1354-1384`、`:994-1026` — 实际输出：

```text
after failed sync: kind= error rpcStatus= error rpcError= offline
tencent-docs: undefined disconnected false active= 0
after intake click: phase= connected enabledForTurn= true bundleStatus= undefined active= 1
extraSources= ["tencent-docs"]
menu= [{"id":"src-toggle-tencent-docs","checked":true,"disabled":false}]
```

期望：`bundleStatus` 未知（无成功 listBundles）时「连接」不得在内存变 connected；保持 disconnected 并提示读不到/先刷新（或走真实 RPC 失败并显式报错）。

## 根因（假设 → 已证）

intake 只看 `bundleStatus === 'missing'`，unknown（undefined）落入内存 toggle；sync 失败时 `bundleStatus` 没被写（只有 `answer.ok && Array.isArray(value)` 才写）。BUG-108 的判据/测试只断言 missing。

## 牵出的失败类

未知 bundleStatus 未 fail-closed（undefined bundle status fake connect）｜处置：本轮仅建卡（BUG-108 相邻变体）。
