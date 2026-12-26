---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-499：composite 子包 custom kernel 失败静默回退，customKernelFallbackReason 丢失

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

composite 样例 + 对子包 trade-epc 抛错的 customKernels → fallbackReason undefined；顶层同核有 reason

## 症状

composite 子包 custom kernel 失败静默回退，`customKernelFallbackReason` 丢失：给 composite 样例的子包 trade-epc 传会抛错的 customKernels，`evaluateDealWithBlueprint` 的 outcome.customKernelFallbackReason === undefined，无法知道用了回退内置核；顶层同一错误核则给出 reason `intentional invalid kernel output`。

## 复现

```sh
node --experimental-strip-types /tmp/deals-hunt-engine-core/probe-composite-kernel-fallback.ts
# calls 1 fallbackReason undefined verdict 不能接
# top-level fallbackReason intentional invalid kernel output
```

## 预期合同及出处

DATA-CONTRACT.md:278「自定义纯 BigInt 算子…运行期共用 assertValidEvaluationResult()…失败拒载或回退默认核并显式告警」。

## 根因（已证）

`deal-economics-core.ts:2295-2302` evalLeafSubPackage 空 catch 吞错回退；`:2362` 子包路径没有向上返回 reason；顶层 `declarative-eval.ts:828-839` 才会设 customKernelFallbackReason。

## 去重

无（BUG-372/373/374/375/376/381/416 非子包回退无告警）。


## 修法

`evalLeafSubPackage` 增 onFallback 回调并捕获 custom kernel/assertValid 错误；`evalComposite` 汇总成结果可选 `customKernelFallbackReason`；`evaluateDealWithBlueprint` 合并 result 的 reason 到 outcome。`sanitizeShortLabel` 迁到 shared `short-label.ts` 并保持 re-export，子包/合并 reason 均走同一清洗。

## 牵出的失败类

同机制再次发生｜mistakeClass: declarative-kernel-and-clause-parity｜处置：L1 类修——子包 custom kernel 回退与顶层共用 reason 字段与 sanitize 语义。

## 修复判据

composite sample 的 trade-epc throwing kernel → outcome.customKernelFallbackReason 存在并含错误原文；无 fallback 时 outcome/result 无该键；顶层 reason 语义不变；<b>/控制字符被清洗为 boom line。

授权：用户 2026-12-27 /goal 直派（W3）

## 修复落地（2026-12-27）

验证：W3 测试 5 pass；审查 P2-4 后子包 reason 走 sanitizeShortLabel（<b>/\n/BEL → boom line），合并 reason 也按码点安全截断；pnpm typecheck 0。

审查：通过 — interrogate-W3/2026-12-27（0 P0；1 P1/4 P2 全部已修并复测：ES2022 isWellFormed、presentationMeta 截断边界、duplicate issue 去重、subkernel reason sanitize；边界回归已补）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/short-label.ts",
    "tests/engine/ledger-evidence-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 1,
    "output": "旧 composite 子包 trade-epc throwing kernel → outcome.customKernelFallbackReason undefined（顶层对照有 reason）"
  },
  "green": {
    "command": "node --test tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/ledger-evidence-invariants.contract.test.ts"
  },
  "mistakeClass": "declarative-kernel-and-clause-parity",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 composite 子包 customKernel 抛错 catch 回退即可，只有顶层路径需要 customKernelFallbackReason；实测子包路径 outcome reason undefined 而顶层有，已让 leaf catch 收集经 sanitize 的 reason 并从 result→outcome 透传。"
}
```
