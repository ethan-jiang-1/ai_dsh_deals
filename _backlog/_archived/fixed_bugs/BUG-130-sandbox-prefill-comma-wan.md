---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-130：粘贴预演认「1,250 万」但「打开沙盒」预填仍截成 250 万（BUG-106 同源残留）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 跨出口对拍：同一 draft 的 previewPastedQuote（BUG-106 已修支持千分位）与同屏「打开沙盒」预填正则逐值对比；client-hooks 挂载 conversation.input.dock 读 pendingSandboxPrefill。

## 症状

同一份粘贴草稿 `客户想压到 1,250 万、质保 3 年、垫资 150 天，江北机场`：

- 同屏「粘贴预演」pill 用 `previewPastedQuote`（BUG-106 已修，支持千分位）读出 1,250 万，推演 34.40%「有条件接」；
- 点「打开沙盒」后，`pendingSandboxPrefill.quoteWan === "250"`（`session-fusion.ts:675` 的正则仍从逗号后匹配到 250），沙盒按 250 万推演 −205.69%「不能接」。

preview pill 与「打开沙盒」预填是从同一 draft 同一屏出发的同一事实两个出口，金额口径相反。

## 分诊与授权

- 严重级：P1 — 同一输入在 preview 与 sandbox 两处给出相反商业结论（1,250 万/有条件接 vs 250 万/不能接），是 BUG-106 已确认 P1 的残留同源路径。
- 表面 / 边界：client（session-fusion.ts conversation.input.dock prefill）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/client-state/repro-preflight-comma-prefill.ts`（exit 1 = 缺陷复现；用 client-hooks 挂载 dock，读 `pendingSandboxPrefill`）。

合同依据：BUG-106 已修卡（千分位万金额）；`engine/session-matter-core.ts:416-423` 的 preview 已用 `(?:\d{1,3}(?:,\d{3})+|\d+)` 的千分位分组。同屏同 draft 的预填必须同值。

代码：`packages/dsh-deals-butler/src/client/session-fusion.ts:675` 的预填正则 /(?:^|[^\d.-])(\d+(?:\.\d{1,6})?)\s*万/ 无误（未同步 preview 的千分位修法）。

## 根因（假设 → 已证）

已证 — `previewPastedQuote` 的 BUG-106 修法（千分位）没有同步到 session-fusion.ts:675 的 `wanMatch`；`1,250 万` 被预填正则从逗号后截成 `250`。repro 打印 `quoteWan === "250"`。

## 修法

新增与 engine preview 同语法的 matchWanAmount()（1,250 万→1250，去逗号），沙盒预填改用它。

## 牵出的失败类

同 BUG-106 的「逗号千分位万金额」失败类（第 2 次，修法只落一路）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）；典型类修应让 preview 与 prefill 共用同一个解析 helper。

## 修复判据

- 复现脚本 exit 0（prefill.quoteWan === "1250"，与 preview pill 一致）；修前 exit 1。
- 负控/邻接：无千分位、`1.5 万`、`1250万` 等既有写法继续正常；同源写法（其余 wanMatch 等）同步复用同一解析，不能再各写一份。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "tests/client/client-state-edge.client.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/client-state/repro-preflight-comma-prefill.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/client-state/repro-preflight-comma-prefill.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
