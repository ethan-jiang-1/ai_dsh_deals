---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-512：US-V8-11 EN oracle 不 gate 已采集的 cjk 计数（studioCjkAll 漏出 ok，boardCjk 只 summary）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

runner.ts:777-788 ok 无 studioCjkAll；:733-738 只 summary boardCjkTokens；studio 实测有中文却判绿

## 症状

US-V8-11 的 EN 步骤 oracle 不把实测到的 `boardCjkTokens`/`studioCjkCount` 纳入 gate：`en-studio-and-configbay` 的 ok 只查 srcCjkAll.length===0 && bayCjkAll.length===0，**故意不含 studioCjkAll**；en 首屏 step 的 ok 只看 lang/isEn/hardcodedDisambig，`boardCjkTokens` 只在 summary。结果 studio 实有中文（Calculation assumptions，BUG 另报）时该步骤仍会 PASS。EN 零中文刚收口的「门」是空的。

## 复现

```sh
sed -n 777,788p probes/e2e/runner.ts   # ok: ... && srcCjkAll.length === 0 && bayCjkAll.length === 0（无 studioCjkAll）
sed -n 733,738p probes/e2e/runner.ts   # ok: lang/isEn/!hardcodedDisambig；boardCjkTokens 只 summary
```

## 预期合同及出处

US-V8-11 charter backend oracle「L0、抽屉、沙盒、ConfigHub 与 Day0ColdStart 均无未本地化的硬编码中文状态/引导/按钮」；V9 AC-7 EN 零中文。oracle 采集到中文计数却不 gate = 假绿。

## 根因（已证）

`probes/e2e/runner.ts:777-788` 的 ok 缺 studioCjkAll；`:733-738` 只 summary；另 390 移动底栏无 probes 覆盖（BUG-479）。

## 去重

无同题；与 BUG-478/479（证据声明不实）不同，这是 oracle 条件本身漏写。


## 修法

新增 `probes/e2e/oracles.ts` 的 cjkTokens/residualCjkTokens：掩掉 snapshot 中 CJK 业务字段再统计 UI 残留；en-l0-sweep 的 ok 纳入 residualCjk===0，en-studio-and-configbay 的 ok 纳入 studioCjkAll===0（三个 tab 全 gate）。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——EN oracle 使用统一纯函数统计并 gate 全部采集到的 CJK，业务数据允许中文但 UI 文字不放过。

## 修复判据

en-l0-sweep summary 显示 boardCjkTokens=25（业务数据）而 residualCjkCount=0；studioCjkCount=0 才 pass；单测证明掩码会遮业务数据但保留 UI 泄漏词。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：US-V8-11 PASS（3 steps）并显示 boardCjkTokens=25、residualCjkCount=0、studioCjkCount=0；US-V8-11-en-empty PASS；单测 17/17。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/runner.ts",
    "probes/e2e/oracles.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "旧 oracle ok 缺 studioCjkAll 且 boardCjkTokens 只在 summary；新 residualCjkTokens 测试之前不存在（exit1）"
  },
  "green": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-11 --out /tmp/deals-w1-e2e11",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设已采集的 CJK 计数（studioCjkAll、boardCjkTokens）可以不纳入 ok；实测计数存在却不 gate 让有中文仍 PASS，已把残留 CJK 统计（掩掉业务数据后）和 studioCjkAll 都纳入 ok。"
}
```
