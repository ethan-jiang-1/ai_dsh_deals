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
| [helpers/](helpers/) | 测试夹具生成器（如内存 xlsx 工作簿；不由测试运行器直接执行） |

演示/测试夹具在根 [deals-workspace/](../deals-workspace/README.md)。测试入口 = 根 `package.json` 的 `test`（先编译，再 `node --test "tests/**/*.test.ts"`，递归发现 `tests/` 下的测试，包括根级文件）；`pnpm install` 安装根 devDependencies 后才能跑。

**新测试命名规矩：** `<subject>.<type>.test.ts`，`type` 取 `unit` / `contract` / `client` / `host` / `e2e` / `tooling`；例如 `bugfix.contract.test.ts`、`page-diagnostics.unit.test.ts`。过滤一类资产用 `tests/**/*.contract.test.ts` 这样的 glob；既有未带 type 的 `*.test.ts` 保留原路径，新增测试必须带 type。DSH 用 `.client.spec.ts` / `.host.spec.ts` / `.e2e.ts` 表达同类分类，本仓因为跑 `node:test` 而保留 `.test.ts` 后缀。

keyless 测试不能证明真实浏览器渲染、真实 DSH 会话或真模型回答；这些表面记录在 [docs/verification/VERIFICATION.md](../docs/verification/VERIFICATION.md)，由 `probes/` 的真实边界探针与人工检查补充。

**有状态 client 测试协议：** 只用 `ReactDOMServer` 的首屏快照不能证明刷新/编辑后的状态。新增或修改有状态组件时，用 [client-hooks.ts](helpers/client-hooks.ts) 的 `loadPlugin`/`hookReact` 载入，再用 `mount()` 返回的 `root.act()`/`root.setProps()`/`root.rerender()`/`root.unmount()` 与 `find` 覆盖：初始态、同 `quoteId` 的刷新（props 变化）、edit→revert、reset、抽屉 open/close。现有实例是 [hunt-client-fixes.client.test.ts](client/hunt-client-fixes.client.test.ts) 的 059/060/062（分别覆盖 initial、同 id refresh、edit→revert、open），reset 与 close 还没有示例，下一个状态组件要补。`mount` 是测试 harness，不渲染嵌套函数组件；发现元素后自己调用 `element.type(props)` 展开。这是测试资产约定，不证明浏览器视觉。

`repro/` 是第一轮 bug 猎取（BUG-025–091）留下的历史复现脚本与辅助文件，属于测试证据资产，不是 keyless 回归，也不由 `pnpm test` 的 `**/*.test.ts` 扫描；其中部分需要 DSH/Chrome。永久回归守卫仍在 `tests/**/*.test.ts`。
