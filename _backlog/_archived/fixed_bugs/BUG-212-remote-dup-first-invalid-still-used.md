---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-212：远端 L0 重复 ID 的首行金额坏时，后一行重复仍被采信（本地重复 ID 只取第一行）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 远端重复 ID 差分：OPP-1,abc 后 OPP-1,200，远端 skipped 首行后仍把第二行当 OPP-1 冲突；本地重复 ID 规则是只取第一行

## 症状

远端 L0 商机表同一 ID 重复：第一行 OPP-1 金额=abc（被跳过），第二行 OPP-1 金额=200 仍被采信（conflicts 1、remote 20000），即重复 ID 的「第一行胜出」规则在首行坏时被绕过。本地 loadTable 对重复 ID 只取第一行。

## 分诊与授权

- 严重级：P2 — 远端重复 ID 口径与本地不同（首行坏时后行生效），可能读到一行本应被忽略的金额。
- 表面 / 边界：engine remote-cache 去重 / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-remote-dup-first-invalid.ts（lead 复跑 exit 0）：

  skipped 远端商机表第 2 行商机 OPP-1 金额无法解析，已跳过
  conflicts 1、remote 20000 仍来自第二行 OPP-1

期望：见 DATA-CONTRACT.md:128 重复 ID 只取第一行；第一行坏也不能让后行接管。

## 根因（假设 → 已证）

remote-cache.ts:520-532 的 seenRemoteIds.add(id) 在金额 null 检查之后。

## 牵出的失败类

远端重复 ID 去重顺序，第 1 次｜BUG-122 邻接｜处置：待用户决定修复。


## 修法

将 seenRemoteIds.add(id) 移至 amountCents === null 跳过判断之前，保证重复 ID 首行坏时后续重复行也不会被采信。

## 修复判据

远端重复 ID 首行金额为 abc、次行合法时 conflicts.length===0。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-212

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-209|BUG-210|BUG-211|BUG-212\" tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "BUG-212: later duplicate row should not be accepted, got 1 conflict"
  },
  "green": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/intake-boundary.contract.test.ts"
  }
}
```
