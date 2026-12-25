---
status: 已结
opened: 2026-12-25
---

# 轻盈 E2E 采纳：Story Charter 探索、断言下沉与真实面门禁

> 立卡：2026-12-25 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [轻盈 E2E 进本仓：Story Charter × 断言下沉 × 真实面门禁](../research/lightweight-e2e-adoption/README.md)

**问题与期望结果：** 每次只读猎取仍能抓出几十到上百张 bug（第五轮 111 张），而 422 张已修 bug 里 e2e 来源只有 8 张；E2E 已贵且不在日常快门。期望只取外部 brief 的「用户故事 → 探索 → 下沉 → 反推」最薄一层：下一轮探索用 Story Charter，发现的可下沉断言落到 node:test，真实边界只留极薄探针；并把 E2E 教训落成少量流程/门禁字段，不靠加 E2E 覆盖。

**当前情况：**
- 依据见 [研究题](../research/lightweight-e2e-adoption/README.md)（六条 Story Charter、probe 级资产初盘、门禁建议）。
- source 分布：contract 330 / gate 34 / audit 30 / toolchain 19 / e2e 8 / runtime 1（422）；第五轮 111 张 e2e 0。
- 现有 `check:runtime` 探针 8 组；`v2-page-e2e.ts` 1549 行、`page-smoke.ts` 646 行、`connector-live-e2e.ts` 531 行；`page-states` 每个 fixture 各起一次 harness+Chrome。
- 已定：不采纳完整五层栈 / 运行时 LLM / 100 次 CI；e2e 来源若下轮仍 <5%，停止加 E2E 覆盖。
- 复跑观察（2026-12-25）：宿主高负载下 `page-smoke` 的 WelcomeNotice 未关闭假红与 `v2` FTS 固定 1600ms 假红已立 [BUG-423](../fixed_bugs/BUG-423-page-probe-wait-early-return.md)；未修。

**未决问题：** 无（Owner 2026-12-25 已拍板按本文范围做；门禁改动落地时按 `checks/AGENTS.md` 先写判据形状 + 变异矩阵）。唯一待实测的是 `check:runtime` 当前耗时与候选探针的真实代价（Phase 1 记录）。

**下一步：** 按 `## 方案与取舍` 的 Phase 1 → 2 → 3 推进；Phase 1 先跑 charter 驱动的只报不修探索。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [class-level-guards.md](../../methods/class-level-guards.md)：「Prefer higher leverage first」与「start with the cheapest boundary that truly sees the failure」正是下沉漏斗的既有原则；本卡不新造方法论，只把它用于 E2E。
  - [stop-recurring-agentic-bugs 研究](../research/stop-recurring-agentic-bugs/README.md)：311 张里 173 张（55.6%）引用过更早的 BUG；类级守卫/二次熔断是主杠杆。E2E 是补充，不是主杠杆。
  - [bug-hunt-round-one-retro](../research/bug-hunt-round-one-retro/README.md)：真实 DSH 边界探针、跨出口投影 oracle、属性/差分边界套件已是既有防线。
  - [probes/README.md](../../../probes/README.md)：现有探针清单与边界（不证明视觉/可用性）。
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

## 真实面

- 真实 DSH 挂载 / 工具可见 / 配置 schema：`pnpm probe:harness`、`pnpm probe:overlay`、`pnpm probe:dsh-contract` 继续覆盖；本卡不改 preset/工具。
- 真实页面 / 浏览器：Phase 1 的 S1/S2 charter 实跑（隔离 harness + 无头 Chrome）与 `pnpm probe:page`、`pnpm probe:page:states`、`pnpm probe:v2`、`pnpm probe:ledger-refresh` 覆盖；真实远端 LLM 多轮与真人视觉/可用性未验证（本卡不主张）。
- 未验证：真实远端模型行为、真实企业数据、真人视觉/可用性。

## 验收标准

1. **Story Charter 已实跑：** 至少 2 条 charter 跑过真实隔离 harness + 无头 Chrome；有 bug 卡的带确定性复现 + 可见证据 + 只读领域真态；无发现也留「跑过与未覆盖」。Phase 1 时间盒 1 天。
2. **资产盘点：** 每个 `check:runtime` 探针有 `观察面 / 为什么不能下沉 / 行数 / 耗时` 记录；给出断言级 Top 候选。
3. **下沉落地：** 至少 2 条候选断言下沉到 `tests/`（先红后绿，红证 exit≠0）；浏览器探针删/缩对应断言；`check:runtime` 前后耗时实测记录；`pnpm check` 绿。
4. **零异常底线：** 共用 helper 被 ≥2 个 page probe 使用，覆盖 console error / 未捕获异常 / 未处理 Promise / 4xx-5xx，并有负控证明会红。
5. **流程/门禁：** issue 卡「真实面」字段落地；新探针准入（3 连绿 + 耗时）写入流程；如加 probe 台账门禁，有 `## 判据形状` 与 gate-negative 变异。
6. **验证与边界：** `pnpm check`、`pnpm check:full` exit 0 并更新 `current-verification.json`；`pnpm backlog:verify` 绿；未验证边界写明；不碰 `presets/deals.patch.yml` / 全局 profile / 真实 schedule。

## 落地记录

- **2026-12-25 立项（Owner 决策）＋ Phase 0 完成：** 用户直派「你是这个项目的 Owner，你来判断吧，我相信你，记得要留痕啊，至少需要出现 issue」。读完外部 brief 后对账本仓 source 分布与五轮猎取，采纳 4 件、拒绝 6 件（见 [研究题](../research/lightweight-e2e-adoption/README.md) 与 [材料](../research/lightweight-e2e-adoption/2026-12-25-lightweight-e2e-adoption.md)）；六条 Story Charter 与 probe 级 E2E 资产初盘已落研究题。
- **2026-12-25 全量落地（用户直派「一口气全跑完」）：** ① **W1**：S1 老板第一分钟、S2 这一笔报价在隔离 harness + 无头 Chrome 实跑（临时 `DSH_HOME`、`DEALS_DEMO=0`、无真模型）；证据与未覆盖见 [S1+S2 实跑记录](../research/lightweight-e2e-adoption/2026-12-25-charter-s1-s2-run.md)，无新 bug。② **W2**：`missing-opportunities` / `missing-quotes` 的文案 oracle 下沉到 [快照测试](../../../tests/engine/page-state-data-oracle.contract.test.ts) + [SSR 渲染测试](../../../tests/client/view-render.test.ts)；`page-states` 4→2 fixtures；临时回退 `health.ts`/`quote.ts` 分支得红 exit 1 → 绿 exit 0。③ **W3**：新增 [page-runtime-guard.ts](../../../probes/page-runtime-guard.ts)（console/exception/unhandled/4xx-5xx 共用、脱敏），4 个 page probe 接入，负控单测；新增 [page-welcome.ts](../../../probes/page-welcome.ts) 修 BUG-423；另把 page-smoke 的 studio 保存从固定 150ms 等待改为等保存按钮 enabled（改阈值后偶发假红）。④ **W4**：`checks/backlog.ts` 新增 `opened ≥ 2026-12-25` 的 `## 真实面` 必填门 + 模板 + gate-negative 变异（49→50）；[probes/README.md](../../../probes/README.md) 新探针准入；[E2E-ASSET-MAP.md](../../../docs/verification/E2E-ASSET-MAP.md) 台账。⑤ **BUG-423** 已修并归档（[卡](../fixed_bugs/BUG-423-page-probe-wait-early-return.md)）。⑥ 验证：`pnpm check:full` exit 0（见 issue-evidence 的 gates）；本轮未改产品源码/preset。

## 反例走查

- **日期 / 执行者**：2026-12-25 / 独立只读子代理 `e2e-review`（非实现者）。
- **命令**：`git status --short`、`git diff`、`node --test tests/probes/page-runtime-guard.unit.test.ts tests/probes/welcome-notice-wait.unit.test.ts tests/engine/page-state-data-oracle.contract.test.ts`、`node --test tests/checks/page-states.contract.test.ts tests/checks/backlog.test.ts tests/client/view-render.test.ts`、`./node_modules/.bin/tsc -p tsconfig.json`、`node checks/verify.ts`、`node checks/backlog.ts verify`、`node checks/gate-negative.ts`。
- **结果**：首轮 0 P0 / 2 P1 / 4 P2；P1 与 P2 修复后复核 PASS（P1-2 最终记录在 check:full 收口时更新）。
- **发现**：P1-1 WelcomeNotice 在 settings loading 时 body 无标题仍早退；P1-2 verify 红（E2E 台账缺 + digest/counts 旧）；P2-1 HTTP 错误 URL 未脱敏；P2-2 page-states 下沉不等价 DOM 覆盖；P2-3 门禁文档同步缺；P2-4 4xx 范围扩大风险。均修复：`page-welcome.ts` 的 ack 等待；台账 + 最终记录；`recordResponse` 脱敏；SSR 测试 + 删 `doesNotMatch`；checks/README 变异矩阵 + 根 AGENTS；`httpErrorFilter` 限定 `/deals-butler/`。
- **未覆盖**：审查者未跑 check:runtime / 浏览器探针 / 全量 pnpm test（由本卡 gates 承担）；真实远端 LLM / 真实企业数据 / 真人视觉可用性。

审查：通过 — e2e-review（独立只读子代理，非实现者）/ 2026-12-25 / 首轮 2 P1 + 4 P2 全修，复核 PASS

```json issue-evidence
{
  "changes": [
    "probes/page-runtime-guard.ts",
    "probes/page-welcome.ts",
    "probes/page-smoke.ts",
    "probes/page-inspect.ts",
    "probes/v2-page-e2e.ts",
    "probes/connector-live-e2e.ts",
    "probes/ledger-quick-refresh.ts",
    "probes/page-states.ts",
    "probes/README.md",
    "tests/probes/page-runtime-guard.unit.test.ts",
    "tests/probes/welcome-notice-wait.unit.test.ts",
    "tests/engine/page-state-data-oracle.contract.test.ts",
    "tests/checks/page-states.contract.test.ts",
    "tests/checks/backlog.test.ts",
    "tests/client/view-render.test.ts",
    "checks/backlog.ts",
    "checks/gate-negative.ts",
    "checks/README.md",
    "docs/verification/E2E-ASSET-MAP.md",
    "docs/verification/README.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/FEATURE-MAP.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "AGENTS.md",
    "_backlog/AGENTS.md",
    "_backlog/issues/README.md",
    "_backlog/research/README.md",
    "_backlog/bugs/README.md",
    "_backlog/_archived/research/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/_archived/fixed_bugs/README.md"
  ],
  "criteria": [
    { "criterion": "1 Story Charter 至少 2 条实跑（真实 harness + Chrome）", "result": "pass", "evidence": "2026-12-25-charter-s1-s2-run.md：S1 首屏 L1 滞后 16 天 + 金蝶云星空 2,450,000；改账本→刷新 3,450,000；改规则 1200→1500→snapshot 1500 + 页面 15%；S2 personDays 1200→-50 dirty→重置 1200；runtime issues 0" },
    { "criterion": "2 资产盘点（观察面/为什么不能下沉/行数/耗时）", "result": "pass", "evidence": "docs/verification/E2E-ASSET-MAP.md；wc -l 行数逐项核对；耗时见 §计时（2026-12-25 实测）" },
    { "criterion": "3 至少 2 条断言下沉（红→绿）", "result": "pass", "evidence": "tests/engine/page-state-data-oracle.contract.test.ts + tests/client/view-render.test.ts；page-states 4→2；临时回退 health.ts/quote.ts 分支 → exit 1，恢复 → exit 0" },
    { "criterion": "4 零异常 helper 被 ≥2 个 page probe 使用并有负控", "result": "pass", "evidence": "probes/page-runtime-guard.ts + tests/probes/page-runtime-guard.unit.test.ts（7 tests）；page-smoke/v2/connector/ledger 接入；console/exception/unhandled/4xx-5xx + 脱敏" },
    { "criterion": "5 流程/门禁字段落地", "result": "pass", "evidence": "checks/backlog.ts 的 opened ≥ 2026-12-25 ## 真实面 必填门；tests/checks/backlog.test.ts 新例；gate-negative 50/50；probes/README 新探针准入；E2E-ASSET-MAP" },
    { "criterion": "6 验证与边界", "result": "pass", "evidence": "pnpm check:full exit 0；pnpm verify ok；pnpm backlog:verify ok；current-verification.json 更新（tests 885 / testFiles 131 / gateNegative 50）" },
    { "criterion": "真实远端 LLM / 真实企业数据 / 真人视觉可用性", "result": "human-pending", "evidence": "未验证边界，未声称" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实远端 LLM 多轮、真实企业数据、真人视觉/可用性",
    "S3–S6 charter 本轮未按 Charter 重跑（既有 probe 只覆盖部分表面）",
    "check:runtime 计时在宿主 load 80–120 下测得，非空载基准"
  ]
}
```

## 关闭条件

- 验收标准 1–5 有证据，6 通过；`json issue-evidence` 的 criteria 全 pass；`审查：通过 — …` 或按规写明跳过理由；与支撑研究题同变更归档。
- 或 Owner 明确叫停/停止（写入 `## 落地记录` 与 issue-evidence 的 unverified）。
