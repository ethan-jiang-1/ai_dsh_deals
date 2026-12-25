---
status: 已修
severity: P1
opened: 2026-12-25
source: gate
---

# BUG-321：wf:check 对非法 v2 workflow 假绿：坏 spec 被 loader 静默丢弃，exit 0 且无警告

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H（RE-51 Runner 反审）：在 /tmp 副本把 maxTotalAgents 4→9 或把 workflow.json 截断成非法 JSON，node tools/workflow-cli.ts check 仍 exit 0、stderr 空、该 workflow 行消失

## 症状

`pnpm wf:check` / `node tools/workflow-cli.ts check` 对非法 v2 workflow **假绿**：把 01 的 `maxTotalAgents` 从 4 改成 9（违反 1..6 上限）或把 `workflow.json` 截断成非法 JSON 后，命令仍 `EXIT=0`、stderr 为空、对应 workflow 行直接消失（只打印 5 个 OK）。原因：`blueprint-loader` 对 v2 校验失败只 push warnings 后 `continue`（该 workflow 不进 `loaded.workflows`），而 CLI 只按 `failed > 0 || v2Workflows.length === 0` 置退出码；Layer 0 的 warnings 数组还是局部变量、缓存里不保存 warnings，连提示都不会打印。带 `--companion` 的 Layer 2 坏 workflow 会打印 Warning，但仍 exit 0。

## 分诊与授权

- 严重级：P1 — `wf:check` 是文档/工具说明里"零模型校验全部 v2 多角色工作流（含 locality / invariant / policy）"的唯一 CLI 入口（OPERATIONS.md:110、tools/AGENTS.md:9、archetypes/MAP.md:36）；对非法 spec 返回 exit 0 且不打印任何错误，AI/维护者会把非法工作流当合法。虽然 `checks/verify.ts` 另有校验，但 CLI 自身是独立承诺的校验面。
- 表面 / 边界：`tools/workflow-cli.ts` × `engine/blueprint-loader.ts` / ② 行为（工具链校验）
- DSH 不变量：fail-loud（校验失败必须非 0）
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — 在 `/tmp` 副本做 mutation（不改仓库）：rsync 仓库到 `/tmp/bughunt-r5/lead-h1/repo`，`ln -s` node_modules，把 `packages/dsh-deals-butler/archetypes/01-fixed-delivery/workflows/fixed-delivery-sow-audit/workflow.json` 的 `"maxTotalAgents": 4` 改成 `9`，然后：

```sh
cd /tmp/bughunt-r5/lead-h1/repo && node tools/workflow-cli.ts check; echo EXIT=$?
OK wf-trade-compliance-cashflow-audit — ...
OK wf-saas-retention-sla-audit — ...
OK wf-tm-utilization-rate-audit — ...
OK wf-mfg-moq-tooling-audit — ...
OK wf-composite-parallel-audit — ...
EXIT=0
```

（`wf-fixed-delivery-sow-audit` 行消失；stderr 0 行、没有任何 warning。把该 workflow.json 截断成非法 JSON 同样 exit 0、stderr 0 行。）
边界：`workflow-cli.ts:313-330`（只遍历 loaded.workflows 里 `v2 !== undefined` 的，`if (failed > 0 || v2Workflows.length === 0) process.exitCode = 1`）、`blueprint-loader.ts:225-230`（校验失败 warnings.push 后 continue）、`:350-375, :517-518`（Layer 0 的 warnings 是局部变量，cachedLayer0 不保存）。

期望：非法 v2 spec / 坏 JSON 必须使 `wf:check` exit 非 0 并指出失败 workflow（`FAIL <id>: …`）；Layer 0 warnings 应进入 `loaded.warnings` 被打印。

## 根因（假设 → 已证）

`blueprint-loader.ts:225-230` 校验失败只 push warnings 后 continue，workflow 不进 `loaded.workflows`，CLI 的 FAIL 分支永远走不到；Layer 0 的 warnings 在 `loadLayer0Sync` 中是局部变量且不随缓存返回（`:350-375, :517-518`），所以连警告都没有；`workflow-cli.ts:330` 只看 `failed` 与 `v2Workflows.length === 0`，没看 `loaded.warnings`。Layer 2 警告会打印但也不设退出码。

## 牵出的失败类

校验 CLI 只看"通过项数量"而不是"被丢弃的项"（validation silently drops invalid entry）｜处置：本轮仅建卡。

## 修法

Layer0Cache 保存 loadLayer0Sync 的 warnings；`loadArchetypeBlueprints` 把 base.warnings 并入 loaded.warnings；`wf:check` 在 loaded.warnings.length>0 时也 exit 非 0（之前只看 failed/v2Workflows.length）。

## 修复判据

临时副本把 workflow maxTotalAgents 改 9 → `node tools/workflow-cli.ts check` exit 非 0 且输出 Layer 0 v2 工作流校验失败；未改副本 exit 0。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b2（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B2（首轮 5 P2 已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "tools/workflow-cli.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-321' tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-321 新回归断言在 7ca0e82 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-321' tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  },
  "mistakeClass": "wf-check-drops-invalid-silently",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时校验/加载顺序与 CLI 行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
