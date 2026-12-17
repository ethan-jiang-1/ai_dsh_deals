# Agent Note: 开发用 TDD/BDD 宪章

Status: implemented

## Problem

仓库已经有测试、门禁和「先写失败样例」的目录规则，但它们分散在 `tests/AGENTS.md`、各 issue 卡的落地方法和评审习惯里。代码侧容易滑向「先实现、后补测试」；agent 侧的行为（工具输出、skill/persona、页面、路由）更容易被误当成文档或提示词改动，只用组件测试或静态阅读就宣布完成。需要把「先行为，后实现」提升为全仓常驻规则，并让 agent 行为也有与代码同等的红/绿证据。

## Decision

[CHARTER.md](../../../CHARTER.md) 是开发宪章：行为改动先写会失败的例子（代码测试、探针或 BDD 场景），再实现；测试描述行为与失败态，不锁实现。agent 行为按 Given/When/Then 写场景，确定性契约在 `tests/`/探针里断言 agent 实际看到的内容，纯模型行为只通过真实 preset 会话观察并记录未验证边界。

内化方式：

- 根 [AGENTS.md](../../../AGENTS.md) 把宪章列为常驻入口，并要求开始代码/agent 行为改动前加载 [deals-tdd-bdd skill](../../../.agents/skills/deals-tdd-bdd/SKILL.md)。
- `pnpm verify` 检查 `CHARTER.md` 存在且被根 AGENTS 路由；`pnpm gate:negative` 对删掉该路由做反证。
- `_backlog/AGENTS.md`、issue 落地方法与 `tests/AGENTS.md` 把红证据、BDD 场景和类级守卫写成收口条件。
- 每个行为类改动在卡的落地记录里同时留红命令/失败信号与绿证据；bug 卡继续用 `fix-evidence.red/green`。

## Alternatives considered

**只补一份测试规范文档。** 文档容易与日常流程脱节，也覆盖不到 agent 行为；拒绝。

**只加一个开发技能。** 技能按需加载，不是常驻约束；没有门禁与卡面凭证，容易被跳过。宪章仍保留技能作为执行入口，但由 AGENTS 路由和 verify 守卫兜底。

**只把 TDD 用在引擎算术。** 工具输出、skill/persona、host 载荷和页面同样是 agent 实际看到的行为；只测引擎会漏掉 agent 面的回归。拒绝。

**要求所有行为都跑真实模型会话。** 成本与稳定性不允许；确定性契约用可执行断言，纯模型行为才用真实会话。拒绝把所有面都变成模型评测。

## Consequences

- 每张行为卡多一步红样例与场景记录；纯文档/形状改动写明豁免理由。
- `pnpm verify` 与 `pnpm test` 会挡住宪章缺失、路由丢失和红样例外缺失的收口。
- 模型行为仍无法由单测证明；没有跑真实会话时，卡上必须写未验证边界。
- 用户的业务口径、品味和授权仍需用户决定，宪章不会把验收标准变成 agent 的自我批准。
