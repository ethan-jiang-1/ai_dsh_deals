---
status: 排查中
severity: P1
opened: 2026-12-25
source: gate
---

# BUG-422：archetype-blueprints 的两处 <50ms 墙钟断言在宿主高负载下随机假红：基线 90.8ms、收口 50.39/75.1ms

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮收口实测：pnpm check 首跑 solvePrice 90.8ms 假红；pnpm check:full 又中 sanitizeShortLabel 50.39ms 与 solvePrice 75.1ms；单跑通过

## 症状

`tests/engine/archetype-blueprints.contract.test.ts` 有两处墙钟断言 `< 50ms`，在宿主高负载（load avg ~65）下随机假红：基线 `pnpm check` 首跑 `solvePriceAtMarginBig with adjuster took 90.8ms (expected < 50ms)`（762/763）；收口 `pnpm check:full` 又出现 `sanitizeShortLabel took 50.39ms (expected < 50ms)` 与 `solvePriceAtMarginBig took 75.1ms`（761/763）。单跑该文件通过（4563ms）。两次 `pnpm check` 不是因逻辑失败，而是这两条时间断言 → 门禁随机红。

## 分诊与授权

- 严重级：P1 — gate 随机假红（本轮基线 + 收口各中一次），阻断 check/check:full 收口；不是产品逻辑错。
- 表面 / 边界：`tests/engine/archetype-blueprints.contract.test.ts:496,1170` 的墙钟断言 / ② 工具链/门禁
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：间歇 — 高负载时 `pnpm check` / `pnpm check:full` 输出：
```text
AssertionError: sanitizeShortLabel took 50.392125000000306ms (expected < 50ms)
AssertionError: solvePriceAtMarginBig with adjuster took 75.1ms (expected < 50ms)
health: tests 761/763 ... / budget 300.0s
```
边界：`tests/engine/archetype-blueprints.contract.test.ts:496`、`:1170`。单跑通过。

## 根因（假设 → 已证）

测试用绝对墙钟阈值 50ms 断言性能；并发/高负载下耗时翻倍 → 随机假红。应改相对基准或有足够 headroom/重试统计。

## 牵出的失败类

墙钟绝对阈值断言在共享负载下假红（wall-clock test flake）｜处置：本轮仅建卡。
