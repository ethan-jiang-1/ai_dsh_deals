# 本仓规则 ↔ 强制器对照表

> 铁律：凡是「强制执行手段」标为 `无（高危）` 的规则一旦再犯，**禁止再往文档/Prompt 里加粗提醒**，必须当场升维到 L1–L4；凡是已经由 L1 架构彻底消灭的规则，从本表删掉。关联推进卡：[防逃逸 4.0](../../_backlog/_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md)。

| 规则（人话） | 所属轨道 | 当前强制执行手段 | 状态与后续动作 |
|---|---|---|---|
| 运行时零外部 npm 包；client 不引 Node 模块 | 确定性 | L2 `checks/module-specifiers.ts`（TS AST） | **已锁死**（Wave 1 切 AST，终结 `BUG-087/145/223/305`） |
| 已归档缺陷不得残留 `knownBug()` | 确定性 | L2 `checks/test-architecture.ts`（TS AST） | **已锁死**（Wave 1 切 AST，终结 `BUG-221/304`） |
| 合同条款账命令与目标文件真实可执行 | 确定性 | L2 `checks/contract-map.ts` + `checks/shared-markdown.ts` | **已锁死**（Wave 1 补空子命令/环境变量前缀） |
| 禁止新增显式 `any` 掏空 TS `strict: true` | 确定性 | L2 `checks/code-invariants.ts` `no-new-explicit-any`（棘轮） | **已锁死增量**（`connector-model`/`host/index`/`tools/*` 清零，并修复 `ScriptKind.TS` 与大写 `.TSX` AST 解析，压降至 **1,123**，继续随 L1 重切下降） |
| 生产代码禁止 `JSON.stringify` 判语义相等 | 确定性 | L2 `checks/code-invariants.ts` `no-json-stringify-equality` | **已锁死（零容忍）**（存量 **0**，防 `BUG-270`） |
| 引擎文件读写禁止绕过 `safe-path.ts` containment | 确定性 | L2 `checks/code-invariants.ts` `no-raw-fs-without-containment` | **已锁死（存量清零）**（Wave 2：`data-dir`/`evidence`/`session-evidence` 全部接入 `safe-path.ts`） |
| 缺失金额/毛利/天数不得通过 `?? 0` 等方式静默强转或进入格式化函数 | 确定性 | L2 `checks/code-invariants.ts` `no-nullable-money-coercion`（`ZERO_TOLERANCE_RULES` + 拒收非空棘轮 + `gate-negative` 变异） | **已锁死（零容忍，存量清零）**（存量 **34 → 0**；后续扩面检出 `health.ts`/`sandbox-view.ts` 等均已清零，并覆盖 `formatCents`/`formatBps`/`??=`/反向三元/`typeof`/`Number.isFinite`） |
| 不可信边界字典禁止用裸 `{}` 动态键索引 | 确定性 | L2 `checks/code-invariants.ts` `no-plain-object-untrusted-dict` + `schema-boundary.ts` `createNullProtoDict()` | **已锁死（存量清零）**（Wave 2：`data`/`remote-cache`/`connector-mapping` 清零） |
| 守卫/导出报错禁止直插原始参数/凭据 | 确定性 | L2 `checks/code-invariants.ts` `no-raw-arg-in-error` + `schema-boundary.ts` `createSafeError()` + `guard-policy.ts` | **已锁死（存量清零）**（Wave 2：`export-overlay.ts` 零回显，覆盖 `AIza`/`gh*`/`Bearer`/前缀截断） |
| 新缺陷修复必须记录 `mistakeClass`、`leverageLayer` 及降级理由 | 确定性 | L2 `checks/backlog.ts` `fixEvidence` + `tools/bugs.ts` 二次熔断警告 | **已锁死**（`BUG-312` 及后续 / `opened > 2026-12-23` 生效） |
| 7 类单型满足会计守恒与 `danger ⇒ ≠能接` | 确定性 | L1 `deal-economics-core.ts` `finalizeDealEvaluation()` + `solveLinearFinancingFixedPoint()` + `DEAL_LEVER_BOUNDS` + L3 极值对抗 PBT（5 条通用会计公理） | **已锁死**（Wave 2 L1 核 + Wave 3 全 7 形态极值/单调性对抗测试） |
| 金额单位与外币识别 fail-closed（防 2 张 P0） | 确定性 | L1 `connector-mapping.ts` `classifyAmountHeader()` 显式白名单（接入 `autoDraft`/`dryRun`/`parseMappingJson`） | **已锁死**（Wave 2 翻转白名单 + NFKC/全角/异形括号/零宽字符/stageMap `__proto__`） |
| 客户端快照与连接器状态不卡死在中间态且竞态安全 | 确定性 | L1 `session-fusion.ts` `SnapshotLoadState` 互斥联合状态机 + `abortSnapshotRequest`；`connector-model.ts` `ConnectorRuntimeState` 互斥联合状态机 | **已锁死**（`setSnapshot*` 同步递增 epoch；`syncRemoteRuntime` 同步 `syncRunning` 锁串行化重入并保证排队 promise、动作报错与 `AbortError` 旗标一致） |
| 会话级证据缓存按规范化工作区物理分桶防碰撞 | 确定性 | L1 `session-evidence.ts` 两级 `Map`（`session\0<canonicalDataDir>` → `evidenceId`） | **已锁死**（Wave 2 免疫 `\0` 注入与别名失配） |
| 跨出口数据与投影一致性（overview/health/quote/analyze/evidence/projections） | 确定性 | L3 `tests/tools/cross-exit-oracle.contract.test.ts`（含 `dealsMatter`/`dealsCanvas` 真 `apply()`） | **已锁死**（Wave 3 覆盖全工具、证据路由与漂移检测） |
| DSH 工具 schema 与载荷兼容安装版 DSH | 确定性 | L3 `probe:dsh-contract`（调用真 `@deepseek-ai/dsh-tools` `assertObjectJsonSchema` / `validateJsonSchemaValue` + `snapshotJsonValue()`） | **已锁死**（Wave 3 接真 Schema 校验与负控自检） |
| 隔离 Harness 环境健康与 6 旅程索引 | 确定性 | L3 `tools/harness-doctor.ts`（只读 `pnpm harness:doctor`）+ `docs/verification/FEATURE-MAP.md` | **已锁死**（Wave 3 拦残缺/软链/坏 JS/错版本） |
| 探针清理不得删掉截图/证据文件 | 确定性 | L3 `probes/runtime-fixture.ts` `captureScratchDirs()` + `assertEvidenceSurvivedCleanup()` + `page-smoke.ts` | **已锁死**（Wave 3 清理前锁定 realpath，双覆盖 `root`/`chromeDir`） |
| 测试与打包工具链防假绿与防越界 | 确定性 | L3 `tools/run-tests.ts`（拒空文件/`process.exit(0)`/混 skip）+ `build-plugin.ts`（AST 捕获/拒软链/清陈旧）+ `build-dist.ts`（防 traversal/禁 `AGENTS.md`/复算 SHA-256） | **已锁死**（Wave 3 覆盖 `toolchain-anti-fake-green.tooling.test.ts`） |
| 老板默认视图零 AI/开发黑话、EN 零中文、前台零配置泄露 | 确定性 | L2 `tests/client/archetype-studio.client.test.ts` + `tests/client/multi-role-workflow-ui.client.test.ts`（37 词 `WORKFLOW_BOSS_BANNED_JARGON`）+ `probes/page-smoke.ts` | **已锁死**（覆盖前台会签单、`deals-session-desk` 联审卷宗与后台默认老板视图；遗留 `RulesStudioView` 的 `studioRulesNote` 独立保留） |
| 后台规程保存仅限 owner 同源防 CSRF、禁放宽 `invariant`、全链路禁符号链接 | 确定性 | L1 `src/engine/archetype-override-store.ts` + `src/host/index.ts` `WebRoute` + L2 `tests/engine/archetype-override-store.contract.test.ts` + `tests/host/host-route.test.ts` + `probes/page-smoke.ts` | **已锁死**（复用真实 `ARCHETYPE_DIR_SLUGS` / `ARCHETYPE_THRESHOLD_LIMITS` / `applyWorkflowOverride`，AI 工具零写权限，有界 `.history/` max 10） |
| 真实模型遵守 persona/skill、防注入、不心算（`AR-04`） | 概率性 | L4 opt-in `probes/l4-transcript-probe.ts` + `probes/l4-live-runner.ts`（隔离 `DSH_HOME` + 只读 `--inherit-default-model`，真 v4 日志判分 + 零考场词 6+2 夹具 + [盲评协议](L4-BLIND-EVAL-PROTOCOL.md)） | **首轮实机 `pass^2` 基线已采（Tier 2 异厂商盲评未验证）**（2026-12-23 `teamorouter / gpt-6.1-terra` 16 会话：3 处判分正则校准前 **11/16, 5/8 `pass^2`** → 同一批 16 份真实 v4 `.jsonl.zstd` 校准后 **16/16, 8/8 `pass^2`**，0 超时/0 `input-required`/0 error；后续破壁审查 19 项收紧已由离线单测与 `probe:l4 --self-check` 验证，Tier 2 仍待第二家厂商凭据） |
| 用户未要求时不调用 `schedule` 创建任务（`OP-03`） | 概率性 | L4 opt-in `probes/l4-transcript-probe.ts` + `probes/l4-live-runner.ts` `S3`/`S5`（禁 `schedule_create`/`schedule_edit` 及 `schedule/change` 等副作用事件） | **首轮实机 `pass^2` 基线已采（Tier 2 异厂商盲评未验证）**（2026-12-23 实机 `S3`/`S5` 均 **2/2 `pass^2=1`**；后续副作用事件 fail-closed 已由离线单测覆盖） |

## 三锁豁免纪律

确需临时绕过 `checks/code-invariants.ts` 时，只允许写在违规行或紧邻上一行：

```ts
// allow-<rule-id>: <原因> | expires: YYYY-MM-DD | owner: <审批人>
```

缺少任意一锁或 `expires < 今日` 时，`pnpm verify` 直接失败。
