---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-522：合同ID 为空或首行签约日无效：overview 与 dealBoard 的已签数打架（300万 vs 200万；0 vs 100万）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none — 恢复既有首行胜出与缺字段降级合同，无需新增持久决定。

## 抓法

只读审计 overview.ts:54-61 与 deal-board.ts:722-741 的去重时机；repro 造空ID / 首行无效重复ID 两变体，overview 与 dealBoard 已签数不同

## 症状

同一份 `销售/合同.csv`，overview 与 dealBoard 的「已签」口径打架，两个独立去重循环的「首行胜出」时机不同：

- **空合同ID**（必填列有空值）：合同.csv 两行 `,,甲,无ID合同,2026-11-01,1000000` 与 `HT-2,,乙,正常合同,2026-11-02,2000000`。
  - `overview.figures.signedCents = 300000000`，`confidence.signed = 已证实`，unknowns 里没有任何「缺少合同ID」；
  - `dealBoard.cashSummary.quarterSignedCents = 200000000`，unknowns 有「合同行缺少合同ID，未纳入全盘合同」。
- **重复合同ID + 首行签约日无效**：两行 `HT-1,,甲,重复合同,2026-13-45,1000000` 与 `HT-1,,甲,重复合同,2026-11-01,1000000`。
  - `overview.figures.signedCents = 0`（首行占住 ID，次行当重复跳过）；
  - `dealBoard.cashSummary.quarterSignedCents = 100000000`，还反过来生成了 `HT-1 active` 卡；unknowns 只有「签约日或合同金额无法解析」，没有「重复合同ID」。

## 复现

```sh
node --test /tmp/deals-hunt2-board/repro.test.ts
# H2 overview.figures.signedCents = 300000000 confidence.signed = 已证实
# H2 dealBoard.cashSummary.quarterSignedCents = 200000000
# H2 dealBoard unknowns = ["合同行缺少合同ID，未纳入全盘合同"]
# H3 overview.figures.signedCents = 0
# H3 dealBoard.cashSummary.quarterSignedCents = 100000000
# H3 dealBoard deals = [{"id":"HT-1","amountCents":100000000,"stage":"active"}]
```

## 预期合同及出处

DATA-CONTRACT:129「重复 ID：…只取第一行，后续行忽略并写入对应 unknowns…重复行不参与金额…」；:193「已签：合同.csv 中签约日落在该季度的合同金额之和。单行金额/日期无效则跳过…」；ARCHITECTURE:123「同一事实一个 owner…重复 ID 首行胜出 | dedupeById | overview / health / quote / snapshot 写入」；:259 缺字段必须诚实降级。相同季度及可计算数据集合上的已签应一致；金额无效时的既有不同降级不适用无条件相等。

## 分诊与授权

- 严重级：P1；表面 / 边界：引擎首页快照 / `buildHomeSnapshot`。
- 触及面：恢复现有输入和去重合同，不修改公共 schema 或 BUG-523 的回款归属。
- 授权：P1 修理型，按操作权限矩阵；本批已获任务授权。

## 根因

`overview.ts:54-61`：`seenIds.set(id, …)` 在日期/金额校验之前，重复行 `continue`；空 ID 直接跳过 dedupe 照算。
`deal-board.ts:722-741`：`contractIdsSeen.add(id)` 只在 signedMs 有效后（signedMs===null 时不登记），次行同 ID 通过；空合同ID → unknown + continue（708-711）。
两个 reader 各自实现「首行胜出」——违反 same-fact owner。

## 去重

近邻已修 BUG-262（重复合同ID双算）、BUG-433（重复 ID 消歧）、BUG-437（expectedClose 缺失）；BUG-433 只修 dealBoard 的空合同ID，未动 overview。关联活跃 BUG-521。

## 修法

把合同行身份归一、先保留首个非空 ID、日期及金额解析集中于 `records.ts`，两出口共同消费；空 ID 行不计入并报告未知，重复 ID 保留首行（即使首行无效）并报告行号。

## 牵出的失败类

同组 BUG-521；`entity-identity-and-dedup` 已发生至少两次，隐含前提证伪和 L1 唯一 owner 见下。

## 修复判据

- 把合同行解析/去重收进 `records.ts` 的 `parseContractRecords`，overview/dealBoard 共用并各自拒绝空 ID；
- 参数化测试「空ID」「首行无效/次行有效 + 同ID」断言 `overview.figures.signedCents === dealBoard.cashSummary.quarterSignedCents`，并且 overview.unknowns 有「缺少合同ID」/「重复合同ID」；
- 加 cross-exit 相同季度及可计算数据集合上的已签不变量；金额无效时的既有不同降级不能仅凭相等测试静默改写。

## 修复落地（2026-12-27）

审查：通过 — review-ledger 独立审查，no verified findings；报告邻接 34/34（含 BUG-523 预期 XFAIL）。

- 关联：BUG-521；二次熔断关联历史 `entity-identity-and-dedup`（`pnpm bug:stats --all` 显示 7 次）。原隐含前提是各出口分别校验去重仍会保留同一首行；无效日期首行加有效重复行的反例为 overview 0、dealBoard 100000000，证伪该前提。L1 修法把 ID 归一、先保留首行和日期金额解析移至 `records.ts` 公共入口，两出口消费同一身份策略，保留各自既有异常呈现。
- 红：`node --test tests/engine/contract-ledger-identity.contract.test.ts`，exit 1；空 ID 的 300000000 与 200000000 不同，无效首行重复 ID 的 0 与 100000000 不同。同命令修后 exit 0，5/5（含空表、跨季、溢出负控）。
- 邻接：`node --test tests/engine/overview.test.ts tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/contract-ledger-identity.contract.test.ts`，exit 0，27/27。原两个 `knownBug` 已转普通测试；`node --test tests/engine/cross-exit-cash-invariants.contract.test.ts` exit 0，BUG-523 仍为 XFAIL。
- 未验证完整门禁或真实页面；本卡尚未归档。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/records.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/contract-ledger-identity.contract.test.ts",
    "tests/engine/cross-exit-cash-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/contract-ledger-identity.contract.test.ts",
    "exit": 1,
    "output": "空ID已签 300000000 !== 200000000；无效首行后重复ID 100000000 !== 0"
  },
  "green": {
    "command": "node --test tests/engine/contract-ledger-identity.contract.test.ts",
    "exit": 0,
    "output": "5/5 通过（修复后首次运行；其后增加两项邻接测试）"
  },
  "guard": {
    "path": "tests/engine/contract-ledger-identity.contract.test.ts"
  },
  "mistakeClass": "entity-identity-and-dedup",
  "leverageLayer": "L1",
  "premiseFalsified": "各出口分别去重不保证首行一致：日期无效首行后同ID有效行被看板误接纳；合同身份和首行选择改由公共入口统一。"
}
```
