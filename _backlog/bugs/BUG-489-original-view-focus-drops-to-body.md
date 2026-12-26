---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-489：抽屉内钻原文后焦点掉到 BODY，下一次 Tab 落到「下一单」

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`deal-brief-drawer.ts:637-643` 只 setOriginalEvId，`:715` 条件换视图；`:405-412` 的 effect 只处理「离开原文视图」的回焦，无进入原文的 focus/announce。

## 去重

无同题。
