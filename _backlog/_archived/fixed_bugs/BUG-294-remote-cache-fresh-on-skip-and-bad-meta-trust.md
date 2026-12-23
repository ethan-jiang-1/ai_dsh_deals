---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-294：远端缓存表被跳过仍标fresh，非法fetchedAt在冲突仲裁中赢过asOf

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 远端缓存与冲突仲裁对抗 Fuzz）

## 症状
1) `缓存/L0/商机表.csv` 因缺标准列或 `UNIT_MISMATCH_10000X` 被整表跳过时，`sources` 仍标注 `state: 'fresh'`；
2) L1 frontmatter 写 `readOnlyVerified: NO` 仍被读为 `true`；
3) `arbitrateL0Conflict` 用字典序比较日期字符串，非法 `fetchedAt: "not-a-date"` 直接赢过合法 `"2026-12-23"`。

## 分诊与授权
- 严重级：P1 — 失败/未验证/非法日期来源在界面与冲突仲裁中被当作可信最新源
- 表面 / 边界：数据合同/引擎（`remote-cache.ts:341,403-405,452-460,475-477`、`connector-mapping.ts:474-475`） / ② 行为
- DSH 不变量：fail-closed / 硬约束 3
- 触及面：数据合同 / 远端缓存与冲突仲裁
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/04-mapping-remote-fuzz.ts` 及 `06-extra-repros.ts`（第 8 节）
边界：`remote-cache.ts:341..477`、`connector-mapping.ts:474-475` — 实际输出：
```text
[REM missing_std_cols_still_fresh_source] {"configured":true,"sources":[{"id":"remote-l0-cache","state":"fresh",...}],"skipped":[{"file":"缓存/L0/商机表.csv","reason":"远端商机表缺少标准列且未命中 数据源映射.json"}]}
[REM unit_mismatch_blocked_still_fresh_source] {"configured":true,"sources":[{"id":"remote-l0-cache","state":"fresh",...}],"skipped":[{"file":"缓存/L0/商机表.csv","reason":"单位守卫拦截：检测到 10,000 倍单位错配：表头或量级像是「元」，当前却选了「万元」，已阻断保存。"}]}
[REM frontmatter_readOnlyVerified_NO_and_quoted_hash] {"docProv":[{"file":"缓存/L1/doc1.md","ro":true,"fetchedAt":"2099-01-01"},{"file":"缓存/L1/doc2.md","ro":false,...}]}
not-a-date beats 2026-12-23? remote - **当前采用口径**：远端（0.02万）
```

## 根因（假设 → 已证）
`sources.push` 发生在表结构与单位校验之前；`readOnlyVerified` 仅判严格 `!== false` / `!== 'false'`（fail-open）；仲裁器用裸 `>=` 比较未经 `parseIsoDate` 校验的字符串。

## 牵出的失败类
元数据未校验先采信 / 黑名单 fail-open（邻接 BUG-137）｜处置：本轮仅建卡。

## 修法

Moved remote-l0-cache sources.push after header/mapping/unit validation in loadRemoteCache; made readOnlyVerified strictly fail-closed via parseReadOnlyVerified (only true/yes/是); validated updatedAt with parseConflictTimestampMs (date-only and ISO 8601 timestamp) in arbitrateL0Conflict instead of lexicographical comparison.

## 修复判据

- Skipped or unit-blocked remote L0 table is never emitted in sources as fresh
- readOnlyVerified NO/false/missing resolves to false; explicit true resolves to true
- Invalid updatedAt (not-a-date) never beats a valid ISO date in arbitrateL0Conflict
- Valid ISO timestamp still compares properly against date-only updatedAt

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/remote-cache-and-provenance.contract.test.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-294 (arbitrateL0Conflict): invalid updatedAt never wins lexicographically over valid ISO date (0.21ms)\n  AssertionError [ERR_ASSERTION]: invalid updatedAt must not beat a valid ISO date\n  \n  'remote' !== 'local'\n---\n✖ BUG-294: skipped/blocked remote L0 table is never reported fresh and readOnlyVerified is fail-closed (91.427875ms)\n  AssertionError [ERR_ASSERTION]: BUG-294: skipped remote L0 "
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/remote-cache-and-provenance.contract.test.ts"
  }
}
```
