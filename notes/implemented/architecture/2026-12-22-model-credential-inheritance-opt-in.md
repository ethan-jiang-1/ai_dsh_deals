# Agent Note: 模型与凭据继承改为显式 opt-in 与最小 allowlist

Status: implemented

> 2026-12-29 更新：仓库默认隔离 `runtime/harness-home/` 的 `pnpm start` 已改为默认自动只读继承 `~/.dsh` 当前默认 provider（自定义 `--home` 仍严格默认不继承），且 `dsh-agy-link` 启用会话级 ACP 工具桥与指令转发；见 [新 Note](2026-12-29-default-home-readonly-model-inheritance.md)。下文保留为历史决定。

## Problem

[2026-12-21 默认模型继承 Note](2026-12-21-default-model-inheritance-and-workbench-elevation.md) 让默认 `pnpm start` 直接读取 `~/.dsh` 并复制全部非宿主认证凭据到仓库 `runtime/harness-home/`。这把「日用 DSH 的登录态」默认带进开发目录，与根 `AGENTS.md` 的「不碰全局 harness」、README 的「复用登录态需明确授权」以及 tools/AGENTS 的「默认不读取真实凭据」相互冲突；实际 runtime 里已出现 27,620B 的 `.credentials.yaml` 副本。即使该文件 0600 且 gitignored，默认读取与整份复制也不是授权，更不该是 fresh agent 的默认动作。

## Decision

1. **默认不继承。** `tools/harness/harness.ts` 只在显式 `--inherit-default-model` 或 `DEALS_INHERIT_DEFAULT_MODEL=1` 时调用继承；`--no-inherit-model` 与 `DEALS_INHERIT_DEFAULT_MODEL=0` 优先。默认隔离 home 与自定义 `--home` 使用同一策略，不再因 `isolatedHome` 自动读取 `~/.dsh`。策略由 `tools/harness/inherit-policy.ts` 单一 owner 导出，测试直接覆盖默认、显式 flag、环境变量与禁用优先级。
2. **只复制当前默认 provider 需要的最小凭据。** `tools/harness/default-model-inherit.ts` 只把选中 provider 的配置写进 overlay：`deepseek-official` 只取 `llm-deepseek`（`apiKeyEnv` 缺省为 `DEEPSEEK_API_KEY`），`deepseek-account` 只取 `llm-deepseek-account`，pi-ai provider 只保留 `llm-pi-ai.providers[provider]`。credentials 只复制这些配置声明的 `apiKeyEnv` ref，以及 `deepseek-account-platform/*` 或 `llm-pi-ai/<provider>` 的授权 record；其他 refs/records（MCP、其他 provider、宿主认证）不复制。没有默认 provider 时即使源有凭据也不复制、不生成 overlay。
3. **显式继承仍是只读源、最小目标写入。** 继续零写入 `~/.dsh`，目标 `.credentials.yaml` 与 overlay 使用 0600 原子写，日志/摘要零密钥。外部 provider 插件（如 `dsh-agy-link`）只在显式 opt-in 下以 host-only 文件副本暂存；其授权若不在已知 scope 内，需要在隔离 harness 重新登录。`pnpm start` 默认只在设置里登录/配置 API key。
4. **文档与门禁同变。** README、OPERATIONS、tools/README、tools/AGENTS 与根 AGENTS 统一为「默认不读 `~/.dsh`；显式 opt-in 才按最小 allowlist」；新增 `harness-inherit-policy.tooling.test.ts` 与 default-model-inherit 的 allowlist 正反例，保留凭据不进日志的断言。

## Alternatives considered

**保留默认继承，只把 README 改成警告。** 仍会在 fresh agent 的默认 `pnpm start` 中复制凭据；文档警告不能替代授权，拒绝。

**默认继承但只复制 refs，不复制 records。** 会让 `deepseek-account`/pi-ai OAuth 登录态失效，仍然读取了用户没有授权的 refs；不如显式 opt-in 与 allowlist 清晰，拒绝。

**彻底删除继承功能。** 用户确实需要在隔离 harness 中复用本机默认模型，显式 opt-in 能保留该便利且把授权放回用户；不选删除。

## Consequences

- 默认 `pnpm start` 不再读取 `~/.dsh/.credentials.yaml`，也不生成 `inherited-model.patch.yml`；首次跑模型前需在设置里登录/配置 API key，或显式加 `--inherit-default-model`。
- 显式继承只覆盖当前默认 provider 的最小引用；其他 provider、MCP 与外部插件的授权不会被带入。外部 provider 可能需要重新登录。
- 旧的 [默认继承 Note](2026-12-21-default-model-inheritance-and-workbench-elevation.md) 保留为历史决定并回链本文；不再用「默认自动继承」描述现状。
- 未验证边界：真实第三方 provider 的全部凭据 scope 尚未逐一枚举；显式 opt-in 的真实模型回合仍不在本机无密钥探针内。
