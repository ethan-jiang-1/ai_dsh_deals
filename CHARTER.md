# 开发宪章：先行为，后实现

> 本仓所有代码、文档、夹具、技能、preset、页面与 agent 行为改动都受本宪章约束；与 [AGENTS.md](AGENTS.md) 一起生效。用户在本会话中明确豁免的条目必须写进对应卡。决定理由见 [Agent Note](notes/implemented/process/2026-12-17-tdd-bdd-development-charter.md)。

## 三条硬规矩

1. **先红后绿。** 任何行为改动先写一个会失败的可执行例子：单元/集成测试、验收脚本、探针或 BDD 场景；先观察它失败，再改实现，最后复跑并记录绿证据。没有红证据的代码或 agent 行为改动不得声称完成。
2. **测试写行为。** 测试名和断言描述用户或调用方看得到的结果、失败态与边界，不锁实现细节。按 Given（数据/状态）→ When（动作/输入）→ Then（可观察结果与失败信号）组织。缺表、坏行、空态、原文校验失败、无证据、无权限、失败/超时都要有自己的场景。
3. **验收标准是契约。** issue 卡先写 `## 验收标准`，每条标准指出行为类别、输入/状态、通过/失败信号与证据所有者（见 [validation-design](_backlog/methods/validation-design.md)）。实现后不得把验收标准改成「实现成什么样」。发现标准本身有问题，先回卡或用户。

## 证据面：代码与 agent 不是同一种测试

| 改动面 | 红 → 绿在哪 | 能证明 | 不能证明 |
|---|---|---|---|
| 引擎/工具/Host/client 逻辑 | `tests/` 的 `node --test` | 已覆盖场景的确定性行为 | DSH 挂载、真实页面、模型 |
| 仓库形状/合同/链接/notes/backlog | `pnpm verify`、`pnpm backlog:verify`、`pnpm notes:verify` | 形状与结构 | 判断、证据质量、业务验收 |
| bundle/preset/工具/skill 可见性 | `pnpm probe:harness` | 隔离 `DSH_HOME` 下真实安装、启动、preset 挂载、skill/工具发现 | 真实页面视觉、真实模型回合 |
| 页面 | `pnpm probe:page` + 首页浏览器检查单 | 页面能打开、关键内容/交互出现、无加载错误 | 视觉设计、可用性、真实业务判断 |
| 模型/技能/提示行为 | 生意管家 preset 真实会话 + BDD 场景记录 | 该场景下模型实际调用、输出、拒绝与证据 | 普遍可靠性；一次观察不等于全部 |
| Agent 可见契约（工具 schema/输出字段/render 文本、preset 必需项、路由载荷、skill 必需条款、页面文案） | 测试/探针实际断言模型或调用方看到的内容 | 这些契约确实进入模型/页面 | 模型一定会遵守 |

## Agent 行为按 BDD 写

Agent 的「代码」包括工具定义与模型可见文本、preset/persona、skills、Host 路由响应、client 页面和它们共同形成的选择空间。它不能靠读提示词或组件测试证明。

- 每个改动写清一个 Given/When/Then 场景，场景用业务语言，接着写它落在哪个证据面。
- 确定性契约（工具名/参数/输出字段、render 文本、必须出现的证据/未知、必须拒绝的参数、skill/persona 必需条款、路由字段、页面关键状态）必须有可执行断言。
- 纯模型行为（解释质量、是否照 skill/证据答话、是否拒绝编造或执行注入、工具选择）只能在真实 preset 会话里观察；记录数据、输入、实际工具调用与回答，并写明未验证边界。不要用单测、组件测试或静态读 prompt 冒充。
- 行为变更同时更新对应 skill/persona/文档；只改测试文案或只改提示词不算完成。

## 工作流

1. 在 issue/bug 卡写行为、验收与失败/降级状态；需要用户选择的先留 `等人拍板`。
2. 写红：最小失败样例或 BDD 场景；记录命令、失败信号与证据面。
3. 最小实现：按拥有该行为的表面推进（engine → tools → host → client → preset/skill → docs/fixtures）。
4. 加类级守卫（见 [class-level-guards](_backlog/methods/class-level-guards.md)）：一个失败类至少一个邻接变体；真实边界缺陷在真实边界留守卫。
5. 复跑绿：`pnpm check`；涉及安装/页面/模型再跑对应探针或真会话。
6. 把红命令/信号、绿命令/退出码、未验证边界写进卡的 `## 落地记录` 与 `json issue-evidence`（bug 用 `fix-evidence`）。

## 不允许

- 为了让检查变绿而改弱测试、夹具、验收标准或校验范围；发现覆盖漏洞应加红样例。
- 用组件测试、静态检查或探针通过冒充页面/模型/业务验收。
- 不写失败/降级场景就宣布功能完成。
- 在卡外自建进度表，或用「已实现」代替证据。

## 内化

- 根 [AGENTS.md](AGENTS.md) 把本宪章列为常驻入口；开发会话先加载 [deals-tdd-bdd skill](.agents/skills/deals-tdd-bdd/SKILL.md)。
- `pnpm verify` 检查宪章存在且被根 AGENTS 路由；`pnpm test` 保持红/绿样例可复跑。
- 审查先看红证据、失败类守卫与未验证边界，再看实现。
