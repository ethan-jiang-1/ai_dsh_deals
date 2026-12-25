---
status: 待落地
opened: 2026-12-25
---

# 轻盈 E2E 采纳：Story Charter 探索、断言下沉与真实面门禁

> 立卡：2026-12-25 ｜ 状态：待落地 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：proposed — [轻盈 E2E 进本仓：Story Charter × 断言下沉 × 真实面门禁](../research/lightweight-e2e-adoption/README.md)

**问题与期望结果：** 每次只读猎取仍能抓出几十到上百张 bug（第五轮 111 张），而 422 张已修 bug 里 e2e 来源只有 8 张；E2E 已贵且不在日常快门。期望只取外部 brief 的「用户故事 → 探索 → 下沉 → 反推」最薄一层：下一轮探索用 Story Charter，发现的可下沉断言落到 node:test，真实边界只留极薄探针；并把 E2E 教训落成少量流程/门禁字段，不靠加 E2E 覆盖。

**当前情况：**
- 依据见 [研究题](../research/lightweight-e2e-adoption/README.md)（六条 Story Charter、probe 级资产初盘、门禁建议）。
- source 分布：contract 330 / gate 34 / audit 30 / toolchain 19 / e2e 8 / runtime 1（422）；第五轮 111 张 e2e 0。
- 现有 `check:runtime` 探针 8 组；`v2-page-e2e.ts` 1549 行、`page-smoke.ts` 646 行、`connector-live-e2e.ts` 531 行；`page-states` 每个 fixture 各起一次 harness+Chrome。
- 已定：不采纳完整五层栈 / 运行时 LLM / 100 次 CI；e2e 来源若下轮仍 <5%，停止加 E2E 覆盖。

**未决问题：** 无（Owner 2026-12-25 已拍板按本文范围做；门禁改动落地时按 `checks/AGENTS.md` 先写判据形状 + 变异矩阵）。唯一待实测的是 `check:runtime` 当前耗时与候选探针的真实代价（Phase 1 记录）。

**下一步：** 按 `## 方案与取舍` 的 Phase 1 → 2 → 3 推进；Phase 1 先跑 charter 驱动的只报不修探索。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [class-level-guards.md](../methods/class-level-guards.md)：「Prefer higher leverage first」与「start with the cheapest boundary that truly sees the failure」正是下沉漏斗的既有原则；本卡不新造方法论，只把它用于 E2E。
  - [stop-recurring-agentic-bugs 研究](../_archived/research/stop-recurring-agentic-bugs/README.md)：311 张里 173 张（55.6%）引用过更早的 BUG；类级守卫/二次熔断是主杠杆。E2E 是补充，不是主杠杆。
  - [bug-hunt-round-one-retro](../_archived/research/bug-hunt-round-one-retro/README.md)：真实 DSH 边界探针、跨出口投影 oracle、属性/差分边界套件已是既有防线。
  - [probes/README.md](../../probes/README.md)：现有探针清单与边界（不证明视觉/可用性）。
  - 外部 brief `lightweight-user-story-e2e.md`（不在本仓）只作方法参考，其行业数字未复验。

## 方案与取舍

**W1 Story Charter → 下一轮探索（Phase 1，时间盒 1 天，只报不修）**
- 用研究题 §三 的六条 charter 中至少 2 条，跑隔离 harness + 无头 Chrome（可本地 mock provider，不碰真模型）。
- 每条发现：确定性复现 + 截图/console 证据 + 只读领域真态（snapshot/engine 同值）；`bug:new` 建卡；无发现也留「跑过与未覆盖」。
- 不修代码、不改 preset、不写共享 profile、不建真实 schedule。

**W2 断言下沉（Phase 2，最优先）**
- 先做 probe 级/断言级盘点（记 `观察面 / 为什么不能下沉 / 行数 / 耗时`）；候选：`page-states` 4 fixtures 的文案断言、`ledger-quick-refresh` 的刷新状态转移、`v2` 的纯文本/投影断言。
- 至少 2 条候选真正下沉到 `tests/`（先红后绿），浏览器只留一条最小真实路径；记录 `check:runtime` 前后耗时。
- 新/剩 e2e 断言必须带「为什么低层测不到」；`harness-smoke` / `overlay` / `dsh-contract` / `dist-smoke` 不动。

**W3 零异常底线（Phase 2，测试代码）**
- 抽共用 helper 统一 console error / 未捕获异常 / 未处理 Promise / 4xx-5xx；先接 `page-smoke`、`v2`、`connector-live-e2e`、`ledger-quick-refresh`；负控证明会红。

**W4 流程/门禁字段（Phase 2/3，逐条先红后绿）**
- issue 卡加「真实 DSH/页面面：probe / 未验证原因」字段（形状门）。
- 新探针准入：连续 3 次绿 + 记录耗时 + 不用绝对墙钟阈值。
- 可选：`docs/verification/E2E-ASSET-MAP.md` 台账 + 只减不增棘轮（若做门禁，先 `## 判据形状` + gate-negative 变异）。
- 双轨 oracle：page 探针同时断 DOM 与 snapshot/engine 同值。

**不做的：** 完整五层栈 / WebMCP / 运行时 LLM·VLM·CU 进 CI / 100 次 CI 复跑 / 5–10 charter 真人校准 / 测试产码比例刹车 / 剪 skill。**停止规则：** 下轮 e2e 来源仍 <5% → 停止加 E2E 覆盖。

## 逃逸面清单

不适用 — 本卡是测试资产/流程/门禁任务，不改产品行为；测试资产自身要按「先红后绿」证明能失败，见验收标准。

## 验收标准

1. **Story Charter 已实跑：** 至少 2 条 charter 跑过真实隔离 harness + 无头 Chrome；有 bug 卡的带确定性复现 + 可见证据 + 只读领域真态；无发现也留「跑过与未覆盖」。Phase 1 时间盒 1 天。
2. **资产盘点：** 每个 `check:runtime` 探针有 `观察面 / 为什么不能下沉 / 行数 / 耗时` 记录；给出断言级 Top 候选。
3. **下沉落地：** 至少 2 条候选断言下沉到 `tests/`（先红后绿，红证 exit≠0）；浏览器探针删/缩对应断言；`check:runtime` 前后耗时实测记录；`pnpm check` 绿。
4. **零异常底线：** 共用 helper 被 ≥2 个 page probe 使用，覆盖 console error / 未捕获异常 / 未处理 Promise / 4xx-5xx，并有负控证明会红。
5. **流程/门禁：** issue 卡「真实面」字段落地；新探针准入（3 连绿 + 耗时）写入流程；如加 probe 台账门禁，有 `## 判据形状` 与 gate-negative 变异。
6. **验证与边界：** `pnpm check`、`pnpm check:full` exit 0 并更新 `current-verification.json`；`pnpm backlog:verify` 绿；未验证边界写明；不碰 `presets/deals.patch.yml` / 全局 profile / 真实 schedule。

## 落地记录

- **2026-12-25 立项（Owner 决策）＋ Phase 0 完成：** 用户直派「你是这个项目的 Owner，你来判断吧，我相信你，记得要留痕啊，至少需要出现 issue」。读完外部 brief 后对账本仓 source 分布与五轮猎取，采纳 4 件、拒绝 6 件（见 [研究题](../research/lightweight-e2e-adoption/README.md) 与 [材料](../research/lightweight-e2e-adoption/2026-12-25-lightweight-e2e-adoption.md)）；六条 Story Charter 与 probe 级 E2E 资产初盘已落研究题。
- **尚未开工：** Phase 1（charter 探索）、Phase 2（下沉 + 零异常 helper + 流程字段）、Phase 3（门禁，按需）。本轮未改产品源码/preset/门禁。

## 反例走查

（收口前由独立非实现者执行；本卡为测试资产/流程任务，至少走查「下沉后的测试能否在旧实现上红」与「零异常 helper 负控」。）

## 关闭条件

- 验收标准 1–5 有证据，6 通过；`json issue-evidence` 的 criteria 全 pass；`审查：通过 — …` 或按规写明跳过理由；与支撑研究题同变更归档。
- 或 Owner 明确叫停/停止（写入 `## 落地记录` 与 issue-evidence 的 unverified）。
