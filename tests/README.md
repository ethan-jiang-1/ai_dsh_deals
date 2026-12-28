# tests/ · keyless 回归

这里的测试是 TypeScript（`.test.ts`），依赖 Node 内置模块（Node 原生 TS stripping）、仓库夹具和根 devDependencies（`typescript`、`yaml`，以及组件渲染用的 `react`/`react-dom`）；不调模型、不连网、不启真实 DSH。`pnpm test` 会先 `pnpm build`，因为 client 测试读取编译后的 `lib/client/index.js`。

| 目录 | 覆盖 |
|---|---|
| [engine/](engine/) | CSV/xlsx、金额/基点、M1/M2/M5、证据降级、周快照、原文读取 |
| [tools/](tools/) | `deals_*` 工具注册、输出可渲染、参数边界、harness profile 保护与数据默认值；缺陷卡 CLI 的取号/索引/来源/复现文件 |
| [host/](host/) | Host 只读路由、owner 校验、数据目录解析 |
| [client/](client/) | client 模块的 slot 注册、本地化键、纯 view-model 与 ReactDOMServer 组件渲染（空态/风险排序/刷新失败） |
| [checks/](checks/) | 门禁正反例：backlog issue/bug 形状与 evidence/审查、Agent Note 格式、开发宪章路由、被跟踪文件卫生、模块说明符扫描 |
| [probes/](probes/) | 页面探针参数/脱敏/访问失败诊断的纯函数合同，以及 `deals-run` skill 与运行手册的 URL 验证要求 |
| [helpers/](helpers/) | 测试夹具与公共运行时（如内存 xlsx 工作簿、有状态 React hook `client-hooks.ts`、受控 `knownBug()` `xfail.ts`；不由测试运行器直接执行） |

演示/测试夹具在根 [deals-workspace/](../deals-workspace/README.md)。测试入口 = 根 `package.json` 的 `test`（先编译，再由 `tools/test/run-tests.ts` 经 `tools/test/cpu-budget.ts` 统一限制并发为 `max(1, min(4, floor(cores / 2)))` 并幂等降为 `nice 10`，经 `tools/test/compile-cache.ts` 在未显式配置时按项目级注入 `NODE_COMPILE_CACHE`，再调用 `node --test` 输出单行 `health:` 耗时/`xfail` 遥测与预算检查；`pnpm test:raw` 经 `tools/test/run-tests.ts --raw` 复用同一并发上限、优先级让路与编译缓存，只省略横幅/遥测/预算检查；`DEALS_TEST_WORKERS` 可覆盖并发上限，`DEALS_TEST_NICE` 可调整或设 `0`/`off` 关闭优先级让路，`NODE_DISABLE_COMPILE_CACHE=1` 或 `NODE_COMPILE_CACHE=""` 可关闭编译缓存——CPU 预算为同机多仓共享稳定性而做的主动让路）。大规模墙钟基准在 [benchmarks/scale-bench.ts](../benchmarks/scale-bench.ts)（`pnpm bench`）。

**新测试命名与归属规矩：** `<subject>.<type>.test.ts`，`type` 取 `unit` / `contract` / `client` / `host` / `e2e` / `tooling`；禁止新建 `bugfix`/`hunt`/`repro`/`vN`/`waveN`/`wN`/`phaseN`/`hardening`/`seven-gaps` 等按历史批次命名的文件，一律归入被测模块或通用不变量族（[tool-contract.contract.test.ts](tools/tool-contract.contract.test.ts)、[connector-state-machine.client.test.ts](client/connector-state-machine.client.test.ts)、[deal-economics-invariants.contract.test.ts](engine/deal-economics-invariants.contract.test.ts)、[guard-boundary-matrix.tooling.test.ts](tools/guard-boundary-matrix.tooling.test.ts)、[performance-budget.contract.test.ts](engine/performance-budget.contract.test.ts)）。历史遗留白名单已清零；归档卡外键由 `CONSOLIDATED_GUARD_REDIRECTS` 重定向校验。

keyless 测试不能证明真实浏览器渲染、真实 DSH 会话或真模型回答；这些表面记录在 [docs/verification/VERIFICATION.md](../docs/verification/VERIFICATION.md)，由 `probes/` 的真实边界探针与人工检查补充。

**有状态 client 测试协议：** 只用 `ReactDOMServer` 的首屏快照不能证明刷新/编辑后的状态。新增或修改有状态组件时，用 [client-hooks.ts](helpers/client-hooks.ts) 的 `loadPlugin`/`hookReact` 载入，再用 `mount()` 返回的 `root.act()`/`root.setProps()`/`root.rerender()`/`root.unmount()` 与 `find` 覆盖：初始态、同 `quoteId` 的刷新（props 变化）、edit→revert、reset、抽屉 open/close。现有实例是 [locale-and-focus-regressions.client.test.ts](client/locale-and-focus-regressions.client.test.ts) 的 059/060/062（分别覆盖 initial、同 id refresh、edit→revert、open），reset 与 close 还没有示例，下一个状态组件要补。`mount` 是测试 harness，不渲染嵌套函数组件；发现元素后自己调用 `element.type(props)` 展开。这是测试资产约定，不证明浏览器视觉。

**零临时复现目录与 `knownBug()`（3.0 架构）：** 原 `tests/repro/` 已于 2026-12-22 全部退役（历史脚本保留在 Git 历史）。未修确定性缺陷改用 [xfail.ts](helpers/xfail.ts) 的 `knownBug('BUG-NNN', { expectError }, fn)` 挂在所属测试文件中：修前按预期失败报 `XFAIL`，修好立即 `XPASS` 红灯强制原地转正；归档卡残留 `knownBug()` 或树内出现禁用 repro 目录均由 [checks/rules/test-architecture.ts](../checks/rules/test-architecture.ts) 阻断。跨边界缺陷使用 `probes/` 参数化探针。
