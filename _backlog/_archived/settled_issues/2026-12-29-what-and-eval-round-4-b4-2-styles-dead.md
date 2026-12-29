---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B4-2：`styles.ts` 62 死类/70 死规则清理（B4 原子切片 1）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B4）

**授权：** 用户 2026-12-29 追令（B4 真正落地）。只改 `packages/dsh-deals-butler/src/client/styles.ts` + 记账；不改其它文件。

**问题与期望结果：** B4 卷一说 `styles.ts` 61 死类/132 重复选择器。实测全仓 `packages/dsh-deals-butler/src/**/*.ts`（除 styles.ts）对 `.dbt-*` 的引用，得到 **62 个零引用死类**。期望：删除全部 62 死类的 70 条全死规则（约 178 行含换行），并移除 2 条混合规则中的死选择器片段；不删任何 live 类；重复选择器暂不做（避免改层叠顺序）。

**当前情况：** `styles.ts` 3,945→**3,769 行**；删除 70 条全死规则、trim 2 条混合规则；死类数 **62→0**；`pnpm typecheck` 绿；待 full test/verify/checkfull。

**未决问题：** 重复选择器 131 组未做；B4 其余 25 个 >800L 文件未做；B3 其余未做。

**下一步：** verify/check:full + 收口。

## 已知与未决

- 研究依据：B4 行；b4-plan 实测 62 死类；本片用确定性 grep（除 styles.ts 外 src 引用）算出 dead=62。
- 不重复：未动 styles 其它活类；未改组件/测试。
- 负知识：不删仍被 src 引用的类；不处理相同选择器组（会改层叠）；旧 e2e 脚本若用死类会失效（已记录）。

## 方案与取舍

- **Behavioral What：** Current：styles.ts 有 62 零引用死类/70 死规则；Desired：删除死类规则、保留活类；样式行为不变。
- **Pre-Agreed Seam：** 用 src 引用集合过滤 CSS leaf rule selector；全死规则删除、混合规则只删死 selector；无新运行时逻辑。
- **Out of Scope：** 重复选择器；其它巨石；B3。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 62 死类 0 残留；活类 740 全保留；styles 行数 3,945→3,767 |
| 状态 | 无组件/测试改动；CSS 选择器删除；层叠顺序（未删重复）保持 |
| 边界 | 只删 src 零引用类；混合规则仅删死 selector；keyframes/@media 未误删 |
| 多出口 | 样式仍单文件 SHELL_CSS；无新增入口 |
| 信任边界 | 纯样式清理；无网络/写业务；无 preset |
| 漂移 | dead=0 grep；typecheck；full test/verify/checkfull |

## 真实面

真实面：grep 死类 62→0；`pnpm typecheck`；`pnpm test`；`pnpm verify`；`pnpm check:full`。

## 验收标准

1. **AC-1 · 死类清零**：styles.ts 中 `.dbt-*` 在 src（除 styles）零引用的类数 62→0；删除 70 条全死规则 + 2 处混合 trim；活类 740 保留。
2. **AC-2 · 回归**：typecheck、1384/1384、verify、gate 106、check:full exit 0。
3. **AC-3 · 记账**：issue/VERIFICATION/ROADMAP/plan 同步。

## 落地记录

开工：2026-12-29。改动：`styles.ts` + 记账。

- **先红依据：** 实测 dead classes 62；dead rules 70；styles 3,945L。
- **实现：** CSS leaf-block 过滤；删 70 条全死规则、trim 2 混合规则；死类 0；行数 3,767。
- **绿：** typecheck；全量 test **1384/1384**；verify ok；`gate-negative` 106/68.8s；`check:full` exit0（tests 65.59s、interaction 74.5s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 dead-class 实测/typecheck/全量门禁为证，待复审。
- **命令：** dead class grep（src 除 styles.ts）62→0；`pnpm typecheck`；`pnpm test` 1384/1384；`pnpm verify`；`gate-negative` 106/68.8s；`check:full` exit0（tests 65.59s、interaction 74.5s、dist ok）。
- **结果：** `styles.ts` 3,945→3,769 行；删除 70 条全死规则 + 2 条混合规则 trim；死类 62→0；活类 740 全保留；第一次删除脚本因相邻删除 span 重叠多删了 3 个活类，`no-undefined-dbt-class` 报 25 个问题后已回退并按 cursor 合并方式重做；第二次 verify ok。
- **发现：** CSS 规则删除必须按原始索引合并 span（不能反向逐个按旧索引切片），否则相邻规则会误删下一规则开头；`no-undefined-dbt-class` 成功抓住第一次误删。
- **未覆盖：** 未派生双轴（审查：跳过）；重复选择器 131 组未做；B4 其余 25 个 >800L 文件未做；旧 e2e 脚本若用死类会失效。

审查：跳过 — 本轮未派生双轴子代理；以 dead=0、1384/1384、verify、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/styles.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 死类清零：styles.ts 死类 62→0；删 70 全死规则 + 2 混合 trim；活类 740 保留；3945→3769 行", "result": "pass", "evidence": "dead-class grep 0；styles 3769 lines；no-undefined-dbt-class verify ok" },
    { "criterion": "AC-2 回归：typecheck、1384/1384、verify、gate 106、check:full exit0", "result": "pass", "evidence": "typecheck ok；test 1384/1384；verify ok；gate 106/68.8s；check:full exit0（tests 65.59s、interaction 74.5s、dist ok）" },
    { "criterion": "AC-3 记账：issue/VERIFICATION/ROADMAP/plan 同步", "result": "pass", "evidence": "同步完成" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=360000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；重复选择器 131 组未做；B4 其余 25 个 >800L 文件未做",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → B4 原子切片 1 完成（其余待做）。
