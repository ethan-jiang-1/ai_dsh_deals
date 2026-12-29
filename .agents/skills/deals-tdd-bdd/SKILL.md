---
name: deals-tdd-bdd
description: Use before changing any code or agent-visible behavior in this repository. Requires a failing red example or BDD scenario first, then minimal implementation, class guard, and evidence on the real surface.
whenToUse: Any behavior change to engine, tools, host, client, presets, skills, persona, docs contracts, fixtures, or agent-facing output. Not for pure file moves or wording fixes with no behavior.
---

# 先行为，后实现

本技能指向 [开发宪章](../../../CHARTER.md)。开始改代码或 agent 行为前，先按这里的顺序做。

## 1. 写红

- **代码行为**：先加会失败的 `node:test` 样例。测试名写业务行为，不写实现。样例要覆盖邻接变体或失败/降级状态。
- **Agent 行为**：先写 Given/When/Then 场景，并确定它落在哪个证据面：
  - 确定性 agent 契约（工具 schema/参数、输出字段、render 文本、必须出现的证据/未知、skill 必需条款、host 载荷、页面状态）：写进 `tests/` 或探针，先让断言失败。
  - 纯模型行为（是否照 skill 作答、是否调用正确工具、是否拒绝注入/编造）：分三层证明——Tier 1 确定性不变量（工具调用/参数/归一化真值/禁写工具）、Tier 2 跨厂商量表评测、Tier 3 人工商业品味清单。禁把中文散文正则或合成 `--self-check` 当作真模型证据；无凭据时诚实记录 `unverified` 与可复跑 `process.env` 命令。
- 先跑红命令并记下失败信号；没有红不要进入实现。
- 先例：bug 修复沿用 `fix-evidence.red`；issue 用落地记录的红/绿段。

## 2. 最小实现

按表面顺序改：engine → tools → host → client → preset/skill → docs/fixtures。改 DSH 结构前加载 `dsh-doc`。同步测试、夹具、合同、skill/persona 与 Agent Note。

## 3. 绿与守卫

- 复跑红命令变绿，再跑所属门禁：`pnpm check`（含 `pnpm test:teeth`）；涉及安装/skill/工具/preset 加 `pnpm probe:harness`；涉及页面加 `pnpm probe:page`。
- 给失败类加一个类级守卫（见 [class-level-guards](../../../_backlog/methods/escape-surface.md)）；阈值/安全边界补「相等点 + 两侧」与负向用例，并经变异测试（`pnpm test:teeth`）确认真会变红，杜绝死测试与恒绿断言。
- **两编辑标尺（Two-Edit Ruler）**：守卫必须测外部可见契约/行为，不把私有实现细节（局部正则、行号、私有函数名）钉进测试——合法重构不应迫使你同步改测试。
- **反形式主义**：不做无收益改写；不把失败归咎环境自我合理化；每个改动必须能指明保护的契约或消除的失败类。
- **注释卫生**：注释只写反直觉不变量、边界原因与真实 `BUG-NNN` 外键；禁写 `.ts` JSDoc `{type}` 影子类型、流水账或死代码注释（L2 `no-jsdoc-type-tags` / `no-dangling-bug-ref` 零容忍拦截）。
- 页面/模型/业务验收没跑就写未验证，不拿组件测试或静态检查冒充。

## 4. 收口

在 issue/bug 卡的落地记录里写：红命令与失败信号、绿命令与退出码、证据面、未验证边界。没有红证据的行为改动不能以完成/已修归档。
