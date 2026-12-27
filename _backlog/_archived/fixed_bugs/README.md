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
| [BUG-133](BUG-133-composite-child-verdict.md) | composite 顶层忽略锁约子包的 verdict 与 must-negotiate 条款：子包不能接仍判 能接、漏「范围边界」 | 2026-12-22 |
| [BUG-134](BUG-134-mfg-unit-rounding.md) | milestone-mfg 单台先舍入再×批量：整单不含税收入少 496 分，把 不能接 判成 能接 | 2026-12-22 |
| [BUG-135](BUG-135-fixed-peak-understated.md) | fixed-delivery 的 peakCashOutCents 仍可小于自身 cashflow 最低累计（亏损失败单报 0 垫资） | 2026-12-22 |
| [BUG-149](BUG-149-canvas-evidence-confidence-flip.md) | 8KiB 预算把唯一 verified 证据也裁掉：hydrate 后客户端 confidence 已证实→推断 | 2026-12-22 |
| [BUG-150](BUG-150-fixed-zero-quote-rejected.md) | deals_analyze_deal fixed-delivery 拒绝 deals_quote 合法的 0 元含税报价 | 2026-12-22 |
| [BUG-151](BUG-151-fixed-rules-range-unvalidated.md) | fixedDelivery.rules 阈值未做 RULE_LIMITS 校验：floorMarginBps=-1000 把 不能接 翻成 能接 | 2026-12-22 |
| [BUG-152](BUG-152-fixed-historybaseline-partial-throw.md) | analyze-schema 的 historyBaseline 没有 required：schema-valid 的部分对象让 fixed-delivery 在 BigInt(undefined) 抛错 | 2026-12-22 |
| [BUG-165](BUG-165-tm-average-is-not-peak.md) | time-material 用 totalPayroll/maxMonths 的月均当峰值：多角色工期不等时垫资被低估并翻 verdict | 2026-12-22 |
| [BUG-166](BUG-166-trade-danger-clause-still-can-accept.md) | trade-epc 的 danger 级必须谈条款不进 verdict：背靠背账期差 31 天或质保金>0 仍判 能接 | 2026-12-22 |
| [BUG-167](BUG-167-composite-unlocked-profit-verdict.md) | composite 未锁子包 0→−1 分就翻转顶层 verdict（hasLossLeader/hasUnlockedPositive 用全包而非实锁口径） | 2026-12-22 |
| [BUG-168](BUG-168-general-null-funding-days.md) | general-fallback 的 knownFundingDays=null 被静默当作 0 融资：缺关键口径仍判 能接 | 2026-12-22 |
| [BUG-169](BUG-169-saas-financing-self-consistency.md) | recurring-saas 的 financing 未计入自身垫资基数：peakCashOut 比自身 cashflow 最低点少 281163 分，floor=4520 能接应为 不能接 | 2026-12-22 |
| [BUG-136](BUG-136-l1-date-whitespace.md) | L1 frontmatter 带引号空白日期原样透传：未来接触通过 date <= asOf 字符串比较，停滞风险从待核实变「未见异常」 | 2026-12-22 |
| [BUG-137](BUG-137-remote-frontmatter-comment.md) | 远端缓存 frontmatter 不剥 YAML 行内注释：readOnlyVerified: false 被读成 true | 2026-12-22 |
| [BUG-138](BUG-138-mapped-stagemap-prototype.md) | 映射 stageMap 走原型链：stage="constructor" 变 Object 函数，deals_snapshot 报 written 却写出自读无效的快照 | 2026-12-22 |
| [BUG-140](BUG-140-preview-warranty-clamp.md) | previewPastedQuote 把用户明说的质保 30 年/垫资 5000 天静默截到 20 年/3650 天（sandbox 合法上限 100/36500），预演判定从不能接翻成有条件接 | 2026-12-22 |
| [BUG-141](BUG-141-stagnation-unattributed-interaction.md) | 互动态里无法归属的坏行（商机ID 为空）不降级停滞风险：仍按更早的有效接触判「已发现」 | 2026-12-22 |
| [BUG-153](BUG-153-csv-extra-duplicate-header.md) | CSV 重复的「额外列」表头会整表拒绝，等价 xlsx 忽略额外列可读（同一张表两路径差分） | 2026-12-22 |
| [BUG-154](BUG-154-mapped-xlsx-evidence-columns.md) | 映射后的 xlsx 证据 columns 只列未映射列（["F"]），5 个映射源列字母全丢 | 2026-12-22 |
| [BUG-155](BUG-155-autodraft-duplicate-column.md) | autoDraftColumnMapping 子串兜底把 id/name 或 name/customer 映到同一列，仍标 mapped | 2026-12-22 |
| [BUG-156](BUG-156-l1caps-low-year.md) | enforceL1FetchCaps 的 Date.UTC 把四位低年份 asOf 判无效，所有 L1 候选被丢弃（BUG-022 邻接） | 2026-12-22 |
| [BUG-161](BUG-161-weekly-no-overlap-no-change.md) | 有基线快照但与当前商机表无交集时，周环比 available=true / changes=[]，render 仍宣称「金额和阶段都没有变化」 | 2026-12-22 |
| [BUG-162](BUG-162-v2-anchor-none-matter-kind.md) | schemaVersion 2 deal-canvas 的 anchorType=none（默认）折叠成 matterKind=quote：无锚定通用单据分析在侧栏显示「报价」字标 | 2026-12-22 |
| [BUG-163](BUG-163-ledger-symlink-blind.md) | 数据表经数据目录内符号链接提供时 loadTable 正常读、ledgerSignature 却不含它：改金额后指纹不变，漂移检测不报 | 2026-12-22 |
| [BUG-170](BUG-170-quarter-signature-drift.md) | 显式 quarter 的 deals_overview / ?quarter= host snapshot 与 deals_health/deals_quote 的 quarterForSignature 各算一套：同一账本同一 asOf 被判「底表已变」 | 2026-12-22 |
| [BUG-171](BUG-171-signature-large-file-mtime.md) | 合法 >2MiB 表的 ledgerSignature 只哈希 size+mtime 不读内容：同大小且 mtime 保留的改额不触发漂移 | 2026-12-22 |
| [BUG-172](BUG-172-positive-personday-badge.md) | 首页报价警报把高于历史中位数的人天偏差写成「人天偏低 +62.50%」（方向反了） | 2026-12-22 |
| [BUG-173](BUG-173-signature-snapshot-blind.md) | ledgerSignature 不含 快照/*.json：新增周快照使周环比从不可用变可用、结论改变，但指纹不变 | 2026-12-22 |
| [BUG-174](BUG-174-duplicate-snapshot-tie.md) | 两份同 capturedAt 的有效快照被静默取文件名字典序最后一份：周环比基线随文件名变而变，无 unknown | 2026-12-22 |
| [BUG-130](BUG-130-sandbox-prefill-comma-wan.md) | 粘贴预演认「1,250 万」但「打开沙盒」预填仍截成 250 万（BUG-106 同源残留） | 2026-12-22 |
| [BUG-131](BUG-131-custom-off-active-source.md) | 已关闭的自定义 MCP（phase=disconnected）仍被列为活跃只读来源，来源数多算 | 2026-12-22 |
| [BUG-132](BUG-132-ledger-quick-refresh-stale.md) | 侧栏账本 dock 的「重新读取」只刷新 fusion store，不刷新首页三问：点了仍显示旧快照且无 stale 提示 | 2026-12-22 |
| [BUG-148](BUG-148-refresh-okfalse-clears-last-good.md) | 刷新收到 HTTP 200 的 ok:false 响应时清空上一次成功快照，失去 stale 展示 | 2026-12-22 |
| [BUG-177](BUG-177-config-draft-loss.md) | ConfigHub「高级与 AI 代配」Tab 的 AI / 自定义 MCP 表单草稿切换 Hub Tab 即被静默卸载清空 | 2026-12-22 |
| [BUG-178](BUG-178-evidence-focus-no-expand.md) | docked 证据抽屉先看「金额缺口」再点 gap-hero 警报「看证据」：focusEvidenceId 主证据不展开（同 key 复用保留 open=false） | 2026-12-22 |
| [BUG-179](BUG-179-time-material-scale-slider-clamp.md) | time-material 合法 scaleBps=50000 超出 deal-canvas 滑块 max=20000：真 Chrome 把滑块值截成 20000 而标签仍显示 500% | 2026-12-22 |
| [BUG-180](BUG-180-home-refresh-epoch-race.md) | HomeView.load() 与 store.forceRefresh() 两条刷新链无共享 epoch：慢的旧响应覆盖后发起的较新快照 | 2026-12-22 |
| [BUG-181](BUG-181-client-hooks-initial-effect.md) | tests/helpers/client-hooks.ts 的 mount() 首次挂载永不执行 useEffect（[] effect 也永远不跑），状态机测试静默失效 | 2026-12-22 |
| [BUG-129](BUG-129-bug-archive-not-atomic.md) | bug:archive 非原子：归档后 backlog:verify 失败时已把已修卡移出活跃区 | 2026-12-22 |
| [BUG-143](BUG-143-check-runtime-pin-gap.md) | check:runtime 新接入的 probe:dsh-contract 不在接线 pin 清单里（删掉全绿）；同一 pin 的 CI 正则也接受 `pnpm check:full \|\| true` | 2026-12-22 |
| [BUG-144](BUG-144-knownbug-scan-gap.md) | knownBug 门禁只扫行首字面量：表达式形式或常量 ID 的 knownBug 对 verify 与 archive 完全不可见 | 2026-12-22 |
| [BUG-145](BUG-145-module-specifier-template-import.md) | moduleSpecifiers 看不见模板字面量动态 import：宿主写 import(`left-pad`) 仍 verify 绿，绕过零外部 npm 包边界 | 2026-12-22 |
| [BUG-146](BUG-146-contract-map-fake-command.md) | 合同账只验命令形状：唯一证据换成 package.json 不存在的 `pnpm no-such-script-xyz` 仍 verifyContractTestMap 0 problems | 2026-12-22 |
| [BUG-147](BUG-147-reference-style-link-unchecked.md) | checkLinks 不查 Markdown 引用式链接：docs 加两条引用式死链后 verify 仍 exit 0 | 2026-12-22 |
| [BUG-139](BUG-139-symlink-session-evidence-404.md) | config.dataDir 经符号链接时 deals_analyze_deal 证据芯片 evidenceRouteCompatible=true 但 /deals-butler/evidence 404 | 2026-12-22 |
| [BUG-142](BUG-142-scan-l1caps-asof.md) | deals_scan 的 l1Caps 基准日永远是今天（工具无 asOf），与 deals_health(asOf=...) 的 L1 封顶口径不一致 | 2026-12-22 |
| [BUG-159](BUG-159-write-verb-gaps.md) | 写动作动词分类器仍漏 8 个写动词（mark_deal_won/complete_task/enable_user/disable_user/accept_offer/renew_contract/confirm_order/claim_lead） | 2026-12-22 |
| [BUG-160](BUG-160-evidence-slice-12.md) | deals_analyze_deal 静默截断 evidence 数组到前 12 条：第 13 条起不校验、不返回、也无 unknowns/truncated 提示 | 2026-12-22 |
| [BUG-164](BUG-164-fixed-rules-file-ignored.md) | deals_analyze_deal fixed-delivery 不读工作区 规则.json：同一报价 deals_quote 判 不能接、analyze 判 能接 | 2026-12-22 |
| [BUG-175](BUG-175-analyze-evidence-checks.md) | deals_analyze_deal 结果缺合同要求的 evidenceChecks（按文件 checks/verified/failed/reasons）与原文 sha256 指纹 | 2026-12-22 |
| [BUG-176](BUG-176-session-evidence-ring-eviction.md) | 会话级 evidence 512 ring 淘汰（或重启）后，早先 analyze 的 verified 芯片 evidenceRouteCompatible=true 却 404 EVIDENCE_NOT_FOUND | 2026-12-22 |
| [BUG-157](BUG-157-symlink-alias-compat.md) | 指向默认数据目录的符号链接别名作为 dataDir 时 evidenceRouteCompatible 误判 false（BUG-073 残留变体） | 2026-12-22 |
| [BUG-158](BUG-158-operations-missing-analyze.md) | docs/operations/OPERATIONS.md 的「工具」表缺 deals_analyze_deal（注册 6 个只列 5 个） | 2026-12-22 |
| [BUG-182](BUG-182-ledger-refresh-wiring-gap.md) | BUG-132 的页面回归守卫未接入 check:runtime/CI | 2026-12-22 |
| [BUG-183](BUG-183-verification-digest-backlog-gap.md) | verification digest 未覆盖 _backlog 文本与 .gitignore | 2026-12-22 |
| [BUG-184](BUG-184-dist-no-agents-assertion-gap.md) | TGZ 无内部 AGENTS 缺自动断言 | 2026-12-22 |
| [BUG-185](BUG-185-tm-billing-cycle-peak-inflated.md) | time-material 等工期且 billingCycleDays 超过合同月数时峰值被放大 12 倍，能接判成不能接 | 2026-12-23 |
| [BUG-186](BUG-186-saas-accept-with-must-negotiate-clauses.md) | recurring-saas 存在必须谈条款时仍判 能接（同一结果自相矛盾） | 2026-12-23 |
| [BUG-187](BUG-187-time-material-accept-with-must-negotiate-clauses.md) | time-material 存在必须谈条款时仍判 能接（同一结果自相矛盾） | 2026-12-23 |
| [BUG-188](BUG-188-milestone-mfg-accept-with-must-negotiate-clauses.md) | milestone-mfg 存在必须谈条款时仍判 能接（同一结果自相矛盾） | 2026-12-23 |
| [BUG-189](BUG-189-general-fallback-accept-with-must-negotiate-clauses.md) | general-fallback 存在必须谈条款时仍判 能接（同一结果自相矛盾） | 2026-12-23 |
| [BUG-190](BUG-190-composite-accept-with-must-negotiate-clauses.md) | composite 存在必须谈条款时仍判 能接（同一结果自相矛盾） | 2026-12-23 |
| [BUG-191](BUG-191-general-fallback-null-funding-days-patch-upgrade.md) | general-fallback 的 knownFundingDays=null 经画布杠杆 patch fundingDays=0 从 待核实 升格 能接 | 2026-12-23 |
| [BUG-193](BUG-193-recurring-saas-multiyear-peak-understated.md) | recurring-saas 多年锁约且年度净贡献为负时 peakCashOut 只算首年，小于自身 cashflow 最低点 | 2026-12-23 |
| [BUG-194](BUG-194-composite-locked-peak-vs-cashflow-mixed-basis.md) | composite 含未锁子包时 peakCashOut 按实锁口径而 cashflow 仍计入未锁子包，峰值小于自身最低累计 | 2026-12-23 |
| [BUG-208](BUG-208-mfg-breakdown-unit-surcharge-drift.md) | milestone-mfg breakdown 的「税费与融资」行用单台舍入的 unitSurcharge×qty，breakdown 合计 ≠ revExVat | 2026-12-23 |
| [BUG-192](BUG-192-weekly-stage-outside-rules-swallowed.md) | 周环比把不在规则内的新阶段（probabilityBps=null）静默吞掉，仍渲染 金额和阶段都没有变化 | 2026-12-23 |
| [BUG-195](BUG-195-mapped-amount-parser-narrower-than-standard.md) | 数据源映射后的金额解析器不认 1.2E+6 与 1200元：标准路径合法的金额在映射后变空、行失效 | 2026-12-23 |
| [BUG-196](BUG-196-l1-mid-heading-excerpt-not-literal.md) | L1 段落中间出现 # 标题行时摘录被拼成原文不存在的字符串，整份 L1 证据降为待核实 | 2026-12-23 |
| [BUG-197](BUG-197-l1-duplicate-opportunity-row-skip.md) | L1 归属按未去重商机行匹配：重复商机 ID 被判匹配到多个商机，整份 L1 被 skipped | 2026-12-23 |
| [BUG-198](BUG-198-remote-unit-parse-blocks-whole-table.md) | 远端 L0 前 3 行一个金额解析错误就按单位守卫整表跳过（本地同表只坏一行） | 2026-12-23 |
| [BUG-199](BUG-199-remote-duplicate-extra-header-blocks.md) | 远端 L0 重复额外列表头仍整表跳过，本地同表按 BUG-153 已忽略 | 2026-12-23 |
| [BUG-200](BUG-200-snapshot-exists-symlink-read-outside.md) | captureSnapshot 的 EEXIST 分支跟随数据目录外符号链接读取并回显快照 count | 2026-12-23 |
| [BUG-209](BUG-209-foreign-currency-alias-gap.md) | 外币列别名漏识别：金额（万美金/万港元/万新币/万越南盾）被 autoDraft 当人民币万元 | 2026-12-23 |
| [BUG-210](BUG-210-csv-extra-only-row-unknown-drift.md) | CSV 仅额外列有内容的行被保留为无效商机行，xlsx 同表会跳过 → CSV 多出 unknown | 2026-12-23 |
| [BUG-211](BUG-211-snapshot-tie-health-reason-lost.md) | deals_health 的 Pipeline 虚高 unknown 不接 snapshot tie 原因：仍说 没有早于当天的快照 | 2026-12-23 |
| [BUG-212](BUG-212-remote-dup-first-invalid-still-used.md) | 远端 L0 重复 ID 的首行金额坏时，后一行重复仍被采信（本地重复 ID 只取第一行） | 2026-12-23 |
| [BUG-201](BUG-201-evidence-id-verified-collision.md) | evidenceId 不含 verified：同一 id 在快照与 analyze 核验相反，待核实芯片被路由打开成已核验高亮 | 2026-12-23 |
| [BUG-207](BUG-207-analyze-fixed-delivery-drops-quote-unknowns.md) | deals_analyze_deal fixed-delivery 丢掉 quote-core 的 unknowns（100% 委托同口径不成立） | 2026-12-23 |
| [BUG-213](BUG-213-evidence-compat-nested-alias-false.md) | evidenceRouteCompatible 残余假阴性：默认 dataDir 在 workspace 子目录、显式 dataDir 是它的符号链接别名时路由 200 却标 false | 2026-12-23 |
| [BUG-214](BUG-214-analyze-evidence-404-after-host-restart.md) | Host 重启后持久化 evidenceRouteCompatible:true 的 analyze 证据芯片永久 404（BUG-176 只修了 512 ring） | 2026-12-23 |
| [BUG-216](BUG-216-analyze-schema-untyped-two-fields.md) | deals_analyze_deal 模型可见 schema 仍有 2 个无 type 字段、数字无上下界：DSH validator 通过的参数会在 execute 里抛范围错 | 2026-12-23 |
| [BUG-217](BUG-217-analyze-render-drops-evidence-checks.md) | deals_analyze_deal 的 render 文本不输出 evidenceChecks / sources / sha256：BUG-175 只补了结构化 value | 2026-12-23 |
| [BUG-218](BUG-218-datadir-claim-only-two-tools.md) | DATA-CONTRACT 说 deals_* 返回的数据目录可用于核对，但 overview/health/quote/snapshot 都不返回 dataDir | 2026-12-23 |
| [BUG-243](BUG-243-overview-chips-miss-weekly-recon-evidence.md) | deals_overview presentationMeta 的 evidenceChips 漏掉周环比/应收对账证据（未达 12 上限也漏） | 2026-12-23 |
| [BUG-244](BUG-244-analyze-rules-used-but-not-reported.md) | deals_analyze_deal 用了工作区 规则.json，但 sources.read 为空、无 rulesSource/rulesWarnings | 2026-12-23 |
| [BUG-202](BUG-202-desk-view-request-focus-reverts.md) | 决策研判的一次性 viewRequest 聚焦在 completeViewRequest 后被会话锚点立刻夺回 | 2026-12-23 |
| [BUG-203](BUG-203-config-rules-draft-lost-on-tab-switch.md) | 配置中心「业务规则口径」Tab 的规则草稿在切 Tab 或关 Hub 后静默清空（BUG-177 同类剩余） | 2026-12-23 |
| [BUG-204](BUG-204-home-refresh-stuck-loading.md) | 顶栏「重新读取」在 epoch 丢弃 + identity 订阅下永久卡在 loading（按钮 disabled） | 2026-12-23 |
| [BUG-219](BUG-219-home-quick-ask-draft-lost-on-nav.md) | 首页「快捷追问」输入切到「本周节奏」再回来就清空 | 2026-12-23 |
| [BUG-220](BUG-220-desk-switcher-drops-session-anchor.md) | 决策研判 switcher 只列前 3 条：会话锚点落在窗口外时 0 个 aria-selected tab，点走后再也回不去 | 2026-12-23 |
| [BUG-205](BUG-205-desk-gap-null-rendered-zero.md) | 决策研判 / 会话脉冲把缺失缺口显示成 0 万（首页正确显示「缺失」） | 2026-12-23 |
| [BUG-206](BUG-206-attention-length-false-deal-count.md) | attention.length 被当已发现风险单数：风险单超 5 时客户面显示 5、flaggedDealCount 是 6 | 2026-12-23 |
| [BUG-215](BUG-215-canvas-truncated-not-consumed.md) | dealsCanvas 8 KiB 裁剪后 meta.truncated 无人消费：50 条 unknowns 被丢 41 条，画布只显示 9 条且无提示 | 2026-12-23 |
| [BUG-236](BUG-236-gap-coverage-title-duplicated-by-amount.md) | 首页/研判卡「缺口候选」中英双语都重复 byAmount：「缺口候选（按金额）按金额」/「Gap candidate deals (by amount)by amount」 | 2026-12-23 |
| [BUG-240](BUG-240-client-sandbox-hides-zero-quote.md) | 合法 0 元 / 0 人天报价在客户端沙盒里整块消失（normalizeQuoteCalcInput 用 isPosInt） | 2026-12-23 |
| [BUG-241](BUG-241-priority-alert-vs-hero-quote-mismatch.md) | 首页 priorityAlerts 与 hero 卡片选出的「最紧急报价」相反（null 毛利报价） | 2026-12-23 |
| [BUG-242](BUG-242-cockpit-null-margin-shown-zero.md) | cockpit-dock 报价档案把 null 真实毛利率显示成 0.00% | 2026-12-23 |
| [BUG-221](BUG-221-knownbug-import-alias-unseen.md) | knownBug 经 import alias 改名后 test-architecture 完全看不见，过期 xfail 可静默残留 | 2026-12-23 |
| [BUG-222](BUG-222-source-digest-skips-any-lib-dir.md) | verification sourceDigest 在任意深度静默跳过名为 lib 的目录：src/lib/extra-source.ts 新增不改变 digest，verify 仍绿 | 2026-12-23 |
| [BUG-223](BUG-223-module-specifier-comment-before-paren.md) | moduleSpecifiers 漏掉 import/* 注释 */("left-pad")：注释放在 import 与左括号之间时零外部依赖边界被绕过 | 2026-12-23 |
| [BUG-224](BUG-224-bug-index-marker-removal-disables-check.md) | 删掉 bugs README 的 bug-index 标记后，「活跃 bug 索引只能链接活跃卡」检查静默关闭 | 2026-12-23 |
| [BUG-225](BUG-225-hygiene-misses-dist-dir.md) | hygiene 不看 _dist：git add -f _dist/force-added.txt 后 hygiene 0 problems、verify 绿 | 2026-12-23 |
| [BUG-226](BUG-226-agent-note-tilde-fence-required-section.md) | Agent Note 的 required section 可以藏在 ~~~ 围栏里：linesOutsideFences 只认 ``` 开头，缺 ## Decision 也过 | 2026-12-23 |
| [BUG-227](BUG-227-run-tests-zero-tests-exit-green.md) | run-tests 在 0 个测试时也算绿：glob 不匹配 → health: tests 0/0 … exit 0 | 2026-12-23 |
| [BUG-228](BUG-228-test-naming-skips-helpers-dir.md) | checkTestNaming 整段跳过 tests/helpers：tests/helpers/untagged.test.ts 无 type 段 verify 绿且会被 node --test 执行 | 2026-12-23 |
| [BUG-235](BUG-235-deals-agent-sees-cua-run-code.md) | deals agent 模型可见工具含 cua_run_code：只读 preset 工具面契约被违反，harness-smoke 的 forbidden 列表漏掉它 | 2026-12-23 |
| [BUG-237](BUG-237-page-inspect-help-fixture-count-stale.md) | page-inspect --help / probes/README / 合同测试标题仍说 5 个（差 2 个）或 2 个 fixture，实际 page-states 跑 4 个 | 2026-12-23 |
| [BUG-238](BUG-238-page-inspect-fixture-data-dir-conflict.md) | page-inspect 同时给 --fixture 和 --data-dir 不报错，静默忽略 --data-dir（exit 0） | 2026-12-23 |
| [BUG-229](BUG-229-dc06-snapshot-only-write-not-asserted.md) | CONTRACT-TEST-MAP DC-06 把「只写 快照/」记成已断言，实际加写界外文件仍全绿 | 2026-12-23 |
| [BUG-230](BUG-230-check-full-docs-miss-ledger-refresh.md) | check:full 的文档组成漏掉刚接入的 probe:ledger-refresh（README 还漏 probe:dsh-contract） | 2026-12-23 |
| [BUG-231](BUG-231-readme-stale-skill-probe-list.md) | README 目录结构表仍写 3/6 个开发技能、2/16 个探针 | 2026-12-23 |
| [BUG-232](BUG-232-evidence-signature-file-count-stale.md) | EVIDENCE 的 ledgerSignature 覆盖文件数仍是 20，源码已 24 + 快照 + 缓存/L1 | 2026-12-23 |
| [BUG-233](BUG-233-six-vs-seven-archetype-count.md) | 「6 类商业形态」与 7 个 archetypeId（schema enum）不一致 | 2026-12-23 |
| [BUG-234](BUG-234-architecture-tree-missing-26-files.md) | ARCHITECTURE「仓库与包结构」树漏 26 个现行源码文件 | 2026-12-23 |
| [BUG-239](BUG-239-operations-dangling-pending-card-link.md) | OPERATIONS 说英文模式未翻译「见 待落地 卡」，但该卡不存在 | 2026-12-23 |
| [BUG-245](BUG-245-autodraft-cn-unit-multiplier-mismatch.md) | autoDraftColumnMapping把亿元/千元/百万元按元或万元静默缩放 | 2026-12-23 |
| [BUG-246](BUG-246-autodraft-fx-symbols-and-currencies-gap.md) | 外币符号与币种别名漏检，$/€/£/印尼盾/新西兰元等按人民币通过干跑 | 2026-12-23 |
| [BUG-247](BUG-247-trade-epc-cashflow-peak-omit-financing.md) | trade-epc现金流与峰值垫资漏算融资成本，终点≠netProfit且peak<-netProfit | 2026-12-23 |
| [BUG-248](BUG-248-composite-trade-epc-peak-understated.md) | composite含trade-epc子包时峰值小于自身cashflow最低点与-netProfit | 2026-12-23 |
| [BUG-249](BUG-249-trade-epc-breakdown-rebate-conservation.md) | trade-epc breakdown把已锁返点记为正数，合计=revExVat+2×返点 | 2026-12-23 |
| [BUG-250](BUG-250-composite-drops-mfg-and-general-financing.md) | composite静默丢弃milestone-mfg与general-fallback子包融资成本 | 2026-12-23 |
| [BUG-251](BUG-251-general-fallback-stress-flips-below-floor-flag.md) | general-fallback压力预留滑块把belowFloorEvenBeforeUnknowns翻真并判不能接 | 2026-12-23 |
| [BUG-252](BUG-252-recurring-saas-zero-burden-null-payback-reject.md) | recurring-saas零前置缺口且盈利72.78%却因月均贡献舍入为0判不能接 | 2026-12-23 |
| [BUG-253](BUG-253-fixed-delivery-scope-null-verified-confidence.md) | fixed-delivery在scopeDefined为null时仍返回confidence=已证实 | 2026-12-23 |
| [BUG-254](BUG-254-milestone-mfg-beq-zero-with-unrecovered-nre.md) | milestone-mfg存在未覆盖NRE固定亏损时仍返回breakEvenQty=0 | 2026-12-23 |
| [BUG-255](BUG-255-trade-epc-full-advance-back-to-back-danger.md) | trade-epc客户100%预付零垫资仍触发backToBackTerms danger降级 | 2026-12-23 |
| [BUG-256](BUG-256-money-median-integer-overflow.md) | money.ts medianInteger对合法安全整数数组相加溢出抛错 | 2026-12-23 |
| [BUG-257](BUG-257-history-stress-threshold-rounding-drift.md) | quote-core与session-matter-core历史人天偏差压力触发口径分裂 | 2026-12-23 |
| [BUG-258](BUG-258-preview-pasted-quote-null-margin-zero.md) | previewPastedQuote把null毛利率静默强转为0 | 2026-12-23 |
| [BUG-259](BUG-259-standard-opp-table-overridden-by-mapping.md) | 标准中文商机表仍被数据源映射覆盖：金额放大10000倍或整表被拒 | 2026-12-23 |
| [BUG-260](BUG-260-rules-symlink-escape-signature-blind.md) | loadRules跟随越界符号链接读规则，且ledgerSignature对修改盲视 | 2026-12-23 |
| [BUG-261](BUG-261-health-broken-csv-masked-by-l1.md) | 信号或互动态CSV损坏但有L1文件时，单商机健康度仍判健康且未见异常 | 2026-12-23 |
| [BUG-262](BUG-262-contract-duplicate-id-double-counted.md) | 合同表重复合同ID静默累加双算已签金额，缺口被无警告抹平 | 2026-12-23 |
| [BUG-263](BUG-263-pipeline-inflation-rounding-false-positive.md) | Pipeline虚高涨幅先四舍五入再比阈值，14.999999%误报已发现 | 2026-12-23 |
| [BUG-264](BUG-264-deals-analyze-deal-schema-unsupported-min-max.md) | deals_analyze_deal schema含DSH 0.3.0-rc.4不支持的上下界关键字 | 2026-12-23 |
| [BUG-265](BUG-265-analyze-clipped-excerpt-poisons-home-evidence.md) | analyze写入截断摘录后永久污染首页已核验快照证据为verified:false | 2026-12-23 |
| [BUG-266](BUG-266-toolview-analyze-evidence-missing-session-scope.md) | 工具视图打开研判证据未传scope=session，重启后仍返EVIDENCE_NOT_FOUND | 2026-12-23 |
| [BUG-267](BUG-267-guard-policy-proto-key-fail-open.md) | normalizeGuardPolicy用{}存作用域与哈希：__proto__键触发整表清空fail-open | 2026-12-23 |
| [BUG-268](BUG-268-guard-glob-grep-read-missing-arg-bypass.md) | 只读守卫对glob/grep/read缺省或非字符串路径及pattern/glob越界参数放行 | 2026-12-23 |
| [BUG-269](BUG-269-analyze-fixed-merged-unknowns-dropped-from-canvas.md) | deals_analyze_deal自动合并的fixed-delivery未知项未回写画布且仍标已证实 | 2026-12-23 |
| [BUG-270](BUG-270-analyze-fixed-quote-unknowns-key-order-drop.md) | deals_analyze_deal按JSON.stringify键序匹配报价：重排键序丢弃quote.unknowns | 2026-12-23 |
| [BUG-271](BUG-271-analyze-composite-fixed-child-ignores-rules-json.md) | deals_analyze_deal的composite内含fixed-delivery子包忽略规则.json翻转判定 | 2026-12-23 |
| [BUG-272](BUG-272-overview-render-drops-figures-zero-or-partial-gap.md) | renderOverview在gapCents为0或null时丢弃已签/高置信/目标金额 | 2026-12-23 |
| [BUG-273](BUG-273-render-quotes-null-delta-and-health-healthy-lossy.md) | renderQuotes将null偏差渲染为+（缺失）；renderHealth健康单丢信息及待核实证据 | 2026-12-23 |
| [BUG-274](BUG-274-deal-canvas-slider-bounds-clamp.md) | deal-canvas五形态13个滑块窄于引擎合法域，拖动夹断并翻转结论 | 2026-12-23 |
| [BUG-275](BUG-275-overview-delta-null-rendered-zero.md) | OverviewSection把周环比溢出deltaCents=null渲染成+¥0 | 2026-12-23 |
| [BUG-276](BUG-276-desk-dossier-null-amounts-zero.md) | 研判台/伴读台/会话账本把缺失逾期/回款/商机金额渲染成0万或¥0 | 2026-12-23 |
| [BUG-277](BUG-277-preflight-sandbox-ignores-terms-advance.md) | 粘贴预演忽略账期与首付，与打开的沙盒口径与结论漂移 | 2026-12-23 |
| [BUG-278](BUG-278-sandbox-zero-quote-opens-dirty.md) | 合法0元与不足100元报价在报价沙盒首开即脏且禁用带入会话 | 2026-12-23 |
| [BUG-279](BUG-279-sandbox-stress-preset-caps-funding.md) | 沙盒压测预设硬截断垫资至1095天，高账期单压测毛利反升至85.89% | 2026-12-23 |
| [BUG-280](BUG-280-handoff-drafts-drop-modified-levers.md) | 沙盒「带入会话」漏人天杠杆，画布「带回对话」漏全部已调杠杆 | 2026-12-23 |
| [BUG-281](BUG-281-home-loading-stuck-on-malformed-refresh.md) | forceRefresh收到畸形JSON抢跑后Home刷新永久卡在loading=true | 2026-12-23 |
| [BUG-282](BUG-282-connector-unit-confirmed-stale-on-switch.md) | connector-model切换映射单位不清unitConfirmed，状态与倍率差一万倍 | 2026-12-23 |
| [BUG-283](BUG-283-connector-reconnect-stale-turn-override.md) | 官方连接器重连不清理sourceToggleOverrides，下次同步静默翻回禁用 | 2026-12-23 |
| [BUG-284](BUG-284-connector-remote-server-unknown-state-connected.md) | mapRemoteServerRows把error/connecting/disconnected远端MCP全标connected | 2026-12-23 |
| [BUG-285](BUG-285-canvas-truncated-unknowns-kpi-mismatch.md) | deal-canvas裁剪unknowns后同屏KPI显示1、待核实列表显示5 | 2026-12-23 |
| [BUG-286](BUG-286-desk-inline-evidence-scope-dep.md) | InlineEvidenceViewer的useEffect漏写scope依赖，跨作用域同ID不重拉 | 2026-12-23 |
| [BUG-287](BUG-287-xlsx-date1904-uppercase-bypass.md) | xlsx的date1904="TRUE"大小写漏拦，所有日期静默偏移4年零1天 | 2026-12-23 |
| [BUG-288](BUG-288-xlsx-numfmt-escaped-quote-misclassify.md) | xlsx自定义数字格式含转义引号时误判为百分比或日期，篡改金额 | 2026-12-23 |
| [BUG-289](BUG-289-xlsx-inlinestr-rph-ruby-leak.md) | xlsx内联字符串inlineStr未剥离rPh注音，与sharedStrings结果不一致 | 2026-12-23 |
| [BUG-290](BUG-290-l1-opportunity-substring-collision.md) | L1商机ID/别名子串匹配碰撞：OPP-10错归到OPP-1或整份跳过 | 2026-12-23 |
| [BUG-291](BUG-291-l1-hr-swallows-markdown-body.md) | L1文件首行是Markdown分隔线---时吞掉整段正文和风险信号 | 2026-12-23 |
| [BUG-292](BUG-292-l1-code-fence-hash-as-heading.md) | L1把代码围栏内的#注释误当标题，导致误归属商机并破坏首段摘录 | 2026-12-23 |
| [BUG-293](BUG-293-mapped-wan-strips-yuan-and-mid-token-symbols.md) | 映射unit:wan时剥离“元”字将12.34元放大10000倍；money.ts剥离中间符号 | 2026-12-23 |
| [BUG-294](BUG-294-remote-cache-fresh-on-skip-and-bad-meta-trust.md) | 远端缓存表被跳过仍标fresh，非法fetchedAt在冲突仲裁中赢过asOf | 2026-12-23 |
| [BUG-295](BUG-295-csv-trailing-garbage-after-closing-quote.md) | CSV闭合引号后拼接尾随字符与字段内裸引号被静默吞并成合法数据 | 2026-12-23 |
| [BUG-296](BUG-296-yaml-inline-comment-escaped-quote-truncate.md) | stripYamlInlineComment不识别转义引号，截断L1与远端frontmatter值 | 2026-12-23 |
| [BUG-297](BUG-297-l1caps-whitespace-date-sort-drops-newer.md) | enforceL1FetchCaps按未去空白日期排序，丢弃较新文档保留更旧文档 | 2026-12-23 |
| [BUG-298](BUG-298-xlsx-zip-local-header-crc-ignored.md) | xlsx的readZip不校验本地文件头加密位与CRC32，静默读取篡改ZIP | 2026-12-23 |
| [BUG-299](BUG-299-export-overlay-stdio-dup-secret-echo.md) | export-overlay的stdio空命令与重复server分支原样回显疑似明文密钥 | 2026-12-23 |
| [BUG-300](BUG-300-export-overlay-cred-header-silent-drop.md) | export-overlay静默吞掉空凭据引用、无凭据Header与URL密钥参数 | 2026-12-23 |
| [BUG-301](BUG-301-inherit-external-provider-pkg-traversal.md) | default-model-inherit未拦pkgName路径穿越与目标凭据软链 | 2026-12-23 |
| [BUG-302](BUG-302-build-dist-stale-lib-and-symlink-omitted-sums.md) | build-plugin不清旧lib/且build-dist打包软链却从SHA256SUMS漏掉 | 2026-12-23 |
| [BUG-303](BUG-303-nested-lib-dir-skips-verify-and-test-arch.md) | verify/test-architecture/verification-current在任意深度跳过lib/ | 2026-12-23 |
| [BUG-304](BUG-304-knownbug-scan-bypass-also-bypasses-archive.md) | knownBug扫描漏解构/计算属性/重导出与evaluateKnownBug，可带活归档 | 2026-12-23 |
| [BUG-305](BUG-305-module-specifiers-and-client-node-builtin-bypass.md) | module-specifiers漏模板/别名/内置模块，client放行node: | 2026-12-23 |
| [BUG-306](BUG-306-backlog-fix-evidence-uses-repo-root-and-traversal.md) | checks/backlog.ts的fixEvidence硬编码REPO_ROOT且允许guard.path越界 | 2026-12-23 |
| [BUG-307](BUG-307-verify-preset-exec-and-exports-object-bypass.md) | verify preset黑名单漏dsh-tool-exec，exports对象不校验存在性 | 2026-12-23 |
| [BUG-308](BUG-308-contract-map-command-and-uncovered-bypass.md) | contract-map跳过pnpm exec/链式命令/glob并放行--占位符 | 2026-12-23 |
| [BUG-309](BUG-309-agent-notes-inline-backticks-hide-sections.md) | agent-notes把单行反引号当围栏开头，屏蔽后续违禁节 | 2026-12-23 |
| [BUG-310](BUG-310-hygiene-misses-credentials-yaml-and-uppercase-ext.md) | hygiene.ts漏检.credentials.yaml、.js.map及大写.PEM/.LOG/.TGZ | 2026-12-23 |
| [BUG-311](BUG-311-run-tests-all-skipped-green-and-xfail-empty-expect.md) | run-tests全skip退出0，xfail.ts空串expectError吞无关崩溃 | 2026-12-23 |
| [BUG-313](BUG-313-workflow-validator-malformed-depends-on-throws.md) | validateMultiRoleWorkflowSpec 缺失/非数组 dependsOn 或非对象 step 直接抛 TypeError，拿不到结构化 ValidationIssue | 2026-12-25 |
| [BUG-314](BUG-314-dsh-subset-schema-validator-false-accept.md) | assertDshSubsetObjectSchema 放行 11 类真实 DSH assertObjectJsonSchema 会拒的 workflow outputSchema（关键字错位/enum/const/annotation） | 2026-12-25 |
| [BUG-315](BUG-315-evaluation-accounting-conservation-empty-arrays-bypass.md) | assertValidEvaluationResult 在 rev=0 且 breakdown/cashflow 为空时放过伪造净利，4/4 会计守恒与 accounting-conserved 假通过 | 2026-12-25 |
| [BUG-316](BUG-316-aggregate-audit-verdict-skipped-degrade-fail-open.md) | aggregate-audit-verdict 对 skipped/pending/无回执/entry degrade 返回「能接」（汇总算子 fail-open） | 2026-12-25 |
| [BUG-328](BUG-328-dsh-subset-value-validator-boundary-drift.md) | validateDshSubsetValue 与真实 DSH 值校验不一致：integer 拒 1e20 却接受 -0 | 2026-12-25 |
| [BUG-329](BUG-329-entry-clarify-empty-questions-still-dispatches.md) | 非 required-fields 入口 check 用 clarify 时 clarifyQuestions 为空，runner 仍照常派生子角色 | 2026-12-25 |
| [BUG-330](BUG-330-accounting-conserved-self-expected-archetype.md) | accounting-conserved 用 evaluation 自报 archetypeId 当 expected，单型错配/缺失时仍 pass | 2026-12-25 |
| [BUG-331](BUG-331-dryrun-estimated-llm-calls-after-block.md) | dryRunMultiRoleWorkflow 不在首个 clarify/block 波次停，estimatedLlmCalls 仍报 2 而真实 runner 0 次派生 | 2026-12-25 |
| [BUG-317](BUG-317-override-history-snapshot-64k-lockout.md) | 历史快照沿用 64 KiB 单文件上限：一次合法大保存后下一次保存/重置 500，只有 undo 能解锁 | 2026-12-25 |
| [BUG-318](BUG-318-override-check-partial-merge-wipes-sibling-fields.md) | checkOverrides 部分字段保存整条覆盖 prior，擦掉同一 check 未编辑的 severity（手术式合并漏洞） | 2026-12-25 |
| [BUG-341](BUG-341-workflow-override-extra-checks-whitelist-schema-drift.md) | studio 接受 workflow 级 extraEntryChecks/extraExitChecks 并写盘却不生效；schema 允许的 step 级 extras 反被拒 | 2026-12-25 |
| [BUG-342](BUG-342-check-overrides-invalid-types-persisted.md) | checkOverrides.enabled/severity 无类型枚举校验：enabled:"false"、severity:"banana" 被持久化却不生效 | 2026-12-25 |
| [BUG-343](BUG-343-prior-workflow-override-enabled-false-revalidation-gap.md) | 手写 enabled:false 的 workflowOverrides 经 prior 原样保留，studio 后续保存再落盘也不被拒 | 2026-12-25 |
| [BUG-344](BUG-344-override-route-content-type-origin-scheme-loose.md) | Host 保存路由 content-type 用 includes 子串匹配（text/plain; x=application/json 也 200）；Origin 只比 host 与 DSH 反代语义一致（复核撤回） | 2026-12-25 |
| [BUG-319](BUG-319-workflow-override-layer-precedence-inverted.md) | Layer 1 workflowOverrides 在 Layer 2 之后才应用，合并优先级被反转（L2 后层不赢） | 2026-12-25 |
| [BUG-320](BUG-320-layer2-workflow-id-invalid-dsh-skill-name.md) | Layer 2 workflow id 允许大写/点/下划线，成为 DSH 非法 skill 名并让整个 deals-archetypes skill 目录 reject | 2026-12-25 |
| [BUG-321](BUG-321-wf-check-invalid-workflow-silent-green.md) | wf:check 对非法 v2 workflow 假绿：坏 spec 被 loader 静默丢弃，exit 0 且无警告 | 2026-12-25 |
| [BUG-350](BUG-350-workflow-schema-version-fallthrough-bypass.md) | 改 schemaVersion 2.0.0→2.0.1 或删除即绕过全部 v2 校验，workflow 静默降级 v1（steps=[]） | 2026-12-25 |
| [BUG-345](BUG-345-registry-digest-misses-workflow-content.md) | getSignatureDigest 只哈希 workflow 的 6 个字段，steps/门禁/正文改动不改变 ledgerSignature | 2026-12-25 |
| [BUG-349](BUG-349-wf-explain-companion-replay-command-missing-flag.md) | wf:explain --companion 打印的复跑命令不带 --companion，照抄即 Unknown v2 workflow | 2026-12-25 |
| [BUG-353](BUG-353-wf-check-unknown-flag-silent-success.md) | wf:check 未知 flag / --companion 缺值静默成功：--compnion 当 dataDir 仍 exit 0 | 2026-12-25 |
| [BUG-356](BUG-356-programmatic-layer2-v2-workflow-skips-validation.md) | 编程式 Layer 2 v2 workflow 注册跳过 validateMultiRoleWorkflowSpec 且不重建 v2Summary，带环也被接受 | 2026-12-25 |
| [BUG-357](BUG-357-kernel-only-layer2-origin-builtin.md) | 只注册自定义 kernel 的 Layer 2：kernel 生效但 origin=builtin、customized=false，/deal 仍称标准口径 | 2026-12-25 |
| [BUG-359](BUG-359-blueprint-loader-swallows-rules-warning.md) | loadArchetypeBlueprints 吞掉 loadRules 的坏 JSON warning，overlayStatus=none 静默回退默认值 | 2026-12-25 |
| [BUG-325](BUG-325-post-adjuster-financing-fixed-point-undercharge.md) | costAdjusters 把 time-material/recurring-saas 拖成亏损后 financing 仍按加减项前求解，peak 涨而融资成本不涨 | 2026-12-25 |
| [BUG-326](BUG-326-fixed-delivery-bare-clause-id-cross-exit-mismatch.md) | fixed-delivery 裸内置 clause id：deals_analyze_deal 与 deals_quote 结论相反、逐条条款重复追加 | 2026-12-25 |
| [BUG-361](BUG-361-amount-header-foreign-currency-alias-still-cny.md) | classifyAmountHeader 仍把澳大利亚元/加拿大元/美圆/日圆/韩圆/英磅当人民币：unit=yuan 静默错金额 | 2026-12-25 |
| [BUG-372](BUG-372-companion-kernel-back-to-back-terms-bug-255-replay.md) | companion 自定义 trade-epc kernel 重演 BUG-255：100% 预付仍出 trade.backToBackTerms，能接→有条件接 | 2026-12-25 |
| [BUG-373](BUG-373-companion-kernel-ignores-custom-clause-when-predicate.md) | companion kernel 忽略 customClauses 的 when 谓词：false 条件条款照常触发，能接→有条件接 | 2026-12-25 |
| [BUG-374](BUG-374-companion-kernel-confidence-ignores-verified.md) | companion kernel 的 confidence 只看 evidence 数组长度、不看 verified：未核验证据被标已证实 | 2026-12-25 |
| [BUG-376](BUG-376-companion-kernel-partial-input-range-validation.md) | companion kernel 只校验 9 个字段：annualCapitalRateBps=-1000 得负融资、净利虚增，内置核会 throw | 2026-12-25 |
| [BUG-416](BUG-416-companion-kernel-clauses-missing-params.md) | companion kernel 所有 clauses 无 params，mustNegotiateText/客户端渲染退化为「—」或裸 id | 2026-12-25 |
| [BUG-417](BUG-417-companion-lock-rebate-uses-rate-not-raw-amount.md) | companion kernel 用 rebateRateBps>0 代替 rawRebate>0：rawRebate=0 仍发 lockRebate danger 并降级 | 2026-12-25 |
| [BUG-380](BUG-380-home-effective-rules-not-merged-layer1-preview-verdict-flip.md) | buildHomeSnapshot.effectiveRules 未合并 fixed-delivery Layer 1：粘贴预检 950 万显示有条件接，真实 quote 是不能接 | 2026-12-25 |
| [BUG-322](BUG-322-studio-composite-preview-missing-child-overlays.md) | 规程工作室 composite 对照试算漏传 blueprintById，忽略子单型 Layer 1 定制（预览≠落地） | 2026-12-25 |
| [BUG-323](BUG-323-shared-mode-archetype-studio-unreachable.md) | shared 模式整个 ArchetypeHubView 不可达：默认 shellMode 下 6+1 规程工作室无入口，只读分支成死代码 | 2026-12-25 |
| [BUG-324](BUG-324-studio-save-inflight-edit-loss-concurrent-save.md) | 规程工作室保存 in-flight 仍可编辑，响应回来静默清掉新草稿且编辑把 busy 清 false 允许并发保存 | 2026-12-25 |
| [BUG-360](BUG-360-toolview-start-started-at-nonexistent-dsh-field.md) | phase:start 关卡骨架读 DSH 不存在的 block.startedAt，startedAt 恒 null 所有 step 永不点亮 | 2026-12-25 |
| [BUG-364](BUG-364-inspect-opens-trajectory-not-deals-session-desk.md) | 「展开联审卷宗 →」props.inspect() 实际打开内置 trajectory 而非 deals-session-desk（DSH view 注册顺序抢占） | 2026-12-25 |
| [BUG-365](BUG-365-moq-sweep-ignores-custom-thresholds.md) | 05 MOQ 4 档扫盘表对定制阈值无感：floor 改 9000 仍按样例自带 1500/2400 显示同一结果 | 2026-12-25 |
| [BUG-367](BUG-367-config-hub-stale-snapshot-closure-rollback.md) | applyArchetypesUpdate 用旧 snapshot 闭包：保存 in-flight 期间刷新后 asOf 被回滚到旧日期，ledgerSignature 写回旧值 | 2026-12-25 |
| [BUG-382](BUG-382-toolview-useselections-unstable-empty-selector-loop.md) | toolview 的 useSessions selector 缺失 subagentCatalog 时每次返回新 []（内联 selector）→ useSyncExternalStoreWithSelector 无限重渲染 | 2026-12-25 |
| [BUG-312](BUG-312-workflow-evidence-trim-exit-gate-cache-miss.md) | 工作流证据摘录带首尾空白：预检 trim 通过但 Exit Gate 缓存未命中，正确结论被降为不能接 | 2026-12-25 |
| [BUG-332](BUG-332-workflow-evidence-chip-session-store-missing-id.md) | workflow 证据 rememberSessionEvidence 缺 evidenceId 成空操作，证据芯片打开原文必 404 | 2026-12-25 |
| [BUG-377](BUG-377-subagent-continuation-policy-loss-widens-read-scope.md) | 子角色 teardown 后删 policy，DSH continuable 续接回落未登记默认分支 → allowedEvidenceScopes 失效可读整个工作区 | 2026-12-25 |
| [BUG-378](BUG-378-entry-gate-required-fields-coverage-hole-host-crash.md) | v2 入口 Gate required-fields 不覆盖 analyze 必填字段：dry-run 判 ready，live 宿主算子抛 vatRateBps 必须是安全整数 | 2026-12-25 |
| [BUG-379](BUG-379-dryrun-render-drops-ask-user-questions.md) | deals_audit_workflow 默认 dry-run 的 render 早退丢掉 askUserQuestions，模型看不到澄清问题 | 2026-12-25 |
| [BUG-370](BUG-370-bundle-status-undefined-fake-connected.md) | listBundles 失败后 bundleStatus 仍 undefined，资料卡「连接」内存 toggle 假造 connected 并进入本次提问来源 | 2026-12-25 |
| [BUG-371](BUG-371-inflight-listbundles-epoch-drops-truth-fake-connected.md) | 首次 listBundles 未回前点连接：officialEpoch 让在途 truth 整包丢失，fake connected 持续到下次 sync | 2026-12-25 |
| [BUG-375](BUG-375-layer2-kernel-only-wired-top-level-analyze.md) | Layer 2 自定义 kernel 只在 deals_analyze_deal 顶层生效，composite 子包/workflow gate/MOQ/工作室 preview 全走内置核 | 2026-12-25 |
| [BUG-381](BUG-381-presentation-meta-canvas-recompute-ignores-custom-kernel.md) | 顶层自定义 kernel 生效但 presentationMeta/dealsCanvas 重算走内置核：tool 能接而 meta/画布 有条件接 | 2026-12-25 |
| [BUG-422](BUG-422-wall-clock-perf-assertions-flaky-under-host-load.md) | archetype-blueprints 的两处 <50ms 墙钟断言在宿主高负载下随机假红：基线 90.8ms、收口 50.39/75.1ms | 2026-12-25 |
| [BUG-327](BUG-327-override-export-custom-clause-drops-enabled.md) | buildArchetypeOverrideFiles 导出 customClauses 丢 enabled，导出再读回把已停用条款变启用 | 2026-12-25 |
| [BUG-333](BUG-333-workflow-max-retries-per-step-never-read.md) | workflow.limits.maxRetriesPerStep 从未被 runner 读取：声明 0 次重试仍会重试 | 2026-12-25 |
| [BUG-334](BUG-334-max-total-agents-retry-doubles-budget.md) | limits.maxTotalAgents 只数声明 step 不数实际 activation，重试让总 agent 数超上限 | 2026-12-25 |
| [BUG-335](BUG-335-workflow-retry-discarded-evidence-chips-fill-limit.md) | 重试被丢弃轮的 evidenceChips 占满 12 上限，最终通过轮的 verified 证据被挤掉 | 2026-12-25 |
| [BUG-336](BUG-336-empty-evidence-scopes-fail-open.md) | allowedEvidenceScopes: [] 验证通过且三处等价无限制，空白名单变成全 dataDir 可读 | 2026-12-25 |
| [BUG-337](BUG-337-source-scan-400-truncation-required-sources-false-negative.md) | listWorkspaceSourceFiles 400 文件/深度 4 截断无提示，required-sources 对存在的文件报未找到 | 2026-12-25 |
| [BUG-338](BUG-338-capacity-zero-ignored-activation-limit-degraded.md) | capacityOf 返回 avail=0 被 if(avail>=1) 忽略，仍按并发 spawn 触发 ACTIVATION_LIMIT_REACHED | 2026-12-25 |
| [BUG-339](BUG-339-audit-meta-max-roles-drops-host-judge.md) | buildWorkflowAuditMeta MAX_META_ROLES=6 截 steps：合法 7 步 workflow 丢掉最后 host judge 判断关 | 2026-12-25 |
| [BUG-340](BUG-340-workspace-filename-newline-prompt-injection.md) | 工作区文件名含换行可逃逸 buildRoleTaskPrompt 的可读文件清单，注入顶层指令 | 2026-12-25 |
| [BUG-346](BUG-346-role-summary-512-bytes-json-escape-inflation.md) | roleSummaryByStepId ≤512B 可击穿：lone surrogate 583B、NUL 1693B（JSON 转义膨胀） | 2026-12-25 |
| [BUG-347](BUG-347-skill-provider-rules-json-watch-missing.md) | 规则.json 变更不触发 archetype skill provider invalidate，watcher 只 watch 定制叠加/archetypes | 2026-12-25 |
| [BUG-348](BUG-348-role-summary-technical-identifiers-leak.md) | roleSummaryByStepId 仍有 12/13 条技术标识残留（milestonePa、warrantyBoundaryClear 等），老板白话不成立 | 2026-12-25 |
| [BUG-351](BUG-351-verification-doc-counts-drift-49-1122.md) | 文档数字漂移：FEATURE-MAP 写 gate-negative 34 实际 49；RULE-ENFORCER-MAP 写 any 1,123 实际 1,122 | 2026-12-25 |
| [BUG-352](BUG-352-wf-explain-companion-override-directory-stale.md) | Layer 2 同 id 覆写 workflow 后 wf:explain 的 Directory/可改文件仍指向 Layer 0 base | 2026-12-25 |
| [BUG-354](BUG-354-l4-comparison-log-arguments-json-string-parsed-as-object.md) | L4 对比探针把 v4 tool/call arguments JSON 字符串当对象读，firstTurnArchetypeHit 恒 false | 2026-12-25 |
| [BUG-355](BUG-355-readonly-boundary-docs-stale-after-charter-save.md) | 多处现行文档仍称只读/唯一写动作是 deals_snapshot，未同步 V7.2 的 owner-only 规程保存写通道 | 2026-12-25 |
| [BUG-358](BUG-358-symlink-slug-override-history-projection-disagrees.md) | 软链 slug 目录被 loader 拒但 projection overrideHistory.hasOverrides=true、store 报 false（UI 撤销必失败） | 2026-12-25 |
| [BUG-362](BUG-362-archetype-walkthrough-tab-label-stale.md) | 走查清单/ARCHITECTURE 的 Tab 名仍写 6+1 生意类型/业务规则口径，实际 locale 是「生意模型与口径」 | 2026-12-25 |
| [BUG-363](BUG-363-quote-rules-source-global-overlay-warning-attribution.md) | runQuotes 的 rulesSource 仍用全局 overlayStatus 提 warning，trade-epc 的坏 JSON 告警串到 fixed-delivery | 2026-12-25 |
| [BUG-366](BUG-366-en-studio-dynamic-banner-server-chinese-message.md) | EN 模式动态横幅走服务端中文 message：undo 成功/失败与 save 失败横幅破 EN 零中文 | 2026-12-25 |
| [BUG-368](BUG-368-match-live-subagents-missing-state-defaults-running.md) | matchLiveWorkflowSubagents 对无显式状态的 catalog 条目仍点亮 running（契约要求 only explicit status） | 2026-12-25 |
| [BUG-369](BUG-369-subagent-catalog-delivery-caller-semantics-inverted.md) | Note/注释称 delivery:caller 不写 subagentCatalog 与 DSH rc.4 实际相反（spawn 本地仍写） | 2026-12-25 |
| [BUG-383](BUG-383-session-desk-audit-new-entry-resets-selected-anchor.md) | session-desk 选中 audit 卷宗后新 audit 结果到 head 会把 selectedAnchorId 拉回 quote 页 | 2026-12-25 |
| [BUG-384](BUG-384-session-desk-focus-consumed-before-projection.md) | session-desk 在 dealsAudit 投影未到时就 completeViewRequest 消费 focus，之后条目到了也永不聚焦 | 2026-12-25 |
| [BUG-385](BUG-385-session-desk-dossier-drops-clarify-approval-skip-reason.md) | deals-session-desk 联审卷宗丢掉 clarifyQuestions / humanApprovalPrompt / skipped skipReason（toolview 有） | 2026-12-25 |
| [BUG-386](BUG-386-cost-breakdown-bars-credit-adjuster-positive-pct.md) | 成本构成条把 credit adjuster 当正向 100% 画：percent 合计 1100%，negative adjuster 未按负项处理 | 2026-12-25 |
| [BUG-387](BUG-387-experience-builtin-clause-rules-dead-and-divergent.md) | experience.json builtin clauseRules 与内核条款逻辑 6 处不一致，且 builtin 规则永不进 evaluateDealWithBlueprint | 2026-12-25 |
| [BUG-388](BUG-388-composite-child-threshold-hydrate-input-precedence.md) | hydrateCompositeSubPackageThresholds 硬编码 respectInputThresholds:true：子包 Layer1 阈值被样例内联阈值压回 | 2026-12-25 |
| [BUG-389](BUG-389-workflow-applicability-not-enforced-general-clarify-gate.md) | wf-general-clarify-gate applicableArchetypes 只有 general-fallback 却被 04/05/06a 挂成默认，verify 不校验 | 2026-12-25 |
| [BUG-390](BUG-390-archetype-map-default-workflow-column-missing.md) | archetypes/MAP.md 默认工作流列漏 04/05/06a 的 4 条实际挂接 | 2026-12-25 |
| [BUG-391](BUG-391-example-drift-gate-blind-to-blueprint-thresholds.md) | 样例零漂移校验对 blueprint 阈值漂移失明（样例内联阈值压过蓝图，verify 仍绿） | 2026-12-25 |
| [BUG-392](BUG-392-en-studio-arch-clause-summary-stale-keys.md) | EN 工作室 ARCH_CLAUSES_EN_SUMMARY 键过期：trade.lockRebate 等 7 个真实 clause id 无 EN 文案显示裸 id | 2026-12-25 |
| [BUG-393](BUG-393-skill-md-hardcoded-thresholds-conflict-layer1.md) | SKILL.md 硬编码阈值（>60天 / ≥15%）与 Layer 1 改后的动态 appendix 冲突 | 2026-12-25 |
| [BUG-394](BUG-394-layer1-workflow-attach-bypasses-applicability.md) | Layer1 手写 workflows.override attach 绕过 applicableArchetypes：loader 接受、studio 保存同 payload 却拒 | 2026-12-25 |
| [BUG-395](BUG-395-archetypes-get-render-drops-warnings-overlay-status.md) | deals_archetypes get 的 render 丢掉 value 的 warnings/overlayStatus（list 有 get 无） | 2026-12-25 |
| [BUG-396](BUG-396-archetypes-get-render-lists-disabled-items.md) | deals_archetypes get render 把 enabled:false 的 adjuster/clause 当生效项列出 | 2026-12-25 |
| [BUG-397](BUG-397-dryrun-audit-meta-titleen-falls-back-chinese.md) | dry-run audit meta 的 steps[].titleEn 回退中文（tooling dry-run steps 无 titleEn），EN 卷宗出中文 | 2026-12-25 |
| [BUG-398](BUG-398-archetypes-workflow-tools-ignore-disabled-by-override.md) | deals_archetypes workflow/workflow-dry-run 忽略 disabledByOverride（已停用流程仍 ok:true） | 2026-12-25 |
| [BUG-399](BUG-399-archetypes-workflow-render-drops-steps-summary.md) | deals_archetypes action=workflow 的 render 只标题+计数，丢掉 value 的 steps/summary | 2026-12-25 |
| [BUG-400](BUG-400-failed-audit-meta-drops-error.md) | 失败 audit 的 WorkflowAuditMeta 丢 error，dealsAudit 只剩空卡 | 2026-12-25 |
| [BUG-401](BUG-401-health-quote-meta-quarter-always-empty.md) | deals_health / deals_quote presentationMeta 的 quarter 恒为 ''（overview 是真实季度） | 2026-12-25 |
| [BUG-402](BUG-402-sync-finish-clears-inflight-mutation-partial-error.md) | 同步收尾的 partialError=null 覆盖了进行中 mutation 的错误（policy denied switch 被清掉） | 2026-12-25 |
| [BUG-403](BUG-403-dryrun-rows-null-outstanding-shown-zero.md) | extractRealDryRunRows 把 null/缺失 outstandingCents 当 0n，显示 ¥0 / 正常账期 | 2026-12-25 |
| [BUG-404](BUG-404-custom-mcp-remove-keeps-source-toggle-override.md) | removeCustomMcpLive 不清 sourceToggleOverrides：同名重加沿用旧关闭态，connected 但 enabledForTurn=false | 2026-12-25 |
| [BUG-405](BUG-405-custom-mcp-remove-keeps-probe-state.md) | 删除自定义 MCP 不清 probeStates：同名重加显示旧探测通过 N 工具，在途 probe 还会写回已删 server | 2026-12-25 |
| [BUG-406](BUG-406-watch-servers-unavailable-misreported-aborted.md) | watchServers 正常返回 {available:false} 被当成 connectors stream aborted error | 2026-12-25 |
| [BUG-407](BUG-407-connector-failed-state-error-dropped.md) | DSH state:failed 的 error 原因被丢弃，UI 还把 failed 显示成停用 | 2026-12-25 |
| [BUG-408](BUG-408-toggle-official-connect-concurrent-double-click-race.md) | 并发两次 toggleOfficialConnectLive 都按旧 phase 算 nextEnabled=true：双击只开一次 | 2026-12-25 |
| [BUG-409](BUG-409-hydrate-hosts-mapping-unit-overwrites-confirmed-unit.md) | hydrateFromHostSnapshot 用 host mappingUnit 覆盖老板刚确认的 unitConfirmed/mapping.unit | 2026-12-25 |
| [BUG-410](BUG-410-host-mapping-unit-null-keeps-stale-unit-confirmed.md) | host mappingUnit 变 null 后仍保留旧 unitConfirmed/mapping.unit（无依据旧确认） | 2026-12-25 |
| [BUG-411](BUG-411-hybrid-key-json-stringify-key-order-sensitive.md) | lastHybridKey 用 JSON.stringify 键序敏感（BUG-270 模式）：同值重排键序重触发 hydrate 覆盖确认态 | 2026-12-25 |
| [BUG-412](BUG-412-hybrid-sources-stale-after-snapshot-loss.md) | snapshot 出错或 hybridSources 消失后仍保留旧 hybridSources 摘要 | 2026-12-25 |
| [BUG-413](BUG-413-listbundles-ok-non-array-silent-unavailable.md) | listBundles 返回 ok:true 但 value 非数组 → 静默 unavailable 无 rpcError | 2026-12-25 |
| [BUG-414](BUG-414-toggle-source-for-turn-allows-disconnected.md) | toggleSourceForTurn 只拦 missing，可给 disconnected 官方源置 enabledForTurn=true | 2026-12-25 |
| [BUG-415](BUG-415-source-toggle-overrides-host-disabled-tools-name-collision.md) | 停用 bundle 经 sourceToggleOverrides 仍 enabledForTurn=true；mapRemoteServerRows 同名行 tools 串 | 2026-12-25 |
| [BUG-418](BUG-418-companion-breakdown-keys-renamed-chinese-labels.md) | companion kernel breakdown key 改名+硬编码中文 label，EN 画布显示中文且按内置 key 查表失配 | 2026-12-25 |
| [BUG-419](BUG-419-verify-bundle-patch-string-skips-path-check.md) | verify 只在 Array.isArray 时校验 dsh.bundle.patch，而模板 package.json 是 string → patch 路径检查假绿 | 2026-12-25 |
| [BUG-420](BUG-420-session-desk-openview-chat-noop-missing-accepts.md) | desk 的 openView('chat') 永远 no-op：DSH chat view 无 accepts 直接 return，草稿写了但不切换视图 | 2026-12-25 |
| [BUG-421](BUG-421-desk-audit-evidence-chip-missing-session-scope.md) | desk audit evidence chip 未带 scope=session：snapshot 优先查表可把 verified:false 洗成 snapshot 的 verified:true | 2026-12-25 |
| [BUG-423](BUG-423-page-probe-wait-early-return.md) | 真实页面探针的等待逻辑在高负载下假红：WelcomeNotice 只认英文标题早退 + FTS 固定 1600ms | 2026-12-25 |
| [BUG-442](BUG-442-save-override-drops-default-over-rules-json.md) | saveArchetypeOverride 在存在 规则.json 覆盖时丢弃改回默认值的阈值并谎报已保存并立即生效 | 2026-12-26 |
| [BUG-427](BUG-427-signed-quote-double-counted-in-negotiating.md) | 已签合同关联的签前报价单被 deal-board.ts 当作孤儿在谈单重复计入 negotiatingTotalCents | 2026-12-26 |
| [BUG-428](BUG-428-negative-receivable-inflates-unscheduled.md) | deal-board.ts 未校验回款计划负金额静默虚增未排期余额并产出负已收 | 2026-12-26 |
| [BUG-429](BUG-429-multi-quote-opp-double-counted.md) | 单商机关联多份备选报价时 deal-board.ts 将次要报价拆为独立在谈单双倍虚增盘子 | 2026-12-26 |
| [BUG-430](BUG-430-future-contract-breaks-conservation.md) | 未来季度签约合同被 deal-board.ts 静默漏出 quarterSignedCents 与 priorActiveContractsCents | 2026-12-26 |
| [BUG-432](BUG-432-overpayment-silently-clamped-no-unknown.md) | 单笔回款超付被静默钳零 outstandingCents 而未写入 unknowns | 2026-12-26 |
| [BUG-433](BUG-433-duplicate-deal-and-contract-id-collision.md) | 重复合同 ID 静默丢行无 unknowns 且跨表或历史表重复 deal.id 导致 key 冲突与抽屉错开 | 2026-12-26 |
| [BUG-434](BUG-434-timeline-same-day-duplicate-key.md) | 同一合同同日多笔回款生成重复 cashTimeline id 触发 React 列表重复 key | 2026-12-26 |
| [BUG-437](BUG-437-deal-board-drops-mapped-opportunities.md) | V8 deal-board.ts 对数据源映射.json 加载的异构商机表 100% 静默丢单（缺 expectedClose 映射） | 2026-12-26 |
| [BUG-438](BUG-438-unit-guard-bypassed-by-parse-error.md) | connector-mapping.ts 万元/元万倍量级防线在前 3 行触发 UNIT_PARSE_ERROR 时被短路绕过 | 2026-12-26 |
| [BUG-439](BUG-439-contract-l1-false-clean-risk-verdict.md) | 仅存在合同级 L1 文档时 runHealth 误将缺失的信号表与互动态表标为已读并把风险判为未见异常 | 2026-12-26 |
| [BUG-440](BUG-440-workflow-judge-unknowns-inverted-to-blocked.md) | runHostDeterministicOperator 未对 dealInput.unknowns 降级能接，触发出口门禁将盈利单反转为 blocked 不能接 | 2026-12-26 |
| [BUG-441](BUG-441-preview-pasted-quote-ignores-blueprint-overlay.md) | previewPastedQuote 忽略 blueprintOverlay，导致会话预检毛利与 deals_quote 及沙盒偏离 10% | 2026-12-26 |
| [BUG-449](BUG-449-snapshot-effective-rules-drops-overlay-without-quotes.md) | buildHomeSnapshot 在缺失或空 报价单.csv 时从 effectiveRules.quote 丢失 Layer-1 01-fixed-delivery 阈值叠加 | 2026-12-26 |
| [BUG-450](BUG-450-scan-omits-contracts-in-load-l1-sources.md) | runScan（deals_scan）调用 loadL1Sources 遗漏 contracts 导致合同级 L1 文档被误跳过或错归商机 | 2026-12-26 |
| [BUG-451](BUG-451-ledger-signature-ignores-raw-evidence-root.md) | computeLedgerSignature 遗漏 原始资料/ 根目录证据文件，修改被引用原文后账本指纹不变 | 2026-12-26 |
| [BUG-424](BUG-424-sandbox-prefill-persondays-dropped.md) | V8 L1 抽屉「人天砍掉 1/6」顺口问点「套入沙盒」静默失效 | 2026-12-26 |
| [BUG-425](BUG-425-drawer-flip-leaks-filtered-deals.md) | 筛选或搜索后在 V8 L1 抽屉连翻单子会越界进入已过滤项与折叠的过去已结 | 2026-12-26 |
| [BUG-426](BUG-426-deal-drawer-missing-focus-trap.md) | V8 DealBriefDrawer 缺少初始焦点与 Tab/Shift+Tab 焦点陷阱 | 2026-12-26 |
| [BUG-431](BUG-431-won-opp-missing-contract-shows-missing-table.md) | 已赢单但未补录合同行的商机误显示「已入账 缺表」且与 activeContractTotalCents 口径割裂 | 2026-12-26 |
| [BUG-435](BUG-435-en-chrome-hardcoded-zh-stage-and-tag.md) | 英文界面下 V8 DealBoardHome 定心总调与 DealBriefDrawer 泄露硬编码中文状态与消歧后缀 | 2026-12-26 |
| [BUG-436](BUG-436-day0-coldstart-workspace-mismatch-draft-wipe.md) | Day 0 冷启动提交与起手样例因 DATA_EMPTY 缺失 workspaceBinding 必报 WORKSPACE_MISMATCH 且同步清空草稿 | 2026-12-26 |
| [BUG-443](BUG-443-multi-installment-overdue-misopen-and-dup-keys.md) | 多期回款合同首期已结清次期逾期时 SessionDesk 与 Dossier 误开已结清期次且产生重复 React key | 2026-12-26 |
| [BUG-444](BUG-444-session-desk-unconditional-scope-session-regresses-bug-265.md) | DealsSessionDeskView 对首页快照标签页无条件传 scope=session 到 /deals-butler/evidence，回归 BUG-265 | 2026-12-26 |
| [BUG-445](BUG-445-smart-router-modal-escape-closes-drawer-underneath.md) | SmartRouterModal 缺 Escape 与焦点陷阱，叠在 DealBriefDrawer 上按 Escape 误关底层抽屉并卡死弹窗 | 2026-12-26 |
| [BUG-446](BUG-446-config-bay-failed-mcp-cannot-disable.md) | ConfigBayView 无法停用已启用但连接失败或连接中的自定义 MCP 服务（按钮仍发送 enabled: true） | 2026-12-26 |
| [BUG-447](BUG-447-shared-mode-open-studio-lands-on-lineage.md) | 共享模式（shared）点击工作室入口误落入数据血缘页且缺失 onArchetypesUpdated 实时回刷 | 2026-12-26 |
| [BUG-448](BUG-448-datadrawer-and-lineage-omit-dealboard-unknowns.md) | DataDrawer 与 LineageCardView 完全遗漏 dealBoard.unknowns 与合同级 L1 文档来源 | 2026-12-26 |
| [BUG-452](BUG-452-override-post-signature-hardcoded-to-today.md) | POST /deals-butler/archetype-override 与 /reset 硬编码当日日期计算 ledgerSignature，与固定 asOf 不一致 | 2026-12-26 |
| [BUG-453](BUG-453-studio-range-sliders-unusable-scale.md) | ArchetypeHubView 的 peakCashCapCents（max=1e14）与 fundingDaysAlert（max=100000）滑块量程失真不可拖调 | 2026-12-26 |
| [BUG-454](BUG-454-home-coldstart-swallows-refresh-error.md) | 冷启动空表态下侧栏账本 forceRefresh 报错被 Home 的 storeError 条件静默吞掉 | 2026-12-26 |
| [BUG-455](BUG-455-en-deal-command-configbay-day0-cjk-leak.md) | EN 英文界面下 /deal 弹窗工作流、配置舱 AI 代配助手及 Day 0 后端消息泄露硬编码中文 | 2026-12-26 |
| [BUG-456](BUG-456-en-handoff-prompts-hardcoded-chinese.md) | EN 英文界面下多处会话交接提示词（Dossier/Sandbox/DriftBanner/SessionDesk）硬编码中文 | 2026-12-26 |
| [BUG-457](BUG-457-replay-ignores-run-bundle.md) | E2E --replay 不从 run 目录自带 fixture 还原，篡改 fixture 仍 PASS | 2026-12-27 |
| [BUG-458](BUG-458-receipt-gate-accepts-empty-forged-runs.md) | validateE2eReceipt 把 0 步 0 断言的空跑/伪造收据验成绿 | 2026-12-27 |
| [BUG-459](BUG-459-e2e-subchecks-bypass-receipt-gate.md) | 四个 E2E 副检查绕过 receipt gate：receipt failed 仍打印 PASS 退出 0 | 2026-12-27 |
| [BUG-460](BUG-460-inspector-oracle-never-asserted.md) | US-V8-10/16 的 Inspector oracle 从不被断言，不加 --inspector 也 PASS | 2026-12-27 |
| [BUG-461](BUG-461-failure-dump-missing-triage-evidence.md) | E2E failure-dump 缺 stack/console/network，失败现场不足以复盘 | 2026-12-27 |
| [BUG-462](BUG-462-e2e-artifacts-leak-absolute-user-paths.md) | E2E 产物泄漏本机绝对路径 /Users/…，脱敏只覆盖 token= | 2026-12-27 |
| [BUG-463](BUG-463-cdp-send-hangs-without-timeout.md) | E2E CDP send() 无超时、ws 关闭不清 pending，Chrome 不回包会永久挂起 | 2026-12-27 |
| [BUG-464](BUG-464-e2e-asset-map-stale-counts.md) | E2E-ASSET-MAP 行数/合计大面积过期（12/18 行不符） | 2026-12-27 |
| [BUG-474](BUG-474-charter-v802-stale-double-drawer.md) | US-V8-02 Story Charter 仍固化 V9 已废止的双抽屉/双 Escape，复跑必红 | 2026-12-27 |
| [BUG-475](BUG-475-charter-stale-open-studio-button.md) | US-V8-11/12/14 仍点击 V9 独立壳已移除的 v8-open-studio-btn | 2026-12-27 |
| [BUG-476](BUG-476-charter-v806-stale-return-button.md) | US-V8-06 仍等 config-hub-return-btn，但 V9 只在从会话进入时才渲染 | 2026-12-27 |
| [BUG-477](BUG-477-charter-v812-percent-input-stale.md) | US-V8-12 仍向 V9 百分数输入框填 1200（应为 12），潜伏漂移必红 | 2026-12-27 |
| [BUG-478](BUG-478-v9-evidence-escape-coverage-claim-false.md) | V9 证据称 page-smoke 覆盖 2 步 Escape 焦点恢复，实际 0 个键盘 Escape 断言 | 2026-12-27 |
| [BUG-479](BUG-479-v9-mobile-nav-probe-coverage-claim-false.md) | V9 证据称 390px 移动底部导航有探针覆盖，probes 0 命中 | 2026-12-27 |
| [BUG-512](BUG-512-en-oracle-does-not-gate-cjk-counts.md) | US-V8-11 EN oracle 不 gate 已采集的 cjk 计数（studioCjkAll 漏出 ok，boardCjk 只 summary） | 2026-12-27 |
| [BUG-513](BUG-513-decision-desk-no-browser-probe-coverage.md) | V9 决策研判利润桥/三条路径无任何 browser/E2E 探针覆盖（grep 0） | 2026-12-27 |
| [BUG-465](BUG-465-invalid-explicit-threshold-bypasses-layer1-floor.md) | 非法显式 fixedDelivery 阈值绕过公司 Layer-1 底线并翻转判定 | 2026-12-27 |
| [BUG-466](BUG-466-live-audit-workflow-requires-optional-fields.md) | live deals_audit_workflow 要求 schema 可选字段，删 customer 即 blocked | 2026-12-27 |
| [BUG-467](BUG-467-composite-subpackage-archetype-alias-rejected.md) | composite.subPackages[].archetypeId 不走 alias 归一化，02/01 代号被拒 | 2026-12-27 |
| [BUG-468](BUG-468-audit-workflow-entry-rejects-archetype-alias.md) | deals_audit_workflow 入口门禁拒绝 archetype alias 06a | 2026-12-27 |
| [BUG-469](BUG-469-deal-command-rejects-archetype-aliases.md) | /deal 命令不认 01 代号与大小写 alias，与 list 自证和 resolveArchetypeIdAlias 不一致 | 2026-12-27 |
| [BUG-470](BUG-470-audit-workflow-mode-coerces-invalid-values.md) | deals_audit_workflow.mode 非法/大小写值静默当 dry-run 且 ok:true | 2026-12-27 |
| [BUG-471](BUG-471-get-routes-ignore-duplicate-query-params.md) | GET snapshot/evidence 重复 query 静默取首值，非法第二个值仍 200 | 2026-12-27 |
| [BUG-472](BUG-472-tool-args-coerce-invalid-types-silently.md) | 工具参数 schema 类型违规静默降级：anchorType 未知值变 none、unknowns {}=[] | 2026-12-27 |
| [BUG-473](BUG-473-host-405-missing-allow-header.md) | deals-butler 写路由 405 缺 Allow 响应头（RFC 9110 §15.5.6） | 2026-12-27 |
| [BUG-485](BUG-485-percent-threshold-parser-swallows-separators.md) | 百分数阈值解析吞内部空格/逗号/%，"1 2"→1200、"1,5"→1500 静默合法 | 2026-12-27 |
| [BUG-491](BUG-491-remote-cache-mapping-rescales-standard-table.md) | 远端缓存被数据源映射把标准中文商机表按 wan 缩放，120 元→1,200,000 元（BUG-259 复发） | 2026-12-27 |
| [BUG-492](BUG-492-money-parser-swallows-invalid-grouping.md) | 金额/百分比解析吞任意位置逗号空白，"1,2,3"→123、"1 2 3"→123、9 5%→9500bp | 2026-12-27 |
| [BUG-494](BUG-494-normalize-asof-empty-string-means-today.md) | normalizeAsOf('') 把显式空串当未提供，静默改成今天 | 2026-12-27 |
| [BUG-495](BUG-495-missing-deal-name-customer-silent.md) | 商机表必填的商机名称/客户为空时不校验也不写 unknowns | 2026-12-27 |
| [BUG-496](BUG-496-xlsx-serial-60-rejects-whole-sheet.md) | xlsx 1900 日期系统 serial 60（2-29 伪闰日）整表拒绝，与日期序列号≥1 合同冲突 | 2026-12-27 |
| [BUG-497](BUG-497-l1-cap-fractional-not-rejected.md) | L1 上限传非整数 1.5 天不回退默认，按 1.5 天窗口/2 段生效 | 2026-12-27 |
| [BUG-498](BUG-498-moq-stress-sweep-ignores-layer1-thresholds.md) | 宿主 moq-stress-sweep 被样例旧阈值劫持：Layer 1 floor 9000 时仍判有条件接 | 2026-12-27 |
| [BUG-493](BUG-493-evidence-clip-splits-emoji-surrogate.md) | clip() 按 UTF-16 截 700 切断 emoji 代理对，证据高亮出现孤立 \ud83d | 2026-12-27 |
| [BUG-499](BUG-499-composite-subkernel-fallback-reason-lost.md) | composite 子包 custom kernel 失败静默回退，customKernelFallbackReason 丢失 | 2026-12-27 |
| [BUG-500](BUG-500-ledger-signature-depth-6-blind-spot.md) | ledgerSignature 的 原始资料/ 只扫 6 层，第 7 层证据可校验但改内容指纹不变 | 2026-12-27 |
| [BUG-501](BUG-501-ledger-signature-100-file-blind-spot.md) | 原始资料/ 超过 100 份证据后第 101 份起不入 ledgerSignature，读取器仍可校验 | 2026-12-27 |
| [BUG-502](BUG-502-crossbrief-evidence-ids-misaligned-after-rename.md) | deal ID 去重改名后 crossBrief.priorityAlerts.evidenceIds 回退旧 ID，与 dealBoard 对不齐 | 2026-12-27 |
| [BUG-503](BUG-503-workflow-waves-duplicate-step-id-misreported.md) | computeWorkflowWaves 不识别重复 stepId：简单图 ok、真实图误报 cycle | 2026-12-27 |
| [BUG-504](BUG-504-evidence-doc-ledger-signature-scope-stale.md) | EVIDENCE.md 仍称 ledgerSignature 不含 原始资料/ 原文，与 BUG-451 修复后的实现矛盾 | 2026-12-27 |
| [BUG-480](BUG-480-dossier-business-file-peek-cross-deal.md) | 业务资料速览串单：OPP-1104 点客户商机台账显示 OPP-1101 原文并打开其证据 | 2026-12-27 |
| [BUG-481](BUG-481-config-hub-mobile-home-returns-to-null.md) | 移动端 Config Hub「眼前生意」按钮从会话进入时回空面板（selectPanel null） | 2026-12-27 |
| [BUG-482](BUG-482-studio-archetype-zero-active-count-hidden.md) | Tab 3 五类 0 单原型卡不显示在跑单数（archNoActiveDeals 定义未用） | 2026-12-27 |
| [BUG-483](BUG-483-decision-brief-path-c-does-not-reach-floor.md) | 决策研判称三条达线路径，但主演示单 Path C 仍低于底线（1127<1200） | 2026-12-27 |
| [BUG-484](BUG-484-en-fullwidth-colon-leak.md) | EN 新文案泄漏中文全角冒号 U+FF1A（ArchetypeHub ×2、原文读取失败、evidence-workbench） | 2026-12-27 |
| [BUG-486](BUG-486-long-deal-name-overflows-board-and-drawer.md) | 超长单名把单卡与抽屉横向撑爆（标题 2532px / drawer 2550 vs 680） | 2026-12-27 |
| [BUG-487](BUG-487-deleted-deal-revives-stale-drawer.md) | 被删单子恢复后抽屉无人点击自动复活（selectedDealId 僵尸） | 2026-12-27 |
| [BUG-488](BUG-488-warn-card-amount-contrast-fails-light.md) | 浅色「今日先盯」warn 卡金额对比度 2.15:1（f59e0b on white 12px） | 2026-12-27 |
| [BUG-489](BUG-489-original-view-focus-drops-to-body.md) | 抽屉内钻原文后焦点掉到 BODY，下一次 Tab 落到「下一单」 | 2026-12-27 |
| [BUG-490](BUG-490-stage-filter-pills-missing-aria-pressed.md) | 阶段筛选药丸无 aria-pressed，当前态只用 class 表达 | 2026-12-27 |
| [BUG-505](BUG-505-drawer-original-back-loses-scroll-position.md) | 抽屉内钻原文返回后滚动位置丢失（scrollTop 82→0，Esc 同） | 2026-12-27 |
| [BUG-506](BUG-506-drawer-next-inherits-scroll-offset.md) | 「下一单」继承上一单滚动偏移：scrollTop 165 → 新单落到底部 32 | 2026-12-27 |
| [BUG-507](BUG-507-en-drawer-verdict-reason-chinese.md) | EN 抽屉仍显示引擎中文：verdictReason「真实毛利率 8.86%，低于底线 12.00%。」 | 2026-12-27 |
| [BUG-508](BUG-508-en-lineage-assumptions-chinese.md) | EN 已读资料 Calculation assumptions 整段中文（季度/阶段概率/口径日期） | 2026-12-27 |
| [BUG-509](BUG-509-en-contract-file-title-untranslated.md) | EN 业务表文件标题漏译：销售/合同.csv 显示中文「合同」（其余 7 个英文） | 2026-12-27 |
| [BUG-510](BUG-510-en-dock-title-clipped.md) | EN 左栏唯一入口「Data & Rules」被裁成「Data & R…」（73px vs 62px） | 2026-12-27 |
| [BUG-511](BUG-511-en-evidence-locator-chinese.md) | EN 证据定位仍为引擎中文「第 N 段 / 第 N 行」（Source note · 第 2 段） | 2026-12-27 |
| [BUG-519](BUG-519-subcheck-replay-unknown-charter-id.md) | 6 个副检查 run 的 replayCommand 不可执行：--replay 反查 charter 抛 Unknown charter id | 2026-12-27 |
| [BUG-521](BUG-521-dealboard-missing-contracts-cash-zero.md) | 缺 合同.csv 但 回款计划.csv 可读时 dealBoard 把已回/待回/逾期伪造成 0（overview 仍给真实逾期） | 2026-12-27 |
| [BUG-522](BUG-522-overview-dealboard-contract-dedupe-divergence.md) | 合同ID 为空或首行签约日无效：overview 与 dealBoard 的已签数打架（300万 vs 200万；0 vs 100万） | 2026-12-27 |
| [BUG-526](BUG-526-mapped-evidence-excerpt-uses-raw-amount.md) | 映射生效时源列名撞标准列名，table 证据摘录仍读映射前 raw（金额 120 vs amountCents 120000000，阶段 Negotiation） | 2026-12-27 |
| [BUG-527](BUG-527-inactive-mapping-extra-column-rejects-standard-table.md) | 标准表头齐全 + 遗留数据源映射：额外映射源列的 error 格/重复表头仍整表拒绝（xlsx/CSV/remote-cache） | 2026-12-27 |
| [BUG-528](BUG-528-cny-tax-qualified-amount-header-foreign-currency.md) | 常见人民币表头「金额（含税）」被 classifyAmountHeader 判为 foreign-currency，阻断映射主路径 | 2026-12-27 |
| [BUG-531](BUG-531-scope-defined-omitted-confidence-proven.md) | fixed-delivery 省略 scopeDefined：confidence 仍已证实、unknowns 漏范围边界（BUG-253 修复不完整） | 2026-12-27 |
| [BUG-534](BUG-534-guard-policy-top-level-type-fail-open.md) | readonly-guard-policy.json 顶层 sessionConnectorScopes/toolCatalogHashes 类型写错被静默丢弃，守卫 fail-open | 2026-12-27 |
| [BUG-536](BUG-536-dealsmatter-ignores-v2-workflow-audit.md) | dealsMatter 对 schemaVersion 2 workflow-audit 结果完全不折叠：审计后投影仍初始态、漂移检测永远 false | 2026-12-27 |
| [BUG-539](BUG-539-drawer-original-view-stale-evidence-after-refresh.md) | 同 asOf 刷新后单子抽屉原文视图把旧证据正文挂到新证据标题下（fetch 不重跑） | 2026-12-27 |
| [BUG-540](BUG-540-quick-ask-optimistic-clear-loses-draft.md) | 快捷追问/抽屉内追问在异步 launch 结果前清空草稿，失败即丢整句（Day0 之外的 optimistic-clear 残留） | 2026-12-27 |
| [BUG-523](BUG-523-receivables-blank-contractid-overview-board-divergence.md) | 回款计划 合同ID 为空（合法可选列）时 overview 计入、dealBoard 排除，差 40 万 | 2026-12-27 |
| [BUG-535](BUG-535-focus-anchor-cross-session-leak.md) | focusAnchorId 不按会话隔离：会话 A 的锚点漏进无锚点会话 B 的本单台账/决策研判 | 2026-12-27 |
| [BUG-537](BUG-537-stale-lastverdict-hover-anchor-mismatch.md) | v1 quote→overview 后 lastVerdict 不重置：侧栏 hover 把上一单的不能接挂在宁海化工（HT-2026-047）名下 | 2026-12-27 |
| [BUG-538](BUG-538-paste-preview-prefill-out-of-bounds-mismatch.md) | Paste-to-Anchor 预演与预填不同源：超界质保 101 年被 clamp 成 100 出结论，沙盒拿 101 报错 | 2026-12-27 |
| [BUG-514](BUG-514-v808-won-no-contract-oracle-undefined.md) | US-V8-08 已赢单无合同夹具被阶段规则跳过，oracle 用 undefined 兜底洗绿 | 2026-12-27 |
| [BUG-515](BUG-515-v815-day0-submit-oracle-always-true.md) | US-V8-15 Day0 提交 oracle 恒真：wait 命中固定状态节点，no-op 提交也 PASS | 2026-12-27 |
| [BUG-516](BUG-516-e2e-runtime-issues-narrow-filter.md) | E2E runtime_issues 只计 7 个正则 console.error 与 /deals-butler/ HTTP 错，普通 console error 与 /api 4xx/5xx 不计 | 2026-12-27 |
| [BUG-517](BUG-517-contrast-oracle-zero-sample-fail-open.md) | US-V8-01/12 对比度 oracle 零样本 fail-open，selector 改名后 0 checked 仍判 PASS | 2026-12-27 |
| [BUG-533](BUG-533-v801-en-locale-check-pinned-locale-conflict.md) | US-V8-01 en-locale-check 与 locale overlay 固定偏好冲突：--scenario all 恒红，动态 locale 测试无效 | 2026-12-27 |
| [BUG-520](BUG-520-host-step-exit-gate-downgrade-ignored.md) | 宿主确定性步骤的出口门禁非 block 失败被吞：downgrade-unverified 后仍 completed/能接 | 2026-12-27 |
| [BUG-524](BUG-524-entry-gate-semantic-invalid-trade-payload.md) | 入口门禁只做结构校验：trade 跨字段越界 dry-run ready，live 派生 3 个子角色后宿主算子抛错 | 2026-12-27 |
| [BUG-525](BUG-525-workflow-missing-title-blocked-verdict.md) | 入口门禁不要求 title，isDealAnalyzeInput 硬要求：dry-run ready → live blocked 不能接（BUG-466 修复不完整） | 2026-12-27 |
| [BUG-530](BUG-530-workflow-applicable-archetypes-unenforced-runtime.md) | workflow applicableArchetypes 运行期未强制：trade-epc 专属伴生流程在 fixed-delivery 单据上跑出 completed/能接 | 2026-12-27 |
| [BUG-532](BUG-532-analyze-history-baseline-ignores-minsamples.md) | analyze 的 historyBaseline 不看 sampleSize：1 样本（< minHistoricalSamples=2）仍触发历史压力 | 2026-12-27 |
| [BUG-541](BUG-541-smart-router-misses-folded-opportunity-anchor.md) | 审计折叠后 SmartRouter 只按精确 anchorId 匹配，同对象会话不再推荐续聊 | 2026-12-27 |
| [BUG-542](BUG-542-dry-run-archetype-mismatch-empty-waves.md) | dry-run 单型不匹配提前返回空波次：harness-smoke auditDryRunOk=false | 2026-12-27 |
| [BUG-518](BUG-518-charter-declared-steps-missing-from-runner.md) | 多条 Story Charter 声明的步骤/oracle 在 runner 无对应断言，整步缺失仍 PASS | 2026-12-27 |
| [BUG-529](BUG-529-workflow-host-ignores-explicit-thresholds.md) | 工作流宿主算子忽略显式阈值：同 dealInput deals_analyze_deal=不能接 vs workflow host=有条件接 | 2026-12-27 |
