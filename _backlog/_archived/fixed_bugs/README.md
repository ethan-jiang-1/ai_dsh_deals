# fixed_bugs/ · 已修复缺陷卡

从 [`../../bugs/`](../../bugs/README.md) `git mv` 迁入；文件名不变、内容不重写。缺陷编号与 `json fix-evidence` 保留。

| Bug | 标题 | 修复日期 |
|---|---|---|
| [BUG-001](BUG-001-empty-existing-data-dir-no-first-run-state.md) | 存在但为空的生意管家目录不进入无数据首启状态，页面显示三问空卡片 | 2026-12-18 |
| [BUG-002](BUG-002-malformed-relevant-signal-no-longer-downgrades.md) | 相关坏信号行在有有效候选时不再把竞品/关键人/承诺风险降为待核实 | 2026-12-18 |
| [BUG-003](BUG-003-snapshot-duplicate-id-last-row-wins.md) | 周快照取重复商机ID的最后一行，制造虚假的周环比与 Pipeline 虚高 | 2026-12-18 |
| [BUG-004](BUG-004-ellipsis-excerpt-verified-on-original-open.md) | 打开原文把未通过校验的省略号摘录标成 verified 并高亮 | 2026-12-18 |
| [BUG-005](BUG-005-zero-revenue-quote-claims-target-reached.md) | 零收入报价的 mustNegotiateText 声称已达到目标毛利，与「不能接」矛盾 | 2026-12-18 |
| [BUG-006](BUG-006-parse-boolean-accepts-non-contract-values.md) | `是否`字段接受 yes/true/1/no/0，把合同里的「未知」升格为明确判断 | 2026-12-18 |
| [BUG-007](BUG-007-xlsx-extra-column-rejects-table.md) | xlsx 额外列/空表头列里的不支持单元格会让整张表失败 | 2026-12-18 |
| [BUG-008](BUG-008-xlsx-sheet-fallback-reports-wrong-sheet-name.md) | xlsx 单工作表回退后，元数据与证据定位写成不存在的表名 | 2026-12-18 |
| [BUG-009](BUG-009-empty-state-refresh-failure-is-silent.md) | 无数据状态下刷新失败完全静默，没有错误或 stale 提示 | 2026-12-18 |
| [BUG-010](BUG-010-missing-opportunity-table-claims-no-week-changes.md) | 商机表缺失时周环比仍宣称「金额和阶段都没有变化」 | 2026-12-18 |
| [BUG-011](BUG-011-missing-quotes-table-generic-no-quote.md) | 报价单缺失时只显示「No quote can be computed」，不说明读不到报价材料 | 2026-12-18 |
| [BUG-012](BUG-012-needs-verification-capped-at-five.md) | `needsVerification` 被静默截断到 5 单，合同只限制 `attention` | 2026-12-18 |
| [BUG-013](BUG-013-target-price-fallback-cites-floor-price.md) | 目标毛利无有限报价解时，谈判文本把底线价说成能达到目标 | 2026-12-18 |
| [BUG-014](BUG-014-overview-overflow-crash.md) | 合法分值的商机求和超过安全整数时，overview 直接抛错而非报告未知 | 2026-12-18 |
| [BUG-015](BUG-015-quote-price-solver-false-no-solution.md) | 报价价格求解器在分母为 0 且固定成本为 0 时误报无有限解 | 2026-12-18 |
| [BUG-016](BUG-016-l1-heading-lines-counted-as-paragraphs.md) | L1 标题与正文之间没有空行时，标题被算进正文并凭标题关键词生成风险信号 | 2026-12-18 |
| [BUG-017](BUG-017-evidence-source-allows-non-original-files.md) | 证据来源只排除中间表/快照，`规则.json` 等非原始资料文件也能被当成已证实原文 | 2026-12-18 |
| [BUG-018](BUG-018-l1-first-heading-after-preamble-not-found.md) | L1 文件有开场白时无法识别后面的首个标题，可归属文件被跳过 | 2026-12-18 |
| [BUG-019](BUG-019-csv-leading-blank-lines-shift-row-numbers.md) | CSV 表头前有空行时，数据行逻辑行号从 3 开始而不是 2 | 2026-12-18 |
| [BUG-020](BUG-020-build-dist-release-readme-stale.md) | `pnpm build:dist` 生成的发布 README 仍引用 .mjs、src/ 和旧测试数 107 | 2026-12-18 |
| [BUG-021](BUG-021-explicit-absolute-data-dir-accepted.md) | 显式 `dataDir` 参数接受工作区内的绝对路径 | 2026-12-18 |
| [BUG-022](BUG-022-host-valid-format-low-years-500.md) | Host 对四位年份小于 1000 的合法格式 quarter/asOf 返回 500 而不是 400 或正常处理 | 2026-12-18 |
| [BUG-023](BUG-023-evidence-doc-stale-adoption-metric-claim.md) | EVIDENCE 仍写「采纳率等指标尚未实现」，与已结 07 的人工验收统计冲突 | 2026-12-18 |
| [BUG-024](BUG-024-harness-default-home-symlink-bypass.md) | `runtime/harness-home` 经符号链接指向外部时绕过隔离保护，默认 setup 修改外部 profile | 2026-12-18 |
| [BUG-027](BUG-027-quote-solver-denominator-zero-cap.md) | 报价求解器 0 分母分支硬编码 1,000,000 分上限，合法输入误报没有有限报价解 | 2026-12-20 |
| [BUG-028](BUG-028-unknown-stage-prototype-key-crash.md) | 未知阶段名命中 Object 原型键（constructor）绕过阶段校验，deals_overview 渲染抛错 | 2026-12-20 |
| [BUG-029](BUG-029-pipeline-inflation-overflow-crash.md) | Pipeline 虚高涨幅计算在合法大额金额上超出安全整数，整个 deals_health 抛错 | 2026-12-20 |
| [BUG-038](BUG-038-snapshot-whitespace-capturedat-baseline.md) | 快照 capturedAt 的日期周边空白被接受却原样存储，字符串比较把晚于 asOf 的快照当成“严格早于”的基线 | 2026-12-20 |
| [BUG-047](BUG-047-quote-filter-leaks-invalidquotes.md) | deals_quote 带 quoteId 过滤时仍把其他报价的 invalidQuotes 全量返回，违背参数说明「只评估指定的报价ID」 | 2026-12-20 |
| [BUG-051](BUG-051-quote-solver-not-minimal-rounded-margin.md) | 报价底线价/目标价求解不保证最低：舍入让毛利率非单调，目标价高 3 分且 verdict=能接 时 priceVsTargetCents 为负 | 2026-12-20 |
| [BUG-052](BUG-052-quote-solver-negative-denominator-finite.md) | 报价价格求解器把“质保/税费分母 ≤ 0”一律判无有限解：舍入后可达的有限解被漏掉（BUG-015 残留变体） | 2026-12-20 |
| [BUG-054](BUG-054-weekly-unknown-stage-as-change.md) | 周环比把“阶段”缺失的坏行当成确定变更：输出 商务谈判 → 空字符串 | 2026-12-20 |
| [BUG-056](BUG-056-weekly-delta-overflow-imprecise.md) | 周环比 deltaCents 超出安全整数时返回不精确 Number 且无 unknown（负快照金额 + 大额） | 2026-12-20 |
| [BUG-057](BUG-057-quote-margin-overflow-null-mismatch.md) | 合法大成本小额报价的真实毛利率超出安全整数后被置 null 并误称“不含税收入为 0”，与 quote-core/客户沙盒不一致 | 2026-12-20 |
| [BUG-030](BUG-030-xlsx-empty-si-shared-string-shift.md) | xlsx sharedStrings 的合法空 `<si/>` 被跳过，后续字符串索引整体前移，静默读错金额 | 2026-12-20 |
| [BUG-031](BUG-031-xlsx-percent-double-rounding.md) | xlsx 百分比先舍入到 6 位小数再换算基点（双重舍入）：0.0950499999 读成 9.51% 而非 9.50% | 2026-12-20 |
| [BUG-032](BUG-032-xlsx-scientific-notation-rejected.md) | xlsx 数值/百分比单元格的合法指数写法（1.2E+6、1.3E-1）无法解析，百分比会让整表跳过 | 2026-12-20 |
| [BUG-033](BUG-033-xlsx-header-extra-column-error.md) | xlsx 表头行在列过滤前解析全部单元格：空表头列的错误值仍让整表失败（BUG-007 在表头行复发） | 2026-12-20 |
| [BUG-034](BUG-034-xlsx-dangling-symlink-csv-fallback.md) | 同名 .xlsx 悬空符号链接被 stat 当作不存在，静默回退读 CSV（违反“xlsx 存在但不可读时不回退 CSV”） | 2026-12-20 |
| [BUG-035](BUG-035-l1-hidden-file-silent-skip.md) | L1 静默跳过点号/~ 开头的合法 .md，文件既不进 read 也不进 skipped 清单 | 2026-12-20 |
| [BUG-036](BUG-036-xlsx-cdata-double-decode.md) | xlsx 的 CDATA 文本在取文后被再次解码实体：字面 `A &amp; B` 静默变 `A & B` | 2026-12-20 |
| [BUG-037](BUG-037-l1-frontmatter-yaml-comment.md) | L1 frontmatter 不识别 YAML 行内注释，`source: email # 来源` 被整份跳过 | 2026-12-20 |
| [BUG-041](BUG-041-overview-render-missing-reconciliation.md) | deals_overview 的模型可见 render 文本完全不包含 V2 刚交付的 collections.reconciliation（金蝶/2,450,000 只在首页结构里） | 2026-12-20 |
| [BUG-074](BUG-074-overview-render-missing-collections-items.md) | deals_overview 模型可见文本缺少 collections.items 的逐笔回款（合同 ID、客户、逾期天数、未回金额、证据）：模型无法回答哪笔逾期、逾期几天 | 2026-12-20 |
| [BUG-053](BUG-053-recon-invalid-file-silently-dropped.md) | 存在但表头不合法的可选财务/应收对账.csv 被静默吞掉：skipped 过滤、unknowns 缺失、对账段消失 | 2026-12-20 |
| [BUG-055](BUG-055-l1-merge-hides-csv-read-failure.md) | L1 合并把读取失败的 CSV 信号表覆盖成“没有 CSV 信号表”，吞掉真实缺列原因 | 2026-12-20 |
| [BUG-072](BUG-072-snapshot-exists-wrong-count.md) | deals_snapshot 同日 exists 分支把当前商机表行数当既有快照记录数（1 条文件报 7 条），损坏 JSON 也报「本日已有 7 单记录」 | 2026-12-20 |
| [BUG-075](BUG-075-snapshot-proto-id-silent-drop.md) | 商机ID 为 __proto__ 的合法商机在 deals_snapshot 中静默丢失（快照 count 少一、skipped 为空、无 unknown） | 2026-12-20 |
| [BUG-076](BUG-076-blank-optional-args-wide-fallback.md) | 显式空串/空白 opportunityId、quoteId、asOf 被 optionalString 静默当成省略：deals_health({opportunityId:''}) 返回全部 7 单而非报错/未找到 | 2026-12-20 |
| [BUG-077](BUG-077-data-empty-hides-skip-reasons.md) | Host /deals-butler/snapshot 在已有表但解析失败时返回 DATA_EMPTY，且只留「没有可读数据/检查文件夹」，丢掉「缺少必需列」等真实原因 | 2026-12-20 |
| [BUG-039](BUG-039-contract-skill-quote-oppid-missing.md) | DATA-CONTRACT 输入格式表与 deals-data-contract skill 都漏了 报价单 的可选列 商机ID，合同自身与实现互相矛盾 | 2026-12-20 |
| [BUG-040](BUG-040-skill-missing-v2-inputs.md) | V2 新增的 财务/应收对账.csv 与 原始资料/L1/来源状态.json 没有进入模型唯一的数据合同 skill（也未进 DATA-CONTRACT 输入格式表），模型不知道这两项输入 | 2026-12-20 |
| [BUG-042](BUG-042-architecture-stale-session-bridge.md) | ARCHITECTURE 仍写「面板仍没有会话内追问入口」，与已交付的 workspaceBinding 会话桥（带入会话核查/在会话中追问/周报节奏）矛盾 | 2026-12-20 |
| [BUG-043](BUG-043-checklist-stale-open-original.md) | 首页浏览器检查单仍要求「没有『打开原文』等未兑现按钮」，但打开原文正是 03 已交付功能，检查单会把正确 UI 判失败 | 2026-12-20 |
| [BUG-045](BUG-045-page-states-fixture-count-drift.md) | OPERATIONS/ARCHITECTURE 仍写 probe:page:states 只固定检查两个非 demo 状态，page-states.ts 实际跑 4 个 fixture（缺报价、imperfect-reality 被漏述） | 2026-12-20 |
| [BUG-046](BUG-046-staged-install-page-probe-contradiction.md) | VERIFICATION 交付边界仍写「没有在 staged 安装上跑页面/模型探针」，与同文件 top「probe:dist 用 --url 真实页面探针通过」及 dist-smoke.ts 矛盾 | 2026-12-20 |
| [BUG-048](BUG-048-contract-map-op05-false-coverage.md) | CONTRACT-TEST-MAP 的 OP-05 宣称已证「数据目录与周快照不被删」，但两个证据文件只测 route/slot 生命周期，完全没有数据或快照断言 | 2026-12-20 |
| [BUG-049](BUG-049-contract-map-op03-model-behavior-coverage.md) | CONTRACT-TEST-MAP 的 OP-03 把「仅在用户明确要求后才创建 schedule」写成已证，实际证据只是对 skill 文案的正则 + schedule 服务探针 | 2026-12-20 |
| [BUG-050](BUG-050-architecture-compaction-key-names.md) | ARCHITECTURE 的 compaction 说明写成 head 4096/tail 1024，DSH 实际配置键名是 headChars/tailChars（preset 也已用对） | 2026-12-20 |
| [BUG-058](BUG-058-sandbox-first-open-dirty-wide-quote.md) | 引擎判为合法的宽边界报价在沙盒首开即脏：0 人天/85 年质保/5,000 天垫资被沙盒输入边界拒绝，带入会话按钮被禁用 | 2026-12-20 |
| [BUG-059](BUG-059-alert-gap-hero-evidence-missing.md) | 首页 gap-hero 警报的「看证据」漏掉 primaryAction 指向的缺口商机行证据：抽屉只找到 5/6 个 evidenceId，focusEvidenceId 不在任何组内 | 2026-12-20 |
| [BUG-060](BUG-060-sandbox-stale-after-refresh-same-quoteid.md) | 快照刷新后（quoteId 不变）报价沙盒输入不更新：界面把新 Base 与旧草稿混合，伪造成「已修改」推演，还会带入会话 | 2026-12-20 |
| [BUG-061](BUG-061-handoff-prompt-drops-advance-ratio.md) | 「带入会话核查」的预填 prompt 漏掉沙盒可改的第五个杠杆「首付款比例」：仅改首付把推演从有条件接变能接，会话草稿里完全没有这一改动 | 2026-12-20 |
| [BUG-062](BUG-062-rules-editor-stale-after-refresh.md) | 规则编辑器的 editedRef 一旦置真永不复位（即使改回原值）：刷新后输入仍停在旧口径，预览/导出静默用旧值覆盖刚刚加载的新规则 | 2026-12-20 |
| [BUG-025](BUG-025-restrict-hides-deals-tools.md) | ctx.tools.restrict 把 deals preset 全部工具从真实模型请求里隐藏，只剩 cua_run_code | 2026-12-20 |
| [BUG-063](BUG-063-guard-glob-symlink-dotdot-escape.md) | 只读守卫用词法 path.resolve 判路径，glob/grep 把原始 `link/..` 交给 ripgrep：可越出工作区读任意文件 | 2026-12-20 |
| [BUG-064](BUG-064-load-tools-argument-schema-mismatch.md) | load_tools 守卫读 `arguments.names`，DSH 0.3.0-rc.4 的真实参数是必填 `arguments.tools`：所有合法按需 MCP 加载被拒，错误字段反被放行 | 2026-12-20 |
| [BUG-065](BUG-065-guard-policy-data-dir-mismatch.md) | readonly-guard-policy.json 从 resolveDefaultDataDir 的 repo demo/cwd 回退解析，而不是工具实际使用的会话数据目录：<workspace>/生意管家 的白名单文件永不生效 | 2026-12-20 |
| [BUG-066](BUG-066-harness-profiles-symlink-escape.md) | harness 隔离只检查默认 home 与 profile 目录本身，`runtime/harness-home/profiles` 为符号链接时默认 setup 仍把 profile 建到仓库外并打印 isolated | 2026-12-20 |
| [BUG-067](BUG-067-ispathinside-root-false-negative.md) | isPathInside 以 `root+sep` 拼前缀，root='/' 时变成 '//'：根目录工作区的所有子路径都被判越界（guard 全拒） | 2026-12-20 |
| [BUG-068](BUG-068-guard-write-verb-gaps.md) | 写动作动词黑名单漏掉 move/rename/copy/upload/append/save 及无分隔形态（deletefile/delete2）：列为白名单时守卫与生成器都放行 | 2026-12-20 |
| [BUG-069](BUG-069-overlay-allowlist-secret-echo.md) | export-overlay 的 --allow-mcp-tool/--allow-mcp-server 校验失败会把疑似明文密钥原样回显到 stderr，违反“明文密钥零回显” | 2026-12-20 |
| [BUG-070](BUG-070-overlay-unmatched-credential-silently-dropped.md) | export-overlay 的独立 name=value 映射不校验 server 是否存在：--mcp-http-cred/--mcp-http-header/--mcp-stdio-arg 的 server 名写错时 exit 0 且凭据/Header/参数被静默丢弃 | 2026-12-20 |
| [BUG-071](BUG-071-presentation-meta-detach-wrong-datadir.md) | DSH 在调用 presentationMeta 前 detach 工具结果，rootByResult WeakMap 永不命中：meta.dataDir 指向 Host 默认目录，非默认 dataDir 被误标 evidenceRouteCompatible=true，证据芯片 404 或打开另一套数据目录的证据 | 2026-12-20 |
| [BUG-073](BUG-073-evidence-compat-false-negative-paths.md) | evidenceRouteCompatible 用字符串形状而不是解析后的路径判定：'生意管家/.'、'x/../生意管家'、指向默认目录的符号链接都会把可打开的证据芯片错误降级为不可点击 | 2026-12-20 |
| [BUG-084](BUG-084-harness-parent-symlink-escape.md) | 默认 harness home 的祖先目录被换成符号链接且 harness-home 尚不存在时，`pnpm harness setup` 在仓库外创建 DSH profile（BUG-024 变体） | 2026-12-20 |
| [BUG-078](BUG-078-settled-issue-no-landing-gate-bypass.md) | 新开的已结 issue 只要不写 `## 落地记录`，就直接跳过 验收标准/issue-evidence/审查 三道硬门（opened 2026-12-20 仍可用） | 2026-12-20 |
| [BUG-079](BUG-079-contract-map-evidence-gate-bypass.md) | contract-map 证据门只做路径前缀/子串：doc README 可当断言、空行为列可通过、“见 pnpm 文档” 可当复跑命令 | 2026-12-20 |
| [BUG-080](BUG-080-ts-only-lib-hygiene-bypass.md) | TypeScript-only 与 tracked hygiene 同时漏掉 lib/：force-add 手写 .js 到 packages/.../lib，verify 与 hygiene 全绿 | 2026-12-20 |
| [BUG-081](BUG-081-bug-new-concurrent-id-race.md) | 并发 bug:new 取号无原子性：20 个同时建卡得到 4 组重复 BUG 编号，backlog:verify 直接变红 | 2026-12-20 |
| [BUG-082](BUG-082-repro-file-link-unescaped.md) | `bug:new --repro-file` 把文件名原样拼进 Markdown 链接：含空格时 verify 静默不校验，含 `#` 时新卡立刻让 verify 红 | 2026-12-20 |
| [BUG-083](BUG-083-bug-index-end-marker-injection.md) | BUG 标题里含 `<!-- bug-index:end -->` 时，下一次 bug:new/bug:index 把活跃 bug 索引截断写坏，两个门禁仍绿 | 2026-12-20 |
| [BUG-085](BUG-085-package-manifest-coverage-unchecked.md) | verify 的 bundle manifest 门不校验 files 是否覆盖 presets/locale/patch，也不校验 main/exports["./client"] 可解析 | 2026-12-20 |
| [BUG-086](BUG-086-check-full-wiring-unpinned.md) | check:full / CI 接线没被 pin：check:runtime 删掉 5 段 probe、workflow 改 `run: true` 仍全绿 | 2026-12-20 |
| [BUG-087](BUG-087-module-specifier-comment-import-gap.md) | module-specifiers 正则漏掉带注释的字面量动态 import：加 `import(/* … */ "node:child_process")` 后 verify 仍绿 | 2026-12-20 |
| [BUG-088](BUG-088-escape-surface-placeholder-passes.md) | 「不适用 —」连理由都没写也能通过已结 issue 的逃逸面/反例走查硬门：notApplicable 正则的 .+ 可以匹配破折号本身 | 2026-12-20 |
| [BUG-089](BUG-089-active-issue-index-missing-row.md) | 活跃 issue 索引表镜像对缺行不设防：把新卡从 README 表里删掉、正文留个链接，backlog:verify/verify 仍绿 | 2026-12-20 |
| [BUG-090](BUG-090-spec-test-never-checked-or-run.md) | 新测试文件不用 *.test.ts 名字（如 new-thing.spec.ts）时 checkTestNaming 看不到、pnpm test 也永不执行 | 2026-12-20 |
| [BUG-091](BUG-091-build-dist-stale-lib.md) | 发布 README 写的重建命令 `node tools/build-dist.ts` 不重建 lib：改完 src 后打印 ok 却打包旧代码（staged 包与源码漂移） | 2026-12-20 |
| [BUG-026](BUG-026-llm-overlay-config-schema-mismatch.md) | 导出 LLM overlay 的 apiKey/model 字段不符合 DSH 0.3.0-rc.4 schema，自定义网关/模型不生效 | 2026-12-20 |
| [BUG-044](BUG-044-verification-counts-stale.md) | VERIFICATION「自动检查」表计数过期、check:full 组成漏列 probe:v2 与 probe:overlay | 2026-12-20 |
| [BUG-092](BUG-092-analyze-deal-hidden-evaluated-lossless-json.md) | deals_analyze_deal 结果挂不可枚举的 _evaluated，DSH lossless-JSON 校验拒绝每一次合法调用 | 2026-12-22 |
| [BUG-093](BUG-093-ledger-signature-quarter-mismatch.md) | deals_health / deals_quote / deals_analyze_deal 的 ledgerSignature 漏 quarter，与 /deals-butler/snapshot 同源签名永不等，每次调用后误报账本漂移 | 2026-12-22 |
| [BUG-094](BUG-094-canvas-unknown-truncation-verdict-flip.md) | 画布 hydration 只保留前 8 条 unknowns，客户端重算把 9 个未知项的 general-fallback 从「待核实」静默变成「能接」 | 2026-12-22 |
| [BUG-096](BUG-096-canvas-8kb-valid-input-throw.md) | 合法但较大的 time-material payload（100 个 roles，全部过校验）让 serializeBoundedCanvasMeta 直接 throw「超出 8192 字节预算」，presentationMeta 失败令整次工具结果报错 | 2026-12-22 |
| [BUG-095](BUG-095-canvas-evidence-route-404.md) | deals_analyze_deal 的原文证据芯片标了可打开（evidenceRouteCompatible:true），但 /deals-butler/evidence 只在首页快照里找，必定 404 EVIDENCE_NOT_FOUND | 2026-12-22 |
| [BUG-098](BUG-098-analyze-deal-nested-schema-opaque.md) | deals_analyze_deal 的嵌套 payload schema 只有裸 {type:'object'}，模型可见契约不含 12–20 个字段名与单位 | 2026-12-22 |
| [BUG-097](BUG-097-fixed-delivery-rejects-legal-quote-range.md) | fixed-delivery 拒绝 quote-core / CSV 合法的高费率报价（上界写死 5000/3000 bps），破坏「100% 委托 quote-core 同口径零误差」 | 2026-12-22 |
| [BUG-099](BUG-099-saas-peak-cash-understated.md) | recurring-saas 的「真实首年现金缺口 / 峰值净垫资」只看 M0：年付刚好覆盖前置成本时报 0，但自身现金流 M6/M12 已 −15,773,584 分 | 2026-12-22 |
| [BUG-100](BUG-100-mfg-bucket-advance-phantom-financing.md) | milestone-mfg 把整单预付拆桶各算缺口，忽略跨桶抵扣：订单无真实缺口仍收 493 分资金成本并把达标单判成不能接 | 2026-12-22 |
| [BUG-101](BUG-101-tm-financing-total-payroll.md) | time-material 的融资成本基数用整段 12 个月薪资（自身 peakCashOut 的 4 倍），把 2835 bps 的能接判成 2757 bps 不能接 | 2026-12-22 |
| [BUG-102](BUG-102-mfg-unit-advance-rounding.md) | milestone-mfg 单台预付先四舍五入再 × 批量，与整单 totalAdv 差 500,000 分：peakCashOut 报 0 但现金流 T+60 为 −500,000 | 2026-12-22 |
| [BUG-125](BUG-125-mfg-bindmoq-null-breakeven.md) | breakEvenQty=null（永远无法平衡）被写成 0：mustNegotiateText 说「盈亏平衡须 ≥0 件」 | 2026-12-22 |
| [BUG-126](BUG-126-tm-scale-clamp-idempotence.md) | time-material 合法 base scaleBps=50000 被 lever patch clamp 到 30000：把原值原样回放，收入少 40% 且 isModified 变 true | 2026-12-22 |
| [BUG-127](BUG-127-fixed-delivery-peak-is-average.md) | fixed-delivery 把「平均垫资额」原样当作「峰值净垫资 / Peak cash outflow」展示 | 2026-12-22 |
| [BUG-103](BUG-103-mapped-evidence-excerpt-placeholder.md) | 数据源映射生效后商机证据仍按标准中文列名拼摘录，全部变成「（该行无文字内容）」（verified:true） | 2026-12-22 |
| [BUG-104](BUG-104-scan-l1caps-ignored.md) | deals_scan 没把 数据源映射.json 的 l1Caps 传给 loadL1Sources，与 deals_health 的 L1 封顶口径相反 | 2026-12-22 |
| [BUG-124](BUG-124-mapped-blank-id-silent-drop.md) | 映射表里商机ID为空的行被静默丢弃，不进 unknowns（标准表路径会报「缺少商机ID」） | 2026-12-22 |
| [BUG-128](BUG-128-autodraft-fx-unit.md) | autoDraftColumnMapping 把「金额（万美元）」自动判为人民币 unit:'wan'，干跑也因外币排除而不拦 → 50 万美元静默变 50,000,000 分 | 2026-12-22 |
| [BUG-105](BUG-105-remote-bad-amount-silent.md) | 远端 L0 金额解析失败 / 无 id 的行被静默丢弃：remoteCache.skipped 无记录，source 仍报 fresh | 2026-12-22 |
| [BUG-122](BUG-122-remote-duplicate-header-accepted.md) | 远端 L0 商机表重复「金额」表头照单全收，最后一个重名列静默生效（本地 loadTable 会整表拒绝） | 2026-12-22 |
| [BUG-123](BUG-123-signature-l1-50-candidate-cap.md) | ledgerSignature 只取前 50 个 L1 候选文件，快照可含第 51 个有效远端文档 → 该文档改动不触发指纹 | 2026-12-22 |
| [BUG-106](BUG-106-session-comma-wan-amount.md) | 粘贴文本里的千分位金额（1,250 万）被正则截成逗号后的 250 万，Paste-to-Anchor 预演给出错误金额与结论 | 2026-12-22 |
| [BUG-107](BUG-107-session-v2-stale-anchor.md) | schemaVersion 2 无锚点 deal-canvas 不清旧 anchorId，还把旧 anchorId 改挂到新标题上 | 2026-12-22 |
| [BUG-119](BUG-119-session-stress-threshold-ignored.md) | previewPastedQuote 的 history stressLow 写死 15%（≤ 中位数 85%），忽略 rules 的 quote.historyDeviationThresholdBps | 2026-12-22 |
| [BUG-120](BUG-120-session-closed-stage-missing.md) | isAnchorClosedInSnapshot 不识别默认规则里的终态「已签约」，侧栏悬停不会提示手动归档 | 2026-12-22 |
| [BUG-121](BUG-121-session-v2-matter-kind-quote.md) | schemaVersion 2 全部硬编码 matterKind:'quote'，opportunity 锚定的商机分析在侧栏显示成「报价」事项字标 | 2026-12-22 |
| [BUG-108](BUG-108-config-intake-missing-bundle-fake-connect.md) | 配置中心 Tab 1 在官方连接器 bundle 未安装时点「连接」直接假造已连接（无任何 RPC） | 2026-12-22 |
| [BUG-109](BUG-109-config-failed-toggle-freezes-state.md) | 官方连接器切换 RPC 失败后 userToggledIds 永久生效，之后 listBundles 真相被忽略，UI 仍显示 connected | 2026-12-22 |
| [BUG-110](BUG-110-config-source-toggle-reset-on-sync.md) | 「本次提问资料」来源开关被任何一次 syncRemoteRuntime 静默重新勾上（enabledForTurn 被 listBundles 合并覆盖） | 2026-12-22 |
| [BUG-117](BUG-117-config-restart-required-treated-applied.md) | DSH ChangeResult.application='restart-required' 被当作成功 → 连接器 / connectors bundle 立即显示 connected（实际要重启才生效） | 2026-12-22 |
| [BUG-118](BUG-118-config-hydrate-no-notify.md) | 宿主 snapshot.hybridSources 刷新时 hydrate 改了 mappingUnit / unitConfirmed 却不通知 connectorStore 订阅者，已挂载 hub 保持旧单位 | 2026-12-22 |
| [BUG-111](BUG-111-guard-hash-pin-invalid-fail-open.md) | normalizeGuardPolicy 静默丢弃畸形的 toolCatalogHashes 值，工具退化为「未 pin」，任何 live hash 都被放行（fail-open） | 2026-12-22 |
| [BUG-112](BUG-112-guard-session-scope-malformed-fail-open.md) | sessionConnectorScopes 的值类型写错（string 而非 array）会使整个会话作用域配置消失，未登记会话也可访问 MCP | 2026-12-22 |
| [BUG-113](BUG-113-guard-config-bay-hash-never-match.md) | 配置舱展示的 readonly-guard-policy.json 用 parameters:{} 与占位 description 算 toolCatalogHash，照抄后白名单工具必被 hash 校验拒绝 | 2026-12-22 |
| [BUG-114](BUG-114-guard-write-verb-gaps.md) | 写动作动词仍被常见拼写绕过：execute_sql / execute_command / batchdelete / READDELETE / deleteproject 都通过 isWriteVerbToolName 且可写入白名单 | 2026-12-22 |
| [BUG-115](BUG-115-export-overlay-unmatched-cred-secret-echo.md) | export-overlay 未声明 server 的 --mcp-http-cred key 被原样回显到 stderr，含 sk- 明文密钥仍输出 | 2026-12-22 |
| [BUG-116](BUG-116-export-overlay-wrong-transport-cred-drop.md) | 已声明但 transport 不匹配的 --mcp-http-cred（stdio server）被接受后静默丢弃，exit 0、YAML 中无该凭据 | 2026-12-22 |
