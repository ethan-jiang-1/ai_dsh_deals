---
status: 已结
opened: 2026-12-28
---

# What & Eval 工程重置 Wave 5：Runtime AI Eval v2（修步数/存档/能力切片/双档/裁判）

> 立卡：2026-12-28 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [What & Eval 工程重置 Agent Note](../../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

**授权：** 用户 2026-12-28 明确授权推进五波工程重置方案（含 `checks/rules/behavior-eval-evidence.ts` 门禁合同）；严守零改 `presets/deals.patch.yml`、不碰 `~/.dsh`（实模仅允许显式 `--inherit-default-model` 只读继承）、不在无多厂商实测数据前调松 Release 档 `12+ pass^3` 硬门槛。依赖：Blocked by [Wave 3（已结）](2026-12-28-03-what-and-eval-wave-3-policy-and-workflow-deep-modules.md)。

**问题与期望结果：** 见 [卷三 Part B](../research/what-and-eval-engineering-reset/2026-12-28-control-plane-and-runtime-ai-eval-architecture.md)。终结 `behavior-eval` 长期 `unverified` 死锁并为 V0.2（M3 标书 PDF）/ V0.3（M4 方案）做好评测底座：① 修正 `N1/N2` 步数统计（分离 `skill` 加载与合规 `deals_scan`）；② 解锁部分失败诊断报告归档与失败样本一键回流 CLI；③ 落地 5 条具名模型能力切片（破零 `deals_audit_workflow(mode="live")` 与剩余 5 种业务形态活测）并预留多轮会话脚本 Seam；④ 推行 `Smoke`（日常单厂商 + 取消 14 天机械改日期）+ `Release`（保留 `12+ pass^3` 并实现真跨厂商 `compare-cli.ts --live` 裁判）；⑤ 增设 5 维老板品味人工抽验量表与共享 profile `cua_run_code` 防护审计。
**当前情况：** `b25f41d` 实模首跑取证、`N1/N2` 误杀与 `1/36` 丢失根因已完全锁定。
**未决问题：** 实际在线模型凭据视运行环境可用性；无凭据时诚实标 `unverified` 并交付一条可执行命令，绝不以 Mock 冒充真模型证据。
**下一步：** Wave 3 闭环后开工。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 严格遵循 [负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)（不对 `.ts` 源码全文扫考场词、无双厂商实测分布前不调松 Release 档 `12+ pass^3`、不用同模型辩论代实测）。

## 方案与取舍

1. `probes/behavior-eval/organic-scenarios.ts`：区分 `skill`/`deals_scan` 与业务工具步数及死循环重复调用，不再惩罚守规矩的推理模型。
2. `tools/governance/behavior-eval-evidence.ts` 与 `checks/rules/behavior-eval-evidence.ts`：新增 `partial`/`failed` 诊断报告归档与失败回流 CLI；取消无意义的 14 天机械续期（保持 `triggerDigest` 变化提示 + 无 Key 阻塞命令）；保留 Release 档 `verified` 硬门槛（`12+ pass^3`、0 timeout/error/input-required）。
3. 5 条具名能力切片 + 补齐 `deals_audit_workflow(mode="live")` 与 5 种业务形态夹具；`session-replay-probe` 预留多轮脚本接口。
4. 实现 `compare-cli.ts --live` 真正跨厂商互换盲评结构化量表裁判（不再是恒退码 2 的空壳桩）；`BEHAVIOR-EVAL-PROTOCOL.md` 固化 5 维老板品味人工抽验表。
- **Out of Scope：** 改动 `presets/deals.patch.yml` 或替真实用户接企业 OAuth；V0.2 实际 PDF 解析与标书业务功能开发。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 更新 `BEHAVIOR-EVAL-PROTOCOL.md`、`RULE-ENFORCER-MAP.md`、`tests/checks/behavior-eval-evidence.contract.test.ts` |
| 状态 | `verified` / `partial` / `failed` / `unverified` 语义互斥，绝不把 `partial` 冒充 `verified` |
| 边界 | `skill` 发现不误触发超限，但 10 次重复死循环仍被拦；脱敏保留失败 transcript 零密钥泄漏 |
| 多出口 | `live-runner` 与 `transcript-cli` 与 `compare-cli` 共享同一判分与脱敏核 |
| 信任边界 | 共享 profile 下 `cua_run_code` 运行时 guard 审计；零考场词仅扫模型可见串 |
| 漂移 | 同步 `behavior-eval-current.json`、`docs/verification/VERIFICATION.md` 与 `ROADMAP.md` |

## 真实面

- `pnpm probe:behavior-eval --self-check`、`pnpm probe:behavior-eval:compare`、`pnpm probe:behavior-eval:live --dry-run`；若环境具备模型凭据则在隔离 `DSH_HOME` 下实跑 Smoke 档留存一手脱敏报告，否则显式记为 `unverified` 并交付一键命令。

## 验收标准

1. `N1/N2` 步数统计分离 `skill`/`deals_scan` 与业务/重复调用，自检含正反样本（守规矩 7 步通过、死循环 10 步失败）。
2. `behavior-eval-evidence` 支持归档 `partial`/`failed` 诊断报告而不伪造 `verified`；失败回流 CLI 自检通过；取消 14 天机械改日期翻红而保留 `triggerDigest` 与 Release 档硬门槛。
3. 5 条具名能力切片与 `workflow-subagent` live 场景、`compare-cli.ts --live` 真实调用接口（缺凭据诚实退码 2 + 一键命令）、5 维人工抽验表就位。
4. 共享 profile 下 `cua_run_code` 防护核验有明确测试证据。
5. Fresh-Context `Spec ∥ Standards` 双轴审查通过，`pnpm check:full` 退出 0；统一更新 Agent Note 汇总五波最终结果。

## 落地记录

开工：2026-12-28。收口：2026-12-28。范围：Runtime AI Eval v2 全量 5 项交付——步数/死循环分离、四态证据与失败回流 CLI、18 场景 5 条具名能力切片与多轮 Seam、真实跨厂商互换盲评 `compare-cli.ts --live` 与 Tier 3 五维老板品味人工抽验表、共享 profile `cua_run_code` 防护测试。零改 `presets/deals.patch.yml`、`~/.dsh`、`packages/dsh-deals-butler/src/**`（Wave 5 范围），保留 Release 档 `12+ pass^3` 硬门槛。

- **步数与死循环 (`probes/behavior-eval/organic-scenarios.ts`)**：分离 `skill`/`deals_scan` 发现步（`<= 4`）与业务步（`<= 6`）及全局递归按键排序的重复调用死循环检测（`<= 2`）；`buildSyntheticFixtures` 实证 7 步合规通过、10 步死循环（含实质正文）失败；`S9` 加挂 `hasBareAcceptVerdict`；复用单源 `hasResidualSecret`。
- **共享脱敏、四态证据与失败回流 (`tools/governance/behavior-eval-{redact,evidence}.ts` + `checks/rules/behavior-eval-evidence.ts`)**：新建单源 `redactSecrets`/`hasResidualSecret`（去 `/g` 根治 `lastIndex` fail-open）；四态 `verified|partial|failed|unverified` 取消 14 天机械改日期、强制 `rerunCommand`、保留 `triggerDigest` 与 Release `12+ pass^3` 硬门槛并禁 `smoke` 冒充 `verified`；`--record-diagnostic` 拒 `null`/负数计数、`--ingest-failures` 实施读前 `lstatSync` + 32 MiB 限制 + ZSTD 魔数 + `--source-root` 绝路防越界 + 输出软链拒绝 + 零残留密钥断言；`checks/gate-negative.ts` 新增非法 `status` 与 `14 天过期制` 残留口径变异。
- **18 场景 / 5 能力切片 / 多轮 Seam**：`checks/lib/behavior-eval-scenarios.ts` 扩展至 18 场景（`S1..S9, A3..A7, N1, N2, U1, U2`）与 5 条切片（`SMOKE_SCENARIO_IDS` 9 场景覆盖全部 5 切片）；`S9` 测 `deals_audit_workflow(mode="live")`，`A3..A7` 直连 `evaluateDealEconomics(loadLayer0ExampleDeals(...))` 零影子数字；`live-runner` 支持 `--tier smoke|release` 与 `--slice`；`probes/bundles/session-replay-probe/index.ts` 新增严格 `prompt` XOR `turns[]`（含 `inputRequiredReply`）。
- **真跨厂商盲评裁判与 Tier 3 量表**：`blind-ab-protocol.ts` 与 `compare-cli.ts` 落地 `--live` 5 轴互换结构化盲评（支持 `--judge-cmd` 与原生 `fetch` OpenAI/Anthropic，`redirect: 'error'`、env 变量名白名单校验、HTTP 错误脱敏），缺输入/凭据诚实退码 `2` 并给出一键 `runnableCommand`；`BEHAVIOR-EVAL-PROTOCOL.md` 固化四态说明与 Tier 3 五维老板品味人工抽验表。
- **共享 profile 防护测 (`tests/tools/shared-profile-cua-guard.tooling.test.ts`)**：覆盖 `deals` 根代理 Layer 1/2 拦截 `cua_run_code`/`cua`/`dsh-tool-exec`/`tool-code`、篡改 `readonly-guard-policy.json` fail-closed、未映射与已验证子代理拦截、不劫持 `standard` 预设。
- **经验内化与文档收口**：更新 `probes/AGENTS.md`、`CODING_STANDARDS.md`、`RULE-ENFORCER-MAP.md`、`behavior-eval-current.json`（去 `expires`、加 `rerunCommand`、刷最新 `triggerDigest`、诚实保持 `status: "unverified"`）与活体架构 Note；整目录归档 `_backlog/_archived/research/what-and-eval-engineering-reset/`。
- **逐条验收结果**：
  1. `N1/N2` 步数分离与 7 步过 / 10 步死循环败：**pass**（`transcript-cli --self-check` 18/18 ok）。
  2. 四态证据、失败回流自检与取消 14 天过期：**pass**（`--ingest-self-check` ok `ingestedCount: 1`，`behavior-eval-evidence.contract.test.ts` 全绿）。
  3. 5 切片 / `S9` live / `A3..A7` / 多轮 Seam / `compare-cli --live` 退码 `2` / 5 维量表：**pass**（`--dry-run --tier smoke|release|--slice` 全绿，本地 HTTP stub 实测 OpenAI/Anthropic 互换盲评与零密钥回显，`--live` 缺参退码 `2`）。
  4. 共享 profile `cua_run_code` 防护测试：**pass**（`shared-profile-cua-guard.tooling.test.ts` 全绿，且真机 `harness-smoke` 实测拦截 `cua_run_code`）。
  5. Fresh-Context 双轴审查、活体 Note 与 `pnpm check:full`：**pass**（Standards `89c057ec` ∥ Spec `0e7d176b` 终审均 `PASS`；`pnpm check:full` 随收口单次实跑退出 0）。
- **未验证边界**：当前运行环境无双厂商在线模型/裁判凭据，故单模 `18/18 pass^3`、Tier 2 在线跨厂商盲评与 Tier 3 真人抽验保持 `unverified`（已交付 `rerunCommand` 与 `runnableCommand`）。

审查：通过 — Standards (89c057ec-2adb-4cc9-b670-798196bc9819) ∥ Spec (0e7d176b-46dd-45bf-99d4-3933a52d70b4)

```json issue-evidence
{
  "changes": [
    "tools/governance/behavior-eval-redact.ts",
    "tools/governance/behavior-eval-evidence.ts",
    "checks/lib/behavior-eval-scenarios.ts",
    "checks/rules/behavior-eval-evidence.ts",
    "checks/gate-negative.ts",
    "probes/behavior-eval/organic-scenarios.ts",
    "probes/behavior-eval/live-runner-core.ts",
    "probes/behavior-eval/live-runner.ts",
    "probes/behavior-eval/blind-ab-protocol.ts",
    "probes/behavior-eval/compare-cli.ts",
    "probes/bundles/session-replay-probe/index.ts",
    "tests/tools/shared-profile-cua-guard.tooling.test.ts",
    "tests/checks/behavior-eval-evidence.contract.test.ts",
    "docs/verification/BEHAVIOR-EVAL-PROTOCOL.md",
    "docs/verification/behavior-eval-current.json",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md"
  ],
  "criteria": [
    { "criterion": "N1/N2 步数分离，7 步通过、10 步死循环失败", "result": "pass", "evidence": "pnpm probe:behavior-eval --self-check -> ok 18/18; behavior-eval-transcript-probe.unit.test.ts pass" },
    { "criterion": "四态证据、失败回流自检与取消 14 天机械过期", "result": "pass", "evidence": "behavior-eval-evidence --ingest-self-check -> ok (ingestedCount: 1, redactedVerified: true); hasResidualSecret [true,true,true,true,true,false]" },
    { "criterion": "5 切片、S9 live、A3..A7、多轮 Seam、compare-cli --live 退码 2 与 5 维量表", "result": "pass", "evidence": "dry-run smoke/release/slice ok; compare-cli --live exit 2 + runnableCommand; HTTP stub tests pass" },
    { "criterion": "共享 profile cua_run_code 防护测试证据", "result": "pass", "evidence": "shared-profile-cua-guard.tooling.test.ts pass + harness-smoke live guard denial" },
    { "criterion": "Fresh-Context 双轴审查通过、Note 汇总与 pnpm check:full 退出 0", "result": "pass", "evidence": "Standards 89c057ec PASS || Spec 0e7d176b PASS; pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "无实时双厂商模型凭据，单模 18/18 pass^3、Tier 2 在线跨厂商盲评与 Tier 3 人工抽验保持 unverified（已留 rerunCommand 与 runnableCommand）"
  ]
}
```

## 反例走查

- **日期**：2026-12-28
- **执行者**：独立双轴审查（Standards `89c057ec-2adb-4cc9-b670-798196bc9819` ∥ Spec `0e7d176b-46dd-45bf-99d4-3933a52d70b4`）
- **命令**：`pnpm probe:behavior-eval --self-check`、`pnpm probe:behavior-eval:compare`、`pnpm behavior-eval:evidence --ingest-self-check`、`node probes/behavior-eval/compare-cli.ts --live`、定向 `node --test`、`pnpm check:full`
- **结果**：双轴终审均 `PASS`（0 P0 / 0 P1）；18/18 自检、`--ingest-self-check`、`--live` exit `2`、`pnpm check:full` 随收口退出 0
- **发现**：首轮检出 2 个真 P1 与多项 P2——`behavior-eval-redact.ts` 全局 `/gi` 正则导致 `hasResidualSecret()` 隔次 fail-open、`compare-cli.ts` `fetch()` 漏 `redirect: 'error'` 与未校验 env 变量名、`behavior-eval-evidence.ts` 读前未查 32 MiB/ZSTD 魔数/`--source-root` 绝路与输出软链、`organic-scenarios.ts` 重复秘密正则与 `S9` 漏 `hasBareAcceptVerdict`、诊断计数 `?? 0` 强转；全部修复并复审通过
- **未覆盖**：无实时模型/裁判凭据的在线 `pass^3` 与 Tier 2/3 人工抽验；非阻断 nit（`verified` 分支计数校验与 `DARWIN_ROOT_SYMLINKS` 工具收敛）留作后续可选优化

## 关闭条件

全部验收标准通过、双轴审查闭环、`pnpm check:full` 退出 0，归档本卡与支撑研究题 `what-and-eval-engineering-reset/`。
