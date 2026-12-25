---
status: 已定性
opened: 2026-12-25
---

# 轻盈 E2E 进本仓：Story Charter × 断言下沉 × 真实面门禁

> 状态：已定性 ｜ 问题：读完外部 focused brief `lightweight-user-story-e2e.md` 后，本仓该采纳哪些想法、拒绝哪些，怎样在不拖慢阻塞门的前提下抓到快测试漏掉的真 bug，并把教训变成可执行的门禁/流程？ ｜ 消费者：用户 2026-12-25 直派（Owner 决策）与 [轻盈 E2E 采纳 issue](../../settled_issues/2026-12-25-lightweight-e2e-adoption.md) ｜ 产出的卡：[轻盈 E2E 采纳：Story Charter 探索、断言下沉与真实面门禁](../../settled_issues/2026-12-25-lightweight-e2e-adoption.md) ｜ 结论：采纳四件——Story Charter 作为探索输入、断言下沉漏斗、双轨 oracle + 零异常底线、E2E 摩擦反推产品/流程；不照搬五层栈与运行时 LLM/CU。本仓 422 张已修 bug 中 e2e 来源仅 8 张，E2E 只当「真实边界判官」，不扩覆盖 ｜ 归档：2026-12-25

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-25-lightweight-e2e-adoption.md](2026-12-25-lightweight-e2e-adoption.md) | Phase 0 决策材料：本仓缺陷来源数据、六条 Story Charter、probe 级 E2E 资产初盘、门禁/流程建议与未验证边界 | 2026-12-25 |
| [2026-12-25-charter-s1-s2-run.md](2026-12-25-charter-s1-s2-run.md) | W1 实跑：S1 老板第一分钟、S2 这一笔报价（隔离 harness + 无头 Chrome，无新 bug） | 2026-12-25 |

## 边界

- Phase 0 时只做研究与决策留痕（不改 `packages/`、preset、tests、checks、probes，不跑新探索，不改门禁）；随后的落地与验收见 [issue](../../settled_issues/2026-12-25-lightweight-e2e-adoption.md)。
- Phase 0 的数字取自 2026-12-25 工作树：`current-verification.json` 当时为 422 bugs / 0 active / 869 tests / 49 gate-negative；落地后为 423 bugs / 0 active / 885 tests / 50 gate-negative。来源分布按 `_backlog/_archived/fixed_bugs/*.md` 的 `source` 字段计数。
