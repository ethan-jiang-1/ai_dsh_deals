---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-479：V9 证据称 390px 移动底部导航有探针覆盖，probes 0 命中

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

grep mobile-bottom-nav probes → 0；仅 client 单测断言桌面隐藏，无窄屏 DOM 渲染/可点断言

## 症状

V9 issue:118 称更新 `page-smoke.ts/v2-page-e2e.ts` 覆盖「390px 移动底部导航」，但 `grep -rn "deals-mobile-bottom-nav|mobile-bottom|mobileNav" probes` → **0 命中**。仅有 `tests/client/navigation-desk-and-rightbar.client.test.ts:410` 断言 CSS 在桌面隐藏 `.dbt-mobile-bottom-nav`，无任何断言检查窄屏 DOM 真渲染/可点；390 探针只测 scrollWidth 溢出。V9 Note:49 还概括「浏览器探针已覆盖全部 4 项交互契约变更」。实现本身在 index.ts:1158 有 `data-testid="deals-mobile-bottom-nav"`。

## 复现

```sh
grep -rn "mobile-bottom\|mobileNav" probes | wc -l   # → 0
grep -rn "deals-mobile-bottom-nav" probes/browser   # 无输出
```

## 预期合同及出处

V9 AC-3/AC-5 与 issue:118 的证人声明：390px 移动底部导航应有真实探针覆盖，而不是只有 CSS 隐藏断言。

## 根因（已证）

`probes/browser/*` 未含 mobile bottom nav 断言；issue/Note 把设计意图当作已有覆盖。

## 去重

无活跃卡。


## 修法

page-smoke 与 v2-page-e2e 的 390 断言新增：`deals-mobile-bottom-nav` 存在、display 非 none、3 个按钮 elementFromPoint 命中；v2 还点资料与规程→ConfigHub→眼前生意→back to deal board。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——移动底部导航在真 390px 页面有可命中的行为断言，不再只有 CSS 单测。

## 修复判据

390px 下 nav 渲染 3 按钮且 hitTestAll=true、bottom 在视口内；点手机底栏能进 ConfigHub 再回 board；page-smoke/v2 均 PASS。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：v2-page-e2e 四 suite PASS（涵盖 390 mobile nav DOM 渲染/命中/进 ConfigHub 返回）与 page-smoke PASS（同断言）。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/browser/page-smoke.ts",
    "probes/browser/v2-page-e2e.ts"
  ],
  "red": {
    "command": "grep -q 'deals-mobile-bottom-nav' probes/browser/page-smoke.ts",
    "exit": 1,
    "output": "exit 1：旧 page-smoke 没有 deals-mobile-bottom-nav 断言（grep mobile-bottom 0 命中）"
  },
  "green": {
    "command": "node probes/browser/v2-page-e2e.ts",
    "exit": 0
  },
  "guard": {
    "path": "probes/browser/v2-page-e2e.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 V9 证据称 390px 移动底部导航已有探针覆盖即可；实测 probes 0 命中，只有 CSS 隐藏单测，已补真实 DOM 渲染/命中/点击导航断言。"
}
```
