---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-476：US-V8-06 仍等 config-hub-return-btn，但 V9 只在从会话进入时才渲染

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

复跑 US-V8-06 第 1 步等 config-hub-return-btn 15s 超时；config-hub-view.ts:73 条件 previousPanelId===null

## 症状

US-V8-06 的 runner 从 drawer 跳入后台规程工作室后仍点 `config-hub-return-btn`；V9 该按钮只在从会话进入（`conn.previousPanelId === null`）时渲染（config-hub-view.ts:73），从抽屉进入时 previousPanelId !== null → 按钮不存在。实跑第 1 步 15 秒超时 `config-hub-return-btn did not become ready`。V9 Note:27 明确此行为。

## 复现

```sh
node probes/e2e/runner.ts --scenario US-V8-06
# ✗ US-V8-06: FAIL (waitFor: selector [data-testid="config-hub-return-btn"] did not become ready within 15000ms)
sed -n 70,80p packages/dsh-deals-butler/src/client/config-hub-view.ts
```

（从 drawer 进入后的返回路径是左栏单锚点，不是该按钮。）

## 预期合同及出处

V9 单锚点导航 + config-hub-view.ts:72-78 条件渲染；runner 应走 V9 返回路径/断言。

## 根因（已证）

runner:520 仍把 `config-hub-return-btn` 当必经返回入口；V9 只改了实现与单测，未改 runner。

## 去重

无活跃卡。


## 修法

US-V8-06 断言 config-hub-return-btn 不出现（从 drawer 进入），用 `returnToDealsPanel` 找 sidebar 的 眼前生意/Deals 入口返回并等待 ConfigHub 消失；继续检查 stale drawer=false 与 CSRF 403。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——按 V9 单锚点导航的真实返回路径重写返回断言。

## 修复判据

US-V8-06 PASS：returnButtonPresent=false、returnedViaSidebar=true、staleDrawer=false、csrfStatus=403；US-V8-06-shared 仍 PASS。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：US-V8-06 PASS（1 step, 62 reqs, 4543ms）且 US-V8-06-shared PASS；--scenario all --inspector 中同 PASS。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/runner.ts",
    "probes/e2e/charters.ts"
  ],
  "red": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-06 --out /tmp/deals-w1-red-06",
    "exit": 1,
    "output": "旧 runner FAIL：waitFor: selector [data-testid=\"config-hub-return-btn\"] did not become ready within 15000ms（猎人轮 20261227-005253-us-v8-06 report）"
  },
  "green": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-06 --out /tmp/deals-w1-e2e9",
    "exit": 0
  },
  "guard": {
    "path": "probes/e2e/runner.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设从抽屉进 ConfigHub 后 config-hub-return-btn 一定在；实测 V9 只在 previousPanelId=null 时渲染，已改为断言按钮不在并用左栏「眼前生意」单锚点返回。"
}
```
