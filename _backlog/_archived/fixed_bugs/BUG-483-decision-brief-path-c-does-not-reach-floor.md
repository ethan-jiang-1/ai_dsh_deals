---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-483：决策研判称三条达线路径，但主演示单 Path C 仍低于底线（1127<1200）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-path-c：price 1800✓ / effort 1287✓ / terms 1127✗ reachesFloor=false，标题仍写三条达线谈判路径对比

## 症状

「三条达线谈判路径对比」在主演示单（quoteId BJ-2026-1201，floor 1200bps）实际只有 2 条达线：Path price 1800 ✓、Path effort 1287 ✓、Path terms 1127 ✗（verdict 不能接、reachesFloor false，badge「仍低于底线」）。Path C 只把条款改善到「首付≥35%、质保≤2y、垫资≤90d」（cockpit-seams.ts:951-956），选不出能到 floor 的条款组合；标题仍写「三条达线谈判路径对比」。

## 复现

```sh
node /tmp/deals-hunt-client-ui/probe-path-c.mts   # paths 的 reachesFloor: price true, effort true, terms false; marginBps 1127 < 1200
```

## 预期合同及出处

V9 issue:20/AC-6:73「三条达线谈判路径对比」；「方案 C · 仅改条款」应选能达线的条款组合，或不要宣称三条都达线。不得展示一条明明未达线的「达线路径」。

## 根因（已证）

`cockpit-seams.ts:951-956` Path C 只做固定 35%/2y/90d 改善，`:974` reachesFloor；`session-desk-view.ts:742` 标题。

## 去重

无同题归档卡。


## 修法

`cockpit-seams.ts` 在固定条款组合未达 floor 时枚举 adv/warranty/funding 合法组合，按让步分排序、逐项 evaluate 并在首个达线处 break（W1 审查后又把全量 168 次改成排序早停）。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-ui-control-and-rendering｜处置：L1 类修——「达线路径」由真实 floor 比较决定，不再用固定常数假设达线。

## 修复判据

主演示单 Path C reachesFloor=true，三条路径都 reachesFloor；terms margin ≥ 1200 bps；全量候选早停不拖慢决策研判。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：483 普通 test 通过（pathC.reachesFloor=true）；W1 独立审查记录见 bug-sweep 计划；W4 client 套件 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "tests/client/e2e-hunt-known-bugs.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 1,
    "output": "旧 Path C terms margin 1127 < floor 1200，reachesFloor=false，但标题仍写「三条达线谈判路径对比」"
  },
  "green": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/e2e-hunt-known-bugs.client.test.ts"
  },
  "mistakeClass": "client-ui-control-and-rendering",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设固定 35%/2y/90d 条款改善足以让 Path C 达线；实测主演示单 1127<1200 bps 且标题仍称三条达线，已按 least-concession 搜索能到 floor 的条款组合。"
}
```
