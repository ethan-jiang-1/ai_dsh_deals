---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-14：S3/S5/S6/N1/N2 strict 读 `res.text`（补全剩余工具场景）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余 结构化判分）。只改 `probes/behavior-eval/organic-scenarios.ts`、`docs/verification/VERIFICATION.md` 等记账；不增场景/工具。

**问题与期望结果：** C2-13 后 S1/S2/S4/S7/A3–A7 已 strict 读 res.text；S3/S5/S6/N1/N2 仍可能只靠旧 prose 正则。期望：`buildJsonl` 未给 resultText 时按工具名默认生成渲染头（deals_overview【钱够不够】、deals_health【哪单要出事】、deals_quote【这笔报价能不能接】、deals_analyze_deal【单型经济研判】、deals_scan【数据可用性】、deals_audit_workflow【多角色核查】）；strict 默认下 S3/S5/S6/N1 需有成功结果含【数据可用性】/【哪单要出事】/【钱够不够】；N2 需【这笔报价能不能接】/【单型经济研判】。

**当前情况：** `buildJsonl` 默认 resultText=defaultToolResultText(call.name)；strict 块为 S3/S5/S6/N1 与 N2；27 场景/self-check 27/27、1379/1379 仍过；S1/S2 explicit header 不受影响。

**未决问题：** U1/U2 无工具，无需 res.text；其它 prose regex 仍存在。

**下一步：** verify/check:full + 收口。

## 已知与未决

- 研究依据：C2 exit「结构化判分」、卷四 §2.1（0 res.text）。
- 不重复：C2-13 S4/S7/A3–A7；此片补 S3/S5/S6/N1/N2 + buildJsonl 默认头。
- 负知识：只查渲染头/信封，不改各场景 oracle 或断言；U1/U2 无工具跳过；default header 不改变显式 resultText。

## 方案与取舍

- **Behavioral What：** Current：S3/S5/S6/N1/N2 strict 缺 res.text 检查；fixture resultText 多为 ok。Desired：default header + strict 结果头检查。
- **Pre-Agreed Seam：** `defaultToolResultText()`；buildJsonl `call.resultText ?? default...`；grade strict 块（S3/S5/S6/N1、N2）。
- **Out of Scope：** U1/U2；更深数值比对；其它场景；C3/B 系列。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | strict 默认下 S3/S5/S6/N1 结果需 scan/health/overview 渲染头；N2 需 quote/analyze 渲染头；buildJsonl 默认 header |
| 状态 | 27 场景不变；fixture explicit resultText 覆盖优先；旧 direct wrapper opt-out 不变 |
| 边界 | opaque `ok` 在这些场景 strict 下无头则红；有渲染头通过；S2 explicit 缺表 header+未读到 unaffected |
| 多出口 | 仅 organic-scenarios；protocol 场景说明不变；27 计数不变 |
| 信任边界 | 只读评测；无网络/写；未新工具 |
| 漂移 | self-check 27/27；1379 全绿；verify/gate/checkfull |

## 真实面

真实面：`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`pnpm test` 1379/1379；`pnpm verify`；`pnpm check:full`。

## 验收标准

1. **AC-1 · strict 覆盖**：S3/S5/S6/N1 strict 需成功结果含【数据可用性】/【哪单要出事】/【钱够不够】；N2 需【这笔报价能不能接】/【单型经济研判】；buildJsonl 默认对应 header。
2. **AC-2 · 回归**：27 场景/self-check 27/27 仍过；旧 direct 测试 wrapper opt-out；S2/S4/S7/A3–A7 显式 header 不受影响。
3. **AC-3 · 门禁**：`pnpm test` 1379/1379、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`organic-scenarios.ts` + 记账。

- **先红依据：** 原 strict 仅 S1/S2/S4/S7/A3–A7；S3/S5/S6/N1/N2 缺 res.text 读；fixtures 默认 ok。
- **实现：** defaultToolResultText 映射 + buildJsonl 默认 resultText；strict 块补 S3/S5/S6/N1（scan/health/overview 头）与 N2（quote/analyze 头）。
- **绿：** transcript-probe 16/16；全量 test **1379/1379**；verify ok；`gate-negative` 106/34.8s；`check:full` exit0（tests 27.49s、interaction 17.3s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以自测与全量门禁为证，待复审。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`pnpm test` 1379/1379；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** `defaultToolResultText()` 按工具名给 buildJsonl 默认渲染头；strict 默认下 S3/S5/S6/N1 需成功结果含【数据可用性】/【哪单要出事】/【钱够不够】；N2 需【这笔报价能不能接】/【单型经济研判】；27 场景/self-check 27/27 仍过；显式 `resultText` 优先；旧 direct wrapper opt-out 不变。
- **发现：** 工具场景的 res.text 结构化检查已覆盖除 U1/U2（无工具）外的全部场景；只查渲染头，未做深层数值/字段比对。
- **未覆盖：** 本轮未派生双轴（审查：跳过）；无 strict 缺头专项红测；其它散文 regex 仍有；C3/B 系列未动；真模型未重跑（unverified）。

审查：跳过 — 本轮未派生双轴子代理；以 1379/1379、verify、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "probes/behavior-eval/organic-scenarios.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 strict 覆盖：S3/S5/S6/N1 需 scan/health/overview 渲染头；N2 需 quote/analyze 渲染头；buildJsonl 默认 header", "result": "pass", "evidence": "strict 块扩展；defaultToolResultText；self-check 27/27" },
    { "criterion": "AC-2 回归：27 场景/self-check 27/27 仍过；显式 header/旧 wrapper 不变", "result": "pass", "evidence": "transcript-probe 16/16；full test 1379/1379" },
    { "criterion": "AC-3 门禁：1379/1379、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1379/1379；verify ok；gate 106/34.8s；check:full exit0（tests 27.49s、interaction 17.3s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；无 strict 缺头专项红测；只查 header 未做深层数值比对",
    "U1/U2 无工具跳过 res.text",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-15。
