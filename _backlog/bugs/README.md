# bugs/ · 活跃缺陷卡

> 一文件一张卡：`BUG-<NNN>-<slug>.md`。修完 `git mv` 到 [`../_archived/fixed_bugs/`](../_archived/fixed_bugs/README.md)，文件名不变、内容不重写。调查过、修复未确认的缺陷 `git mv` 到 [`../_archived/suspended_bugs/`](../_archived/suspended_bugs/README.md)。
> 编号规则与取号：新号 = 盘上活跃与归档 BUG 卡的最大号 + 1，直接运行 `pnpm backlog:next-bug-id`。
> 规矩手册 = [`../README.md`](../README.md)；本区子树指令 = [`../AGENTS.md`](../AGENTS.md)；方法 = [`../methods/bug-to-fix.md`](../methods/bug-to-fix.md)。

## 来源分类

每张卡的 frontmatter `source` 是来源的机器可读正本；`## 抓法` 写具体怎么抓到。每张卡只记一个主要来源，同一缺陷如由多个手段复现，在「抓法」里补充。

| `source` | 来源 | 定义 | 本批数量 |
|---|---|---|---|
| runtime | 运行态报障 | 用户或运行中的页面/服务直接报告、或在真实使用状态中暴露 | 0 |
| e2e | 端到端测试 | 隔离 harness + 真实浏览器/探针/CDP，在真实页面状态上操作并观察 | 4 |
| contract | 合同定向探索 | 先读合同/源码，再针对边界输入直接调用引擎、工具或 route resource 的临时脚本 | 17 |
| audit | 验收/流程审计 | 对照已归档卡的验收标准、现行文档和生成物，发现声明与实现不一致 | 1 |
| toolchain | 工具链自测 | 对 harness、build-dist、打包等开发工具做隔离自测 | 2 |
| gate | 既有门禁 | 被现有 `pnpm test`/`verify`/`gate-negative`/probe 当场拦住 | 0 |

说明：本轮基线门禁全绿（`pnpm check`、`probe:harness`、`probe:page`、`probe:schedule` 均通过），所以 `R` 与 `G` 为 0；这些缺陷是门禁之外由真实页面和契约边界探索抓到的。上一轮用户报的 `forbidden` 经诊断为 DSH Host/Origin fence，不属于插件缺陷，未建 bug 卡。

## 建卡工具

`pnpm bug:new --title "<标题>" --severity P0|P1|P2 --source <runtime|e2e|contract|audit|toolchain|gate> --how "<怎么抓到>" (--symptom "<症状>" | --body-file <正文.md>) [--slug <slug>] [--repro-file <脚本>]...`
会分配编号、写入 frontmatter（含 `source`）、把正文放在 `## 抓法` 后、更新下方索引与来源计数，并可以把临时复现脚本收进 `repro/<BUG-ID>/` 加卡内链接。`pnpm bug:index` 重建索引/计数；`pnpm bug:stats [--all] [--json]` 按来源、严重级、状态汇总。来源字段由 `checks/backlog.ts` 校验，模板见下。

## 活跃列表

<!-- bug-index:start -->
| 编号 | 严重级 | 来源 | 标题 | 状态 |
|---|---|---|---|---|
| [BUG-001](BUG-001-empty-existing-data-dir-no-first-run-state.md) | P1 | e2e | 存在但为空的生意管家目录不进入无数据首启状态，页面显示三问空卡片 | 排查中 |
| [BUG-002](BUG-002-malformed-relevant-signal-no-longer-downgrades.md) | P1 | contract | 相关坏信号行在有有效候选时不再把竞品/关键人/承诺风险降为待核实 | 排查中 |
| [BUG-003](BUG-003-snapshot-duplicate-id-last-row-wins.md) | P1 | contract | 周快照取重复商机ID的最后一行，制造虚假的周环比与 Pipeline 虚高 | 排查中 |
| [BUG-004](BUG-004-ellipsis-excerpt-verified-on-original-open.md) | P1 | contract | 打开原文把未通过校验的省略号摘录标成 verified 并高亮 | 排查中 |
| [BUG-005](BUG-005-zero-revenue-quote-claims-target-reached.md) | P2 | contract | 零收入报价的 mustNegotiateText 声称已达到目标毛利，与「不能接」矛盾 | 排查中 |
| [BUG-006](BUG-006-parse-boolean-accepts-non-contract-values.md) | P2 | contract | `是否`字段接受 yes/true/1/no/0，把合同里的「未知」升格为明确判断 | 排查中 |
| [BUG-007](BUG-007-xlsx-extra-column-rejects-table.md) | P2 | contract | xlsx 额外列/空表头列里的不支持单元格会让整张表失败 | 排查中 |
| [BUG-008](BUG-008-xlsx-sheet-fallback-reports-wrong-sheet-name.md) | P2 | contract | xlsx 单工作表回退后，元数据与证据定位写成不存在的表名 | 排查中 |
| [BUG-009](BUG-009-empty-state-refresh-failure-is-silent.md) | P2 | e2e | 无数据状态下刷新失败完全静默，没有错误或 stale 提示 | 排查中 |
| [BUG-010](BUG-010-missing-opportunity-table-claims-no-week-changes.md) | P2 | e2e | 商机表缺失时周环比仍宣称「金额和阶段都没有变化」 | 排查中 |
| [BUG-011](BUG-011-missing-quotes-table-generic-no-quote.md) | P2 | e2e | 报价单缺失时只显示「No quote can be computed」，不说明读不到报价材料 | 排查中 |
| [BUG-012](BUG-012-needs-verification-capped-at-five.md) | P2 | contract | `needsVerification` 被静默截断到 5 单，合同只限制 `attention` | 排查中 |
| [BUG-013](BUG-013-target-price-fallback-cites-floor-price.md) | P2 | contract | 目标毛利无有限报价解时，谈判文本把底线价说成能达到目标 | 排查中 |
| [BUG-014](BUG-014-overview-overflow-crash.md) | P2 | contract | 合法分值的商机求和超过安全整数时，overview 直接抛错而非报告未知 | 排查中 |
| [BUG-015](BUG-015-quote-price-solver-false-no-solution.md) | P2 | contract | 报价价格求解器在分母为 0 且固定成本为 0 时误报无有限解 | 排查中 |
| [BUG-016](BUG-016-l1-heading-lines-counted-as-paragraphs.md) | P2 | contract | L1 标题与正文之间没有空行时，标题被算进正文并凭标题关键词生成风险信号 | 排查中 |
| [BUG-017](BUG-017-evidence-source-allows-non-original-files.md) | P2 | contract | 证据来源只排除中间表/快照，`规则.json` 等非原始资料文件也能被当成已证实原文 | 排查中 |
| [BUG-018](BUG-018-l1-first-heading-after-preamble-not-found.md) | P2 | contract | L1 文件有开场白时无法识别后面的首个标题，可归属文件被跳过 | 排查中 |
| [BUG-019](BUG-019-csv-leading-blank-lines-shift-row-numbers.md) | P2 | contract | CSV 表头前有空行时，数据行逻辑行号从 3 开始而不是 2 | 排查中 |
| [BUG-020](BUG-020-build-dist-release-readme-stale.md) | P2 | toolchain | `pnpm build:dist` 生成的发布 README 仍引用 .mjs、src/ 和旧测试数 107 | 排查中 |
| [BUG-021](BUG-021-explicit-absolute-data-dir-accepted.md) | P2 | contract | 显式 `dataDir` 参数接受工作区内的绝对路径 | 排查中 |
| [BUG-022](BUG-022-host-valid-format-low-years-500.md) | P2 | contract | Host 对四位年份小于 1000 的合法格式 quarter/asOf 返回 500 而不是 400 或正常处理 | 排查中 |
| [BUG-023](BUG-023-evidence-doc-stale-adoption-metric-claim.md) | P2 | audit | EVIDENCE 仍写「采纳率等指标尚未实现」，与已结 07 的人工验收统计冲突 | 排查中 |
| [BUG-024](BUG-024-harness-default-home-symlink-bypass.md) | P2 | toolchain | `runtime/harness-home` 经符号链接指向外部时绕过隔离保护，默认 setup 修改外部 profile | 排查中 |
<!-- bug-index:end -->

## 最近归档

（暂无）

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
