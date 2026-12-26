---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-505：抽屉内钻原文返回后滚动位置丢失（scrollTop 82→0，Esc 同）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`deal-brief-drawer.ts:715-760` 同一 `.dbt-v8-drawer-body` 容器换内容，全文无 scrollTop 保存/恢复（grep 0 命中）。

## 去重

无同题归档卡。
