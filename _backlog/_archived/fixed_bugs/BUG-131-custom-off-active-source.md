---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-131：已关闭的自定义 MCP（phase=disconnected）仍被列为活跃只读来源，来源数多算

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 同一事实多出口：connector-model 的 getActiveSourceCount() 与 activeExtraSources()/设置页来源数对拍，构造 state off 的自定义 MCP。

## 症状

自定义 MCP 服务器 `state: 'off'` 时，`state.custom` 保留该 server 且 `phase = 'disconnected'`，`getActiveSourceCount()` 只数 connected（=1）；但 `activeExtraSources()` 的 custom 循环没有任何 phase 过滤，仍把 `legacy_erp` 以 `status: 'ok'`、`detail: 'readonlyShort'`、`readOnly: true` 加入 `seamExtensions.extraSources`。结果：extraSources.length=2 而 getActiveSourceCount()=1；设置页来源数显示 3（local+2）而非 2；「本次提问资料」菜单也列出已关闭的连接器。

## 分诊与授权

- 严重级：P1 — 来源口径/来源数错误：被关闭的连接器仍以 status ok 的只读来源展示（设置页、账本来源列表、菜单），用户会以为它在本次提问中被读取。（若仅按呈现层可降 P2。）
- 表面 / 边界：client（connector-model.ts activeExtraSources / cockpit-seams / cockpit-dock）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/client-state/repro-custom-off-active-source.ts`（exit 1 = 缺陷复现）。

合同/一致性依据：`connector-model.ts:599-600` 的 official 循环只列 connected/expired；`getActiveSourceCount()`（~1422-1425）也只数 connected；`cockpit-seams.ts:286,341` 把 extraSources 拼入账本来源；`cockpit-dock.ts:1168` 的 settings 来源数 = extraCount+1。

## 根因（假设 → 已证）

已证 — `connector-model.ts:615-625` 的 custom 循环缺 phase 过滤；`mapRemoteServerRows`（959-980）把 state off/failed 的服务器保留在 state.custom 并设 phase disconnected，于是被原样当 active 来源。

## 修法

抽出 isActiveOfficialSource/isActiveCustomSource 共用 predicate，activeExtraSources 的 custom 循环只留 connected，getActiveSourceCount 复用。

## 牵出的失败类

同「active 来源过滤只做了一半」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）；建议与 getActiveSourceCount 共用一个 predicate。

## 修复判据

- 复现脚本 exit 0（extraSources 不含 phase=disconnected 的入口，与 getActiveSourceCount 一致）；修前 exit 1。
- 负控/邻接：connected 的 custom 仍被列出；expired official 行为不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "tests/client/client-state-edge.client.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/client-state/repro-custom-off-active-source.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/client-state/repro-custom-off-active-source.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
