---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-060：快照刷新后（quoteId 不变）报价沙盒输入不更新：界面把新 Base 与旧草稿混合，伪造成「已修改」推演，还会带入会话

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/状态机 + RE-31 差分：用 React hook 运行时/SSR 挂载客户端组件，复现 repro-sandbox-stale-after-refresh.ts（exit 1 = 复现）；同事实 engine 输出为 oracle

## 症状

QuoteSandboxPanel 的 baseDraft 用 useMemo(..., [quote?.quoteId]) 缓存，draft 的 useState 初值来自它，且只在 quoteId 改变时 setDraft(draftFromQuote(quote))。快照刷新时同一 quoteId 的 inputs 已变（880 万 → 900 万），baseInput 用于 Base 列和 evaluateQuoteSandbox 的 base，但 draft 仍是 880；validation 通过（无 dirty）、无 stale 标记，sim 列是按旧 880 万算出的「已修改」结果，sessionAction 按钮仍可点，buildQuoteHandoffPrompt 会把这份旧草稿数字写进会话。

预期：刷新后沙盒应与当前快照一致：同 quoteId 的 inputs 变化时应重建草稿（或在发现被外部改动时显式标 stale 并停止据旧草稿推演/带入会话）。现在的混合状态静默给出错误推演。

## 分诊与授权

- 严重级：P1 — 快照刷新后同一 quoteId 的输入变了，沙盒仍用旧草稿却把新 Base 当基准，静默产出混合的「已修改」推演并允许带入会话——显示/推演/会话草稿与当前数据不一致。
- 表面 / 边界：客户端面板 / 首页三问交互状态 / ③ 行为（React 组件/状态机脚本）
- DSH 不变量：不适用（本轮是 UI 状态与渲染投影）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-sandbox-stale-after-refresh.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/operations/OPERATIONS.md#首页三问 — 页面直接向当前 DSH Host 请求 /deals-butler/snapshot…读取真实数据；刷新按钮重新读取当前快照
- docs/design/DATA-CONTRACT.md#m5-报价算账 — 报价的底线/目标价/真实毛利按当前输入与规则计算；沙盒推演必须与同一输入等价
- docs/design/ARCHITECTURE.md#同一事实一个-owner — 同一事实只由一个 engine helper 推导；UI 只读它的结果或调用同一个 helper，不重新造第二个循环

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/client/sandbox-view.ts:154-166 — baseDraft 的 memo 依赖只有 quote?.quoteId；重置 draft 的 effect 也只比较 quoteId，忽略 quote.inputs 变化
- packages/dsh-deals-butler/src/client/sandbox-view.ts:168-211 — evaluateQuoteSandbox 用新 baseInput + 旧 validation.patch，于是 sim=旧草稿，界面显示像用户所做修改
- packages/dsh-deals-butler/src/client/index.ts:976-1005 — 刷新成功直接 setState 新 payload，不会卸载 QuoteSandboxPanel（同一 key/位置），状态因此保留

自证伪：
- 用 hook 运行时挂载同一 QuoteSandboxPanel，只更新 quote prop（同 quoteId），看到了 props.value 仍是 880，且 dirty/stale 都 false；说明不是 SSR 缓存页码。
- 刷新前后 quoteId 相同、输入金额改了；确认不是「用户自己编辑」：我们没有任何 onChange 调用，只是 setProps 新 quote。
- 确认初始加载时正常：未刷新的首屏 value=880（与 quote 一致），没有 dirty。只要同 id 的 inputs 变了就复现。
- 确认不是已归档 BUG-009（空态刷新失败静默）或 BUG-011（缺报价表）的重复；本条是刷新成功后仍显示旧草稿。

未验证边界：未在真实 harness 里改写 报价单.csv 后点刷新（需要真实数据目录写入，留给 lead 复核）；SSR/hook 复现已覆盖同一组 props 变化路径。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同与同一事实 owner 修该状态/投影（例如复用 engine 输入边界或同一 evidence 源），并用状态机回归覆盖刷新、同 id 输入变化、往返编辑等相邻情形。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接与负控不回归；补永久守卫（见修法）。

## 复现文件

- [repro-sandbox-stale-after-refresh.ts](../../../tests/repro/BUG-060/repro-sandbox-stale-after-refresh.ts)
- [harness.ts](../../../tests/repro/BUG-060/harness.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（先 build client，再红→绿复跑；全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "tests/client/hunt-client-fixes.client.test.ts",
    "tests/helpers/client-hooks.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-060\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-060"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-060\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/hunt-client-fixes.client.test.ts"
  }
}
```
