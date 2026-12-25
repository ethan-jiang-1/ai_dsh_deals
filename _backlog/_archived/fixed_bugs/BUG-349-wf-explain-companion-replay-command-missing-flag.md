---
status: 已修
severity: P2
opened: 2026-12-25
source: toolchain
---

# BUG-349：wf:explain --companion 打印的复跑命令不带 --companion，照抄即 Unknown v2 workflow

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H：node tools/workflow-cli.ts explain wf-companion-... --companion ... 后照抄打印的 dry-run 命令，exit 1 Unknown v2 workflow

## 症状

`wf:explain --companion` 打印的「复跑命令」不带 `--companion`：`tools/workflow-cli.ts:383-388` 固定输出 `pnpm wf:check` / `pnpm wf:dry-run ${wf.id}`，不根据本次是否用 `--companion` 追加 flag。照抄 `node tools/workflow-cli.ts dry-run wf-companion-med-compliance-audit` → `Unknown v2 workflow ... Available: <6 个>`、exit 1。

## 分诊与授权

- 严重级：P2 — 只影响 companion 工作流的一屏输出中两行命令，不影响 6 条内置 v2。
- 表面 / 边界：`tools/workflow-cli.ts` explain 的输出 / ② 行为（CLI）
- DSH 不变量：文档/命令可复制可执行
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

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

## 修法

`wf:explain` 的 Verify & Dry-Run Commands 根据本次 --companion 追加 `--companion <相对目录>`，打印命令可直接照抄执行。

## 修复判据

`wf:explain wf-companion-med-compliance-audit --companion ...` stdout 两行均带 --companion；正常 explain 不变。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b2（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B2（首轮 5 P2 已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "tools/workflow-cli.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-349' tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-349 新回归断言在 7ca0e82 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-349' tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  },
  "mistakeClass": "wf-explain-replay-command-missing-flag",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时校验/加载顺序与 CLI 行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
