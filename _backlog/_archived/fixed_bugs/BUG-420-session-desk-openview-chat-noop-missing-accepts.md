---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-420：desk 的 openView('chat') 永远 no-op：DSH chat view 无 accepts 直接 return，草稿写了但不切换视图

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane K：按 DSH openView 的 accepts 检查语义模拟 openView('chat')，activated=[]；desk 的 send-to-chat 按钮复用同一函数

## 症状

`session-desk-view.ts:103` 的 `props.openView('chat')` 只传一个参；DSH `openView` 是 `(view, focus)`，且 `definition?.accepts?.includes(focus.kind) !== true` 就 return——内置 chat view Definition 无 `accepts`（`chat-snapshot-builder.ts:1234-1238`）。所以「切到 chat」永远 no-op：draft 写了但视图不切。V7.2 新增的 desk-audit-ask-missing / desk-audit-hold-floor 两个按钮复用同一函数（旧 quote/deal/collection 按钮也早就有）。复现：`node /tmp/bughunt-r5/lane-k/repro-k7-openview-chat-noop.ts` → activated=[]。

## 分诊与授权

- 严重级：P2 — 旧病新按钮：写草稿后不切视图（用户点击「回对话」无反应）。
- 表面 / 边界：`client/session-desk-view.ts:103` openView 调用 / ② 行为
- DSH 不变量：DSH API 参数签名
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定（按 DSH 0.3.0-rc.4 源码语义模拟）— `node /tmp/bughunt-r5/lane-k/repro-k7-openview-chat-noop.ts`


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

chat view 追加 deals-return-to-chat focus accepts；openView+completeViewRequest。

## 修复判据

回归测试 `tests/client/session-desk.client.test.ts`（含 BUG-420）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-companion-template/src/index.ts",
    "tests/client/session-desk.client.test.ts",
    "tests/client/archetype-studio.client.test.ts",
    "tests/client/deal-canvas.client.test.ts",
    "tests/tools/deal-analyze.tooling.test.ts",
    "tests/engine/phase2-audit-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-420' tests/client/session-desk.client.test.ts",
    "exit": 1,
    "output": "BUG-420 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-420' tests/client/session-desk.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-desk.client.test.ts"
  },
  "mistakeClass": "openview-chat-missing-accepts",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
