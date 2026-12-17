# AGENTS.md — 开发侧技能

本目录是 DSH 的 `project-agents` skill 根（`<projectRoot>/.agents/skills`），只给开发/维护会话用。业务 preset 的 `skill-filesystem` 设 `includeDefaultRoots: false`，只读包内 `presets/deals/skills`；不要把业务技能放这里，也不要把这里的内容说成老板角色指令。

- 每个技能一个目录：`<name>/SKILL.md`；`name` 必须等于目录名（kebab-case），frontmatter 写 `description`，可写 `whenToUse`；文件保持短（< 8 KiB）。
- 技能是路由：指向 `_backlog/methods/`、`docs/` 或对应目录 `AGENTS.md`，不要复制整篇合同。
- 当前技能与用途见 [README.md](README.md)。新增技能同步本 README/AGENTS 与 `checks/verify.mjs` 的校验（`pnpm verify`）。
- 不写 token、真实经营数据或个人路径；不要求改 preset。
