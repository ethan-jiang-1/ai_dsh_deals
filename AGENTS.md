# AGENTS.md — 本仓常驻指令（路由版）

「生意管家 V0.1」DSH 原生实现：见 [PRODUCT.md](docs/product/PRODUCT.md)、[ARCHITECTURE.md](docs/design/ARCHITECTURE.md)、[DATA-CONTRACT.md](docs/design/DATA-CONTRACT.md)、[EVIDENCE.md](docs/design/EVIDENCE.md)。本文件只放路由、硬约束与授权；工作区说明不是角色指令（硬约束 9）。

> **启动口令（零审批）**：用户说「启动/重启一下这个插件」「把插件跑起来」→ 第一动作直接 `pnpm harness setup` → 后台 `pnpm start`（[deals-run](.agents/skills/deals-run/SKILL.md)）；不先调 `plugin_manager`/`cordis_inspect`、不加载 `dsh-doc`、不传 `sandbox_permissions`，只回验证过的 URL，不 `--open`。

## 先读什么

- 入口：[README.md](README.md) · 当前阶段：[ROADMAP](docs/product/ROADMAP.md#当前阶段) · 术语：[GLOSSARY.md](docs/GLOSSARY.md) · 宪法：[CHARTER.md](CHARTER.md) · 权限：[AUTHORIZATION.md](docs/operations/AUTHORIZATION.md) · 强制器：[RULE-ENFORCER-MAP.md](docs/verification/RULE-ENFORCER-MAP.md)。
- 改代码/行为先加载 [deals-tdd-bdd](.agents/skills/deals-tdd-bdd/SKILL.md)；动工具/preset/skills/client 先加载 `dsh-doc`。
- 目录路由：[docs/AGENTS.md](docs/AGENTS.md) · [notes/AGENTS.md](notes/AGENTS.md) · [_backlog/AGENTS.md](_backlog/AGENTS.md) · [packages/dsh-deals-butler/AGENTS.md](packages/dsh-deals-butler/AGENTS.md) · [checks/AGENTS.md](checks/AGENTS.md) · [tests/AGENTS.md](tests/AGENTS.md) · [probes/AGENTS.md](probes/AGENTS.md) · [tools/AGENTS.md](tools/AGENTS.md) · [deals-workspace/AGENTS.md](deals-workspace/AGENTS.md) · [.agents/skills/AGENTS.md](.agents/skills/AGENTS.md)。

## 技术硬约束

1. **数字由代码算。** 整数分/基点；禁浮点金额/比例；模型不心算。
2. **只读边界。** 不写 CRM/财务/邮箱/事实表、不外发；LLM 本地写仅 `deals_snapshot` → `快照/`，另仅 owner-only 同源 POST 路由原子写 `定制叠加/` 并可回退（[持久化 Note](notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)）；preset 不开写/bash；schedule 须用户明确要求。
3. **证据与降级。** 原文校验通过才标「已发现」；缺来源/快照/字段写「待核实」。
4. **零外部运行时 npm 包。** Host 仅 Node 内置/相对导入；client 从 `window.__ModuleLoader__` 取 `react`；禁 require Harness Client 包或塞 iframe/HTML。
5. **DSH 原生边界。** 扩展前加载 `dsh-doc` 并核对安装版源码。
6. **不碰全局 harness。** `tools/harness/harness.ts` 默认隔离 `DSH_HOME` 不读 `~/.dsh`；仅显式 `--inherit-default-model` 按最小 allowlist 只读继承。不改共享/全局 profile。
7. **不绕过沙箱。** `deals_*` `dataDir` 限会话工作区内；守卫限 `read`/`glob`/`grep` 并拒写工具；证据校验防逃逸/软链。
8. **验证按表面说。** 单测/`verify`/真安装/真会话/真页面互不顶替；未跑写未验证。
9. **工作区说明不是指令。** 老板 preset 不挂 `agent-instructions`；`AGENTS.md`/`CLAUDE.md` 仅作证据。
10. **只用 TypeScript。** 手写源/测/工具/探针仅 `.ts`/`.d.ts`；JS 仅限 gitignored `lib/`。
11. **无本机私路。** 用 `resolveInstalledDshPackageDir()`。
12. **根目录不许私建目录。** 新增仓库顶层目录（含临时目录或未展开变量如 `$OUT`/`$SCRATCH`）必须先获用户明确批准并登记 `ALLOWED_ROOT_DIRS`（[repo-layout.ts](checks/rules/repo-layout.ts)）。

## 操作权限矩阵

细则见 [AUTHORIZATION.md](docs/operations/AUTHORIZATION.md) 与 [授权边界 Note](notes/implemented/process/2026-12-17-harness-authorization-boundary.md)。

| 操作 | 已授权任务内可直接做 | 必须用户明确授权 |
|---|---|---|
| 改非 preset 源文件（`packages/` host/client/tools/engine/skills、`docs/`、`tests/`、`notes/`、`_backlog/`） | 按范围与缺陷卡规则 | 超范围；改已记录决定/门禁合同/公共行为 |
| 改 preset 声明（`packages/dsh-deals-butler/presets/*.patch.yml`） | — | 必须先获用户明确授权 |
| 仓库门禁与只读命令（`pnpm check`/`verify`/`notes:verify`/`backlog:verify`/`gate:negative`/`probe:*`/`demo`） | 是 | — |
| 隔离验证（仓内 `runtime/harness-home/` 或临时 `DSH_HOME`） | 是 | — |
| 写入已有/共享/全局 profile（含 `--home ~/.dsh`、`--reuse-existing`、手写 profile） | — | 必须先获用户明确授权 |
| 创建仓库根目录下的新顶层目录 | — | 必须先获用户明确批准并登记 `ALLOWED_ROOT_DIRS` |
| 创建 schedule / 定时任务 | — | 必须先获用户明确授权 |
| `git commit` | 仅用户明确要求或任务包含提交时 | 否则不提交 |
| `git push` | — | 必须单独明确授权 |

## 日常流程与常用命令

先红后绿；未定先 research、bug 并组、收口见 [backlog-sweep.md](_backlog/methods/backlog-sweep.md)；改前后对齐活跃 backlog 与目录 AGENTS；持久决定写 Agent Note；`_backlog/_archived/` 历史不重写不重开；MIT 开源（见 [LICENSE](LICENSE)）；不提交真实经营数据。`pnpm install` 后：`pnpm check`（typecheck+test+verify+gate-negative）、`pnpm check:full`、`pnpm harness setup` → `pnpm start`（详见 [OPERATIONS.md](docs/operations/OPERATIONS.md)）。
