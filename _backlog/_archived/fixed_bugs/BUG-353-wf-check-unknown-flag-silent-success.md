---
status: 已修
severity: P2
opened: 2026-12-25
source: toolchain
---

# BUG-353：wf:check 未知 flag / --companion 缺值静默成功：--compnion 当 dataDir 仍 exit 0

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H：运行 node tools/workflow-cli.ts check --compnion <dir> 与 check --companion，均 exit 0 且只打印 6 条、未加载 companion

## 症状

`wf:check` 对未知 flag 静默成功：`check --compnion <dir>` 被当成 dataDir，仍 exit 0（只 6 条、companion 没加载）；`check --companion`（缺值）也 exit 0。`parseCliArgs` 只认 `--companion`，其他都进 positional，不报未知参数。

## 分诊与授权

- 严重级：P2 — CLI 参数拼错时假绿（用户以为校验了 companion）。
- 表面 / 边界：`tools/workflow-cli.ts` parseCliArgs / ② 行为（CLI）
- DSH 不变量：fail-loud（未知 flag 应非 0）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node tools/workflow-cli.ts check --compnion <dir>` → exit 0（只 6 条）；`node tools/workflow-cli.ts check --companion` → exit 0。

## 根因（假设 → 已证）

`parseCliArgs` 只识别 `--companion`，其余参数一律当 positional dataDir；没有未知 flag 校验或缺少值的报错。

## 牵出的失败类

CLI argparse 不拒未知参数（silent unknown flag）｜处置：本轮仅建卡。

## 修法

`parseCliArgs` 对未知 --flag、缺值 `--companion`、空 `--companion=` 返回 error；main 打 stderr 并 exit 1；不再把 --compnion 当 dataDir 静默 exit 0。

## 修复判据

`check --compnion <dir>` exit !=0 且报未知参数；`check --companion` exit !=0；正常 check 仍 0。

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
    "command": "node --test --test-name-pattern='BUG-353' tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-353 新回归断言在 7ca0e82 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-353' tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  },
  "mistakeClass": "wf-cli-unknown-flag-silent",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时校验/加载顺序与 CLI 行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
