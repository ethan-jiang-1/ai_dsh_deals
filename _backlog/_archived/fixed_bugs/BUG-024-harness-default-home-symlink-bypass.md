---
status: 已修
severity: P2
opened: 2026-12-18
source: toolchain
---

# BUG-024：`runtime/harness-home` 经符号链接指向外部时绕过隔离保护，默认 setup 修改外部 profile

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

隔离 harness 副本 + 指向外部已有 profile 的 symlink + fake dsh：运行默认 setup，查看实际执行的 remove/add 调用。

## 症状

`tools/harness.ts` 用 `isolatedHome = resolve(home) === resolve(defaultHome)` 判断是否允许修改已有 profile。如果仓库内默认路径 `runtime/harness-home` 是一个指向外部目录的符号链接（外部目录里已有 `profiles/business-butler/package.json`），`setup` 仍把它当作 isolated home，不要求 `--reuse-existing`，直接对外部目标执行 `plugin remove/add`。复现副本 `/tmp/harness-docs-symlink` 中 fake dsh 日志记录：

```text
plugin --profile business-butler add file:/private/tmp/harness-docs-symlink/packages/dsh-deals-butler
```

`tools/README.md`/`docs/operations/OPERATIONS.md` 承诺默认 harness 只写仓库内隔离 home、不触碰共享/全局 profile；`tools/harness.ts` 的保护只在字面路径比较时成立。

## 分诊与授权

- 严重级：P2 — 需要本地符号链接；但这是隔离边界的直接绕过，默认命令可能修改外部 profile。
- 表面 / 边界：tools/harness（默认 home 保护） / 工具运行边界
- DSH 不变量：不适用（harness 工具隔离边界；fail-loud）
- 触及面：现有 harness/profile 保护合同；不触碰真实 profile
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时 harness 脚本副本与 fake dsh

```sh
cd /tmp/harness-docs-symlink
PATH=$PWD/bin:$PATH FAKE_DSH_LOG=$PWD/calls.txt node tools/harness.ts setup
```

观测：exit 0，stdout「This harness is isolated under the repository.」，`calls.txt` 记录对 `business-butler` 的 remove/add；`runtime/harness-home -> ../realhome`，外部 `realhome/profiles/business-butler/package.json` 已存在。真实 repo 没有被这么改动；这是临时副本的边界复现。

边界：默认仓库 home 路径被符号链接替换时；`--home` 指向外部已有 profile 的显式参数路径已有 `--reuse-existing` 拒绝测试，但未覆盖 symlink（默认 home 与 `--home` 均适用）。

## 根因（已证）

`isolatedHome` 仅比较 `resolve()` 的字符串路径，没有对默认 home / profile 目录做 `realpath` 或拒绝符号链接；随后对已有 profile 的写操作按 isolated 授权放行。

## 牵出的失败类

同一机制第 1 次：隔离判定依赖字面路径而非真实路径；profile 写入保护在路径别名/符号链接下失效。

## 修法（初步）

用 `realpath`/`realpathIfExists` 校验默认 home 与 profile 目录仍在仓库内，或在默认路径是符号链接时 fail-loud 拒绝；补 symlink 指向外部已有 profile 的负控测试。

## 修复判据

默认隔离 harness home（或其下 profile）是符号链接/逃出 repo runtime 时，setup/start 拒绝并明确提示“符号链接”，不触碰外部 profile；真实目录的默认 home、显式 --home 与 --reuse-existing 原路径不变。

## 修复落地（2026-12-18）

`tools/harness.ts` 用 lstat/realpath 检查默认 home 与隔离 profile，发现符号链接逃逸直接 fail-loud；未改外部 profile。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "tools/harness.ts",
    "tests/tools/bugfix.tooling.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-024' tests/tools/bugfix.tooling.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-024' tests/tools/bugfix.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/bugfix.tooling.test.ts"
  },
  "baseline": "02361b3"
}
```
