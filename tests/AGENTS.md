# AGENTS.md — keyless 回归

`tests/` 只跑 Node 内置测试运行器（`node:test`）执行 TypeScript 测试，不引入 vitest/jest；不调模型、不连网、不启真实 DSH。测试证明确定性行为，不证明真实页面/模型/安装。

测试布局、覆盖与入口见 [README.md](README.md)；本页只放写测试的规则。

## 规则

- 行为改动先写失败样例/邻接变体/负控，再修；类级守卫按 `_backlog/methods/class-level-guards.md`。
- **测试文件命名（repo 规矩）**：新测试统一 `<subject>.<type>.test.ts`，`type` 取 `unit` / `contract` / `client` / `host` / `e2e` / `tooling`；这样 `tests/**/*.<type>.test.ts` 可以直接过滤某一类测试资产。沿用本仓 `node:test` 的 `.test.ts` 入口；DSH 的 `.client.spec.ts` / `.host.spec.ts` / `.e2e.ts` 是同一分类思路。既有未带 type 的 `*.test.ts` 保持原路径，不批量改名（避免打断历史卡和 `fix-evidence` 引用）；新增测试必须带 type。
- 测试名和断言描述 Given/When/Then 行为、失败态与边界，不锁实现。agent 可见行为（工具输出、skill/persona 条款、host 载荷、页面）在对应测试面断言实际进入模型/页面的内容；纯模型行为留给真实 preset 会话观察。见 [开发宪章](../CHARTER.md)。
- 用 `deals-workspace/` 夹具；不要为了让测试变绿静默改夹具（规则见 [deals-workspace/AGENTS.md](../deals-workspace/AGENTS.md)）。
- 工具测试用 fake host；client 测试用 vm/ReactDOMServer；真实 DSH 安装/页面在 `probes/`。
- 测试必须确定、可重复、无真实经营数据；不写 token/凭据。
- 测试与源码一样只用 TypeScript；`pnpm test` 会先 `pnpm build`（client 测试读 `lib/client/index.js`）；`pnpm check` 还会跑 typecheck、verify 与 gate-negative。
- 有状态 client 组件不能只交 SSR 首屏快照：用 [client-hooks.ts](helpers/client-hooks.ts) 的 `mount()` 及其 `root.act()`/`root.setProps()` 覆盖 initial、同 id refresh、edit→revert、reset 与 open/close；协议见 [README.md](README.md)。
