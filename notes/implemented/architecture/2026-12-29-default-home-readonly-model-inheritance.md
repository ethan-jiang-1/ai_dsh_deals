# Agent Note: 默认隔离 harness 优先只读继承内置 DeepSeek 并按需回退

Status: implemented

## Problem

在 [2026-12-22 显式 opt-in Note](2026-12-22-model-credential-inheritance-opt-in.md) 落地后，用户在自己已配好 `~/.dsh` 的机器上直接运行 `pnpm start` 却每次都看到「请选择模型」、发送即报 `MISSING_CREDENTIAL`，需要手工填写模型或记忆 `--inherit-default-model` 参数，严重阻塞新用户开箱体验。此外，若直接盲目跟随 `~/.dsh/profiles/web/cordis.patch.yml` 的 `agent-default-model`，当用户个人 `web` profile 切换到第三方外置插件（如 `dsh-agy-link`）时，独立「生意管家」壳会被带入十余个第三方模型，而不是继承 DSH 内置的 2 模型 DeepSeek provider（`deepseek-official`：`DeepSeek-V4.1-Flash` / `DeepSeek-V4-Pro`，或 `deepseek-account`）。同时，在回退使用外置 `dsh-agy-link` 时，旧的 `mcpBridge: false` 会让外置 `agy` 会话看不到 `deals_*` 工具。

## Decision

1. **按 home 边界区分默认继承策略（`tools/harness/inherit-policy.ts` + `tools/harness/harness.ts`）：**
   - 仅仓库默认隔离目录 `runtime/harness-home/`（`defaultHome: true`）在 `pnpm start` 时默认以只读方式继承 `~/.dsh`（继续保留最小 allowlist、零写入 `~/.dsh`、`0600` 原子写与日志零密钥）；`--no-inherit-model` 与 `DEALS_INHERIT_DEFAULT_MODEL=0` 仍优先禁用。
   - 任何显式 `--home <dir>`（包括无密钥浏览器探针与 CI）均保持 `defaultHome: false`，默认绝不读取 `~/.dsh`，只有显式 `--inherit-default-model` 或 `DEALS_INHERIT_DEFAULT_MODEL=1` 才继承。
2. **优先继承 DSH 内置 2 模型 DeepSeek provider（`tools/harness/default-model-inherit.ts` + `tools/harness/harness.ts`）：**
   - `harness.ts start` 调用 `prepareInheritedModelOverlay(..., { preferBuiltinDeepSeek: true })`；显式 `overrideProvider`/`overrideModel` 仍具最高优先级。
   - `preferBuiltinDeepSeek` 先只读探测 `~/.dsh/.credentials.yaml`：若 `agent-default-model` 为 `deepseek-account` 且存在 `deepseek-account-platform/*` 记录则保留 `deepseek-account`；否则若存在 `DEEPSEEK_API_KEY`（或 `~/.dsh` `llm-deepseek` 自定义 `apiKeyEnv`）则优先选择内置 `deepseek-official`（保留用户已选 DeepSeek 模型与 `reasoningEffort`，否则默认 `deepseek-flash`，仅复制该 key）；若无官方 key 但存在 `deepseek-account-platform/*` 记录则选择 `deepseek-account`；两者都不存在时再回退到 `~/.dsh` 的 `agent-default-model`（如 `llm-pi-ai` 或外置插件）。
   - 未选外置插件时自动清理 `<targetHome>/profiles/<targetProfile>/.inherited-providers`，保证独立壳不残留旧的第三方 provider 副本。
3. **回退到外置 `dsh-agy-link` 时启用会话级 ACP 反向工具桥与指令转发（`tools/harness/default-model-inherit.ts`）：**
   - 将 `AGY_ISOLATED_OVERRIDES` 固定为 `mcpBridge: true`、`mcpConfigScope: 'acp'`（不写入磁盘 `~/.gemini/config/mcp_config.json`）、`mcpBridgeScope: 'all'`（仅暴露当前 DSH `deals` preset 经 `ctx.tools.restrict`/`guard` 放行的工具）、`forwardSystemPrompt: true`，同时继续锁定 `imageTool: false`、`askTool: false`、`syncAccountCustomizations: false`。
   - 复制 `~/.dsh/agy-link/runtime-overrides.json` 时合入 `AGY_ISOLATED_OVERRIDES`，防止用户原配置反向关闭桥接或改回 `global`，同时保留 `selectedModels`、`defaultEffort`、`orchestratorPlannerModel` 等偏好；非合法 JSON 时安全降级仅写安全覆写对象。

## Alternatives considered

**继续要求用户显式传 `--inherit-default-model`。** 每次另开对话启动 `pnpm start` 仍需用户重新配置或记住 CLI 参数，真实开箱体验不可接受；拒绝。

**所有 home（含临时探针 `--home`）默认读取 `~/.dsh`。** 会破坏无密钥探针与 CI 的隔离确定性，并把宿主凭据带进测试临时目录；拒绝。

**盲目跟随 `profiles/web/cordis.patch.yml` 的第三方 `agent-default-model`。** 当用户个人 `web` profile 使用 `dsh-agy-link` 等第三方插件时，独立「生意管家」会被拉入无关模型列表并偏离 DSH 默认的 2 模型 DeepSeek 体验；改为内置 DeepSeek 优先、无凭据再回退。

**保持 `dsh-agy-link` 回退时的 `mcpBridge: false`。** 在无 DeepSeek 凭据回退到 `dsh-agy-link` 时模型看不到 `deals_*` 确定性算账工具与角色指令；改用会话级 `mcpConfigScope: 'acp'` 既不污染磁盘全局 MCP 注册表，又让 `deals` preset 守卫下的工具真正可调用。

## Consequences

- 本机已有 `DEEPSEEK_API_KEY`（或 DeepSeek 账号登录）的用户直接运行 `pnpm start` 即可开箱使用 DSH 内置 2 模型 DeepSeek（`DeepSeek-V4.1-Flash` / `DeepSeek-V4-Pro`）与 `deals_*` 工具，不再出现「请选择模型」、`MISSING_CREDENTIAL` 或被带入无关第三方模型；无 DeepSeek 凭据时按原 `agent-default-model` 回退；显式传 `--no-inherit-model` 仍可干净进入首屏并在设置中配置。
- 自定义 `--home` 探针与 CI 保持 100% 无密钥隔离；`~/.dsh` 依然严格只读、零写入。
- 前序 [2026-12-22 显式 opt-in Note](2026-12-22-model-credential-inheritance-opt-in.md) 保留为历史决定并回链本文。
- 未验证边界：除 `dsh-agy-link` 外的其它第三方自定义外部 provider 插件尚未逐一做真实模型端到端工具调用联调；`deepseek-account` 仅以单测覆盖，未在本机无账号记录环境下做真实账号回合联调。
