# 开发宪章：先行为，后实现

> 本仓所有代码、文档、夹具、技能、preset、页面与 agent 行为改动都受本宪章约束；与 [AGENTS.md](AGENTS.md) 一起生效。用户在本会话中明确豁免的条目必须写进对应卡。决定理由见 [Agent Note](notes/implemented/process/2026-12-17-tdd-bdd-development-charter.md)。

## 三条硬规矩

1. **先红后绿。** 行为改动先写会失败的可执行例子（单测/验收脚本/探针/BDD 场景），先看它失败，再改实现，再复跑记绿；没有红证据不得声称完成。
2. **测试写行为。** 断言描述用户/调用方看得到的结果、失败态与边界，不锁实现细节；按 Given（数据/状态）→ When（动作/输入）→ Then（可观察结果与失败信号）写。缺表、坏行、空态、原文校验失败、无证据、无权限、失败/超时都要有场景。
3. **验收标准是契约。** issue 先写 `## 验收标准`，每条指出行为类别、输入/状态、通过/失败信号与证据所有者（[validation-design](_backlog/methods/validation-design.md)）。实现后不得改标准；发现标准有问题先回卡或用户。

## 证据面：代码与 agent 不是同一种测试

| 改动面 | 红→绿在哪 | 能证明 | 不能证明 |
|---|---|---|---|
| 引擎/工具/Host/client 逻辑 | `tests/` `node --test` | 已覆盖场景的确定性行为 | DSH 挂载、真实页面、模型 |
| 仓库形状/合同/链接/notes/backlog | `pnpm verify`/`backlog:verify`/`notes:verify` | 形状与结构 | 判断、证据质量、业务验收 |
| bundle/preset/工具/skill 可见性 | `pnpm probe:harness` | 隔离 `DSH_HOME` 真安装/启动/挂载/发现 | 真实页面视觉、真实模型回合 |
| 页面 | `pnpm probe:page` + 浏览器检查单 | 页面能打开、关键内容/交互出现 | 视觉设计、可用性、真实业务判断 |
| 模型/技能/提示行为 | 生意管家 preset 真实会话 + BDD 记录 | 该场景下实际调用/输出/拒绝与证据 | 普遍可靠性；一次观察不等于全部 |
| Agent 可见契约（tool schema/字段/render/preset/路由/skill/文案） | 测试/探针实际断言模型或调用方看到的内容 | 契约确实进入模型/页面 | 模型一定会遵守 |

## Agent 行为按 BDD 写

Agent 的「代码」包括工具定义与模型可见文本、preset/persona、skills、Host 路由响应、client 页面及其选择空间，不能靠读 prompt 或组件测试证明。

- 每个改动写清一个业务语言的 Given/When/Then 场景，并写明落在哪个证据面。
- 确定性契约（工具名/参数/输出字段、render 文本、证据/未知、必拒参数、skill/persona 必需条款、路由字段、页面关键状态）必须有可执行断言。
- 纯模型行为（解释质量、是否照 skill/证据答话、拒绝编造/注入、工具选择）只能在真实 preset 会话里观察：记录数据、输入、实际工具调用与回答，并写未验证边界。不要用单测/组件测试/静态读 prompt 冒充。
- 行为变更同时更新 skill/persona/文档；只改测试文案或只改提示词不算完成。

## 工作流

1. 在卡写行为、验收与失败/降级状态；需用户选择先留 `等人拍板`。
2. 写红：最小失败样例或 BDD 场景，记录命令/失败信号/证据面。
3. 最小实现：engine → tools → host → client → preset/skill → docs/fixtures。
4. 加类级守卫（[class-level-guards](_backlog/methods/escape-surface.md)）：一个失败类至少一个邻接变体；真实边界缺陷在真实边界留守卫。
5. 复跑绿：`pnpm check`；涉及安装/页面/模型再跑对应探针/真会话。
6. 把红命令/信号、绿命令/退出码、未验证边界写进 `## 落地记录` 与 `json issue-evidence`（bug 用 `fix-evidence`）。

## 不允许

- 为了让检查变绿而改弱测试、夹具、验收标准或校验范围；发现覆盖漏洞应加红样例。
- 用组件测试/静态检查/探针通过冒充页面/模型/业务验收。
- 不写失败/降级场景就宣布完成；在卡外自建进度表；用「已实现」代替证据。

## 内化

- 根 [AGENTS.md](AGENTS.md) 把本宪章列为常驻入口；开发会话先加载 [deals-tdd-bdd skill](.agents/skills/deals-tdd-bdd/SKILL.md)。
- `pnpm verify` 检查宪章存在且被根 AGENTS 路由；`pnpm test` 保持红/绿样例可复跑。
- 审查先看红证据、失败类守卫与未验证边界，再看实现。
