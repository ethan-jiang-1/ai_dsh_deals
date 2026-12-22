---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-172：首页报价警报把高于历史中位数的人天偏差写成「人天偏低 +62.50%」（方向反了）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 同事实多出口：quote 的 direction="高于" vs home 的 linkedBadges「人天偏低」。

## 症状

首页报价警报把高于历史中位数的人天偏差写成「人天偏低 +62.50%」（方向反了）：人天 2600 vs 工程中位数 1600（deviationBps=+6250，flagged）时 linkedBadges 含「人天偏低 62.50%」，而 items.personDays.deviationBps=6250、direction="高于"。

## 分诊与授权

- 严重级：P2 — 方向性呈现错误：把「人天明显偏高」误读为偏低，可能误导谈判；金额计算不受影响。
- 表面 / 边界：engine（home.ts 警报徽标）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/analysis-followup/repro-c-positive-personday-badge.ts`（exit 1 = 缺陷复现）。

合同依据：DATA-CONTRACT.md:248 绝对偏差 ≥ 阈值标明显偏差；quote.ts:221 按 deviationBps 符号给 direction；home.ts:146 对任何 flagged personDays 硬编码「人天偏低」。

## 根因（假设 → 已证）

已证 — home.ts:146 没读 pdDev.direction / deviationBps 符号；flagged 是绝对值判定。

## 修法

home 人天徽标按 deviationBps/direction 符号输出偏高/偏低，不再硬编码偏低。

## 牵出的失败类

同「方向性文案与符号不一致」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（方向应「偏高」）；修前 exit 1。
- 负控/邻接：低于中位数的仍说偏低。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/home.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/analysis-followup/repro-c-positive-personday-badge.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/analysis-followup/repro-c-positive-personday-badge.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
