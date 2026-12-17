# AGENTS.md — 生意管家插件包

本目录是唯一自写 DSH bundle `@local/dsh-deals-butler`。改包内任何文件前先加载 `dsh-doc`，按运行版本核对 DSH 机制；不要凭记忆写扩展代码。

包结构与职责见 [README.md](README.md)；子目录指令见下。

## 改动顺序

1. 数字/规则先改 `src/engine/` 与 `tests/engine/`，再改 tools → host → client → presets/skills。
2. 数据结构变化同步 `docs/design/DATA-CONTRACT.md`、`docs/design/EVIDENCE.md`、`deals-workspace/` 夹具与相关 skills。
3. 改完跑 `pnpm test`、`pnpm check`；安装/preset/工具/skill 改动加 `pnpm probe:harness`；client/页面改动加 `pnpm probe:page` 或按 `docs/verification/VERIFICATION.md` 记录未验证边界。

## 公共行为与授权

- `deals_*` 工具名/参数/输出 schema、Host 路由响应、包导出、数据文件格式、bundle/preset 可见名称是公共行为；新增/删除字段或改承诺语义需用户明确授权。
- `presets/*.patch.yml` 是矩阵右侧；没有用户明确授权不改。不要挂 fs write/edit/bash、`agent-instructions` 或对外发送工具；preset 必须保持只读 fs、`includeDefaultRoots: false`、隔离 compaction、schedule 只在用户明确要求时使用。
- 新增工具通常不需要改 preset 的 `deals-tools` 行（它挂载整个工具插件）；但工具名/参数/输出是公共行为，仍按上面授权。
- 新增/删除 preset 强制 skill 会改 `checks/verify.mjs` 的 `required`（门禁/验收合同），需用户授权。

## 子目录指令

- [src/engine/AGENTS.md](src/engine/AGENTS.md)
- [src/client/AGENTS.md](src/client/AGENTS.md)
- [src/host/AGENTS.md](src/host/AGENTS.md)
- [src/tools/AGENTS.md](src/tools/AGENTS.md)
- [presets/AGENTS.md](presets/AGENTS.md)
- [presets/deals/skills/AGENTS.md](presets/deals/skills/AGENTS.md)
