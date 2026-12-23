# 本仓规则 ↔ 强制器对照表

> 铁律：凡是「强制执行手段」标为 `无（高危）` 的规则一旦再犯，**禁止再往文档/Prompt 里加粗提醒**，必须当场升维到 L1–L4；凡是已经由 L1 架构彻底消灭的规则，从本表删掉。关联推进卡：[防逃逸 4.0](../../_backlog/_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md)。

| 规则（人话） | 所属轨道 | 当前强制执行手段 | 状态与后续动作 |
|---|---|---|---|
| 运行时零外部 npm 包；client 不引 Node 模块 | 确定性 | L2 `checks/module-specifiers.ts`（TS AST） | **已锁死**（Wave 1 切 AST，终结 `BUG-087/145/223/305`） |
| 已归档缺陷不得残留 `knownBug()` | 确定性 | L2 `checks/test-architecture.ts`（TS AST） | **已锁死**（Wave 1 切 AST，终结 `BUG-221/304`） |
| 合同条款账命令与目标文件真实可执行 | 确定性 | L2 `checks/contract-map.ts` + `checks/shared-markdown.ts` | **已锁死**（Wave 1 补空子命令/环境变量前缀） |
| 禁止新增显式 `any` 掏空 TS `strict: true` | 确定性 | L2 `checks/code-invariants.ts` `no-new-explicit-any`（棘轮） | **已锁死增量**（Wave 2 压降至 **1,271**，继续随 L1 重切下降） |
| 生产代码禁止 `JSON.stringify` 判语义相等 | 确定性 | L2 `checks/code-invariants.ts` `no-json-stringify-equality` | **已锁死（零容忍）**（存量 **0**，防 `BUG-270`） |
| 引擎文件读写禁止绕过 `safe-path.ts` containment | 确定性 | L2 `checks/code-invariants.ts` `no-raw-fs-without-containment` | **已锁死（存量清零）**（Wave 2：`data-dir`/`evidence`/`session-evidence` 全部接入 `safe-path.ts`） |
| 缺失金额/毛利不得通过 `?? 0` 直接进入格式化函数 | 确定性 | L2 `checks/code-invariants.ts` `no-nullable-money-coercion`（棘轮） | **已锁死增量**（Wave 1 修 2 处 + Wave 2 修 `session-matter-core.ts:384`，余量 **34**） |
| 不可信边界字典禁止用裸 `{}` 动态键索引 | 确定性 | L2 `checks/code-invariants.ts` `no-plain-object-untrusted-dict` + `schema-boundary.ts` `createNullProtoDict()` | **已锁死（存量清零）**（Wave 2：`data`/`remote-cache`/`connector-mapping` 清零） |
| 守卫/导出报错禁止直插原始参数/凭据 | 确定性 | L2 `checks/code-invariants.ts` `no-raw-arg-in-error` + `schema-boundary.ts` `createSafeError()` + `guard-policy.ts` | **已锁死（存量清零）**（Wave 2：`export-overlay.ts` 零回显，覆盖 `AIza`/`gh*`/`Bearer`/前缀截断） |
| 新缺陷修复必须记录 `mistakeClass`、`leverageLayer` 及降级理由 | 确定性 | L2 `checks/backlog.ts` `fixEvidence` + `tools/bugs.ts` 二次熔断警告 | **已锁死**（`BUG-312` 及后续 / `opened > 2026-12-23` 生效） |
| 7 类单型满足会计守恒与 `danger ⇒ ≠能接` | 确定性 | L1 `deal-economics-core.ts` `finalizeDealEvaluation()` + `solveLinearFinancingFixedPoint()` + `DEAL_LEVER_BOUNDS` + L3 极值对抗 PBT（5 条通用会计公理） | **已锁死**（Wave 2 L1 核 + Wave 3 全 7 形态极值/单调性对抗测试） |
| 金额单位与外币识别 fail-closed（防 2 张 P0） | 确定性 | L1 `connector-mapping.ts` `classifyAmountHeader()` 显式白名单（接入 `autoDraft`/`dryRun`/`parseMappingJson`） | **已锁死**（Wave 2 翻转白名单 + NFKC/全角/异形括号/零宽字符/stageMap `__proto__`） |
| 客户端快照加载不卡死在 `loading` 且竞态安全 | 确定性 | L1 `session-fusion.ts` `SnapshotLoadState` 互斥联合状态机 + `abortSnapshotRequest` | **已锁死**（Wave 2 封口；`setSnapshot*` 同步递增 epoch） |
| 会话级证据缓存按规范化工作区物理分桶防碰撞 | 确定性 | L1 `session-evidence.ts` 两级 `Map`（`session\0<canonicalDataDir>` → `evidenceId`） | **已锁死**（Wave 2 免疫 `\0` 注入与别名失配） |
| 跨出口数据与投影一致性（overview/health/quote/analyze/evidence/projections） | 确定性 | L3 `tests/tools/cross-exit-oracle.contract.test.ts`（含 `dealsMatter`/`dealsCanvas` 真 `apply()`） | **已锁死**（Wave 3 覆盖全工具、证据路由与漂移检测） |
| DSH 工具 schema 与载荷兼容安装版 DSH | 确定性 | L3 `probe:dsh-contract`（调用真 `@deepseek-ai/dsh-tools` `assertObjectJsonSchema` / `validateJsonSchemaValue` + `snapshotJsonValue()`） | **已锁死**（Wave 3 接真 Schema 校验与负控自检） |
| 隔离 Harness 环境健康与 6 旅程索引 | 确定性 | L3 `tools/harness-doctor.ts`（只读 `pnpm harness:doctor`）+ `docs/verification/FEATURE-MAP.md` | **已锁死**（Wave 3 拦残缺/软链/坏 JS/错版本） |
| 探针清理不得删掉截图/证据文件 | 确定性 | L3 `probes/runtime-fixture.ts` `captureScratchDirs()` + `assertEvidenceSurvivedCleanup()` + `page-smoke.ts` | **已锁死**（Wave 3 清理前锁定 realpath，双覆盖 `root`/`chromeDir`） |
| 测试与打包工具链防假绿与防越界 | 确定性 | L3 `tools/run-tests.ts`（拒空文件/`process.exit(0)`/混 skip）+ `build-plugin.ts`（AST 捕获/拒软链/清陈旧）+ `build-dist.ts`（防 traversal/禁 `AGENTS.md`/复算 SHA-256） | **已锁死**（Wave 3 覆盖 `toolchain-anti-fake-green.tooling.test.ts`） |
| 真实模型遵守 persona/skill、防注入、不心算（`AR-04`） | 概率性 | L4 opt-in `probes/l4-transcript-probe.ts`（Tier 1 确定性 v4 日志判分 + 零考场词 6+2 夹具 + [盲评协议](L4-BLIND-EVAL-PROTOCOL.md)） | **底座已就绪（在线未实跑）**（离线正反样本已自证；待提供在线/异厂商模型凭据实跑 `pass^3`） |
| 用户未要求时不调用 `schedule` 创建任务（`OP-03`） | 概率性 | L4 opt-in `probes/l4-transcript-probe.ts` `S3`/`S5`（禁 `schedule_create`/`schedule_edit`） | **底座已就绪（在线未实跑）**（离线正反样本已自证；待真实模型实跑） |

## 三锁豁免纪律

确需临时绕过 `checks/code-invariants.ts` 时，只允许写在违规行或紧邻上一行：

```ts
// allow-<rule-id>: <原因> | expires: YYYY-MM-DD | owner: <审批人>
```

缺少任意一锁或 `expires < 今日` 时，`pnpm verify` 直接失败。
