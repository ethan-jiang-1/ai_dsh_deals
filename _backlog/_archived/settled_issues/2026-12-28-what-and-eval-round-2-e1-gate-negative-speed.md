---
status: 已结
opened: 2026-12-28
---

# What & Eval 第二轮第一刀：gate-negative 收窄 mustSpawn 的规则面，把 109 变异压进 60 秒

> 立卡：2026-12-28 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（支撑研究：[What & Eval 第二轮剥洋葱研究](../research/what-and-eval-round-2-deep-reset/README.md)）

**授权：** 用户 2026-12-28 21:00 指示「继续挖到有信心之后，才 set up 一个 issue，promote 成一个 issue，set up goal 再去推进」。本卡是研究后 promote 的第一张 `待落地` 卡；只触及 `checks/gate-negative.ts`、`checks/verify.ts`（CLI 只读过滤）、对应契约测与文档；不改任何规则语义、不削减 mutation、不改 `presets/deals.patch.yml`、不碰 `~/.dsh`、不新增依赖、不做 319 文件波次。

**问题与期望结果：** `pnpm gate:negative` 在 2026-12-28 本机实测 86.3s（109 mutations），约占 `pnpm check`（~141s）的 61%，是「亚分钟紧反馈环」最大单点。卷五 E1 的 /tmp spike 已证明：把 `mustSpawn` 的整仓 `verify.ts` 子进程改为带 `--only` 的规则子集后，子进程总时长从 60.3s 降到 29.2s（同 instrumentation 口径；整耗时 105.6→82.6s，仍非终值）。本卡把这条 spike 做成可审的真实改动：**同样的 109 个变异、同样的必红、同样的子进程隔离，把 `pnpm gate:negative` 压到 ≤60s**。

**当前情况：** `checks/verify.ts` 的 `runVerify(root, { only })` 已支持按规则裁剪；`checks/gate-negative.ts` 的 `mustSpawn` 分支（policy/ workflow/ archetypes 相关变异）把 `checks/verify.ts` 整仓全量跑（13 个子进程）；另有 2 个整仓 verify 子进程（基线 + `$SCRATCH` 负控）与 ~96 次进程内 `runVerify`（合计 53.1s）。spike 只在 /tmp，未改仓库。

**未决问题：** 无。若压不到 60s，按 AC 停下并回报测量，不扩大范围。

**下一步：** 按 `## 落地记录` 写红测试 → 最小实现 → 复测。

## 已知与未决

- 研究依据：[卷五 §四 E1](../research/what-and-eval-round-2-deep-reset/2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md) · [卷二 §2.1 速度解剖](../research/what-and-eval-round-2-deep-reset/2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md) · [总纲 §四](../research/what-and-eval-round-2-deep-reset/2026-12-28-round-2-diagnosis-and-landing-blueprint.md)。
- 不重复第一轮：Wave 1 已把多数 mutation 进程内化（115.0s→~86–115s 区间）；本卡不再重复「进程内化」，只收窄**必须子进程**的规则面，且不动任何规则语义。
- 负知识边界：不剥有效 `BUG-NNN` 外键、不用同模型辩论代实测、不调松 Release `pass^3`；见 [负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)。

## 方案与取舍

**Behavioral What（`Current -> Desired`）**

- Current：`pnpm gate:negative` 109 mutation 全过，本机 86.3s；13 个 mustSpawn 子进程每个都跑完整 15-rule `verify.ts`（instrumented 观测 spawn 合计 60.3s）。
- Desired：同一命令、同 109 个 mutation 仍全过、仍能对篡改必红；墙钟 **≤60s**；mustSpawn 仍走**新子进程（新鲜模块图）**防 `cachedLayer0`/动态 import 缓存污染，只传 `--only=<该 mutation 需要的规则>`；`checks/verify.ts` 对非法 `--only` 规则名 fail-closed（退出非 0，不悄悄回退全量）。
- **Pre-Agreed Seam：** `checks/verify.ts` CLI 新增 `--only=<逗号分隔 VerifyRuleId>`，复用既有 `runVerify(root, { only })`。权衡：能抓 —— 子进程只需 1 条规则的 10–20s；会漏 —— 规则间副作用或漏传名单导致假绿，由 109 mutation 原断言 + `--only` 非法名必红 + 每个 mutation 的 expected 输出补足。
- **Out of Scope：** 不改任何 rule 逻辑/严重级；不删减 mutation；不做 `pnpm test` / `gate-invariants` 提速（另卡）；不碰 `runVerify` 现有语义；不做 142 处吞超时、`?? 0` 等 A1 大包；不跑真模型。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `checks/verify.ts --only` 的规则名必须在 `VerifyRuleId` 闭集，非法/空值退出非 0；无参数时默认全量输出与行为不变（`pnpm verify` 仍 exit 0） |
| 状态 | mustSpawn 仍各起新子进程（fresh module graph），不让 `cachedLayer0` 污染后续 mutation |
| 边界 | 空串、重复、未知规则名 fail-closed；只收窄规则集合，不改规则语义与 expected 匹配 |
| 多出口 | `runVerify(root, { only })` 与 CLI 走同一实现；gate-negative 的进程内/子进程路径共享同一规则集合来源 |
| 信任边界 | 不改 presets、不碰 ~/.dsh、零新增依赖、不改规则语义 |
| 漂移 | 同步 `checks/README.md` 与 `docs/verification/VERIFICATION.md` 的实测数字；`pnpm verify` 绿 |

## 真实面

无页面/模型可见面变化。真实面为仓库门禁：`pnpm gate:negative`（109 mutations，墙钟 ≤60s）、`pnpm verify`、`pnpm typecheck`、`pnpm test`。研究阶段实测基线（2026-12-28 20:06–20:33）：`pnpm verify` 5.79s、`pnpm typecheck` 6.01s、`pnpm test` 43.00s（1335/1335）、`pnpm gate:negative` 86.3s（109 mutations），全部 exit 0。

## 验收标准

1. **AC-1 · 提速达标**：同机同状态跑 `pnpm gate:negative` 退出 0，输出 `gate-negative: ok — 109 mutation(s) passed …`，实测墙钟 **≤60s**（基线 86.3s，下降 ≥30%）；记录命令与 `/usr/bin/time -p` 输出。
2. **AC-2 · 咬合不丢**：109 个 mutation 数量不减少、expected 断言不改弱；mustSpawn 每条仍走**新子进程**并只带精准规则名（给一张 mutation→规则表）；抽掉 `--only` 映射里的规则时，对应 mutation 必红（证伪证）。
3. **AC-3 · `--only` fail-closed**：`node checks/verify.ts --only=no-such-rule`、`node checks/verify.ts --only=` 均退出非 0 并报明确错误；无 `--only` 的默认调用行为与输出不变（`pnpm verify` exit 0）。
4. **AC-4 · 全量不回退**：`pnpm typecheck`、`pnpm verify`、`pnpm test`（1335/1335）exit 0；不新增外部依赖；零改 `presets/` 与 `packages/`（如需触碰另报）。
5. **AC-5 · 文档与经验**：同步 `checks/README.md` 与 `docs/verification/VERIFICATION.md` 实测数字；把「数字/时间必须同机复测，不同负载不混口径」「scoped child seam 要 fail-closed」内化到合适 owner（`CODING_STANDARDS.md` / `checks/AGENTS.md` / Note）；Fresh-Context `Spec ∥ Standards` 双轴审查通过（0 P0/P1）。

## 落地记录

开工：2026-12-28；收口：2026-12-28。范围：`checks/verify.ts`、`checks/gate-negative.ts`、`tests/checks/verify-cli-only-filter.contract.test.ts`、`checks/README.md`、`checks/AGENTS.md`、`CODING_STANDARDS.md`、`docs/verification/VERIFICATION.md`、本卡与索引/ROADMAP、`docs/verification/current-verification.json`。零改 `packages/`、`presets/`、`~/.dsh`；零新增依赖；未增删 109 个 mutation、未改规则语义。

- **先红：** 新增 `tests/checks/verify-cli-only-filter.contract.test.ts`；实现前 `node --test tests/checks/verify-cli-only-filter.contract.test.ts` 退出 1（0/3 pass）：`--only=private-paths` 被忽略仍跑全量、未知/空规则名也 exit 0。
- **实现：** `checks/verify.ts` 新增 `VERIFY_RULE_IDS` 与 `parseVerifyOnlyArgument()`：`--only=<VerifyRuleId,...>` 仅接受闭集规则，未知/空规则名退出非 0（不回落全量）；带 `--only` 时 summary 为 `verify: ok — only: <rules>`，无参数时全量行为与输出不变。`checks/gate-negative.ts` 的 `mustSpawn` 子进程由整仓 verify 收窄为 `--only=<inferVerifyRules(expected)>`：补 8 条 archetypes 消息映射；archetypes/ 路径至少带 `archetypes` 规则；`$SCRATCH` 根目录负控使用 `--only=repo-layout`。仍保留新子进程隔离。
- **中途证伪（AC-2 反证）：** 首版仅把 `考场词` 映射到 `bundle`，运行到该 mutation 报 `archetypes 考场词 judge 会被 verify 拦截: gate still passed` 并退出 1（25.34s）；补 `archetypes` 规则后复跑全过。证明 `--only` 映射漏规则会被原 gate 抓到。
- **绿：** `node checks/gate-negative.ts` → `gate-negative: ok — 109 mutation(s) passed in 37.0s`（`real 37.28s`）；`pnpm gate:negative` → 50.3s（real 50.89s，审查子代理并行负载下）；同命令基线 `pnpm gate:negative` 86.3s（real 88.76s）；`pnpm typecheck` exit 0；`pnpm test` exit 0（1340/1340 pass）；`pnpm verify` exit 0。最终 `npm_config_cache=<temp>` 下 `pnpm check:full` **exit 0**：tests 1340/1340（37.09s）、verify ok、gate-negative `109 mutation(s) passed in 42.0s`、check:runtime 全过、`dist-smoke: ok`；首轮 check:full 仅因本机 `/Users/bowhead/.npm` root-owned cache EPERM 在 dist-smoke 失败（环境，非代码），换可写 cache 重跑即过。
- **审查驱动修复（本轮纳入）：** `runVerify` 对 `only: []` 与非法 id fail-closed；`--only` 同时拒绝重复规则名；契约测补「空根下 only=private-paths 零 problem、only=bundle 仍红」的裁剪行为锁 + 裸 `--only`/重复 flag/尾逗号/大小写边界；`scopedVerifyRules()` 供进程内与 mustSpawn 共用，mustSpawn 无映射显式抛错（不静默回退）；mutation→规则表更正为 13 条 mustSpawn（另 4 条 `code-invariants` 变异走进程内）；`checks/README.md`/`CODING_STANDARDS.md` 去掉重复计时（计时正本只在 VERIFICATION/本卡）。
- **深挖阶段已做（/tmp scratch，未入仓）：** E1 spike 已验证方向：instrumented spawn 总时长 60.3→29.2s，整耗时 105.6→82.6s；正式实现又补齐精准规则映射后到 37.0s。

**逐条验收：**

1. AC-1 提速达标 — **pass**：同命令 `pnpm gate:negative`：基线 86.3s（real 88.76s）→ 改后 50.3s（real 50.89s，审查代理并行负载下），降幅 41.7%，输出 `gate-negative: ok — 109 mutation(s) passed …`。同实现直接 `node checks/gate-negative.ts` 37.0s（real 37.28s）；不同命令只作辅证，不用于 before/after 百分比。两者均 ≤60s。
2. AC-2 咬合不丢 — **pass**：109 mutation 数量/expected 未改；mustSpawn 仍各自新子进程（`--only` 只缩规则集合）；mutation→规则映射由 `inferVerifyRules(expected)` 单源产生；中途 `考场词` 漏 `archetypes` 规则被 `gate still passed` 抓住（25.34s）。
3. AC-3 `--only` fail-closed — **pass**：`tests/checks/verify-cli-only-filter.contract.test.ts` 5/5（未知规则、混合未知、空串、空白串都非 0；默认全量 summary 测试在 `pnpm verify` 仍 ok）。
4. AC-4 全量不回退 — **pass**：`pnpm typecheck` / `pnpm test` 1340/1340 / `pnpm verify` 均 exit 0；零新增依赖、零改 `packages/` 与 `presets/`。
5. AC-5 文档与经验 + 双轴审查 — **pass**：同步 `checks/README.md`、`checks/AGENTS.md`、`CODING_STANDARDS.md`、`docs/verification/VERIFICATION.md`、ROADMAP、索引；Fresh-Context 双轴审查通过（见下）。

**mustSpawn mutation → `--only` 规则表（AC-2，13 条；另有 4 条 `no-raw-fs-without-containment` 变异经 `checks/rules/code-invariants.ts` 进程内跑，不属 mustSpawn，不传 `--only`）：**

| # | mutation 标签 | 目标文件 | --only 规则 |
|---:|---|---|---|
| 1 | archetypes/registry.json 缺失单型会被 verify 拦截 | `archetypes/registry.json` | `archetypes` |
| 2 | archetypes 示例 expectedNetProfitCents 漂移会被 verify 拦截 | `archetypes/01-fixed-delivery/examples/BJ-2026-1201.json` | `archetypes` |
| 3 | archetypes Layer 0 警戒线默认与内核默认漂移会被 verify 拦截 | `archetypes/04-time-material/economics.json` | `archetypes` |
| 4 | action-card-contract 引入外部 zod 依赖会被 verify 拦截 | `src/engine/action-card-contract.ts` | `bundle` |
| 5 | 浏览器安全模块 action-card-contract 引入 node:fs 会被 verify 拦截 | `src/engine/action-card-contract.ts` | `bundle` |
| 6 | v2 多角色工作流存在循环 dependsOn 会被 verify 拦截 | `archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json` | `archetypes` |
| 7 | v2 多角色工作流悬空 promptRef 会被 verify 拦截 | `archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json` | `archetypes` |
| 8 | v2 多角色工作流使用非 DSH 子集关键字 minLength 会被 verify 拦截 | `archetypes/02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json` | `archetypes` |
| 9 | v2 多角色工作流 maxTotalAgents 越界会被 verify 拦截 | `archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json` | `archetypes` |
| 10 | v2 多角色工作流在 exitGate 误配 entry-only 检查项会被 verify 拦截 | `archetypes/02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json` | `archetypes` |
| 11 | archetypes 考场词 judge 会被 verify 拦截 | `archetypes/01-fixed-delivery/SKILL.md` | `archetypes,bundle` |
| 12 | client 传递依赖引入 node:fs 会被 module-boundaries client-transitive-browser-safety 拦截 | `src/engine/workflow/contract.ts` | `module-boundaries` |
| 13 | workflow/lib 浏览器安全叶模块引入 node:fs 会被 module-boundaries client-transitive-browser-safety 拦截 | `src/engine/workflow/lib/gates.ts` | `module-boundaries` |

**未验证边界：** 未跑任何真实模型评测（本切片不改包内运行态）；不同机器/不同负载下的绝对时间可能浮动（before/after 均同机同日，命令与读数已记录）；mutation→规则映射对新增 mustSpawn 变异的覆盖依赖 `inferVerifyRules(expected)` 的 expected 文案 — mustSpawn 无映射现在显式抛错（不回退），不产生假绿。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Standards `e1-standards-review` ∥ Spec `e1-spec-review`（2026-12-28，两轮），主控按 findings 先红后绿复测。
- **命令：** `git diff HEAD` + 新文件读取；`node --test tests/checks/verify-cli-only-filter.contract.test.ts`（5/5）；`pnpm verify`；`node checks/verify.ts`；`pnpm gate:negative`；临时 `npm_config_cache` 下 `pnpm check:full`（exit 0）。
- **结果：** 双轴首轮 1 P1 + 多个 P2，全部修复并复测；终审两轴均 **PASS**（0 P0 / 0 P1）。
- **发现：** ① `current-verification.json` 在未实跑 check:full 时被刷新（P1）→ 补跑（临时 npm cache；首轮 EPERM 是环境）exit 0；② mustSpawn 表误 17 条（实际 13 条）与计数 15 错 → 更正并注明 4 条 code-invariants 进程内；③ `--only` 重复名静默去重、`runVerify only:[]` 仍绿、测试只锁文案 → 全部 fail-closed + 行为测试；④ node/pnpm 与不同负载计时混用 → 统一同命令 pnpm 86.3→50.3s，node 37.0s 只作辅证；⑤ 未映射 mustSpawn 静默回退 → 改抛错；`scopedVerifyRules` 共用 `runInProcess`。
- **未覆盖：** 真实模型评测（本切片不改运行态）；两轴只读审阅（基于日志与静态/单测证据，未独立重跑 check:full）；跨机器绝对时间未验证。

审查：通过 — Standards (e1-standards-review) ∥ Spec (e1-spec-review) / 2026-12-28 / E1 gate-negative scoped `--only`。

```json issue-evidence
{
  "changes": [
    "checks/verify.ts",
    "checks/gate-negative.ts",
    "tests/checks/verify-cli-only-filter.contract.test.ts",
    "checks/README.md",
    "checks/AGENTS.md",
    "CODING_STANDARDS.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/README.md",
    "_backlog/_archived/research/what-and-eval-round-2-deep-reset/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 同机同状态 pnpm gate:negative 109 mutation 全过且墙钟 ≤60s（基线 86.3s）", "result": "pass", "evidence": "pnpm gate:negative: 109 mutation(s) passed in 50.3s / real 50.89s (baseline 86.3s / real 88.76s); node checks/gate-negative.ts 37.0s (real 37.28s) 作辅证; /tmp/e1-gate-pnpm2.log" },
    { "criterion": "AC-2 109 mutation 不减、expected 不改弱；mustSpawn 仍新子进程且只带精准规则；抽掉映射规则必红", "result": "pass", "evidence": "13 条 mustSpawn→规则表（issue 落地记录）；中途 考场词→bundle 漏 archetypes 报 gate still passed(25.34s)，补 archetypes 后 109/109" },
    { "criterion": "AC-3 --only 未知/空/重复 fail-closed 且默认全量不变", "result": "pass", "evidence": "tests/checks/verify-cli-only-filter.contract.test.ts 5/5; runVerify(emptyRoot,{only:['private-paths']}) 0 problems, only:['bundle'] 17 problems, only:[] rejects; pnpm verify exit 0" },
    { "criterion": "AC-4 typecheck/verify/test 不回退，零新增依赖，零改 presets/packages", "result": "pass", "evidence": "pnpm typecheck exit 0; pnpm test 1340/1340 (37.09s); pnpm verify exit 0; pnpm check:full exit 0 (临时 npm_config_cache)；git diff 仅 checks/tests/docs/backlog" },
    { "criterion": "AC-5 文档/经验内化 + Fresh-Context Spec ∥ Standards 双轴审查通过", "result": "pass", "evidence": "checks/README.md、checks/AGENTS.md、CODING_STANDARDS.md、VERIFICATION.md 同步；双轴终审 e1-standards-review=PASS, e1-spec-review=PASS (0 P0/P1)" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实模型评测未跑（本切片不改运行态）",
    "跨机器/跨负载的绝对墙钟未验证；同机前后读数已记录",
    "首轮 pnpm check:full 因本机 ~/.npm root-owned 缓存 EPERM 在 dist-smoke 失败（环境）；临时 npm_config_cache 下重跑 exit 0"
  ]
}
```

## 关闭条件

- `pnpm gate:negative` 109 mutation(s) 全通过且墙钟 ≤60s（同机实测）；AC-1..AC-5 全满足；Fresh-Context `Spec ∥ Standards` 审查通过；归档本卡并同步 research（若最后消费者）。
