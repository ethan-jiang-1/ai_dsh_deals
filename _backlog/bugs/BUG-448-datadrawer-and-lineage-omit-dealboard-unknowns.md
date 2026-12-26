---
status: 排查中
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-448：DataDrawer 与 LineageCardView 完全遗漏 dealBoard.unknowns 与合同级 L1 文档来源

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

读 evidence-workbench.ts 与 customization-view.ts 后用含 dealBoard.unknowns 的快照渲染复现

## 症状

当 `dealBoard` 产生自身独有的 `unknowns`（例如商机行解析跳过、超排期/超付钳零提示）或读取了合同级 L1 文档（未进入 `overview/health/quotes` 三个老区块的 `sources.read`）时，`DataDrawer`（数据与口径抽屉）和 `LineageCardView`（已读账本与来源页）完全看不到这些记录，老板误以为「零异常、零遗漏」。

## 复现

1. 构造 `overview/health/quotes` 的 `unknowns: []`、`dealBoard.unknowns: [{ item: 'DEALBOARD_ONLY_UNKNOWN_SENTINEL', reason: '商机行解析异常', needed: '核对' }]`。
2. 调用 `DataDrawer` 与 `LineageCardView` 渲染并检查输出文本。
3. 实测输出：`dataDrawerHas=false, lineageHas=false`。

## 根因定位

- `packages/dsh-deals-butler/src/client/evidence-workbench.ts:24-38, 207-274` 与 `packages/dsh-deals-butler/src/client/customization-view.ts:15-36` 仍只遍历 `[data?.overview, data?.health, data?.quotes]` 三个 V1 区块，从未合并 `data?.dealBoard?.unknowns` 或合同级 L1 来源清单。

## 预期合同

所有「数据与口径 / 来源血缘」界面必须汇总 V8 `dealBoard` 新增的未知项与合同级文档来源，不得静默隐藏。

## 牵出的失败类

mistakeClass: v8-cross-module-seam-drift

新增 `dealBoard` 数据域后，既有的全局汇总面板（`DataDrawer` / `LineageCardView`）未同步接入新区块。

## 证据面与未验证边界

- 已证：`DataDrawer` 与 `LineageCardView` 组件树渲染复现。
- 未证：未对全部合同级 L1 文档格式做浏览器截屏审计。

## 修复判据

1. 上述哨兵测试中 `DataDrawer` 与 `LineageCardView` 均展示 `DEALBOARD_ONLY_UNKNOWN_SENTINEL`。
2. 合同级 L1 文档出现在已读来源列表中。
