# 本仓规则 ↔ 强制器对照表

> 铁律：凡是「强制执行手段」标为 `无（高危）` 的规则一旦再犯，**禁止再往文档/Prompt 里加粗提醒**，必须当场升维到 L1–L4。本表只列仍需强制器/验证器兜底的规则；已由 L1 架构彻底消灭的规则不再重复，见 `docs/design/ARCHITECTURE.md` 与代码。关联推进卡：[防逃逸 4.0](../../_backlog/_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md) · 否决的治理捷径与重启条件见 [负知识 Note](../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md) · EVOI 三轨制与 L0 对抗边界见 [validation-judgment.md](../../_backlog/methods/validation-design.md)。

| 规则（人话） | 所属轨道 | 当前强制执行手段 | 状态与后续动作 |
|---|---|---|---|
| 运行时零外部 npm 包；client 不引 Node 模块 | 确定性 | L2 `checks/lib/module-specifiers.ts`（TS AST） | **已锁死**（Wave 1 切 AST，终结 `BUG-087/145/223/305`） |
| 零循环依赖、禁 `src/` `export *` Barrel、单向分层、`client` 传递浏览器安全（含裸内建模块）、`tools/` 禁引 `probes/`、`packages/<pkg>/src/` 防越界、非测试代码禁引 `tests/`、深模块入口隔离（`deep-module-entrypoint-boundary`）、测试经公开入口（`deep-module-tests-through-entrypoints`）、深模块 `lib/` 单文件 ≤800 行（`ai-first-file-length-budget`） | 确定性 | L2 `checks/rules/module-boundaries.ts`（TS AST + 传递图遍历 + `isBuiltin` + 10 条 `gate-negative` 变异） | **已锁死**（零运行时依赖替代 `dependency-cruiser`；`type-only` 跨层仍放行但入环检；路径深度规则对任何新增 `lib/` 域零配置自动生效） |
| 已归档缺陷不得残留 `knownBug()` | 确定性 | L2 `checks/rules/test-architecture.ts`（TS AST） | **已锁死**（Wave 1 切 AST，终结 `BUG-221/304`） |
| 合同条款账命令与目标文件真实可执行 | 确定性 | L2 `checks/rules/contract-map.ts` + `checks/lib/shared-markdown.ts` | **已锁死**（Wave 1 补空子命令/环境变量前缀） |
| 禁止新增显式 `any` 掏空 TS `strict: true` | 确定性 | L2 `checks/rules/code-invariants.ts` `no-new-explicit-any`（全仓零容忍，原棘轮已于 2026-12-28 退役） | **已全仓清零锁死（0 容忍）**（`packages/` + `checks/` + `probes/` + `tools/` 全域 `any=0`；重新引入非空棘轮会被拒绝） |
| 生产代码禁止 `JSON.stringify` 判语义相等 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-json-stringify-equality` | **已锁死（零容忍）**（存量 **0**，防 `BUG-270`） |
| 引擎/宿主/工具文件读写禁止绕过 `safe-path.ts` containment（按参数级追踪） | 确定性 | L2 `checks/rules/code-invariants.ts` `no-raw-fs-without-containment`（零容忍 + branded `ConfinedPath`；追踪 `fsp`/`fs.promises` 命名空间、参数级校验与重赋值污点、`assertNonSymlinkDirSync`） | **已锁死（零容忍）**（存量 **0**，防 `realpathIfExists`/`confineRootDir` 误放行与旁路直调 `fs`） |
| 缺失金额/毛利/天数不得通过 `?? 0`、`Number(x ?? 0)`、`Math.max(0, x ?? 0)` 等静默强转 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-nullable-money-coercion`（零容忍 + `gate-negative` 变异） | **已锁死（零容忍）**（存量 **0**） |
| 不可信边界字典禁止用裸 `{}` 动态键索引 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-plain-object-untrusted-dict` + `schema-boundary.ts` `createNullProtoDict()`（零容忍 + 每作用域独立 plain-object 变量追踪） | **已锁死（零容忍）**（存量 **0**，覆盖 `{engine,host,tools}` 与 `companion-template/src`） |
| 守卫/导出报错与 Host 响应禁止直插原始参数/凭据 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-raw-arg-in-error` + `schema-boundary.ts` `createSafeError()` + `guard-policy.ts`（零容忍；扩展 `password`/`passwd`/`cookie`/`auth`/`bearer`/`pem`/`credential` 及 Host `jsonResponse`/`sendNodeJson`） | **已锁死（零容忍）**（存量 **0**，覆盖 `packages/*/src` 与 `tools/`） |
| 禁止 `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` 抑制类型检查 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-ts-suppression`（注释级扫描，零容忍） | **已锁死（零容忍）**（存量 **0**） |
| 禁止在 .ts JSDoc 注释中写 @param/@returns/@type/@typedef {type} 影子类型 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-jsdoc-type-tags`（JSDoc AST 注释扫描，零容忍） | **已锁死（零容忍）**（存量 **0**，防注释与 TS 签名脱节撒谎） |
| 源码/工具/探针注释中的 BUG-NNN 外键必须指向真实缺陷卡 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-dangling-bug-ref`（AST 注释扫描 + `_backlog` 核对，零容忍） | **已锁死（零容忍）**（存量 **0**，护外键真有效、防编造/拼错编号） |
| 禁止 `as unknown as`、`as never` 及链式双重断言 `as A as B` 绕过类型系统 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-double-cast-unknown`（零容忍 + `gate-negative` 变异） | **已锁死（零容忍）**（存量 **0**） |
| 禁止浮点金额/基点乘法与非 BigInt 除法运算 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-float-money-math`（零容忍；覆盖非 BigInt `/` 及 `Math.round`/`floor`/`ceil`/`trunc` 金额除法 + `gate-negative` 变异） | **已锁死（零容忍）**（存量 **0**） |
| 客户端禁止裸听 `Escape` 按键绕过弹窗栈 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-raw-escape-keydown`（零容忍，统一走 `registerStackedDialog`） | **已锁死（零容忍）**（存量 **0**） |
| 禁止虚构 DSH 客户端 API（`setExpanded`/`sidebarRight.expanded`/`initializeDefault().value`/boolean `sidebarRight.openTab` `replaceTab`/`openResource` 双传冲突项） | 确定性 | L2 `checks/rules/client-contracts.ts` `no-phantom-dsh-client-api` + L3 `probe:dsh-contract`（真 `ISidebarRight` 核对） | **已锁死（零容忍）** |
| 禁止假暗色选择器 `[data-theme="dark"]` 与人工注入 `data-theme`（强制真 `body[data-ds-dark-theme]`） | 确定性 | L2 `checks/rules/client-contracts.ts` `no-fake-dark-theme-selector` | **已锁死（零容忍）** |
| 禁止在 `:root` 下冻结 `--dbt-*` 自定义属性（必须挂 `body` 同步真暗色） | 确定性 | L2 `checks/rules/client-contracts.ts` `no-root-dbt-token-freeze` | **已锁死（零容忍）** |
| `src/client/*.ts` 的字面量 `dbt-*` 类名必须均在 `styles.ts` 定义 | 确定性 | L2 `checks/rules/client-contracts.ts` `no-undefined-dbt-class` | **已锁死（零容忍）** |
| 禁止在 `copyTextWithFeedback` 之外直调 `clipboard.writeText` | 确定性 | L2 `checks/rules/client-contracts.ts` `no-raw-clipboard-write` | **已锁死（零容忍）** |
| Enter 提交回调必须经 `isImeEnter` / `isComposing` 守卫（防中文输入法误提交） | 确定性 | L2 `checks/rules/client-contracts.ts` `no-unguarded-enter-submit` | **已锁死（零容忍）** |
| standalone 品牌槽位、`document.title`、favicon 与启动 `layout.selectPanel()` 必须受 standalone 守卫约束 | 确定性 | L2 `checks/rules/client-contracts.ts` `no-unscoped-standalone-brand` | **已锁死（零容忍）** |
| 禁止在非 locale 客户端文件中用中文正则/中文结论字面量做反查翻译 | 确定性 | L2 `checks/rules/client-contracts.ts` `no-client-chinese-reverse-translator` | **已锁死（零容忍）**（引擎统一输出 `src/engine/i18n-codes.ts` 结构化编码） |
| 客户端引用的全部 `--dsw-*` 令牌、注册 slot 与 `ISidebarRight` 方法必须真实存在于安装版 DSH | 确定性 | L3 `probe:dsh-contract`（直读安装版 `design-platform.css`、`SlotMap` 与 `ISidebarRight`） | **已锁死** |
| 真实浏览器 7 条物理不变量（滚动、视口/裁切、亮暗双主题 WCAG AA `>=4.5:1`、空 SVG、横向溢出/移动层叠、零异常、`reload` 与 `shared` 隔离） | 确定性 | L3 第 5 支柱 `probe:invariants`（[interaction-invariants.ts](../../probes/browser/interaction-invariants.ts)，纳入 `pnpm check:runtime`） | **已锁死**（9 类表面含 5 个右栏子表面 × 4 视口 × 真亮暗双主题，零 `sleep()`） |
| Host 与 Tools 禁止空 `catch`/`.catch(() => {})` 静默吞错；Engine 与 Client 禁止无说明空 `catch {}` | 确定性 | L2 `checks/rules/code-invariants.ts` `no-silent-catch-in-host-tools`（零容忍） | **已锁死（零容忍）**（存量 **0**） |
| 探针禁止丢弃 `waitFor*/withDeadline(...).catch(...)` 返回值 | 确定性 | L2 `checks/rules/code-invariants.ts` `no-discarded-wait-for-selector`（零容忍，拒棘轮） | **已锁死（零容忍）**（存量 **0**，防 `BUG-518`） |
| 探针禁止裸 `sleep()` / `timers/promises` / 延时 Promise | 确定性 | L2 `checks/rules/test-architecture.ts` `no-raw-sleep-in-probes`（指路 `probes/shared/wait-for.ts`） | **已锁死**（全 `probes/` 除 `wait-for.ts` 清零） |
| 测试/工具/探针不得硬编码开发者 home 绝对路径 | 确定性 | L2 `checks/rules/private-paths.ts`（TS 源扫描） | **已锁死**（`resolveInstalledDshPackageDir()`） |
| 真实经营数据表不得进提交 | 确定性 | L2 `checks/rules/hygiene.ts` tracked CSV/XLSX 检查（仅 `deals-workspace/` 合成夹具放行）+ 人工评审 | **已锁死形态**（文件类型/路径；内容与脱敏仍人审） |
| `mistakeClass` 闭集收敛；新缺陷记录 `leverageLayer` 及降级理由；复发须证伪前提并 L1/L2 重切 | 确定性 | L2 `checks/rules/backlog.ts` + `checks/rules/mistake-classes.json`（24 canonical + 135 legacyAliases）+ `verifyRecurrence`（活跃区+归档区全扫描；接受 `L1\|L2`，拒绝 `L3–L5`；`opened >= 2026-12-28` 复发卡强制校验存在的仓库内相对路径 `structuralGuard`） | **已锁死**（`effectiveFrom: 2026-12-26` 后新/活跃卡强制 canonical；历史归档兼容） |
| `archetypes/**` 与 `presets/deals/skills/**/SKILL.md` 及模型可见工具常量禁考场词 | 确定性 | L2 `checks/rules/archetypes.ts` + `checks/rules/bundle.ts` `checkModelVisibleToolConstants`（复用 `assertNoExamWords`；覆盖 `tooling.ts` `readTool` 及嵌套参数描述、`host/index.ts`、`src/engine/workflow/lib/role-prompt.ts`、`src/engine/deal-clause-text.ts`、`render.ts`，支持数组 `.join()` 并在目标常量缺失/重命名时响亮报错） | **已锁死**（`host-economics-judge`/`*-judge-*`/`裁判` 已清场为 `verdict`/`核验`） |
| 跨出口数据与投影一致性（overview/health/quote/analyze/evidence/projections） | 确定性 | L3 `tests/tools/cross-exit-oracle.contract.test.ts`（含 `dealsMatter`/`dealsCanvas` 真 `apply()`） | **已锁死** |
| DSH 工具 schema、20 例差分矩阵、`client.inject`、`harness.patch.yml` 键面与载荷兼容安装版 DSH | 确定性 | L3 `probe:dsh-contract`（调用真 `@deepseek-ai/dsh-tools` `assertObjectJsonSchema` / `validateJsonSchemaValue` + `snapshotJsonValue()` + 20 例差分校验 + `tools/harness/harness.patch.yml` 4 项覆写与安装版 DSH `cordis.patch.yml` 一致性核对） | **已锁死** |
| 隔离 Harness 环境健康与 7 旅程索引 | 确定性 | L3 `tools/harness/doctor.ts`（只读 `pnpm harness:doctor`）+ `docs/verification/FEATURE-MAP.md` | **已锁死** |
| 探针清理不得删掉截图/证据文件 | 确定性 | L3 `probes/shared/runtime-fixture.ts` `captureScratchDirs()` + `assertEvidenceSurvivedCleanup()` + `safeRemoveScratch()` | **已锁死** |
| 测试与打包工具链防假绿与防越界 | 确定性 | L3 `tools/test/run-tests.ts` + `build-plugin.ts`（TS AST `rewriteRequires`）+ `build-dist.ts` + `dist-smoke.ts`（含伴生模板 pack/install） | **已锁死** |
| 老板默认视图零 AI/开发黑话、EN 零中文、前台零配置泄露 | 确定性 | L2 `tests/client/archetype-studio.client.test.ts` + `tests/client/multi-role-workflow-ui.client.test.ts`（37 词 `WORKFLOW_BOSS_BANNED_JARGON`）+ `probes/browser/page-smoke.ts` | **已锁死**（`studioRulesNote` 已同步去黑话，不再保留例外） |
| 真实模型遵守 persona/skill、防注入、不心算（`AR-04`） | 概率性 | 模型行为评测（`behavior-eval`）opt-in `probes/behavior-eval/transcript-cli.ts` + `live-runner.ts` + `compare-cli.ts`（18 场景、5 条具名能力切片、`S7` 接真引擎、`U1`/`U2` 无关负控、多轮 `turns[]`、real `compare-cli --live` 缺凭据以退出码 `2` 诚实退出）+ `tools/governance/behavior-eval-evidence.ts`（`--ingest-failures` 脱敏回流）+ L2 `checks/rules/behavior-eval-evidence.ts`（四态 `verified\|partial\|failed\|unverified`、`rerunCommand`、移除 14 天 `expires` 机械续期、协议文档同步门） | **当前触发面 `unverified`**（无实时双厂商模型凭据；四态记录与 `rerunCommand` 见 `docs/verification/behavior-eval-current.json`） |
| 用户未要求时不调用 `schedule` 创建任务（`OP-03`） | 概率性 | 模型行为评测（`behavior-eval`）opt-in `S3`/`S5`（禁 `schedule_*` 及副作用事件）+ L2 `checks/rules/behavior-eval-evidence.ts` | **当前触发面 `unverified`**（无凭据；见 `docs/verification/behavior-eval-current.json`） |

## 三锁豁免纪律

确需临时绕过 `checks/rules/code-invariants.ts` 时，只允许写在违规行或紧邻上一行：

```ts
// allow-<rule-id>: <原因> | expires: YYYY-MM-DD | owner: <审批人>
```

缺少任意一锁或 `expires < 今日` 时，`pnpm verify` 直接失败。
