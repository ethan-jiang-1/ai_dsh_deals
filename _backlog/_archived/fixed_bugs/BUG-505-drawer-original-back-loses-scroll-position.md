---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-505：抽屉内钻原文返回后滚动位置丢失（scrollTop 82→0，Esc 同）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

1440×700 真 Chrome：OPP-1101 滚到 open-evidence scrollTop 82 → 原文 → 返回 brief 后 scrollTop 0

## 症状

抽屉内钻原文返回后滚动位置丢失：1440×700 → 打开 OPP-1101 → 滚到看完整原文（scrollTop 82）→ 点进 `v8-drawer-original-view` → 点 `v8-drawer-back-brief`（或按 Esc）→ 回到 brief 时 `.dbt-v8-drawer-body` scrollTop=0（scrollHeight 787 / clientHeight 622）。Esc 路径同为 82 → 0。长抽屉用户回到顶部得重滚。

## 复现

```sh
node probes/e2e/runner.ts ...   # 真实 harness + Chrome 手工脚本
# /tmp/deals-hunt-e2e-browser/runs/manual-zh-20261226170050/findings.json
# scroll-restore-700: before 82 → afterBack.scrollTop 0
# scroll-restore-esc-700: beforeEsc 82 → afterEsc.scrollTop 0
```

## 预期合同及出处

单层抽屉内钻应保持上下文（V9 AC-3 / 可用性）：返回 brief 时回到进入前的滚动位置。

## 根因（已证）

`deal-brief-drawer.ts:715-760` 同一 `.dbt-v8-drawer-body` 容器换内容，全文无 scrollTop 保存/恢复（grep 0 命中）。

## 去重

无同题归档卡。


## 修法

`deal-brief-drawer.ts` 在进入原文视图前把 bodyRef.scrollTop 存入 briefScrollRef；originalEvId 回 null 的 effect 把 bodyRef.scrollTop 设回 briefScrollRef；ref 同时挂到 original/brief 两个 body。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-ui-control-and-rendering｜处置：L1 类修——单层抽屉视图切换保持同一 body 滚动上下文。

## 修复判据

1440×700 打开 OPP-1101 滚到 82 → 进原文 → 点返回或 Esc → brief scrollTop=82（不是 0）。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：新增 ref/effect 回归通过；真 Chrome 复核 before 82 afterBack 82，Esc 82；W4 client 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-02 --out /tmp/deals-hunt-e2e-browser/runs/manual-zh",
    "exit": 1,
    "output": "旧 scroll-restore-700: before 82 → afterBack scrollTop 0；scroll-restore-esc-700: beforeEsc 82 → afterEsc 0"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "client-ui-control-and-rendering",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设原文视图返回 brief 不用保存滚动位置；实测 scrollTop 82→0（按钮和 Esc 都是），已记录 brief 的 scrollTop 并在返回时恢复。"
}
```
