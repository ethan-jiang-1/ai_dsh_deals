---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B4-1：B4 平铺巨石（26 文件 >800L / 37,650L）— 实测否决

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B4）

**授权：** 用户 2026-12-29 goal 直派（B4；按第 4 节实测否决）。只记账；不改代码。

**问题与期望结果：** B4 目标：26 个平铺 >800L 巨石 Strangler（`styles.ts` 3,945L / `locales.ts` 3,022L / `deal-economics-core.ts` 2,787L / `connector-model.ts` 2,455L / `cockpit-dock.ts` 2,071L / `index.ts` 2,012L / `tooling.ts` 1,806L / `deal-board.ts` 1,521L 等）；消灭 `*Like` 196 影子接口、`quote-core`↔`deal-economics-core` 5 组重复类型、styles 死类/locales 双轨中文、connector 1,401L 巨函数等。

**实测：** 当前 `packages/dsh-deals-butler/src/**/*.ts` 中 >800L 文件 **26 个、合计 37,650 行**；前 8 大文件 3,945 / 3,022 / 2,787 / 2,455 / 2,071 / 2,012 / 1,806 / 1,521 行。B4 明确「长期按需求顺路 Strangler 拆小提交（不做大搬家）」，不是本轮可收口的小片；强行拆会触碰 30+ 文件、大量行为与渲染快照。

**实测否决：** 本轮剩余时间/上下文下不做 B4；记实测否决。留后续按热点单独立卡/Strangler（先 `deal-economics-core`/`quote-core` 重复类型或 `styles` 死类之一），不把 B4 写成完成。

**未决问题：** R3-余 仍待处理。

## 已知与未决

- 研究依据：B4 行；本轮 `wc -l` 实测 26 文件 / 37,650L。
- 不重复：未改任何文件；B4 与 B3 不同（B4 是生产巨石，B3 是测试债）。
- 负知识：不做大搬家；不把 >800L 简单行数当唯一指标；不伪造「拆完」。

## 方案与取舍

- **Behavioral What：** Current：26 个 >800L 文件、37,650L；Desired：按退出条件记实测否决。
- **Pre-Agreed Seam：** 无代码；实测 `wc -l`。
- **Out of Scope：** 本轮 Strangler 拆分；*Like/重复类型/死类/双轨中文。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 记录 B4 实测规模与实测否决；明确留后续 |
| 状态 | 无代码变化；1381/1381 沿用 |
| 边界 | 不做大搬家；不破坏渲染/契约 |
| 多出口 | plan/ROADMAP/VERIFICATION 同步否决 |
| 信任边界 | 仅文档；无网络/写业务；无 preset |
| 漂移 | `pnpm verify`；1381 沿用 |

## 真实面

真实面：`wc -l` 实测 26 文件 / 37,650L；`pnpm verify`。

## 验收标准

1. **AC-1 · 实测否决**：写明 26 文件 / 37,650L / 前 8 大文件数字与不在本轮继续的理由/后续入口。
2. **AC-2 · 不破坏**：不改代码；1381/1381 保持；verify ok。
3. **AC-3 · 记账**：plan/ROADMAP/VERIFICATION/issue 同步。

## 落地记录

开工：2026-12-29。改动：仅记账。

- **先红依据：** `wc -l` 26 文件 >800L，合计 37,650L；前 8 大文件 3,945/3,022/2,787/2,455/2,071/2,012/1,806/1,521。
- **实现：** 记录实测否决；不改代码。
- **绿：** `pnpm verify`；1381 沿用。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 `wc -l` 实测为依据。
- **命令：** `wc -l packages/dsh-deals-butler/src/**/*.ts` 统计 >800L；`pnpm verify`；B2-4 1381/1381 沿用。
- **结果：** 26 个 >800L 文件、合计 37,650L；前 8 大 3,945/3,022/2,787/2,455/2,071/2,012/1,806/1,521；B4 为长期 Strangler，本轮记实测否决，不改代码。
- **发现：** B4 明确「不做大搬家、按需求顺路」；剩余时间内硬拆风险高、收益不确定。
- **未覆盖：** 未派生双轴（审查：跳过）；B4 全部未做（实测否决）；R3-余 待处理。

审查：跳过 — 本轮未派生双轴子代理；以 `wc -l` 实测与 B2-4 1381/1381/verify 为证，待复审。

```json issue-evidence
{
  "changes": [
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 实测否决：写明 26 文件 / 37,650L / 前 8 大文件数字与不在本轮继续理由/后续入口", "result": "pass", "evidence": "wc -l 26 files 37,650L; top8 3945/3022/2787/2455/2071/2012/1806/1521" },
    { "criterion": "AC-2 不破坏：不改代码；1381/1381 保持；verify ok", "result": "pass", "evidence": "仅文档/issue；B2-4 1381/1381 沿用" },
    { "criterion": "AC-3 记账：plan/ROADMAP/VERIFICATION/issue 同步", "result": "pass", "evidence": "同步完成" }
  ],
  "gates": [
    { "command": "pnpm verify", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；B4 全部未做（实测否决）",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → B4 收口（实测否决）；续 R3-余。
