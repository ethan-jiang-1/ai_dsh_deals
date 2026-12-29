---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮最终取舍：剩余项正式放弃，不再扩展

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md)）

**授权：** 用户 2026-12-29 最终指示（不值得过的就放弃、时间重要、尽快结束）。只记账；不改代码。

**最终取舍（正式放弃）：**
- **B2 剩余**：policy 三分身（`archetype-override-store.ts` 1,102L + `archetype-registry.ts` 981L、3 组重复）与 branded types（跨 engine/tools/tests）——**放弃**；已落 B2-1..4/6（三入口 15 公共子入口 ≤15、棘轮、死门面 0、宽桶裁剪）。
- **B3 其余**：24 个 `client-hooks` 引用、15 份 `*-regressions*`、源码正则测、runtime 去重——**放弃**；已落 B3-2（deal-canvas 真 React SSR，25→24）。
- **B4 其余**：25 个 >800L 巨石——**放弃**；已落 B4-2（styles 62 死类/70 死规则，3,945→3,769L）。
- **C3 真模型 Smoke**：`~/.dsh` 无凭据，命令 exit1 blocked——**放弃本轮**；并发 C3-1 与 V0.2 Seam C3-3 已落。

**不再做的理由：** 剩余均为跨多域大重构或外部凭据阻塞，投入产出比低；既有 veto/证据已记录，继续只会拖时间。不伪造完成。

## 已知与未决

- 剩余项已正式放弃，不进入后续本轮；将来若重启须另立新卡。

## 方案与取舍

- 本轮只做最终取舍记录，不改代码/测试/计划执行面；B2/B3/B4 已有落地部分保持。

## 验收标准

1. 剩余四项逐项写明「放弃」与理由。
2. 计划表/VERIFICATION/ROADMAP 同步最终状态。
3. `pnpm verify` ok；历史 1384/1384 保持；无代码改动。

## 落地记录

- 开工：2026-12-29。
- 实现：最终取舍卡；更新计划表 B2/B3/B4/C3 状态与收口说明。
- 绿：`pnpm verify`；1384/1384 沿用。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（最终取舍记账）。
- **命令：** `pnpm verify`；历史 B2-6/B3-2/B4-2 的 1384/1384、gate 106、checkfull exit0 沿用。
- **结果：** 剩余四项正式放弃；无代码变化；计划表状态更新为放弃。
- **发现：** 继续投入的边际收益低；B2 ≤15 已真正完成，B3/B4 各有一个原子切片，其余不拖。
- **未覆盖：** 剩余项（正式放弃）；真模型 blocked。

## 真实面

- 真实面：`pnpm verify`；1384/1384（历史）；无代码改动；真模型未验证（blocked）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 四项放弃写回；不伪称完成 |
| 状态 | 无代码改动；工作树 clean |
| 边界 | 不启动新重构；不改历史卡 |
| 多出口 | 计划/VERIFICATION/ROADMAP/索引同步 |
| 信任边界 | 仅文档；无网络/写业务；无 preset |
| 漂移 | verify ok；1384/1384 沿用 |

## 关闭条件

- 最终取舍记录归档；goal 结束。

审查：跳过 — 最终取舍记账；以 B2-6/B3-2/B4-2 的 1384/1384、verify、gate 106、checkfull exit0 与本次 verify 为证。

```json issue-evidence
{
  "changes": [
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 剩余四项逐项写明放弃与理由", "result": "pass", "evidence": "B2 三分身/branded types；B3 其余；B4 其余；C3 真模型 Smoke blocked" },
    { "criterion": "AC-2 计划/VERIFICATION/ROADMAP 同步最终状态", "result": "pass", "evidence": "计划表状态改为放弃；VERIFICATION 记录；ROADMAP 最近归档" },
    { "criterion": "AC-3 pnpm verify ok；历史 1384/1384 保持；无代码改动", "result": "pass", "evidence": "verify ok；仅文档/issue 变更" }
  ],
  "gates": [{"command": "pnpm verify", "exit": 0}],
  "unverified": ["B2 三分身/branded types 放弃", "B3/B4 其余放弃", "C3 真模型 blocked"]
}
```
