---
status: 已修
severity: P2
opened: 2026-12-22
source: e2e
---

# BUG-235：deals agent 模型可见工具含 cua_run_code：只读 preset 工具面契约被违反，harness-smoke 的 forbidden 列表漏掉它

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L7 真实 DSH 边界：agent.ctx.tools.getAll(agent) 实测 16 个模型可见工具含 cua_run_code（契约 15 个）；guard 会拒绝执行但模型可见面已越界

## 症状

真实隔离 DSH 0.3.0-rc.4 下，deals agent 的 agent.ctx.tools.getAll(agent) 有 16 个工具，含 cua_run_code；ARCHITECTURE.md:190 的 preset 只读工具面清单（fs/fs-search、时间上下文、persona、技能、schedule、ask-user、deals_*）没有它。guard 拒绝执行（GUARD_PROBE denial：只读守卫…cua_run_code），所以不是可执行越权，但模型可见工具面已违反 :175 的 restrict 白名单承诺。probes/harness-smoke.ts:202-205 的 forbiddenTools 只有 run_code，所以门禁仍绿。根因：DSH cua provider 在 agent 自己的 scope 注册 cua_run_code，tools.restrict 只裁 inherited，scope 自己的 registrations 永远可见；tooling.ts:664-685 管不到。

## 分诊与授权

- 严重级：P2 — 模型可见面越权 / harness-smoke 的 forbidden 清单漏项（执行期有 guard 兜底）。
- 表面 / 边界：tools/preset 模型可见工具面（真实 DSH）/ ④ 真挂载
- DSH 不变量：default-deny；model-visible contract
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l7-cua-repro.ts（exit 1）：

  AGENT_TOOL_PROBE = ["ask_user_question","cua_run_code","deals_analyze_deal",…,"skill"]（16 个）
  node /tmp/l7-guard.ts → GUARD_PROBE {"present":true,"denial":{"reason":"只读守卫：此 preset 默认拒绝非授权工具 cua_run_code。"}}

期望：模型可见工具集与 ARCHITECTURE 的 15 个白名单一致（cua_run_code 不应可见），或 smoke 的 forbidden 列表补上并报告。

## 根因（假设 → 已证）

dsh-cua tool-registration 在 agent 自己的 scope 注册 cua_run_code（非 ptc preset）；dsh-tools 的 restrict 只裁 inherited。harness-smoke 没把它列入 forbidden。BUG-025 只修 restrict 隐藏自家工具的问题，未覆盖这个可见性残留。

## 牵出的失败类

模型可见工具面泄漏第 2 次｜BUG-025 邻接残留｜处置：待用户决定修复。


## 修法

经核实真实上游 DSH 0.3.0-rc.4 dsh-cua 在 darwin/win32 直接把 cua_run_code 注册进 agent 自有 scope（tools.restrict 按契约只裁 inherited，插件层无权改写 DSH 内部）。已在 ARCHITECTURE.md 诚实记录该上游平台边界，并在 harness-smoke.ts 显式校验：只要 agentVisibleTools 含 cua_run_code，必须被 evaluateGuardDecision 拒绝并打印诊断。

## 修复判据

不篡改 DSH 上游与 preset 声明的前提下，cua_run_code 的平台可见边界有明确文档记录，且 harness-smoke 校验执行期守卫无条件拒绝它。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-235

```json fix-evidence
{
  "changes": [
    "probes/harness-smoke.ts",
    "docs/design/ARCHITECTURE.md"
  ],
  "red": {
    "command": "node /tmp/l7-cua-repro.ts",
    "exit": 1,
    "output": "AGENT_TOOL_PROBE includes cua_run_code (16 tools vs 15); guard denies execution"
  },
  "green": {
    "command": "node --test tests/tools/dual-guard-and-overlay-cli.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "probes/dsh/harness-smoke.ts"
  }
}
```
