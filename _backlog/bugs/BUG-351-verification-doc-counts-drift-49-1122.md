---
status: 排查中
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-351：文档数字漂移：FEATURE-MAP 写 gate-negative 34 实际 49；RULE-ENFORCER-MAP 写 any 1,123 实际 1,122

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane H（文档对拍）：grep 两份现行对照表数字，对照 node checks/code-invariants.ts 与 current-verification.json 实测值

## 症状

文档数字漂移：`docs/verification/FEATURE-MAP.md:19` 写 gate-negative「34 条变异负控」，实际 `current-verification.json` `gateNegative=49`（41 个 expectFailure 调用 + 8 个 `console.log('ok - ...')` = 49）；`docs/verification/RULE-ENFORCER-MAP.md:10` 写 any 压降至 **1,123**，实际 `node checks/code-invariants.ts` → `no-new-explicit-any=1122`（VERIFICATION 也写 1122）。

## 分诊与授权

- 严重级：P2 — 纯文档数字，但两份都是本轮新增/现行对照表，会误导门禁水位判断。
- 表面 / 边界：`docs/verification/FEATURE-MAP.md`、`RULE-ENFORCER-MAP.md` / ④ 文档
- DSH 不变量：文档数字与运行值一致
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

```sh
node checks/code-invariants.ts            # no-new-explicit-any=1122
grep -c 'expectFailure(' checks/gate-negative.ts   # 42（含定义行 → 41 调用）
grep -c "console.log('ok -" checks/gate-negative.ts # 8
node -e "console.log(require('./docs/verification/current-verification.json').counts.gateNegative)"  # 49
```

## 根因（假设 → 已证）

新增 gate-negative 条目后未同步 FEATURE-MAP 的 34；code-invariants 从 1123 降到 1122 后未同步 RULE-ENFORCER-MAP。

## 牵出的失败类

门禁计数文档漂移（stale doc counts）｜处置：本轮仅建卡。
