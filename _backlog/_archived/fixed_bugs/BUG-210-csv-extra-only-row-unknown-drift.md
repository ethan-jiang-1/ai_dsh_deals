---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-210：CSV 仅额外列有内容的行被保留为无效商机行，xlsx 同表会跳过 → CSV 多出 unknown

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 CSV↔xlsx 同表差分：第 3 行只在额外列 内部备注 有值，CSV 多出 商机表有 1 行无法完整解析：第 3 行 unknown，xlsx 同表没有

## 症状

同表（9 列，最后一列 内部备注 是额外列）第 3 行只有额外列有值：CSV rows 2 且 unknowns 含「商机表有 1 行无法完整解析：第 3 行」；xlsx rows 1 无该 unknown。DATA-CONTRACT.md:42/73 额外列会被忽略、空行跳过。

## 分诊与授权

- 严重级：P2 — CSV↔xlsx 同表同值差分（置信度/提示不同），不翻金额。
- 表面 / 边界：engine data/csv/xlsx 行判空 / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-extra-only-row.ts（lead 复跑 exit 0）：

  CSV rows 2，unknowns 含 商机表有 1 行无法完整解析：第 3 行
  xlsx rows 1，无该 unknown

期望：两格式都跳过这一行（或都保留并给同样 unknown）。

## 根因（假设 → 已证）

data.ts:240-245 用全部 parsed.headers（含额外列）判空；xlsx.ts:418-424 已按 context.columns 过滤；csv.ts:97-103 也只按原始全部字段判空。

## 牵出的失败类

CSV↔xlsx 行判空差分第 1 次｜BUG-153 邻接（重复额外表头不是本问题）｜处置：待用户决定修复。


## 修法

CSV 行判空改为仅检查 relevantHeaders（合同列与映射源列），与 xlsx 读取器一致。

## 修复判据

仅额外列有值的 CSV 行被跳过，rows.length===1。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-210

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/data.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-209|BUG-210|BUG-211|BUG-212\" tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "BUG-210: extra-only row should be skipped, got 2 (2 !== 1)"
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
