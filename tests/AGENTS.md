# AGENTS.md — keyless 回归

`tests/` 只跑 Node 内置测试运行器（`node:test`）执行 TypeScript 测试，不引入 vitest/jest；不调模型、不连网、不启真实 DSH。测试证明确定性行为，不证明真实页面/模型/安装。

测试布局、覆盖与入口见 [README.md](README.md)；本页只放写测试的规则。

## 规则

- 行为改动先写失败样例/邻接变体/负控，再修；类级守卫按 `_backlog/methods/escape-surface.md`。
- **边界断言要成对**：阈值/区间/排序类行为至少断言「恰好等于」与「刚好两侧」；声称覆盖边界时，须用比较符翻转实测对应断言会红（`pnpm test:teeth` 的 canary 或等价红证），不能只凭 `pnpm test` 全绿。
- 深模块临时拷贝过滤严禁写 `!src.includes('/lib')`（会误删 `src/engine/*/lib/`），须用 `/\/packages\/[^/]+\/lib(\/|$)/` 精确跳过构建产物；中止测试禁止在异步 setup 前盲写 `setTimeout(() => abort(), 20)`，应在 port/activation 回调内确定性触发。
- **零临时复现目录与 `knownBug()`**：禁止创建 `tests/repro/` 或 `_repro/`。只报不修阶段，确定性缺陷用 [helpers/xfail.ts](helpers/xfail.ts) 的 `knownBug('BUG-NNN', ...)` 挂在所属正式测试文件里（修好后 `XPASS` 自动红灯逼你转正）；跨边界缺陷写参数化探针命令进卡内 `## 复现`。归档卡不得残留 `knownBug()`（`checks/rules/test-architecture.ts` 硬拦）。
- **测试文件命名（repo 规矩）**：新测试统一 `<subject>.<type>.test.ts`，`type` 取 `unit` / `contract` / `client` / `host` / `e2e` / `tooling`，且**禁止按历史批次命名**；历史遗留白名单已全量清零；`BATCH_TEST_NAME_RE` 拦截任意位置出现的 `bugfix`/`hunt*`/`repro`/`vN`/`waveN`/`wN`/`phaseN`/`hardening`/`seven-gaps`；因合并/改名导致归档卡外键变更时登记 `CONSOLIDATED_GUARD_REDIRECTS`（不重写 `_archived/`）。
- 测试名和断言描述 Given/When/Then 行为、失败态与边界，不锁实现。agent 可见行为（工具输出、skill/persona 条款、host 载荷、页面）在对应测试面断言实际进入模型/页面的内容；纯模型行为留给真实 preset 会话观察。见 [开发宪章](../CHARTER.md)。
- 用 `deals-workspace/` 夹具；不要为了让测试变绿静默改夹具（规则见 [deals-workspace/AGENTS.md](../deals-workspace/AGENTS.md)）。
- 工具测试用 fake host；client 测试用 vm/ReactDOMServer；真实 DSH 安装/页面在 `probes/`。
- 测试必须确定、可重复、无真实经营数据；不写 token/凭据。
- 测试与源码一样只用 TypeScript；`pnpm test` 与 `pnpm test:raw` 均经 `tools/test/run-tests.ts`（`--raw` 跳过遥测/预算）施加共享并发上限与幂等 `nice 10` 让路（`DEALS_TEST_WORKERS`/`DEALS_TEST_NICE` 可覆盖）；`pnpm check` 还会跑 typecheck、verify 与 gate-negative。
- 有状态 client 组件不能只交 SSR 首屏快照：新测试优先用真 React 19 `renderToStaticMarkup` 结合纯 store 状态机测试或轻量局部驱动覆盖 initial、同 id refresh、edit→revert、reset、视角/页签切换与 open/close；[client-hooks.ts](helpers/client-hooks.ts) 导入数已被 `client-hooks-ratchet` 冻结在 `<= 12`，**严禁新增导入**，协议见 [README.md](README.md)。
