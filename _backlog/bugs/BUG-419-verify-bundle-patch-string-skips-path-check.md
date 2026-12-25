---
status: 排查中
severity: P2
opened: 2026-12-25
source: gate
---

# BUG-419：verify 只在 Array.isArray 时校验 dsh.bundle.patch，而模板 package.json 是 string → patch 路径检查假绿

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane M：模板 package.json 的 dsh.bundle.patch 是 string，verify 循环 0 次；patchArr=[]

## 症状

`checks/verify.ts` 只在 `Array.isArray` 时校验 `dsh.bundle.patch`（`:1163-1167`），而模板 `package.json` 实际是 **string**（DSH app-boot:2495-2503 接受 string）→ 循环 0 次，patch 路径检查假绿。复现：`repro-verify-patch-gate.ts` → `patchArr=[]`。

## 分诊与授权

- 严重级：P2 — 门禁对 string 形式的 patch 路径不校验（假绿）。
- 表面 / 边界：`checks/verify.ts` 的 dsh.bundle.patch 校验 / ③ 注册（门禁）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`node /tmp/bughunt-r5/lane-m/repro-verify-patch-gate.ts`
