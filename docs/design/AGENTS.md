# AGENTS.md — 设计与合同子目录

本目录是 `docs/` 里最复杂的合同层：架构、数据合同、证据规则。写或改这里的任何文件前，先读 [docs/AGENTS.md](../AGENTS.md) 与 [notes/README.md](../../notes/README.md)。

## 事实归属

文件与索引见 [README.md](README.md)；所有权：ARCHITECTURE 结构/DSH 映射，DATA-CONTRACT 数据/规则，EVIDENCE 证据/降级。决定理由写 [notes/](../../notes/README.md)，未决问题写 [_backlog/](../../_backlog/README.md)。

## 改动同步

- 改数字/规则：先改 `packages/dsh-deals-butler/src/engine/` 与 `tests/engine/`，同步 `DATA-CONTRACT.md`、`EVIDENCE.md`、`deals-workspace/`、`规则.json`、相关 skills；口径变化另按 `notes/` 记录决定理由。
- 改表格字段/解析：同步 `DATA-CONTRACT.md`、`EVIDENCE.md`、`deals-workspace/`、`tests/engine/`、`presets/deals/skills/deals-data-contract/SKILL.md`。
- 改 DSH 结构/工具/路由：同步 `ARCHITECTURE.md`、`docs/operations/OPERATIONS.md`、`packages/dsh-deals-butler/` 对应目录 `AGENTS.md` 与测试。
- DSH 事实必须按运行版本核对（`dsh-doc`、运行版本文档/源码）；不凭记忆写“DSH 支持/记录了什么”。
- 只读边界：V0.1 不写 CRM/财务/邮箱、不对外发送、不生成对外文件；不要把未来能力写成现在时。

## 验证

- `pnpm check` 必须绿；涉及工具/preset/skill 安装的改动加 `pnpm probe:harness`；页面相关按 [verification/VERIFICATION.md](../verification/VERIFICATION.md) 记录实际证据与未验证边界。
- 合同变化要能对应到测试或明确的“未验证”记录；不要把文档写成愿望清单。
- 不粘贴真实经营数据、token 或密钥。
