---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-521：缺 合同.csv 但 回款计划.csv 可读时 dealBoard 把已回/待回/逾期伪造成 0（overview 仍给真实逾期）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none — 恢复既有缺表降级合同，无需新增持久决定。

## 抓法

只读审计 deal-board 回款合计只在 contract 循环内累加；repro 仅写回款计划+商机表（无合同表），overview 逾期 40 万而 dealBoard 全 0

## 症状

缺 `销售/合同.csv` 但 `销售/回款计划.csv` 可读时，dealBoard 把已回/待回/逾期合计伪造成 0，而同快照的 overview 仍给真实逾期数：

- `tableAvailability.contracts = false`
- `overview.collections = { available:true, dueCents:80000000, receivedCents:10000000, outstandingCents:70000000, overdueCents:40000000, items:2 }`
- `dealBoard.cashSummary = { receivedCents:0, scheduledOutstandingCents:0, overdueCents:0, unscheduledCents:null }`，cashTimeline 空，只留一条「回款计划中合同 HT-1 的 2 行未匹配到任何已签合同，未计入在手应收合计」unknown。

页面「待回款 ¥0 · 已回 ¥0」与 overview 的 40 万逾期并存；用户会以为没有应收。

## 复现

```sh
node --test /tmp/deals-hunt2-board/repro.test.ts
# H1 missing 合同表 + readable 回款计划: dealBoard cash totals become 0 instead of null
# H1 tableAvailability.contracts = false
# H1 overview.collections = {... overdueCents:40000000 ...}
# H1 dealBoard.cashSummary = {"receivedCents":0,"scheduledOutstandingCents":0,"overdueCents":0,"unscheduledCents":null}
```

（只写 销售/回款计划.csv 两行 HT-1 + 销售/商机表.csv，无 合同.csv；asOf 2026-12-18）

## 预期合同及出处

DATA-CONTRACT:259「任意核心表缺失时 `tableAvailability.*` 为 `false`、对应合计保持 `null`」；:258「全盘汇总跨全部季度…任一溢出均降级为 `null`（绝不降成 `0`）」；:198 overview 回款计划独立于合同表给数。

## 分诊与授权

- 严重级：P1；表面 / 边界：引擎首页快照 / `buildHomeSnapshot`。
- 触及面：恢复现有数据合同，不修改公共 schema、承诺语义或 BUG-523 的回款归属。
- 授权：P1 修理型，按操作权限矩阵；本批已获任务授权。

## 根因

`deal-board.ts` 的回款合计只在 `for (const contract of parsedContracts)` 内累加（1116-1264）；1456-1458 只判 `receivablesRead && !cashOverflow`，不要求 contractsRead。合同表缺失/无有效合同时 totalReceivedBig 等保持 0n，但 `receivablesRead` 为 true 就把 0 序列化。现有 dealBoard 降级测试的 contracts-missing 分支没有 回款计划.csv，故未覆盖。

## 去重

近邻已修 BUG-431（缺合同表/已赢单缺合同）、BUG-010/011（缺表不得宣称无变化）、BUG-276/205（null→0 展示面）、BUG-428/432（回款校验）；不是这些卡。

## 修法

将依赖合同归属的三项现金汇总统一约束为合同与回款两张表均可读且无溢出时才输出数字；缺表输出 `null`，可读空表仍输出零。

## 牵出的失败类

同组 BUG-522；`contract-accounting-and-conservation` 已发生至少两次，隐含前提证伪和 L1 边界调整见下。

## 修复判据

- `contractsRead=false` 时 `receivedCents/scheduledOutstandingCents/overdueCents` 必须为 null（即使回款表可读）；
- 加「合同缺失 + 可读回款行」的测试；
- 仅在统计范围相同且回款行全部匹配已签合同时比较跨出口回款数；不能无条件要求 `overview.collections.overdueCents>0` 时 dealBoard 的 overdue 不为 0：overview 统计本季合法回款，dealBoard 统计跨季度且已关联合同的回款，合法的未关联行可能只计入前者。未关联行归属由 BUG-523 单独处理，本修复不改变该口径。

## 修复落地（2026-12-27）

审查：通过 — review-ledger 独立审查，no verified findings；报告邻接 34/34（含 BUG-523 预期 XFAIL）。

- 关联：BUG-522；二次熔断关联历史 `contract-accounting-and-conservation`（`pnpm bug:stats --all` 显示 6 次）。原隐含前提是回款表可读就足以推导在手合同回款汇总；缺合同表但有可读回款行的反例实际输出 0，证伪该前提。L1 修法让现金合计可用性同时依赖合同表和回款表可读，不将缺表与空表混为一谈。
- 红：`node --test tests/engine/contract-ledger-identity.contract.test.ts`，exit 1；目标断言 `0 !== null`。同命令修后 exit 0，5/5，包括缺表、空表、跨季、重复无效合同及溢出。
- 邻接：`node --test tests/engine/overview.test.ts tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/contract-ledger-identity.contract.test.ts`，exit 0，27/27。原 `knownBug` 已转普通测试；`node --test tests/engine/cross-exit-cash-invariants.contract.test.ts` exit 0，BUG-523 仍为 XFAIL。
- 未验证完整门禁或真实页面；本卡尚未归档。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/contract-ledger-identity.contract.test.ts",
    "tests/engine/cross-exit-cash-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/contract-ledger-identity.contract.test.ts",
    "exit": 1,
    "output": "缺合同表且回款可读：0 !== null"
  },
  "green": {
    "command": "node --test tests/engine/contract-ledger-identity.contract.test.ts",
    "exit": 0,
    "output": "5/5 通过（修复后首次运行；其后增加两项邻接测试）"
  },
  "guard": {
    "path": "tests/engine/contract-ledger-identity.contract.test.ts"
  },
  "mistakeClass": "contract-accounting-and-conservation",
  "leverageLayer": "L1",
  "premiseFalsified": "回款表可读不足以推导依赖合同归属的在手回款：缺合同表时可读回款行使旧实现错误输出零；合计可用性边界现同时依赖两表。"
}
```
