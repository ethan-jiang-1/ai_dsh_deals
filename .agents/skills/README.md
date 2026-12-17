# .agents/skills/ · 开发侧技能

这里放本仓开发/验收时给 agent 使用的技能目录（每个技能一个目录，目录内 `SKILL.md`）。业务版「生意管家」只读自己 preset 下的技能（`packages/dsh-deals-butler/presets/deals/skills/`），默认不加载本目录，避免开发技能进入老板会话。

当前先保留目录与隔离边界；新增技能时按 DSH 的 skill frontmatter 规则写，并补相应的完成定义。
