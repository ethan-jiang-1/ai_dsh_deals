---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮追令收口：B2 ≤15 落地 + B3/B4 原子切片，剩余实测否决

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) 追令）

**授权：** 用户 2026-12-29 追令（继续落地 + 尽快结束）。只记账；不改代码。

**本轮追令落地（3 commits）：**
- `f1d44d1` B2-6：workflow 6 / policy 5 / ledger 4 公共子入口全部 ≤15，15 入口 ratchet；全仓 import 迁移；1384/1384；verify/gate/checkfull 绿。
- `1668e5f` B3-2：deal-canvas 测试真 React SSR 去 `client-hooks`；client-hooks 引用 25→24；1384/1384。
- `a2da597` B4-2：`styles.ts` 62 死类/70 死规则清理；3,945→3,769L；死类 62→0；1384/1384。

**剩余（实测否决，不再本轮继续）：**
- B2 三分身 / branded types：B2-5 实测否决（2,083L 两文件、3 组重复；跨域品牌改造大）。
- B3 其余：24 个 client-hooks 引用 / 15 regressions / 37 正则测 / runtime 去重；B3-1 已否决，B3-2 仅原子切片 1。
- B4 其余：25 个 >800L 巨石（原 26 个，styles 已减）；B4-1 已否决，B4-2 仅原子切片 1。
- C3 真模型 Smoke 仍 blocked（无凭据）；behavior-eval 仍 unverified。

**结论：** 本轮按 1 小时预算尽量推进并收口；B2 ≤15 已真正落地，B3/B4 各完成 1 个低风险原子切片；剩余按实测否决记录，不伪造完成。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（多 Agent 尝试遇 TRANSPORT，未改文件）；以 commit/全量门禁为证。
- **命令：** 3 个 commit 的 1384/1384、verify、gate 106、check:full exit0；`pnpm verify`；`git status` clean。
- **结果：** B2-6/B3-2/B4-2 已归档；剩余仍为 veto。
- **发现：** 追令最大收益是把 B2 ≤15 真正做完；B3/B4 全量不是 1 小时内可安全完成。
- **未覆盖：** B2 三分身/品牌类型；B3/B4 剩余；双轴；真模型。

审查：跳过 — 追令收口；以 3 个 commit 与 1384/1384 为证。

```json issue-evidence
{
  "changes": ["docs/verification/VERIFICATION.md", "docs/verification/current-verification.json", "docs/product/ROADMAP.md", "_backlog/issues/README.md", "_backlog/_archived/settled_issues/README.md"],
  "criteria": [
    { "criterion": "AC-1 本轮 3 个追令切片落地且归档", "result": "pass", "evidence": "f1d44d1 B2-6; 1668e5f B3-2; a2da597 B4-2" },
    { "criterion": "AC-2 剩余实测否决写回", "result": "pass", "evidence": "B2 三分身/品牌类型、B3/B4 其余、C3 blocked 均记录" },
    { "criterion": "AC-3 收口验证", "result": "pass", "evidence": "1384/1384；verify ok；checkfull exit0 于 B2-6/B3-2/B4-2" }
  ],
  "gates": [{"command": "pnpm verify", "exit": 0}],
  "unverified": ["B2 三分身/品牌类型", "B3/B4 其余", "真实模型 blocked"]
}
```

## 已知与未决

- 剩余项见上；B2 三分身/品牌类型、B3/B4 其余、C3 blocked 均仍为实测否决/未验证。

## 方案与取舍

- 本轮不再开新重构，只收口已落的 B2-6/B3-2/B4-2 并写回剩余否决；不在 1 小时预算外继续扩面。

## 验收标准

1. 3 个追令切片已提交/归档。
2. 剩余实测否决写回。
3. `pnpm verify` ok；历史 1384/1384 与 checkfull exit0 记录保留。

## 落地记录

- 开工：2026-12-29。
- 实现：B2-6 `f1d44d1`、B3-2 `1668e5f`、B4-2 `a2da597`；本卡只记账。
- 绿：`pnpm verify`；3 切片各自 1384/1384、gate 106、checkfull exit0。

## 真实面

- 真实面：3 个切片的 1384/1384、verify、gate 106、check:full exit0；真模型 Smoke 仍 blocked（无凭据），未验证。

## 关闭条件

- 追令收口：3 切片已归档；剩余按实测否决保留，不再本轮继续。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 3 个追令切片已提交；剩余 veto 写回 |
| 状态 | 无代码变更（本卡仅记账）；工作树 clean |
| 边界 | 不把 veto 写成完成；真模型 blocked |
| 多出口 | VERIFICATION/ROADMAP/plan/索引同步 |
| 信任边界 | 仅文档；无网络/写业务；无 preset |
| 漂移 | verify ok；1384/1384 沿用 |
