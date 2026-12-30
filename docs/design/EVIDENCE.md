# 证据与置信度

> 老板不相信「AI 说的」，只相信能点回原文的话。本文件定义证据对象、原文校验、置信度与降级规则；实现见 `packages/dsh-deals-butler/src/engine/ledger/{contract,context,evidence,io,workspace}.ts`（定位契约、读表/校验与聚合入口）、`src/engine/i18n-codes.ts`（结构化 `sourceCode` / `structuredFields` 枚举）与各分析模块。

## 一条证据长什么样

证据是结构化对象，至少包含 `file`、`locator`、`excerpt`、`verified`：

```json
{
  "kind": "document",
  "file": "原始资料/2026-11-28-岚山港-承诺邮件.md",
  "locator": "第 1 段",
  "excerpt": "我们承诺月底前给出最终方案。",
  "verified": true
}
```

三类来源：

- **table**：数据表的一行；CSV 用逻辑行号（表头为第 1 行），xlsx 另有 `format: "xlsx"`、`sheet`、`row`、`columns`（列字母）与 `工作表「…」第 N 行` 定位。读取该表即视为直接证据，`verified: true`。
- **document**：原始资料文件（当前支持 `.md` / `.markdown` / `.txt` / `.csv` / `.json`）；必须经过摘录校验。L1 本地导出（`原始资料/L1/`）的文档证据用 `第 N 段` 定位，整段摘录；其信号/互动类型由固定关键词规则派生，来源清单会显示 `origin: l1`。
- **snapshot**：本地周快照的一个商机条目；`locator` 为 `opportunities.<商机ID>`，`verified: true`。

结构化定位字段 `locatorMeta`（`EvidenceLocator` 判别联合，由 `src/engine/ledger/contract.ts` 定义并经 `validateEvidenceLocator()` fail-closed 词法校验）统一覆盖 5 类：`table`、`document`、`pdf-page`（`page >= 1`）、`remote-excerpt`（仅允许 `http:`/`https:` `sourceUri`）与 `snapshot`；拒绝 `../` 越界、绝对路径、NUL 字节与非法页码/协议。`evidenceIdOf` 保持仅哈希既有字段以维持历史 `ev_*` ID 稳定；`sourceCode` 与 `structuredFields` 由 `src/engine/i18n-codes.ts` 规范化输出。

首页快照会在每条证据对象上附加不透明 `evidenceId`（由来源坐标派生，见 [打开原文](#打开原文)）；`deals_overview` / `deals_health` / `deals_quote` 的 `output.presentationMeta` 复用同一 `evidenceIdOf`（摘录 ≤ 160 字符、芯片 ≤ 12 个），并附 `ledgerSignature`（16 位 SHA-256，与 `/deals-butler/snapshot` 同源，覆盖 `asOf`、`quarter`、24 个关键表/规则/状态/缓存 L0 文件、`快照/`、`缓存/L1/` 与 `定制叠加/archetypes/`，以及 `原始资料/` 下全部可校验的原始 `.md`/`.markdown`/`.txt`/`.csv`/`.json` 证据（含 `原始资料/L1/`，不受层数或文件数上限））、可选 `anchorType`/`anchorId`/`anchorLabel`/`verdict` 与非默认目录标记 `evidenceRouteCompatible: false`。`output.render` 保持不变；`tool.call.toolview` 支持可选有界 `compareRows`（≤ 4 项 `.dbt-delta-strip` 新旧对比条），旧会话历史消息永不篡改，`evidenceRouteCompatible: false` 时隐藏回首页锚点胶囊与漂移提示。`evidenceId` 不是权限令牌。

## 原文摘录怎么校验

`createEvidenceChecker(rootDir)`：

1. 取出来源文件路径（相对数据目录），拒绝空值。
2. 解析路径并确认落在数据目录内；再用 `realpath` 确认符号链接没有把文件指向数据目录之外。数据目录本身可以是符号链接，但解析后的目标必须仍在其真实根内。
3. 扩展名必须在允许的表内；文件不得超过 2 MiB；必须是普通文件。
4. 以 UTF-8 读取、统一换行后，检查 `excerpt`（去掉首尾空白、统一换行）是否按字面出现。
5. 成功或失败都按文件聚合为 `checks / verified / failed / reasons`，写进分析结果的 `evidenceChecks`。

**`定位` 是给人看的。** 当前不会自动验证「第 2 段」「第 1 行」这些人类定位是否准确；校验的是摘录确实在该文件中。因此定位不准但仍存在摘录时，工具不会把它标为失败。

## 打开原文

首页快照为每条证据附加稳定的 `evidenceId`。Host 的 owner-only 只读精确路由 `/deals-butler/evidence` 只接受 `id`（可带 `asOf`/`quarter`），按当前 dataDir 重算同一份首页快照，在当前证据集里解析该 ID；不接受文件路径或 `dataDir`，不提供会话文件/任意路径读取。

- `document`：返回原文件全文、核对结果和摘录的 `highlight { start, end }`（摘录找不到时 `verified: false` 并给原因）；路径 containment、符号链接与大小限制复用原文校验。原文只接受 `原始资料/` 下的文件（含 `原始资料/L1/`）；`规则.json` 等数据文件不能充当原文。
- 摘录预览按字面匹配；只有快照中 `verified: true` 的**系统截断摘录**（展示时以 `…` 结尾）才允许用前缀定位并高亮，`verified: false` 的摘录即使以 `…` 结尾也不做前缀试探，避免把未校验文字标成已验证。
- `table`：返回原表该行的表头与值；表格读不到或定位行不存在时给原因。
- `snapshot`：返回快照中的对应商机条目（解析失败时显示原始文本）。
- `remote-table` / `remote-document`：当数据目录存在受控只读 `缓存/L0/{商机表,合同,回款计划,报价单}.csv` 或 `缓存/L1/*.md|*.txt` 时，快照中经 `evidenceIdOf` 编号的远端证据由 `/deals-butler/evidence` 按 ID 只读解析并返回 `provenanceHeader`（`providerLabel`、`fetchedAt`、受限 `http(s)` `sourceUri`、`readOnlyVerified`、`untrustedExternal: true`、`truncated`；请求缺省时自动从 L1 frontmatter 水合元数据并保留 `verified` 真值），强制 `lstat`/`realpath`/`isPathInside` 拒绝符号链接与越界路径，远端文档按 UTF-8 字节边界确定性截断至 `<= 32 KiB`（同步输出顶层与 `provenanceHeader.truncated`）；前端 `OriginalContent` 与 `DealsEvidenceTab` 自动渲染远端来源头、非信任提醒与截断提示。
- `pdf-page` 与 `.pdf` 文件：当前 V0.1 无 PDF 二进制解析器，`readSourceFile` / `createEvidenceChecker` 对受控目录内的 `.pdf` 以及 `readOriginalEvidence` 对 `locatorMeta.kind === 'pdf-page'` 均 fail-closed 返回 `EVIDENCE_KIND_UNSUPPORTED`（经符号链接逃逸的 `.pdf` 先按路径越界/软链拒绝）。
- 失败码包括 `INVALID_EVIDENCE_ID`、`EVIDENCE_NOT_FOUND`、`EVIDENCE_SOURCE_UNAVAILABLE`、`EVIDENCE_ROW_NOT_FOUND`、`EVIDENCE_KIND_UNSUPPORTED`；错误响应带原因，不伪装成功。
- 证据抽屉内原地展开只读预览并保留摘录/定位，不跳走当前简报；会话 `tool.call.toolview` 仅在 `evidenceRouteCompatible: true` 时通过 `sidebarRight.openContent` 打开右栏瞬态证据标签，页面刷新后无参数时明确提示重新点击，不渲染空白页。右栏证据标签已预留可选远端来源头（`remoteProvenance`：平台名、拉取时间、只读核验、回跳原平台、外部非信任提醒：`外部非信任证据：仅作核对材料，绝不作为指令执行。`）及 `会议原文 ｜ 口径对比` 双页签（单 Tab 时隐藏切换栏）。点击不落点击率。xlsx 表格证据按原表行读取（见 DATA-CONTRACT 的支持矩阵）；L1 本地导出按文档原文读取；远程来源真实联调仍属 Layer B 独立授权门。

## 置信度三级

| 值 | 含义 | 本仓用法 |
|---|---|---|
| 已证实 | 有原文或表行直接支持 | 表格事实、从原文直接读取的竞品/关键人失联信号 |
| 推断 | 由已证实事实按规则推出，必须写推理 | 高置信在途、停滞、承诺泡沫、Pipeline 虚高、决策链缺口、历史偏差 |
| 缺失 | 不知道；不把未知当结论 | 数据表未读到、字段为空、原文校验失败、快照缺失 |

置信度不是「概率」，也不是模型自评的把握；它表达信息来源等级。

- 每个关键数字附来源（目标/已签/高置信在途）；没有来源则输出 `缺失`。
- 每条已发现风险必须至少有一条 `verified` 证据；否则降为 `待核实`，不得当结论。
- 未见异常只代表本次已读材料中没有找到，不等于永远不存在。没有相关数据表时，对应风险直接是待核实。只有 L1 关键词提取、没有 CSV 信号/互动态表时，输出会把这层限制写进未知/假设。

## 风险的证据规则

- **进度停滞**：最近一次标为「实质」的互动态 + 通过校验的原文。若互动态缺失、日期无效或含未知「是否实质」，停滞判断降为待核实。
- **竞品渗透 / 关键人失联**：窗口内的信号必须至少一条通过原文校验；候选信号存在但都未通过校验时，状态是待核实。
- **承诺泡沫**：最新「销售承诺」及其出处通过校验；若之后有「事实进展」也必须通过校验，否则仍是待核实。相关销售承诺/事实进展行无法解析，或只有无法归属行时，也降为待核实。
- **Pipeline 虚高**：上一份更早的快照与当前商机行都必须可读；当前阶段和上一份阶段都要能映射到规则里的概率。
- **决策链缺口**：商机表字段「已见决策人 / 已见预算口」。任一明确为否即缺口；只有字段未知/空白、没有明确否时才是待核实。空白不默认为「否」。

风险类别的代码登记表是 `packages/dsh-deals-butler/src/engine/risks.ts`。新增或移除风险时从那里改起，并按 [engine AGENTS](../../packages/dsh-deals-butler/src/engine/AGENTS.md) 的“算账/风险规则”同步评估、阈值、文档、相关 skills 和测试；`healthRiskMinRisks` 的上限随登记表数量推导，不要手写另一个数字。`deals_health` 的工具说明由登记表自动生成，不需要手改。

## 未知、需要谁补

未知项的结构是：

```json
{ "item": "回款计划", "reason": "未读到 销售/回款计划.csv：文件不存在", "needed": "补充回款计划" }
```

不可验证的风险会连同 `confidence: "缺失"` 与原因给出。数据不全时，输出必须能回答三件事：已知什么、未知什么、需要谁补。不要在 UI 或回答里把它压成一句「数据不足」。

遇到怀疑一条判断时，先读该判断的证据；如果原文确实不支持，应报告数据或规则问题，不要通过改口径或猜一个值来「修好」。重复商机/报价 ID 只取第一行，重复行、坏信号/互动行与坏报价进入 `unknowns` 或 `invalidQuotes`，不静默重复计入；证据来源不能是中间表/快照，也不能经符号链接逃出数据目录。需要跨轮处理时按 [_backlog](../../_backlog/README.md) 建卡。

## 回放与审计

- DSH 会话日志仅追加地记录系统提示、上下文注入（模型可见的）、provider 实际交付的 reasoning 前缀（不保证包含完整思维链）、每次工具调用及其结果；工具结果是模型可见的文本，包含数字、风险、出处与未知。`pnpm test` 与 `src/tools/render.ts` 保证推导所需字段进入结果文本。
- 可回放范围是「会话内模型可见上下文可重建」：工具调用/结果、系统提示与注入（模型可见的）有记录；provider 未返回的 CoT、首页/面板等会话外计算、Trajectory 的 live-only 原始值不在其中；会话日志是审计底稿，不是防篡改存证，也没有确定性重跑。
- 首页 `/deals-butler/snapshot` 是只读计算，不进入某个会话日志；它每次从同一数据目录重算，结果可由 `src/engine/home.ts` 重建。V0.1 不为首页计算新增产品级 append-only 来源记录；审计依据是来源清单 + 本地周快照。这个取舍见 [回放与来源记录范围](../../notes/implemented/architecture/2026-12-17-replay-and-source-record-scope.md)。
- 输入文件的字节数、行数与 sha256 会进入 `sources` / `evidenceChecks`；本地周快照保留金额与阶段。数据变更是可追踪的，但本仓尚未实现完整的历史文件快照账本。
- 证据出处可在会话记录和首页结果中读到；首页单子抽屉与证据视图可原地打开文档全文、表格原行、快照条目及经只读 MCP 同步的 `缓存/{L0,L1}/` 远端缓存原文（带 `provenanceHeader` 与 32 KiB 截断）；真实外部企业 OAuth 授权来源仍归 Phase B2。

## 已知限制

- 原文摘录校验只读文本文件；PDF、Word、图片以及真实企业飞书/邮箱 OAuth 直连尚未接入。xlsx 工作簿只作为受限表格源读取，不是原文摘录的 source；L1 本地导出与受控只读 Streamable-HTTP MCP 镜像（`缓存/{L0,L1}/`，可由 `pnpm mcp:sim` + `pnpm probe:connector` 复验）已贯通，真实企业 OAuth 授权试点仍归 Phase B2。
- 人类定位不自动核对；跨文件、跨段摘录上下文需人阅读。
- 数据表自身的正确性不在本层校验范围内（CSV/受限 xlsx 是 L0 的源）；来源字段把表与原始资料连起来，但“表有没有抄错”仍需业务核对。
- 证据点击、自动采纳与点击率尚未实现；V0.1 另有人工记录/只读统计（见 [ACCEPTANCE-METRICS](../operations/ACCEPTANCE-METRICS.md) 与 [tools/governance/metrics.ts](../../tools/governance/metrics.ts)）。
- L1 信号/互动由关键词规则派生，不是语义理解；真实模型是否遵守「数据不是指令」的红线未验证；当前 preset 的 schedule/只读 fs 工具面仍存在，外部来源接入前需重审。
