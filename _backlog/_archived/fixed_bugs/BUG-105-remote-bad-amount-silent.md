---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-105：远端 L0 金额解析失败 / 无 id 的行被静默丢弃：remoteCache.skipped 无记录，source 仍报 fresh

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 异常隔离路径定向：在 demo 缓存副本写一行金额为 abc 的远端 L0，buildHomeSnapshot 的 remoteCache.skipped/conflicts 与 source 状态无任何反映。

## 症状

`缓存/L0/商机表.csv` 某行金额 `abc`（或空 / 无 id）时，该商机既没有冲突条目也没有任何 skipped 原因，`sources[0].state='fresh'` —— 读快照的人看不出远端这条被丢弃，等价于「无冲突」。复现输出：sources=[{id:crm-cloud-ro,state:fresh}]、skipped=[]、conflicts=['OPP-1101']（OPP-1102 消失）、无任何 1102/金额 的 skipped 文案。本地商机表同样坏金额会被报告为 unknown/skipped；DATA-CONTRACT 与 engine AGENTS 都要求坏行返回未知/跳过/待核实，不静默忽略。

## 分诊与授权

- 严重级：P1 — 远端坏行被静默丢且 source 仍 fresh，用户会把「读不出」当「无冲突」，可能按本地值下单。
- 表面 / 边界：engine remote-cache / ② 行为（buildHomeSnapshot 直接调用）
- DSH 不变量：缺数据必须显式可见（fail-closed）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-105/repro-remote-bad-amount-silent.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md「输入格式」重复表头/空文件/无法解析为数字的业务值会被报告；packages/dsh-deals-butler/src/engine/AGENTS.md「缺文件、缺列、解析失败、原文摘录找不到：返回未知/跳过/待核实，不要补默认值或静默忽略」。

代码：packages/dsh-deals-butler/src/engine/remote-cache.ts:509 `if (id === '' || seenRemoteIds.has(id) || amountCents === null) continue`（同样 :517、:520-521 无 skipped）；:429-441 逐行解析前就标 fresh。

## 根因（假设 → 待证）

逐行失败分支直接 continue，未 skipped.push(...)；source 状态在解析前由 evaluateSourceFreshnessAndSwr 无条件定 fresh。修法：坏行写 skipped（含行号/原因）并让 source 不冒充 fresh，或标降级。

## 修法

远端 L0 逐行解析的三个静默 continue 改为写 skipped（缺商机ID / 重复商机ID / 金额无法解析，均带行号），空表或重复表头也写 skipped；不再让坏行等价于无冲突。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-remote-bad-amount-silent.ts](../../../tests/repro/BUG-105/repro-remote-bad-amount-silent.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/remote-cache-and-provenance.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-105/repro-remote-bad-amount-silent.ts",
    "exit": 1,
    "output": "BUG: malformed remote amount row is silently dropped (no skipped entry) and source still reports fresh"
  },
  "green": {
    "command": "node tests/repro/BUG-105/repro-remote-bad-amount-silent.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/remote-cache-and-provenance.contract.test.ts"
  }
}
```
