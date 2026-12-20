---
status: 已修
severity: P2
opened: 2026-12-20
source: toolchain
---

# BUG-066：harness 隔离只检查默认 home 与 profile 目录本身，`runtime/harness-home/profiles` 为符号链接时默认 setup 仍把 profile 建到仓库外并打印 isolated

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 对抗反例/差分：复现使用临时复制的 harness.ts + 假 dsh（记录参数并模拟写 profile），不会碰真实 runtime/harness-home 或任何既有 profile。复现脚本：GCB-04-harness-profiles-symlink-escape.ts（exit 1 = 复现）

## 症状

`defaultHomeUsesSymlink` 只检查默认 home 自身；profile 逃逸检查只 `existsSync(profileDir)` 后 lstat profileDir 本身（harness.ts:123-142），没有检查 `join(home,'profiles')`。当默认 home 是真实目录、`home/profiles` 是外部符号链接、目标 `business-butler` 尚未存在（existsSync(profileDir) 为 false）时检查被跳过；setup 打印“Creating dedicated profile …”并执行 `dsh --profile business-butler --from-default-profile web` 与 `plugin add`，profile 实际落在外部目录。

预期：默认隔离 harness 的任何写入路径（包括中间目录 `profiles/`）经符号链接指向仓库外时，setup 应拒绝并明确报符号链接错误，不执行 dsh plugin/初始化写入。

## 分诊与授权

- 严重级：P2 — P2：同 BUG-024 的隔离边界旁路，默认命令可在外部写 profile（需要本地 symlink）；不是已有 BUG-024 原文的重复——BUG-024 的清况是 home 自身为 symlink，这条是 home 真实而 profiles 中间目录为 symlink。
- 表面 / 边界：只读边界与配置 / guard-policy、safe-path、harness、overlay CLI / ③ 行为（直接模块/CLI/临时 DSH_HOME）
- DSH 不变量：默认拒绝 / 路径 containment / 配置语义（按候选适用）
- 触及面：none（仅报告，未改产品源码/profile）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node _backlog/repro/<本卡编号>/GCB-04-harness-profiles-symlink-escape.ts
# exit 1 = 缺陷复现
```

合同依据：docs/operations/OPERATIONS.md#安装到-dsh L17, L19, L25；tools/README.md 开头 harness 表（默认 runtime/harness-home，不触碰全局 DSH profile）；已归档 BUG-024 的修复判据（默认隔离 home 或其下 profile 符号链接/逃出 repo runtime 时拒绝）

## 根因（假设 → 已证）

tools/harness.ts:76-96（只查默认 home）；tools/harness.ts:121-142（只查 profileDir，缺 home/profiles）

复现使用临时复制的 harness.ts + 假 dsh（记录参数并模拟写 profile），不会碰真实 runtime/harness-home 或任何既有 profile。其它子文件（package.json、cordis.patch.yml）的 symlink 也未检查，但本候选只报 profiles 目录这一条最直接路径。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同/DSH 运行版本的真实 schema 与路径语义修实现：不要用词法 `path.resolve` 代替内核语义，不要相信与 DSH 不符的字段名；配置问题要 fail loud。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [GCB-04-harness-profiles-symlink-escape.ts](../../repro/BUG-066/GCB-04-harness-profiles-symlink-escape.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/harness.ts"
  ],
  "red": {
    "command": "node _backlog/repro/BUG-066/GCB-04-harness-profiles-symlink-escape.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node _backlog/repro/BUG-066/GCB-04-harness-profiles-symlink-escape.ts",
    "exit": 0
  },
  "guard": {
    "path": "_backlog/repro/BUG-066/GCB-04-harness-profiles-symlink-escape.ts"
  }
}
```
