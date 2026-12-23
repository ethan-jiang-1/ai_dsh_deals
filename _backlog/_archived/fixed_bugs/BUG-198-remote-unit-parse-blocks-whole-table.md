---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-198：远端 L0 前 3 行一个金额解析错误就按单位守卫整表跳过（本地同表只坏一行）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 本地↔远端同表差分：映射 active、首行 金额=abc、第二行 200，比较 loadTable 与 loadRemoteCache 的 skipped/conflicts 行为

## 症状

映射 active 的远端 L0 表首行 金额=abc、第二行 200：本地 loadTable → read、2 行（OPP-1 amount 空、OPP-2 200.00）；loadRemoteCache → sources 1、conflicts 0，skipped「单位守卫拦截：前 3 行中有 1 行金额无法解析为数字…」。一个坏金额就整表跳过，所有有效远端冲突丢失。DATA-CONTRACT.md:130 异常隔离：坏行只影响相关、不阻塞其他；:113 只对 10,000× 错配才说阻断保存。

## 分诊与授权

- 严重级：P1 — 本地同表逐行保留，远端整表 skipped，同一份数据两出口口径相反、丢掉全部远端冲突。
- 表面 / 边界：engine remote-cache 单位守卫 / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-remote-unit-parse-error.ts（lead 复跑 exit 0）：

  loadRemoteCache → sources 1, conflicts 0
  skipped 单位守卫拦截：前 3 行中有 1 行金额无法解析为数字，请检查源列与单位。
  本地 loadTable → read 2 行（OPP-1 amount ''、OPP-2 200.00）

期望：远端逐行跳过 OPP-1，仍对 OPP-2 报冲突（data.ts 对同表就是这样）。

## 根因（假设 → 已证）

remote-cache.ts:483-487 在 dryRun.ok=false 时整表 unitBlocked；data.ts:233-236 只阻断 UNIT_MISMATCH_10000X。

## 牵出的失败类

远端单位守卫过度阻断，第 1 次｜BUG-105/122 邻接（不是同一题）｜处置：待用户决定修复。


## 修法

loadRemoteCache 单位干跑只对 UNIT_MISMATCH_10000X 整表拦截（对齐 data.ts），单行金额解析失败仅跳过该行。

## 修复判据

前 3 行含 1 个 abc 坏金额时后续合法行仍正常参与冲突比对。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-198

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-198: 首行一个坏金额让远端整表 skipped"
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
