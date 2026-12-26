---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-474：US-V8-02 Story Charter 仍固化 V9 已废止的双抽屉/双 Escape，复跑必红

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

对照 V9 单层抽屉决定并复跑 US-V8-02：第 3 步等旧 .dbt-workbench-dock / .dbt-drawer 15s 超时

## 症状

US-V8-02 的 Story Charter 仍固化 V9 已废止的「双抽屉 + 两次 Escape」旧合同：charter 写「EvidenceDrawer 浮于 DealBriefDrawer 之上」「连续按两次 Escape」（charters.ts:156-159），runner 仍在旧流程等 `.dbt-workbench-dock, .dbt-drawer`（runner.ts:321-354）。V9 已改为 DealBriefDrawer 内嵌 `v8-drawer-original-view`（单层），现在抽屉根 class 是 `.dbt-v8-drawer` → 15 秒超时。复跑第 3 步 `evidence-hittest-and-escape-stack` 必红。

## 复现

```sh
node probes/e2e/runner.ts --scenario US-V8-02
# ✗ US-V8-02: FAIL (waitFor: selector .dbt-workbench-dock, .dbt-drawer did not become ready within 15000ms)
cat runtime/e2e-runs/20261227-005210-us-v8-02/report.md   # Status: FAILED
```

## 预期合同及出处

V9 issue:24、AC-3:70 明确「单层抽屉内钻原文，取代双抽屉硬叠」；V9 只更新了 `probes/browser/{page-smoke,v2-page-e2e}.ts`（page-smoke:518-545 已断言 inline view / 无 stacked dock）。charter/runner 必须随 V9 刷新到单层内钻 + Esc 返回 brief 的语义。

## 根因（已证）

V9 未同步 `probes/e2e/{charters,runner}.ts`（charters.ts mtime 12:19，V9 commit 19:08；`git diff 961af43~1 961af43 -- probes/e2e` 为空）；`e2e:charters` 只做 schema 校验（runner.ts:1515-1525），门禁看不见。

## 去重

无活跃卡；归档 BUG-424/425 是旧 V8 抽屉修复，非同因。


## 修法

按 V9 单层抽屉改 US-V8-02 charter 与 runner：点 v8-open-evidence-btn 原地进入 `v8-drawer-original-view`、hit-test 同层、Esc #1 回 brief 且焦点回原文入口、Esc #2 关 DealBriefDrawer；移除旧 .dbt-workbench-dock/.dbt-drawer 断言。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——charter 与 runner 的文案、选择器与业务 oracle 一起重切到 V9 合同，不局部补 selectors。

## 修复判据

US-V8-02 复跑 PASS；断言单层原文视图、无旧双层节点、两次 Escape 后 original→brief→关闭，焦点回到原文入口；截图 03-evidence-on-top。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：US-V8-02 复跑 PASS（3 steps, 60 reqs, 7542ms）；US-V8-02 在 --scenario all --inspector 再次 PASS。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/charters.ts",
    "probes/e2e/runner.ts"
  ],
  "red": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-02 --out /tmp/deals-w1-red-02",
    "exit": 1,
    "output": "旧 charter 复跑 FAIL：waitFor: selector .dbt-workbench-dock, .dbt-drawer did not become ready within 15000ms（猎人轮 20261227-005210-us-v8-02 report Status FAILED）"
  },
  "green": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-02 --out /tmp/deals-w1-e2e8",
    "exit": 0
  },
  "guard": {
    "path": "probes/e2e/runner.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 V9 改界面后旧 Story Charter 仍代表现行 UI；实测 US-V8-02 仍按已废止的双抽屉/两次 Escape 必 15s 超时，已把 charter+runner 重切为 V9 单层原文视图语义。"
}
```
