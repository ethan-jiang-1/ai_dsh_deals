---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-068：写动作动词黑名单漏掉 move/rename/copy/upload/append/save 及无分隔形态（deletefile/delete2）：列为白名单时守卫与生成器都放行

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 对抗反例/差分：设计 Note 的 Alternatives considered 记录「无法防住未来新增 MCP 工具或未知写动作」的残余风险；本候选不把未知动词算 bug，只主张 move/rename/copy/upload/append/save 是文件系统 MCP 的常见既有写动作、deletefile/delete2 是已列 delete 的拼接变体，仍应被规则覆盖。复现脚本：GCB-06-write-verb-gaps.ts（exit 1 = 复现）

## 症状

WRITE_VERB_PATTERN（guard-policy.ts:35）仅枚举 write/edit/delete/remove/... 等，且要求动词两端是 `[._-/ :]` 或开头/结尾；上述六个常见动词不在列表，`deletefile`/`delete2` 因动词后没有分隔符也不匹配。实测 `generateGuardPolicyJson({allowedMcpTools:['mcp__fs__move_file']}).ok===true` 且 `evaluateGuardDecision(..., policy)===null`；rename/copy/upload/append/save 同样。

预期：对常见写动作（至少文件系统 MCP 的 move_file/rename_file/copy_file/upload_file/append_file/save_file 等）以及 deletefile/delete2 这类仅缺分隔符的变体，guard 的单调写动词门应在 allowlist 也拒绝。

## 分诊与授权

- 严重级：P2 — P2：需要管理员先把写工具错误地列入 allowedMcpTools 才可直调；但该层的明确承诺就是“即使误配进白名单也单调拒绝”，这些是标准写动作而不是未知未来工具，可击穿该承诺。
- 表面 / 边界：只读边界与配置 / guard-policy、safe-path、harness、overlay CLI / ③ 行为（直接模块/CLI/临时 DSH_HOME）
- DSH 不变量：默认拒绝 / 路径 containment / 配置语义（按候选适用）
- 触及面：none（仅报告，未改产品源码/profile）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node _backlog/repro/<本卡编号>/GCB-06-write-verb-gaps.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/ARCHITECTURE.md L163（单调默认拒绝写工具、写动作动词，含 `.`/`/`/`:`/camelCase 拆分）；docs/operations/OPERATIONS.md L40；notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md（写动作动词拦截）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/guard-policy.ts:35,64-72

设计 Note 的 Alternatives considered 记录「无法防住未来新增 MCP 工具或未知写动作」的残余风险；本候选不把未知动词算 bug，只主张 move/rename/copy/upload/append/save 是文件系统 MCP 的常见既有写动作、deletefile/delete2 是已列 delete 的拼接变体，仍应被规则覆盖。若 maint. 认为此残余风险已被该 Note 接受，可降级为 known limitation；事实本身已实测。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同/DSH 运行版本的真实 schema 与路径语义修实现：不要用词法 `path.resolve` 代替内核语义，不要相信与 DSH 不符的字段名；配置问题要 fail loud。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [GCB-06-write-verb-gaps.ts](../../repro/BUG-068/GCB-06-write-verb-gaps.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node _backlog/repro/BUG-068/GCB-06-write-verb-gaps.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node _backlog/repro/BUG-068/GCB-06-write-verb-gaps.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
