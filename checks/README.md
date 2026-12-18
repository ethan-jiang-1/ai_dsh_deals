# checks/ · 质量门禁

`checks/` 是判断面：会拦住变更的机器门禁住在这里。它不启动服务、不修改业务数据、也不替代真实浏览器/模型会话验证。

| 文件 | 作用 |
|---|---|
| [verify.ts](verify.ts) | 仓库布局、YAML patch 真解析（devDependency `yaml`）、bundle、preset、skills 源目录/frontmatter、`.agents/skills` dev skills、根 `AGENTS.md` 行数/大小、必备子目录 `AGENTS.md`、ROADMAP 当前阶段的 `待落地` 计数、locale、依赖边界、只接受 TypeScript 源文件、新测试文件名 type 段、文档链接、Agent Notes、backlog、被跟踪文件卫生 |
| [contract-map.ts](contract-map.ts) | 检查 [合同—测试追踪账](../docs/verification/CONTRACT-TEST-MAP.md) 的每个规范都有存在且可定位的证据文件；只证明追踪链接，不证明语义充分性 |
| [hygiene.ts](hygiene.ts) | 检查 `git ls-files` 里没有被强制加入的 `node_modules`/`.pnpm-store`/`runtime` 非 README/日志/凭据/生成物；非 git 目录跳过 |
| [agent-notes.ts](agent-notes.ts) | Agent Note 生命周期、目录、头部和章节检查 |
| [backlog.ts](backlog.ts) | backlog 形状、状态、索引链接与活跃 issue 索引表镜像、活跃 bug 索引只能链接活跃卡、`待落地` 的 `## 落地记录`、`已结` 的 `json issue-evidence`/`审查：`、bug 的 `修复就绪` 章节/`授权：`、`fix-evidence`、`已修` 的 `审查：`、BUG 取号 |
| [module-specifiers.ts](module-specifiers.ts) | 静态 import/export、side-effect import、字面量 dynamic import 与 require 的模块说明符扫描 |
| [gate-negative.ts](gate-negative.ts) | 在临时副本里变异 ROADMAP 计数、根 AGENTS 行数、外部 import、agent-instructions 挂载，并放入遗留 JS 源文件、无 type 段的新测试文件，确认门禁会失败（需先 `pnpm install`）；backlog/notes 反例在 `tests/checks/` 用合成夹具 |

入口来自根 `package.json`：`pnpm verify`、`pnpm notes:verify`、`pnpm backlog:verify`、`pnpm gate:negative`；日常完整本地门禁用 `pnpm check`（typecheck + test + verify + gate-negative）。首次运行先 `pnpm install` 取 TypeScript、YAML 与 React/ReactDOM 依赖。本目录只做静态/源目录检查，不跑安装后的真实 harness；真实 preset/skill/工具发现由 [`pnpm probe:harness`](../probes/README.md) 负责，页面渲染由 [`pnpm probe:page`](../probes/README.md) 负责。

门禁/验收合同变更（`REQUIRED_*`、状态闭集、`required` 列表、`pnpm check` 组成）需要用户明确授权；改门禁先补正反例。本目录的接口变更要同步根 [AGENTS.md](../AGENTS.md) 与 [docs/verification/VERIFICATION.md](../docs/verification/VERIFICATION.md)。
