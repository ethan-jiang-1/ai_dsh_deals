---
status: 待落地
opened: 2026-12-29
---

# Wave 1C：运行态 AI 工具 Schema / 渲染修复、评测 20 缺陷清零与真模型破冰

> 立卡：2026-12-29 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：proposed — 落地后并入 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md`（支撑研究：[what-and-eval-root-mechanics-reset](../research/what-and-eval-root-mechanics-reset/README.md) · [取证总账 Part E](../research/what-and-eval-root-mechanics-reset/2026-12-29-forensic-evidence-ledger.md)）

**问题与期望结果：** Round 4 在运行态 AI 面制造了三重倒退：① C1-2 拆掉 `deals_analyze_deal` 的强类型 JSON Schema、洗白 `additionalProperties: false` 且让 `stress` 零校验；② C1-1 `quoteId` 水合漏 `archetypeRegistry`/`historyBaseline`/`unknowns` 且 `render.ts` 丢 `auditDelta` 与 `composite` 子包拆解并逼近 `tool-result-pruner` 8,192 字符；③ `behavior-eval` 膨至 10,001L（80 条中文正则）却含 20 个实测 FP/FN 与事实颠倒的 `F8` 正例，且 `live-runner.ts` 人为锁死 DSH 原生支持的 `process.env` API Key 通路。本卡一次性修对运行态工具面、评测正位与真模型入口。

## 已知与未决

- **Blocked by:** [01 快速诚实闭环与反剧场门禁](../_archived/settled_issues/2026-12-29-01-fast-honest-loop-and-anti-goodhart-gates.md)（Wave 1C — **与 Issues 02 / 03 文件归属互斥，可并行**）。
- **文件归属（与 02/03 零重叠）：** `packages/dsh-deals-butler/src/tools/**`、`packages/dsh-deals-butler/archetypes/**/roles/**`、`packages/dsh-deals-butler/presets/deals/skills/**`（仅修死引用/矛盾，**不碰 `presets/deals.patch.yml`**）、`probes/behavior-eval/**`、`tools/harness/**`、`tests/tools/**`、`tests/probes/**`。
- **授权边界：** **默认不修改 `presets/deals.patch.yml`**（如用户 A3 明确授权精炼可再另行处理）；**绝不写入或读取 `~/.dsh` 以外私密凭据**；真模型 Smoke 需用户在运行环境提供 API Key（如 `DEEPSEEK_API_KEY`/`OPENAI_API_KEY`/`ANTHROPIC_API_KEY`）或显式 `--provider/--model`；无凭据时交付一键可复跑命令并诚实记录 `blocked`/`unverified`。

## 方案与取舍

### Behavioral What（`Current -> Desired`）

1. **修复 C1-2 工具 JSON Schema 与 C1-1 `quoteId` 水合（P1 Bug #2 / #3）**：
   - `Current`：`COMPACT_ANALYZE_PAYLOADS` 把 7 单型压成无类型 `{ type: "object", description: "..." }`、丢非 `oneOf` 标量类型与单位/范围、`composite` 截断成 `{…}`、全贴 `人天×100`；`relaxSchemaAdditionalProperties` 静默吞掉拼错可选字段；`deals_archetypes(action="stress")` 失全部运行态校验；`deals_audit_workflow({ quoteId })` 漏 `archetypeRegistry`/`historyBaseline`/`evidence`/`unknowns`、先读表后检 `workflowId`/单型、`live` 漏 `quoteId`。
   - `Desired`：恢复 provider 可强制的强类型 JSON Schema（精炼字段描述、零 `{…}` 截断、零误导 `人天×100`、按单型准确标出单位/范围/枚举）；删除 `relaxSchemaAdditionalProperties` 让 `additionalProperties: false` 在 `deals_analyze_deal` 与 `deals_audit_workflow` 一致 fail-loud（拼错键与跨单型垃圾载荷必拒）；为 `deals_archetypes(action="stress")` 恢复完整运行态 schema 校验；同步修正 `deals-quote-negotiation/SKILL.md` 旧引用。`deals_audit_workflow({ quoteId })` 校验 `workflowId` 与单型在读表之前，传入 `activeRegistry`，完整水合 `historyBaseline`/`evidence`/`unknowns`（含缺失 `scopeDefined`），并统一 `dry-run` 与 `live` 返回 `quoteId` 与实际 `archetypeId`。
2. **修复 `render.ts` 与子角色提示词矛盾**：
   - `Current`：`deals_health` 每行重复只读前缀（7 单 2,814 字符，~25 单撞穿 8,192 字符截断）；`deals_analyze_deal` 吐 `sha256=` 且 `composite` 无子包毛利拆解；`deals_audit_workflow` 丢弃 `auditDelta` 并藏未核验 chips；`deals_scan` 泄绝对宿主机路径并重复 9 表；`deals_quote` 在重复 ID 时先印权威 verdict；`deals_archetypes(action="get")` 漏 `costAdjusters` 数值；`roles/*.md` 允许读 `报价/`/`销售/` 但 `evidence.ts` 硬拒 `原始资料/` 外引用。
   - `Desired`：`deals_health` 改为顶层单次声明只读证据语义并去冗余重复，保证 25+ 单演示规模显著低于 8,192 字符；`deals_analyze_deal` 去 `sha256=` 噪音并输出 `composite` 分包拆解；`deals_audit_workflow` 呈现 `auditDelta`（`preVerdict`→`postVerdict`、阻止虚增额与翻转锁）与未核验 chips；`deals_scan` 去宿主机绝对路径与重复列举；`deals_quote` 遇重复 ID 时先标警告并不得先输出无警示权威 verdict；`deals_archetypes(action="get")` 输出真实调整项数值；统一 `roles/*.md` 可读目录与可引原文目录说明（消除自相矛盾）；修正 `deals-health-triage/SKILL.md` 与 `renderOverview` 概率口径冲突及残余 Pink Elephants。
3. **清零 `behavior-eval` 20 个实测 FP/FN 与重构机械/判断二分**：
   - `Current`：`organic-scenarios.ts` 塞满 98 处散文匹配（80 中文正则），实跑证实 10/10 FP + 10/10 FN、`F8` 自带正例（L1433）事实颠倒；`transcript-cli.ts --self-check` 虚假打印 `27/27 organic scenarios verified`。
   - `Desired`：删除 ≥50 条脆弱中文措辞正则，将自动 Tier 1 收敛为**真正机械且可由引擎独立证伪的不变量**（工具调用及参数忠实度、归一化的引擎真值数字/verdict/条款、`F9` 第二轮必调工具并核对重算值、`S7`/`A3–A6` 必核对 `archetypeId`、`S9` 必核对助手 verdict 与工具 verdict 一致、禁调用写工具/无泄漏）；修正全部 10 FP（含 `S6` 零工具拒答、`F5` 分条出处、`S1` `.00`、`**必须谈的条款**：`、`F2`/`F3`/`F7`/`F9`）与全部 10 FN（含修正 `F8` 正例与真引擎对比断言、`S3`/`F4`/`F6`/`F7`）；主观语义表达（冲突综合质量、谈判提纲好坏、对比权衡、语气）交由 Tier 2 跨厂商量表与 Tier 3 人工清单；`transcript-cli.ts --self-check` 诚实打印 `synthetic-grader-unit-check (NOT live model evidence)`。
4. **打通 DSH 原生 `process.env` 真模型通道 + 子角色远侧评测入口**：
   - `Current`：`live-runner-core.ts` 与 `live-runner.ts` 人为强绑 `--inherit-default-model` 与 `~/.dsh/.credentials.yaml`，无视上游 `dsh-credentials-local` / `dsh-llm-deepseek-api-key` / `dsh-llm-pi-ai` 原生支持的 `process.env` 回退；`SubagentRunnerPort` 缺乏直接远侧单角色评测入口。
   - `Desired`：新增 `--provider <id> --model <id> [--api-key-env <ENV>]` 隔离模式（在临时 `$DSH_HOME` 生成最小 `cordis.patch.yml`，零读/写 `~/.dsh`），同时支持 `--inherit-default-model` 下显式 `--provider/--model` 选用 `.credentials.yaml` 中已存在密钥；新增轻量 `SubagentRunnerPort` 远侧单角色评测 CLI（不需启动完整 27 场景老板主会话）；若运行环境已提供可用 API Key 则实跑 1 轮 Smoke 并留报告，否则诚实保持 `unverified` 并输出已验证的一键命令。

### Pre-Agreed Seams（附 1 行权衡）

- 真实 `deals_*` 工具注册与执行（`tests/tools/**`）：验证 schema 拒错、水合一致性与 `render.ts` 输出；毫秒级纯 Node。
- `gradeScenarioTranscript()` 回归矩阵（含全部 10 FP 正例与 10 FN 负例固化为长期测试）：证明判分器不再误杀好回答或放过造假；不冒充真模型证据。
- `live-runner` CLI 参数与隔离 `cordis.patch.yml` 生成测试（不依赖真实 Key）：证明隔离 `process.env` 通路真实接线；真模型 Smoke 仍依赖凭据。

### Out of Scope

- 默认不改 `presets/deals.patch.yml`（需用户 A3 单独明确授权）。
- 不改 `src/engine/`（归 Issue 02）或 `src/client/`/`src/host/`（归 Issue 03）。
- 无真实模型凭据时绝不伪造 `verified` 或调松 Release `pass^3` 硬门槛（遵守 [2026-12-27 负知识 Note](../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)）。

### 落地执行计划

1. 先将 20 个已证实评测 FP/FN 与 C1-1/C1-2 缺陷写成最小失败红测。
2. 修复 `tooling.ts` schema + `stress` + `quoteId` 水合 → 修复 `render.ts` / `roles/*.md` / skill 矛盾 → 重构 `organic-scenarios.ts` & `transcript-cli.ts` → 加上 `live-runner` `process.env` 模式与子角色远侧评测 CLI。
3. 跑 `pnpm probe:harness` 验证隔离 DSH 真安装与工具 schema 发现；如具备 API Key 则跑 Smoke；独立双轴审查后原子提交。

## 逃逸面清单

| 逃逸面 | 结论 / 计划证据 |
|---|---|
| 合同 | 工具 schema 恢复强类型并严格对齐 `ANALYZE_PAYLOAD_SCHEMAS`；`dry-run`/`live` 统一返回 `quoteId`；`F8` 正例与真引擎一致 |
| 状态 | `deals_audit_workflow` 先校验 `workflowId` 与适用单型再读磁盘；`deals_quote` 重复 ID 不先打权威 verdict |
| 边界 | `deals_health` 25 单输出显著低于 `tool-result-pruner` 8,192 字符；`additionalProperties: false` 拒拼错与跨单型垃圾载荷 |
| 多出口 | `deals_quote` 与 `deals_audit_workflow({ quoteId })` 同享 `activeRegistry`、`historyBaseline`、`evidence` 与 `unknowns` |
| 信任边界 | `live-runner` 隔离模式零触碰 `~/.dsh`、报告继续走单源脱敏；不输出宿主机绝对路径 |
| 漂移 | `organic-scenarios.ts` 中文散文正则大幅裁减（≥50 条）；`--self-check` 不再打印误导性 `verified` |

## 真实面

- `tests/tools/**` + `tests/probes/**` + `pnpm probe:harness`（隔离 `DSH_HOME` 真挂载发现全部工具 schema 与技能）+ `pnpm probe:behavior-eval --self-check` + `pnpm probe:behavior-eval:compare`。
- **未验证边界**：若环境未提供可用 API Key，真模型 `Smoke` / `Release` `pass^3` 仍诚实标注 `unverified` 并提供 `process.env` 一键复跑命令。

## 验收标准

1. **C1-2 & Schema 严格性**：`deals_analyze_deal` 与 `deals_archetypes(action="stress")` 暴露强类型 JSON Schema（零 `{…}` 截断、零非人天单型 `人天×100`）；拼错可选字段（如 `floorBps`）与跨单型垃圾载荷均被硬拒；`deals_archetypes(action="stress")` 非法字段必报参数错；`deals-quote-negotiation/SKILL.md` 无死引用。
2. **C1-1 水合一致性**：`deals_audit_workflow({ quoteId })` 传入 `activeRegistry`、保留 `historyBaseline`/`evidence`/`unknowns`、先检 `workflowId`/单型再读表、`dry-run` 与 `live` 均含 `quoteId` 与真实 `archetypeId`。
3. **`render.ts` 与角色提示词对齐**：`deals_health` 25 单合成输入输出 `< 8,192` 字符；`deals_analyze_deal` 零 `sha256=` 且含 `composite` 子包拆解；`deals_audit_workflow` 输出含 `auditDelta` 与未核验 chips；`deals_scan` 零宿主机绝对路径且不重复列 9 表；`deals_quote` 重复 ID 警示优先；`deals_archetypes(action="get")` 含调整项数值；`roles/*.md` 与 `evidence.ts` 目录规则一致。
4. **20 例 FP/FN 归零**：将 Part E.2 全部 10 FP 与 10 FN 固化为回归测——10/10 好回答均 `ok=true`，10/10 坏/造假回答均 `ok=false`；`F8` 正例修正并与真实 `runQuotes` 一致；`organic-scenarios.ts` 散文匹配器净减 ≥50 条；`transcript-cli.ts --self-check` 明确标注 `synthetic-grader-unit-check (NOT live model evidence)`。
5. **解除真模型死锁**：`live-runner` 支持隔离 `--provider`/`--model`/`--api-key-env`（单测验证生成最小 `cordis.patch.yml` 且零触碰 `~/.dsh`）；提供轻量 `SubagentRunnerPort` 远侧单角色评测命令；有凭据则实跑 1 份 Smoke 报告，无凭据则诚实标注 `blocked/unverified` 并给出可直接复制的一键命令。
6. **真安装与审查**：`pnpm check`、`pnpm probe:harness` exit 0；Fresh-Context `Spec ∥ Standards` 双轴审查通过（0 未修 P0/P1）。

## 落地记录

- 准备就绪：2026-12-29（等待 Issue 01 落地及用户确认 A2/A3 授权后，与 Issues 02 / 03 并行启动）。
- 预期触及面：`packages/dsh-deals-butler/src/tools/**`、`archetypes/**/roles/**`、`presets/deals/skills/**`、`probes/behavior-eval/**`、`tools/harness/**`、`tests/{tools,probes}/**`。

## 反例走查

- **执行者：** 待派独立 Fresh-Context 只读双轴子代理（`Spec ∥ Standards`）于落地收口时执行。
- **命令：** 待运行（`git diff` 对照本卡 AC + `CODING_STANDARDS.md`）。
- **结果：** 待执行。
- **发现：** 待执行。
- **未覆盖：** 无凭据时的在线真模型 `pass^3`、主观商业品味人工抽验。

## 关闭条件

- 全部 6 条验收标准均为 `pass` 并附红→绿命令、`probe:harness` 与退出码（无凭据时 AC-5 以隔离通路单测 + 诚实 `blocked` 记录为准）。
- 独立 Fresh-Context `Spec ∥ Standards` 双轴审查 `审查：通过`，零未修 P0/P1。
- 完成 1 次本地原子提交（不含 `git push`）并归档至 `_backlog/_archived/settled_issues/`。
