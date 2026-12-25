---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-344：Host 保存路由 content-type 子串匹配且 Origin 只比 host 不比 scheme，防线信号宽松

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane C：带 intent 头+sec-fetch-site+owner 的 POST 改用 text/plain; x=application/json 或 https Origin 配 http host，仍 200

## 症状

Host 保存路由的闸门宽松：`content-type` 用 `includes('application/json')` → `text/plain; x=application/json` 返回 200；Origin 只比 host 不比 scheme → `https://` Origin 配 `http://` host 也 200。其他闸门（`x-deals-butler-intent` 头、`sec-fetch-site`、owner）仍在，所以单独不可利用，但属于 CSRF 防御信号校验的弱化。

## 分诊与授权

- 严重级：P2（最弱）— 其他闸门仍在，单独不可利用。
- 表面 / 边界：`host/index.ts` 的 archetype-override POST 同源信号校验 / ③ 注册（route）
- DSH 不变量：owner-only 同源防 CSRF
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c8-host-header-edges.ts`
边界：`host/index.ts:266-270`（`ct.includes('application/json')`）、`:256-265`（只比 `URL(origin).host`） — 实际：`text/plain; x=application/json` → 200；`https://` Origin 配 `http://` host → 200。

## 根因（假设 → 已证）

content-type 子串包含判定而非 parse；Origin 比较未比 protocol/scheme。

## 牵出的失败类

CSRF 信号用宽松子串/仅 host 比较（loose same-origin signal）｜处置：本轮仅建卡。
