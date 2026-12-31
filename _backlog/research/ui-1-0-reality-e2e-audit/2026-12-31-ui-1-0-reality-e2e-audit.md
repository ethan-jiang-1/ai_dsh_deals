---
topic: ui-1-0-reality-e2e-audit
intent: 记录 Minke UI/UX 1.0 (V12) 落地后真实 harness 逐页走查的现场证据、问题台账、根因归类与系统化修复建议；只报不修。
---

# 现场记录（进行中）

> 状态：调研中 ｜ 2026-12-31

## 0. 走查设定

- 启动方式：`pnpm harness setup` → 后台 `pnpm start`（隔离 `runtime/harness-home/`，profile `business-butler`）。
- 数据：仓库内 `deals-workspace/生意管家` demo 快照（`pnpm start` 默认）。
- 真 Harness URL 与 token 不写入仓库（token 属凭据，日志脱敏）。

（逐页记录随后补入。）
