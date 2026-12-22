---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-167：composite 未锁子包 0→−1 分就翻转顶层 verdict（hasLossLeader/hasUnlockedPositive 用全包而非实锁口径）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 合同不变量：固定 lockedMargin，只让未锁子包利润 0/−1 看顶层 verdict 是否跳变。

## 症状

composite 未锁子包 0→−1 分就翻转顶层 verdict：hasLossLeader/hasUnlockedPositive 用全包（含未锁）计算；锁约子包固定 lockedMargin 4550 时，未锁 general-fallback 子包 profit=0 → 顶层 能接（lockedMargin 4550，clauses 已有 masterSubContract）；只把未锁子包成本 +1 分 → profit=−1 → hasLossLeader=true → 顶层 有条件接。两例 lockedMargin、lockedProfit 完全相同。

## 分诊与授权

- 严重级：P1 — 合同写「判定按实锁保证口径」；实际顶层 verdict 随未锁子包 1 分钱盈亏翻转（且 0 利润点还带 danger 级 masterSubContract 必须谈条款）。
- 表面 / 边界：engine（deal-economics-core.ts evalComposite）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/econ-followup/repro-composite-unlocked-profit-flips-verdict.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:260「composite … 凡含未合同锁约子包，判定与核心毛利强制按『实锁保证口径』守门消除交叉补贴跳变」；:244-245。

## 根因（假设 → 已证）

已证 — deal-economics-core.ts:1561-1562 的 hasLossLeader 对全部 evaluatedSubs 计算、hasUnlockedPositive 显式含未锁子包；:1583-1589 的 verdict 又用了这两个标志（effectiveProfit/effectiveMargin 虽切到 locked）。

## 修法

composite 判定只看实锁口径：未锁子包利润不进 verdict；任一未锁子包 → 至多 有条件接；锁约子包的亏损/有条件接/不能接仍正确影响顶层。

## 牵出的失败类

同「composite 未锁子包影响判定」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（0 与 −1 分两种情况顶层 verdict 相同）；修前 exit 1。
- 负控/邻接：锁约子包的亏损仍正确影响顶层。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-composite-unlocked-profit-flips-verdict.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-composite-unlocked-profit-flips-verdict.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
