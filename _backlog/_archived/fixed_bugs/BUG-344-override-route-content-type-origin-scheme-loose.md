---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-344：Host 保存路由 content-type 用 includes 子串匹配（text/plain; x=application/json 也 200）；Origin 只比 host 与 DSH 反代语义一致（复核撤回）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane C：带 intent 头+sec-fetch-site+owner 的 POST 改用 text/plain; x=application/json 或 https Origin 配 http host，仍 200

## 症状

> **复核撤回（2026-12-25）：** “Origin 只比 host 不比 scheme”与 DSH 官方 HTTPS 反向代理（TLS 在代理终止、后端仍 http）语义一致，是设计不是缺陷；只保留 content-type 子串匹配的缺陷。以下原文的 Origin 半条已撤回。

Host 保存路由的闸门宽松：`content-type` 用 `includes('application/json')` → `text/plain; x=application/json` 返回 200；Origin 只比 host 不比 scheme → `https://` Origin 配 `http://` host 也 200。其他闸门（`x-deals-butler-intent` 头、`sec-fetch-site`、owner）仍在，所以单独不可利用，但属于 CSRF 防御信号校验的弱化。

## 分诊与授权

- 严重级：P2（最弱）— 其他闸门仍在，单独不可利用。
- 表面 / 边界：`host/index.ts` 的 archetype-override POST 同源信号校验 / ③ 注册（route）
- DSH 不变量：owner-only 同源防 CSRF
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c8-host-header-edges.ts`
边界：`host/index.ts:266-270`（`ct.includes('application/json')`）、`:256-265`（只比 `URL(origin).host`） — 实际：`text/plain; x=application/json` → 200；`https://` Origin 配 `http://` host → 200。

## 根因（假设 → 已证）

> 复核（2026-12-25）：Origin 半条撤回（DSH host-only 兼容 HTTPS 反代）；content-type 根因（`ct.includes('application/json')`）已证并修复为 media-type 精确匹配。

content-type 子串包含判定而非 parse；Origin 比较未比 protocol/scheme。

## 牵出的失败类

CSRF 信号用宽松子串/仅 host 比较（loose same-origin signal）｜处置：本轮仅建卡。

## 修法

Host override 路由：content-type 只比 media type（split ';' 首段 === application/json），不再 includes。复核确认“Origin 只比 host 不比 scheme”与 DSH 官方 HTTPS 反向代理（TLS 在代理终止、后端 http）部署语义一致，不是缺陷，该半条撤回。请求体 64 KiB 流式上限保持不变。

## 修复判据

`text/plain; x=application/json` → 415；`application/json; charset=utf-8` → 200；同 host 的 https Origin 配 http transport 不得 403（DSH 反代负控）；合法同源请求与超限 413 回归保持。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B1（首轮 P1 反代 origin 回归 + P2 快照上限已修，复审 PASS；见修复落地）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/host/index.ts",
    "tests/host/host-route.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='Wave 2: owner-only same-origin POST override' tests/host/host-route.test.ts",
    "exit": 1,
    "output": "BUG-344 新回归断言在修复前失败（红；已在 e390b30 worktree 复跑）"
  },
  "green": {
    "command": "node --test --test-name-pattern='Wave 2: owner-only same-origin POST override' tests/host/host-route.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/host/host-route.test.ts"
  },
  "mistakeClass": "csrf-header-weak-match",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态与安全信号校验；无编译期类型或集中门禁可直接捕获"
}
```

复核补记（2026-12-25）：第一版把 Origin 收紧到同 scheme，被独立审查以 DSH 官方 HTTPS 反向代理部署打穿（host-only 是 DSH 语义）；已回退 scheme 比较，测试固定同 host https Origin 不得 403。content-type media-type 修复保留。
