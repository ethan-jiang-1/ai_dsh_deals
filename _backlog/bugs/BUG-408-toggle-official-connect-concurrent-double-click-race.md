---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-408：并发两次 toggleOfficialConnectLive 都按旧 phase 算 nextEnabled=true：双击只开一次

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：并发两次 toggleOfficialConnectLive（await 前读旧 phase）→ 两次都开，calls=2

## 症状

并发两次 `toggleOfficialConnectLive` 都按旧 phase 算 `nextEnabled=true`（`:1612` 在 await 前、无锁）→ 双击只开一次，最终 connected；`probes1.ts` I10 复现（calls=2）。

## 分诊与授权

- 严重级：P2 — 双击开关竞态（两次只能开、不能关）。
- 表面 / 边界：`client/connector-model.ts` toggleOfficialConnectLive / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-9 / `probes1.ts` I10（calls=2）。
