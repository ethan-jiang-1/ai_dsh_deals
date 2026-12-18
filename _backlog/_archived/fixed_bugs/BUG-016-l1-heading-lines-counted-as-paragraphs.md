---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-016：L1 标题与正文之间没有空行时，标题被算进正文并凭标题关键词生成风险信号

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

临时 L1 导出文件：标题与正文之间无空行，调用 loadL1Sources 看标题是否进入摘录并触发关键词信号。

## 症状

本地导出文件：

```markdown
# 客户甲沟通
客户表示工作进展顺利。

# 竞品分析
客户表示已经启动选型。
```

标题后没有空行时，`loadL1Sources` 把整个块作为段落：第 2 段的内容是 `# 竞品分析\n客户表示已经启动选型。`，并因为它含有标题里的「竞品」而生成一条 `竞品提及` 信号；第 1 段互动摘录也包含 `# 客户甲沟通`。`docs/design/DATA-CONTRACT.md:90` 明确「标题（`#` 行）不参与段落计数；正文按空行分段」。只要标题含竞品/承诺/离职等关键词，就可能仅凭标题把风险标为「已发现」。

## 分诊与授权

- 严重级：P2 — 需要标题与正文之间无空行的格式，但会生成假信号并带有合法摘录校验，进而影响 M2。
- 表面 / 边界：engine/l1（`paragraphsOf`）→ health / ② 行为
- DSH 不变量：fail-loud / 证据摘录必须对应正文
- 触及面：现有 L1 段落合同
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时 L1 数据目录脚本

数据目录含商机表（OPP-A/客户甲）和 `原始资料/L1/2026-12-10-客户甲-沟通.md`，文件内容如上；直接调用 `loadL1Sources` 观测：

```json
{"signals":[{"type":"竞品提及","locator":"第 2 段","content":"# 竞品分析\n客户表示已经启动选型。"}],
 "interactions":[{"locator":"第 1 段","excerpt":"# 客户甲沟通\n客户表示工作进展顺利。"}]}
```

边界：只在标题与后续正文处于同一无空行块时触发；有空行分隔的常见格式已被现有测试覆盖。

## 根因（已证）

`paragraphsOf` 按空行切块后，只有整块每一行都是标题才跳过；混合块（标题 + 正文）被当成一个段落并保留 `#` 行。标题既进入互动摘录，也参与关键词匹配。

## 牵出的失败类

同一机制第 1 次：标题过滤基于「块类型」而非「逐行剔除标题」，Markdown 格式邻接会导致标题文本进入正文证据。

## 修法（初步）

按行剔除标题行（并正确保留段落分界/计数），或在分段前去掉标题行；补标题后无空行、标题单独成段、标题含关键词三类回归。

## 修复判据

L1 段落抽取剥离 `#` 标题行，标题行不含关键词时不会触发信号，正文摘录不包含标题；有/无空行的普通正文分块行为不变。

## 修复落地（2026-12-18）

`paragraphsOf` 在段落内先剔除非空标题行再按空块判断；`firstHeading` 保持独立。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-016' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-016' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
