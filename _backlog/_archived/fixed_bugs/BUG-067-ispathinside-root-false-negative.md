---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-067：isPathInside 以 `root+sep` 拼前缀，root='/' 时变成 '//'：根目录工作区的所有子路径都被判越界（guard 全拒）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 对抗反例/差分：同一 helper 也用于 evidence/data 的 containment；本候选仅以 guard 结果为主证据。复现脚本：GCB-05-ispathinside-root.ts（exit 1 = 复现）

## 症状

`isPathInside` 用 `resolvedTarget.startsWith(`${resolvedRoot}${sep}`)`；root='/' 时前缀为 '//'，任何子路径 startsWith('//') 为 false。实测 `isPathInside('/','/tmp') === false`；workspace='/' 时 guard 对 `read {file_path:'tmp'}` 返回「路径越出了工作区」。`/` 工作区由 DSH 手动打开可能存在（autoCreateAllowed 只拦自动创建），这会让 preset 所有 read/search 与 dataDir 相对路径全部 fail-closed。

预期：`isPathInside('/', '/tmp')` 为 true；workspace 为 `/` 时，工作区内路径（/tmp）通过 guard；dataDir containment 也不因父路径恰为 `/` 失效。

## 分诊与授权

- 严重级：P2 — P2：安全的 fail-closed 而非越权，但根目录工作区/管理员 dataDir='/' 时主功能（所有文件读取/搜索）完全不可用；不涉及数据破坏。
- 表面 / 边界：只读边界与配置 / guard-policy、safe-path、harness、overlay CLI / ③ 行为（直接模块/CLI/临时 DSH_HOME）
- DSH 不变量：默认拒绝 / 路径 containment / 配置语义（按候选适用）
- 触及面：none（仅报告，未改产品源码/profile）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/GCB-05-ispathinside-root.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/ARCHITECTURE.md L163（通用 read/glob/grep 限在当前会话工作区）；docs/operations/OPERATIONS.md L140（限在当前会话工作区）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/safe-path.ts:10-14

同一 helper 也用于 evidence/data 的 containment；本候选仅以 guard 结果为主证据。修复应注意根路径的 sep 重复，不能改为宽松 startsWith 导致前缀碰撞。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同/DSH 运行版本的真实 schema 与路径语义修实现：不要用词法 `path.resolve` 代替内核语义，不要相信与 DSH 不符的字段名；配置问题要 fail loud。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [GCB-05-ispathinside-root.ts](../../../tests/repro/BUG-067/GCB-05-ispathinside-root.ts)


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
    "command": "node tests/repro/BUG-067/GCB-05-ispathinside-root.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-067/GCB-05-ispathinside-root.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
