# Agent Note: 浏览器端无状态报价沙盒与共享零依赖核心

Status: implemented

## Problem

老板在首屏看到「报价跌破底线」后，需要立刻试算调价、压人天、缩短质保与账期能否把毛利拉回底线或目标线。过去 `src/engine/quote.ts` 绑定 Node 文件读取，浏览器端如果另写一套 JS 算账公式，很快就会出现双口径、浮点分误差、以及无解质保年限下的 `NaN` / `Infinity` / `¥0.00` 假结果。

## Decision

1. 把纯 BigInt 报价计算、求解、格式化、输入校验和防自欺历史压力护栏抽成零 Node 依赖的 [quote-core.ts](../../../packages/dsh-deals-butler/src/engine/quote-core.ts)，把规则默认与校验抽成 [rules-core.ts](../../../packages/dsh-deals-butler/src/engine/rules-core.ts)。
2. 通过 [build-plugin.ts](../../../tools/build/build-plugin.ts) 在构建期把 `src/client/*.ts` 及其引用的 `*-core.ts` 打包成单一经典脚本 `lib/client/index.js`，仅保留 `react` 为外部依赖；所有 client helper 采用 `create*(React, ui)` 工厂模式，禁止模块顶层 `require('react')`。
3. 沙盒完全无状态且只读：不写回报价表、不改基准快照；输入错误时保留上一组有效值但显式挂 `data-testid="sandbox-dirty-banner"` 与 `.stale` 态；无有限解（如质保 58 年）时渲染 `data-testid="unsolvable-notice"` 与 `'—'`；首付款比例放进独立的现金流红线区，避免误导老板以为它进入毛利公式。
4. 跨表联动（`crossBrief`）由 `home.ts` 通用计算：可选列 `商机ID` 优先，其次唯一 `项目 === 商机名称`（歧义或未命中返回 `null`），不写死任何演示 ID；多笔报价保持列表并支持选择推演对象；`0..3` 张优先级警报由真实规则动态触发。

## Alternatives considered

**在 Host 新增 `/deals-butler/quote-simulate` 算账路由。** 会让每次滑块/按键产生网络往返与竞态闪烁，且需要新增 HTTP 参数解析与攻击面；拒绝。

**在浏览器手写简化 JS 浮点公式。** 违反整数分/基点与单一事实源约束，必将与引擎分叉；拒绝。

**在构建里引入 esbuild/rollup 等外部 npm 包。** 违反运行时与最小依赖约束；本仓已依赖 `typescript`，用 TS `transpileModule` + AST 依赖收集即可在 250 行内完成零新增依赖打包。

## Consequences

- `src/engine/quote.ts` 与浏览器 `QuoteSandboxPanel` 共用同一套 `quote-core.ts` 代码与舍入口径，并通过 `quote-core.contract.test.ts` 与 `v2-brief-sandbox.client.test.ts` 钉住等价性。
- 每次新增 `src/client/*.ts` 子模块都必须遵守无顶层 `react` 导入的约束，由 `build-plugin.ts` 与 `client-module.test.ts` 共同守门。
- V2-03 将在此基础上把沙盒结论（仅当输入合法时）作为只读提示词草稿交接给 `deals` 会话。
