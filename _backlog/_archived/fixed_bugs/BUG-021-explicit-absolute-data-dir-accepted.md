---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-021：显式 `dataDir` 参数接受工作区内的绝对路径

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

工具注册后用临时调用传入工作区内绝对 dataDir，观察 deals_scan 是否接受并读出数据。

## 症状

调用 `deals_scan` 时传入会话工作区内的绝对路径（或其绝对路径变体）会被接受并直接读取：

```text
accepted absolute dataDir: /Users/.../deals-workspace/生意管家 -> /Users/.../deals-workspace/生意管家
accepted absolute dataDir: /Users/.../deals-workspace/生意管家/../生意管家 -> /Users/.../deals-workspace/生意管家
```

合同要求显式 `dataDir` 只能是「会话工作区内相对路径」，并明确拒绝绝对路径（`packages/dsh-deals-butler/src/tools/AGENTS.md`「`dataDir` 只能是会话工作区内相对路径，拒绝逃逸、绝对路径和符号链接越界」；`docs/design/DATA-CONTRACT.md:30`）。

## 分诊与授权

- 严重级：P2 — 没有越出工作区，但违反输入合同的边界（管理员默认值才允许绝对路径）。
- 表面 / 边界：engine/safe-path（`confineToDirectory`）+ tools（`dataRoot`） / ② 行为 + 工具输入
- DSH 不变量：fail-loud（不合同输入要拒绝）
- 触及面：工具参数合同；修复为拒绝，不改变工具 schema
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 工具注册后的临时调用

```sh
node /tmp/host-tools-absolute-datadir.ts
```

观测：`deals_scan` 返回 `dataDir` 为工作区内的绝对路径，并读取目标表。边界：只有显式参数是绝对路径且仍落在工作区内；越出工作区的绝对路径与符号链接越界已有测试拒绝。

## 根因（已证）

`confineToDirectory(baseDir, requested)` 用 `resolve(baseDir, requested)` 做 containment 检查，但没有拒绝 `isAbsolute(requested)`；工作区内的绝对路径因此通过。管理员 preset/env 的绝对路径是受信任默认值，这条限制只应作用于显式工具参数。

## 牵出的失败类

同一机制第 1 次：区分「会话内显式参数」与「管理员受信任默认值」的规则只在文档里，path helper 没有参数级校验。

## 修法（初步）

在 `dataRoot` 或 `confineToDirectory` 的显式参数路径上显式拒绝绝对路径，保留 preset/env 的受信任绝对路径；补绝对路径（工作区内）、相对路径、越界路径、符号链接四类测试。

## 修复判据

显式 `dataDir` 若为绝对路径（即使位于工作区内）被工具拒绝并给相对路径提示；默认相对 `dataDir` 与预设配置中的管理员绝对路径仍可用。

## 修复落地（2026-12-18）

`confineToDirectory` 拒绝 `isAbsolute(requested)`；调用层的数据目录错误提示说明必须相对。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/safe-path.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/bugfix.tooling.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-021' tests/tools/bugfix.tooling.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-021' tests/tools/bugfix.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/bugfix.tooling.test.ts"
  },
  "baseline": "02361b3"
}
```
