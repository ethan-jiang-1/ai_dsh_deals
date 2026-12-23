---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-291：L1文件首行是Markdown分隔线---时吞掉整段正文和风险信号

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 L1 Markdown 结构 Fuzz）

## 症状
无 frontmatter 但首行是 Markdown 水平分隔线 `---`、文末再出现 `---` 的 L1 文件，两个 `---` 之间的全部正文标题与「客户提到竞品报价很低」等风险信号被静默吞掉（`signals: 0`）。

## 分诊与授权
- 严重级：P1 — 合法 Markdown L1 文件的正文与风险信号静默丢失
- 表面 / 边界：数据合同/引擎（`l1.ts:39-52`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / L1 解析
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/06-extra-repros.ts`（第 9 节）
边界：`packages/dsh-deals-butler/src/engine/l1.ts:39-52` — 实际输出：
```text
hr+esc: {"skipped":[{"file":"原始资料/L1/2026-12-10-OPP-1-esc.md","kind":"document","reason":"source 不支持：email \\（可用 email/meeting/phone/document）"}],"interactions":[{"file":"原始资料/L1/2026-12-10-OPP-1-hr.md","excerpt":"收尾段落。","summary":"2026-12-10-OPP-1-hr.md"}],"signals":0}
```
（输入 `2026-12-10-OPP-1-hr.md` 含 `# 2026-12-10 OPP-1 会议纪要` 与竞品风险段落，但 `signals` 为 0。）

## 根因（假设 → 已证）
`parseFrontmatter` 仅判断 `lines[0]?.trim() === '---'` 并找下一个 `---`，未验证中间块是否为合法 YAML key:value。

## 牵出的失败类
宽松 frontmatter 边界吞正文｜处置：本轮仅建卡。

## 修法

Tightened parseFrontmatter in l1.ts so ---...--- is only parsed as YAML frontmatter when every non-empty non-comment line is a valid key: value mapping (with key matching YAML_KEY_RE and whitespace/EOL after colon) and at least one mapping exists.

## 修复判据

- Leading Markdown horizontal rule --- with heading and prose inside preserves body and extracts signals
- Valid YAML frontmatter continues to parse normally

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "tests/engine/l1.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-291: leading Markdown horizontal rule --- does not swallow body and risk signals (3.411792ms)\n  AssertionError [ERR_ASSERTION]: BUG-291: expected 竞品提及 signal, got []\n      at TestContext.<anonymous> (file:///Users/bowhead/ai_dsh_deals/tests/engine/l1.test.ts:214:12)\n      at async Test.run (node:internal/test_runner/test:1439:7)"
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
