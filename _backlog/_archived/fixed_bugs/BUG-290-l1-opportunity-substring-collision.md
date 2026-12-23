---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-290：L1商机ID/别名子串匹配碰撞：OPP-10错归到OPP-1或整份跳过

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 L1 归属对抗测试）

## 症状
`2026-12-10-OPP-10-会议纪要.md` 仅在 `OPP-1` 存在时会把 `OPP-10` 的竞品风险错归到 `OPP-1`；两者同在时则因同时命中 `OPP-1` 与 `OPP-10` 整份跳过。已确认短别名 `"ai"` 更会误命中 `2026-12-10-email.md`。

## 分诊与授权
- 严重级：P1 — L1 证据与风险信号跨商机错归属或静默丢弃（与 BUG-197 不同）
- 表面 / 边界：数据合同/引擎（`l1.ts:131-137, 148-150`） / ② 行为
- DSH 不变量：不适用（证据归属准确性）
- 触及面：数据合同 / L1 归属规则
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/05-deep-verify.ts`（第 1, 1h, 1i 节）
边界：`packages/dsh-deals-butler/src/engine/l1.ts:131-137, 148-150` — 实际输出：
```text
  {
    "file": "原始资料/L1/2026-12-10-OPP-10-会议纪要.md",
    "kind": "document",
    "reason": "匹配到多个商机（OPP-1、OPP-10）；可在 frontmatter 写 opportunityId"
  }
false attribution: [{"file":"原始资料/L1/2026-12-10-OPP-10-会议纪要.md","opp":"OPP-1","type":"竞品提及"}]
alias substring match: [{"file":"原始资料/L1/2026-12-10-email.md","opp":"OPP-9","type":"竞品提及"}]
```

## 根因（假设 → 已证）
`mapOpportunity` 使用裸 `search.includes(fields.id)` 与 `search.includes(alias)`，未加 token 词边界校验。

## 牵出的失败类
子串匹配碰撞（ASCII ID 与短别名）｜处置：本轮仅建卡。

## 修法

Replaced raw substring includes checks in mapOpportunity with containsWithBoundary requiring non-[A-Za-z0-9] boundaries at ASCII alphanumeric edges.

## 修复判据

- OPP-10 filename matches only OPP-10 and not OPP-1
- Short ASCII alias ai does not match email.md
- Chinese substring attribution continues to work

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "tests/engine/l1.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-290: L1 opportunity ID and alias matching respects alphanumeric token boundaries (3.729125ms)\n  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:\n  \n  0 !== 1"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/l1.test.ts"
  }
}
```
