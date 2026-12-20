---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-061：「带入会话核查」的预填 prompt 漏掉沙盒可改的第五个杠杆「首付款比例」：仅改首付把推演从有条件接变能接，会话草稿里完全没有这一改动

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/状态机 + RE-31 差分：用 React hook 运行时/SSR 挂载客户端组件，复现 repro-handoff-prompt-drops-advance.ts（exit 1 = 复现）；同事实 engine 输出为 oracle

## 症状

QuoteSandboxPanel 允许编辑 quoteAmount / personDays / warrantyYears / fundingDays / advancePct 五个字段，evaluateQuoteSandbox 也确实会改 sim verdict 与 mustNegotiate。buildQuoteHandoffPrompt 只把 金额/人天/质保/垫资 四个字段拼进 prompt，从未包含 advanceRatioBps（也没有 mustNegotiate 或 modifiedFields）。构造一个 scopeDefined=true、其他条款均满足的合法报价：仅把首付 20% 提到 100%，推演从「有条件接」翻为「能接」，但预填草稿仍写「推演结论：能接」，没有任何首付改动或必谈条款消失的说明——会话 agent 无法复现该结论。

预期：带入会话的推演摘要应包含所有被改的沙盒输入（至少覆盖五个可编辑字段与 modifiedFields）或直接给出 evalResult.sim.input 与 mustNegotiate，使会话能重放沙盒结论。

## 分诊与授权

- 严重级：P2 — 沙盒可改的第五个杠杆（首付款比例）在带入会话 prompt 中丢失；仅改首付就从有条件接变能接时，会话草稿没有该输入，结论不可重现。
- 表面 / 边界：客户端面板 / 首页三问交互状态 / ③ 行为（React 组件/状态机脚本）
- DSH 不变量：不适用（本轮是 UI 状态与渲染投影）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-handoff-prompt-drops-advance.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/design/DATA-CONTRACT.md#m5-报价算账 — 必须谈的条款：首付款低于 minAdvanceRatioBps…真实毛利率低于 targetMarginBps 时分别生成付款节点…谈判项
- docs/operations/OPERATIONS.md#首页三问 — 首页「带入会话核查」…通过 workspaceBinding 核对数据目录…预填草稿（whenDraftExists: keep/append/replace）
- docs/design/ARCHITECTURE.md#同一事实一个-owner — 新出口加跨出口等价断言（读=写、引擎=证据、抽屉=首屏）

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/client/session-bridge.ts:97-107 — buildQuoteHandoffPrompt 的模板只拼 quoteAmountCents/personDaysHundredths/warrantyYears/fundingDays，漏掉 advanceRatioBps（也没有 modifiedFields/mustNegotiate）
- packages/dsh-deals-butler/src/client/sandbox-view.ts:258-263, 384-400 — 沙盒把 advancePct 纳入 validation.patch 与 simulate 输入，是第五个可改杠杆
- packages/dsh-deals-butler/src/client/index.ts:594-600 — QuoteSection 的 sessionAction 直接把 evalResult 交给 buildQuoteHandoffPrompt，后者丢字段

自证伪：
- 在同一个 evaluateQuoteSandbox 结果上对照：before.mustNegotiate=['payment'] / after=[]、verdict 有条件接→能接，证明 advanceRatioBps 是决定性变更而非无关字段。
- prompt 文本中搜索 /首付|advance/ 为 false；不是被 formatBpsBig 或其他数字格式掩盖。
- 确认不是「原报价真实毛利/推演结论」已有间接线索：prompt 不含 mustNegotiate、不含 advanceRatio，没有任何可重放依据。
- 确认不是重复：BUG-013 是目标无解时 mustNegotiateText 的底线价措辞；本条是客户端 handoff prompt 字段遗漏。

未验证边界：未实测真实模型会话如何据此回答；仅证明 prompt 文本与沙盒 evalResult 不等价（可稳定脚本复现）。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同与同一事实 owner 修该状态/投影（例如复用 engine 输入边界或同一 evidence 源），并用状态机回归覆盖刷新、同 id 输入变化、往返编辑等相邻情形。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接与负控不回归；补永久守卫（见修法）。

## 复现文件

- [repro-handoff-prompt-drops-advance.ts](../../../tests/repro/BUG-061/repro-handoff-prompt-drops-advance.ts)
- [harness.ts](../../../tests/repro/BUG-061/harness.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（先 build client，再红→绿复跑；全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-bridge.ts",
    "tests/client/hunt-client-fixes.client.test.ts",
    "tests/helpers/client-hooks.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-061\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-061"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-061\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/hunt-client-fixes.client.test.ts"
  }
}
```
