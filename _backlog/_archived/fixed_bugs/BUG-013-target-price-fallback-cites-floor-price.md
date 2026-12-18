---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-013：目标毛利无有限报价解时，谈判文本把底线价说成能达到目标

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

构造目标毛利无有限解、底线价可解的报价，检查 mustNegotiateText 是否把底线价称作目标价。

## 症状

在当前质保假设下（示例：质保费率 85% × 1 年，默认阈值），目标毛利 18% 没有有限报价解（`targetPriceCents: null`，unknowns 已说明），但 `mustNegotiateText` 的报价水平条款写成：

```text
含税报价至少提到 ¥888,741.78，才能达到目标毛利 18.00%（底线 ¥888,741.78）
```

这里的 ¥888,741.78 是底线价，对应约 12% 毛利，不能达到目标 18%。`docs/design/DATA-CONTRACT.md:222` 要求无有限解时返回空并在未知说明；`mustNegotiate` 必须给出真实要求，不能把底线价冒充目标价。

## 分诊与授权

- 严重级：P2 — 边界（高质保费率）报价下会给出错误的目标价谈判建议；核心判断仍可由其他未知看出异常。
- 表面 / 边界：engine/quote（`mustNegotiateFor`） / ② 行为
- DSH 不变量：fail-loud（无解时不能给一个伪价格）
- 触及面：现有 M5 谈判条款语义
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时引擎脚本

```sh
node /tmp/engine-core-probe/target-price-fallback.ts
```

观测：`floorPriceCents: 88874178, targetPriceCents: null`，unknowns 含 `目标毛利报价：…没有有限报价解`，但 `mustNegotiateText` 仍给出上面的「达到目标毛利 18%」句子。另一个输入 `target-fallback-default.ts` 在默认 demo 参数上复现同一分支。

边界：目标价不可解但底线价可解时；若两者都不可解，应给出明确的无解文案。

## 根因（已证）

`mustNegotiateFor` 计算价格条款时使用 `const target = targetPriceCents ?? floorPriceCents`；`targetPriceCents` 为 `null` 时回退到底线价，但文案仍说「达到目标毛利」。

## 牵出的失败类

同一机制第 1 次：无解价格用另一个价格兜底却不改语义；类似的 `??` 兜底应区分目标/底线含义。

## 修法（初步）

目标价为空时不要把底线价称作目标价：改为说明目标毛利在当前假设下无有限解，并保留底线价需求（若存在）；补无解/双无解/正常三态回归。

## 修复判据

目标毛利无有限报价解（targetPriceCents null）且毛利率低于目标时，必须谈的价格项说明无有限解/复核假设，不把底线价说成目标价；目标价存在时仍给出正确目标价建议。

## 修复落地（2026-12-18）

价格条款区分 target null 与目标价可用（不再用 target ?? floor），并提示复核质保与税费假设。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-013' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-013' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
