---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-268：只读守卫对glob/grep/read缺省或非字符串路径及pattern/glob越界参数放行

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane C（RE-31 Ch.07/Ch.02 ParseGap 只读守卫绕过测试）

## 症状
`deals-tools` 只读守卫对缺失/非字符串 `file_path`/`path`、错用 `path` 字段的 `read`/`read_image`、以及 `glob.pattern`/`grep.glob` 携带绝对路径或 `../` 穿越及花括号表达式 `{ok.txt,/etc/passwd}` 一律返回 `undefined`（ALLOW）。

## 分诊与授权
- 严重级：P1 — 工作区只读边界守卫存在多条参数形态 fail-open 放行面（注：未在工作区内取得下游 `dsh-tool-fs-search` 源码，本次已证守卫层 ALLOW）
- 表面 / 边界：Host 工具（`tooling.ts:159-169, 206-218`） / ② 行为
- DSH 不变量：fail-closed / 硬约束 7 沙箱边界
- 触及面：安全守卫
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-c/01-guard-bypass.ts`
边界：`packages/dsh-deals-butler/src/tools/tooling.ts:159-169, 206-218` — 实际输出：
```text
ALLOW | read {"file_path":null}
ALLOW | read {}
ALLOW | read {"path":"/etc/passwd"}
ALLOW | read_image {"path":"/etc/passwd"}
ALLOW | glob {"pattern":"/etc/*"}
ALLOW | glob {"pattern":"../../etc/*"}
ALLOW | glob {"pattern":"*","path":null}
ALLOW | glob {"pattern":"*","path":123}
ALLOW | glob {"pattern":"../../../*","path":"."}
ALLOW | glob {"pattern":"*","path":"{ok.txt,/etc/passwd}"}
ALLOW | grep {"pattern":"SECRET"}
ALLOW | grep {"pattern":"SECRET","path":null}
ALLOW | grep {"pattern":"SECRET","path":".","glob":"/etc/passwd"}
ALLOW | grep {"pattern":"SECRET","path":".","glob":"../../etc/passwd"}
```

## 根因（假设 → 已证）
`requestedReadPath()` 在参数缺失或非字符串时返回 `undefined`，第 217 行将 `undefined` 当作放行；且从未检查 `glob.pattern`、`grep.glob` 或花括号路径展开。

## 牵出的失败类
守卫层参数解析缺口（ParseGap）｜处置：本轮仅建卡。

## 修法

Replaced requestedReadPath with fail-closed validateReadOrSearchArgs checking non-object args, required string file_path (and optional path) on read/read_image, required string path on grep, optional non-empty string path on glob, and rejecting NUL/tilde/absolute/drive/parent-traversal/backslash-traversal/brace-expansion escapes on path, glob.pattern, and grep.glob.

## 修复判据

- Missing/non-string/escaping args on read/read_image/glob/grep denied
- Brace expansions like {ok.txt,/etc/passwd} and {a,../b} denied
- Legitimate in-workspace read/glob/grep calls stay allowed

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/read-boundary.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-268: read/read_image/glob/grep fail closed on missing/non-string/escaping pattern, glob, brace, and backslash paths — read({\"file_path\":null}) returned undefined"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/read-boundary.tooling.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/read-boundary.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-268: read/read_image/glob/grep fail closed on missing/non-string/escaping pattern, glob, brace, and backslash paths — read({\"file_path\":null}) returned undefined"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/read-boundary.tooling.test.ts"
  }
}
```
