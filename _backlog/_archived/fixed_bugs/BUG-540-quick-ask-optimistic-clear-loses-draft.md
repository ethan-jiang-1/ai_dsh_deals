---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-540：快捷追问/抽屉内追问在异步 launch 结果前清空草稿，失败即丢整句（Day0 之外的 optimistic-clear 残留）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

授权：用户明确要求修复；只改本缺陷相关 client 和测试。

## 抓法

只读审计 session-fusion.ts:1298-1306 与 deal-brief-drawer.ts:605-617 先清后发；repro 提交立刻空、失败后仍空

## 症状

快捷追问 / 抽屉内追问在异步 launch 结果前就清空草稿，失败即丢用户整句（只有错误 banner，文本不可恢复）：

- HomeQuickAskBar（uncontrolled）输入「客户压价到800万怎么办」→ 点提交（onLaunchPrompt 返回 pending promise）→ 输入框立刻 `""`；resolve `{ok:false, code:'WORKSPACE_MISMATCH'}` 后仍 `""`。
- DealBriefDrawer 的 `v8-inline-ask` 输入「帮我看下账期」→ Enter → 立刻 `""`；失败后仍 `""`。

任何 launch 失败（WORKSPACE_MISMATCH / WORKSPACE_CREATE_FAILED / UI_WORKSPACE_UNAVAILABLE / promise reject）都会丢掉用户唯一一份整句。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test /tmp/deals-hunt2-client/repro.test.ts   # F2 / F2b fail
# [F2a] input value right after submit (before result)= ""
# [F2a] input value after failed launch= ""
# [F2b] input value right after Enter= ""
# [F2b] input value after failed launch= ""
```

## 预期合同及出处

BUG-436 预期合同「任何提交失败不得静默清空用户草稿」；BUG-219 把快捷追问草稿认定为用户数据（切页不丢）；OPERATIONS.md:45 快捷追问条是正式入口；ARCHITECTURE.md:161「预填草稿，不自动发送」。

## 根因定位

`session-fusion.ts:1298-1306` HomeQuickAskBar submit：先 `setText('')` 再 `void onLaunchPrompt(...)`；`deal-brief-drawer.ts:605-617` submitFreeAsk：先 `setAskDraft('')` 再 `onLaunchPrompt(...)`。父层 `index.ts` handleLaunchPrompt 返回 Promise，两调用方都丢弃返回值。Day0ColdStart.submit 则是 await 结果。

## 去重

已修 BUG-219（切页卸载丢稿）与 BUG-436（Day0ColdStart 失败保留）都没覆盖 quick-ask / inline-ask 的失败路径；无活跃卡。

## 修复判据

- 两组件各加 hookRuntime 用例：pending → 值保持；{ok:false} → 值保持；ok:true → 清空；
- submit 等待结果，仅在成功启动或明确成功转交暂存时清空；onLaunchPrompt reject 也不丢。
- 在途编辑（含改回相同文本）不丢；重入不重复发起；切单后旧单响应不得清新单。

## 根因

两个入口都假定提交动作等于提交成功，提早消耗草稿；缺少将提交结果、草稿修订及业务对象归属绑定的事务。

## 牵出的失败类

异步操作期间的用户草稿丢失和重入；已修 BUG-324、BUG-436 是邻接先例，不能只在每个调用点继续补无条件清空。

## 修法

引入 HomeView 级共享草稿提交事务，以数据目录及入口/单据划分作用域：同一作用域同时至多一笔提交，草稿可编辑；仅当成功启动或明确转交暂存、且修订与令牌未变时清除原草稿。切单、关闭抽屉和切换子视图不会丢失在途事务；失败或异常保留草稿。HomeView 整体卸载及页面刷新后的持久性不在本次保证范围内。

去向：none

## 修复落地

熔断前提证伪：`node --test tests/client/ask-draft-lifecycle.client.test.ts` 修复前退出 1；两个入口的 pending 草稿均为空、编辑后重入调用两次。对共享假设采用 L1 事务 owner，而不是分别追加两个局部 `await`。

审查：通过 — review-draft，2026-12-27；多轮实测发现路由重复暂存、切单/关抽屉丢稿及首页切视图重入，均补红后修复，最终复审 35/35 通过。尚未运行全仓 build/check 和真实 DSH 页面验证。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/ask-draft-lifecycle.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/ask-draft-lifecycle.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/ask-draft-lifecycle.client.test.ts",
    "exit": 1,
    "output": "4 failing: both entries lose pending drafts and start a second launch"
  },
  "green": {
    "command": "node --test tests/client/ask-draft-lifecycle.client.test.ts",
    "exit": 0,
    "output": "原红测复跑通过；另与 session-state-guards.client.test.ts 联跑 35 项通过"
  },
  "guard": { "path": "tests/client/ask-draft-lifecycle.client.test.ts" },
  "mistakeClass": "client-state-race-and-stale-write",
  "leverageLayer": "L1",
  "premiseFalsified": "提交动作发生即草稿可丢弃的前提被 pending 失败及编辑后重入红测证伪；提交令牌绑定作用域和草稿修订。"
}
```
