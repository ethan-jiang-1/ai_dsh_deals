---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-372：companion 自定义 trade-epc kernel 重演 BUG-255：100% 预付仍出 trade.backToBackTerms，能接→有条件接

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane M：companion kernel 与内置 evalTradeEpc 同输入差分，advance=10000/peak=0 时 companion 有条件接 vs builtin 能接

## 症状

companion template 的自定义 trade-epc kernel 重演 BUG-255：`customerAdvanceBps=10000`（100% 预付）/`peakCashOut=0` 时仍出 `trade.backToBackTerms`，结论从 `能接` 被拖成 `有条件接`。companion 的条件只有 `cashGapDays > cashTrapAlertDays || peakCashOut > peakCashCapCents`（`src/index.ts:224`），缺内置的 `peak>0 && advance<10000` 门。复现：`companion 有条件接 [ 'trade.backToBackTerms' ]` vs `builtin 能接 []`。

## 分诊与授权

- 严重级：P1 — Layer 2 伴生包自定义 kernel 与内置 trade-epc 同一输入结论相反（误加必谈条款）；BUG-255 旧修未在 companion 模板的复制算子中同步。
- 表面 / 边界：`packages/dsh-deals-companion-template/src/index.ts` 自定义 kernel / ② 行为
- DSH 不变量：同一事实同口径；翻锁不得被复制的二套算式弄错
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-m/repro-path2.ts`
边界：`companion/src/index.ts:224` — 实际输出：

```text
M1 actual path: companion verdict 有条件接 clauses [ 'trade.backToBackTerms' ]
M1 actual path: builtin   verdict 能接 clauses []
```

## 根因（假设 → 已证）

companion kernel 的 backToBackTerms 条件缺 `peakCashOut > 0n && customerAdvanceBps < 10000n` 前置门（内置 trade-epc 在 BUG-255 修复里有）。

## 牵出的失败类

伴生模板复制算式未同步旧修（template kernel drift / BUG-255 rerun）｜处置：本轮仅建卡。

## 修法

companion kernel 的 backToBackTerms 条件对齐内置 BUG-255：`(peakCashOut>0 && customerAdvanceBps<10000 && cashGapDays>cashTrapAlertDays) || peakCashOut>peakCashCapCents`。

## 修复判据

100% advance / peakCashOut=0 的 trade-epc 时 companion 能接且无 trade.backToBackTerms，与内置词条集相同。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-c1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch C1（三轮：首轮 4 P1+2 P2 → 修 → 复审 2 P1 → 修 → PASS；收尾修 1 P2 Intl trim）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-companion-template/src/index.ts",
    "tests/engine/phase2-audit-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-372' tests/engine/phase2-audit-fixes.contract.test.ts",
    "exit": 1,
    "output": "BUG-372 新回归断言在 76fbb79 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-372' tests/engine/phase2-audit-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/phase2-audit-fixes.contract.test.ts"
  },
  "mistakeClass": "companion-kernel-bug-255-replay",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时数值/校验/分支行为断言；无编译期类型或集中门禁可直接捕获"
}
```
