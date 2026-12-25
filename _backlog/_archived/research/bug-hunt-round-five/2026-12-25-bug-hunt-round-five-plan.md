---
topic: 第五轮 bug 猎取作业单（V7.1/V7.2 新表面 × RE-31 动态五武器 × RE-51 工匠契约）
intent: 给 lead 与只读猎取 lane 一份「打哪些新表面、用哪几招、怎样才算可立卡」的作业单，并记下基线、预算与停止条件。
---

# 第五轮 bug 猎取作业单（2026-12-25）

> 题名页：[README.md](README.md) ｜ 只报不修 ｜ 目标 ≥30 张可复现 P0/P1 ｜ 不凑数、不猜、不修

## 一、为什么是这一轮

第四轮（BUG-245–311，67 张）在 2026-12-23 归档后，仓库又连续落了 V7.1/V7.2 大块新功能：

- `073e569..HEAD`（HEAD `1b1cf58`）：332 个文件，`+82,489 / -1,831`；其中 `packages/dsh-deals-butler/src` 56 个文件 `+17,130 / -1,000`。
- 新增/大改的新模块（**从未被任何一轮 bug hunt 系统打过**）：
  - `engine/workflow-gate-core.ts`（2,114 行）、`engine/workflow-audit-core.ts`（544）、`engine/archetype-override-store.ts`（1,008）、`engine/blueprint-loader.ts`（1,268）、`engine/archetype-registry.ts`（942）、`engine/declarative-eval.ts`（1,039）、`engine/schema-boundary.ts`（156）、`engine/action-card-contract.ts`（216）
  - `tools/workflow-runner.ts`（1,413）、`tools/archetype-skill-provider.ts`（378）、`tools/deal-command.ts`（335）
  - `client/archetype-hub-view.ts`（1,061）、`client/action-card-view.ts`（199）、`client/deal-command-ui.ts`（226）
  - `host/index.ts` 的 owner-only 同源 POST `/deals-butler/archetype-override` 与 `/reset`、`dealsAudit` 投影
  - 6+1 类 `archetypes/**/workflows/**` 声明式流水线（`workflow.json` / `WORKFLOW.md` / `roles/*.md`）、`experience.json`、`examples/**`
  - 大改的旧模块：`deal-economics-core.ts`（+955）、`quote-core.ts`（+307）、`quote.ts`（+166）、`connector-model.ts`（+877）、`connector-mapping.ts`（+185）、`ledger-signature.ts`（+61）、`home.ts`（+44）、`deal-canvas-core.ts`（+116）、`tooling.ts`（+960）、`render.ts`（+725）、`toolview.ts`（+421）、`session-desk-view.ts`（+270）、`connector-model.ts`、`styles.ts`（+327）
- 312 张归档卡覆盖的是旧表面；用 `ls _backlog/_archived/fixed_bugs | grep -Ei 'workflow|archetype|audit|override|blueprint|studio|gate-core|declarative'` 只有零星文档/旧设计卡。**这批新代码就是本轮主战场**。

## 二、从两份手册取用的六招（不搞工具横评）

1. **差分 / 蜕变（RE-31 Ch.02）**：同一事实在本仓有多个出口——`evaluateDealWithBlueprint` / `evaluateDealEconomics` / `quoteCore` / `deals_audit_workflow` / `dealsAudit` 投影 / `dealsCanvas` / 会话卷宗 / 规程工作室预览——拿它们互拍；对输入做缩放/置换/加单/删行，看单调、守恒与"预览=落地"。
2. **PBT 种子（RE-31 Ch.03）**：固定种子扫 `0`、`p-1/p/p+1`、负数、`Number.MAX_SAFE_INTEGER`、BigInt 边界、数组长度 0/1/上限、`__proto__`/`constructor`、空串/超长串、重复 id、环、深度。
3. **Fuzz 畸形输入（RE-31 Ch.04）**：本仓不碰内存安全，用"抛错/静默吞/降级成假结论/越权写盘"当 crash 信号；`workflow.json`、override JSON、predicate、阈值、action card details、route query/body、subagent 名称与回执是重点。
4. **特征 / 三臂（RE-31 Ch.05）**：修过的旧行为做相邻变体；新出口对旧出口做快照 diff；确认"修一处漏一处"；"预览→保存→读回→撤销"必须同一事实。
5. **双投影 / 多 Runner（RE-51 Ch.03–04）**：UI 文本是 Printer、状态对象是第二个 Printer；同一份数据走 engine / 工具 / Host / 客户端四条 Runner。特别看 `roleSummaryByStepId`、`auditDelta`、`archetypeProjection` 与真实 `evaluateDealWithBlueprint` 是否同源。
6. **反审 Runner 与门禁（RE-51 Ch.05 + RE-31 Ch.07）**：在**临时副本**里改坏一条 gate 的字段/断言/上限，看它是否仍绿；仍绿即候选。另查"硬门禁/白名单/闭集"能否被新字段绕过。

## 三、表面 × 武器矩阵（`■` = 本轮主攻）

| 表面 | 差分/蜕变 | PBT/种子 | Fuzz/畸形 | 特征/三臂 | 双投影 | 门禁 mutation | 文档对拍 |
|---|---|---|---|---|---|---|---|
| workflow-gate-core / declarative-eval | ■ | ■ | ■ |  |  |  |  |
| workflow-audit-core / dealsAudit | ■ | ■ | ■ |  | ■ |  |  |
| override-store + Host POST | ■ |  | ■ | ■ |  |  |  |
| blueprint-loader / registry / skill / command | ■ |  | ■ |  | ■ |  |  |
| workflow-runner 多角色编排 | ■ | ■ | ■ |  | ■ |  |  |
| 经济核 / quote / canvas 新算式 | ■ | ■ |  |  | ■ |  |  |
| client 工作室 / 会签单 / 卷宗 | ■ | ■ |  | ■ | ■ |  |  |
| 文档 / 合同 / 门禁 / 探针 / 工具链 |  |  |  | ■ | ■ | ■ | ■ |

## 四、八条只读 lane（每条只读、临时脚本只进 `/tmp/bughunt-r5/`、不改仓库）

| lane | 范围 | 候选假设（示例，不是清单上限） |
|---|---|---|
| A `workflow-gate-core` + `declarative-eval` | `validateMultiRoleWorkflowSpec` / `computeWorkflowWaves` / `validateDshSubsetValue` / `applyWorkflowOverride` / `evaluateEntryGate` / `evaluateExitGate` / `runHostDeterministicOperator` / `dryRunMultiRoleWorkflow` / `buildWorkflowSummaryProjection` / `buildWorkflowOverrideJson`；`validatePredicate` / `validateCostAdjuster` / `validateClauseRule` / `hydrateCompositeSubPackageThresholds` / `applyBlueprintThresholdsToInput` / `evaluateDealWithBlueprint` / `runMoqStressSweep` / `buildArchetypeOverrideFiles` | Kahn 拓扑（环/自环/重复依赖/未声明依赖）、上限 6/3/1 的 `p-1/p/p+1`、gate kind 与 fail action 错配、entry/exit 回执漏字段、policy 收紧能否放宽 invariant、override 合并丢字段、阈值/杠杆/负数/NaN/`__proto__`、深度/字节上限、6 类 `evaluate-deal-with-audit` 真实翻锁归约与 `flippedLocks[]` |
| B `workflow-audit-core` + `buildWorkflowAuditMeta` + `dealsAudit` | `normalizeWorkflowAuditMeta` / `foldDealsAuditEvent` / `matchLiveWorkflowSubagents` / `measureUtf8Bytes` / `buildWorkflowAuditMeta` / `dealsAudit` 投影 / `parseDealsAuditState` | v1/v2 兼容边界；16,384B 五级裁剪是否截到关键字段或留下半截 JSON；最多 5 笔；`subagentCatalog` 无时间戳/坏时间戳/重名/nonce fail-closed；`auditDelta` 与最终 verdict 同值；`preventedOverstatementCents` 0 与 null；callId/dealId 合并；折叠不丢最新 |
| C `archetype-override-store` + Host POST | `saveArchetypeOverride` / `resetArchetypeOverride` / `getArchetypeOverrideHistory`；`/deals-butler/archetype-override` 与 `/reset`；owner / `x-deals-butler-intent` / `sec-fetch-site` / `origin === host` / `content-type` / 64 KiB / `connection: close` | 手术式合并擦字段、`floor > target`、放宽 invariant、改核心 v2/解绑/停用、深度 >10 原型键、符号链接（中间段/叶）、`.history` 10 上限、并发锁、原子写半途、undo 全量重校、恶意 mode、超大 body、413 后连接复用、owner 边界与 CSRF 信号缺失/伪造 |
| D blueprint / registry / skill / command / action card | `loadArchetypeBlueprints` / `buildArchetypeProjection` / `hasSymlinkSegmentSync` / `resolveSafeOverlayDirSync` / `computeArchetypeOverlayStamp` / `loadLayer0ExampleDeals`；`createArchetypeRegistry` / `validateCustomKernel`；`createArchetypeSkillProvider`；`registerDealCommand` / `registerDealsActionCardSkillProvider`；`dealsActionCardDetailsSchema` / `verbMatchesCardKind` | 层叠与 overlay stamp；坏 JSON/重复 id/缺字段/超长 label；`roleSummaryByStepId <= 512B`；`pitfalls`/`workflowSlots`/`exampleDeals`/`overrideHistory` 投影；symlink 逃逸；自定义内核类型边界；skill 候选排序/冲突；deal 命令解析与 action card verb 对应；AI 只读边界 |
| E `workflow-runner` 多角色编排 | `runMultiRoleWorkflow` / `ChildRolePolicyStore` / `mintSubagentName` / `listWorkspaceSourceFiles` / `buildRoleTaskPrompt` / `isEvidencePathAllowedByScopes` / `buildWorkflowAuditMeta` | 波次并发 ≤3、总 agent ≤6、依赖失败传播、重试 1 次、`downgrade-unverified` 翻锁、`dispose` 清理、childId/name 冲突、policy 绑定/泄漏、子角色工具白名单/黑名单（`structured_output` 仅子角色、`schedule_create`/`deals_snapshot`/`ask_user_question`/`deals_audit_workflow` 必禁）、证据前缀逃逸、相对路径、空目录、失败 subagent、abort、审计回执 |
| F 经济核 / quote / canvas 新算式 | `deal-economics-core.ts` / `deal-finance-core.ts` / `quote-core.ts` / `quote.ts` / `deal-canvas-core.ts` / `health.ts` / `home.ts` / `overview.ts` / `session-matter-core.ts` / `ledger-signature.ts` | 新 `costAdjusters`/`customClauses`/`childOverlays` 的守恒与符号；`applyBlueprintThresholdsToInput` 是否与 `evaluateDealWithBlueprint` 同源；6 类 `evaluate-deal-with-audit` 的翻锁前后差；composite 子包与 `flippedLocks[]`；`runMoqStressSweep` 4 档；阈值上下界与 `p-1/p/p+1`；舍入、负数、零、极值；预览 = 落地 |
| G client UI 状态 | `archetype-hub-view.ts` / `action-card-view.ts` / `deal-command-ui.ts` / `customization-view.ts` / `session-desk-view.ts` / `toolview.ts` / `config-hub-view.ts` / `connector-model.ts` / `locales.ts` | Hook 顺序与条件 return；`requestSeqRef`/`targetArchId` 异步竞态；切换单型/锚点/步骤的草稿与选中态；保存→撤销→恢复读回；`shared` 只读降级；EN 零中文、37 词黑话门禁；静态 slot = 33；`dealsAudit` × `dealsCanvas` 合并；`inspect()` 跳转；`roleSummaryByStepId` 与后台数据同值 |
| H 文档 / 合同 / 门禁 / 探针 / 工具链 | `docs/design/*`、`docs/verification/*`、`README/AGENTS`、`checks/*`、`tools/*`、`probes/*`、`package.json` | 文档声明 vs 实现（工具数、slot 数、上限、字段名、`7/7 self-contained`、`22 contract rows`、`33 slots`）；`wf:check` 是否真校验；`code-invariants`、`verification-current` digest/counts、`gate-negative` 新 mutation；`probe:page` 新断言；`l4-*`、`harness-doctor`、`build-dist` 新路径；**基线性能断言在并发负载下假红**（见下） |

## 五、立卡门槛（缺一不立卡）

1. **可复跑**：本轮 HEAD 上一条确定性命令（`node --test …` 或 `/tmp/bughunt-r5/…ts` 脚本）稳定复现；贴实际 exit 与关键输出。
2. **有依据**：引用 `docs/design/DATA-CONTRACT.md` / `EVIDENCE.md` / `ARCHITECTURE.md` / `OPERATIONS.md` / 现行测试或 Agent Note 的原文行（`path:line`），或用户可见的明确行为。
3. **去重**：`ls _backlog/_archived/fixed_bugs/ | grep <关键词>` + `grep` `VERIFICATION.md`；确属新缺陷才建卡，同题复发在卡里引用旧 BUG。
4. **严重级可辩护**：P0 = 阻断主路径；P1 = 重要表面/常用路径给出错误结论、丢证据/状态、越权或核心口径错；P2 = 局部/低频/文案。**宁低勿高，不凑 P1**。
5. **来源**：`contract`（定向脚本）／`audit`（文档对拍）／`toolchain`（门禁/构建自测）／`e2e`（真实页面/探针）／`gate`（既有门禁当场拦住）／`runtime`（真实使用）。一条卡只写一个主来源。
6. **只报不修**：状态 `排查中`；不改产品源码、不改 preset、不写共享/全局 profile、不建 schedule、不 commit/push；临时脚本只进 `/tmp/bughunt-r5/`。

## 六、基线（2026-12-25，HEAD `1b1cf58`）

- `pnpm typecheck` exit 0。
- `pnpm test`（4 worker、nice 10）：**762/763**，1 失败：
  `tests/engine/archetype-blueprints.contract.test.ts:1170` 的墙钟断言
  `solvePriceAtMarginBig with adjuster took 90.8ms (expected < 50ms)`；
  单跑同一用例通过（4.56s，`elapsedMs` 未触发）。→ **基线不绿**：性能断言在并发负载下假红，本轮记候选。
  `health: tests 762/763 (93.71s / budget 120.0s)`。
- `pnpm verify` / `pnpm gate:negative`：见本轮收口记录。
- 第四轮后活跃 bug 0；归档 312 张（`fixed_bugs/`，含 `suspended_bugs/` 1 张）。第四轮 67 张（2 P0 + 65 P1，BUG-245–311）。

## 七、预算与停止条件

- 8 条只读 lane 并行 + lead 复跑/去重/建卡；每 lane 不要求凑数，只交候选。
- 用户目标：**至少 30+ 张 P0/P1**，上不封顶。先打满新表面；如一轮不足 30，再开第二波（剩余新表面：connector-model 大改、`ledger-signature`、`home/overview`、新测试自身语义、真实页面/probe、跨出口 oracle）。
- 停止：用户目标达到且 8 个新表面打完；**不把 P2 硬写成 P1，不重复已修卡，不猜**。若最终不足 30，如实写实际数字。
- 不做：修任何产品代码、改 preset、写共享/全局 profile、创建 schedule、真实数据、真实模型、git commit/push。

## 结果（2026-12-25 本轮收口）

- 14 条只读 lane 全部回传（A–H 主攻新源码 + I–N 补漏：connector-model 状态机、投影/ render / presentationMeta / host、V7.2 client 其余面、6+1 蓝图数据 / 阈值 / 示例、companion Layer 2 kernel、delegated-subagent guard / 读边界）。
- 共立 **111 张活跃卡 BUG-312–422**：**P1 37 / P2 74 / P0 0**，状态全部 `排查中`。
  来源：contract 96 / audit 6 / toolchain 4 / gate 5 / runtime 0 / e2e 0。
- 全部只报不修：未改产品源码、未改 `presets/deals.patch.yml`、未写共享/全局 profile、未建 schedule、未 commit/push。临时脚本在 `/tmp/bughunt-r5/`（非仓库）。
- 高价值族：workflow-gate-core 的 validation / DSH schema / accounting-conserved / aggregate fail-open / clarify 空问题（A）；override-store 历史 64 KiB 锁死 + checkOverrides 部分合并擦字段（C）；Layer 1/Layer 2 覆盖顺序与 skill id（D）；workflow 证据 trim 不一致 + session evidence 空操作（E）；costAdjusters 后 financing 不动点 + clause id 前缀（F）；studio 预览/共享模式/保存竞态/inspect 抢占（G）；wf:check 假绿（H）；connector 假连接（I）；dry-run render 丢 askUserQuestions、首页 effectiveRules 未合 Layer1、presentationMeta 无 kernel（J）；useSessions 新 [] 无限重渲染（K）；入口 gate required-fields 覆盖洞（L）；companion kernel 重演 BUG-255 / 忽略 when / confidence 不看 verified / 范围校验缺（M）；teardown 后 policy 丢失致续接越界读（N）。
- 基线：`pnpm typecheck` 0；`pnpm test` 首跑 762/763（`archetype-blueprints.contract.test.ts:1170` 墙钟断言 90.8ms < 50ms 假红，单跑通过 → 已记候选）；`pnpm verify` 与 `pnpm gate:negative`（49/49）在本轮研究文件加入前 exit 0。收口时重算 `current-verification.json` 的 sourceDigest/counts。
- 未做/未验证：真实远端 LLM 多轮子角色实跑、真人浏览器视觉与手感、真实企业数据、远端 CI（未 push）；`knownBug()` xfail 本轮未添加（卡片以确定性 `/tmp` 复现命令与复跑输出为准）。
