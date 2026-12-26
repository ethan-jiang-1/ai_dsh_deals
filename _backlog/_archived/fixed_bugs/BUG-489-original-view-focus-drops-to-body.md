---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-489：抽屉内钻原文后焦点掉到 BODY，下一次 Tab 落到「下一单」

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

聚焦 v8-open-evidence-btn 点开原文视图 → activeElement=BODY，Tab→v8-drawer-next；Esc 回程正常

## 症状

抽屉内钻原文后焦点掉到 BODY：聚焦 `v8-open-evidence-btn` 点开后（原文明细视图），`activeElement=BODY`（inDrawer:false）→ 按一次 Tab 落到最顶端「下一单」而不是新视图控件（如「← 返回单子详情」）。只有**进入**原文视图时断裂；Esc 回程正常（原文→brief→关闭，焦点均归还）。全抽屉无 aria-live。

## 复现

```sh
node /tmp/deals-hunt-adversarial-ux/probe.ts keyboard
# run-keyboard/shots/keyboard-original-view.png
```

## 预期合同及出处

已建立的 aria-modal 焦点管理（BUG-426 类）+ V9 AC-3 单层原文视图：视图切换后焦点应进入新视图（返回按钮或标题），Tab 不应先跑到别处。

## 根因（已证）

`deal-brief-drawer.ts:637-643` 只 setOriginalEvId，`:715` 条件换视图；`:405-412` 的 effect 只处理「离开原文视图」的回焦，无进入原文的 focus/announce。

## 去重

无同题。


## 修法

`deal-brief-drawer.ts` 为 back button 加 `backBtnRef`；`prevOrigEvRef` effect 在 originalEvId 从 null 变为非 null 时 focus 返回按钮；离开原文时仍 restore focus 到原 evidence trigger。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-modal-focus-and-lifecycle｜处置：L1 类修——单层原文视图进入/退出都管理焦点，Tab 起点在新视图内。

## 修复判据

点 v8-open-evidence-btn 进入原文档后 activeElement 为 v8-drawer-back-brief；Tab 不先到下一单；Esc 回 brief 仍回 trigger。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：新增 focus/effect 回归通过；真 Chrome keyboard 探针 active=v8-drawer-back-brief；W4 client 套件 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/deals-hunt-adversarial-ux/probe.ts keyboard",
    "exit": 1,
    "output": "旧 keyboard：点开原文后 activeElement=BODY（inDrawer=false），Tab→v8-drawer-next"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "client-modal-focus-and-lifecycle",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 DealBriefDrawer 的初始焦点 trap 已覆盖原文视图切换；实测点开原文后 activeElement=BODY，Tab 跑到「下一单」，已加进入原文后 focus 到返回按钮。"
}
```
