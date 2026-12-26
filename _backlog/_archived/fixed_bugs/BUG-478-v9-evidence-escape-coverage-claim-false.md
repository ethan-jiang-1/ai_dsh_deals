---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-478：V9 证据称 page-smoke 覆盖 2 步 Escape 焦点恢复，实际 0 个键盘 Escape 断言

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

grep Escape page-smoke → 0；v2-page-e2e:422-437 只 dispatch 一次 Escape，无第二次关闭断言

## 症状

V9 收口证据把「2 步 Escape 焦点恢复」归给 `probes/browser/page-smoke.ts`（V9 issue:184；VERIFICATION.md:5），但 `grep -n "Escape" probes/browser/page-smoke.ts` 只命中 HTML 转义，**0 个键盘 Escape 断言**。实际覆盖在 `v2-page-e2e.ts:391-437`，且只 dispatch **一次** Escape 断言回到 brief 并焦点回 trigger（`origStillOpen=false`, `activeId===triggerCheck`），没有第二次 Escape 关闭 DealBriefDrawer 的断言——「2 步」声明超过实际断言。

## 复现

```sh
grep -n "Escape" probes/browser/page-smoke.ts | wc -l   # → 0 个键盘 Escape
sed -n 422,437p probes/browser/v2-page-e2e.ts            # 只一次 dispatch
```

## 预期合同及出处

V9 AC-3:70（单层抽屉/焦点）与 issue:184 的 verification 证据必须指向真实执行的阻断断言；不得把未断言的步骤写作覆盖。

## 根因（已证）

归档证据按设计描述填，未核对探针实际断言行；AC 对「2 步」的表述超过实际断言。

## 去重

无活跃卡。


## 修法

page-smoke 增加 CDP Input.dispatchKeyEvent 两次 Escape 断言（第一次原文→brief 焦点到 dbt-v8-ev-trigger-OPP-1101；第二次关 drawer 焦点到 dbt-v8-deal-btn-OPP-1101）；v2-page-e2e 补第二次 Escape+焦点断言并重开 drawer 续跑。

## 牵出的失败类

同机制再次发生｜mistakeClass: doc-and-map-drift｜处置：L1 类修——证据声明的 2 步 Escape 变成 page-smoke/v2 可执行真实断言。

## 修复判据

page-smoke 与 v2-page-e2e 全绿；page-smoke 里 Input.dispatchKeyEvent 出现 4 次（2 次 Escape 的 down/up），two-step focus 断言通过。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：page-smoke PASS（exit 0，新增 two-step Escape 焦点断言）与 node probes/browser/v2-page-e2e.ts 4 suite PASS（exit 0）。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/browser/page-smoke.ts",
    "probes/browser/v2-page-e2e.ts"
  ],
  "red": {
    "command": "grep -q 'Input.dispatchKeyEvent' probes/browser/page-smoke.ts",
    "exit": 1,
    "output": "exit 1：旧 page-smoke 无 Input.dispatchKeyEvent / 0 个键盘 Escape 断言（grep Escape 0）"
  },
  "green": {
    "command": "node probes/browser/page-smoke.ts",
    "exit": 0
  },
  "guard": {
    "path": "probes/browser/page-smoke.ts"
  },
  "mistakeClass": "doc-and-map-drift",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 V9 证据里写的「page-smoke 覆盖 2 步 Escape 焦点恢复」已有阻断断言；实测 page-smoke 0 个键盘 Escape、v2 只 dispatch 一次，已补真实的两次 Escape + 焦点断言。"
}
```
