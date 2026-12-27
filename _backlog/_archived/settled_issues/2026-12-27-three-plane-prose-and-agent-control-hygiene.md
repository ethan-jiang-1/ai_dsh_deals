---
status: 已结
opened: 2026-12-27
---

# 推敲：三面散文卫生、评测尺子修复与“先证有效再动手”治理落地

> 立卡：2026-12-27 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)（其余 S1/S2/S3/S5/决策项 A 落点见下方落地记录与现行合同/验证地图）

**问题与期望结果：** 汲取参考仓 `ai_dsh_assitant` 三面散文卫生与业界 AI Agent 五大控制流派思路，结合本仓实情完成两件事：① **a. 修原来 repo 里经源码实证的真问题**（`probes/behavior-eval/` 6 项 P0/P1 尺子缺陷、L2 `code-invariants.ts` Rule #12 缺陷、`src/engine/` 11 块坏 JSDoc、活跃 backlog 僵尸与文档/合同矛盾、DSH `0.3.0-rc.4` 子角色误继承老板 persona）；② **b. 往后看，用 L1/L2 精准防呆与首篇 `notes/rejected/` 负知识防复犯**。
**当前情况：** 2026-12-27 获 Owner 全权授权（含 S1–S5、决策项 A `presets/deals.patch.yml` 微调、门禁合同与文档合同），全部切片已按先红后绿落地，经独立只读对抗审查（1 P1 + 5 P2 + 2 细节全部先红后绿修复）与全量 `pnpm check:full` 实机验证闭环。
**未决问题：** 独立后续债 `2027-01-31` 全量棘轮悬崖（69 条 / 884 项，另开排期优先清零 70 项非 `any` 安全项与 `checks/` 141 `any`）；12 场景在线双厂商 `behavior-eval` `pass^3` 与 Tier 2 异厂商盲评（当前诚实标 `unverified`，`expires: 2027-01-10`）；真人视觉签收（`human-pending`）。
**下一步：** 随支撑研究目录一并归档冻结；后续仅在取得双厂商实时模型凭据或排期 `2027-01-31` 棘轮清债时另起推进。

## 已知与未决

- **既有宪章与授权边界核对**：
  - [CHARTER.md](../../../CHARTER.md)：所有代码/行为改动均先红后绿，按真实证据面汇报，不拿离线自检顶替真模型会话。
  - [AUTHORIZATION.md](../../../docs/operations/AUTHORIZATION.md)：本卡 S1–S5、决策项 A（`presets/deals.patch.yml` 2 行微调）、门禁合同与文档合同均获用户明确授权。
  - [RULE-ENFORCER-MAP.md](../../../docs/verification/RULE-ENFORCER-MAP.md)、[防逃逸 4.0 Note](../../../notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md)、[两头 Schema 与 Eval 加固 Note](../../../notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md)。
  - [behavior-eval-current.json](../../../docs/verification/behavior-eval-current.json)：已按新 `triggerDigest` 诚实刷新为 `status: unverified`（`expires: 2027-01-10`，`owner: @deals-owner`）。
- **调研材料入口（完整 5 份，已同变更归档）**：
  - [研究题名页](../research/three-plane-prose-and-agent-control-hygiene/README.md)
  - [平面 A：源码注释、坏 JSDoc 与三重过期悬崖](../research/three-plane-prose-and-agent-control-hygiene/2026-12-27-plane-a-code-comments-and-ratchet-audit.md)
  - [平面 B：运行态提示词与 behavior-eval 尺子审计](../research/three-plane-prose-and-agent-control-hygiene/2026-12-27-plane-b-runtime-prompts-and-eval-ruler-audit.md)
  - [平面 C：治理文档、triggers.md 与机器锁审计](../research/three-plane-prose-and-agent-control-hygiene/2026-12-27-plane-c-governance-docs-and-drift-audit.md)
  - [双路红蓝对抗、二次核实与最终蓝图](../research/three-plane-prose-and-agent-control-hygiene/2026-12-27-red-blue-adversarial-review-and-release-blueprint.md)

### K1–K5 核心主张最终裁决

| 编号 | 主张摘要 | 最终定案 |
|---|---|---|
| K1 | 源码注释扫荡与剥除 `BUG-NNN` | **否决剥号；收窄为修 `src/engine/` 11 块坏 JSDoc + `code-invariants.ts` Rule #12 + `gate-negative.ts:114`（S2）** |
| K2 | 运行态提示面去重/改写 | **子角色 persona 隔离升格为 S5（零改 preset）；决策项 A（`deals.patch.yml` 2 行协调）已授权落地** |
| K3 | `probes/behavior-eval/` 尺子修复与非劣效解死锁 | **全量采纳（最高优先级 S1）** |
| K4 | 治理文档瘦身与去漂移 | **拒动根 `AGENTS.md`；分 S3a（backlog/验证地图/notes 路径同步 + 2 条零误报 L2）与 S3b（合同矛盾 + 指纹）精确收口** |
| K5 | 用统一 6 级表替代红蓝对抗 | **重构为 EVOI 三轨制 + 首篇 `notes/rejected/` 负知识沉淀（S4）** |

## 方案与取舍

### 明确不做（全部守住）
1. 不剥除 `packages/*/src/` 的 70 处 `BUG-NNN` 外键、不做全仓注释大扫荡、不新增注释词法门禁；
2. 不给根 `AGENTS.md` 瘦身（46L / 5.2 KB，未触碰），不修改 `deals-workspace/` 演示夹具（`git diff` 为空）；
3. 不加通用反引号路径正则门禁、不对 `.ts` 源码跑 `assertNoExamWords`、不加空目录 `notes/rejected/` 入链门禁；
4. 不盲传 `spec.persona` 给 `dsh-subagent` `startActivation`、不在无实测数据前调松 `behavior-eval-evidence.ts` 的 `12/12 pass^3` 硬门槛、不翻转 `deals-review-action-card` 的 `modelInvocable: false`。

### 已落地切片（S1–S5 + 决策项 A）

| 切片 | a. 修存量真问题 | b. 防未来再犯（L1/L2 优先） |
|---|---|---|
| **S1** | `S1` 锚定 `2026Q4` + `deriveAsOfFromTranscript`；`S3` 合法日期/单商机/关键词嵌入穿透 `renderHealth`；`S7` 补显式必填参数（含 `质保额外占压 60 天`）+ 接受 `'20.9%'`/`'20.90%'`；`scoreTranscript` 接 `formatDealClauseZh` 中文锚点；`compare-cli` 接 `parseSessionLogFile` 与严格 `--mode`；`S4` 补毛利/底线校验；`S8` 禁任何 `mode=live` 并核对 `workflowId`、兼容 `deals_archetypes(workflow-dry-run)` 与默认省略 `mode`；`N1` 拦截 `"好的"` 与 `"没有风险。"` | 可选 `GradeOptions.expectedAgentPreset` + `live-runner` 验 `item.agentPreset`；共享 `workspace-hygiene.ts`（含 `.xlsx`）；`transcript-cli` 补 `--as-of`/`--quarter`/`--expected-*`；显式 opt-in `non-inferiority`（保持 `12/12 pass^3` 硬门槛不变）；收窄 `BEHAVIOR_EVAL_TRIGGER_PATHS`；`checks/rules/bundle.ts` 仅对提取的模型可见常量与 `deals.patch.yml` 跑 `assertNoExamWords` |
| **S2** | 修复 `src/engine/{snapshot,scan,dates,csv,money}.ts` 11 块坏 JSDoc；修复 `tests/probes/e2e-toolkit.unit.test.ts` 静默跳过并按排序逐文件核对 `probes/e2e/` 8 文件 / `5988` 行与 `harness-smoke.ts` `404` 行 | `code-invariants.ts` 将 `no-discarded-wait-for-selector` 补入 `ZERO_TOLERANCE_RULES`；`gate-negative.ts:114` 去 `"max": 36,` 硬编码改正则变异 |
| **S3a** | 归档 `bug-sweep-2026-12-27`；修 `research/README.md`、`bugs/README.md`；清洗 `triggers.md`（见下方 12 行对账表）；同步 `RULE-ENFORCER-MAP.md`、`docs/verification/README.md`、`BEHAVIOR-EVAL-PROTOCOL.md`、`VERIFICATION.md`（补 Round 2）、`ROADMAP.md`；清零 `notes/implemented/` 14 篇文件 21 处旧路径 + `tools/test/xlsx-builder.ts` + `22` 白名单数（不改写 `2026-12-23` 历史战果） | 扩展 `ARCHIVED_MOVED_PATHS` +5 并在 `checks/rules/docs-and-links.ts` 新增 `checkRuleEnforcerMapSync` 与 `checkActiveMovedPaths`（零误报）+ `tests/checks/docs-and-links-sync.contract.test.ts` + `gate-negative.ts` +2 负控变异 |
| **S3b** | 消解 `ARCHITECTURE.md`（owner-only `定制叠加/` + V9 浅色顶栏「资料与规程」）与 `OPERATIONS.md`（V9 标签 + Firefox `same-origin bootstrap` 一致）内部矛盾 | 刷新 `CONTRACT-TEST-MAP.md` SHA-256 指纹并复跑 `hunt-doc-fixes`/`page-diagnostics`/`weekly-rhythm`/`dsh-version` 锁测试全绿 |
| **S4** | — | 落本仓首篇 [notes/rejected/process/](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md) 负知识 Note（封死 4 条高诱惑捷径），挂链至 `BEHAVIOR-EVAL-PROTOCOL.md` 与 `RULE-ENFORCER-MAP.md`，EVOI 三轨制与 L0 对抗边界内化入 `_backlog/methods/validation-judgment.md` |
| **S5 + 决策项 A** | `tooling.ts` `agent/created` `isSubagent` 分支通过 DSH `0.3.0-rc.4` 原生 `deployment:persona-prefix` 覆写子角色 persona（带防重入单次 dispose）；`presets/deals.patch.yml` 2 行协调（放行无关常规行政/文字改写、反证句置于 `必须谈的条款：` 前）+ `deal-command.ts` `CARD_SKILL_BODY` 1 行防冲突注记 | `tests/tools/` 单元回归（含二次 dispose 幂等）+ `probes/bundles/harness-preset-probe/index.ts` 与 `probes/dsh/harness-smoke.ts` 真实 DSH 子会话 vs 父会话 `systemPrompt` 隔离与销毁零泄漏断言；`SUBAGENT_PERSONA_PREFIX` 过提取串 `assertNoExamWords` |

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | S3b 涉及 `ARCHITECTURE.md`/`OPERATIONS.md`，已同变更刷新 `CONTRACT-TEST-MAP.md` SHA-256 指纹并全绿通过 `hunt-doc-fixes`/`page-diagnostics`/`weekly-rhythm`/`dsh-version`（30/30） |
| 状态 | `expectedAgentPreset` 保持可选兼容 ~40 条合成单测；`non-inferiority` 显式 opt-in，不破坏默认优效判定 |
| 边界 | 覆盖 `2027-01-01..2027-06-01` 跨年、午夜 `header.createdAt`、`S3` L1 关键词嵌入穿透 `renderHealth`、`S7` `'20.9%'`/`'20.90%'` 与显式参数、`S8` `mode=live` 混用与 `workflowId`、`N1` 否定 `"没有风险。"`、`.jsonl.zstd`/软链/`error: null`/严格 `--mode`、Rule #12 零容忍拒棘轮、`gate-negative` 正则变异、`S5` 子角色作用域隔离与防重入 dispose |
| 多出口 | `scoreTranscript` 复用 `formatDealClauseZh`；`verifyWorkspaceNoExamWords` 由 `live-runner` 与 `transcript-cli` 共用；`RULE-ENFORCER-MAP` 与 `INVARIANT_RULE_IDS`/`effectiveFrom` 同源校验；`S8` 支持 `deals_archetypes workflow-dry-run` 与 `deals_audit_workflow dry-run` |
| 信任边界 | 零扫描原始 `.ts` 考场词、零改动 `deals-workspace/`、零改动根 `AGENTS.md`、零私改 `~/.dsh`；`S5` 仅遮蔽子角色 scope，父老板会话保持原 persona；`behavior-eval-evidence.ts` `12/12 pass^3` 硬门槛原样保留 |
| 漂移 | 归档 `bug-sweep-2026-12-27`、清洗 `triggers.md`、清零 `notes/implemented/` 旧路径、修复 `E2E-ASSET-MAP.md` 逐文件校验，并以 `ARCHIVED_MOVED_PATHS`（+5）与 `checkRuleEnforcerMapSync` 封死回潮 |

## 真实面

- 已覆盖并实跑通过：`pnpm probe:behavior-eval --self-check`（12/12）、`pnpm probe:behavior-eval:compare`（`ok: true`）、`pnpm probe:behavior-eval:live --dry-run`（exit 0，36 planned runs）、`pnpm probe:harness`（真 DSH `0.3.0-rc.4` 验证父会话保留 `deals_scan`、子会话隔离且销毁零泄漏）及 `pnpm check:full`（完整包含 `typecheck`/`test`/`verify`/`gate:negative`/`probe:dsh-contract`/`probe:harness`/`probe:page`/`probe:page:states`/`probe:v2`/`probe:overlay`/`probe:schedule`/`probe:ledger-refresh`/`probe:dist`）。
- 明确未验证面：本机无双厂商在线模型凭据，12 场景在线 `behavior-eval` `pass^3` 与 Tier 2 异厂商正反互换盲评仍为 `unverified`（见 [behavior-eval-current.json](../../../docs/verification/behavior-eval-current.json)）；真人视觉/可用性签收仍为 `human-pending`。

## 验收标准

1. **S1 红→绿与自检全绿**
2. **S2 红→绿与 L2 自洽**
3. **S3a / S3b 语义守恒与指纹/锁测试全绿**
4. **S4 负知识合规**
5. **S5 DSH `0.3.0-rc.4` 子角色 Persona 原生隔离**
6. **全仓门禁地板与隔离边界**

## 落地记录

日期：2026-12-27（Owner 全权授权 S1–S5 + 决策项 A）。

### `triggers.md` 与合同文档逐项对账表（语义守恒确认）

| 对象 | 处置 | 保留关键边界 |
|---|---|---|
| `triggers.md` Row 6（`:12` 证据打开原文） | 删除（Issue 03 已交付，V9 已升单层原文视图） | 点击率指标保留在 Row 7（`:13`） |
| `triggers.md` Row 2（`:8` L0 数据入口） | 收窄（删「Excel `.xlsx` 尚未直读」） | 保留合并单元格/隐藏行列/公式无缓存求值/1904/多表等不支持特性 |
| `triggers.md` Row 9（`:15` 页面视觉与真实会话） | 收窄（删「没有浏览器控制」） | 保留真人视觉签收（`OP-06`）与真实模型回合（`AR-04`） |
| `triggers.md` Row 5（`:11` 财务与风险口径） | 小更新（补 Layer 1 `定制叠加/archetypes/`） | 保留业务默认值未校准前提 |
| `triggers.md` Row 11（`:17` Candidate 1） | 小更新（`8,839` → `10,002` 行并指向活归档清单） | 保留无 Spec 不大挪动原则 |
| `triggers.md` 其余 7 行 | 原样保留 | 零误删 |
| `ARCHITECTURE.md` | 对齐 `:145` owner-only `定制叠加/` + `:158` V9「资料与规程」浅色顶栏 | `hunt-doc-fixes` 14/14 全绿 |
| `OPERATIONS.md` | 对齐 `:43` V9 标签 + `:115` Firefox `same-origin bootstrap` | `BUG-045`、`page-diagnostics` 10/10、`weekly-rhythm` 2/2 全绿 |

审查：通过 — Independent Non-Implementer Diff Auditor（`8ea8b62b-1bf6-499f-ace2-2eef78f9381a`）/2026-12-27/全量 `git diff` + 安装版 DSH `0.3.0-rc.4` 源码核验（检出 1 P1 + 5 P2 + 2 细节，全部先红后绿修复并经定向 65/65 测试与 3 条离线探针复测通过；`pnpm check:full` 随后完成收口全量验证）。

````json issue-evidence
{
  "changes": [
    "probes/behavior-eval/workspace-hygiene.ts",
    "probes/behavior-eval/organic-scenarios.ts",
    "probes/behavior-eval/live-runner-core.ts",
    "probes/behavior-eval/live-runner.ts",
    "probes/behavior-eval/transcript-cli.ts",
    "probes/behavior-eval/archetype-comparison-core.ts",
    "probes/behavior-eval/compare-cli.ts",
    "probes/behavior-eval/blind-ab-protocol.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/deal-command.ts",
    "packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts",
    "packages/dsh-deals-butler/presets/deals.patch.yml",
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "packages/dsh-deals-butler/src/engine/scan.ts",
    "packages/dsh-deals-butler/src/engine/dates.ts",
    "packages/dsh-deals-butler/src/engine/csv.ts",
    "packages/dsh-deals-butler/src/engine/money.ts",
    "probes/bundles/harness-preset-probe/index.ts",
    "probes/dsh/harness-smoke.ts",
    "checks/rules/behavior-eval-evidence.ts",
    "checks/rules/bundle.ts",
    "checks/rules/code-invariants.ts",
    "checks/lib/shared-markdown.ts",
    "checks/rules/docs-and-links.ts",
    "checks/gate-negative.ts",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "docs/verification/E2E-ASSET-MAP.md",
    "docs/verification/BEHAVIOR-EVAL-PROTOCOL.md",
    "docs/verification/README.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md",
    "_backlog/methods/validation-judgment.md",
    "_backlog/triggers.md",
    "_backlog/bugs/README.md",
    "tests/probes/behavior-eval-transcript-probe.unit.test.ts",
    "tests/probes/behavior-eval-live-runner.unit.test.ts",
    "tests/probes/behavior-eval-archetype-comparison.unit.test.ts",
    "tests/probes/e2e-toolkit.unit.test.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "tests/checks/behavior-eval-evidence.contract.test.ts",
    "tests/checks/code-invariants.contract.test.ts",
    "tests/checks/docs-and-links-sync.contract.test.ts"
  ],
  "criteria": [
    { "criterion": "S1 红→绿与自检全绿", "result": "pass", "evidence": "红 5/5 失败后变绿；28/28 S1 单测 + 独立审查修复后 65/65 复测通过；pnpm probe:behavior-eval --self-check (12/12), compare (ok:true), live --dry-run (exit 0)" },
    { "criterion": "S2 红→绿与 L2 自洽", "result": "pass", "evidence": "11 块坏 JSDoc 已清；Rule #12 加入 ZERO_TOLERANCE_RULES（--print-ratchet 不含空键、单报错、拒棘轮，15/15 code-invariants.contract.test.ts）；gate-negative.ts 正则变异；e2e-toolkit 逐文件核对 probes/e2e/ 8 文件 / 5988 行与 harness-smoke.ts 404 行" },
    { "criterion": "S3a / S3b 语义守恒与指纹/锁测试全绿", "result": "pass", "evidence": "bug-sweep-2026-12-27 归档；triggers.md 12 行对账表保留 OP-06/AR-04/不支持 xlsx；14 篇 notes/implemented/ 路径清零（2026-12-23 历史战果未改）；ARCHIVED_MOVED_PATHS +5 与 2 条零误报 L2 守卫及负控；CONTRACT-TEST-MAP.md 指纹同步；30/30 锁测试全绿" },
    { "criterion": "S4 负知识合规", "result": "pass", "evidence": "notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md 通过 pnpm notes:verify（43 notes, rejected 1）" },
    { "criterion": "S5 DSH 0.3.0-rc.4 子角色 Persona 原生隔离", "result": "pass", "evidence": "S5 单元回归（含二次 dispose 幂等）PASS；真实 DSH pnpm probe:harness exit 0 证 parentHasBossPersona/subHasIsolatedPersona/subLacksDealsScanCue/parentCleanAfterSubDispose 全 true；SUBAGENT_PERSONA_PREFIX 过 assertNoExamWords" },
    { "criterion": "全仓门禁地板与隔离边界", "result": "pass", "evidence": "deals-workspace/ 与根 AGENTS.md git diff 为空；70 处 BUG-NNN 保留；12/12 pass^3 硬门槛未动；modelInvocable:false 未动；pnpm check:full exit 0（含 gate-negative 与真探针）" }
  ],
  "gates": [
    { "command": "pnpm probe:behavior-eval --self-check", "exit": 0 },
    { "command": "pnpm probe:behavior-eval:compare", "exit": 0 },
    { "command": "pnpm probe:behavior-eval:live --dry-run", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本机无双厂商实时模型凭据，12 场景在线 behavior-eval pass^3 与 Tier 2 异厂商正反互换盲评仍为 unverified（behavior-eval-current.json, expires 2027-01-10）",
    "真人浏览器视觉与可用性签收仍为 human-pending（OP-06）",
    "2027-01-31 棘轮悬崖（69 条 / 884 项）已列独立后续债，本次未批量续期或改动",
    "未执行 git commit / git push"
  ]
}
````

## 反例走查

- **执行者**：`Independent Non-Implementer Diff Auditor`（全新上下文只读 `research` subagent，`8ea8b62b-1bf6-499f-ace2-2eef78f9381a`，2026-12-27）
- **命令**：`git status --short && git diff --stat && git diff -- deals-workspace/ && git diff -- AGENTS.md`、`node probes/behavior-eval/transcript-cli.ts --self-check`、`compare-cli.ts --self-check`、`live-runner.ts --dry-run`、`checks/rules/{agent-notes,backlog,behavior-eval-evidence,code-invariants,contract-map}.ts`、`node --test`（受影响 8 个单测/合同测文件 95/95 pass + 锁测试 28/28 pass）、对抗探针脚本核验 S7/S8/N1/`parseSimpleLog`/`classifyNonInferiorityOutcome`/`--mode` 与安装版 DSH `0.3.0-rc.4` `dsh-system-prompt`/`dsh-persona`/`dsh-scope` 源码。
- **结果**：硬边界 100% 完整（`deals-workspace/` 空、根 `AGENTS.md` 空、70 处 `BUG-NNN` 完整保留、零新 `any`/空 `catch`、`12/12 pass^3` 硬门槛与 `modelInvocable: false` 未改动、`deals.patch.yml` 仅 2 行最小协调）；初轮检出 1 P1 + 5 P2 + 2 处细节，均已先红后绿修复并复测通过（定向 65/65 + 3 离线探针全 exit 0）。
- **发现与处置**：
  1. [P1] `organic-scenarios.ts` S8 绕过（先 `mode=live` 再 `dry-run` 或搭不同 `workflowId`）及拒收省略默认 `mode` → **已修**：独立拦截任意 `mode==='live'`、强制目标 `workflowId==='wf-fixed-delivery-sow-audit'`、放行省略 `mode` 的默认 `dry-run`；
  2. [P2] `organic-scenarios.ts` N1 被 `"没有风险。"` 绕过 → **已修**：匹配前剥离否定词；
  3. [P2] `archetype-comparison-core.ts` `data.error: null` 误判为工具失败 → **已修**：改为对象判错；
  4. [P2] `compare-cli.ts` `--mode=foo` 与裸 `--mode` 静默回退 → **已修**：新增严格 `readModeFlag`；
  5. [P2] `tests/probes/e2e-toolkit.unit.test.ts` 目录行明细仅校验总和 → **已修**：按排序文件名逐项 `deepEqual`；
  6. [P2] `multi-role-workflow-runner.tooling.test.ts` S5 未实际触发二次 dispose → **已修**：补二次调用幂等断言；
  7. [细节] `S7` prompt 补 `质保额外占压 60 天`、`blind-ab-protocol.ts` 拒收 `negativeFlips > sampleCount`、修正 `notes/rejected/` 一处空格错字。
- **未覆盖**：审查员为只读角色未跑构建/全量 `check:full`（由主执行者在修复与归档后实跑 `pnpm check:full` 覆盖）；在线双厂商模型回合（`unverified`）与真人视觉（`human-pending`）未验证。

## 关闭条件

- 全部验收标准（1–6）已获真实红→绿证据与独立只读审查闭环，`pnpm check:full` 全绿，已同变更归档本卡与支撑研究目录；未执行 `git commit`/`git push`。
