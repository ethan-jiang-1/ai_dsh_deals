---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-063：只读守卫用词法 path.resolve 判路径，glob/grep 把原始 `link/..` 交给 ripgrep：可越出工作区读任意文件

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 对抗反例/差分：复现只用公开 DSH 0.3.0-rc.4 安装包里的 rg 二进制，未改任何 profile。复现脚本：GCB-01-glob-grep-symlink-dotdot-escape.ts（exit 1 = 复现）

## 症状

`createReadBoundaryGuard` 调 `confineToDirectorySync(workspace, requested)` 只做 Node `path.resolve` 词法 containment 并丢弃返回值/不在原参数上复验；`requested='link/..'`（workspace 下 link→外部目录）被 `path.resolve` 折叠成 workspace 本身而返回 undefined 放行。DSH 0.3.0-rc.4 的 glob/grep 把原始 `input.path` 作为 `rg` argv（grep.ts:124、glob.ts:129）且 `cwd=workdir`（search-core.ts:304）；ripgrep 按内核语义先跟随 symlink 再 `..`，实测读到外部 secret 文件并列出外部目录（exit 1）。

预期：任何 glob/grep 的 `path` 若按内核真实路径解析后落在会话工作区外，guard 必须拒绝（返回非空拒绝理由）。

## 分诊与授权

- 严重级：P1 — P1：绕过 V0.1 preset 唯一的通用读取边界，可用 glob/grep 读出工作区外本机文件内容（非仅报错）；不要求管理员 MCP，只要工作区里存在一个指向外部目录的 symlink。未证明可写/外发，故列 P1 非 P0。
- 表面 / 边界：只读边界与配置 / guard-policy、safe-path、harness、overlay CLI / ③ 行为（直接模块/CLI/临时 DSH_HOME）
- DSH 不变量：默认拒绝 / 路径 containment / 配置语义（按候选适用）
- 触及面：none（仅报告，未改产品源码/profile）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node _backlog/repro/<本卡编号>/GCB-01-glob-grep-symlink-dotdot-escape.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/ARCHITECTURE.md「DSH 原生维度全表」读范围注 L163（把通用 read/glob/grep/read_image 限在当前会话工作区）；docs/operations/OPERATIONS.md#隐私权限与边界 L140

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/safe-path.ts:52-68,104-121；packages/dsh-deals-butler/src/tools/tooling.ts:123-130；DSH 0.3.0-rc.4 dsh-tool-fs-search/src/grep.ts:124, glob.ts:129, search-core.ts:297-304

复现只用公开 DSH 0.3.0-rc.4 安装包里的 rg 二进制，未改任何 profile。read/read_image 走 DSH fs 的 `resolveTarget`（fs.realpath + 缺失时拒绝跨 `..`），本脚本不宣称它们也可越界；候选范围严格为 DSH glob/grep 的 raw path 路径。已核对不是 BUG-017（证据来源）或 BUG-021（绝对 dataDir）的重复。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同/DSH 运行版本的真实 schema 与路径语义修实现：不要用词法 `path.resolve` 代替内核语义，不要相信与 DSH 不符的字段名；配置问题要 fail loud。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [GCB-01-glob-grep-symlink-dotdot-escape.ts](../../repro/BUG-063/GCB-01-glob-grep-symlink-dotdot-escape.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/safe-path.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node _backlog/repro/BUG-063/GCB-01-glob-grep-symlink-dotdot-escape.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node _backlog/repro/BUG-063/GCB-01-glob-grep-symlink-dotdot-escape.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
