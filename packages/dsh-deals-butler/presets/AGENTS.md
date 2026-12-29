# AGENTS.md — preset 声明

本目录的 `presets/*.patch.yml` 是 agent preset 声明，属于操作权限矩阵右侧；没有用户明确授权不改。

## 硬约束

- 生意管家 preset 只读：`tool-fs` 只开 read；不挂 write/edit/apply_patch/bash/对外发送工具；不挂 `agent-instructions`（工作区 AGENTS.md 不能成为角色指令）。
- `skill-filesystem` 必须 `includeDefaultRoots: false`，`customSkillDirs` 只指向已安装包内的 `presets/deals/skills`；业务 preset 只读自己的 skills。
- `compaction` 是隔离 group；`deals-tools` 指向 `@local/dsh-deals-butler/tools`；`tool-schedule` 可用，但 `tools/pre-execute` 对 `schedule_create`/`schedule_edit` 逐次请求用户确认，未确认不得执行；skill 与 persona 仍保留明确要求。
- 改 preset 后：`pnpm check`、`pnpm probe:harness`；用运行版本核对 `dsh-doc`，不凭记忆。
- 新增/删除强制 skill 或改 `required` 属于门禁/验收合同；需用户授权。
- 业务 skills 源在 [deals/skills/AGENTS.md](deals/skills/AGENTS.md)；开发侧技能在 `.agents/skills/`，不要混入本目录。
