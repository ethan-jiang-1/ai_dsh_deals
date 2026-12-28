# Agent Note: 启动口令零审批——触发词与禁令住进最早可注入面

Status: implemented

## Problem

用户说「重启一下这个插件」时，agent 已经加载了 `deals-run`，却仍先调了 3 次 `plugin_manager` 的只读 `list_plugins`（`limit=100` 两页 + `offset=200` 一页）摸底「哪个 profile 装了插件」。DSH 0.3.0-rc.4 的 `plugin_manager` 在 `execute` 里对**每个 action**（含 `list_plugins`/`list_bundles`）都先 `approveEscalation` 到 `danger-full-access`（`dsh-plugin-manager/src/tools.ts:107-110`）。会话是 workspace-write + ask，于是用户看到三张英文授权卡（本会话 `approval/asked` seq 99/114/125，全部 allowed-once）。

同一失败类此前在 `ai_dsh_company` 的 BUG-759 修过一次：把触发词与零审批口令写进那个仓库的 `AGENTS.md` 顶部、skill `description` 和文本守卫。那次修法是仓库本地的，本仓没有同步，于是复发；本仓旧守卫只锁「只出 URL / 不 --open / 验证后再报告」，不锁「启动前不先摸底」。另外 `tools/harness/harness.ts` 没有固定 pnpm store：workspace-write 沙箱写不了 `~/Library/pnpm/store`，pnpm 会退回仓库 store 并拒绝从另一 store 链接的 node_modules（`ERR_PNPM_UNEXPECTED_STORE`），使「都在 workspace 里」的 `pnpm harness setup` 仍然卡住。

## Decision

- 零审批启动口令写进本仓最早可注入面：`AGENTS.md` 顶部（每个会话必读）与 `deals-run` 的 `description`（`available_skills` 摘要，未加载正文即可见）：用户说「启动/重启一下这个插件」→ 第一动作直接 `pnpm harness setup` → 后台 `pnpm start`；不先调 `plugin_manager`/`cordis_inspect`、不加载 `dsh-doc`、不传 `sandbox_permissions`；只回验证过的 URL，不 `--open`。
- `deals-run` 正文新增「零审批（硬）」：`plugin_manager` 的每个 action 都会 `approveEscalation` 到 danger-full-access，`list_plugins` 也弹卡；「先只读查一下」不是借口，profile 固定是 `runtime/harness-home/` 的 `business-butler`。
- `tools/harness/harness.ts` 给所有 `dsh` 子进程设 `pnpm_config_store_dir=<repo>/.pnpm-store`：一个仓库内 store，在不在 workspace-write 沙箱里跑 `setup` 都一致，不再出现 `ERR_PNPM_UNEXPECTED_STORE`。
- 永久守卫：`tests/tools/zero-approval-startup.contract.test.ts`（AGENTS.md 顶部顺序、skill `description` 与正文的文本契约）与 `tests/tools/harness.tooling.test.ts` 的 store pin 断言；两者都先红后绿。

## Alternatives considered

- **改 DSH 的 `plugin_manager`，让只读 action 不升权。** 改的是全局安装的 DSH（越过「不碰全局 harness」的边界），DSH 升级还会覆盖；只能作为上游建议，不能作为本仓修复。
- **把会话权限预设调到 danger-full-access，或让用户点允许。** 用户已明确拒绝「要授权和批准」；新会话默认又是 workspace-write + ask，会复发。
- **只在 `deals-run` 正文里写禁令。** 正文要加载 skill 才看得到；摘要与 `AGENTS.md` 没有触发词时模型会先做别的（company BUG-759 的根因）。
- **每次启动前清掉 profile 的 `node_modules` 绕过 store mismatch。** 破坏性、慢，而且下次换回全局 store 还会复发。
- **把 storeDir 写进 profile 的 `pnpm-workspace.yaml`。** 只治这一份 profile；`tools/harness/harness.ts` 对所有 `--home` 都生效。

## Consequences

- 用户说「启动/重启一下这个插件」时，模型在加载 skill 之前就能看到「第一动作 `pnpm harness setup`、不先 `plugin_manager`」；`deals-run` 正文给出完整 playbook。
- 文本守卫只能证明口令住在了正确的位置；模型是否照做仍要看真实会话的 `approval/asked`。本轮没有开新的真实会话复核，只修了合同与守卫。
- harness 的 pnpm 安装都写仓库 `.pnpm-store`（gitignored）；不再写全局 `~/Library/pnpm/store`。默认 `pnpm install` 在仓库根也用同一个 store。
