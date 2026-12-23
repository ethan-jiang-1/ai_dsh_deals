---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-197：L1 归属按未去重商机行匹配：重复商机 ID 被判匹配到多个商机，整份 L1 被 skipped

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 重复 ID 去重后差分：商机表 OPP-A 重复两行（健康度只保留第一行并写 unknown），看 loadL1Sources 是否按去重后行唯一归属

## 症状

商机表两行相同 OPP-A 时（健康度只保留第一行并写 unknown），loadL1Sources 遍历未去重的 opportunities.rows，把同一 ID 的两行当两个候选 → sources.read 0、skipped reason 匹配到多个商机（OPP-A、OPP-A）；可在 frontmatter 写 opportunityId。整份本应归属到 OPP-A 的 L1 证据被 skipped。DATA-CONTRACT.md:128 说同表重复商机 ID 只取第一行，后续行忽略。

## 分诊与授权

- 严重级：P1 — 重复 ID 已按「首行胜出」处理，L1 归属却把同一 ID 当多个商机，丢整份 L1 证据。
- 表面 / 边界：engine l1 归属 / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-l1-duplicate-opp-row.ts（lead 复跑 exit 0）：

  loadL1Sources → sources.read 0
  skipped reason：匹配到多个商机（OPP-A、OPP-A）；可在 frontmatter 写 opportunityId
  runHealth 的 L1 read=0

期望：按去重后的第一行唯一命中 OPP-A，L1 文件 read=1。

## 根因（假设 → 已证）

l1.ts:121-130 直接遍历 opportunities.rows 未 dedupeById；health.ts:496-499 把原始 rows 传给 loadL1Sources（health 自己在后面才 dedupe）。

## 牵出的失败类

L1 归属重复 ID，第 1 次｜重复 ID 家族 BUG-003/124 邻接（未覆盖 L1 归属）｜处置：待用户决定修复。


## 修法

mapOpportunity 按商机 ID 去重候选集合，避免重复行被误判为多个不同商机。

## 修复判据

商机表含重复 OPP-A 行时 L1 归属正常成功且 read.length===1；多不同 ID 仍按歧义拒收。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-197

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-197: 重复商机 ID 使整份 L1 被 skipped"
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
