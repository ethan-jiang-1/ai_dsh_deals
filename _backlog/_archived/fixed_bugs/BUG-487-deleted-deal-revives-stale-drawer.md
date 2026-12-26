---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-487：被删单子恢复后抽屉无人点击自动复活（selectedDealId 僵尸）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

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

## 根因（已证）

`src/client/index.ts:984-986` 用 `board.deals.find(selectedDealId)` 派生显示，缺失时仅不渲染从不清 selectedDealId；只在 onClose（:1138）与 studio（:952）清。

## 去重

selectedDealId 仅撞 BUG-433（重复 ID，无关）。


## 修法

`index.ts` HomeView 增 effect：selectedDealId 非空且当前 board 存在时，若 board.deals 无此 id 则 `setSelectedDealId(null)`；数据恢复不会把 null 变回旧 id。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-state-race-and-stale-write｜处置：L1 类修——selection 是 board 的派生状态，数据消失即清，不保留僵尸 id。

## 修复判据

打开 OPP-1101 → 删该行 → 抽屉关闭；写回数据再 refresh → 抽屉仍关闭；focusAnchor 设置新单仍正常。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：新增 HomeView 删单→恢复不复活 test 通过；真 Chrome deleted 探针 auto-reopened=false；W4 client 套件 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/deals-hunt-adversarial-ux/probe.ts deleted",
    "exit": 1,
    "output": "旧 deleted→restore：drawer auto-reopened? true，焦点落 v8-deal-drawer-close"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "client-state-race-and-stale-write",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 selectedDealId 只需在 onClose/studio 清；实测删掉 OPP-1101 后 selectedDealId 仍留，数据恢复 refresh 后抽屉无人点击自动复活，已在数据消失时清 selectedDealId。"
}
```
