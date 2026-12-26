---
status: 排查中
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-452：POST /deals-butler/archetype-override 与 /reset 硬编码当日日期计算 ledgerSignature，与固定 asOf 不一致

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

读 host/index.ts:573-579 后用 Host handler 对比 POST 返回签名与 ?asOf=2025-03-15 快照签名

## 症状

在固定历史口径 `asOf`（例如 `?asOf=2025-03-15`）查看并保存/重置审单规矩时，`POST /deals-butler/archetype-override` 与 `/reset` 返回的 `ledgerSignature` 按宿主「今日」计算，与同源 `GET /deals-butler/snapshot?asOf=2025-03-15` 的签名不一致，客户端立即将其写入 store 后触发假性口径漂移。

## 复现

1. 对临时演示目录调用 `applyHost` 注册路由。
2. 携带合法 CSRF/Origin 头调用 `POST /deals-butler/archetype-override` 保存 `fixed-delivery.floorMarginBps=1400`。
3. 再调用 `GET /deals-butler/snapshot?asOf=2025-03-15`。
4. 实测输出：`postStatus=200, postSig=959b6ccf5d82ae55, pinnedAsOf2025Sig=655d96e49af39467`。

## 根因定位

`packages/dsh-deals-butler/src/host/index.ts:573-579` 在 `registerOverrideRoute` 中硬编码 `asOf: normalizeAsOf(undefined)`，未接受可选 `asOf`；客户端 `archetype-hub-view.ts:547-549, 580-582` 直接将返回的 `ledgerSignature` 写入 store。

## 预期合同

`POST` 保存/重置接口返回的 `ledgerSignature` 应与请求携带的 `asOf` 一致（或客户端只以带相同 `asOf` 重新拉取的快照签名为准）。

## 牵出的失败类

mistakeClass: ledger-signature-drift

不同路由在计算 `ledgerSignature` 时各自决定 `asOf` 参数来源，破坏了指纹一致性合同。

## 证据面与未验证边界

- 已证：Host 路由 handler 实测复现。
- 未证：真实前端跨午夜（00:00 切换）保存规矩的并发竞态。

## 修复判据

1. 支持可选 `asOf` 查询或请求体参数（经 `parseIsoDate` 校验），确保返回的 `ledgerSignature` 与对应 `GET /snapshot?asOf=...` 一致。
