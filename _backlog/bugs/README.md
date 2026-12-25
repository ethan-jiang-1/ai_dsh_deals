# bugs/ · 活跃缺陷卡

> 一文件一张卡：`BUG-<NNN>-<slug>.md`。修完 `git mv` 到 [`../_archived/fixed_bugs/`](../_archived/fixed_bugs/README.md)，文件名不变、内容不重写。调查过、修复未确认的缺陷 `git mv` 到 [`../_archived/suspended_bugs/`](../_archived/suspended_bugs/README.md)。
> 归档是移动不是复制：`git mv` 后跑 `pnpm bug:index`，活跃表不再列这张卡；它只出现在归档索引。活跃区不保留副本、摘要行或第二个索引条目；`pnpm backlog:verify` 会拒绝活跃索引链接到归档卡。
> 编号规则与取号：新号 = 盘上活跃与归档 BUG 卡的最大号 + 1，直接运行 `pnpm backlog:next-bug-id`。
> 规矩手册 = [`../README.md`](../README.md)；本区子树指令 = [`../AGENTS.md`](../AGENTS.md)；方法 = [`../methods/bug-to-fix.md`](../methods/bug-to-fix.md)。

## 来源分类

每张卡的 frontmatter `source` 是来源的机器可读正本；`## 抓法` 写具体怎么抓到。每张卡只记一个主要来源，同一缺陷如由多个手段复现，在「抓法」里补充。

| `source` | 来源 | 定义 | 本批数量 |
|---|---|---|---|
| runtime | 运行态报障 | 用户或运行中的页面/服务直接报告、或在真实使用状态中暴露 | 0 |
| e2e | 端到端测试 | 隔离 harness + 真实浏览器/探针/CDP，在真实页面状态上操作并观察 | 0 |
| contract | 合同定向探索 | 先读合同/源码，再针对边界输入直接调用引擎、工具或 route resource 的临时脚本 | 96 |
| audit | 验收/流程审计 | 对照已归档卡的验收标准、现行文档和生成物，发现声明与实现不一致 | 6 |
| toolchain | 工具链自测 | 对 harness、build-dist、打包等开发工具做隔离自测 | 4 |
| gate | 既有门禁 | 被现有 `pnpm test`/`verify`/`gate-negative`/probe 当场拦住 | 5 |

说明：第四轮（2026-12-23）基线 `pnpm test` 545/545、`pnpm typecheck`、`pnpm verify`、`pnpm gate:negative` 全绿；67 张卡（2 P0 + 65 P1，BUG-245–311）来自消化 `RE-51` / `RE-31` 后的 7 条只读探索 lane（内部核算 PBT/守恒/蜕变、跨报告与风险差分、DSH 工具契约/守卫 ParseGap/有损投影、DSH 组件接缝、Client 状态机与滑块重算漂移、解析器/连接器四向差分 Fuzz、工具链/隔离/Overlay/门禁元变异探针）。同日按 6 批零冲突类级方案完成红→绿修复、永久守卫、独立 diff 审阅与 `check:full` 实跑，已全部原子归档至 `fixed_bugs/`（活跃 0）。

## 建卡工具

`pnpm bug:new --title "<标题>" --severity P0|P1|P2 --source <runtime|e2e|contract|audit|toolchain|gate> --how "<怎么抓到>" (--symptom "<症状>" | --body-file <正文.md>) [--slug <slug>]`
会分配编号、写入 frontmatter（含 `source`）、把正文放在 `## 抓法` 后、更新下方索引与来源计数。`--repro-file` 与 `tests/repro/` 已于 2026-12-22 退役：确定性缺陷直接在所属正式测试文件中用 `knownBug('BUG-NNN', ...)`（[tests/helpers/xfail.ts](../../tests/helpers/xfail.ts)），跨边界缺陷在卡内 `## 复现` 写参数化探针命令。修好或挂起后用 `pnpm bug:archive <BUG-ID> [--to fixed|suspended] [--reason ...]` 原子归档（校验无残留 `knownBug()` 并同步双索引）。`pnpm bug:index` 重建索引/计数；`pnpm bug:stats [--all] [--json]` 按来源、严重级、状态汇总并输出 `reproHealth` 水位。来源字段由 `checks/backlog.ts` 校验，模板见下。

## 去向与 Agent Note

进入 `修复落地` 前必须填写 `去向：none` 或 `去向：implemented — [Agent Note](...)`。Notes 资格按 DSH 原生纪律与 [notes/README.md](../../notes/README.md#什么时候写)：只在修复留下**代码、测试和现行文档解释不了的持久决定理由**（技术、界面或交互规则）时才写/改 `notes/implemented/bug-fix/...`；机械性、局部性或仅局部 UI 呈现/交互调整默认 `none`，不要按严重级或改动大小判断。写前按 [notes/AGENTS.md](../../notes/AGENTS.md) 查重/取代；已有 owner Note 就更新，不建重复；不要把 Note 改成相反决定，每篇新 Note 都做 supersession check。

## 活跃列表

<!-- bug-index:start -->
| 编号 | 严重级 | 来源 | 标题 | 状态 |
|---|---|---|---|---|
| [BUG-312](BUG-312-workflow-evidence-trim-exit-gate-cache-miss.md) | P1 | contract | 工作流证据摘录带首尾空白：预检 trim 通过但 Exit Gate 缓存未命中，正确结论被降为不能接 | 排查中 |
| [BUG-313](BUG-313-workflow-validator-malformed-depends-on-throws.md) | P1 | contract | validateMultiRoleWorkflowSpec 缺失/非数组 dependsOn 或非对象 step 直接抛 TypeError，拿不到结构化 ValidationIssue | 排查中 |
| [BUG-314](BUG-314-dsh-subset-schema-validator-false-accept.md) | P1 | contract | assertDshSubsetObjectSchema 放行 11 类真实 DSH assertObjectJsonSchema 会拒的 workflow outputSchema（关键字错位/enum/const/annotation） | 排查中 |
| [BUG-315](BUG-315-evaluation-accounting-conservation-empty-arrays-bypass.md) | P1 | contract | assertValidEvaluationResult 在 rev=0 且 breakdown/cashflow 为空时放过伪造净利，4/4 会计守恒与 accounting-conserved 假通过 | 排查中 |
| [BUG-316](BUG-316-aggregate-audit-verdict-skipped-degrade-fail-open.md) | P1 | contract | aggregate-audit-verdict 对 skipped/pending/无回执/entry degrade 返回「能接」（汇总算子 fail-open） | 排查中 |
| [BUG-317](BUG-317-override-history-snapshot-64k-lockout.md) | P1 | contract | 历史快照沿用 64 KiB 单文件上限：一次合法大保存后下一次保存/重置 500，只有 undo 能解锁 | 排查中 |
| [BUG-318](BUG-318-override-check-partial-merge-wipes-sibling-fields.md) | P1 | contract | checkOverrides 部分字段保存整条覆盖 prior，擦掉同一 check 未编辑的 severity（手术式合并漏洞） | 排查中 |
| [BUG-319](BUG-319-workflow-override-layer-precedence-inverted.md) | P1 | contract | Layer 1 workflowOverrides 在 Layer 2 之后才应用，合并优先级被反转（L2 后层不赢） | 排查中 |
| [BUG-320](BUG-320-layer2-workflow-id-invalid-dsh-skill-name.md) | P1 | contract | Layer 2 workflow id 允许大写/点/下划线，成为 DSH 非法 skill 名并让整个 deals-archetypes skill 目录 reject | 排查中 |
| [BUG-321](BUG-321-wf-check-invalid-workflow-silent-green.md) | P1 | gate | wf:check 对非法 v2 workflow 假绿：坏 spec 被 loader 静默丢弃，exit 0 且无警告 | 排查中 |
| [BUG-322](BUG-322-studio-composite-preview-missing-child-overlays.md) | P1 | contract | 规程工作室 composite 对照试算漏传 blueprintById，忽略子单型 Layer 1 定制（预览≠落地） | 排查中 |
| [BUG-323](BUG-323-shared-mode-archetype-studio-unreachable.md) | P1 | contract | shared 模式整个 ArchetypeHubView 不可达：默认 shellMode 下 6+1 规程工作室无入口，只读分支成死代码 | 排查中 |
| [BUG-324](BUG-324-studio-save-inflight-edit-loss-concurrent-save.md) | P1 | contract | 规程工作室保存 in-flight 仍可编辑，响应回来静默清掉新草稿且编辑把 busy 清 false 允许并发保存 | 排查中 |
| [BUG-325](BUG-325-post-adjuster-financing-fixed-point-undercharge.md) | P1 | contract | costAdjusters 把 time-material/recurring-saas 拖成亏损后 financing 仍按加减项前求解，peak 涨而融资成本不涨 | 排查中 |
| [BUG-326](BUG-326-fixed-delivery-bare-clause-id-cross-exit-mismatch.md) | P1 | contract | fixed-delivery 裸内置 clause id：deals_analyze_deal 与 deals_quote 结论相反、逐条条款重复追加 | 排查中 |
| [BUG-327](BUG-327-override-export-custom-clause-drops-enabled.md) | P2 | contract | buildArchetypeOverrideFiles 导出 customClauses 丢 enabled，导出再读回把已停用条款变启用 | 排查中 |
| [BUG-328](BUG-328-dsh-subset-value-validator-boundary-drift.md) | P2 | contract | validateDshSubsetValue 与真实 DSH 值校验不一致：integer 拒 1e20 却接受 -0 | 排查中 |
| [BUG-329](BUG-329-entry-clarify-empty-questions-still-dispatches.md) | P1 | contract | 非 required-fields 入口 check 用 clarify 时 clarifyQuestions 为空，runner 仍照常派生子角色 | 排查中 |
| [BUG-330](BUG-330-accounting-conserved-self-expected-archetype.md) | P1 | contract | accounting-conserved 用 evaluation 自报 archetypeId 当 expected，单型错配/缺失时仍 pass | 排查中 |
| [BUG-331](BUG-331-dryrun-estimated-llm-calls-after-block.md) | P2 | contract | dryRunMultiRoleWorkflow 不在首个 clarify/block 波次停，estimatedLlmCalls 仍报 2 而真实 runner 0 次派生 | 排查中 |
| [BUG-332](BUG-332-workflow-evidence-chip-session-store-missing-id.md) | P1 | contract | workflow 证据 rememberSessionEvidence 缺 evidenceId 成空操作，证据芯片打开原文必 404 | 排查中 |
| [BUG-333](BUG-333-workflow-max-retries-per-step-never-read.md) | P2 | contract | workflow.limits.maxRetriesPerStep 从未被 runner 读取：声明 0 次重试仍会重试 | 排查中 |
| [BUG-334](BUG-334-max-total-agents-retry-doubles-budget.md) | P2 | contract | limits.maxTotalAgents 只数声明 step 不数实际 activation，重试让总 agent 数超上限 | 排查中 |
| [BUG-335](BUG-335-workflow-retry-discarded-evidence-chips-fill-limit.md) | P2 | contract | 重试被丢弃轮的 evidenceChips 占满 12 上限，最终通过轮的 verified 证据被挤掉 | 排查中 |
| [BUG-336](BUG-336-empty-evidence-scopes-fail-open.md) | P2 | contract | allowedEvidenceScopes: [] 验证通过且三处等价无限制，空白名单变成全 dataDir 可读 | 排查中 |
| [BUG-337](BUG-337-source-scan-400-truncation-required-sources-false-negative.md) | P2 | contract | listWorkspaceSourceFiles 400 文件/深度 4 截断无提示，required-sources 对存在的文件报未找到 | 排查中 |
| [BUG-338](BUG-338-capacity-zero-ignored-activation-limit-degraded.md) | P2 | contract | capacityOf 返回 avail=0 被 if(avail>=1) 忽略，仍按并发 spawn 触发 ACTIVATION_LIMIT_REACHED | 排查中 |
| [BUG-339](BUG-339-audit-meta-max-roles-drops-host-judge.md) | P2 | contract | buildWorkflowAuditMeta MAX_META_ROLES=6 截 steps：合法 7 步 workflow 丢掉最后 host judge 判断关 | 排查中 |
| [BUG-340](BUG-340-workspace-filename-newline-prompt-injection.md) | P2 | contract | 工作区文件名含换行可逃逸 buildRoleTaskPrompt 的可读文件清单，注入顶层指令 | 排查中 |
| [BUG-341](BUG-341-workflow-override-extra-checks-whitelist-schema-drift.md) | P2 | contract | studio 接受 workflow 级 extraEntryChecks/extraExitChecks 并写盘却不生效；schema 允许的 step 级 extras 反被拒 | 排查中 |
| [BUG-342](BUG-342-check-overrides-invalid-types-persisted.md) | P2 | contract | checkOverrides.enabled/severity 无类型枚举校验：enabled:"false"、severity:"banana" 被持久化却不生效 | 排查中 |
| [BUG-343](BUG-343-prior-workflow-override-enabled-false-revalidation-gap.md) | P2 | contract | 手写 enabled:false 的 workflowOverrides 经 prior 原样保留，studio 后续保存再落盘也不被拒 | 排查中 |
| [BUG-344](BUG-344-override-route-content-type-origin-scheme-loose.md) | P2 | contract | Host 保存路由 content-type 子串匹配且 Origin 只比 host 不比 scheme，防线信号宽松 | 排查中 |
| [BUG-345](BUG-345-registry-digest-misses-workflow-content.md) | P2 | contract | getSignatureDigest 只哈希 workflow 的 6 个字段，steps/门禁/正文改动不改变 ledgerSignature | 排查中 |
| [BUG-346](BUG-346-role-summary-512-bytes-json-escape-inflation.md) | P2 | contract | roleSummaryByStepId ≤512B 可击穿：lone surrogate 583B、NUL 1693B（JSON 转义膨胀） | 排查中 |
| [BUG-347](BUG-347-skill-provider-rules-json-watch-missing.md) | P2 | contract | 规则.json 变更不触发 archetype skill provider invalidate，watcher 只 watch 定制叠加/archetypes | 排查中 |
| [BUG-348](BUG-348-role-summary-technical-identifiers-leak.md) | P2 | contract | roleSummaryByStepId 仍有 12/13 条技术标识残留（milestonePa、warrantyBoundaryClear 等），老板白话不成立 | 排查中 |
| [BUG-349](BUG-349-wf-explain-companion-replay-command-missing-flag.md) | P2 | toolchain | wf:explain --companion 打印的复跑命令不带 --companion，照抄即 Unknown v2 workflow | 排查中 |
| [BUG-350](BUG-350-workflow-schema-version-fallthrough-bypass.md) | P2 | gate | 改 schemaVersion 2.0.0→2.0.1 或删除即绕过全部 v2 校验，workflow 静默降级 v1（steps=[]） | 排查中 |
| [BUG-351](BUG-351-verification-doc-counts-drift-49-1122.md) | P2 | audit | 文档数字漂移：FEATURE-MAP 写 gate-negative 34 实际 49；RULE-ENFORCER-MAP 写 any 1,123 实际 1,122 | 排查中 |
| [BUG-352](BUG-352-wf-explain-companion-override-directory-stale.md) | P2 | toolchain | Layer 2 同 id 覆写 workflow 后 wf:explain 的 Directory/可改文件仍指向 Layer 0 base | 排查中 |
| [BUG-353](BUG-353-wf-check-unknown-flag-silent-success.md) | P2 | toolchain | wf:check 未知 flag / --companion 缺值静默成功：--compnion 当 dataDir 仍 exit 0 | 排查中 |
| [BUG-354](BUG-354-l4-comparison-log-arguments-json-string-parsed-as-object.md) | P2 | toolchain | L4 对比探针把 v4 tool/call arguments JSON 字符串当对象读，firstTurnArchetypeHit 恒 false | 排查中 |
| [BUG-355](BUG-355-readonly-boundary-docs-stale-after-charter-save.md) | P2 | audit | 多处现行文档仍称只读/唯一写动作是 deals_snapshot，未同步 V7.2 的 owner-only 规程保存写通道 | 排查中 |
| [BUG-356](BUG-356-programmatic-layer2-v2-workflow-skips-validation.md) | P2 | contract | 编程式 Layer 2 v2 workflow 注册跳过 validateMultiRoleWorkflowSpec 且不重建 v2Summary，带环也被接受 | 排查中 |
| [BUG-357](BUG-357-kernel-only-layer2-origin-builtin.md) | P2 | contract | 只注册自定义 kernel 的 Layer 2：kernel 生效但 origin=builtin、customized=false，/deal 仍称标准口径 | 排查中 |
| [BUG-358](BUG-358-symlink-slug-override-history-projection-disagrees.md) | P2 | contract | 软链 slug 目录被 loader 拒但 projection overrideHistory.hasOverrides=true、store 报 false（UI 撤销必失败） | 排查中 |
| [BUG-359](BUG-359-blueprint-loader-swallows-rules-warning.md) | P2 | contract | loadArchetypeBlueprints 吞掉 loadRules 的坏 JSON warning，overlayStatus=none 静默回退默认值 | 排查中 |
| [BUG-360](BUG-360-toolview-start-started-at-nonexistent-dsh-field.md) | P1 | contract | phase:start 关卡骨架读 DSH 不存在的 block.startedAt，startedAt 恒 null 所有 step 永不点亮 | 排查中 |
| [BUG-361](BUG-361-amount-header-foreign-currency-alias-still-cny.md) | P1 | contract | classifyAmountHeader 仍把澳大利亚元/加拿大元/美圆/日圆/韩圆/英磅当人民币：unit=yuan 静默错金额 | 排查中 |
| [BUG-362](BUG-362-archetype-walkthrough-tab-label-stale.md) | P2 | audit | 走查清单/ARCHITECTURE 的 Tab 名仍写 6+1 生意类型/业务规则口径，实际 locale 是「生意模型与口径」 | 排查中 |
| [BUG-363](BUG-363-quote-rules-source-global-overlay-warning-attribution.md) | P2 | contract | runQuotes 的 rulesSource 仍用全局 overlayStatus 提 warning，trade-epc 的坏 JSON 告警串到 fixed-delivery | 排查中 |
| [BUG-364](BUG-364-inspect-opens-trajectory-not-deals-session-desk.md) | P1 | contract | 「展开联审卷宗 →」props.inspect() 实际打开内置 trajectory 而非 deals-session-desk（DSH view 注册顺序抢占） | 排查中 |
| [BUG-365](BUG-365-moq-sweep-ignores-custom-thresholds.md) | P1 | contract | 05 MOQ 4 档扫盘表对定制阈值无感：floor 改 9000 仍按样例自带 1500/2400 显示同一结果 | 排查中 |
| [BUG-366](BUG-366-en-studio-dynamic-banner-server-chinese-message.md) | P2 | contract | EN 模式动态横幅走服务端中文 message：undo 成功/失败与 save 失败横幅破 EN 零中文 | 排查中 |
| [BUG-367](BUG-367-config-hub-stale-snapshot-closure-rollback.md) | P1 | contract | applyArchetypesUpdate 用旧 snapshot 闭包：保存 in-flight 期间刷新后 asOf 被回滚到旧日期，ledgerSignature 写回旧值 | 排查中 |
| [BUG-368](BUG-368-match-live-subagents-missing-state-defaults-running.md) | P2 | contract | matchLiveWorkflowSubagents 对无显式状态的 catalog 条目仍点亮 running（契约要求 only explicit status） | 排查中 |
| [BUG-369](BUG-369-subagent-catalog-delivery-caller-semantics-inverted.md) | P2 | audit | Note/注释称 delivery:caller 不写 subagentCatalog 与 DSH rc.4 实际相反（spawn 本地仍写） | 排查中 |
| [BUG-370](BUG-370-bundle-status-undefined-fake-connected.md) | P1 | contract | listBundles 失败后 bundleStatus 仍 undefined，资料卡「连接」内存 toggle 假造 connected 并进入本次提问来源 | 排查中 |
| [BUG-371](BUG-371-inflight-listbundles-epoch-drops-truth-fake-connected.md) | P1 | contract | 首次 listBundles 未回前点连接：officialEpoch 让在途 truth 整包丢失，fake connected 持续到下次 sync | 排查中 |
| [BUG-372](BUG-372-companion-kernel-back-to-back-terms-bug-255-replay.md) | P1 | contract | companion 自定义 trade-epc kernel 重演 BUG-255：100% 预付仍出 trade.backToBackTerms，能接→有条件接 | 排查中 |
| [BUG-373](BUG-373-companion-kernel-ignores-custom-clause-when-predicate.md) | P1 | contract | companion kernel 忽略 customClauses 的 when 谓词：false 条件条款照常触发，能接→有条件接 | 排查中 |
| [BUG-374](BUG-374-companion-kernel-confidence-ignores-verified.md) | P1 | contract | companion kernel 的 confidence 只看 evidence 数组长度、不看 verified：未核验证据被标已证实 | 排查中 |
| [BUG-375](BUG-375-layer2-kernel-only-wired-top-level-analyze.md) | P1 | contract | Layer 2 自定义 kernel 只在 deals_analyze_deal 顶层生效，composite 子包/workflow gate/MOQ/工作室 preview 全走内置核 | 排查中 |
| [BUG-376](BUG-376-companion-kernel-partial-input-range-validation.md) | P1 | contract | companion kernel 只校验 9 个字段：annualCapitalRateBps=-1000 得负融资、净利虚增，内置核会 throw | 排查中 |
| [BUG-377](BUG-377-subagent-continuation-policy-loss-widens-read-scope.md) | P1 | contract | 子角色 teardown 后删 policy，DSH continuable 续接回落未登记默认分支 → allowedEvidenceScopes 失效可读整个工作区 | 排查中 |
| [BUG-378](BUG-378-entry-gate-required-fields-coverage-hole-host-crash.md) | P1 | contract | v2 入口 Gate required-fields 不覆盖 analyze 必填字段：dry-run 判 ready，live 宿主算子抛 vatRateBps 必须是安全整数 | 排查中 |
| [BUG-379](BUG-379-dryrun-render-drops-ask-user-questions.md) | P1 | contract | deals_audit_workflow 默认 dry-run 的 render 早退丢掉 askUserQuestions，模型看不到澄清问题 | 排查中 |
| [BUG-380](BUG-380-home-effective-rules-not-merged-layer1-preview-verdict-flip.md) | P1 | contract | buildHomeSnapshot.effectiveRules 未合并 fixed-delivery Layer 1：粘贴预检 950 万显示有条件接，真实 quote 是不能接 | 排查中 |
| [BUG-381](BUG-381-presentation-meta-canvas-recompute-ignores-custom-kernel.md) | P1 | contract | 顶层自定义 kernel 生效但 presentationMeta/dealsCanvas 重算走内置核：tool 能接而 meta/画布 有条件接 | 排查中 |
| [BUG-382](BUG-382-toolview-useselections-unstable-empty-selector-loop.md) | P1 | contract | toolview 的 useSessions selector 缺失 subagentCatalog 时每次返回新 []（内联 selector）→ useSyncExternalStoreWithSelector 无限重渲染 | 排查中 |
| [BUG-383](BUG-383-session-desk-audit-new-entry-resets-selected-anchor.md) | P2 | contract | session-desk 选中 audit 卷宗后新 audit 结果到 head 会把 selectedAnchorId 拉回 quote 页 | 排查中 |
| [BUG-384](BUG-384-session-desk-focus-consumed-before-projection.md) | P2 | contract | session-desk 在 dealsAudit 投影未到时就 completeViewRequest 消费 focus，之后条目到了也永不聚焦 | 排查中 |
| [BUG-385](BUG-385-session-desk-dossier-drops-clarify-approval-skip-reason.md) | P2 | contract | deals-session-desk 联审卷宗丢掉 clarifyQuestions / humanApprovalPrompt / skipped skipReason（toolview 有） | 排查中 |
| [BUG-386](BUG-386-cost-breakdown-bars-credit-adjuster-positive-pct.md) | P2 | contract | 成本构成条把 credit adjuster 当正向 100% 画：percent 合计 1100%，negative adjuster 未按负项处理 | 排查中 |
| [BUG-387](BUG-387-experience-builtin-clause-rules-dead-and-divergent.md) | P2 | contract | experience.json builtin clauseRules 与内核条款逻辑 6 处不一致，且 builtin 规则永不进 evaluateDealWithBlueprint | 排查中 |
| [BUG-388](BUG-388-composite-child-threshold-hydrate-input-precedence.md) | P2 | contract | hydrateCompositeSubPackageThresholds 硬编码 respectInputThresholds:true：子包 Layer1 阈值被样例内联阈值压回 | 排查中 |
| [BUG-389](BUG-389-workflow-applicability-not-enforced-general-clarify-gate.md) | P2 | contract | wf-general-clarify-gate applicableArchetypes 只有 general-fallback 却被 04/05/06a 挂成默认，verify 不校验 | 排查中 |
| [BUG-390](BUG-390-archetype-map-default-workflow-column-missing.md) | P2 | audit | archetypes/MAP.md 默认工作流列漏 04/05/06a 的 4 条实际挂接 | 排查中 |
| [BUG-391](BUG-391-example-drift-gate-blind-to-blueprint-thresholds.md) | P2 | gate | 样例零漂移校验对 blueprint 阈值漂移失明（样例内联阈值压过蓝图，verify 仍绿） | 排查中 |
| [BUG-392](BUG-392-en-studio-arch-clause-summary-stale-keys.md) | P2 | contract | EN 工作室 ARCH_CLAUSES_EN_SUMMARY 键过期：trade.lockRebate 等 7 个真实 clause id 无 EN 文案显示裸 id | 排查中 |
| [BUG-393](BUG-393-skill-md-hardcoded-thresholds-conflict-layer1.md) | P2 | audit | SKILL.md 硬编码阈值（>60天 / ≥15%）与 Layer 1 改后的动态 appendix 冲突 | 排查中 |
| [BUG-394](BUG-394-layer1-workflow-attach-bypasses-applicability.md) | P2 | contract | Layer1 手写 workflows.override attach 绕过 applicableArchetypes：loader 接受、studio 保存同 payload 却拒 | 排查中 |
| [BUG-395](BUG-395-archetypes-get-render-drops-warnings-overlay-status.md) | P2 | contract | deals_archetypes get 的 render 丢掉 value 的 warnings/overlayStatus（list 有 get 无） | 排查中 |
| [BUG-396](BUG-396-archetypes-get-render-lists-disabled-items.md) | P2 | contract | deals_archetypes get render 把 enabled:false 的 adjuster/clause 当生效项列出 | 排查中 |
| [BUG-397](BUG-397-dryrun-audit-meta-titleen-falls-back-chinese.md) | P2 | contract | dry-run audit meta 的 steps[].titleEn 回退中文（tooling dry-run steps 无 titleEn），EN 卷宗出中文 | 排查中 |
| [BUG-398](BUG-398-archetypes-workflow-tools-ignore-disabled-by-override.md) | P2 | contract | deals_archetypes workflow/workflow-dry-run 忽略 disabledByOverride（已停用流程仍 ok:true） | 排查中 |
| [BUG-399](BUG-399-archetypes-workflow-render-drops-steps-summary.md) | P2 | contract | deals_archetypes action=workflow 的 render 只标题+计数，丢掉 value 的 steps/summary | 排查中 |
| [BUG-400](BUG-400-failed-audit-meta-drops-error.md) | P2 | contract | 失败 audit 的 WorkflowAuditMeta 丢 error，dealsAudit 只剩空卡 | 排查中 |
| [BUG-401](BUG-401-health-quote-meta-quarter-always-empty.md) | P2 | contract | deals_health / deals_quote presentationMeta 的 quarter 恒为 ''（overview 是真实季度） | 排查中 |
| [BUG-402](BUG-402-sync-finish-clears-inflight-mutation-partial-error.md) | P2 | contract | 同步收尾的 partialError=null 覆盖了进行中 mutation 的错误（policy denied switch 被清掉） | 排查中 |
| [BUG-403](BUG-403-dryrun-rows-null-outstanding-shown-zero.md) | P2 | contract | extractRealDryRunRows 把 null/缺失 outstandingCents 当 0n，显示 ¥0 / 正常账期 | 排查中 |
| [BUG-404](BUG-404-custom-mcp-remove-keeps-source-toggle-override.md) | P2 | contract | removeCustomMcpLive 不清 sourceToggleOverrides：同名重加沿用旧关闭态，connected 但 enabledForTurn=false | 排查中 |
| [BUG-405](BUG-405-custom-mcp-remove-keeps-probe-state.md) | P2 | contract | 删除自定义 MCP 不清 probeStates：同名重加显示旧探测通过 N 工具，在途 probe 还会写回已删 server | 排查中 |
| [BUG-406](BUG-406-watch-servers-unavailable-misreported-aborted.md) | P2 | contract | watchServers 正常返回 {available:false} 被当成 connectors stream aborted error | 排查中 |
| [BUG-407](BUG-407-connector-failed-state-error-dropped.md) | P2 | contract | DSH state:failed 的 error 原因被丢弃，UI 还把 failed 显示成停用 | 排查中 |
| [BUG-408](BUG-408-toggle-official-connect-concurrent-double-click-race.md) | P2 | contract | 并发两次 toggleOfficialConnectLive 都按旧 phase 算 nextEnabled=true：双击只开一次 | 排查中 |
| [BUG-409](BUG-409-hydrate-hosts-mapping-unit-overwrites-confirmed-unit.md) | P2 | contract | hydrateFromHostSnapshot 用 host mappingUnit 覆盖老板刚确认的 unitConfirmed/mapping.unit | 排查中 |
| [BUG-410](BUG-410-host-mapping-unit-null-keeps-stale-unit-confirmed.md) | P2 | contract | host mappingUnit 变 null 后仍保留旧 unitConfirmed/mapping.unit（无依据旧确认） | 排查中 |
| [BUG-411](BUG-411-hybrid-key-json-stringify-key-order-sensitive.md) | P2 | contract | lastHybridKey 用 JSON.stringify 键序敏感（BUG-270 模式）：同值重排键序重触发 hydrate 覆盖确认态 | 排查中 |
| [BUG-412](BUG-412-hybrid-sources-stale-after-snapshot-loss.md) | P2 | contract | snapshot 出错或 hybridSources 消失后仍保留旧 hybridSources 摘要 | 排查中 |
| [BUG-413](BUG-413-listbundles-ok-non-array-silent-unavailable.md) | P2 | contract | listBundles 返回 ok:true 但 value 非数组 → 静默 unavailable 无 rpcError | 排查中 |
| [BUG-414](BUG-414-toggle-source-for-turn-allows-disconnected.md) | P2 | contract | toggleSourceForTurn 只拦 missing，可给 disconnected 官方源置 enabledForTurn=true | 排查中 |
| [BUG-415](BUG-415-source-toggle-overrides-host-disabled-tools-name-collision.md) | P2 | contract | 停用 bundle 经 sourceToggleOverrides 仍 enabledForTurn=true；mapRemoteServerRows 同名行 tools 串 | 排查中 |
| [BUG-416](BUG-416-companion-kernel-clauses-missing-params.md) | P2 | contract | companion kernel 所有 clauses 无 params，mustNegotiateText/客户端渲染退化为「—」或裸 id | 排查中 |
| [BUG-417](BUG-417-companion-lock-rebate-uses-rate-not-raw-amount.md) | P2 | contract | companion kernel 用 rebateRateBps>0 代替 rawRebate>0：rawRebate=0 仍发 lockRebate danger 并降级 | 排查中 |
| [BUG-418](BUG-418-companion-breakdown-keys-renamed-chinese-labels.md) | P2 | contract | companion kernel breakdown key 改名+硬编码中文 label，EN 画布显示中文且按内置 key 查表失配 | 排查中 |
| [BUG-419](BUG-419-verify-bundle-patch-string-skips-path-check.md) | P2 | gate | verify 只在 Array.isArray 时校验 dsh.bundle.patch，而模板 package.json 是 string → patch 路径检查假绿 | 排查中 |
| [BUG-420](BUG-420-session-desk-openview-chat-noop-missing-accepts.md) | P2 | contract | desk 的 openView('chat') 永远 no-op：DSH chat view 无 accepts 直接 return，草稿写了但不切换视图 | 排查中 |
| [BUG-421](BUG-421-desk-audit-evidence-chip-missing-session-scope.md) | P2 | contract | desk audit evidence chip 未带 scope=session：snapshot 优先查表可把 verified:false 洗成 snapshot 的 verified:true | 排查中 |
| [BUG-422](BUG-422-wall-clock-perf-assertions-flaky-under-host-load.md) | P1 | gate | archetype-blueprints 的两处 <50ms 墙钟断言在宿主高负载下随机假红：基线 90.8ms、收口 50.39/75.1ms | 排查中 |
<!-- bug-index:end -->

## 最近归档

当前 0 张活跃 bug 卡；第四轮 67 张（BUG-245–311，2 P0 + 65 P1）及历史已修卡只在 [fixed_bugs 索引](../_archived/fixed_bugs/README.md)。

完整归档目录见 [_archived/fixed_bugs/README.md](../_archived/fixed_bugs/README.md) 与 [_archived/suspended_bugs/README.md](../_archived/suspended_bugs/README.md)。

## 缺陷通道

当前阶段能否新建/推进缺陷卡以 [ROADMAP 当前阶段](../../docs/product/ROADMAP.md#当前阶段) 与 [根矩阵](../../AGENTS.md#操作权限矩阵) 为准；P1/P2 发现可以建卡，修复范围按矩阵。流程：**排查中 → 修复就绪 → 修复落地 → 已修**；方法 = [bug-to-fix](../methods/bug-to-fix.md)，守卫 = [checks/backlog.ts](../../checks/backlog.ts)。当场修掉的不建档；延后且需要自授权处理的才建卡。

## 卡片模板

````markdown
---
status: 排查中
severity: P1
opened: YYYY-MM-DD
source: e2e
---

# BUG-<NNN>：<一句话标题>

> 严重级别：<P0｜P1｜P2>｜发现：YYYY-MM-DD｜状态：排查中

去向：<none ｜ implemented — Agent Note 链接>   ← 进入修复落地前填；按 notes/README.md 的资格判断

## 症状
观察到什么错误行为、在哪个入口、如何复现。

## 分诊与授权
- 严重级：<P0｜P1｜P2> — 为什么是这个级别
- 表面 / 边界：<数据合同/引擎｜Host 工具｜preset/skills｜client 面板｜安装/DSH 版本> / <② 行为｜③ 注册｜④ 真挂载｜真实安装｜真实会话>
- DSH 不变量：<fail-loud｜model-visible ⟺ logged｜registrations are effects｜host read-only｜不适用>
- 触及面：<none｜入口链｜门禁与验收合同｜文档合同｜公共行为｜已记录决定>
- 授权：<自授权（P1/P2 修理型）｜等人拍板（用户日期放行）>

## 复现
复现状态：<稳定 — 命令｜间歇 — 证据包 + 读法｜未复现 — 读法协议 + 为什么仍可修>
边界：<同一表面/边界> — <命令或捕获>

## 根因（假设 → 已证）
机制层原因与证据。被证伪的假设连同撤回记录留在卡上。

## 牵出的失败类
同机制第 N 次｜处置：<类修 / 实例修与理由>。这个缺陷是哪类失败的探针。

## 修法
选定修法与所属层；为什么不是其他方案。

## 修复判据
做成什么样算修好：报告例 + 邻接变体 + 负控/互补态。

## 修复落地（YYYY-MM-DD）

审查：<通过 — 审查者/日期/范围 | 跳过 — 理由>

```json fix-evidence
{
  "changes": ["<仓内文件路径>", "<对应测试/守卫路径>"],
  "red": { "command": "<同一判据命令>", "exit": 1, "output": "not ok …" },
  "green": { "command": "<同一命令>", "exit": 0 },
  "guard": { "path": "<永久守卫路径>" }
}
```
````

`fix-evidence` 的 `guard` 也允许 `{ "notMechanizable": "…", "trigger": "…" }`。红证必须先在旧实现或注入回归上跑出非 0 退出；绿证是同一命令退出 0。退出码是 oracle，不从输出文本里猜通过。修复后复发 = 引用旧卡的新卡，不重开已修卡。

`修复就绪` 及之后必须有 `## 复现`、`## 根因`、`## 修法`、`## 牵出的失败类`、`## 修复判据` 与一行 `授权：…`；`修复落地`/`已修` 还必须有 `## 修复落地` 与 `json fix-evidence`；`已修` 必须有 `审查：` 行。机械门禁只查形状，不证明根因或证据质量。

## frontmatter

```yaml
---
status: 排查中
severity: P1
opened: YYYY-MM-DD
source: e2e
---
```

| 字段 | 内容 |
|---|---|
| `status` | 活跃区：`排查中` / `修复就绪` / `修复落地` / `等人拍板`；归档区：`已修` / `待修` |
| `severity` | `P0`（阻断主路径）/ `P1`（重要）/ `P2`（次要）；同时是授权边界，P0 永不自授权 |
| `opened` | 发现日 |
| `source` | 怎么抓到的：`runtime` / `e2e` / `contract` / `audit` / `toolchain` / `gate` |
