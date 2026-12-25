---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-413：listBundles 返回 ok:true 但 value 非数组 → 静默 unavailable 无 rpcError

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：mock listBundles {ok:true,value:null} → kind unavailable 且 rpcError 未设

## 症状

`listBundles` 返回 `ok:true` 但 value 非数组 → 静默落 `unavailable`，无 rpcError（`:1355-1387` + `:1526-1530`）。

## 分诊与授权

- 严重级：P2 — 协议违约被静默（无错误提示）。
- 表面 / 边界：`client/connector-model.ts` listBundles / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-14。
