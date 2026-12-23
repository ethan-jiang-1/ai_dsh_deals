---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-296：stripYamlInlineComment不识别转义引号，截断L1与远端frontmatter值

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 YAML frontmatter 转义 Fuzz）

## 症状
`stripYamlInlineComment('"a \\" # x"')` 把 `\"` 误认成引号闭合，在 `# x` 处错误截断，导致合法 L1 与远端缓存 frontmatter 值损坏或整份被跳过。

## 分诊与授权
- 严重级：P1 — 含转义引号与 `#` 的合法 frontmatter 静默截断（BUG-037/137 残留）
- 表面 / 边界：数据合同/引擎（`values.ts:36-39`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / frontmatter 解析
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/06-extra-repros.ts`（第 7 & 9 节）
边界：`packages/dsh-deals-butler/src/engine/values.ts:36-39` — 实际输出：
```text
"a \" # x" => "\"a \\\""
skipped: [{"file":"原始资料/L1/2026-12-10-OPP-1-esc.md","kind":"document","reason":"source 不支持：email \\（可用 email/meeting/phone/document）"}]
```

## 根因（假设 → 已证）
处于双引号状态时遇到匹配引号即刻置 `quote = ''`，未跳过反斜杠转义（或单引号 `''` 转义）。

## 牵出的失败类
引号状态机漏转义（与 `xlsx.ts` 同族）｜处置：本轮仅建卡。

## 修法

Updated stripYamlInlineComment to skip backslash-escaped characters inside double-quoted scalars and doubled single quotes inside single-quoted scalars.

## 修复判据

- Double-quoted scalar with escaped quote before # is not truncated
- Single-quoted scalar with doubled quote before # is not truncated
- Unquoted inline comments are still stripped cleanly

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/values.ts",
    "tests/engine/l1.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-296: stripYamlInlineComment preserves escaped quotes inside double and single quoted scalars (0.567041ms)\n  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:\n  + actual - expected"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/l1.test.ts"
  }
}
```
