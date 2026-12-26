---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-477：US-V8-12 仍向 V9 百分数输入框填 1200（应为 12），潜伏漂移必红

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

runner.ts:865 填 1200 且断言 floor 1200；parseThresholdInputDisplay(1200) 返回 null，V9 AC-4 要求 12%→1200

## 症状

US-V8-12 的 runner 仍把 `1200` 填进 V9 已改为百分数（%）的 01-fixed-delivery floorMarginBps 输入框（runner.ts:865），并断言 `floorMarginBps === 1200`（:875）；按 V9 合同输入显示值应为 `12`（12% → 1200 bps），而 `parseThresholdInputDisplay('1200', {unit:'bps'})` → null（校验失败），单测 `tests/client/deal-drawer-and-config-hub.client.test.ts:235-243` 明确断言 1200 会触发错误。修掉「v8-open-studio-btn」后这条仍必红（潜伏漂移）。

## 复现

```sh
node -e "import('./packages/dsh-deals-butler/src/client/archetype-hub-view.ts').then(m=>{const r={min:0,max:10000,unit:'bps'}; console.log(m.parseThresholdInputDisplay('12',r), m.parseThresholdInputDisplay('1200',r))})"
# → 1200 与 null
sed -n 865,876p probes/e2e/runner.ts
```

## 预期合同及出处

V9 AC-4（issue:71）「Tab 3 百分数 `%` 输入（`12`/`18`）」；`parsePercentInputToBps` 的合同。

## 根因（已证）

`probes/e2e/runner.ts:865,875` 未随 V9 的 bps→% 输入单位切换更新。

## 去重

无活跃卡。


## 修法

US-V8-12 的 floorMarginBps 输入从 "1200" 改为 "12"（读回校验 enteredFloor==="12"），保存后仍要求 snapshot floorMarginBps===1200；步骤标题与 charter 文案同步为百分数输入。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——runner 输入与 V9 AC 的 % 输入合同对齐并读回断言。

## 修复判据

US-V8-12 填 12 读回 12，保存后 snapshot floorMarginBps=1200，PASS；填 1200 的旧代码不再存在。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：US-V8-12 PASS（3 steps, 63 reqs, 4949ms）；entered=12%，persistedFloorAfterReload=1200。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/runner.ts",
    "probes/e2e/charters.ts"
  ],
  "red": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-12 --out /tmp/deals-w1-red-12",
    "exit": 1,
    "output": "旧 runner 在解除 v8-open-studio-btn 漂移后仍向 % 输入框填 1200 → parseThresholdInputDisplay(\"1200\") 返回 null，保存断言必红"
  },
  "green": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-12 --out /tmp/deals-w1-e2e10",
    "exit": 0
  },
  "guard": {
    "path": "probes/e2e/runner.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 V9 改 % 输入后 runner 仍可填 1200；实测 parseThresholdInputDisplay 对 1200 返回 null，真正有效的是填 12（1200 bps），已改输入与读回断言。"
}
```
