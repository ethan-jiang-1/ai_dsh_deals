# .agents/skills/ · 开发侧技能

这里放本仓开发/验收时给 agent 使用的技能目录（每个技能一个目录，目录内 `SKILL.md`）。业务版「生意管家」只读自己 preset 下的技能（`packages/dsh-deals-butler/presets/deals/skills/`），默认不加载本目录，避免开发技能进入老板会话。

当前技能：

| 技能 | 用途 |
|---|---|
| [deals-issue-landing](deals-issue-landing/SKILL.md) | 已批准 issue 的落地、验收、审查与收口 |
| [deals-bug-fix](deals-bug-fix/SKILL.md) | 缺陷通道：排查中 → 修复就绪 → 修复落地 → 已修 |
| [deals-bug-hunt](deals-bug-hunt/SKILL.md) | 只报不修地抓 bug：DSH 原生的并行/运行时/真实页面工具、可复现反馈环、来源分类与 `bug:new` 报卡 |
| [deals-gates](deals-gates/SKILL.md) | 按改动表面选择门禁，说明每个门禁证明/不证明什么 |
| [deals-tdd-bdd](deals-tdd-bdd/SKILL.md) | 改代码或 agent 行为前先写红样例/BDD 场景；见开发宪章 |
| [deals-run](deals-run/SKILL.md) | 启动/重启独立 harness，先验证实际 URL 的首屏再报告，区分演示与真实数据 |

规则见 [AGENTS.md](AGENTS.md)；技能 frontmatter 与大小由 `pnpm verify` 校验。
