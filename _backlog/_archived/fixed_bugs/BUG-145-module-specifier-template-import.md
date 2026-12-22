---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-145：moduleSpecifiers 看不见模板字面量动态 import：宿主写 import(`left-pad`) 仍 verify 绿，绕过零外部 npm 包边界

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 门禁变异：向 /tmp worktree 的 engine/risks.ts 追加模板字面量动态 import 后跑 verify。

## 症状

moduleSpecifiers() 对模板字面量动态 import 返回 []：`import(`left-pad`)` 这种静态可判定的外部包导入仍 verify 绿，绕过「Host 只用 Node 内置/相对导入」的零外部 npm 包边界。在 /tmp worktree 的 engine/risks.ts 末尾追加该行后 `node checks/verify.ts` 仍 exit 0。

## 分诊与授权

- 严重级：P2 — 静态门禁绕过面（硬约束可被单行模板 import 逃过）；需写成反引号才触发。
- 表面 / 边界：gate（checks/module-specifiers.ts）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/gates-docs/repro-module-specifier-template-import.ts`（exit 1 = 缺陷复现）。

依据：AGENTS.md 硬约束 4「运行时不依赖外部 npm 包。Host 只用 Node 内置模块/相对导入」；checks/verify.ts checkEdges() 用 moduleSpecifiers() 拦未声明外部模块。

## 根因（假设 → 已证）

已证 — checks/module-specifiers.ts 的三个 pattern 都写死单/双引号 `['"]...['"]`，没有模板字面量分支。

## 修法

moduleSpecifiers() 的 literal 分支加无插值模板字面量（反引号），带 ${} 的运行时拼接跳过。

## 牵出的失败类

同 BUG-087「module specifier 扫描漏形态」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（模板字面量 import 被识别并在 verify 报未声明外部模块）；修前 exit 1。
- 负控/邻接：带 ${} 的真动态 import 不应被误报。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/module-specifiers.ts",
    "tests/checks/module-specifiers.test.ts",
    "checks/gate-negative.ts",
    "checks/README.md",
    "tests/checks/gate-integrity-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-module-specifier-template-import.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-module-specifier-template-import.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-integrity-edge.contract.test.ts"
  }
}
```
