---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-065：readonly-guard-policy.json 从 resolveDefaultDataDir 的 repo demo/cwd 回退解析，而不是工具实际使用的会话数据目录：<workspace>/生意管家 的白名单文件永不生效

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 对抗反例/差分：同一根因还会让 config.dataDir 为相对路径时（DATA-CONTRACT 允许、按 workspace 约束）policy 用 Host 的 process.cwd() 解析，而 deals_* dataRoot 用会话 workspace 解析。复现脚本：GCB-03-policy-file-data-dir-mismatch.ts（exit 1 = 复现）

## 症状

guard 的 policy path 用 `resolve(defaultConfiguredDir(config), 'readonly-guard-policy.json')`，而 `defaultConfiguredDir` 直接调 `resolveDefaultDataDir(config)`；该函数在 `DEALS_DATA_DIR` 为空时先命中 `PACKAGE_ROOT/../../deals-workspace/生意管家`（当前仓库存在），所以读的是 repo demo 的 policy 文件（不存在），不是 `<workspace>/生意管家` 的合法 policy。实测 workspace 数据目录中写入白名单文件后，allowlist 内的 `mcp__erp__get_balance` 仍被「默认拒绝未列入白名单」拒绝。

预期：未设 `DEALS_DATA_DIR`、未配置 preset `dataDir` 时，工具读 `<workspace>/生意管家`；管理员放在该数据目录的 `readonly-guard-policy.json` 应被守卫热读并生效。

## 分诊与授权

- 严重级：P2 — P2：这是策略文件路径的解析不一致，导致正常（无 env）配置的 MCP 只读白名单静默失效；fail-closed 不泄露数据。安装副本没有 repo demo 时，回退到进程 cwd 的 生意管家 也不是会话 workspace。
- 表面 / 边界：只读边界与配置 / guard-policy、safe-path、harness、overlay CLI / ③ 行为（直接模块/CLI/临时 DSH_HOME）
- DSH 不变量：默认拒绝 / 路径 containment / 配置语义（按候选适用）
- 触及面：none（仅报告，未改产品源码/profile）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node _backlog/repro/<本卡编号>/GCB-03-policy-file-data-dir-mismatch.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/ARCHITECTURE.md L163（`readonly-guard-policy.json` 支持热读）；docs/design/DATA-CONTRACT.md#目录与读取面 L30（会话 deals_* 数据目录优先级：显式参数→preset config→DEALS_DATA_DIR→<workspace>/生意管家）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/tools/tooling.ts:39,198-200；packages/dsh-deals-butler/src/engine/data-dir.ts:12-22

同一根因还会让 config.dataDir 为相对路径时（DATA-CONTRACT 允许、按 workspace 约束）policy 用 Host 的 process.cwd() 解析，而 deals_* dataRoot 用会话 workspace 解析。脚本明确删除 DEALS_DATA_DIR/DEALS_DEMO 以复现正常无 env 路径；未写到 tracked deals-workspace（只读与 /tmp 临时目录）。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同/DSH 运行版本的真实 schema 与路径语义修实现：不要用词法 `path.resolve` 代替内核语义，不要相信与 DSH 不符的字段名；配置问题要 fail loud。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [GCB-03-policy-file-data-dir-mismatch.ts](../../repro/BUG-065/GCB-03-policy-file-data-dir-mismatch.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node _backlog/repro/BUG-065/GCB-03-policy-file-data-dir-mismatch.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node _backlog/repro/BUG-065/GCB-03-policy-file-data-dir-mismatch.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
