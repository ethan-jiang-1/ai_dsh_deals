---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-012：`needsVerification` 被静默截断到 5 单，合同只限制 `attention`

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

6 单待核实夹具直接跑 runHealth，比较 unknownDealCount/opportunities 长度与 needsVerification 长度。

## 症状

6 单商机都没有已发现风险但有待核实项时，`deals_health` 输出 `unknownDealCount: 6`、`opportunities` 有 6 单，但 `needsVerification` 只有前 5 单；第 6 单既不在 `attention` 也不在 `needsVerification`，在工具文本/首页列表里消失。`docs/design/DATA-CONTRACT.md:201` 只规定 `attention` 最多 5 单，并明确 `needsVerification`「列出没有已发现风险但有待核实的商机」，没有上限。

## 分诊与授权

- 严重级：P2 — 待核实商机被静默隐藏，用户会以为没有更多需要补材料的单子。
- 表面 / 边界：engine/health（`computeHealth`） / ② 行为 + 工具/首页载荷
- DSH 不变量：fail-loud（未知不能省略）
- 触及面：现有风险输出合同
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时引擎脚本

```sh
node /tmp/health-l1-xlsx-probe/case-needsverification-cap.ts
```

观测：

```text
unknownDealCount 6 opportunities 6 needsVerification 5 [ 'OPP-1', 'OPP-2', 'OPP-3', 'OPP-4', 'OPP-5' ]
```

边界：仅当待核实（无已发现风险）商机超过 5 单时；`attention` 的 5 单上限不应改动。

## 根因（已证）

`computeHealth` 里 `needsVerification = filtered.filter(...).slice(0, 5)`；这个 `.slice(0, 5)` 只应施加于 `attention`。未知数量仍按全部计算，造成计数与列表不一致。

## 牵出的失败类

同一机制第 1 次：两个不同语义的列表共用了展示上限逻辑；`needsVerification` 是待办清单，不是「最多 5 条」的摘要。

## 修法（初步）

去掉 `needsVerification` 的 slice，或按文档给上限并明确计数/展开；补 6+ 待核实商机的回归与首页显示断言。

## 修复判据

6 单及以上 `flaggedCount=0 && unknownCount>0` 的商机全部出现在 `needsVerification`（不截断）；`attention` 的 5 条上限保持原合同。

## 修复落地（2026-12-18）

删掉 `needsVerification` 的 `.slice(0,5)`，保留 `attention` 截断。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-012' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-012' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
