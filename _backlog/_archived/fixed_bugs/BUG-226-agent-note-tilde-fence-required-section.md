---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-226：Agent Note 的 required section 可以藏在 ~~~ 围栏里：linesOutsideFences 只认 ``` 开头，缺 ## Decision 也过

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L5 门禁 mutation（/tmp 副本）：把某 Note 的 ## Decision 段整段包进 ~~~ 围栏；verify/agent-notes 仍 ok，31 篇 checked，缺 required section 不报

## 症状

checks/agent-notes.ts:26 只按 line.startsWith('```') 切换围栏，不认 ~~~。把一篇 implemented Note 的 ## Decision 段整段包进 ~~~ 围栏后，node checks/verify.ts exit 0、node checks/agent-notes.ts ok — 31 Agent Note(s) checked。notes/README.md:71 要求 implemented 必须有 ## Decision / ## Alternatives considered / ## Consequences；checks/agent-notes.ts:96-107 按 prose 的 ## 行检查，围栏识别残缺。

## 分诊与授权

- 严重级：P2 — Agent Note 必需章节可被围栏语法绕过（门禁形状缺口）。
- 表面 / 边界：checks agent-notes / ③ 注册
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定（/tmp 副本）：把 notes/implemented/architecture/2026-12-17-evidence-open-by-route.md 的 ## Decision 段包进 ~~~：

  node checks/verify.ts      # ACTUAL exit 0
  node checks/agent-notes.ts # ACTUAL ok — 31 Agent Note(s) checked

期望：verify/notes:verify 报 missing required section ## Decision。

## 根因（假设 → 已证）

checks/agent-notes.ts:26 linesOutsideFences 只认反引号围栏，不认 ~~~（CommonMark 合法围栏）；:96-107 用该 prose 检查。

## 牵出的失败类

Agent Note required section 围栏绕过，第 1 次｜处置：待用户决定修复。


## 修法

linesOutsideFences 按 CommonMark 同时识别 ``` 与 ~~~ 围栏及开闭字符/长度匹配。

## 修复判据

藏在 ~~~ 围栏内的 ## Decision 不计为真实标题，verifyAgentNotes 报缺节错误。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-226

```json fix-evidence
{
  "changes": [
    "checks/agent-notes.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-226\" tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "~~~ fence hid missing ## Decision section (Round 3 L5-6)"
  },
  "green": {
    "command": "node --test tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  }
}
```
