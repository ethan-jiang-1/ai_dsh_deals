---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-499：composite 子包 custom kernel 失败静默回退，customKernelFallbackReason 丢失

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`deal-economics-core.ts:2295-2302` evalLeafSubPackage 空 catch 吞错回退；`:2362` 子包路径没有向上返回 reason；顶层 `declarative-eval.ts:828-839` 才会设 customKernelFallbackReason。

## 去重

无（BUG-372/373/374/375/376/381/416 非子包回退无告警）。
