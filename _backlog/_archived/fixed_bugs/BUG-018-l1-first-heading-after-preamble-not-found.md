---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-018：L1 文件有开场白时无法识别后面的首个标题，可归属文件被跳过

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

L1 文件先有前言、后有 # 客户甲沟通 标题，调用 loadL1Sources 观察归属失败。

## 症状

文件 `原始资料/L1/2026-12-10-export.md`：

```markdown
会议导出（系统自动生成）

# 客户甲沟通

客户表示竞品已经出现。
```

商机表存在客户甲/OPP-A，但 `loadL1Sources` 返回 `sources.read: 0`，把文件放入 skipped，原因「无法归属到商机：文件名/标题没有客户名或商机ID」。`docs/design/DATA-CONTRACT.md:89` 规定按「文件名或首个标题」归属；这里首个标题正是「客户甲沟通」。

## 分诊与授权

- 严重级：P2 — 合法 L1 导出被跳过，相关风险/互动丢失，需用户补 frontmatter 才能用。
- 表面 / 边界：engine/l1（`firstHeading`）→ 归属/标题推断 / ② 行为
- DSH 不变量：fail-loud（被跳过要有正确原因；不应误判为无法归属）
- 触及面：现有 L1 归属合同
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时 L1 数据脚本

```sh
node /tmp/health-l1-xlsx-probe/case-l1-heading-preamble.ts
```

观测：`sources.read: 0`，skipped 原因「无法归属到商机：文件名/标题没有客户名或商机ID（2026-12-10-export.md）」。

边界：标题不是第一个非空行时；若文件以标题开头，现有测试通过。

## 根因（已证）

`firstHeading` 只检查第一个非空行；该行若为普通前言就直接返回 `null`，不会继续查找后面的 `#` 标题。`mapOpportunity` 与标题/来源类型推断因此只能看到文件名。

## 牵出的失败类

同一机制第 1 次：标题提取把「第一个非空行」误当「首个标题」；影响归属与标题文本，且同样会丢失来源类型推断。

## 修法（初步）

扫描第一个标题行作为「首个标题」，与段落标题剔除兼容；补前言+标题、无标题等邻接测试。

## 修复判据

Markdown 文件前面有导出说明等 preamble、后面才出现第一个 `#` 标题时，仍以该标题参与 L1 商机归属（标题含客户名即可归属）；无标题/无匹配的原有失败行为不变。

## 修复落地（2026-12-18）

`firstHeading` 扫描整份正文找第一个 heading，不再要求第一个非空行就是标题。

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
    "command": "node --test --test-name-pattern='BUG-018' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-018' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
