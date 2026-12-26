---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-480：业务资料速览串单：OPP-1104 点客户商机台账显示 OPP-1101 原文并打开其证据

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

SSR 挂载 shipped DossierTab anchor=OPP-1104 → 业务资料 → 客户商机台账，peek 文本是 OPP-1101 且打开 ev_bc8d…（属 OPP-1101）

## 症状

右栏 `业务资料` 的文件速览串到别的单：以 OPP-1104（北岸医院 · 合同沟通）为 anchor 挂载 shipped DealsDossierTab，切业务资料点「客户商机台账（销售/商机表.csv）」→ 速览正文是 OPP-1101（江北机场智慧运维一期）的「商机ID=OPP-1101；商机名称=江北机场…；金额=12000000」；点「打开原文」返回的 evidenceId `ev_bc8d927997450c61f74f` 在 rawSnapshot 中属于 OPP-1101 的第 2 行。V9 的「纯本单右栏行动舱」被破坏，用户会把别单原文当本单。

## 复现

```sh
node /tmp/deals-hunt-client-ui/probe-file-peek.mts
# peek-has-OPP-1104 false peek-has-OPP-1101 true
# peek-text ...商机ID=OPP-1101；商机名称=江北机场智慧运维一期...
# opened-evidence [ 'ev_bc8d927997450c61f74f' ]
```

## 预期合同及出处

V9 issue:27/AC-6:73「右栏纯本单行动舱」「业务资料 … 本单」；速览应按当前 anchor 过滤，不能把别单证据当本单原文。多期/同名文件不得任意 `.find`。

## 根因（已证）

`cockpit-dock.ts:1071-1085` `matchingEvidence` 遍历所有 `dealBoard.deals` 不按 anchor 过滤，返回任意首条同 `file` 证据；quotes 分支同。

## 去重

无同题归档卡。


## 修法

`cockpit-dock.ts` 的 `matchingEvidence` 先按 anchor 解析 `anchorDeal`（id/sourceId、collection.contractId、quoteId/alternateQuoteIds）和 `anchorQuoteIds`，只遍历当前 deal 的证据和其 quote；collection anchor 先查 `resolvedCollection.item.evidence`。

## 牵出的失败类

同机制再次发生｜mistakeClass: attribution-and-filtering-boundary｜处置：L1 类修——业务资料速览的证据 owner 只能是当前 anchor 的 deal/quote/installment。

## 修复判据

OPP-1104 的「客户商机台账」速览只出现 OPP-1104，不再出现 OPP-1101；collection anchor HT-2026-047#2026-12-15#2 显示该期 2026-12-15 回款证据，不是 2027-01-15 或空。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：480 原 knownBug 转普通 test 通过；新增 collection anchor 回归（HT-2026-047#2026-12-15#2）通过；W4 client 套件 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "tests/client/e2e-hunt-known-bugs.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 1,
    "output": "旧 OPP-1104 business-file peek 文本是 OPP-1101 的「商机ID=OPP-1101；商机名称=江北机场智慧运维一期…」；collection anchor 的 peek 无 excerpt/打开原文按钮"
  },
  "green": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/e2e-hunt-known-bugs.client.test.ts"
  },
  "mistakeClass": "attribution-and-filtering-boundary",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设业务资料速览可按文件在全局 dealBoard/quotes 找首条同 file 证据；实测 OPP-1104 速览拿到 OPP-1101 的原文，已改为按当前 anchor（id/sourceId/quoteId/合同 id）取证据；复审又发现 collection anchor 变空，已用 contractId 与 collection.evidence 补全。"
}
```
