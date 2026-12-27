---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-531：fixed-delivery 省略 scopeDefined：confidence 仍已证实、unknowns 漏范围边界（BUG-253 修复不完整）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 deal-economics-core.ts:1042 与 tooling.ts:1175 用 ===null 而非 !==true；repro 省略 scope 与 null 得相反置信度

## 症状

`deals_analyze_deal` fixed-delivery：`scopeDefined` **省略**（schema 合法，`quoteInput.required` 不含它）仍返回 `confidence: 已证实`，且不产生「范围边界」unknown —— 与显式 `null` 同义缺失却得到相反置信度：

- omitted → `verdict: 有条件接, confidence: 已证实, clauses: fixed.scope`；
- null → `verdict: 有条件接, confidence: 推断, clauses: fixed.scope`；
- true → `能接, 已证实`。

工具层（真实 `registerTools` + `deals_analyze_deal.execute`）：OMITTED → `confidence=已证实`、`unknowns=[]`；NULL → `confidence=推断`、`unknowns=["范围边界"]`。同时 `mustNegotiate` 已出现 `fixed.scope`「材料没有说明范围边界」——同一份输出自相矛盾。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test /tmp/deals-hunt2-quote/repro-scope-undefined-healthy.test.ts
# omitted => verdict: 有条件接 confidence: 已证实 clauses: fixed.scope
# null    => verdict: 有条件接 confidence: 推断   clauses: fixed.scope
node --test /tmp/deals-hunt2-quote/repro-scope-undefined-tool.test.ts
# OMITTED verdict= 不能接 confidence= 已证实 ... OMITTED unknowns= [] NULL unknowns= ["范围边界"]
```

## 预期合同及出处

DATA-CONTRACT:297「字段缺失、原文不可校验、快照缺失和无效行都会进入 `unknowns` 或风险状态」；`archetypes/01-fixed-delivery/economics.json:19` scopeDefined「…未知时置信度降为推断」；`deal-economics-core.ts:1041` 注释「BUG-253: missing scopeDefined is a key assumption gap — never mark 已证实.」。

## 根因定位

`deal-economics-core.ts:1042` 与 `tooling.ts:1175` 的守卫是 `=== null` 而不是 `!== true`；`analyze-payload-schemas.ts:28` 的 `required` 不含 scopeDefined（省略合法）。`evaluateQuoteSandbox` 的 metrics/`computeMustNegotiate` 用 `!== true`，所以只有 confidence/unknown 分支出错；`deals_quote` CSV 解析永远把缺列变 null，故只在 analyze 出口暴露。

## 去重

已修 BUG-253（scopeDefined===null 降级）与 BUG-216（oneOf 类型）同族，修复不完整（omitted 变体）；无活跃卡。

## 修复判据

- 范围边界省略与 null 的 verdict/clauses/unknowns/confidence 一致；注册工具省略时报告「范围边界」未知并降级。
- false 是已知的范围未明确，不是未知：有必谈项但不因此降置信度；true 是已知且无范围必谈项。不能采用原建议的 `!== true`，它会误把 false 当未知；不能加 required，省略是现行 schema 合法输入。

## 分诊与授权

- P1；引擎与注册工具行为；不改 schema、规则或既有合同，仅恢复已有缺失降级与跨出口合同。
- 授权：P1 修理型任务内自授权；独立审查及归档由主代理处理。

## 根因（假设 → 已证）

工具 schema 允许省略但引擎及工具各自假定缺失必为 null。红测对同一可核验证据分别传缺省和 null：引擎 confidence 与工具 confidence/unknowns 均不一致，证伪了此共同前提。

## 牵出的失败类

BUG-207 与 BUG-253 为同一缺失信息跨出口漂移的历史两次修复，触发二次熔断；活跃卡未发现共享此范围字段机制的其他卡。参考 BUG-448 的 L1 单一事实来源修法，不再在两处添加独立判断。

## 修法

在 fixed-delivery 引擎入口一次将缺省 scopeDefined 归一为 null，既有引擎 confidence 判定和工具从 sandbox 读取的 unknown 判定共享规范化输入；保留 false、true 语义及对外 schema。

## 修复落地（2026-12-27）

审查：通过 — 主代理组织独立审查未见 P0/P1；其提出的 undefined、冻结输入及蓝图/工作流回归和旧 knownBug 转正均已补齐，尚未归档。

已跑相同命令红绿及相邻引擎/工具回归；蓝图与工作流算子测试使用内存中声明已核验的证据，注册工具测试另外通过真实临时原文核验。未运行真实 DSH 安装、模型会话、全仓门禁和真实页面。未改共享索引、文档或归档。

```json fix-evidence
{
  "changes": ["packages/dsh-deals-butler/src/engine/deal-economics-core.ts", "tests/tools/fixed-scope.contract.test.ts", "tests/engine/quote-confidence-invariants.contract.test.ts"],
  "red": { "command": "node --test tests/tools/fixed-scope.contract.test.ts", "exit": 1, "output": "引擎与注册工具各一项失败：缺省 confidence 已证实而 null 推断，工具缺省 unknowns 为空" },
  "green": { "command": "node --test tests/tools/fixed-scope.contract.test.ts", "exit": 0, "output": "3 passed（含审查后补充蓝图及工作流守卫）" },
  "guard": { "path": "tests/tools/fixed-scope.contract.test.ts" },
  "mistakeClass": "evidence-provenance-and-scope",
  "leverageLayer": "L1",
  "premiseFalsified": "两个独立出口假定缺失总是 null；注册工具和引擎对合法缺省输入红测实证与 null 不一致，现以引擎入口一次归一供两个出口使用。"
}
```
