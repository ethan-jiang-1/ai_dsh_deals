---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-532：analyze 的 historyBaseline 不看 sampleSize：1 样本（< minHistoricalSamples=2）仍触发历史压力

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 quote-core.ts:957 不读 sampleSize、QuoteRules 无 minHistoricalSamples；repro sampleSize=1 与 2 输出相同

## 症状

`deals_analyze_deal` fixed-delivery 的 `historyBaseline` 不看 `sampleSize`：1 样本（< `minHistoricalSamples`=2）仍触发历史人天压力并输出「历史人天压力提醒…毛利率降至 -0.06%」。该阈值在 analyze 出口从未被读取，`sampleSize`/`thresholdBps` 全由 payload 自带、无校验。

- sampleSize=1 → `historyStress "历史人天压力提醒：当前估算 1,200 人天，同类历史中位 1,600 人天（若回归历史中位，毛利率降至 -0.06%）。"`；
- sampleSize=2 → 同样输出（在 min=2 下应可用）。
- demo 规则.json 里 `minHistoricalSamples:2` 没起作用。

## 分诊与授权

- 严重级：P1 — 历史压力提醒会改变研判口径，但不阻断主路径算账。
- 表面 / 边界：数据合同/引擎 + Host 工具 / ② 行为
- DSH 不变量：fail-loud；缺样本必须写 unknown，不得把来访 sampleSize 当成已核实历史
- 触及面：公共行为（analyze / sandbox / workflow 历史基线门槛）；不改 preset、门禁合同或 DATA-CONTRACT 文案
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定 — `node --test --test-name-pattern='注册分析工具' tests/tools/history-policy.contract.test.ts`

边界：注册工具 `deals_analyze_deal` 与 `evaluateQuoteSandbox`。修前红证：

- `knownBug('BUG-532')` XFAIL：sampleSize=1 仍输出历史人天压力提醒
- `tests/tools/history-policy.contract.test.ts` 三例失败：公司 min=3 时 sampleSize=2 仍出 historyNote；payload thresholdBps=9000 可关闭公司 1500bps；工作流不报样本不足 unknown
- sandbox：sampleSize=1 仍触发 historyStress；payload 9000bps 可覆盖公司 1500bps

## 预期合同及出处

DATA-CONTRACT:249「历史同类偏差：同 项目类型 的历史项目，样本数 ≥ minHistoricalSamples 才给基线」；:164 默认 `"minHistoricalSamples": 2`；:279「全出口同口径…deals_analyze_deal…」。

## 根因（假设 → 已证）

`evaluateQuoteSandbox` 只读 `personDaysHundredths` 与 payload `thresholdBps`，从不读 `sampleSize`；`QuoteRules` / `mergeQuoteRules` 没有 `minHistoricalSamples` 与 `historyDeviationThresholdBps`。analyze 虽把规则.json 的这两个键拷进 `fixedDelivery.rules`，引擎不读。对照正确实现是 `quote.ts` 的 `minimumSamples` 门。红测对 sampleSize=1 与 2 得到相同压力提醒，证实样本门槛未进入历史压力判断。

## 去重

已修 BUG-257（历史压力阈值舍入分裂）、BUG-119（session stress threshold ignored）、BUG-152（partial historyBaseline throws）均非样本数门槛。活跃 BUG-531 是 scopeDefined 缺省，机制不同。

## 牵出的失败类

同机制第 1 次；处置：类修。失败类是「来访 historyBaseline 自证样本数与阈值，公司规则未进入历史压力门」。邻接变体：sampleSize=0/1、规则 min=3 时 sampleSize=2、payload thresholdBps=9000、composite 子包同一基线。工作流宿主若不注入工作区规则.json，同一门在 workflow 出口仍会漏报 unknown。

## 修法

L1：在 `quote-core.ts` 增加 `inspectHistoryBaseline` / `resolveHistoryPolicy`，样本数不足则拒绝基线；压力阈值只读公司 `historyDeviationThresholdBps`，不读 payload `thresholdBps`。`QuoteRules` 与 `mergeQuoteRules` 保留这两个公司键。analyze 在拒绝时写 unknown；sandbox-view 把公司规则传给同一 helper。不在各出口复制第二套状态机。工作流宿主仍需把工作区规则.json 注入 dealInput 并合并同一 unknown；`workflow-runner.ts` / `workflow-gate-core.ts` 由 fix-workflow 占用，本卡未改。

## 修复判据

- analyze 的 history 入口拿到合并蓝图/规则.json 的 `minHistoricalSamples` 与 `historyDeviationThresholdBps`，sampleSize < min 时拒绝该 baseline（不触发 stress，写 unknown）；`thresholdBps` 不得 caller 自证；
- 测试：sampleSize = 0/1/2 在 min=2 下的 `historyStress`/`historyNote`；把规则改成 3 后 sampleSize=2 不得触发；断言阈值来自规则.json 而非 payload；
- 作为 `deals_quote` ↔ analyze 同口径 parity 的一条。
- 工作流真实宿主执行器遵循工作区历史样本规则并报告未知。

## 修复落地（2026-12-27）

analyze 合并 `fixedDelivery.rules` 后重新写回公司 `minHistoricalSamples` 与 `historyDeviationThresholdBps`，来访不得降低样本门槛。验证：`node --test tests/tools/history-policy.contract.test.ts` 4 pass 退出 0。lead 独立探针：caller min=1 + sampleSize=1 无 historyNote 且写「历史同类样本」unknown；caller threshold 9000 仍按公司 1500bps 出压力提示；composite 子包 caller min=1 同样拒绝；deals_quote 在 min=4 时因工作区仅 3 条样本拒绝基线。未跑 harness / 页面。

审查：通过 — review-workflow5, 2026-12-27, BUG-530/532 residual interrogate；532 PASS。lead 复跑 history-policy 4/4 与独立 analyze/quote/composite 探针。

analyze / sandbox / engine 已绿：

- 红：`node --test --test-name-pattern='注册分析工具' tests/tools/history-policy.contract.test.ts` exit 1；公司 min=3 时 sampleSize=2 仍出压力提示，payload thresholdBps=9000 可关闭公司 1500bps。
- 绿：同一命令 exit 0（2 pass）。
- 邻接绿：`node --test tests/engine/quote-core.contract.test.ts tests/engine/quote-confidence-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/deal-economics.contract.test.ts tests/engine/session-matter.contract.test.ts` exit 0（70 pass）。BUG-532 已从 knownBug 转正为 test()；sampleSize 0/1/2、min=3、payload 9000bps、BUG-152 partial baseline、BUG-531 对照、session-matter BUG-119/257 均通过。

工作流第三例已绿（2026-12-27 复跑）：

```
node --test tests/tools/history-policy.contract.test.ts
exit 0
✔ 注册分析工具按公司样本数和阈值而非调用者声明的阈值执行
✔ 注册分析工具不能用来访载荷阈值关闭公司历史压力提醒
✔ 工作流真实宿主执行器遵循工作区历史样本规则并报告未知
```

`packages/dsh-deals-butler/src/tools/workflow-runner.ts` 现已 `loadRules`，并用 `inspectHistoryBaseline` 按工作区 `minHistoricalSamples` 报告样本不足 unknown。本卡仍不归档：独立 interrogate 未收口。

改动文件：`quote-core.ts`、`deal-economics-core.ts`（只加 history 键；BUG-531 `scopeDefined ?? null` 保留）、`tooling.ts`（仅 analyze unknown 合并）、`sandbox-view.ts`、`workflow-runner.ts`（工作流宿主注入规则与 unknown）、`quote-core.contract.test.ts`、`quote-confidence-invariants.contract.test.ts`、`history-policy.contract.test.ts`。未提交。

未验证：`pnpm check` / 全仓 `pnpm typecheck`、真实 DSH 会话、页面 / sandbox UI、composite analyze 真实调用。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/engine/quote-core.contract.test.ts",
    "tests/engine/quote-confidence-invariants.contract.test.ts",
    "tests/tools/history-policy.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='注册分析工具' tests/tools/history-policy.contract.test.ts",
    "exit": 1,
    "output": "公司 min=3 时 sampleSize=2 仍出 historyNote；payload thresholdBps=9000 可关闭公司 1500bps"
  },
  "green": {
    "command": "node --test tests/tools/history-policy.contract.test.ts",
    "exit": 0,
    "output": "4 pass：analyze 公司样本门槛、payload 阈值不可自证、工作流宿主报告样本不足 unknown、来访 rules.minHistoricalSamples 不能降低公司门槛"
  },
  "guard": {
    "path": "tests/engine/quote-confidence-invariants.contract.test.ts"
  },
  "mistakeClass": "evidence-provenance-and-scope",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设来访 historyBaseline.sampleSize 与 payload thresholdBps 可自证历史门槛；红测对 sampleSize=1 与 2 得到相同压力提醒，且 payload 9000bps 可关闭公司 1500bps。现以 quote-core inspectHistoryBaseline 一次判定，analyze/sandbox 共用公司 minHistoricalSamples 与 historyDeviationThresholdBps。"
}
```
