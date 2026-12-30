# AGENTS.md — 生意管家插件包

本目录是唯一自写 DSH bundle `@local/dsh-deals-butler`。改包内任何文件前先加载 `dsh-doc`，按运行版本核对 DSH 机制；不要凭记忆写扩展代码。

包结构与职责见 [README.md](README.md)；子目录指令见下。

## 改动顺序

1. 数字/规则先改 `src/engine/` 与 `tests/engine/`，再改 tools → host → client → presets/skills。
2. 数据结构变化同步 `docs/design/DATA-CONTRACT.md`、`docs/design/EVIDENCE.md`、`deals-workspace/` 夹具与相关 skills。
3. 改完跑 `pnpm test`、`pnpm check`；安装/preset/工具/skill 改动加 `pnpm probe:harness`；client/页面改动加 `pnpm probe:page`；连接器托管/模拟 MCP/混合账本改动加 `pnpm probe:connector`（独立 opt-in 探针，不在 `pnpm check:full` 内），并按 `docs/verification/VERIFICATION.md` 记录未验证边界。

## 公共行为与授权

- `deals_*` 工具名/参数/输出 schema、Host 路由响应、包导出、数据文件格式、bundle/preset 可见名称是公共行为；新增/删除字段或改承诺语义需用户明确授权。
- `presets/*.patch.yml` 是矩阵右侧；没有用户明确授权不改。不要挂 fs write/edit/bash、`agent-instructions` 或对外发送工具；preset 必须保持只读 fs、`includeDefaultRoots: false`、隔离 compaction、schedule 只在用户明确要求时使用。
- 新增工具通常不需要改 preset 的 `deals-tools` 行（它挂载整个工具插件）；但工具名/参数/输出是公共行为，仍按上面授权。
- 新增/删除 preset 强制 skill 会改 `checks/verify.ts` 的 `required`（门禁/验收合同），需用户授权。

## 注释纪律

- **只写“为什么”与外键**：注释只记录反直觉不变量、协议/兼容边界与真实存在的 `BUG-NNN` 外键；勿机械剥除有效 `BUG-NNN`（详见 [负知识 Note](../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)）。
- **禁留第二事实源（L2 零容忍硬拦）**：禁止 `.ts` JSDoc 中的 `@param/@returns/@type/@typedef {type}`（`no-jsdoc-type-tags`）、禁止 `@ts-ignore`/`@ts-expect-error`/`@ts-nocheck`（`no-ts-suppression`）、禁止悬空或编造 `BUG-NNN`（`no-dangling-bug-ref`）。
- **禁写噪音与过期叙事**：不写复述函数名/签名的流水账、不留注释掉的死代码；改签名、阈值或状态机时同步审视相邻注释，与实现矛盾时立即删改而非叠加补丁。

## 子目录指令

- [src/engine/AGENTS.md](src/engine/AGENTS.md)
- [src/client/AGENTS.md](src/client/AGENTS.md)
- [src/host/AGENTS.md](src/host/AGENTS.md)
- [src/tools/AGENTS.md](src/tools/AGENTS.md)
- [presets/AGENTS.md](presets/AGENTS.md)
- [presets/deals/skills/AGENTS.md](presets/deals/skills/AGENTS.md)
