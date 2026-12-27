# Agent Note: 全仓手写源码只用 TypeScript

Status: implemented

## Problem

本仓最初把插件、测试、门禁、工具和探针都写成手写 JavaScript（`.js`/`.mjs`）。这让 agent 频繁改动没有类型检查兜底，也让「改了代码但 DSH 仍加载旧 JS」「启动链路与测试证据面不一致」一类问题更容易出现。owner 明确把「项目只接纳 TypeScript」定为铁律；但 DSH 的浏览器 client 和插件入口最终仍需要 JavaScript。需要同时满足：源码全部是 TypeScript，插件仍能作为 DSH bundle 安装、运行并通过原有门禁。

## Decision

- 仓内所有手写源码、测试、工具、门禁与探针只用 `.ts`/`.d.ts`；不提交手写 `.js`/`.mjs`/`.cjs`。`checks/verify.ts` 和 `checks/gate-negative.ts` 的「遗留 JavaScript 源文件」守卫共同执行这条规则。
- 根 `tsconfig.json` 负责全部 TypeScript 类型检查。`packages/dsh-deals-butler/tsconfig.build.json` 把 `src/` 编译到 gitignored 的 `lib/`；包清单的 `main`/`exports` 指向 `lib/*.js`，探针包也各自编译到 `lib/`。DSH 只加载构建产物，不直接加载源码。
- Node `>=22.19` 的原生 TypeScript stripping 直接运行测试、工具、门禁与探针；相对导入使用 `.ts` 扩展名，由 TypeScript 的 `rewriteRelativeImportExtensions` 在发包构建时改写为 `.js`。
- `pnpm build` 编译主插件与两个探针包；`pnpm typecheck` 检查全部 TypeScript；`pnpm check` 包含 `typecheck`；`pnpm test` 先 `pnpm build`，因为 client 测试消费编译后的 `lib/client/index.js`。根 `pnpm harness setup` 与 `pnpm start` 也会先构建。
- 运行时插件仍零外部 npm 依赖；TypeScript、`@types/*`、`react`/`react-dom`、`yaml` 都只是根开发依赖。DSH patch 里的 `!!js` 是 DSH 配置表达式的语法，不是待迁移的源文件。

## Alternatives considered

**继续用 JavaScript + JSDoc 类型。** 类型检查不完整，且 owner 已把 TypeScript-only 定为铁律；拒绝。

**让 DSH 直接加载 TypeScript，完全不构建。** Host 侧 Node 可以 stripping，但 client 由浏览器通过 DSH 的 client 入口加载，必须有 JS 产物；保留构建边界更稳；拒绝无构建路径。

**把编译后的 `lib/` 提交进仓库。** 仓库会重新出现可维护的 JS 源码副本，构建与源码事实容易漂移；owner 的约束是源码只收 TS，生成物留在 gitignored 目录；拒绝。

**引入 `tsx`/`ts-node` 等运行器。** Node 22.19 的原生 stripping 已足够覆盖测试、工具和门禁；额外运行器只会扩大工具链；拒绝。

**一次把所有动态形状收紧到 `strict`。** 迁移范围是语言与构建/运行链路；原 JS 里有大量 `any`/动态记录，一次性 strict 会与行为迁移纠缠。当前先完成 TypeScript-only 基线，strict 收紧作为后续独立工作；拒绝把它并入本次迁移。

## Consequences

- 新源码必须落为 TypeScript；新增包、插件或探针要同时配置构建输出和 DSH 加载路径。`scripts`/测试/工具扩展名变为 `.ts` 后，文档与探针的命令也随迁移更新。
- 首次安装/验证/启动前需要 `pnpm install`（TypeScript 编译器与根测试依赖）；以后 `pnpm test`、`pnpm probe:*`、`pnpm harness setup`、`pnpm start` 会先构建或直接运行 TS。直接 `node tools/harness/harness.ts` 前必须已有 `lib/`。
- 构建产物 `lib/` 是 DSH 运行面；修改插件后要重新构建并刷新 profile 安装，探针/真实安装验证不能只看源码。
- 当前类型检查基线已建立，但 `strict` 仍关闭，很多原有动态结构用显式 `any` 过渡；这不是「完全严格类型安全」的声明。收紧 strict 需要单独任务与新的门禁证据。
