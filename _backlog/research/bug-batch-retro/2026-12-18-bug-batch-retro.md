---
topic: 批次 Retro：24 个 bug 为什么在全绿门禁下一起漏过
intent: 用 24 张已修 bug 卡做一次批次 Retro，归类其逃逸机制，留下可执行的防范建议，并固化可重复的 Retro 方法。
---

# 批次 Retro：24 个 bug 为什么在全绿门禁下一起漏过

## 30 秒摘要

2026-12-18 的探索性测试在原本全绿的门禁之外发现 24 个缺陷（P1 4 / P2 20）。原因不是一句「测试不够多」：它们集中在六种系统性漏网——书面合同没有可执行断言、缺失/错误组合状态没有枚举、边界退化分支没有测、同一事实在多个出口各算一遍、路径与来源的信任边界只在文档里、文档与生成物没有同步。这 24 张卡分别写着「同一机制第 1 次」，但把它们放在一起看，跨卡只重复了几类顶层模式。

这轮修复已经给每一例补了同命令红绿和守卫，并把测试命名、Agent Note 去向、活跃 bug 索引等流程缺口变成机械门禁。下一步的防范重点不是追着每一条规则补一个测试，而是把合同、状态矩阵、边界表、单一事实来源和路径边界升级成可复查的资产；每批缺陷或每次 P0/P1 逃逸后跑一次短 Retro，把重复出现的逃逸类变成具体的新守卫。

## 输入与口径

- 输入：24 张已修卡， [fixed_bugs 索引](../../_archived/fixed_bugs/README.md)。
- 统计：P1 4 张（BUG-001–004），P2 20 张；来源为 contract 17、e2e 4、audit 1、toolchain 2，runtime 0、gate 0。没有一例是既有 `pnpm check`、`pnpm verify`、`probe:harness`、`probe:page`、`probe:schedule` 当场抓住的。
- 发现前基线：`pnpm check` 通过（当时 114 项测试），隔离 harness/page/schedule 探针通过。发现与建卡当时的证据见 [VERIFICATION.md](../../../docs/verification/VERIFICATION.md) 的 2026-12-18 条目。
- 修复后：24 张卡全部经 `排查中 → 修复就绪 → 修复落地 → 已修` 归档；逐卡有红/绿同命令、永久守卫、审查和 `fix-evidence`；当前 `pnpm check` 通过 151 项测试。
- 本文是批次 Retro，不重开已归档 bug 的证据，不把「已经修了」当作「机制已经不会再犯」。

## 六类逃逸机制

分类按「本应拦住它的机制为什么没有执行」划，不按文件目录或缺陷严重级划。每张卡只选一个主类，类别之间仍有重叠（例如 BUG-004 同时有证据状态和边界问题）。

| 逃逸类 | 这一类的 bug | 本应起作用的机制 | 漏在哪里 |
|---|---|---|---|
| A. 合同写了，但没有可执行断言 | BUG-002、005、006、007、012、016、018、019 | DATA-CONTRACT/注册表里的规范条款 + 测试/verify | 测试围着实现举例，没有逐条对照规范；`verify` 只检查卡和文件形状，不证明规范被测试覆盖。多个测试只跑了正常路径或单一反例，没有枚举同一规则的邻接形态。 |
| B. 缺失、空、错误与刷新状态没有组合枚举 | BUG-001、009、010、011 | 首页/引擎的状态与降级规则、真实页面探针 | 测试主要覆盖「数据可读」与「首次加载失败」；「目录存在但没有可读表」「空态后再刷新失败」「有快照但商机表缺失」这些组合状态没有 fixture。`probe:page` 的 demo 路径不能代表它们。 |
| C. 退化分支和边界输入没有测 | BUG-004、014、015、022 | 金额/日期/证据校验的边界定义 | 例子只验证常规安全整数、正分母、四位数年份和正常摘录；和条件、零分母、溢出、截断前缀、前导零等邻接没有独立 oracle。边界值靠推理而不是固定输入表或性质断言。 |
| D. 同一个事实在多个出口各算一遍 | BUG-003、008、013 | 引擎的共用 helper、读取结果的单一来源 | 读写快照、表格元数据与证据、目标价与底线价各自走了一条分支；一个出口修了，另一个仍可推导出不同事实。单元测试只证明某个出口的行为，没有跨出口等价断言。 |
| E. 来源、路径和准入的信任边界只写在文档里 | BUG-017、021、024 | 数据目录与原文来源的 allowlist/containment | 实现使用 denylist 或字面路径，合同却用肯定列表或「隔离」语义；反例测试只覆盖相邻的一条拒绝路径，没有覆盖 `规则.json`、工作区内绝对路径、符号链接默认 home 这些合法外表的旁路。 |
| F. 文档、生成物和旧能力声明漂移 | BUG-020、023 | 交付时同步的文档/模板与验证记录 | 新能力落地时旧文档的「尚未实现」没有回收；生成 README 的模板路径和测试数没有随 TypeScript 迁移更新，`verify` 又不读 `_dist`，所以文案可以一直绿着。 |

### 关于「24 次第 1 次」

24 张卡的 `## 牵出的失败类` 每张都写着「同一机制第 1 次」。这是对单张卡内部机制的诚实判断，但它掩盖了跨卡聚类：从「为什么门禁没拦住」看，24 例只落在上面六类里。Retro 要补的正是这个层次——把局部 `牵出的失败类` 变成可比较的逃逸类，先修重复发生的类，而不是把 24 个局部机制都当成互不相干的新问题。

## 这轮已经补上的防线

- 每张 bug 卡有同命令红/绿、永久守卫、`fix-evidence`、审查和 `去向：none` 决策；红在原始 `02361b3` 工作树 exit 1，修复后 exit 0。
- 测试命名细则（`<subject>.<type>.test.ts`，含 `unit`/`contract`/`client`/`host`/`e2e`/`tooling`）写入 [tests/AGENTS.md](../../../tests/AGENTS.md) 与 [tests/README.md](../../../tests/README.md)，并由 [checks/verify.ts](../../../checks/verify.ts) 的 new-test 门禁和 `gate:negative` 反例固定。
- `去向` 与 Agent Note 资格写进 [notes/README.md](../../../notes/README.md)；`修复落地`/`已修` 卡必须给出 `none` 或 live Agent Note 去向。
- 活跃 bug README 的索引块只能链接活跃卡；活跃索引指向归档卡会被 `pnpm backlog:verify` 拒绝（`tests/checks/backlog.test.ts` 有回归）。
- 新增 [Retro 方法](../../methods/retro.md)，让批次 Retro 有触发条件、输入和产出，而不是只出现在这一次对话里。

这些是对既有规则的修补，不等于上述六类逃逸已经不会复发。下面才是 Retro 留下的防范清单。

## 今后怎么防范

优先级按「用最小成本拦住最多逃逸类」排序；状态全是建议，除本轮的 `retro` 方法和已有守卫外，尚未立卡或实施。

| 优先 | 防范项 | 具体做法 | 主要拦哪类 | 首验方式 |
|---|---|---|---|---|
| P1 | **合同到测试的追踪账** | 为每份核心合同建一张表：规范句（或带锚点的章节）→ 测试名/文件名/可复跑命令 → 若不做证明，写「人工」和原因。先做 `DATA-CONTRACT.md`、`EVIDENCE.md`、`OPERATIONS.md` 的行为条款；变更规范时同 PR 更新，`verify` 可检查引用的测试文件存在。 | A、C | 从一个新规则开始：没有测试引用时，Retro 或评审必须说为什么。 |
| P1 | **缺表 / 空 / 错误 / stale 的状态矩阵** | 把 `probes/page-inspect` 的 fixture 矩阵推广为每个回答区的状态清单（缺表、空表、不可读、空态后刷新失败、已有数据后 stale、错误恢复），用真实页面探针和 SSR 两层固定；`pnpm probe:page` 至少跑一个非 demo 的缺表/空态 fixture。 | B | 缺 001/009/010/011 中任一状态时新增测试必须先红；不能只依赖 demo 探针。 |
| P1 | **边界输入台账** | 为金额、日期/季度、xlsx 解析、路径 containment 各维护边界表：0、阈值邻接、负值、溢出、无解、前导零、符号链接、空值。用确定性穷举（不引外部依赖）覆盖「最小满足/前一档不满足」与 round-trip；把发现的边界补回表。 | C、D、E | 每次新增算术或解析规则，都从表里挑一个相邻输入写红例；修补后回填边界表。 |
| P2 | **同一事实一个 owner** | 在 engine/client 的结构规则里写清：重复 ID 的首行规则、表名、日期/季度 label、证据 verified、目标价与底线价等只由一个 helper/解析结果产生；禁止在写路径或 UI 重新造第二个循环。跨出口增加等价性断言（读=写、引擎=证据、数据抽屉=首屏）。 | D | review 时如果看到同一个事实的第二个推导处，就要求一个引用或一个测试；新出口必须复用一个 helper。 |
| P2 | **路径、来源与生成物的 fail-closed 检查** | 来源和路径一律写 allowlist + realpath（`原始资料/`、默认隔离 home、显式相对 dataDir）；生成 README 的链接/计数由构建/测试检查；功能落地单必须回扫旧文档的「未实现/旧路径」声明。 | E、F | 新增边界先写否定用例（规则文件、绝对路径、符号链接、旧模板），再写正例。 |
| P2 | **批次 Retro 节奏** | 一批 ≥3 个缺陷、任何 P0/P1 逃过门禁、或同一 `牵出的失败类` 再次出现时，安排 30–60 分钟 Retro：按 [Retro 方法](../../methods/retro.md) 在 `_backlog/research/<slug>/` 留一页；只做聚类与可执行预防，不逐卡写 24 份。无活跃消费者后按 research 规则归档。 | 全部 | 下一次 Retro 的输入表必须能看到：逃逸类数量、重复类、已经落地的预防项和仍未验证的边界。 |

### 两个外延判断

1. **不要用覆盖率代替逃逸类。** 这轮 24 个 bug 不全是行覆盖率空洞；很多是文档已说清、代码也可读，但没有一个断言把两者钉在一起。覆盖率只告诉你代码被执行，不告诉你断言检查了正确的合同。
2. **不要把「每例都有守卫」当成「类级防护」。** 多数新守卫是这一例的相邻变体；真正类级的是同一合同在多个出口、多个状态和边界上都被 invariant 覆盖。未来修补若只能写一例的字符串断言，那就是 instance test，应在 Retro 里标名，不要夸成 class guard。

## Retro 的固定动作

完整方法见 [retro 方法](../../methods/retro.md)；这里是这次总结出的最小动作：

1. **收数**：数已修卡的等级、来源、`牵出的失败类`、红绿命令与修复差异；确认发现前门禁状态。
2. **按逃逸聚类**：不是按模块、不是按严重级；对每类写「本应拦住它的东西是什么」以及为什么当时没触发。
3. **核对有效防线**：哪些探针、卡片纪律或共用 helper 真的帮到了下一次？保留并加固，不只列缺失。
4. **给每类一个具体动作**：能落地的测试/门禁/文档所有者，或明确不做及理由；不给「以后注意」。
5. **留档与回访**：在 `_backlog/research/<slug>/` 写题名页和一份材料；有关联预防项时在下次 Retro 查它们是否落地。
6. **不写一堆 Agent Note**：只有持久决定理由、代码/测试/文档解释不了时才写；机械性修复一律由卡、测试和 docs 承载。

## 未决与边界

- 这份 Retro 没有新立 issue 卡，也没有实施上表中的 P1/P2 预防项；它们是建议，下一步需要用户决定是否授权、是否立卡。本文因此保持 `调研中` 状态。
- 没有真模型会话、真实用户数据和人工视觉/可用性验证；Retro 的结论只覆盖这一批 24 张卡与仓内证据。
- 目前没有覆盖率/逃逸类统计机器；下次 Retro 需要人工或一个小脚本从案卷里汇总。

## 附录：24 例清单

所有卡的全文、红绿证据和守卫在 [fixed_bugs 归档](../../_archived/fixed_bugs/README.md)；下表只留一句漏点。

| 卡 | 级别/来源 | 漏点 |
|---|---|---|
| [BUG-001](../../_archived/fixed_bugs/BUG-001-empty-existing-data-dir-no-first-run-state.md) | P1/e2e | 空目录存在但不可读时仍走正常三问，没有无数据初态。 |
| [BUG-002](../../_archived/fixed_bugs/BUG-002-malformed-relevant-signal-no-longer-downgrades.md) | P1/contract | 有有效候选时，坏相关信号不再把风险降为待核实。 |
| [BUG-003](../../_archived/fixed_bugs/BUG-003-snapshot-duplicate-id-last-row-wins.md) | P1/contract | 写快照的循环没有用读路径的重复 ID 首行规则。 |
| [BUG-004](../../_archived/fixed_bugs/BUG-004-ellipsis-excerpt-verified-on-original-open.md) | P1/contract | 原文预览把未验证的省略号摘录按可信截断做前缀匹配。 |
| [BUG-005](../../_archived/fixed_bugs/BUG-005-zero-revenue-quote-claims-target-reached.md) | P2/contract | 零收入时没有条款，却被文案说成达到目标毛利。 |
| [BUG-006](../../_archived/fixed_bugs/BUG-006-parse-boolean-accepts-non-contract-values.md) | P2/contract | `是否` 字段把合同外的英文/数字值当成明确布尔。 |
| [BUG-007](../../_archived/fixed_bugs/BUG-007-xlsx-extra-column-rejects-table.md) | P2/contract | xlsx 先解析所有列再选表头列，额外列错误拖垮整表。 |
| [BUG-008](../../_archived/fixed_bugs/BUG-008-xlsx-sheet-fallback-reports-wrong-sheet-name.md) | P2/contract | 单表回退后元数据使用文件名而不是实际工作表名。 |
| [BUG-009](../../_archived/fixed_bugs/BUG-009-empty-state-refresh-failure-is-silent.md) | P2/e2e | 空态与刷新失败重叠时，错误状态没有出口。 |
| [BUG-010](../../_archived/fixed_bugs/BUG-010-missing-opportunity-table-claims-no-week-changes.md) | P2/e2e | 商机表缺失时把空数组当成已读且没有变化。 |
| [BUG-011](../../_archived/fixed_bugs/BUG-011-missing-quotes-table-generic-no-quote.md) | P2/e2e | 缺报价单和读到但没有可计算报价共用一句泛化文案。 |
| [BUG-012](../../_archived/fixed_bugs/BUG-012-needs-verification-capped-at-five.md) | P2/contract | 待办清单 `needsVerification` 被展示上限截断。 |
| [BUG-013](../../_archived/fixed_bugs/BUG-013-target-price-fallback-cites-floor-price.md) | P2/contract | 目标价无解时用底线价兜底，却仍称为达到目标。 |
| [BUG-014](../../_archived/fixed_bugs/BUG-014-overview-overflow-crash.md) | P2/contract | 聚合金额超出安全整数时直接抛错。 |
| [BUG-015](../../_archived/fixed_bugs/BUG-015-quote-price-solver-false-no-solution.md) | P2/contract | 分母为 0 且固定成本为 0 的退化分支被误判无有限解。 |
| [BUG-016](../../_archived/fixed_bugs/BUG-016-l1-heading-lines-counted-as-paragraphs.md) | P2/contract | L1 混合块中的标题行没有从正文剔除，标题词会生成信号。 |
| [BUG-017](../../_archived/fixed_bugs/BUG-017-evidence-source-allows-non-original-files.md) | P2/contract | 证据来源只排除中间表，没有限定 `原始资料/`。 |
| [BUG-018](../../_archived/fixed_bugs/BUG-018-l1-first-heading-after-preamble-not-found.md) | P2/contract | 有开场白时首个标题无法被识别，L1 文件归属失败。 |
| [BUG-019](../../_archived/fixed_bugs/BUG-019-csv-leading-blank-lines-shift-row-numbers.md) | P2/contract | 表头前空行使数据行号整体偏移。 |
| [BUG-020](../../_archived/fixed_bugs/BUG-020-build-dist-release-readme-stale.md) | P2/toolchain | 发布 README 模板仍写 `.mjs`、`src/` 与硬编码测试数 107。 |
| [BUG-021](../../_archived/fixed_bugs/BUG-021-explicit-absolute-data-dir-accepted.md) | P2/contract | 显式 dataDir 参数接受工作区内的绝对路径。 |
| [BUG-022](../../_archived/fixed_bugs/BUG-022-host-valid-format-low-years-500.md) | P2/contract | 四位数低位年份的合法 quarter/asOf 在 Host 内部变成 500。 |
| [BUG-023](../../_archived/fixed_bugs/BUG-023-evidence-doc-stale-adoption-metric-claim.md) | P2/audit | EVIDENCE 还把已落地的人工采纳统计写成「未实现」。 |
| [BUG-024](../../_archived/fixed_bugs/BUG-024-harness-default-home-symlink-bypass.md) | P2/toolchain | 默认 harness home 是符号链接时，隔离判断只看字面路径。 |
