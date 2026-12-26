---
status: 排查中
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-454：冷启动空表态下侧栏账本 forceRefresh 报错被 Home 的 storeError 条件静默吞掉

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

审计 client/index.ts:1132-1139 storeError 逻辑并核对 cold-start 状态流

## 症状

在 `Day0ColdStart` 冷启动态（`fusionSnapshot.snapshot === null`，`state.data = { ok: false, code: 'DATA_EMPTY' }`，`state.error = null`）下，用户点击侧栏底部账本 dock 的快速刷新按钮（`deals-ledger-quick-refresh`）触发 `fusionStore.forceRefresh`；若接口返回 HTTP 500 或网络断开，`fusionSnapshot.snapshotError` 已被写入，但 `Home` 首页静默吞掉错误，用户看不到任何失败提示。

## 复现

1. 检查 `packages/dsh-deals-butler/src/client/index.ts:1132-1139`：
   ```ts
   const storeError = fusionSnapshot.snapshot && fusionSnapshot.snapshotError
     ? (typeof fusionSnapshot.snapshotError === 'string'
       ? fusionSnapshot.snapshotError
       : String(fusionSnapshot.snapshotError.message ?? fusionSnapshot.snapshotError.code ?? 'SNAPSHOT_FAILED'))
     : null
   const error = storeError ?? (fusionSnapshot.snapshot ? null : state.error)
   ```
2. 当 `fusionSnapshot.snapshot === null` 且 `forceRefresh` 写入 `snapshotError` 时，`storeError` 恒为 `null`，`error` 退回 `state.error`（仍为 `null`）。

## 预期合同

无论当前是否已有旧快照，只要侧栏发起的 `forceRefresh` 失败且并非 `DATA_EMPTY` 正常空表状态，首页都应呈现错误提示与重试入口。

## 牵出的失败类

mistakeClass: coldstart-error-swallow

`storeError` 的前置守卫 `fusionSnapshot.snapshot &&` 把冷启动空表态排除在了全局 store 错误传播之外。

## 证据面与未验证边界

- 已证：`client/index.ts:1132-1139` 精确代码契约核对。
- 未证：未在浏览器内专门拦截 `forceRefresh` 注入 HTTP 500 截屏。

## 修复判据

1. 冷启动态下 `fusionSnapshot.snapshotError` 为非空网络/HTTP 错误时，`Home` 正确显示 `ErrorState` 或 stale 错误条。
2. 补冷启动 `forceRefresh` 失败的单测。
