---
status: 排查中
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-480：业务资料速览串单：OPP-1104 点客户商机台账显示 OPP-1101 原文并打开其证据

> 严重级别：P1｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`cockpit-dock.ts:1071-1085` `matchingEvidence` 遍历所有 `dealBoard.deals` 不按 anchor 过滤，返回任意首条同 `file` 证据；quotes 分支同。

## 去重

无同题归档卡。
