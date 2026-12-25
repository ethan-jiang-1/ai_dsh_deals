---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-382：toolview 的 useSessions selector 缺失 subagentCatalog 时每次返回新 []（内联 selector）→ useSyncExternalStoreWithSelector 无限重渲染

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane K：按 DSH 安装版 bind.ts 的 useSyncExternalStoreWithSelector 算法模拟，内联 selector 每次新 [] → 31 轮仍 queued；稳定 EMPTY 负控 2 轮收敛

## 症状

`toolview.ts` 的 `useSessions` 内联 selector 在 `projectionValues.subagentCatalog` 缺失时返回**每次新建的 `[]`**（`?? []`），且 selector 是内联箭头（每次 render 新身份）。DSH `bindSnapshotSelector` 用 `useSyncExternalStoreWithSelector`（`dsh-client-ui-renderer/src/client/bind.ts:9,24` 的 `useSyncExternalStoreWithSelector(subscribe, getSnapshot, undefined, sel, eq)`）—— selector 身份变 → memo 重置 → 每次 render 新数组 → snapshot 不稳 → 无限重渲染。官方 `WorkflowRunPanel` 对返回新数组的 selector 专门传了 `shallowEqual`，这里没有。复现（按 DSH shim 算法模拟）：31 轮仍 queued；稳定 EMPTY 负控 2 轮收敛。触发态 = deals_audit_workflow 的 start 骨架在 session 的 subagentCatalog 投影未到/被投影列失败丢掉（DSH 失败时会发无 projections 的行）。

## 分诊与授权

- 严重级：P1 — 在 `phase:'start'` 打开会签单 start 骨架时可能触发 React "Maximum update depth exceeded"（无限重渲染，界面卡死）；selector 缺 `shallowEqual`/稳定空数组。
- 表面 / 边界：`client/toolview.ts:452-458` 的 useSessions selector / ② 行为（client 状态）
- DSH 不变量：useSyncExternalStore 快照引用稳定
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定（按 DSH 安装版 shim 算法模拟；未真浏览器点过）— `node /tmp/bughunt-r5/lane-k/repro-k2-unstable-selector.ts`
边界：`toolview.ts:452-458`（inline selector + `?? []`）；DSH `bind.ts:9,24` — 实际输出：

```text
selector stability check: Object.is(sel(s), sel(s)) = false
subagentCatalog present? false
renders needed (unstable): 31 ; still queued: true
negative control (stable EMPTY): renders = 2 ; queued = false
REPRO: the inline useSessions selector returns a fresh [] each render; useSyncExternalStoreWithSelector keeps scheduling renders (React would throw "Maximum update depth exceeded")
```

期望：缺省返回稳定共享的 EMPTY 数组（或传 shallowEqual），selector 尽量 useCallback 稳定。

## 根因（假设 → 已证）

`props.useSessions((s) => ... ?? [])` 内联箭头，每次 render 新身份；无 `isEqual`（shallowEqual）；`?? []` 每次新建数组；DSH 的 `useSyncExternalStoreWithSelector` 以 selector 身份为 useMemo 依赖 → 每次重算、快照变化 → 无限刷新。

## 牵出的失败类

useSyncExternalStore selector 引用不稳导致无限重渲染（unstable selector loop）｜处置：本轮仅建卡。

## 修法

toolview 增 module-level EMPTY_SUBAGENT_CATALOG；useSessions 的 selector 用 React.useCallback([sid]) 且 missing catalog 返回同一 EMPTY 引用，不再每次新 []（无新增显式 any）。

## 修复判据

无 subagentCatalog 时连续两次 selector(state) 结果 Object.is 为 true（rerender 后仍）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-d1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch D1（首轮 3 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "tests/client/archetype-studio.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-382' tests/client/archetype-studio.client.test.ts",
    "exit": 1,
    "output": "BUG-382 新回归断言在 cc44c22 基线 worktree 复跑失败（红；8 个新测试全红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-382' tests/client/archetype-studio.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/archetype-studio.client.test.ts"
  },
  "mistakeClass": "unstable-selector-react-loop",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "client React 状态/可见性与 DSH 运行时字段契约；无编译期类型或集中门禁可直接捕获"
}
```
