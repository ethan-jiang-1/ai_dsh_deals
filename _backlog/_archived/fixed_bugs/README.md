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
