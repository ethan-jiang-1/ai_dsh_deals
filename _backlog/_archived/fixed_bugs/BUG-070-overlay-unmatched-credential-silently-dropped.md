---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-070：export-overlay 的独立 name=value 映射不校验 server 是否存在：--mcp-http-cred/--mcp-http-header/--mcp-stdio-arg 的 server 名写错时 exit 0 且凭据/Header/参数被静默丢弃

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 对抗反例/差分：即使 server 名正确，只给 --mcp-http-header 而不给 --mcp-http-cred 时 header 也会被 generateCordisOverlayYaml 的 `credRef !== ''` 分支丢弃（guard-policy.ts:304-315），同属无告警；本候选以最容易复现的 typo 路径为主。复现脚本：GCB-08-unmatched-credential-silently-dropped.ts（exit 1 = 复现）

## 症状

CLI 用 credMap/headerMap/stdioArgsMap 按名字查对应 server（export-overlay.ts:80-122），但从不校验 map 的 key 是否出现在 --mcp-http/--mcp-stdio 列表里。实测 `--mcp-http kingdee=... --mcp-http-cred kindee=REF --mcp-http-header kindee=Authorization` 与 `--mcp-stdio erp=npx --mcp-stdio-arg erpp=-y` 都 exit 0、stderr 为空；输出 YAML 不含 ${credential:…}、不含 Authorization、不含 -y，两个 MCP 行 expandTemplates 都是 false。管理员按 help 配好后得到的 MCP 无法认证/参数缺失且无任何线索。

预期：管理员声明的映射指向不存在的 server 时应 fail loud（退出非 0 并提示未匹配的 server），或至少把映射应用/告警；不能静默生成缺少凭据/Header/参数的 overlay。

## 分诊与授权

- 严重级：P2 — P2：管理员配置静默失效（写入磁盘的 overlay 缺认证/Header/参数，MCP 连接失败），非越权；属于“配置注入/失效导致主路径不可用”的配置类。
- 表面 / 边界：只读边界与配置 / guard-policy、safe-path、harness、overlay CLI / ③ 行为（直接模块/CLI/临时 DSH_HOME）
- DSH 不变量：默认拒绝 / 路径 containment / 配置语义（按候选适用）
- 触及面：none（仅报告，未改产品源码/profile）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/GCB-08-unmatched-credential-silently-dropped.ts
# exit 1 = 缺陷复现
```

合同依据：tools/export-overlay.ts 的 --help L28-36（“为对应 HTTP MCP 绑定…”“为对应 stdio MCP 追加…”）；docs/operations/OPERATIONS.md L41（管理员级只读 MCP ${credential:REF} overlay）

## 根因（假设 → 已证）

tools/export-overlay.ts:80-122（构建 map 后只按 serverName.get，无 unmatched 校验/告警）

即使 server 名正确，只给 --mcp-http-header 而不给 --mcp-http-cred 时 header 也会被 generateCordisOverlayYaml 的 `credRef !== ''` 分支丢弃（guard-policy.ts:304-315），同属无告警；本候选以最容易复现的 typo 路径为主。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同/DSH 运行版本的真实 schema 与路径语义修实现：不要用词法 `path.resolve` 代替内核语义，不要相信与 DSH 不符的字段名；配置问题要 fail loud。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [GCB-08-unmatched-credential-silently-dropped.ts](../../../tests/repro/BUG-070/GCB-08-unmatched-credential-silently-dropped.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/export-overlay.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-070/GCB-08-unmatched-credential-silently-dropped.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-070/GCB-08-unmatched-credential-silently-dropped.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
