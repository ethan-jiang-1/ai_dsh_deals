---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-487：被删单子恢复后抽屉无人点击自动复活（selectedDealId 僵尸）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

打开 OPP-1101 → 删该行 → refresh 抽屉关闭 → 写回 CSV → refresh → drawer auto-reopened true，焦点落 close

## 症状

被删单子恢复后抽屉「无人点击自动复活」：打开 OPP-1101 → 删 商机表.csv 的该行 → 点 .dbt-refresh → 抽屉关闭（正确）→ 写回 CSV → 再 refresh → `drawer auto-reopened? true`，焦点落在 v8-deal-drawer-close。用户没点任何东西，selection 状态仍是僵尸 ID。

## 复现

```sh
node /tmp/deals-hunt-adversarial-ux/probe.ts deleted
# run-deleted/shots/deleted-restore.png
```

## 预期合同及出处

US-V8-09 charter「正在查看的单子从盘上消失时不得留存僵尸抽屉」；消失时清 selectedDealId，不得在数据恢复后自动弹开。

## 根因定位

`src/client/index.ts:984-986` 用 `board.deals.find(selectedDealId)` 派生显示，缺失时仅不渲染从不清 selectedDealId；只在 onClose（:1138）与 studio（:952）清。

## 去重

selectedDealId 仅撞 BUG-433（重复 ID，无关）。
