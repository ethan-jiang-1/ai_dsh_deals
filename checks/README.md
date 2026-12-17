# checks/ · 质量门禁

`checks/` 是判断面：会拦住变更的机器门禁住在这里。它不启动服务、不修改业务数据、也不替代真实浏览器/模型会话验证。

| 文件 | 作用 |
|---|---|
| [verify.mjs](verify.mjs) | 仓库布局、YAML patch 真解析（devDependency `yaml`）、bundle、preset、skills 源目录/frontmatter 自动扫描、ROADMAP 当前阶段的 `待落地` 计数、locale、语法/依赖边界、文档链接、Agent Notes 与 backlog |
| [agent-notes.mjs](agent-notes.mjs) | Agent Note 生命周期、目录、头部和章节检查 |
| [backlog.mjs](backlog.mjs) | backlog 形状、状态、索引链接与活跃 issue 索引表镜像、BUG 取号 |
| [module-specifiers.mjs](module-specifiers.mjs) | 静态 import/export、side-effect import、字面量 dynamic import 与 require 的模块说明符扫描 |
| [gate-negative.mjs](gate-negative.mjs) | 在临时副本里变异 ROADMAP 计数、issue 索引/活跃倾向、模块导入和 agent-instructions 挂载，确认门禁会失败（需先 `pnpm install`） |

入口来自根 `package.json`：`pnpm verify`、`pnpm notes:verify`、`pnpm backlog:verify`、`pnpm gate:negative`；日常完整本地门禁用 `pnpm check`（测试 + 验证）。首次运行先 `pnpm install` 取 YAML 与 React/ReactDOM 测试依赖。本目录只做静态/源目录检查，不跑安装后的真实 harness；真实 preset/skill 发现由 [`pnpm probe:harness`](../probes/README.md) 和交付验证记录负责。

本目录的接口变更要同步根 [AGENTS.md](../AGENTS.md) 与 [docs/VERIFICATION.md](../docs/VERIFICATION.md)。
