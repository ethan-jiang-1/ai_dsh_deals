---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B3-2：deal-canvas 测试去 `client-hooks` — 真 React SSR 替换 mount（B3 原子切片 1）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B3）

**授权：** 用户 2026-12-29 追令（B3 真正落地）。只改 `tests/client/deal-canvas.client.test.ts` + 记账；不改 `client-hooks.ts` 其它引用。

**问题与期望结果：** B3 测试债：25 文件仍引用 `client-hooks`。首个原子切片：`tests/client/deal-canvas.client.test.ts`（8 tests）仅 `assertSliderInRange` 用 `mount`；该文件已有真 React 19 SSR 对照。期望：用 `React.createElement(DealCanvasPanel)` + `renderToStaticMarkup` + HTML 属性正则解析替换 `mount/findAllRanges`，删除该文件对 `client-hooks` 的动态 import；其余 7 tests 不动；覆盖不减。

**当前情况：** 该测试改用真 `React` 传给 `createUiPrimitives`/`createDealCanvasComponents`；`assertSliderInRange` 渲染 SSR HTML，正则取 `<input>` 的 `data-lever-id`/`id`/`min`/`max`/`step`/`value` 做原断言（范围/步进/值）；删除 `hookReact, mount, find` 动态 import；`node --test tests/client/deal-canvas.client.test.ts` **8/8** 绿；`client-hooks` 引用文件数 25→24。

**未决问题：** B3 其余 24 引用/15 regressions/runtime 去重未做。

**下一步：** verify/check:full + 收口；B3 其余另批。

## 已知与未决

- 研究依据：B3 行；B3 原子切片分析。
- 不重复：未动 `client-hooks.ts` 其它使用；未删文件；仅此测试。
- 负知识：不用 jsdom/假 runtime；真 React SSR 执行 hooks；属性解析需精确。

## 方案与取舍

- **Behavioral What：** Current：该测试用 client-hooks mount；Desired：真 React 19 SSR，断言同前。
- **Pre-Agreed Seam：** 测试内 helper 改 SSR；真 React + createUiPrimitives/createDealCanvasComponents；HTML 属性解析。
- **Out of Scope：** 其他 client-hooks 引用；B3 整体目标。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 该测试不再 import client-hooks；8/8 绿；断言同前 |
| 状态 | 其它 7 tests 不动；真 React SSR 路径；无 mount/act 依赖 |
| 边界 | 属性解析覆盖 min/max/step/value/data-lever-id/instance id；失败会报原断言 |
| 多出口 | 仅此测试文件；client-hooks 文件保留 |
| 信任边界 | 测试改动；无网络/写业务；无 preset |
| 漂移 | 目标测试 8/8；全量 1384 待跑；client-hooks 25→24 |

## 真实面

真实面：`node --test tests/client/deal-canvas.client.test.ts` 8/8；`pnpm test`；`pnpm verify`；`pnpm check:full`。

## 验收标准

1. **AC-1 · 去 client-hooks**：`tests/client/deal-canvas.client.test.ts` 无 `client-hooks` 引用；改真 React SSR；8/8 绿。
2. **AC-2 · 覆盖不减**：slider 的 lever-id/instance id/min/max/step/value 断言保留；其它 7 tests 绿。
3. **AC-3 · 门禁**：`pnpm test` 1384/1384、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动：`tests/client/deal-canvas.client.test.ts` + 记账。

- **先红依据：** 该测试 import `client-hooks` 并用 mount；B3 引用 25 文件。
- **实现：** 删动态 import；真 React SSR；HTML 属性解析。
- **绿：** targeted 8/8；全量 test **1384/1384**；verify ok；`gate-negative` 106/235.6s；`check:full` exit0（tests 87.52s、interaction 31.2s、dist ok；高负载下较慢）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 targeted/全量门禁为证，待复审。
- **命令：** `node --test tests/client/deal-canvas.client.test.ts`（8/8）；`pnpm test` 1384/1384；`pnpm verify`；`gate-negative` 106/235.6s；`check:full` exit0（tests 87.52s、interaction 31.2s、dist ok）。
- **结果：** `deal-canvas.client.test.ts` 删除 `client-hooks` 动态 import；`createUiPrimitives`/`createDealCanvasComponents` 改传真 `React`；`assertSliderInRange` 用 `renderToStaticMarkup` + `<input>` 属性解析（data-lever-id/id/min/max/step/value），断言同前；8/8 绿；`client-hooks` 引用文件 25→24。
- **发现：** 该文件其余 7 tests 本就不依赖 client-hooks；真 React 19 SSR 足以覆盖 slider 首屏属性且能暴露假 runtime 掩盖问题；属性解析需注意 `data-lever-id` 与 instance id 正则。
- **未覆盖：** 未派生双轴（审查：跳过）；B3 其余 24 引用/15 regressions/runtime 去重未做；未删 client-hooks.ts。

审查：跳过 — 本轮未派生双轴子代理；以 targeted 8/8、1384/1384、verify、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "tests/client/deal-canvas.client.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 去 client-hooks：该测试无 client-hooks 引用；改真 React SSR；8/8 绿", "result": "pass", "evidence": "grep 无 client-hooks；targeted 8/8；client-hooks 引用 25→24" },
    { "criterion": "AC-2 覆盖不减：slider lever-id/instance id/min/max/step/value 断言保留；其它 7 tests 绿", "result": "pass", "evidence": "8/8 targeted；断言同前" },
    { "criterion": "AC-3 门禁：1384/1384、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1384/1384；verify ok；gate 106/235.6s；check:full exit0（tests 87.52s、interaction 31.2s、dist ok）" }
  ],
  "gates": [
    { "command": "node --test tests/client/deal-canvas.client.test.ts", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=360000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；B3 其余 24 引用/15 regressions/runtime 去重未做",
    "client-hooks.ts 未删；真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → B3 原子切片 1 完成（B3 其余待做）。
