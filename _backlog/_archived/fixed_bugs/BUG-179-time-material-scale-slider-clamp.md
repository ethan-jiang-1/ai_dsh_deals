---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-179：time-material 合法 scaleBps=50000 超出 deal-canvas 滑块 max=20000：真 Chrome 把滑块值截成 20000 而标签仍显示 500%

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

renderToStaticMarkup 看 slider min/max/value 与 BUG-126 engine 合法域 1000..50000 对拍；Chrome headless 实测 valueAsNumber。

## 症状

time-material 合法 scaleBps=50000 超出 deal-canvas 滑块 max=20000：SSR 渲染 <input id="lever-scaleBps" type="range" min=5000 max=20000 step=1000 value=50000> 且标签 500%；本机 Chrome headless 实测该 range 被 sanitize 为 valueAsNumber=20000，用户一碰滑块即从 5x 跳回 ≤2x；合法 base=1000 也会被抬到 5000。

## 分诊与授权

- 严重级：P2 — 仅影响合法极值/越界 base snapshot 的画布滑块显示与首次拖动，会导致金额口径跳变；常规 0.5x..2x 数据不受影响。
- 表面 / 边界：client（deal-canvas-view.ts 滑块范围）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/client-followup/repro-time-material-scale-slider-clamp.ts`（exit 1 = 缺陷复现）。

依据：BUG-126 / deal-economics-core.ts:898,924-925 把 base 与 patch 的 scaleBps 合法域统一为 1000..50000；deal-canvas-view.ts:468 的规模滑块却硬编码 min=5000 max=20000。

## 根因（假设 → 已证）

已证 — BUG-126 对齐引擎合法域时漏掉 Canvas UI 的旧范围；HTML range 静默夹到 max，标签仍用未截断的 curScale。

## 修法

time-material scaleBps 滑块范围由 5000..20000 对齐 engine 合法域为 1000..50000（step 1000）。

## 牵出的失败类

同 BUG-126「scaleBps 合法域」失败类（第 2 次，UI 这一路漏）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（滑块范围覆盖 1000..50000 且 value/标签一致）；修前 exit 1。
- 负控/邻接：常规范围 0.5x..2x 渲染不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "tests/client/client-state-edge.client.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/client-followup/repro-time-material-scale-slider-clamp.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/client-followup/repro-time-material-scale-slider-clamp.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
