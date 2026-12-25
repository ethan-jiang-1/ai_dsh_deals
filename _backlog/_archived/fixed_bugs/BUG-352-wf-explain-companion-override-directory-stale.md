---
status: 已修
severity: P2
opened: 2026-12-25
source: toolchain
---

# BUG-352：Layer 2 同 id 覆写 workflow 后 wf:explain 的 Directory/可改文件仍指向 Layer 0 base

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H：临时 companion 同 id workflow 改 title，wf:explain 显示 companion 标题但 Directory 仍为 01-fixed-delivery base

## 症状

Layer 2 同 id 覆写 workflow 后 `wf:explain` 仍报 Layer 0 的目录/可改文件：标题/steps 来自 companion（显示 COMPANION OVERRIDE TITLE），但 `Directory` 指向 `packages/.../archetypes/01-fixed-delivery/...` 的 base。`workflow-cli.ts:38-60` 先 `walk(ARCH_ROOT)` 建目录，`blueprint-loader.ts:691` 同 id 替换后 CLI 的 directory 查表未跟新。

## 分诊与授权

- 严重级：P2 — explain 输出误导 AI/维护者去改不生效的 base 文件。
- 表面 / 边界：`tools/workflow-cli.ts` explain × blueprint-loader 同 id 覆盖 / ② 行为（CLI）
- DSH 不变量：一屏解析的可改本地文件必须正确
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — 临时 companion 放同 id workflow 改 title → `wf:explain` 显示 companion 标题但 Directory=base 路径。脚本见 lane H report H5 复现节。

## 根因（假设 → 已证）

`walk(ARCH_ROOT)` 先建 base 目录表，同 id companion 覆盖后 CLI 的 directory lookup 未更新。

## 牵出的失败类

覆盖后目录元数据未随实体更新（override directory resolution stale）｜处置：本轮仅建卡。

## 修法

wf:explain findWorkflowDir 先 --companion 再回退 L0。

## 修复判据

回归测试 `tests/tools/multi-role-workflow-runner.tooling.test.ts`（含 BUG-352）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/engine/workflow-audit-core.ts",
    "tools/workflow-cli.ts",
    "checks/verify.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-352' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 1,
    "output": "BUG-352 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-352' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/multi-role-workflow-runner.tooling.test.ts"
  },
  "mistakeClass": "override-directory-resolution-stale",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
