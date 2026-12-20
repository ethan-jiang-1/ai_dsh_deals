---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-047：deals_quote 带 quoteId 过滤时仍把其他报价的 invalidQuotes 全量返回，违背参数说明「只评估指定的报价ID」

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：packages/dsh-deals-butler/src/tools/tooling.ts#deals_quote.parameters.quoteId（L320：可选。只评估指定的报价ID。）；docs/design/DATA-CONTRACT.md#M5 报价算账 / 异常隔离（L115）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-09 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

runQuotes 先在 deduped.unique 里把全部 parsed.errors 推入 invalidQuotes，之后才 `if (options.quoteId !== undefined && parsed.quoteId !== options.quoteId) continue`（quote.ts L431–L441）。实测 quoteId='Q-OK' 时 `invalidQuotes` 仍返回 `{quoteId:'Q-BAD', reason:'增值税率 超出范围 [0, 10000]'}`。

预期：`deals_quote({quoteId:'Q-OK'})` 的返回只应围绕被指定的报价：computed 只含 Q-OK，invalidQuotes 也不应列出不相关的 Q-BAD。

## 分诊与授权

- 严重级：P2 — P2：模型被要求只看一笔报价，工具结果却夹带另一笔坏报价；模型可能向老板报告与所问无关的错误，或误以为 Q-OK 的数据也有问题。
- 表面 / 边界：合同与文档审计 / packages/dsh-deals-butler/src/engine/quote.ts
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-09.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-09.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：packages/dsh-deals-butler/src/tools/tooling.ts#deals_quote.parameters.quoteId（L320：可选。只评估指定的报价ID。）；docs/design/DATA-CONTRACT.md#M5 报价算账 / 异常隔离（L115）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-09 断言复跑；受影响文件：packages/dsh-deals-butler/src/engine/quote.ts。
- 备注：自证伪：invalidQuotes 是全局异常清单，可能是有意保留；但工具描述把 quoteId 明确说成「只评估指定的报价ID」，且同一函数 computed 已按 quoteId 过滤，只有 invalidQuotes 未过滤，是明确语义不一致。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-09 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-09.ts](../../../tests/repro/BUG-047/repro-AD-09.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-047/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-047\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-047"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-047\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
