---
status: 已定性
opened: 2026-12-31
---

# Minke UI/UX 1.0 (V12) 后真机全界面走查：界面现实、衔接断点与底层支持落差

> 状态：已定性 ｜ 问题：V10–V12 界面与信息架构调整密集落地后，真实 harness 端到端运行页面是否还站得住？逐页走查撞到哪些界面问题、页面衔接断点、与底层 Host 契约/数据面脱节？哪些是同一根因的多个表现，哪些是系统性能力缺口？ ｜ 消费者：[数据源台账单一真源](../../settled_issues/2026-12-31-v12-source-ledger-single-truth.md)、[e2e 快照契约恢复](../../settled_issues/2026-12-31-e2e-snapshot-contract-en-sweep.md)、[交互边界 Esc/离线/过渡](../../settled_issues/2026-12-31-v12-escape-offline-transition-boundaries.md)、[V12 UI 细节 EN 字形](../../settled_issues/2026-12-31-v12-en-sidebar-glyph.md) ｜ 产出的卡：同上四张 issue ｜ 结论：已定性并 promote 为 4 张 issue，全部已结归档（2026-12-31） ｜ 归档：2026-12-31

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-31-ui-1-0-reality-e2e-audit.md](2026-12-31-ui-1-0-reality-e2e-audit.md) | 逐页走查记录、证据、问题台账（R-01…R-10）与 4 条系统性断层归类 | 2026-12-31 |
| [evidence/](evidence/) | 18 张本轮真机 / e2e 截图（zh、EN、暗色、390、xlsx-mapped fixture、e2e 失败现场）；按仓库 `*.png` 忽略策略仅在工作树，不入 git | 2026-12-31 |

## 调研边界

- **本轮范围**：启动真实隔离 harness（生产 client bundle + 真 Host 路由），逐页走查 V12 的四个左栏一级页（眼前生意 / 知识地图 / 生意规矩 / 数据助手）、设置、对话与 DSH 原生叠层；再叠加 e2e charter 与真实点击的交互。
- **只报不修**：不改生产代码；结论写入本目录。问题取证不改卡，待用户确认后再决定去向。

## 当前进展（2026-12-31）

已跑完一轮：`pnpm check` 绿、`e2e:charters` 16/16，但 `pnpm e2e:run --scenario all` **5 红**（其中 US-V8-11 / US-V8-14 是 12-29 还绿的新红）、`check:runtime` 一次对比度 flake。真机走查发现 10 个口子（R-01…R-10），归为 4 条断层：数据源真相多份、旧约束绕过、状态边界不闭合、验证契约漂移。详见正文 §3–§5；§6 有 4 个需要用户拍板的口径问题。

**Promote（2026-12-31，用户授权静默自主推进）**：用户拍板「可以准备 promote 到 issue 准备落地」并授权自主推进。R-01/R-05 → [数据源台账单一真源](../../settled_issues/2026-12-31-v12-source-ledger-single-truth.md)；R-02/R-08 → [e2e 快照契约恢复](../../settled_issues/2026-12-31-e2e-snapshot-contract-en-sweep.md)；R-03/R-04/R-09 → [交互边界 Esc/离线/过渡](../../settled_issues/2026-12-31-v12-escape-offline-transition-boundaries.md)；R-06/R-07 → [V12 UI 细节 EN 字形](../../settled_issues/2026-12-31-v12-en-sidebar-glyph.md)。R-10（新会话无 sessionId 就没有状态条）经观察是设计边界，**不立卡、不改**；§6 的 4 个口径问题由各 issue 的「未决问题」自决（用户可改判）。
