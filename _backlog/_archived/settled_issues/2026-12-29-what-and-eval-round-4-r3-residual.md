---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 R3-余：canary loader 失败可辨识、timeout/signal 回归测、floor 1201 侧

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) R3-余）

**授权：** 用户 2026-12-29 goal 直派（R3-余 第三轮残余 P2）。改 `checks/test-teeth.ts`、`tests/checks/test-teeth.contract.test.ts`、`tests/engine/quote-core-boundary.contract.test.ts` + 记账。

**问题与期望结果：** R3 残余 P2：① `status===1` 未排除 loader 失败误判（SyntaxError 等也算 killed）；② timeout/signal 无回归测；③ floor 1201 侧未列；④ `1348→1349` 文字已修（不动）。期望：`classifyTestResult` 把 status=1 且输出含 SyntaxError/ERR_MODULE_NOT_FOUND/ERR_UNKNOWN_FILE_EXTENSION/ERR_INVALID_MODULE_SPECIFIER/Cannot find module 判 error 而非 killed（stdout+stderr 都看）；timeout/signal 返回 error；`runTestTeeth` 用 classifier；新增 loader-crash/timeout 回归测 + floor+1（1201 bps）断言（金额 913_627_565）。

**当前情况：** `checks/test-teeth.ts` 新增 `TestTeethRunResult`/`classifyTestResult`；`runTestTeeth` 可选注入 `runTest`，mutation 结果经 classifier（loader failure error、status null signal error、0 survived、1 killed）；新增 3 测：classifier 正反、真实 mutated-source SyntaxError 不算 killed、注入 SIGTERM 不算 killed/survived；`quote-core-boundary` 加 aboveFloor 913_627_565 → grossMarginBps=1201、有条件接。全量 test **1384/1384**（+3）；`pnpm test:teeth` **10/10 killed**。

**未决问题：** 无（R3-余 完成）；R3 其它非 P2 不改。

**下一步：** verify/check:full + 收口。

## 已知与未决

- 研究依据：R3-余 行；第三轮报告 §6。
- 不重复：B3 否决的是测试债替换；R3-余 只补 canary 的误判/回归/边界侧。
- 负知识：不删旧 canary；不改 10 个 mutation 语义；不改 floor 1200 边界；1348→1349 已修不重复。

## 方案与取舍

- **Behavioral What：** Current：status 1 任何情况算 killed；无 timeout/signal 测；无 1201 侧。Desired：loader 失败/timeout/signal 判 error；补 1201 断言。
- **Pre-Agreed Seam：** `classifyTestResult`；`runTestTeeth(..., runTest)`；`classify` tests；floor+1 amount。
- **Out of Scope：** 其它 R3 P2（已修文字）；B3/B4 否决项。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | status1+loader 输出→error；timeout/signal→error；status1 正常→killed；status0→survived；floor+1 1201 |
| 状态 | `runTestTeeth` 仍恢复 source；10/10 test:teeth killed；全量 1384 |
| 边界 | stdout 也检测 loader（node --test SyntaxError 写 stdout）；真实 syntax break 测证；injected SIGTERM 测证 |
| 多出口 | canary CLI 走同一 classifier；runTestTeeth 默认 runner 不变；测试 fixture 独立 |
| 信任边界 | 纯校验/测试；无网络/写业务；无 preset |
| 漂移 | test 1384；test:teeth 10/10；verify/gate/checkfull |

## 真实面

真实面：`pnpm test` 1384/1384；`pnpm test:teeth` 10/10 killed；`pnpm verify`；`pnpm check:full`。

## 验收标准

1. **AC-1 · loader 误判**：status=1 + SyntaxError/ERR_MODULE_NOT_FOUND 等（stdout/stderr）→ error 非 killed；真实 mutated-source syntax break 不记 killed；正常失败仍 killed。
2. **AC-2 · timeout/signal + 1201**：status=null/signal SIGTERM → error（注入测试）；`quote-core-boundary` aboveFloor 913_627_565 得 grossMarginBps=1201、有条件接。
3. **AC-3 · 门禁**：`pnpm test` 1384/1384、`pnpm test:teeth` 10/10、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：3 文件 + 记账。

- **先红依据：** 原 `status===1` 一律 killed（loader 失败误判）；无 timeout/signal 测；floor 1201 侧缺；测试 1381。
- **实现：** classifier + stdout loader 检测 + runTest 注入；3 新测；aboveFloor 金额 913_627_565。
- **绿：** targeted 12/12；全量 test **1384/1384**；`test:teeth` 10/10；verify ok；`gate-negative` 106/60.0s；`check:full` exit0（tests 75.07s、interaction 21.6s、dist ok；page-smoke load flake 后重试）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 targeted/全量/`test:teeth` 为证，待复审。
- **命令：** `node --test tests/checks/test-teeth.contract.test.ts tests/engine/quote-core-boundary.contract.test.ts`（12/12）；`pnpm test` 1384/1384；`pnpm test:teeth` 10/10 killed；`pnpm verify`；`gate-negative` 106；`check:full` exit0（重试一次 page-smoke 高负载 flake）。
- **结果：** `classifyTestResult`：status1 + SyntaxError/ERR_MODULE_NOT_FOUND 等（stdout+stderr）→ error；status1 正常→killed；status0→survived；status null/SIGTERM→error；`runTestTeeth` 可选注入 `runTest`；真实 mutated-source SyntaxError 不记 killed；注入 SIGTERM 不算 killed/survived；`quote-core-boundary` 加 aboveFloor 913_627_565 → grossMarginBps=1201、有条件接。全量 1384（+3）；test:teeth 10/10。
- **发现：** Node `--test` 的 SyntaxError 输出在 **stdout**（非 stderr），第一版 classifier 漏检导致 loader-crash 仍算 killed；补 stdout 后真实 syntax-break 测红→error；1201 侧需金额 913_627_565（+1 分不动 bps）。
- **未覆盖：** 未派生双轴（审查：跳过）；未改 R3 其它非 P2；未跑真实模型（unverified）。

审查：跳过 — 本轮未派生双轴子代理；以 targeted 12/12、1384/1384、test:teeth 10/10、verify、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "checks/test-teeth.ts",
    "tests/checks/test-teeth.contract.test.ts",
    "tests/engine/quote-core-boundary.contract.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 loader 误判：status=1 + SyntaxError/ERR_MODULE_NOT_FOUND 等（stdout/stderr）→ error 非 killed；真实 mutated-source syntax break 不记 killed；正常失败仍 killed", "result": "pass", "evidence": "classifyTestResult + 真实 syntax-break 测；stdout loader 检测" },
    { "criterion": "AC-2 timeout/signal + 1201：status=null/SIGTERM → error；quote-core-boundary aboveFloor 913_627_565 → 1201、有条件接", "result": "pass", "evidence": "注入 runner SIGTERM 测；aboveFloor 断言" },
    { "criterion": "AC-3 门禁：1384/1384、test:teeth 10/10、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "targeted 12/12；test 1384/1384；test:teeth 10/10；verify ok；gate 106/60.0s；check:full exit0（tests 75.07s、interaction 21.6s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm test:teeth", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=360000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；未改 R3 其它非 P2",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → R3-余 完成，全计划 12 ID 全部落地或实测否决。
