---
status: 已修
severity: P2
opened: 2026-12-20
source: toolchain
---

# BUG-084：默认 harness home 的祖先目录被换成符号链接且 harness-home 尚不存在时，`pnpm harness setup` 在仓库外创建 DSH profile（BUG-024 变体）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 06-harness-parent-symlink-escape.ts（exit 1 = 门禁没拒绝）

## 症状

在临时副本把仓库根的 `runtime` 目录换成指向外部空目录的 symlink（外部尚无 harness-home 叶子）：lstatSync(defaultHomePath) 抛 ENOENT → defaultHomeEntry=null → defaultHomeUsesSymlink=false → `node tools/harness.ts setup` exit 0，stdout 还说 “This harness is isolated under the repository”，创建 external/harness-home，并调用 `dsh --profile business-butler --from-default-profile web --dump-default-config` 与 `plugin --profile business-butler add file:…`（fake dsh 记录）。真实 dsh 会在仓库外创建新 profile。

预期：默认隔离 home 必须真实位于仓库 runtime/；任何符号链接逃逸（包括祖先目录）都应 fail-loud 拒绝，不能把 DSH profile 建到仓库外。

## 分诊与授权

- 严重级：P2 — P2 — 隔离破（默认命令创建仓库外 DSH profile），与 BUG-024 同类但机制不同（祖先 symlink + 叶子缺失）；需本地符号链接，故 P2。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/06-harness-parent-symlink-escape.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：docs/operations/OPERATIONS.md:17-18（默认 DSH_HOME 是仓库内 runtime/harness-home，不读写全局 DSH profile）；tools/README.md:22；BUG-024（已修），同类边界

## 根因（假设 → 已证）

tools/harness.ts:76-97（只 lstat 默认 home 本身；叶子不存在时 ENOENT → null → 不判 symlink）、:121-142（profile 的 realpath containment 只在 profile 已存在时生效）

BUG-024 只覆盖 defaultHome 自身 symlink；这里 profile 不存在时连后面的 containment 检查都不会进入。修法：解析 defaultHome 的最近存在祖先做 lstat/realpath；或要求 defaultHome 父目录全为真实目录（runtime 自身）。

未验证边界：用 fake dsh 记录调用来证明（不会在外部目录真建 profile，也不碰 ~/.dsh）。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [06-harness-parent-symlink-escape.ts](../../../tests/repro/BUG-084/06-harness-parent-symlink-escape.ts)
- [repro-common.ts](../../../tests/repro/BUG-084/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/harness.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-084/06-harness-parent-symlink-escape.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-084/06-harness-parent-symlink-escape.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-084/06-harness-parent-symlink-escape.ts"
  }
}
```
