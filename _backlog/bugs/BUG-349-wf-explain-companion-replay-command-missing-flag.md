---
status: 排查中
severity: P2
opened: 2026-12-25
source: toolchain
---

# BUG-349：wf:explain --companion 打印的复跑命令不带 --companion，照抄即 Unknown v2 workflow

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane H：node tools/workflow-cli.ts explain wf-companion-... --companion ... 后照抄打印的 dry-run 命令，exit 1 Unknown v2 workflow

## 症状

`wf:explain --companion` 打印的「复跑命令」不带 `--companion`：`tools/workflow-cli.ts:383-388` 固定输出 `pnpm wf:check` / `pnpm wf:dry-run ${wf.id}`，不根据本次是否用 `--companion` 追加 flag。照抄 `node tools/workflow-cli.ts dry-run wf-companion-med-compliance-audit` → `Unknown v2 workflow ... Available: <6 个>`、exit 1。

## 分诊与授权

- 严重级：P2 — 只影响 companion 工作流的一屏输出中两行命令，不影响 6 条内置 v2。
- 表面 / 边界：`tools/workflow-cli.ts` explain 的输出 / ② 行为（CLI）
- DSH 不变量：文档/命令可复制可执行
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node tools/workflow-cli.ts explain wf-companion-med-compliance-audit --companion packages/dsh-deals-companion-template/archetypes | tail -4`，然后照抄打印的 dry-run 命令：

```text
## Verify & Dry-Run Commands
- pnpm wf:check
- pnpm wf:dry-run wf-companion-med-compliance-audit
node tools/workflow-cli.ts dry-run wf-companion-med-compliance-audit -> Unknown v2 workflow; exit 1
```

边界：`workflow-cli.ts:383-388`；契约 `OPERATIONS.md:111`「一屏打印…复跑命令」，`:7-10` explain/dry-run 都支持 `--companion`。

## 根因（假设 → 已证）

explain 输出模板固定，不从 argv 的 companion 参数生成复跑命令。

## 牵出的失败类

CLI 输出的复跑命令漏当前作用域参数（non-replayable command）｜处置：本轮仅建卡。
