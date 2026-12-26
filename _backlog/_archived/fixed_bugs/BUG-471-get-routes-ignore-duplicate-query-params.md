---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-471：GET snapshot/evidence 重复 query 静默取首值，非法第二个值仍 200

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

GET ?asOf=2026-12-17&asOf=bogus → 200；evidence id 重复/scope 重复同样 200；POST 路由已会 400

## 症状

`GET /deals-butler/snapshot` 与 `GET /deals-butler/evidence` 对重复 query 静默取第一个值：`?asOf=2026-12-17&asOf=bogus` 仍 200 并返回 2026-12-17 快照；`?quarter=...&quarter=...` 同；证据 `?id=<valid>&id=not-an-id&asOf=2026-12-17` 仍 200；`scope=session&scope=junk` 也 200。POST 路由已经用 parseOptionalOverrideAsOf 的 `getAll>1 → 400` 拒绝重复，GET 两条只读路由缺同等校验。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-host.ts
# SNAP "?asOf=2026-12-17&asOf=" 200 true 2026-12-17 2026Q4 2026Q4
# EV ?id=<id>&asOf=2026-12-17&asOf=bogus 200 true
# EV ?id=<id>&id=not-an-id&asOf=2026-12-17 200 true
# EV ?id=<id>&asOf=2026-12-17&scope=session&scope=junk 200 true
```

## 预期合同

DATA-CONTRACT.md:289 已把「非法/重复/不一致 asOf」列为 400；Host AGENTS 也要求 asOf/quarter 校验失败 400。重复参数属于歧义请求，必须拒绝而不是首值优先。

## 根因（已证）

`host/index.ts:437-439`（snapshot）与 `:578-584`（evidence）都用 `searchParams.get` 只取第一个。

## 去重

无同条。


## 修法

host/index.ts 新增 `duplicateQueryParam(url)`；snapshot 与 evidence 两条 GET 在参数解析前检查 `getAll(key).length>1` → 400 DUPLICATE_QUERY_PARAM（带参数名 message）。

## 牵出的失败类

同机制再次发生｜mistakeClass: host-route-auth-and-error-handling｜处置：L1 类修——GET 与 POST 共享同一「重复参数=歧义请求」fail-closed 规则。

## 修复判据

snapshot 重复 asOf/quarter、evidence 重复 id/asOf/scope 全部 400 DUPLICATE_QUERY_PARAM；无重复正常请求仍 200。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：host-route 10/10，新测试断言 5 种重复 query 都 400，正常 asOf 仍 200。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/host/index.ts",
    "tests/host/host-route.test.ts"
  ],
  "red": {
    "command": "node --test tests/host/host-route.test.ts",
    "exit": 1,
    "output": "旧 snapshot ?asOf=2026-12-17&asOf=bogus → 200；evidence ?id=<valid>&id=not-an-id → 200；?scope=session&scope=junk → 200"
  },
  "green": {
    "command": "node --test tests/host/host-route.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/host/host-route.test.ts"
  },
  "mistakeClass": "host-route-auth-and-error-handling",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 GET 只读路由 searchParams.get 取首值即可（POST 已有重复 asOf 校验）；实测重复 asOf/quarter/id/scope 全 200，已把重复参数当歧义请求 400 拒绝。"
}
```
