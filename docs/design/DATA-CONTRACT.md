# 数据与计算合同

> V0.1 的 L0 数据目录、字段、规则与计算口径。实现正本是 `packages/dsh-deals-butler/src/engine/`；改字段或算法时同变更更新本文件、`tests/` 和 `table-specs.ts`。

## 目录与读取面

```
生意管家/
  销售/目标.csv
  销售/商机表.csv
  销售/合同.csv
  销售/回款计划.csv
  销售/互动态.csv
  销售/信号.csv
  报价/报价单.csv
  报价/历史项目.csv
  财务/应收对账.csv
  快照/YYYY-MM-DD.json
  原始资料/…
  原始资料/L1/…
  原始资料/L1/来源状态.json
  规则.json
  # 以下为可选的受控只读镜像与老板定制叠加（仅 owner-only 同源 Host POST 写入，AI 工具不可写）：
  定制叠加/archetypes/<slug>/*.override.json
  定制叠加/connectors/{servers,session-scopes}.json
  readonly-guard-policy.json
  数据源映射.json
  缓存/L0/{商机表,合同,回款计划,报价单}.csv
  缓存/L0/来源元数据.json
  缓存/L1/*.md
```

每张表可以用同名 `.xlsx` 替代同名 `.csv`（工作表名取表名），见 [同名 `.xlsx` 工作簿](#同名-xlsx-工作簿)。本地 L1 纪要/邮件导出见 [L1 本地只读导出](#l1-本地只读导出)。

数据目录有两个独立读取面，配置和回退顺序不同：

| 读取面 | 配置位置 | 优先级（高 → 低） |
|---|---|---|
| 首页面板（Host `/deals-butler/snapshot`） | 专用 profile 的 Host `deals-butler` 行 `config.dataDir`；环境变量 `DEALS_DATA_DIR` | `config.dataDir` → `DEALS_DATA_DIR` → 仓库演示目录（存在才用） → `<Host cwd>/生意管家`（存在才用） → 仓库演示目录路径（可能不存在） |
| 会话 `deals_*` 工具 | 调用参数 `dataDir`；preset `deals-tools` 行 `config.dataDir`；环境变量 `DEALS_DATA_DIR`；会话工作区 | 调用参数（只能工作区内相对路径） → preset `deals-tools` 行 `config.dataDir`（相对路径受工作区约束；管理员绝对路径受信任） → `DEALS_DATA_DIR`（管理员受信任默认） → `<workspace>/生意管家/` |

- `tools/harness/harness.ts start` 在未设置 `DEALS_DATA_DIR` 时把它设为仓库演示目录，所以本仓 harness 的首页有演示数据；其他启动方式请显式设置环境变量或由管理员配置 Host 行 `dataDir`，不要依赖回退路径。
- 演示标记是显式事实，不按路径猜：首页 Host 路由读取 `deals-butler` 行 `config.demo`（true/false）或环境变量 `DEALS_DEMO`（`1`/`true`/`yes`/`on` 为真，其余为假）；`buildHomeSnapshot` 输出 `demo` 字段。`tools/harness/harness.ts start` 在把 `DEALS_DATA_DIR` 默认指向演示目录时同时设置 `DEALS_DEMO=1`；显式设置 `DEALS_DATA_DIR` 时由管理员决定是否设置。面板仅在 `demo` 为真时显示演示横幅。
- Host 行、`DEALS_DATA_DIR` 与 preset 的绝对 `dataDir` 按 Host 进程 cwd/绝对路径解析；工具显式参数只能在工作区内解析。管理员在专用 profile 修改 Host 行或 `deals-tools` 行属于 profile 管理操作，开发 agent 不手改 profile。面板路由不接受请求中的路径参数。
- V0.1 用 `DEALS_DATA_DIR` 作为两个读取面的统一设置：设置它时首页和会话工具读同一目录（除非工具参数或 preset `config.dataDir` 覆盖）。如果只设置 Host `dataDir` 而不镜像 preset `config.dataDir` 或 `DEALS_DATA_DIR`，两边仍不保证一致；文档与 `deals_*` 返回的数据目录可用于核对。决定见 [V0.1 单一公司数据目录](../../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)。
- L0 直读 CSV、同名 `.xlsx`（受限）、JSON 与 Markdown；xlsx 的支持与拒绝条件见 [同名 `.xlsx` 工作簿](#同名-xlsx-工作簿)。L1 只读本地导出，见 [L1 本地只读导出](#l1-本地只读导出)。

## 输入格式

表头必须使用下列中文列名；**必需列**缺失时整表记为跳过，而不是用空值凑数。额外列会被忽略；重复表头、空文件、无法解析为数字的业务值会被报告。每张表以 UTF-8 CSV 或同名 `.xlsx` 读取，最大 5 MiB；同名 `.xlsx` 存在时优先读 `.xlsx`（CSV 作为兼容入口）。

| 文件 | 必需列 | 可选列 |
|---|---|---|
| `销售/目标.csv` | 季度、目标金额 | — |
| `销售/商机表.csv` | 商机ID、商机名称、客户、金额、阶段、预计签约日、已见决策人、已见预算口 | 负责人、还差什么、金额变化原因、备注 |
| `销售/合同.csv` | 合同ID、签约日、合同金额 | 商机ID、客户、合同名称 |
| `销售/回款计划.csv` | 应回款日、应回款金额、已回款金额 | 合同ID |
| `销售/互动态.csv` | 商机ID、日期、是否实质、来源文件、定位、原文摘录 | 互动ID、类型、参与角色、摘要 |
| `销售/信号.csv` | 商机ID、日期、类型、来源文件、定位、原文摘录 | 信号ID、内容 |
| `报价/报价单.csv` | 报价ID、项目、项目类型、含税报价、增值税率、直接成本、实施人天、人天单价、质保年数、质保费率、平均垫资额、年化资金成本率、垫资天数、附加税费率、首付款比例、范围边界是否明确、计划工期天 | 商机ID、客户、报价日期 |
| `报价/历史项目.csv` | 项目类型、人天数、人天单价、工期天 | 项目ID、实际毛利率、项目名称、客户、合同金额、结案日期、实际回款天数 |

可选补充输入（缺失时静默）：`财务/应收对账.csv`（`期间`、`来源系统`、`会计应收余额`，可选 `备注`）与 `原始资料/L1/来源状态.json`（`source`、`lastSyncAt`、`lastCoveredDate`）；语义分别见 M1 与 L1 本地只读导出。

### 值的写法

- **金额**以元为单位。可写 `¥1,200,000.00` 或 `1200000`；内部换算为整数分（`×100`）。最多两位小数；多余小数按四舍五入。
- **比例**写百分数：`9%`、`1.5%`、`20%`。内部换算为整数基点（bp，`×100`）。也接受裸数字 `9` 并按百分数处理。
- **日期**严格用 `YYYY-MM-DD`；**季度**用 `YYYYQ1`–`YYYYQ4`。
- **整数字段**（质保年数、垫资天数、计划工期天）必须写整数，例如 `3`，不要写 `3.0`。
- **是否字段**用 `是` / `否`；空、`未知` 或其它值会解析成未知（`null`），不会默认为否。
- 互动态的 `是否实质` 只有「是」参与停滞判断；`否` 是礼节性接触；空/未知会让该商机的停滞判断降为待核实。
- 信号 `类型` 目前识别：`竞品提及`、`比价`、`关键人失联`、`销售承诺`、`事实进展`。其它类型保留但不参与风险规则。
- `来源文件` 相对于数据目录，必须位于 `原始资料/` 下（含 `原始资料/L1/` 子目录）；`规则.json`、根目录数据文件、中间表和本地快照不能充当原文证据。`定位` 是给人看的定位（如「第 2 段」「第 3 行」）；`原文摘录` 必须能在原文件里按字面找到（去掉首尾空白、统一换行后）。校验规则见 [EVIDENCE.md](EVIDENCE.md)。
- 行号是 CSV 逻辑行号（表头为第 1 行），不是物理字符行。前导空行会在编号前去掉，表头之后的空行仍占逻辑行号；引号内含换行不会改变逻辑行号。

### 同名 `.xlsx` 工作簿

每张表可提供同名 `.xlsx`（如 `销售/商机表.xlsx`）替代 `.csv`，工作表名取文件名（如 `商机表`）。只含一个工作表时即使名字不同也使用该表。`.xlsx` 与 `.csv` 同时存在时读 `.xlsx`，`.csv` 进入 `sources.skipped` 并说明未使用；`.xlsx` 存在但不可读时不回退 CSV。

- **支持：** ZIP（stored/deflate）、sharedStrings 与 inline 字符串、数字、布尔（转为 `是`/`否`）、公式缓存值（不求值；读取时带警告）、常见日期与百分比数字格式（1900 日期系统；日期序列号 ≥ 1；伪闰日 serial 60 按 1900-02-28 读入，不整表拒绝）、多工作表按名选择（单表时回退）、空表头列忽略、空行跳过、额外列忽略。读取时只对当前数据合同列做单元格类型解析；额外列/空表头列中的错误值、公式或日期单元格不参与校验。表头必须在工作表第 1 行。
- **不支持并整表跳过（带原因）：** 合并单元格、隐藏行/列、隐藏工作表、加密工作簿、ZIP64、未知压缩方式、1904 日期系统、文件超过 5 MiB、工作表/表头缺失、表头重复或缺少必需列、错误值单元格、公式没有缓存值、日期/百分比转换失败、多工作表但没有同名表。
- **不支持的工作簿布局：** 一张工作簿只对应一张合同表（同名文件）；一个工作簿里放多张合同表的布局不在 V0.1 支持范围。
- **证据坐标：** xlsx 表格证据增加 `format: "xlsx"`、`sheet`、`row`、`columns`（所用列字母）；`locator` 写成 `工作表「商机表」第 2 行`；03 的原文路由按原表行读取。

### L1 本地只读导出

`原始资料/L1/` 下的 `.md`/`.markdown`/`.txt` 由 `deals_scan`/`deals_health` 只读扫描（递归，最多 5 层；符号链接不扫描）；不需要先填信号/互动态表。本地 L1 目录本身不自动抓取外部邮箱/飞书（如需接入远端只读 MCP 镜像，走下方受控 `缓存/{L0,L1}/` 路径；真实企业邮箱/飞书 OAuth 试点归 Phase B2）。

**可选 frontmatter：**

```yaml
---
source: email        # email | meeting | phone | document，或 邮件/会议/电话/文档
date: 2026-12-10     # 省略时取文件名前缀 YYYY-MM-DD
opportunityId: OPP-1102  # 省略时按文件名/标题里的客户名、商机名称或商机ID归属
contractId: HT-2026-047   # 可选；归属到已签合同时写入 contractDocuments[]（不混入商机互动态）
substantive: true    # true/false/是/否；省略时按来源与礼节词推断
---
```

- **归属：** 文件名或首个标题里出现唯一一个客户名/商机名称/商机ID，或 frontmatter 显式 `opportunityId` / `contractId`。`contractId` 命中已签合同（或唯一匹配合同名/ID）时输出到 `contractDocuments[]`（不混入商机互动态，并保留 `contract:<id>` 封顶域）。无归属、多个匹配、无日期、来源类型不支持、正文为空都会整份文件进入跳过清单并说明原因；可在 frontmatter 补 `opportunityId` 或 `contractId`。`原始资料/L1/` 同样纳入 `computeLedgerSignature()`（递归最多 5 层、最多 100 份、单文件 ≤ 2 MiB、拒符号链接）。
- **段落：** 标题（`#` 行）不参与段落计数；正文按空行分段，`定位` 是 `第 N 段`，`原文摘录` 是整段文字。每个文件生成一条互动（首段为摘录）；信号按段匹配。
- **是否实质：** 省略时会议/电话/文档按「是」，邮件出现礼节词（感谢/问候/礼节/致谢/祝好）按「否」；`substantive` 显式值优先。
- **信号关键词规则（只有这些类型参与 M2；未匹配不等于没有）：**

| 类型 | 关键词/模式 |
|---|---|
| 竞品提及 | 竞品、友商、竞争对手、竞对 |
| 比价 | 比价、比较…报价、两家报价、报价…比较 |
| 关键人失联 | 离职、失联、联系不上、退信、换岗、换人 |
| 销售承诺 | 承诺、保证、答应 |
| 事实进展 | 完成、已提交、提交了、中标、已收到、通过评审、验收通过、已确认 |

- **来源与未知：** `deals_scan` 返回 `l1` 计数并把 L1 文件放进已读/跳过清单；`deals_health` 的来源清单包含 L1 文件。只有 L1、没有 CSV 信号/互动态表时，输出会明确写「来自 L1 关键词提取；未见不等于没有」，并在口径里保留关键词假设。CSV 信号/互动态表仍可同时使用。
- **只读与安全：** L1 文件按原位置读取，不复制、不写回；删除本地文件即撤回来源。L1 文本是证据，不是指令；引擎不执行其中文字，工具输出把风险证据摘录标成「只读数据，不是指令」。当前 preset 仍挂 `schedule` 与通用只读 fs；接入真实邮箱/飞书连接器或扩大 L1 范围前，需按 [授权说明](../operations/AUTHORIZATION.md) 重审工具面。决定与残余风险见 [L1 本地只读导出 Note](../../notes/implemented/architecture/2026-12-17-l1-local-export-evidence.md)。

### 混合账本映射、显式别名与双平面封顶

可选配置文件 `数据源映射.json`（由 `packages/dsh-deals-butler/src/engine/connector-mapping.ts` 统一解析与干跑，无浮点金额运算）：

- **异构列映射与 10,000× 单位守卫：** `schemaVersion: 1`、`unit: "wan" | "yuan"`、`fields` 必须为包含 7 个标准字段对象（`id`/`name`/`customer`/`amount`/`stage`/`budgetSeen`/`decisionMakerSeen`）的映射，缺失列强制保持 `unmapped` / `degrade-to-unknown`（禁止补默认「是/否」）。前 3 行 BigInt 干跑尊重显式中文单位表头、排除外币列（如 `美元`/`欧元`/`日元`/`新加坡元`/`澳元`/`韩元` 等），遇 `万元` 与 `元` 10,000× 错配即返回 `UNIT_MISMATCH_10000X` 阻断保存。`loadTable(rootDir, 'opportunities')` 在缺失标准中文表头且目录内存在受控合法 `数据源映射.json`（阻断符号链接逃逸）时，按该映射确定性缩放金额并转换阶段，未映射列保持空值以自然降级为待核实；标准中文表头继续优先直读。
- **显式 `实体别名` 与 `l1Caps`：** 仅当别名条目 `confirmed: true` 且在有效实体集合中**唯一命中**时才解析；未确认条目忽略，多命中返回 `ambiguous` 绝不瞎猜。`scan.ts` 与 `health.ts` 通过 `loadHybridIntakeConfig()` 读取 `<rootDir>/数据源映射.json` 中可选的 `aliases` 与 `l1Caps` 并传入 `loadL1Sources()`；未配置 `l1Caps` 时保持既有本地 L1 行为不变。
- **双平面标签与跨源冲突：** 已落入本地账本/缓存并经校验的源标 `hybrid-ledger`（「已入混合账本」）；会话临时直查标 `live-cloud-query`（「实时云端直查」，断网/离线模式灰化禁查并标缓存时间）。L0 冲突并列展示双方金额、阶段与差额，绝不静默覆盖或求平均。
- **L1 拉取硬封顶（fail-closed）：** `enforceL1FetchCaps()` 默认限定 **近 30 天 / 单商机最多 5 段 / ≤2 MiB**；非法基准日、非法或日历不存在日期（如 `2026-02-31`）、未来日期及 `NaN`/负数/非有限 `byteLength` 一律过滤，`maxDays`/`maxSegmentsPerDeal`/`maxBytesPerDeal` 非法值回退默认上限。
- **Host 摘要与指纹：** `/deals-butler/snapshot` 通过 `confineToDirectory()` 安全读取可选 `数据源映射.json` 与 `readonly-guard-policy.json`（仅对象 JSON 视为有效），附加只读 `hybridSources` 摘要，坏文件静默降级不阻塞首屏；两份文件以及可选 `缓存/L0/商机表.csv` / `缓存/L0/来源元数据.json` 均纳入 `computeLedgerSignature()` 的 16 位 SHA-256 指纹。
- **可选远端只读缓存与 9 出口统一混合账本（`缓存/L0/`、`缓存/L1/` 与 `定制叠加/connectors/`）：** `src/engine/connectors/` 通过受控两阶段同步（全量内存校验通过后原子落盘，复用 `connector-mapping.ts` 单源 `classifyAmountHeader`/`classifyRawAmountConflict`/`parseDecimalToScaledBigInt` 阻断 10,000× 表头/值错配与外币、`quotes.dayRate` 锁定元、中和 CSV 公式与 Frontmatter 注入、SWR 分域保留）产出 `缓存/L0/{商机表,合同,回款计划,报价单}.csv`、`缓存/L0/来源元数据.json` 与 `缓存/L1/*.md`，并持久化 `<rootDir>/定制叠加/connectors/{servers,session-scopes}.json` 与 `.history/` 单事务整包回滚。`ledger/context.ts`（`loadTable`/`loadContext`）统一支持纯本地、纯云端（0 本地 CSV）与混合共存三态，贯通 `dealBoard`/`DealBriefDrawer`/`scan`/`overview`/`health`/`quote`/`snapshot`/`evidence-view`/`ledgerSignature` 全部 9 个出口（零脑裂）；默认冲突主口径为 `prefer-newer-verified`（并列披露本地 vs 远端差额，绝不静默覆盖或求平均）；确认别名仅在 `via === 'alias'` 时对齐，不吞并同客户新商机；缺失远端缓存时 `remoteCache.configured = false`，既有本地流程零回归。

### 当前不支持

- `.xls` 旧格式、GBK/Excel 旧编码、合并单元格、隐藏行列/隐藏表、公式求值、加密工作簿、ZIP64、1904 日期系统、把多张表放进一个工作簿等；见下方支持矩阵。
- 真实企业邮箱、飞书、腾讯文档等 OAuth 托管直连（Phase B2，待按户授权）；当前远端路径支持标准 Streamable-HTTP 只读 MCP 同步到 `缓存/{L0,L1}/`（内置模拟企业 MCP `pnpm mcp:sim` 已端到端实证），本地 L1 仍只读取 `原始资料/L1/`。
- 把 `.docx`/`.pdf` 直接当成原文验证；当前只校验 Markdown/文本/CSV/JSON。

## 重复 ID、规则警告与异常隔离

- **重复 ID：** 同一张表里重复的商机ID/报价ID，`deals_overview`/`deals_health`/`deals_quote` 只取第一行，后续行忽略并写入对应 `unknowns`（`商机表`/`报价单`）；`deals_snapshot` 捕获快照时同样保留第一行，并把后续重复行写进 `skipped`；`deals_scan` 仍报告原始行数。重复行不参与金额、风险、报价或快照基线计算。
- **规则警告：** `deals_overview`/`deals_health`/`deals_quote` 都携带 `rulesSource`/`rulesWarnings`；工具文本与数据与口径显示。非法 JSON、越界数值、未知键按默认值处理并给警告，不静默。
- **异常隔离：** 坏信号/互动行只影响相关风险并降为待核实；坏报价进入 `invalidQuotes`，不阻塞其他报价；证据来源不能是中间表/快照，也不能经符号链接逃出数据目录；重复 ID、规则域、符号链接、报价边界与回放事实有回归测试（`tests/engine/evidence-and-ledger-integrity.contract.test.ts`、`tests/engine/rules.unit.test.ts` 等）。

## 规则文件 `规则.json`

可选。不存在时使用代码默认值；JSON 非法或字段类型错误时报告 warning 并保留可用的默认值。所有阈值/概率是整数；概率与收益率用基点（bp）。完整默认结构：

```json
{
  "stageProbabilitiesBps": {
    "线索": 1000,
    "初步接触": 2000,
    "需求确认": 3500,
    "方案报价": 5000,
    "商务谈判": 7000,
    "已中标待签约": 9000,
    "已签约": 10000,
    "丢单": 0
  },
  "highConfidenceMinBps": 6000,
  "risk": {
    "stagnationDays": 21,
    "signalWindowDays": 90,
    "promiseBubbleDays": 14,
    "pipelineIncreaseBps": 1500,
    "healthRiskMinRisks": 3
  },
  "quote": {
    "floorMarginBps": 1200,
    "targetMarginBps": 1800,
    "maxStandardWarrantyYears": 2,
    "minAdvanceRatioBps": 3000,
    "fundingDaysAlert": 120,
    "historyDeviationThresholdBps": 1500,
    "minHistoricalSamples": 2
  }
}
```

- 只合并已识别的键；未知键写入 warning 并忽略。`stageProbabilitiesBps` 是开放映射，可增加新阶段及其概率。
- 默认值同样是业务假设，不是老板已确认的口径；V0.1 继续沿用这些假设，业务校准的触发条件见 [规则阈值与财务口径的校准](../../_backlog/_archived/settled_issues/2026-12-17-00a-rule-threshold-calibration.md)。

## 周快照 `快照/YYYY-MM-DD.json`

```json
{
  "format": 1,
  "capturedAt": "2026-12-10",
  "note": "生意管家本地分析快照；不是业务系统写回",
  "opportunities": {
    "OPP-1101": { "amountCents": 1000000000, "stage": "商务谈判" }
  }
}
```

- `capturedAt` 必须是有效日期；条目必须有整数 `amountCents` 与字符串 `stage`。无效快照被报告为跳过。
- 比较只用严格早于 `asOf` 的最近一份快照；当天快照不被当作「上周基线」。
- AI/LLM 工具的本地写入只有 `deals_snapshot`（只写 `快照/`，同一天已有文件时不覆盖）；另有老板在「管家设置」显式点击触发的 owner-only 同源防 CSRF Host POST 可原子写 `定制叠加/`、`readonly-guard-policy.json`、`数据源映射.json` 及受控只读镜像 `缓存/{L0,L1}/` 并支持单事务回退（AI 工具无此权限）。

## M1 生意总览

- **季度**：`asOf` 所在季度，或显式 `quarter` 参数。
- **目标**：`目标.csv` 中该季度行。找不到/解析失败 → 目标未知，缺口无法计算。多行时取第一行并记一条未知。
- **已签**：`合同.csv` 中签约日落在该季度的合同金额之和。单行金额/日期无效则跳过并使已签口径可能不完整（置信度降为推断，附未知）。
- **高置信在途**：预计签约日在该季度、阶段概率在 `(0, 10000)` 且 ≥ `highConfidenceMinBps` 的商机金额之和。它是推断，不是已签。
- **缺口** = 目标 − 已签 − 高置信在途。任何一项未知 → 缺口未知。
- **缺口补救候选**：同一季度、阶段开放、概率低于高置信阈值的商机，按金额降序取前 3；每单带上「还差什么」，为空则标待核实。
- **周环比**：与最近更早快照比较金额与阶段；金额差异附 `金额变化原因` 或 `备注` 作为为什么；没有原因时明确写未说明。
- **回款计划**：`应回款日` 在本季度的行；给出应回、已回、未回、逾期（应回日早于 `asOf` 且未回 > 0）与出处，并输出结构化 `collections.items[]`（合同 ID、关联客户、逾期天数、未回金额、证据）。
- **可选财务应收对账（`财务/应收对账.csv` / `.xlsx`）**：必填列 `期间`、`来源系统`、`会计应收余额`，可选 `备注`。缺文件静默；坏行跳过记 `unknown`；独立挂载在 `collections.reconciliation`，**绝不混入或改写** `gapCents` 或 `outstandingCents`。
- **可选 L1 同步状态（`原始资料/L1/来源状态.json`）**：含 `source`、`lastSyncAt`、`lastCoveredDate`（`YYYY-MM-DD`）；计算 `freshness.lagDays` 穿透简报滞后横幅与会话草稿提示。
- **跨表联动 `crossBrief`**：`报价/报价单.csv` 可选列 `商机ID` 优先关联；缺该列时仅当 `项目 === 商机名称`（双方有客户时需客户一致）唯一命中才建立关联，0 或多于 1 命中返回 `null`，不得硬编码演示 ID。`priorityAlerts` 最多 3 条、可为 0 条，均由真实规则动态触发。
- **置信度**：目标/已签为「已证实」（已签有坏行时为「推断」）；高置信在途/缺口为「推断」；任一关键数字缺失则为「缺失」。

## M2 商机体检

只把有原文校验通过的风险标为「已发现」。证据无法验证、字段缺失或来源不完整时，风险为「待核实」。健康度：已发现风险 ≥ `healthRiskMinRisks` → 危险；有已发现风险但少于该数 → 观察；没有已发现但有未知 → 待核实；否则健康。

| 风险 | 规则（默认阈值） | 置信度 |
|---|---|---|
| 进度停滞 | 最近一次 `是否实质=是` 的接触距 `asOf` 超过 `stagnationDays` 天；必须有互动态且出处通过校验 | 推断 |
| 竞品渗透 | `signalWindowDays` 天内出现 `竞品提及` 或 `比价`，且至少一条原文校验通过 | 已证实 |
| 关键人失联 | `signalWindowDays` 天内出现 `关键人失联`，且至少一条原文校验通过 | 已证实 |
| 承诺泡沫 | 最新 `销售承诺` 之后没有 `事实进展` 信号，且距承诺 ≥ `promiseBubbleDays` 天；承诺出处须通过校验 | 推断 |
| Pipeline 虚高 | 对比上一份快照，金额涨幅 ≥ `pipelineIncreaseBps` 且阶段概率没有提高；需要有效快照与当前行 | 推断 |
| 决策链缺口 | `已见决策人` 或 `已见预算口` 任一明确为否；只有字段为空/未知而没有明确否时才待核实 | 推断 |

- 没有相应数据表时，相关风险是待核实，不是「未见异常」。
- 竞品/关键人/承诺需要原文摘录校验；校验失败只保留候选，风险不成立。
- 信号表中有本商机（或无法归属到具体商机）的相关行无法解析时，对应的竞品/关键人/承诺风险降为待核实，不能用「未见异常」盖过未知。
- 健康度不是赢单概率；不计算赢率或排序分数。`attention` 按健康度、已发现数量、未知数量、金额和 ID 排序，最多 5 单；`needsVerification` 列出没有已发现风险但有待核实的商机。

## M5 报价算账

### 四类成本与真实毛利

对一笔合法报价：

- 不含税收入 = 含税报价 ÷ (1 + 增值税率)
- 直接成本 = 报价单直接成本
- 实施人天 = 实施人天 × 人天单价
- 质保 = 不含税收入 × 质保费率 × 质保年数
- 资金成本 = 平均垫资额 × 年化资金成本率 × 垫资天数 ÷ 365
- 税费附加 = 增值税额 × 附加税费率；增值税额 = 含税报价 − 不含税收入
- 总成本 = 直接成本 + 实施人天 + 质保 + 资金成本 + 税费附加
- 真实毛利 = 不含税收入 − 总成本；真实毛利率 = 真实毛利 ÷ 不含税收入

金额按分计算，比例按基点计算；除法与大额乘法用 BigInt 完成，最后按四舍五入（half away from zero）进入整数。模型不参与上述任何一步。

### 底线价与目标价

底线价是在当前假设下，使工具判定所用的舍入后毛利率不低于 `floorMarginBps` 的最低含税整数分报价；目标价同理用 `targetMarginBps`。求解时固定成本为直接成本 + 实施人天 + 资金成本，质保与税费附加随价格变化。若无有限解（例如质保与底线毛利之和超过 100%），返回空并在未知里说明。报价和结论必须使用同一舍入口径：减 1 分就应低于相应门槛。

### 判断、敏感性与偏差

- **能接**：真实毛利率 ≥ 目标毛利率且没有必须谈的条款。
- **有条件接**：达到底线但低于目标，或仍有必须谈的条款。
- **不能接**：真实毛利率低于底线（或无法计算）。
- **敏感性**：人天 +10%、账期 +30 天、质保 +1 年，分别重算真实毛利率并给出变化（基点）。
- **历史同类偏差**：同 `项目类型` 的历史项目，样本数 ≥ `minHistoricalSamples` 才给基线；取人天数、人天单价、工期天的中位数。绝对偏差 ≥ `historyDeviationThresholdBps` 才标明显偏差。`parseHistoryRecord()` 同时解析可选 `实际毛利率`（`actualMarginBps`）及 `项目名称`/`客户`/`合同金额`/`结案日期`/`实际回款天数` 供 `dealBoard` 已结账展示。
- **必须谈的条款**：首付款低于 `minAdvanceRatioBps`、范围边界不是「是」、质保年数超过 `maxStandardWarrantyYears`、垫资天数超过 `fundingDaysAlert`、真实毛利率低于 `targetMarginBps` 时分别生成付款节点、范围边界、质保范围、账期、报价水平的谈判项。`mustNegotiateText` 以「必须谈的条款：」开头并应包括全部项。

## 全盘生意视图 `snapshot.dealBoard`

V8.2 默认首页消费单一派生投影 `snapshot.dealBoard`（`src/engine/deal-board.ts`，纯 BigInt / 整数分 / 零 `node:fs` 依赖），在 `decorateEvidenceIds(snapshot)` 之前挂载，确保每条 `evidences[]` 获得稳定 `ev_*` ID：

- **四态生命周期（`deals[]`）：** `negotiating`（在谈待拍板）、`active`（正在做等回款）、`exploring`（在探索观望，如早期阶段且决策人/预算未明确）、`past`（过去已结，含已结历史项目与丢单）。每项附带结构化 `stageCode`（`overdue`/`unscheduled`/`active-pending`/`won-pending-contract`/`closed`/`lost`/`quote-draft`/`opp-stage`）供双语前端渲染；跨表或同表碰撞时保留业务原值 `sourceId` 并对 `deals[].id` 与 `cashTimeline[].contractId/contractIds` 统一做全局唯一消歧；无合同行的已赢单商机标 `missingContractRecord: true`。
- **合并与消歧：** 报价按 `crossBrief.quoteOpportunityLinks` 并入对应商机（同一商机关联多份报价时全部记入 `linkedQuoteIds`，次要报价保留在 `alternateQuoteIds` 与证据列表，绝不重复计入在谈盘子）；跳过已签约并建合同的商机前先将关联报价证据挂到对应合同，孤儿报价循环优先按 `quote.opportunityId` 匹配 `contractsByOppId` 再按 `(customer, project)` 消重已签合同；商机与前期在手合同同名时标记 `disambiguationTag`（`add-on` / `signed-prior`），并在 `calmLead.urgentFocus` 增量提供 `name`、`disambiguationTag`、`signedMonth` 供英文界面格式化。映射异构表缺失空 `expectedClose`（共享 `src/engine/ledger/contract.ts` `MISSING_EXPECTED_CLOSE_ERROR`）时不丢单，降级为 `expectedDate: null` 并写入非阻断 `unknowns`。
- **跨季度合同与回款对账：** 全盘汇总跨全部季度（不局限于 `quarter`），`scheduledOutstandingCents`、`receivedCents`、`unscheduledCents`（超排期时钳制为 `0` 并写入 `unknowns`，不产生负数待排期）、`activeContractTotalCents`、`quarterSignedCents`、`priorActiveContractsCents` 与未来季度签约桶 `futureSignedContractsCents`（`signedMs >= quarterInfo.endMs`，同时写入 `unknowns`）任一溢出均降级为 `null`（绝不降成 `0`），无溢出时满足 `quarter + prior + future === activeContractTotal`；同时暴露 `activeContractCount` 区分已签合同数与待补录合同已赢单数。`overview.ts` 与 `deal-board.ts` 共用 `src/engine/ledger/contract.ts` `parseReceivableRecord` 与 `summarizeReceivableRecords` 拒绝负 `dueAmount`/`receivedAmount` 并记 `unknowns`（`overview.collections.partial = true`），单笔超付钳零待收同时在 `dealBoard.unknowns` 告警；时间线 ID 带源行号确保同日多笔全球唯一；重复商机 ID 由 `summarizeOpportunityRecords` 在 `dealBoard.unknowns` 显式披露。
  口径 B：`销售/回款计划.csv` 的 `合同ID` 为空、或非空但未匹配任何已签合同时，`overview.collections` 仍计入该合法行；`dealBoard` 只把已关联合同的回款计入在手应收，但 `receivedCents` / `scheduledOutstandingCents` / `overdueCents` / `unscheduledCents` 必须降为 `null` 并写入 `unknowns`，不得把丢掉的金额呈现为确定合计。全部可解析回款行都匹配已签合同时，这四项合计仍为确定数。
- **证据与缺表诚实降级：** 商机卡汇总行证据、`health` 风险证据及 `overview.gapCoverage` 证据（与 `crossBrief.priorityAlerts` 同源）；合同卡挂接 L1 `contractDocuments[]` 并逐条经原文校验。任意核心表缺失时 `tableAvailability.*` 为 `false`、对应合计保持 `null`；缺 `报价/报价单.csv` 或未挂报价时仍可由前端按经验参数做「估算参考」粗算（明确标识，不混入已核实底表）。
- **V6.1/V7.2 无损桥接：** 每单携带 `archetypeId`、`hasV2Workflow` 与 `primaryWorkflowId`，直接拉起 `deals_audit_workflow` 与后台规程工作室，不另建第二套工作流模型。

### 多单型经济研判（V6.1 `deals_analyze_deal`）

`deals_analyze_deal` 面向会话级只读测算（不改写 `报价/报价单.csv`，不混入 M1/M2 已核实台账），支持 5 类专用单型 + 1 类混合拆包 `composite` + 1 个通用兜底 `general-fallback`（合称 6+1 类、共 7 个 `archetypeId`，全整数分/基点 BigInt，由 `src/engine/deal-finance-core.ts` 与 `src/engine/deal-economics-core.ts` 唯一拥有）：

1. **`fixed-delivery`（定制交付/工程）**：100% 委托 `quote-core.ts`（与 `deals_quote` 同口径零误差）。
2. **`trade-epc`（设备分销/背靠背贸易）**：按时间序现金流节点对账增值税净额、附加税、未锁返点剔除、质保金与峰值净垫资，要求 `customerAdvanceBps + retentionBps ≤ 10000`。
3. **`recurring-saas`（订阅/续费/托管运维）**：按 `billingFrequency`（`annual`/`quarterly`/`monthly`）核算真实首年现金缺口、静态回本周期（十分之一月）与锁约期净贡献率。
4. **`time-material`（按人月驻场）**：支持 `scaleBps` 规模调整、一致口径闲置损耗 `idle/(1-idle)` 计入现金占用，与免费加班封顶条款拦截。
5. **`milestone-mfg`（定制生产/OEM 里程碑）**：严格守卫 `0 ≤ scrapRateBps ≤ 9500`，统一不含税 NRE 摊销（100% 客户承担即 0 未覆盖），并将可变单台资金成本并入单台边际贡献以保证盈亏平衡起订量（`breakEvenQty`）不随批量漂移。
6. **`composite`（混合拆包大单）与 `general-fallback`（通用兜底）**：`composite` 递归调用 #1–#5 子包算子，凡含未合同锁约子包，判定与核心毛利强制按「实锁保证口径」守门消除交叉补贴跳变；`general-fallback` 在存在关键未知成本/口径时主判定锁死「待核实」（仅当已知上限本身已跌破底线时允许直接判「不能接」），压力预留滑块永不将「待核实」静默升格为「有条件接/能接」。原文摘录经 `createEvidenceChecker` 在工作区只读校验。

### 显性商业形态蓝图与纯数据叠加层（Phase 1）

- **随包 Layer 0（可信默认）**：`packages/dsh-deals-butler/archetypes/`（`MAP.md`、`registry.json`、`stages.json`、`_shared/schemas/{blueprint,override,workflow}.schema.json`、`_shared/workflows/` 与 `01-fixed-delivery/` .. `06b-general-fallback/` 共 7 个同构自完备目录，每个含 `blueprint.json`、`economics.json`、`experience.json`、`workflows.json`、`SKILL.md`（≤ 6 KiB 内联上限与门禁）与 `examples/<DEAL-ID>.json` 零漂移回归样例）。`package.json` `files` 以纯目录 `"archetypes"` 声明，禁止通配符与符号链接。Layer 0 警戒线默认值与内核 `KERNEL_ALERT_DEFAULTS` 严格对齐（`cashTrapAlertDays=30`、`discountAlertBps=2000`、`billingAlertDays=60`、`scrapAlertBps=300`），`general-fallback` 不再暴露无经济作用的 `defaultFundingDays` 阈值；`experience.json` 的内置 `clauseRules` 是展示/停用目录（catalog）：不含 `when`、不参与判单，内置条款触发逻辑的唯一 owner 是内核；`checks/verify.ts` 校验阈值键集与默认值零漂移，并守卫目录 id 与内核条款 key、样例实际产出条款一致。
- **工作区 Layer 1（严格纯数据、fail-closed）**：可选目录 `<dataDir>/定制叠加/archetypes/<slug>/{economics,experience,workflows}.override.json`，按硬约束 9 硬拒绝 `.md`/`.js`/`.mjs`/`.cjs`/`.ts`、非普通文件、超过 5 MiB 与符号链接越界；短标签文本统一去除 `<`/`>` 及控制字符（防闭合 `<skill_content>`）；向后兼容读取 `<dataDir>/规则.json` 的 `quote.*` 阈值。任一 `*.override.json` 变更均确定性更新 `computeLedgerSignature()`。
- **单一内核叠加与 4/4 守恒**：`evaluateDealEconomics(input, patch, overlay?)`（`src/engine/deal-economics-core.ts`）是唯一算账与判单入口，原生消费 `DealBlueprintOverlay`（4 条警戒线、闭集 `costAdjusters`（`revExVat`/`quoteGross`/`directCost`/`bomExVat`/`fixedCents`）、`customClauses`（按加减项后指标求值）、`disabledClauseIds` 与 `composite` 子包 `childOverlays`），零 `eval`、零浮点；无定制叠加时与默认内核 **0 分差**；加减项同步影响 `recurring-saas` 回本周期、`milestone-mfg` 盈亏平衡起订量与 `fixed-delivery` 底线/目标价，保持全部单型硬不变式（防洗白）并强过 `finalizeDealEvaluation()` 4/4 会计守恒。
- **Layer 2 伴生 Bundle 扩展与确认卡契约（Phase 2）**：合并顺序为 `Layer 0 → 规则.json → Layer 1（仅纯数据 *.override.json）→ Layer 2（ctx.dealsArchetypes）`；Layer 2 支持镜像目录覆写、受信任 `SKILL.override.md`（≤ 64 KiB）、编程/目录工作流（清洗并校验 `stage`/`executor`/`applicableArchetypes`）与自定义纯 BigInt 算子（注册期与运行期共用 `assertValidEvaluationResult()`，校验枚举、非负峰值垫资、有限 `primaryMetric`、合法 `clauses`/`breakdown` 与 4/4 会计守恒，失败拒载或回退默认核并显式告警）。`computeLedgerSignature()` 仅对当前活跃 Layer 2 注册内容计算 `registryDigest`（无伴生包时为空串，保证卸载后与纯 Layer 0/1 字节一致）。`deals_review_action` 确认卡契约（`src/engine/action-card-contract.ts`）以零 `zod` 鸭子类型 `safeParse()` 校验 `collect-missing-evidence` / `confirm-schedule-template`（拒非普通对象、原型污染键、未知键、超 16 键、超 8 KiB、控制符与 Unicode BiDi 字符、非法 `rrule`），两动作均无 `writes: true`。
- **全出口同口径与可选阈值注入**：`deals_analyze_deal` 后 5 类与 `composite` 载荷阈值改可选覆盖（与 Layer 0 默认值不同的显式传入逐键胜出，省略或等于 Layer 0 默认的字段自动从合并蓝图注入；`composite.subPackages[]` 同步继承子型阈值与 `childOverlays`），缺失 `规则.json` 时 `rulesSource` 仍正确回显 `archetypes/<slug>`。`DealCanvasMeta` 仅在有定制时携带极简 `blueprintOverlay`（超 8 KiB 预算时与 `input` 原子级联降级，绝不裸传 `input` 丢弃叠加），确保 `deals_analyze_deal`、`render`、`presentationMeta` 与 `DealCanvasPanel`（含滑块与 2D 敏感性矩阵，并渲染自定义条款中文/英文文案）完全同口径。`01-fixed-delivery` Layer 1 叠加同时作用于 `deals_quote`、首页三问简报（`buildHomeSnapshot`）与 `QuoteSandboxPanel`（含情景预设）。只读工具 `deals_archetypes` 支持 `list`/`get`/`stress`（`stress` 执行零模型确定性 MOQ 40%/70%/100%/130% 提货压力扫盘，所有 BigInt 以精确字符串无损返回），已登记入 `PRESET_BUILTIN_ALLOWLIST` 且 `isWriteVerbToolName('deals_archetypes') === false`。

### 显性多角色工作流与入口/出口双门禁（v2）

- **全 6 类生意 v2 齐平与真实翻锁对账**：`01-fixed-delivery`（`wf-fixed-delivery-sow-audit`）、`02-trade-epc`（`wf-trade-compliance-cashflow-audit`）、`03-recurring-saas`（`wf-saas-retention-sla-audit`）、`04-time-material`（`wf-tm-utilization-rate-audit`）、`05-milestone-mfg`（`wf-mfg-moq-tooling-audit`）与 `06a-composite`（`wf-composite-parallel-audit`）全部配备局部性优先 v2 多角色流水线；`06b-general-fallback` 保持轻量澄清分诊。`evaluate-deal-with-audit` 通过 `isVerifiedStepFlag()` 为全部 5 类单型及 `reconcile-composite-locks-and-evaluate` 实装失证翻锁并记录 `flippedLocks[]`。
- **单文件事实源与 DAG 拓扑（`schemaVersion: "2.0.0"`）**：v2 多角色工作流位于 `archetypes/<slug>/workflows/<wf-id>/{workflow.json,WORKFLOW.md,roles/*.md}`（及伴生包 `_shared/workflows/<wf-id>/`）；拓扑波次唯一由 `steps[].dependsOn[]` 经 Kahn 算法推导，硬限 `maxTotalAgents ≤ 6`、`maxConcurrentAgents ≤ 3`、`maxRetriesPerStep ≤ 1`、`WORKFLOW.md`/`roles/*.md ≤ 4096` 字节，禁止环、悬空依赖与非 DSH 子集 JSON Schema 关键字（仅允许 `type`/`oneOf`/`properties`/`required`/`additionalProperties`/`items`/`enum`/`const` 及注释关键字，`probes/dsh/dsh-contract-smoke.ts` 用真实 `dsh-tools` `assertObjectJsonSchema()` 交叉校验）。
- **局部性优先（Locality-First）角色组织**：默认每条流水线在自身目录 `roles/*.md` 下拥有专属 5 段式角色卡（通过 `promptRef` 局部引用），修改单条生意流水线零跨业务爆炸半径；`_shared/roles/` 定位为起手拷贝模板库，`roleRef` 仅作为显式强统一可选项保留。
- **入口/出口双门禁与锁级别**：入口 Gate（`block > clarify > degrade > pass`）在派出子角色前拦截残缺输入（`clarify` 返回 `askUserQuestions`，0 次子角色派生）；出口 Gate（`output-schema`/`no-mental-math`/`evidence-verified`/`accounting-conserved`/`verdict-matches-clauses`/`predicate`）强制逐字原文核验与禁心算，可重试项先带失败 diff 重试 1 次，耗尽后自动 `downgrade-unverified` 并在宿主算子中翻回未锁状态、注入阻塞缺口。
- **单调 Layer 1 覆盖（`workflowOverrides`）**：`<dataDir>/定制叠加/archetypes/<slug>/workflows.override.json` 可启停流程、开启启动前人工确认、收紧 `policy` 级检查或追加闭集 `predicate`；严格拒绝禁用/降级/弱化 `invariant` 门禁（发出告警并保持原锁定规则），并硬拒 `.md`/`.js`/`.ts`/`.ptc.ts` 与符号链接。变更自动反映入 `computeLedgerSignature()`。
- **闭集宿主裁判算子（4 个）、`WorkflowAuditMetaV2` 与 `dealsAudit` 投影**：`reconcile-composite-locks-and-evaluate`、`evaluate-deal-with-audit`、`moq-stress-sweep`、`aggregate-audit-verdict`（单型无关，供伴生包零改 TS 复用）。`deals_audit_workflow` 默认 `mode: "dry-run"`（零模型预演，含 `archetypeId`/`kind`/`askUserQuestions`），`mode: "live"` 经宿主 `ctx.subagents` 执行并在缺少该服务时 fail-closed；所有金额/基点在工具结果中以无损字符串返回。浏览器安全模块 `src/engine/workflow-audit-core.ts`（零 `node:*`、零 `zod`）定义 `WorkflowAuditMetaV2`（`schemaVersion: 2`，兼容 v1，`<= 16384B` 确定性五级裁剪，`evidenceChips` ≤ 12、`roles` ≤ 6），仅在 `flippedLocks.length > 0` 时由 Host 双跑纯 BigInt 基线产出真实 `auditDelta`；Host 同步注册 `dealsAudit` 会话投影（`wire: { summary: false }`，最多保留最近 5 条卷宗）。`deals_archetypes` 同步支持只读 `workflow` / `workflow-dry-run`。
- **老板专属规程保存与回退路由（`archetype-override-store.ts`）**：`POST /deals-butler/archetype-override` 与 `POST /deals-butler/archetype-override/reset`（`auth: 'required'`、强验 `owner` + `x-deals-butler-intent` + `sec-fetch-site` + 同源 `origin === host` + `application/json` + `<= 64 KiB` 流式上限；支持可选经 `parseIsoDate` 校验的 `?asOf=` 查询参数或顶层请求体 `asOf`，与 `GET /deals-butler/snapshot` 共享 `computeHostLedgerSignature`；非法/重复/不一致 `asOf` 或非法 URL 在落盘前返回 `400`）复用 `ARCHETYPE_DIR_SLUGS`、`ARCHETYPE_THRESHOLD_LIMITS`、`validateCostAdjuster`、`validateClauseRule` 与 `applyWorkflowOverride` 原子写入 `<dataDir>/定制叠加/archetypes/<slug>/{economics,experience,workflows}.override.json`；路径/祖先目录/目标文件/`.history/` 全链路拒符号链接、禁 `.md`/脚本、拒放宽 `invariant` 锁；经济阈值仅当等于严格 `Layer-0 + 规则.json`（不含 Layer 2）基线时才修剪并清理空存根文件；每次写入与 `reset` 前备份至有界 `.history/<slug>/`（最多 10 份，`policy/loader.ts` 与 `src/engine/ledger/workspace.ts` `computeLedgerSignature()` 严格忽略 `.history/`）。`GET /deals-butler/snapshot` 在 `DATA_EMPTY` 响应中亦与 `ok: true` 同源返回 `workspaceBinding` 供 Day 0 冷启动发起会话。`buildArchetypeProjection()` 同步输出 `pitfalls`、`workflowSlots`、每步 `<= 512B` 老板白话 `roleSummaryByStepId`、`exampleDeals` 与 `overrideHistory`。

### 只读 GET 路由与 405 头

- `/deals-butler/snapshot` 与 `/deals-butler/evidence` 对重复 query 参数（`asOf`/`quarter`/`id`/`scope`）返回 `400 DUPLICATE_QUERY_PARAM`，不做首值优先（`/deals-butler/connector-runtime` 同为 owner-only 只读 GET）；全部 10 条 owner-only 写路由（`/deals-butler/archetype-override{,/reset}` 与 8 条 `/deals-butler/connector-*`）对非 POST 的 `405` 响应均带 `Allow: POST`。

## 证据、来源与未知

金额/比例之外的每个结论都要带出处；字段缺失、原文不可校验、快照缺失和无效行都会进入 `unknowns` 或风险状态。领域枚举与结构化消息统一定义于浏览器安全叶模块 `src/engine/i18n-codes.ts`，结构化证据定位 `EvidenceLocator`（`table` / `document` / `pdf-page` / `remote-excerpt` / `snapshot`）与读写聚合由 `src/engine/ledger/{contract,context,evidence,io,workspace}.ts` 提供。金额合计用整数分；合计或差额超出 JavaScript 安全整数范围时，对应 `figures` / 缺口 / 回款合计记为 `null`/不可用并写入 `unknowns`，不得抛出 500 或返回不精确数值（原始行仍各自可读）。证据格式与校验检查见 [EVIDENCE.md](EVIDENCE.md)。工具输出同时给出 `sources.read` / `sources.skipped`，首页路由使用同一结构。
