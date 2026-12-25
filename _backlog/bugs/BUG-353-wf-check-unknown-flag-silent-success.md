---
status: 排查中
severity: P2
opened: 2026-12-25
source: toolchain
---

# BUG-353：wf:check 未知 flag / --companion 缺值静默成功：--compnion 当 dataDir 仍 exit 0

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane H：运行 node tools/workflow-cli.ts check --compnion <dir> 与 check --companion，均 exit 0 且只打印 6 条、未加载 companion

## 症状

`wf:check` 对未知 flag 静默成功：`check --compnion <dir>` 被当成 dataDir，仍 exit 0（只 6 条、companion 没加载）；`check --companion`（缺值）也 exit 0。`parseCliArgs` 只认 `--companion`，其他都进 positional，不报未知参数。

## 分诊与授权

- 严重级：P2 — CLI 参数拼错时假绿（用户以为校验了 companion）。
- 表面 / 边界：`tools/workflow-cli.ts` parseCliArgs / ② 行为（CLI）
- DSH 不变量：fail-loud（未知 flag 应非 0）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node tools/workflow-cli.ts check --compnion <dir>` → exit 0（只 6 条）；`node tools/workflow-cli.ts check --companion` → exit 0。

## 根因（假设 → 已证）

`parseCliArgs` 只识别 `--companion`，其余参数一律当 positional dataDir；没有未知 flag 校验或缺少值的报错。

## 牵出的失败类

CLI argparse 不拒未知参数（silent unknown flag）｜处置：本轮仅建卡。
