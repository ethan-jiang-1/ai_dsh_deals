---
status: 排查中
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-443：多期回款合同首期已结清次期逾期时 SessionDesk 与 Dossier 误开已结清期次且产生重复 React key

> 严重级别：P1｜发现：2026-12-26｜状态：排查中

## 抓法

读 session-desk-view.ts 与 cockpit-dock.ts 后构造 HT-2026-041 多期回款快照渲染复现

## 症状

当同一份合同在季度内有多笔回款计划（例如第 1 期 `2026-11-30` 已全额结清，第 2 期 `2026-12-10` 与第 3 期 `2026-12-12` 逾期未付）时，在 `DealsSessionDeskView` 或右侧 `DealsDossierTab` 点击该合同的逾期项，详情面板错开**第 1 期已结清记录**（显示 `100%` 已收、`¥0` 未收、绿色正常徽标及「逾期 0 天」催款草稿）；且多期同时逾期会产生重复 React `key="HT-2026-041"`。

## 复现

1. 构造含 `HT-2026-041` 三行回款计划的快照（11-30 已付 `1000000`，12-10 逾期 `2000000`，12-12 逾期 `500000`）。
2. 以 `focusAnchorId: 'HT-2026-041'` 渲染 `DealsSessionDeskView`：实测 `showsPaidFirstInstallment=true`（展示 `2026-11-30` 与 `100%`），`deskDupKeys=2`。
3. 以 `focusAnchorId: 'overview'` 渲染总览逾期列表：实测 `overviewDupKeys=4`（重复 `key: "HT-2026-041"`）。

## 根因定位

- `packages/dsh-deals-butler/src/client/session-desk-view.ts:199-201`（`resolveDeskTarget`）与 `cockpit-dock.ts:664` 均用 bare `cols.find(item => item.contractId === anchorId)`，永远命中第一行（哪怕已结清）。
- `session-desk-view.ts:402, 525-532` 与 `cockpit-dock.ts:693, 880-888` 直接使用 `contractId` 作为列表 `key` 与 `id`，未像 `OverviewSection`（`client/index.ts:288`）那样拼入期次日期或序号。

## 预期合同

点击某条逾期告警必须精确打开对应的逾期期次（或在合同视图汇总全部期次/优先定位最早或最大逾期未付行），且所有期次列表项的 `key` 全局唯一。

## 牵出的失败类

mistakeClass: entity-key-collision-duplicate-lookup

把「期次行（installment）」当成以 `contractId` 唯一标识的实体做 `.find()` 与 React `key`，造成错开与 key 冲突。

## 证据面与未验证边界

- 已证：`createSessionDeskView` 组件树渲染复现 + `cockpit-dock.ts` 源码同构核对。
- 未证：未在浏览器内点击 `DealsDossierTab` 实截 React console warning（数据/key 冲突已确定）。

## 修复判据

1. 多期合同 `anchorId` 查找优先匹配逾期/未付期次或按期次复合键 `contractId#dueDate#idx` 定位。
2. `session-desk-view.ts` 与 `cockpit-dock.ts` 的回款列表消除重复 `contractId` key。
