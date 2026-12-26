---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-475：US-V8-11/12/14 仍点击 V9 独立壳已移除的 v8-open-studio-btn

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

复跑 US-V8-11/12：v8-open-studio-btn did not become ready；index.ts:1005 standalone 不渲染该按钮

## 症状

US-V8-11 / US-V8-12 / US-V8-14 的 runner 仍点击 V9 独立壳已删除的顶栏 `v8-open-studio-btn`：AC-5 要「桌面端首页顶栏 0 跨页导航按钮」，index.ts:1005 在 `shellMode === 'standalone'` 时不渲染该按钮（单测 navigation…:126 还反向断言 standalone 无它）。实际复跑 US-V8-11 第 3 步、US-V8-12 第 1 步均 15 秒超时「v8-open-studio-btn did not become ready」；US-V8-14 同引用（runner:1008）尚未跑但同样会等不到。

## 复现

```sh
node probes/e2e/runner.ts --scenario US-V8-12
# ✗ US-V8-12: FAIL (waitFor: selector [data-testid="v8-open-studio-btn"] did not become ready within 15000ms)
# runtime/e2e-runs/20261227-005344-us-v8-11/report.md: 第 3 步同因失败
grep -n 'v8-open-studio-btn' probes/e2e/runner.ts   # 761, 796, 1008
```

## 预期合同及出处

V9 AC-5（issue:72,112）：桌面端首页顶栏 0 跨页导航按钮，左栏左下为唯一「资料与规程」入口；runner 应经 V9 新入口进 ConfigHub。

## 根因（已证）

V9 改导航入口后 story runner 未迁移（`probes/e2e/runner.ts:761,796,1008` 仍 click 被删按钮）。

## 去重

无活跃卡；与 US-V8-02 同属 charter 未随 V9 刷新但症状面不同（AC-5 导航）。


## 修法

三个 standalone 场景改 `openConfigHubFromSidebar`：点 `deals-ledger-dock .dbt-ledger-dock-trigger` → ConfigHub → 对应 tab（Rules 需再点 config-hub-tab-rules）；shared 场景保留自己的 v8-open-studio-btn 路径。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——按 V9 单锚点导航收口唯一入口 helper，三个场景共用。

## 修复判据

US-V8-11/12/14 经 ledger dock 进入 ConfigHub 且全 PASS；grep 中 standalone 路径不再出现 v8-open-studio-btn（shared 场景例外保留）。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：US-V8-11 PASS（3 steps）、US-V8-12 PASS（3 steps）、US-V8-14 PASS（2 steps）；--scenario all --inspector 中三者亦 PASS。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/runner.ts"
  ],
  "red": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-12 --out /tmp/deals-w1-red-12",
    "exit": 1,
    "output": "旧 runner FAIL：waitFor: selector [data-testid=\"v8-open-studio-btn\"] did not become ready within 15000ms（US-V8-11/12 猎人轮 report 同因）"
  },
  "green": {
    "command": "node probes/e2e/runner.ts --scenario all --inspector --out /tmp/deals-w1-all",
    "exit": 0
  },
  "guard": {
    "path": "probes/e2e/runner.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 standalone V9 仍保留旧 topbar 的 v8-open-studio-btn；实测该按钮已删、仅 shared 模式保留，已把 US-V8-11/12/14 改走左栏 footer ledger dock 的单一入口。"
}
```
