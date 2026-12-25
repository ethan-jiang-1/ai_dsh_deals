---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-402：同步收尾的 partialError=null 覆盖了进行中 mutation 的错误（policy denied switch 被清掉）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：在 sync 进行中写入 mutation 错误，并观察 sync 收尾把 partialError 清 null

## 症状

同步进行中写入的 mutation 错误（如 toggle 被拒）被该次 sync 收尾的 `partialError=null` 覆盖清掉（`connector-model.ts:492-494` + `:1503-1510`）：`node /tmp/bughunt-r5/lane-i/probes2.ts` 输出 `rpcError "policy denied switch"` → sync 后 `null`。

## 分诊与授权

- 严重级：P2 — 错误信息被清掉（用户看不到为何切换失败）。
- 表面 / 边界：`client/connector-model.ts` partialError / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`cd /tmp/bughunt-r5/lane-i && node probes2.ts`
