---
status: 已修
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-425：筛选或搜索后在 V8 L1 抽屉连翻单子会越界进入已过滤项与折叠的过去已结

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复抽屉上下翻单与首页可见列表一致的交互契约。

## 抓法

US-V8-02 真实页面 E2E（open-deal-and-filter-flip 步骤）与 --replay 复现

## 症状

在 V8.2 眼前生意盘先点击筛选药丸「在谈待拍板 (5)」（页面仅展示 5 张单卡），打开 `OPP-1101` 详情抽屉后连续点「下一单」或按键盘 `ArrowRight`，抽屉会在 5 张之后越界翻入已被过滤隐藏的「正在做 / 在探索 / 过去已结」单子。

## 分诊与授权

- 严重级：P1 — 筛选/搜索范围与抽屉连翻范围脱节，破坏老板按当前筛出列表逐单拍板的心智
- 表面 / 边界：client 面板 / ② 行为与真实页面交互
- DSH 不变量：不适用
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — `pnpm e2e:run --scenario US-V8-02`

边界：client 面板 — 过滤为在谈 5 单后打开 `OPP-1101` 连续按 `ArrowRight`，实测输出 `visibleFiltered=5, flippedSteps=8, leakedOutOfFilter=true (岚山港设备数字孪生 -> 锦程物流调度升级 -> 北岸医院后勤一体化 -> 青禾食品产线数字化一期 -> 宁海化工安全培训平台 -> ...)`。

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/client/index.ts` 的 `HomeView`（约第 1066 行）向 `DealBriefDrawer` 固定传入未经筛选/搜索/折叠过滤的 `allDeals: board?.deals ?? []`，而非 `DealBoardHome` 当前展示的可见列表。

## 根因

同上（已证）。

## 修法

将过滤/搜索/未折叠状态后的可见订单顺序 `computeVisibleBoardDeals` 提升到 `HomeView` 单一真源并同时供给 `DealBoardHome` 与 `DealBriefDrawer`；抽屉翻单严格受限于当前可见列表。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-A）

## 牵出的失败类
同机制第 1 次｜mistakeClass: drawer-navigation-scope-leak｜处置：建议类修（将过滤后的可见列表顺序作为单一导航真源由 `HomeView` 或受控选择器共享给 `DealBoardHome` 与 `DealBriefDrawer`）。

## 修复判据

1. 筛选「在谈待拍板 (5)」后连翻到第 5 单时「下一单」按钮变为禁用，不进入其他阶段；
2. 搜索关键字仅命中 2 单时连翻只在 2 单内循环/停在边界；
3. 「过去已结」默认折叠且未筛选 `past` 时，不越界翻入折叠项（从时间线/搜索直达除外）。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-A/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：将过滤/搜索/未折叠状态后的可见订单顺序 `computeVisibleBoardDeals` 提升到 `HomeView` 单一真源并同时供给 `DealBoardHome` 与 `DealBriefDrawer`；抽屉翻单严格受限于当前可见列表。
- 未验证边界：真实企业百单以上长列表滚动手感未做人工签收；隔离浏览器 US-V8-02 已实跑 PASS。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 1,
    "output": "boardEl.props.onStageFilterChange undefined; drawer flip leaked filtered/collapsed deals"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "drawer-navigation-scope-leak",
  "leverageLayer": "L1"
}
```
