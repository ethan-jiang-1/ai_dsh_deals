---
status: 已结
opened: 2026-12-19
---

# V2-01：报价内核单源（共享零依赖 quote-core.ts）

> 立卡：2026-12-19 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [quote-core.ts](../../../packages/dsh-deals-butler/src/engine/quote-core.ts)、[rules-core.ts](../../../packages/dsh-deals-butler/src/engine/rules-core.ts)、[tools/build-plugin.ts](../../../tools/build-plugin.ts)、[ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md#同一事实一个-owner) 与 [quote-core.contract.test.ts](../../../tests/engine/quote-core.contract.test.ts)

**问题与期望结果：** V2 需要在老板端实现实时报价谈判沙盒，但前作与分散实现曾暴露 4 类真实算术/逻辑缺陷（负毛利舍入方向错误、小额负金额丢负号、二分写死上界与缺分母 `<= 0` 无解判别、前后校验区间矛盾），且仓库现行 `src/engine/quote.ts` 耦合 `data.ts` 等 Node 模块，无法直接进入客户端。期望把纯 BigInt 报价计算与输入解析抽成零 Node 依赖的 `packages/dsh-deals-butler/src/engine/quote-core.ts`，同时作为 Host 引擎与未来客户端沙盒的**唯一算术真源**，并通过 28+ 组差分与 1 分钱最优边界契约测试。
**当前情况：** 执行顺序 `01 / 04`（见 [V2 总计划](2026-12-19-00-v2-boss-harness-plan.md)）；同构原型实现已验证于 [prototype-v2/quote-engine.ts](../research/boss-first-minute/prototype-v2/quote-engine.ts) 与 `diff-engine.ts`，但尚未迁入正式插件，也尚未解决 `lib/client/index.js` 单脚本加载的构建接线。
**未决问题：** 无（用户 2026-12-19 已批准决定点 2：构建期经 `tools/build-plugin.ts` 把零依赖 `quote-core.ts` / `rules-core.ts` 与模块化 `src/client/*.ts` 打包进 classic script `lib/client/index.js`）。
**下一步：** 先写红灯契约测试 `tests/engine/quote-core.contract.test.ts`，再实现 `quote-core.ts`、`rules-core.ts`、`quote.ts` 委托与 `tools/build-plugin.ts`。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：整数分/基点与 BigInt 精确舍入为硬约束，严禁浮点金额/比例。
  - [TypeScript only](../../../notes/implemented/process/2026-12-18-typescript-only.md)：源码与构建工具只用 `.ts`，构建产物只进 gitignored `lib/`。
  - [同一事实一个 owner](../../../docs/design/ARCHITECTURE.md#同一事实一个-owner)：`computeQuote` 的 `targetPriceCents` / `floorPriceCents` 不得出现第二个独立推导实现。
- **真实构建约束（关键发现）：** `packages/dsh-deals-butler/lib/client/index.js` 以独立 classic script 方式通过 `window.__ModuleLoader__.load(...)` 加载（[client-module.test.ts](../../../tests/client/client-module.test.ts) 使用 `vm.runInNewContext` 验证），且 [tsconfig.build.json](../../../packages/dsh-deals-butler/tsconfig.build.json) 使用 `moduleDetection: "legacy"`。如果在 `src/client/index.ts` 里直接写普通 ESM `import` 经 `tsc` 原样输出，会破坏 classic script 加载。因此若走决定点 2 的推荐方案，本卡必须在 `pnpm build` 中建立零外部运行时依赖的构建期拼接/转译步骤（复用既有 devDependency TypeScript API，参考 `prototype-v2/build.ts`），保证 `checks/verify.ts` 的 `checkEdges` 与 `client-module.test.ts` 同时保持全绿。
- **范围边界：** 不改 `presets/*.patch.yml`、不改 `deals_*` 工具参数或输出 schema、不改 Host 路由接口、不改变 [DATA-CONTRACT.md](../../../docs/design/DATA-CONTRACT.md) 现行报价口径。

### 执行输入与研究定位（防上下文丢失）

| 类别 | 链接与定位 |
|---|---|
| 研究与蓝图 | [蓝图 §1.3 4 个实证算术 Bug](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#13-前作代码中实证存在的-4-个算术逻辑-bug已查源码行号) · [§3.2 #1 共享 quote-core.ts 拍板](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) · [§四 第二轮/第四轮算术红队](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第四轮深度自审捕获与修复实录逐行审查发现-11-项问题全部闭环) |
| 原型实现与差分测试 | [prototype-v2/quote-engine.ts](../research/boss-first-minute/prototype-v2/quote-engine.ts)（BigInt 算术核） · [prototype-v2/build.ts](../research/boss-first-minute/prototype-v2/build.ts)（零外部依赖 TS 内联打包参考） · [prototype-v2/check/diff-engine.ts](../research/boss-first-minute/prototype-v2/check/diff-engine.ts)（28+ 差分与 1 分钱最优边界用例） · [避坑表](../research/boss-first-minute/prototype-v2/README.md#迁入正式插件对照与避坑表0104-执行必读) |
| 仓内既有源码与契约 | [quote.ts](../../../packages/dsh-deals-butler/src/engine/quote.ts) · [money.ts](../../../packages/dsh-deals-butler/src/engine/money.ts) · [tsconfig.build.json](../../../packages/dsh-deals-butler/tsconfig.build.json) · [root package.json](../../../package.json) · [bundle package.json](../../../packages/dsh-deals-butler/package.json) · [tools/build-dist.ts](../../../tools/build-dist.ts) · [checks/verify.ts](../../../checks/verify.ts) |
| 既有测试与门禁 | [quote.test.ts](../../../tests/engine/quote.test.ts) · [money.test.ts](../../../tests/engine/money.test.ts) · [same-fact.contract.test.ts](../../../tests/engine/same-fact.contract.test.ts) · [client-module.test.ts](../../../tests/client/client-module.test.ts) · [CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md) |

## 方案与取舍

- **推荐方案（零依赖单源 `quote-core.ts` + 构建期客户端注入）：**
  1. 新增 `packages/dsh-deals-butler/src/engine/quote-core.ts`（零 `node:` 导入、零外部依赖）：包含 `roundedDivBig`（half-away-from-zero）、`ceilDivBig`、`computeQuoteCostsBig`、`solvePriceAtMarginBig`（解析分母 `<= 0` 判别 + 指数倍增上界 + 精确二分）、`computeMustNegotiate`、`evaluateSingleQuote`、`evaluateQuoteSandbox`、`parseWanInputToCents`（允许最多 6 位小数精确到 1 分钱，拒绝 7 位小数）、纯 BigInt `parseMoneyYuanToCents`（彻底杜绝 `Math.round(Number(...) * 100)`），以及独立导出的交互沙盒范围 **`SANDBOX_INPUT_BOUNDS`**（如 `personDays: [1, 100_000]`、`warrantyYears: [0, 60]`、`fundingDays: [0, 1_095]`）。
  2. 重构 `packages/dsh-deals-butler/src/engine/quote.ts` 调用 `quote-core.ts` 并封装安全整数转换：**保留全部既有导出与 `number | null` 返回结构**（确保 [quote.test.ts](../../../tests/engine/quote.test.ts) 与 [render.ts](../../../packages/dsh-deals-butler/src/tools/render.ts) 零破坏），且 `parseQuoteRecord` **保留既有 CSV 表解析上限**（`personDaysHundredths: [0, 10_000_000]` 允许 0 人天、`warrantyYears: [0, 100]`、`fundingDays: [0, 36_500]`），严禁把交互沙盒的 `SANDBOX_INPUT_BOUNDS` 反向收紧到 CSV 解析上。
  3. 同步抽取零 Node 依赖的 `packages/dsh-deals-butler/src/engine/rules-core.ts`（`RULES_FILE`、`DEFAULT_RULES`、`RULE_LIMITS`、`mergeRules`），`src/engine/rules.ts` 复用并重导出 `rules-core.ts`，仅保留 `loadRules` 的 Node I/O（供 `V2-04` 客户端导出 `规则.json` 前零告警校验复用）。
  4. 新增 `tools/build-plugin.ts`（仅用 devDependency TypeScript API + Node 内置模块），先运行 `tsc -p packages/dsh-deals-butler/tsconfig.build.json`，再递归收集 `src/client/index.ts` 引用的相对 TS 模块（`src/client/*.ts` 与 `src/engine/{quote-core,rules-core,risks,guard-policy}.ts`），转译打包为不含残留 `import`/`export`、外部仅委托 `require('react')` 的 classic script `lib/client/index.js`；根 `package.json` 的 `build` 改为调用 `node tools/build-plugin.ts`，确保 `prepack`、`pnpm build:dist` 与 `probes/dist-smoke.ts` 产出一致产物。
  5. 新增 `tests/engine/quote-core.contract.test.ts`（遵循 `checkTestNaming()` 的 `<subject>.<type>.test.ts` 规范），覆盖 28+ 组差分、边界与 `rules-core` 同源样例，并更新 `docs/design/ARCHITECTURE.md#同一事实一个-owner` 与 `docs/verification/CONTRACT-TEST-MAP.md`（同步重算合同指纹）。
- **备选方案（放弃理由）：**
  - 在客户端手抄一份算术函数：形成第二事实源与影子契约，已在前作暴露 4 个算术 bug，拒绝。
  - 引入 esbuild/rollup 等外部运行时/构建包：若非必要不扩大依赖面；既有 devDependency TypeScript API 已在 `prototype-v2/build.ts` 证实足够。
  - 仅通过 Host 新增 `/deals-butler/quote-simulate` 往返接口：列为决定点 2 的备选，若用户明确选用则改为在该路由复用 `quote-core.ts`。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 不改报价口径，强化 [DATA-CONTRACT.md#m5-报价算账](../../../docs/design/DATA-CONTRACT.md#m5-报价算账) 与 [ARCHITECTURE.md#同一事实一个-owner](../../../docs/design/ARCHITECTURE.md#同一事实一个-owner)；收口同步 `docs/verification/CONTRACT-TEST-MAP.md` 的 `DC-07` / `AR-05` 并重算合同指纹（`node checks/contract-map.ts`）。 |
| 状态 | 纯计算核覆盖「合法有解」「输入非法（返回字段错误列表，不回吐旧结果）」「分母 `<= 0` 无有限报价解（`null` + 明确原因，不产出假上界或 `¥0.00`）」三种输出状态；由 `quote-core.contract.test.ts` 覆盖。 |
| 边界 | 28+ 组确定性用例覆盖：负毛利 half-away-from-zero 舍入、`-5n -> -¥0.05`、0 人天、5,000 人天大底线价、15/58 年高质保分母 `<= 0` 无解、450/1,095 天账期、6 位小数万元合法与 7 位小数拒绝、负数/前导零/非数字、以及 1 分钱最优边界（`price` 达标、`price - 1n` 不达标）。 |
| 多出口 | Host `quote.ts`、未来 Client 沙盒与原型差分共用 `quote-core.ts` 作为唯一 owner；`quote-core.contract.test.ts` 断言 `quote-core` 与 `computeQuoteCosts` / `runQuotes` 全字段逐分一致。 |
| 信任边界 | 纯内存确定性算术核，无文件系统/网络/命令/路径输入；仍检验 `parseWanInputToCents` 与 `parseMoneyYuanToCents` 拒绝超范围数值与异常格式字符串，防止超大指数导致资源耗尽。 |
| 漂移 | 若修改 `ARCHITECTURE.md` 同一事实 owner 表，必须同变更更新 `CONTRACT-TEST-MAP.md` 指纹并核对 `quote-engine.ts` 与 `quote-core.ts` 无分叉残留。 |

## 验收标准

1. **零依赖单源模块：** `packages/dsh-deals-butler/src/engine/quote-core.ts` 不导入任何 `node:*` 模块或外部 npm 包，严格 TypeScript 编译 0 错误（`pnpm typecheck` 通过）。
2. **Host 引擎同源无回归（含上限分离与类型兼容）：** `quote-core.ts` 暴露纯 `bigint` 函数；`src/engine/quote.ts` 委托 `quote-core.ts` 并保持 `number | null` 返回结构与既有 CSV 表解析上限（`personDaysHundredths: [0, 10_000_000]`、`warrantyYears: [0, 100]`、`fundingDays: [0, 36_500]`），与交互沙盒 `SANDBOX_INPUT_BOUNDS` 明确分离；既有 `tests/engine/quote.test.ts`、`tests/engine/money.test.ts` 与 `src/tools/render.ts` 零破坏全绿。
3. **28+ 差分与边界契约：** `tests/engine/quote-core.contract.test.ts` 覆盖全部 28+ 组极端输入与 1 分钱最优边界（负毛利舍入、`-5n` 负号、0/5,000 人天、58 年无解、450/1,095 天账期、6 位小数万元合法/7 位小数拒绝、纯 BigInt 金额解析零浮点）；每项先红后绿。
4. **客户端单脚本与打包链路兼容（按决定点 2 选型）：** 构建产物 `lib/client/index.js` 在 `vm.runInNewContext` 下无外部模块依赖即可加载（`tests/client/client-module.test.ts` 通过），`checks/verify.ts`（`checkEdges` 与 `checkTestNaming`）退出 0；`prepack`、`pnpm build:dist` 与 `probes/dist-smoke.ts` 产出一致产物。
5. **文档与追踪账同步：** `docs/design/ARCHITECTURE.md#同一事实一个-owner` 登记 `quote-core.ts` owner helper，`docs/verification/CONTRACT-TEST-MAP.md` 更新 `DC-07`/`AR-05` 与合同指纹，`pnpm check` 全绿。

## 落地记录

**开工：** 2026-12-19。**红：** 新建 `tests/engine/quote-core.contract.test.ts` 先跑 `node --test` → exit 1（`ERR_MODULE_NOT_FOUND` `quote-core.ts`）。对抗走查后再补 `'10元'` / `'10万0'` 否定断言 → exit 1，修复后转绿。

**变更：** 新增 `src/engine/quote-core.ts`、`src/engine/rules-core.ts`、`tools/build-plugin.ts`；重构 `src/engine/quote.ts`（保留 `number | null` 与宽 CSV 上限）与 `src/engine/rules.ts`；根 `package.json` `build` 切换为 `node tools/build-plugin.ts`；更新 `ARCHITECTURE.md` 与 `CONTRACT-TEST-MAP.md`。

**逐条验收：**

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 1 零依赖单源模块 | pass | `quote-core.ts` / `rules-core.ts` 零 `node:` 与外部包；`pnpm typecheck` 0 errors |
| 2 Host 引擎同源无回归 | pass | `quote.ts` 委托 `quote-core.ts` 并保持 CSV 宽上限与 `number | null`；`quote.test.ts` / `money.test.ts` 绿 |
| 3 28+ 差分与边界契约 | pass | `tests/engine/quote-core.contract.test.ts` 全绿（含 1 分钱最优边界、`58/85` 年无解、`10元`/`10万0` 拒绝） |
| 4 客户端单脚本与打包链路 | pass | `build-plugin.ts` 打包 12 helper 模块进 `lib/client/index.js`；`client-module.test.ts` 与 `pnpm probe:dist` 绿 |
| 5 文档与追踪账同步 | pass | `ARCHITECTURE.md`、`CONTRACT-TEST-MAP.md`（`DC-07`/`AR-05` 与指纹）已更新 |

审查：通过 — 独立子代理 Adversarial Verifier（`ca062136-51e2-4f43-a017-56a9ba1e0bf4`，2026-12-19）；捕获 `parseWanInputToCents('10元')`/`'10万0'` 缺陷并已先红后绿修复。

**未验证边界：** 真实客户超大规模报价工作簿尚未导入测试。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/engine/rules-core.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/engine/rules.ts",
    "tools/build-plugin.ts",
    "package.json",
    "tests/engine/quote-core.contract.test.ts",
    "docs/design/ARCHITECTURE.md",
    "docs/verification/CONTRACT-TEST-MAP.md"
  ],
  "criteria": [
    { "criterion": "零依赖单源模块", "result": "pass", "evidence": "quote-core.contract.test.ts + pnpm typecheck exit 0" },
    { "criterion": "Host 引擎同源无回归", "result": "pass", "evidence": "quote.test.ts + money.test.ts + CSV 宽上限测试通过" },
    { "criterion": "28+ 差分与边界契约", "result": "pass", "evidence": "quote-core.contract.test.ts 全绿（含 1 分钱边界与 10元/10万0 拒绝）" },
    { "criterion": "客户端单脚本与打包链路", "result": "pass", "evidence": "build-plugin.ts + client-module.test.ts + probe:dist exit 0" },
    { "criterion": "文档与追踪账同步", "result": "pass", "evidence": "node checks/contract-map.ts exit 0" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:dist", "exit": 0 },
    { "command": "node checks/contract-map.ts", "exit": 0 }
  ],
  "unverified": [
    "真实客户报价工作簿尚未提供测试"
  ]
}
```

## 反例走查

**执行者：** 独立子代理 Adversarial Verifier（`ca062136-51e2-4f43-a017-56a9ba1e0bf4`，非实现者）；日期 2026-12-19。

**命令与试过的输入/状态：** 对 `roundedDivBig` 负半舍入、`-5n -> -¥0.05`、0/5,000 人天、58/85 年无解、`denominator===0n` 扫表、450/1,095/5,000 天账期、6/7 位小数万元、`'10元'`、`'10万0'`、1 分钱最优边界、`vm.runInNewContext` 加载 `lib/client/index.js` 运行独立 Node 探针。

**结果：** 捕获 1 个 P1（`parseWanInputToCents` 静默剥除 `元` 与中段 `万`），已修复为仅剥除末尾可选 `万`/`万元` 并补红绿回归；其余算术与单脚本加载全通过。

**发现：** 无未解决的 P0/P1/P2。

**未覆盖：** 未在真实客户大额 Excel 报价表上实跑。

## 关闭条件

全部验收标准通过，`pnpm check` 退出 0，非实现者反例走查与审查记录完成，`docs/design/ARCHITECTURE.md` 与 `docs/verification/CONTRACT-TEST-MAP.md` 同步，`去向` 换为 live Markdown 链接并与归档同变更。
