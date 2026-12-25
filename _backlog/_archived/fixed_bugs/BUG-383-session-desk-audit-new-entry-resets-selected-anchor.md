---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-383：session-desk 选中 audit 卷宗后新 audit 结果到 head 会把 selectedAnchorId 拉回 quote 页

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane K：有状态 desk 脚本选中 audit 卷宗后注入新 audit 到 head，观察 selectedAnchorId 被 effect 重置回 matter.anchorId

## 症状

session-desk 选中一个 audit 卷宗后，新 audit 结果到 head（`auditEntries[0].callId` 变化）会让 effect 把 `selectedAnchorId` 拉回 `matter.anchorId`（quote 页），用户选择被夺走。复现：`node /tmp/bughunt-r5/lane-k/repro-k3-anchor-reset.ts`。

## 分诊与授权

- 严重级：P2 — 局部状态丢失（用户选中的卷宗被锚点重置）。
- 表面 / 边界：`client/session-desk-view.ts` 的 anchor 选择 effect / ② 行为
- DSH 不变量：用户选择不被后台更新夺走
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-k/repro-k3-anchor-reset.ts`
（见 lane K report / 脚本输出；新 audit 到 head 后 selectedAnchorId 回 matter.anchorId）


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

session-desk 手选卷宗 tab 的 manualAnchorRef，新 audit 到 head 不再重置。

## 修复判据

回归测试 `tests/client/session-desk.client.test.ts`（含 BUG-383）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-383' tests/client/session-desk.client.test.ts",
    "exit": 1,
    "output": "BUG-383 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-383' tests/client/session-desk.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-desk.client.test.ts"
  },
  "mistakeClass": "background-update-steals-user-tab",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
