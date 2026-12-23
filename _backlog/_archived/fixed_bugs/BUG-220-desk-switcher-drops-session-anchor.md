---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-220：决策研判 switcher 只列前 3 条：会话锚点落在窗口外时 0 个 aria-selected tab，点走后再也回不去

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L4 状态可达性：demo 的 attention 有 4 条，令 dealsMatter.anchorId=OPP-1101（第 4 条）；switcher 只取 attention.slice(0,3)，无任何 aria-selected tab

## 症状

demo 快照 attention ids=[OPP-1102, OPP-1105, OPP-1103, OPP-1101]（health.opportunities 7 条），令 dealsMatter.anchorId=OPP-1101（第 4 条）。resolveDeskTarget 已按完整 opportunities 渲染出 OPP-1101 的 deal 详情，但 switcher 的 items 只取 attention.slice(0,3) / quotes.slice(0,3) / overdueCols.slice(0,2)，锚点 chip 不在列表里 → tabs 0 个 aria-selected。点走别的 chip 后再也回不到该单。tests/client/deal-canvas.client.test.ts:314-316 要求当前视图恰好 1 个 aria-selected=true。

## 分诊与授权

- 严重级：P2 — 导航/选中态可读性缺陷（不改变结论数字），当前锚点可从 switcher 消失且无法返回。
- 表面 / 边界：client session-desk-view switcher / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l4-desk-anchor-tab.ts（lead 复跑 exit 1）：

  tabs = [deskTabOverview, 江北机场…, 岚山港…, 锦程物流…, 海川新材…, 宁海化工…]
  selected tabs = 0
  AssertionError: no desk tab is aria-selected for the session anchor

期望：当前锚点的 item 也在 switcher 里且 aria-selected=true。

## 根因（假设 → 已证）

session-desk-view.ts:254-260 对 switcher 切片，但 85-109 的 resolveDeskTarget 用完整 health.opportunities 查找；没把当前 anchor 并入列表。

## 牵出的失败类

desk switcher 丢当前锚点，第 1 次｜处置：待用户决定修复。


## 修法

switchItems 构建后若当前 selectedAnchorId 不在切片窗口内，则从完整 quotes/opportunities/collections 中补入，确保始终有 1 个 aria-selected=true tab。

## 修复判据

session anchor 为 attention 第 4 项时仍渲染其 tab 且 aria-selected=true。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-220

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/l4-desk-anchor-tab.ts",
    "exit": 1,
    "output": "AssertionError: no desk tab is aria-selected for the session anchor"
  },
  "green": {
    "command": "node /tmp/l4-desk-anchor-tab.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
