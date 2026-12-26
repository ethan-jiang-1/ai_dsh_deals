# 本仓规则 ↔ 强制器对照表

> 铁律：凡是「强制执行手段」标为 `无（高危）` 的规则一旦再犯，**禁止再往文档/Prompt 里加粗提醒**，必须当场升维到 L1–L4。本表只列仍需强制器/验证器兜底的规则；已由 L1 架构彻底消灭的规则不再重复，见 `docs/design/ARCHITECTURE.md` 与代码。关联推进卡：[防逃逸 4.0](../../_backlog/_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md)。

| 规则（人话） | 所属轨道 | 当前强制执行手段 | 状态与后续动作 |
|---|---|---|---|
| 运行时零外部 npm 包；client 不引 Node 模块 | 确定性 | L2 `checks/lib/module-specifiers.ts`（TS AST） | **已锁死**（Wave 1 切 AST，终结 `BUG-087/145/223/305`） |
| 已归档缺陷不得残留 `knownBug()` | 确定性 | L2 `checks/rules/test-architecture.ts`（TS AST） | **已锁死**（Wave 1 切 AST，终结 `BUG-221/304`） |
| 合同条款账命令与目标文件真实可执行 | 确定性 | L2 `checks/rules/contract-map.ts` + `checks/lib/shared-markdown.ts` | **已锁死**（Wave 1 补空子命令/环境变量前缀） |
| 禁止新增显式 `any` 掏空 TS `strict: true` | 确定性 | L2 `checks/rules/code-invariants.ts` `no-new-explicit-any`（棘轮） | **已锁死增量**（`connector-model`/`host/index`/`tools/*`/`remote-cache`/`money`/`rules`/`values`/`table-specs` 等已清零，实时文件级上限以 `checks/rules/code-invariants-ratchet.json` 为唯一事实源，随 L1 重切持续下降） |
| 生产代码禁止 `JSON.stringify` 判语义相等 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-json-stringify-equality` | **已锁死（零容忍）**（存量 **0**，防 `BUG-270`） |
| 引擎文件读写禁止绕过 `safe-path.ts` containment | 确定性 | L2 `checks/rules/code-invariants.ts` `no-raw-fs-without-containment` | **已锁死（存量清零）**（Wave 2：`data-dir`/`evidence`/`session-evidence` 全部接入 `safe-path.ts`） |
| 缺失金额/毛利/天数不得通过 `?? 0` 等方式静默强转或进入格式化函数 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-nullable-money-coercion`（`ZERO_TOLERANCE_RULES` + 拒收非空棘轮 + `gate-negative` 变异） | **已锁死（零容忍，存量清零）**（存量 **34 → 0**；后续扩面检出 `health.ts`/`sandbox-view.ts` 等均已清零，并覆盖 `formatCents`/`formatBps`/`??=`/反向三元/`typeof`/`Number.isFinite`） |
| 不可信边界字典禁止用裸 `{}` 动态键索引 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-plain-object-untrusted-dict` + `schema-boundary.ts` `createNullProtoDict()` | **已锁死（存量清零）**（`data`/`remote-cache`/`connector-mapping`/`l1` 全覆盖清零，并在 `gate-negative.ts` 带变异负控） |
| 守卫/导出报错禁止直插原始参数/凭据 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-raw-arg-in-error` + `schema-boundary.ts` `createSafeError()` + `guard-policy.ts` | **已锁死（存量清零）**（Wave 2：`export-overlay.ts` 零回显，覆盖 `AIza`/`gh*`/`Bearer`/前缀截断） |
| 测试/工具/探针不得硬编码开发者 home 绝对路径 | 确定性 | L2 `checks/rules/private-paths.ts`（TS 源扫描） | **已锁死**（`resolveInstalledDshPackageDir()`；2026-12-25 清除 `/Users/bowhead/.nvm` 私路） |
| 真实经营数据表不得进提交 | 确定性 | L2 `checks/rules/hygiene.ts` tracked CSV/XLSX 检查（仅 `deals-workspace/` 合成夹具放行）+ 人工评审 | **已锁死形态**（文件类型/路径；内容与脱敏仍人审） |
| 新缺陷修复必须记录 `mistakeClass`、`leverageLayer` 及降级理由；同类复发必须证伪前提并 L1 重切 | 确定性 | L2 `checks/rules/backlog.ts` `fixEvidence` + `verifyRecurrence`（重复 `mistakeClass` 硬失败）；`tools/governance/bugs.ts` 仅作建卡警告 | **已锁死**（`BUG-312` 及后续 / `opened > 2026-12-23` 生效；第二次起必须 `premiseFalsified` + L1） |
| 跨出口数据与投影一致性（overview/health/quote/analyze/evidence/projections） | 确定性 | L3 `tests/tools/cross-exit-oracle.contract.test.ts`（含 `dealsMatter`/`dealsCanvas` 真 `apply()`） | **已锁死**（Wave 3 覆盖全工具、证据路由与漂移检测） |
| DSH 工具 schema 与载荷兼容安装版 DSH | 确定性 | L3 `probe:dsh-contract`（调用真 `@deepseek-ai/dsh-tools` `assertObjectJsonSchema` / `validateJsonSchemaValue` + `snapshotJsonValue()`） | **已锁死**（Wave 3 接真 Schema 校验与负控自检） |
| 隔离 Harness 环境健康与 6 旅程索引 | 确定性 | L3 `tools/harness/doctor.ts`（只读 `pnpm harness:doctor`）+ `docs/verification/FEATURE-MAP.md` | **已锁死**（Wave 3 拦残缺/软链/坏 JS/错版本） |
| 探针清理不得删掉截图/证据文件 | 确定性 | L3 `probes/shared/runtime-fixture.ts` `captureScratchDirs()` + `assertEvidenceSurvivedCleanup()` + `page-smoke.ts` | **已锁死**（Wave 3 清理前锁定 realpath，双覆盖 `root`/`chromeDir`） |
| 测试与打包工具链防假绿与防越界 | 确定性 | L3 `tools/test/run-tests.ts`（拒空文件/`process.exit(0)`/混 skip）+ `build-plugin.ts`（AST 捕获/拒软链/清陈旧）+ `build-dist.ts`（防 traversal/禁 `AGENTS.md`/复算 SHA-256） | **已锁死**（Wave 3 覆盖 `toolchain-anti-fake-green.tooling.test.ts`） |
| 老板默认视图零 AI/开发黑话、EN 零中文、前台零配置泄露 | 确定性 | L2 `tests/client/archetype-studio.client.test.ts` + `tests/client/multi-role-workflow-ui.client.test.ts`（37 词 `WORKFLOW_BOSS_BANNED_JARGON`）+ `probes/browser/page-smoke.ts` | **已锁死**（覆盖前台会签单、`deals-session-desk` 联审卷宗与后台默认老板视图；遗留 `RulesStudioView` 的 `studioRulesNote` 独立保留） |
| 真实模型遵守 persona/skill、防注入、不心算（`AR-04`） | 概率性 | 模型行为评测（`behavior-eval`，原称 L4）opt-in `probes/behavior-eval/transcript-cli.ts` + `probes/behavior-eval/live-runner.ts`（隔离 `DSH_HOME` + 只读 `--inherit-default-model`，真 v4 日志判分 + 零考场词 8+2 共 10 场景夹具，含 `S7`/`S8` 与默认 `trials=3` + [评测协议](BEHAVIOR-EVAL-PROTOCOL.md)）+ L2 `checks/rules/behavior-eval-evidence.ts` freshness gate（含 `gate-negative` 变异负控） | **当前触发面 `unverified`**（无在线模型凭据；实时状态与 `triggerDigest` 见 `docs/verification/behavior-eval-current.json`）。历史 2026-12-23 `pass^2` 仅是旧证据；Tier 2 盲评协议已带长度偏置与跨厂商守卫，仍待第二家厂商实跑 |
| 用户未要求时不调用 `schedule` 创建任务（`OP-03`） | 概率性 | 模型行为评测（`behavior-eval`，原称 L4）opt-in `probes/behavior-eval/transcript-cli.ts` + `probes/behavior-eval/live-runner.ts` `S3`/`S5`（禁 `schedule_create`/`schedule_edit` 及 `schedule/change` 等副作用事件）+ L2 `checks/rules/behavior-eval-evidence.ts` freshness gate | **当前触发面 `unverified`**（无凭据）；2026-12-23 旧证据 `S3`/`S5` 均 2/2 `pass^2=1` 仅作历史；Tier 2 未验 |

## 三锁豁免纪律

确需临时绕过 `checks/rules/code-invariants.ts` 时，只允许写在违规行或紧邻上一行：

```ts
// allow-<rule-id>: <原因> | expires: YYYY-MM-DD | owner: <审批人>
```

缺少任意一锁或 `expires < 今日` 时，`pnpm verify` 直接失败。
