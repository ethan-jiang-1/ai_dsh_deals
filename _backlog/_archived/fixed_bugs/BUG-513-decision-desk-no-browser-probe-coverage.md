---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-513：V9 决策研判利润桥/三条路径无任何 browser/E2E 探针覆盖（grep 0）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

grep 决策研判/desk-profit-bridge/deskThreePaths probes/browser probes/e2e → 0；已实有 Path C 不达线缺陷

## 症状

V9 的 `决策研判` 利润桥/三条达线路径没有任何 browser/E2E 探针：`grep -rn "决策研判|desk-profit-bridge|deskThreePaths|desk-three-paths" probes/browser probes/e2e` → 0 命中。只有 client SSR 单测与一次手测 screenshot；V9 issue 的 AC-6 证据写「实机 11a/11b 截图」，不是可重跑断言。该实现已实际有 BUG-483（Path C 不达线）等缺陷，说明覆盖是真空的。

## 复现

```sh
grep -rn "决策研判\|desk-profit-bridge\|deskThreePaths\|desk-three-paths" probes/browser probes/e2e   # 0 hits
```

## 预期合同及出处

V9 AC-6:73（决策研判真 BigInt 利润桥 + 三条达线路径 + 自动收右栏）与 probe 覆盖要求；probes/e2e charter 16 条中仅 US-V8-13 文本提到决策研判（点逾期提醒），无利润桥断言。

## 根因（已证）

V9 只改了 client 单测/实机截图，未落 browser/e2e 断言（`probes/e2e/charters.ts` 里无对应场景）。

## 去重

无同题。


## 修法

US-V8-13 新增 step：点「决策研判」tab → 等 `deals-session-desk` → 断言 `desk-profit-bridge` 5 行含 8.86%、`desk-three-paths` 3 张且 is-ok×3/is-fail×0；配套把 Path C 改为自适应搜索合法条款组合达线（BUG-483），并修 seeder list 读 `.values` / 新会话选择 / projection 轮询。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——决策研判利润桥+三条达线路径由真实 E2E step 断言，不是 evidence 文字。

## 修复判据

US-V8-13 PASS：step decision-desk-profit-bridge-and-three-paths 的 bridgeRows=5、bridgeHas886=true、paths=3、reachFloor=3、belowFloor=0；seeding 的 matterAnchor=BJ-2026-1201、auditEntries≥1。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：US-V8-13 PASS（3 steps, 73 reqs, 8753ms）；--scenario all --inspector 亦 PASS。另单测 BUG-483 转正后 client e2e-hunt-known-bugs 4 knownBug + 1 普通 test 全 pass。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/runner.ts",
    "probes/e2e/charters.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "tests/client/e2e-hunt-known-bugs.client.test.ts",
    "probes/e2e/seeder.ts"
  ],
  "red": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-13 --out /tmp/deals-w1-e2e6",
    "exit": 1,
    "output": "新 step 首跑 FAIL：reachFloor=2, belowFloor=1 — paths[\"方案 C · 仅改条款 (35% / 2年 / 90天) ... 11.27%\"] 仍低于底线（BUG-483），并曾因 seeder .values / 会话选择失败"
  },
  "green": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-13 --out /tmp/deals-w1-e2e7",
    "exit": 0
  },
  "guard": {
    "path": "probes/e2e/runner.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 V9 的决策研判利润桥/三条路径已有 client 单测+截图就算覆盖；实测 browser/e2e 0 探针，已加 US-V8-13 真实页面断言并修 Path C 达线（BUG-483）。"
}
```
