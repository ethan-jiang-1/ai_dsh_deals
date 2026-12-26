---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-473：deals-butler 写路由 405 缺 Allow 响应头（RFC 9110 §15.5.6）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

POST-only 写路由 GET 实测 405，headers 无 allow；DSH 自身 resource 405 带 allow

## 症状

`deals-butler` 写路由对不支持的方法返回 405，但响应没有 `Allow` 头（只有 content-type/cache-control/x-content-type-options）。DSH 自己的 resource 405 会带 `allow: GET, HEAD`；RFC 9110 §15.5.6 要求 405 必须生成 Allow。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-405.ts
# status 405 headers {"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"} ...
```

## 预期合同

405 响应必须带 Allow 响应头并列出该路由的允许方法（RFC 9110 §15.5.6；与 DSH host-webserver 的 resource 405 对齐）。

## 根因（已证）

`host/index.ts:237-240` 405 分支 / `:225-235` sendNodeJson 未设置 allow。

## 去重

无同条。


## 修法

`checkSameOriginPost` 的 405 返回 `allow: "POST"`；`sendNodeJson` 增 extraHeaders 参数，gate 失败时写入 Allow 响应头。

## 牵出的失败类

同机制再次发生｜mistakeClass: host-route-auth-and-error-handling｜处置：L1 类修——405 的统一出口带 RFC 要求的 Allow 头。

## 修复判据

override save 与 reset 路由 GET 405 且 headers.allow === "POST"；403/400 响应头不受影响。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：host-route 10/10，save/reset 的 405 都有 allow POST，其他 gate 断言不变。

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
    "output": "旧 rGet.status 405 但 rGet.headers.allow === undefined；DSH resource 405 带 allow: GET, HEAD"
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
  "premiseFalsified": "原前提假设 405 只需状态码；实测 save/reset 的 GET 405 无 Allow 头违反 RFC 9110 §15.5.6，已让 405 统一带 Allow: POST。"
}
```
