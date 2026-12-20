---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-058：引擎判为合法的宽边界报价在沙盒首开即脏：0 人天/85 年质保/5,000 天垫资被沙盒输入边界拒绝，带入会话按钮被禁用

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/状态机 + RE-31 差分：用 React hook 运行时/SSR 挂载客户端组件，复现 repro-wide-quote-dirty.ts（exit 1 = 复现）；同事实 engine 输出为 oracle

## 症状

CSV 报价单里合法的 Q-WIDE 行经 runQuotes 判为有效（invalidQuotes=[]）。buildHomeSnapshot 后进入 QuoteSection：QuoteSandboxPanel 用 draftFromQuote 回填 personDays '0'、warrantyYears '85'、fundingDays '5000'，随后用 SANDBOX_INPUT_BOUNDS（0.01–100,000 人天、0–60 质保年、0–1,095 垫资天）校验，产生 sandbox-dirty-banner、dbt-sandbox-results stale，并且 session-bridge-btn 被 disabled。合法报价因此不可推演、不可带入会话，除非用户把真实数据改成沙盒允许的值。

预期：首开一个引擎判为合法的报价不应出现 dirty/stale；沙盒要么接受这些合法值，要么明确标注“超出沙盒校准范围”并提供使用原值推演/带入会话的路径。当前把它误报为“输入错误”并禁用带入会话，违背首开不脏态与“只读推演当前报价”的承诺。

## 分诊与授权

- 严重级：P1 — 合法 CSV 报价在沙盒首开即被标脏/stale 且带入会话按钮被禁用，用户无法推演/核查该报价（引擎仍判它合法）；同一合法域被两个边界口径撕裂。
- 表面 / 边界：客户端面板 / 首页三问交互状态 / ③ 行为（React 组件/状态机脚本）
- DSH 不变量：不适用（本轮是 UI 状态与渲染投影）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-wide-quote-dirty.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/design/DATA-CONTRACT.md#m5-报价算账 — M5 对一笔合法报价给真实毛利/底线价/目标价；合法输入应能算账。
- tests/engine/quote-core.contract.test.ts:204 — CSV quote bounds stay separate from interactive sandbox bounds — 断言 personDaysHundredths 0、warrantyYears 85、fundingDays 5000 的 Q-WIDE 行 invalidQuotes.length === 0、quotes.length === 1
- docs/verification/VERIFICATION.md:69 — 报价沙盒：含 12.5 人天的报价首开无 dirty/stale（修掉 V2-05 的死锁）
- docs/design/ARCHITECTURE.md#同一事实一个-owner — 同一事实一个 owner；沙盒与引擎复用 quote-core，输入合法性和边界不得在 UI 另造一套冲突口径

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/client/sandbox-view.ts:21-39, 154-166 — draftFromQuote 直接把 quote.inputs 回填为文本；useState 初始化与 [quoteId] 的 effect 重置都走同一份越界草稿
- packages/dsh-deals-butler/src/client/sandbox-view.ts:172-200, 233, 263 — 同一个 validation 同时用于用户编辑与首开回填，按 SANDBOX_INPUT_BOUNDS 拒绝 0 人天/85 年/5000 天；isDirty → QuoteSection 的 sessionAction disabled
- packages/dsh-deals-butler/src/client/index.ts:594-600 — QuoteSection 把 sandbox 的 dirty 直接映射为 session-bridge-btn disabled
- packages/dsh-deals-butler/src/engine/quote-core.ts:112-130 — SANDBOX_INPUT_BOUNDS 的 personDaysMin=0.01 / warrantyYearsMax=60 / fundingDaysMax=1095 故意比 CSV 解析边界窄；引擎 quote.ts:70-81 允许 0/100/36500，同一输入的合法值被客户端另一套边界判死
- packages/dsh-deals-butler/src/engine/quote.ts:70-81 — CSV 报价解析边界：quoteAmount 0..1e12 分（沙盒只到 1e11）、personDays 0..10,000,000 百分位、warranty 0..100、fundingDays 0..36,500 —— 都比沙盒宽

自证伪：
- 确认 engine 对这个宽边界行判定合法：tests/engine/quote-core.contract.test.ts:204 的 Q-WIDE 行 invalidQuotes.length===0、quotes.length===1，并断言 inputs 保留 0/85/5000。
- 确认不是 SSR 假象：状态变化来自 client 自身 useState 初始值 + validation（hook 运行时复现的初始渲染）；首屏用真实 ReactDOMServer 渲染 QuoteSection 同样出现 dirty banner 与 disabled 按钮。
- 确认不是 BUG-015/005/013 的重复：那三条是引擎 solver/文案；本条是客户端输入边界与引擎合法域的冲突。
- 确认不是已归档 V2-05 的 12.5 人天修复：该修复只把 personDays 小数解析修好，仍未覆盖 CSV 允许的 0 人天、>60 年质保、>1095 天垫资与 >100,000 万报价。

未验证边界：尚未在隔离 harness 的真实 Chrome 页里用 Q-WIDE 数据目录复走；SSR 已给出同样的 DOM（data-testid=sandbox-dirty-banner / dbt-sandbox-results stale / session-bridge-btn disabled）。边界值来自引擎测试里的同一组 Q-WIDE 行。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同与同一事实 owner 修该状态/投影（例如复用 engine 输入边界或同一 evidence 源），并用状态机回归覆盖刷新、同 id 输入变化、往返编辑等相邻情形。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接与负控不回归；补永久守卫（见修法）。

## 复现文件

- [repro-wide-quote-dirty.ts](../../../tests/repro/BUG-058/repro-wide-quote-dirty.ts)
- [harness.ts](../../../tests/repro/BUG-058/harness.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（先 build client，再红→绿复跑；全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "tests/engine/quote-core.contract.test.ts",
    "tests/engine/seven-gaps-core.contract.test.ts",
    "tests/client/hunt-client-fixes.client.test.ts",
    "tests/helpers/client-hooks.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-058\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-058"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-058\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/hunt-client-fixes.client.test.ts"
  }
}
```
