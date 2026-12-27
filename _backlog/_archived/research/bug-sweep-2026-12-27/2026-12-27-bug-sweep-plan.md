---
topic: 2026-12-27 bug sweep
intent: 把 57 张 V9 E2E 猎人轮活跃缺陷按共享机制分成四个宽波次，逐波红→绿→守卫→独立审查→归档。
---

# 57 张活跃缺陷的四波清扫计划

## 基线（2026-12-27，开工时）

- 活跃：**57 张** BUG-457–513，全部 `排查中`；P1 5 张（465 / 466 / 480 / 491 / 498），P2 52 张；来源 e2e 12 / contract 31 / audit 10 / toolchain 4。
- 现有 `knownBug()` xfail 12 条：`tests/engine/e2e-hunt-known-bugs.contract.test.ts`（492 / 494 / 500 / 501 / 503 / 491 / 498）与 `tests/client/e2e-hunt-known-bugs.client.test.ts`（484 / 480 / 482 / 485 / 483）。修好一条即转正为普通 `test()`，否则 XPASS 会红。
- 基线 `pnpm check`（typecheck + test + verify + gate:negative）已跑：1053/1053 pass、xfail 12、verify ok、gate-negative 80/80，见 [current-verification.json](../../../../docs/verification/current-verification.json)。
- `pnpm check:full` 的 npm-cache 环境坑沿用猎人轮：`npm_config_cache=/tmp/deals-npm-cache pnpm check:full`。
- 开工时工作树含猎人轮未提交产物（57 卡、2 个 knownBug 测试、E2E-HUNT 文档、索引/计数更新）；按波次收口时再按失败类分原子提交，**不 push**。

## 总原则（每波都适用）

1. **宽波次、窄 lane**：一波按共享机制/owner 文件分组，4 条 lane 可并行；同文件的 lane 合并，避免并发写丢失。容量按「一条修法 + 一条守卫能诚实覆盖多少张卡」取最大，不硬凑。
2. **根因先证后修**：卡上 `根因定位` 只是假设；改代码前用最小脚本/测试确认机制，撤回被证伪假设。每张卡补 `## 复现`、`## 根因`、`## 修法`、`## 牵出的失败类`、`## 修复判据`、`授权：` 后翻 `修复就绪`。
3. **红 → 绿 → 守卫**：同一判据先在旧实现上 exit≠0，再修 owning 机制变 exit 0；守卫写在同一边界、断言外部合同/行为，不钉私有实现。每张卡都有独立 `json fix-evidence`（changes/red/green/guard/mistakeClass/leverageLayer）。
4. **二次熔断硬约束**：`pnpm bug:stats --all` 里多数 class 已 ≥2 次（override-precedence 18、declarative-kernel 17、declarative-workflow-gate 15、client-state 10、client-i18n 8、money 7 …）。同类第 2 张起必须写 `premiseFalsified`（≥12 有效字）并升维到 **L1**（单一 owner / 单一入口 / 类型或边界重切），不能只落 L3 局部补丁；L3–L5 需 `whyHigherLayerFailed`。先重切共享前提，再改卡。
5. **独立审查**：每波（多卡批次，P1 必审）在实现后交给**非实现者只读 subagent** 做 `interrogate`：给确切命令 + 真输出（`no verified findings` 可）；P0/P1 拦住的必须修完再复审，P2 只记录、不阻塞本波。卡上写 `审查：通过 — interrogate-W<n>/2026-12-27/范围`。
6. **归档原子化**：同组整批 `pnpm bug:archive`（先转正该卡的 `knownBug()`；不得残留）。归档前补 `去向：none`（确有持久决定才写 Agent Note）和 `## 修复落地`。归档后更新 `docs/verification/VERIFICATION.md`、`current-verification.json`（digest 用 `pnpm verification:digest`）与受影响的合同/地图文档。
7. **不改边界**：不改 `presets/deals.patch.yml`、不碰全局/共享 profile、不建 schedule、不改真实经营数据、不 push；用户 2026-12-27 `/goal` 已授权这 57 张卡所需的修复（含门禁/验收合同/公共行为）与本地提交。

## 波次

| 波 | 主题 | 卡 | 张数 | 建议失败类 |
|---|---|---|---:|---|
| **W1** | E2E 门禁、失败现场与 V9 charter 自证 | 457–464、474–479、512–513 | 16 | test-probe-flake-and-wait / observability-and-redaction / doc-and-map-drift |
| **W2** | 输入合同、别名归一化与阈值/上限 precedence | 465–473、485、491–492、494–498 | 17 | override-precedence-and-merging / dict-prototype-and-input-validation / host-route-auth-and-error-handling 等 |
| **W3** | 账本签名覆盖与引擎证据/身份不变量 | 493、499–504 | 7 | signature-and-cache-freshness / evidence-provenance-and-scope / entity-identity-and-dedup 等 |
| **W4** | Client 状态、抽屉 UX、a11y 与 EN 零中文 | 480–484、486–490、505–511 | 17 | client-i18n-and-boss-jargon / client-modal-focus-and-lifecycle / client-ui-control-and-rendering / client-state-race-and-stale-write |

**顺序理由：** 先修「量具」（W1）——收据/断言不可伪造、charter 与探针说真话之后，W4 的页面改动才有可信的 E2E 回归；W2/W3 是引擎与 Host 合同，先用快的进程内红绿闭环；W4 最后接真页面。每波结束即归档，不攒到最后。

### W1 · E2E 门禁与探针自证（16 张）

- **W1-A 收据/门禁/断言诚实**：458（空跑伪造收据）、459（四个副检查绕过 receipt gate）、460（Inspector oracle 从不被断言）、512（EN cjk 计数只记录不 gate）。
  - 修法方向：一个 fail-closed 的收据 validator 是唯一门；所有 E2E 入口/副检查都过它；charter 声明的 oracle 必须有实际断言，缺采集则显式 unverified/FAIL。
- **W1-B 失败现场与可重放**：457（replay 不用 run 自带 fixture）、461（failure-dump 缺 stack/console/network）、462（产物泄漏绝对路径）、463（CDP send 无超时）。
  - 修法方向：replay 从 `<run>/fixture` 自包含还原；dump 带 triage 五件套并脱敏；CDP 命令有 timeout、ws 关闭清 pending、step 有总 deadline。
- **W1-C V9 charter 刷新与覆盖补齐**：474、475、476、477（四条必红的 stale charter）、478、479（覆盖声明造假）、513（决策研判利润桥零探针）、464（ASSET-MAP 计数过期）。
  - 修法方向：charter/runner 对齐 V9 单层抽屉 + 单锚点导航 + `%` 输入；把已宣称的 Escape/移动底栏用真断言补上；决策研判 3 条新探针；资产表由脚本/实测刷新。
- **W1 完成判据**：收据校验有红→绿反例（空跑、0 步、0 断言、假 status 全 FAIL）；`pnpm e2e:charters` 与 US-V8-02/06/11/12 实跑通过；新增断言在断网/删 fixture 时能红；`pnpm check`；真页面面跑 `pnpm check:runtime` 的相关探针。

### W2 · 输入合同（17 张）

- **W2-A 别名与 workflow 入口 schema**：466（deals_audit_workflow 要可选字段）、467（composite 子包 alias）、468（入口拒 06a）、469（/deal 不认 01/大小写）。
  - 方向：同一个 `resolveArchetypeIdAlias` / 同一入口 schema 归一化贯穿；`isDealAnalyzeInput` 与 schema 必填集合同源。
- **W2-B 阈值/上限 precedence**：465（非法显式阈值绕 Layer-1 底线）、485（百分数解析吞分隔符）、497（1.5 天上限不回退）、498（moq sweep 被样例旧阈值劫持）。
  - 方向：先 RULE_LIMITS 校验再让显式阈值胜出；Layer-1 基线不被非法/样例值洗白；天数/段数必须安全整数。
- **W2-C 严格数据解析**：491（远端标准表被 wan 缩放，BUG-259 复发）、492（金额/百分比吞逗号空白）、494（asOf '' 当今天）、495（商机名/客户为空不校验）、496（xlsx serial 60 整表拒）。
  - 方向：标准中文表头优先直读不被 mapping 覆盖；分组/日期/必填字段/日期序列号按合同严格解析并写 unknowns。
- **W2-D Host/tool 参数与错误**：470（mode 非法静默 dry-run）、471（重复 query 取首值）、472（schema 类型违规静默降级）、473（405 缺 Allow）。
  - 方向：入口参数严格校验 → invalid argument；重复 query 400；405 带 Allow。
- **W2 完成判据**：每卡邻接变体 + 负控；`pnpm check`；`pnpm check:full` 的对应探针不回归；`pnpm gate:negative`。

### W3 · 账本签名与引擎不变量（7 张）

- **W3-A 签名覆盖**：500（只扫 6 层）、501（100 份上限）、504（EVIDENCE 文档仍说只扫 L1）。
  - 方向：签名覆盖面与读取面同源（深度/数量/读取上限一致），文档随实现同变更。
- **W3-B 引擎证据/身份**：493（UTF-16 截断 emoji 代理对）、499（子包 custom kernel 失败丢 fallback reason）、502（改名后 crossBrief evidenceIds 回旧）、503（重复 stepId 误报 cycle）。
  - 方向：码点截断 + 共同 locator；fallback reason 向上贯通；同一事实一个 owner（canonical id）；重复 stepId 是结构错误不是环。
- **W3 完成判据**：`pnpm check`；属性/邻接反例（深 7 层/101 份/代理对/重名/重复 stepId）；文档检查。

### W4 · Client 状态、a11y 与 EN 零中文（17 张）

- **W4-A EN 零中文**：484、507、508、509、510、511（全角冒号、verdictReason、assumptions、合同.csv 标题、Data & Rules 裁切、第 N 段 locator）。
  - 方向：EN 渲染走结构化 key/翻译，不把引擎中文直出；EN 文案不为躲裁剪改坏信息；加统一 CJK 计数门。
- **W4-B 抽屉状态**：487（删单恢复后抽屉复活）、489（原文视图焦点掉 BODY）、505（返回丢滚动）、506（下一单继承滚动）。
  - 方向：selectedDealId 随数据消失清理；视图切换焦点进入新视图；滚动位置按单/视图保存恢复。
- **W4-C a11y/layout**：486（超长单名撑爆）、488（warn 金额对比度 2.15:1）、490（筛选药丸无 aria-pressed）。
  - 方向：溢出可断行、对比度 ≥4.5、选中状态可访问语义。
- **W4-D 视图逻辑**：480（业务资料串单）、481（移动 Config Hub 回空面板）、482（0 单不显示在跑数）、483（Path C 不达线）。
  - 方向：证据按 anchor 过滤；移动返回用明确 panel；0 单也显式展示；三条路径都须真实达线或被修正。
- **W4 完成判据**：`pnpm test`（SSR/状态机）、`pnpm probe:page`、真实页面 1440/390 与 EN 的关键断言；`pnpm check:full`。

## 每波作业单（六步）

1. **Triage**：读卡 + 跑卡内复现代码（或写最小脚本）确认根因；按失败类合成 lane，标出共享前提与 L1 重切点；给每张卡写 `授权：用户 2026-12-27 /goal 直派（W<n>）`。
2. **红**：把 each criterion 写成测试（普通 `test()` 或先 knownBug 转正前的新失败断言），跑出 exit≠0 并把命令/输出记进卡草稿。
3. **绿**：改 owning 机制（L1 优先）；跑同一命令 exit 0；加永久守卫（同边界）。
4. **审查**：`subagent` 只读 interrogate（给 diff/文件/命令）；P0/P1 修完复审，P2 记录。
5. **落卡**：逐张补全 `修复就绪` 五节 + 授权 → 写 `## 修复落地` + 审查 + `去向：none` + `json fix-evidence` → status 改 `已修` → `pnpm bug:archive <id>` 逐张（同批全归）。
6. **收口**：`pnpm check`（+ 本波特有探针/`check:full`）→ 更新 `VERIFICATION.md` / `current-verification.json` / 合同地图 → 本波状态改为「已归档」。

## 停止条件与升级

- 根因被证伪且找不到可独立修的机制 → 不硬修，转 `等人拍板` 并写清缺口。
- 需要真实模型/真实企业数据/视觉签收 → 如实写未验证边界，不拿单测顶替。
- 需要改 `presets/deals.patch.yml`、全局 profile、schedule、push、或新增业务决定 → 停下问用户（不在 /goal 授权内）。
- P0 出现 → 立即停该 lane，单独上报（当前 57 张无 P0）。

## 进度台账

| 波 | 状态 | 审查 | 归档 |
|---|---|---|---|
| W1 | 已归档（16 张，2026-12-27） | interrogate-W1：0 P0/0 P1，5 P2（4 修 / 1 送 W4） | `pnpm bug:archive` ×16 → `_archived/fixed_bugs/` |
| W2 | 已归档（17 张，2026-12-27） | interrogate-W2：0 P0/0 P1，4 P2（全部已修） | `pnpm bug:archive` ×17 → `_archived/fixed_bugs/` |
| W3 | 已归档（7 张，2026-12-27） | interrogate-W3：0 P0；首轮 1 P1/3 P2 全修，复审边界回归 1 P2 已修 | `pnpm bug:archive` ×7 → `_archived/fixed_bugs/` |
| W4 | 已归档（17 张，2026-12-27） | interrogate-W4：0 P0；首轮 2 P1/3 P2 全修并复测 | `pnpm bug:archive` ×17 → `_archived/fixed_bugs/` |

## W1 独立只读 interrogate（2026-12-27）

审查者：`subagent interrogate-w1`（非实现者、只读）。结论 **VERDICT: ISSUES，0 P0 / 0 P1 / 5 P2**（P2 不阻断本波）。全部记录在此，不留静默跳过：

| # | P2 发现 | 处置 |
|---|---|---|
| 1 | failure-dump 的 `snapshotMeta` 未脱敏，实跑 snapshot 的绝对 `dataDir` 带出（`/var/folders/...`）；`redactE2eArtifact` 未覆盖 os.tmpdir | **已修**：`writeFailureDump` 对 snapshotMeta 做序列化脱敏；`redactE2eArtifact` 加 tmpdir→`<tmp>`；单测断言 snapshotMeta.dataDir 不落盘 |
| 2 | Path C 回溯搜索 168 个候选全量 evaluate，决策研判每次 render ≈0.47s | **已修**：先按 concession score 排序、逐项 evaluate 并在首个达线处 break；复测 24–48ms（原 460–483ms） |
| 3 | US-V8-11 `en-drawer-and-sandbox` 仍不 gate drawer CJK（verdictReason 中文假绿） | **移交 W4**：W1 的 512 只修已采集的 L0/studio counts；W4 修 verdictReason/risk 文案时同卡补 drawer 的 residualCjk gate（试作 gate 实测 residual 41，列举已记：真实毛利率/低于底线/金额从/变为/商务谈判…） |
| 4 | US-V8-13 charter 第 4 步（HT-2026-041 逾期提醒）无 runner 断言 | **已修**：新增 `overdue-reminder-opens-unpaid-installment` step，点总览的 HT-2026-041 行，断言 eyebrow 的 dueDate=逾期期次而非已付 2026-11-30；US-V8-13 4 steps PASS |
| 5 | replay command 不带 `--inspector`，requiresInspector 的 run 不可按 manifest replay | **已修**：replay 读 `manifest.inspectorEnabled` 并在未显式给 flag 时回落；inspector-enabled 的 replayCommand 加 `--inspector`；US-V8-16 的旧 inspector run `--replay` 无 flag PASS |

审查实际跑过：`node --test tests/probes/e2e-toolkit.unit.test.ts tests/probes/wait-for.unit.test.ts` → 21 pass；`pnpm typecheck` 0；`e2e:charters` ok；US-V8-02/06/11/12/13 等场景 PASS。

### 未纳入 57 张的 W1 旁发现（未谎报）

- `US-V8-01 en-locale-check` 在 `700ade3` 收紧 oracle 后暴露：`session.setLocale` 只切 DSH chrome，deals 面板要重载后仍不切换（动态 locale 重绑定问题）。W1 曾试改 setLocale（账户菜单→设置→通用→语言 + reload）已回滚；**US-V8-01 仍是失败场景**（16 charters 中 15 个 pass，非 W1 的 4 条 stale charter 均已 pass）。待 W4 EN 工作或后续单独处理。

## W2 独立只读 interrogate（2026-12-27）

审查者：`subagent interrogate-w2`（非实现者、只读）。结论 **VERDICT: ISSUES，0 P0 / 0 P1 / 4 P2**；4 项均先修并复测，复审确认关闭（复审发现 1 个 ratchet stale 已收紧）。全部记录：

| # | P2 发现 | 处置 |
|---|---|---|
| 1 | `resolveThreshold` 把 fixed-delivery 的 `RULE_LIMITS` 套到全部单型：recurring-saas 显式 `floorMarginBps:-500` 被拒，但该单型合法范围是 -10000..10000 | **已修**：按当前单型 `ARCHETYPE_THRESHOLD_LIMITS[archetypeId][key]` 校验；补 recurring-saas -500 合法 / 10001 拒绝邻接测试 |
| 2 | `ctx.explicitThresholdKeys` 为空 Set 或部分 Set 时，未显式的 floor 仍回落样例 1500，BUG-498 Layer-1 9000 又被绕过 | **已修**：`resolveThreshold` 在 `respectInputThresholds` 且 key 未显式时直接读 blueprint；补 undefined/空 Set/仅 targetMarginBps 三态均「不能接」回归 |
| 3 | BUG-472 同族残留：`unknowns:[123]`/`[{}]`、`evidence:[123]` 仍被静默伪造成缺口/证据 | **已修**：deals_analyze_deal 入口逐项校验对象、必需 string、impactsEconomics bool、locator string；补数组元素负控 |
| 4 | 同族残留（不在 17 张卡内）：quote-core 另 4 个输入 parser 仍吞内部空格/错位逗号 | **已修**：复用 `normalizeGroupedDecimalText`（parsePersonDays/parseWan/parseMoneyYuan/parseStrictInt），补 quote-core 邻接回归；no-raw-arg-in-error 从 quote-core 去掉 2 处原参数插值后把棘轮 max 3→2 |

复审：4 个 P2 均关闭；`node checks/rules/code-invariants.ts` 在收紧 ratchet 后 ok；`pnpm typecheck` 0；定向测试 19/19；完整 `pnpm test` 1074/1074（xfail 6）。

### 未纳入 57 张的 W2 旁发现（未谎报）

- W1 的 US-V8-01 动态 locale 失败（16 个 charter 中 15 PASS）仍是 57 之外未记录卡的问题；W2 未改 EN 文案，W4 必须处理并补 drawer residualCjk gate（W1 审查第 3 项）。
- `behavior-eval-current.json` 因 `src/tools` 模型可见触发面变化，按无凭据规则刷新为 `status: unverified`（expires 2027-01-09，owner @deals-owner）；没有冒充 live 验证。

## W3 独立只读 interrogate（2026-12-27）

审查者：`subagent interrogate-w3`（非实现者、只读）。首轮 **VERDICT: ISSUES，0 P0 / 1 P1 / 3 P2**；全部修复后复审发现 1 个 P2 边界回归，再修后关闭。全部记录：

| # | 发现 | 处置 |
|---|---|---|
| P1 | 新测试调 `String.prototype.isWellFormed`，tsconfig lib=ES2022，`pnpm typecheck` 失败 | **已修**：测试改用本地 UTF-16 well-formed 扫描 helper；typecheck 0 |
| P2-1 | `presentation-meta.ts clipExcerpt` 仍按 UTF-16 159 截断，会劈开代理对（document 已安全但 chip 仍否） | **已修**：`evidence.ts` 导出 `clipUtf16Safe`，presentationMeta 复用；复审边界回归（160 字原样被截）也已修：raw.length≤160 原样返回，补 160/158a+😀 断言 |
| P2-2 | `computeWorkflowWaves` 重复检测与 validate 自己的检测重复，validate 对同一重复 stepId 报两条 duplicate | **已修**：validate 推 waveCheck.issues 前按 `jsonPath\u0000message` 去重，补 duplicate issue count===1 断言 |
| P2-3 | composite 子包 custom kernel fallback reason 未过 `sanitizeShortLabel`（控制字符/HTML 原样进入） | **已修**：`sanitizeShortLabel` 迁到 shared `short-label.ts`（declarative-eval 仍 re-export），子包/合并 reason 都走 sanitize；补 `<b>boom</b>\nline\u0007` → boom line 断言 |

审查实际跑过：`node --test tests/engine/ledger-evidence-invariants.contract.test.ts tests/engine/e2e-hunt-known-bugs.contract.test.ts` → 11 pass；多组 engine/host 回归 60/30/21/39/18 pass；`pnpm typecheck` 0（修复后）；`node checks/rules/code-invariants.ts` ok。

## W4 独立只读 interrogate（2026-12-27）

审查者：`subagent interrogate-w4`（非实现者、只读）。首轮 **VERDICT: ISSUES，0 P0 / 2 P1 / 3 P2**；全部修复后定向复测，相关 client 套件 30/30、US-V8-11 与 US-V8-02 PASS。全部记录：

| # | 发现 | 处置 |
|---|---|---|
| P1-1 | BUG-488 第一次换 warn label token 仍只有 2.79:1；新测试只 regex 常量、runner 无该 selector、无亮色对比度步 | **已修**：亮色 #b45309（实测 5.02:1），暗色 `--dsw-alias-state-warn-label`（5.62:1）；runner 加 `.dbt-v8-urgent-meta` 并新增 light audit；US-V8-02 PASS；真 Chrome contrast light/dark low=0 |
| P1-2 | BUG-507 只覆盖 OPP-1101：OPP-1102/1105 的「进度停滞」、OPP-1103 的「关键人失联」仍中文，1103 detail 被静默丢弃 | **已修**：6 个 risk label 映射 + 竞品/关键人失联/决策链/停滞 detail 英文化；US-V8-11 遍历所有有已发现风险的 demo 抽屉（otherRiskDrawers=3, residual=0）；补 1102/1105/1103 测试 |
| P2-1 | BUG-480 对 collection anchor（HT-2026-047#2026-12-15#2）过严 → 速览为空 | **已修**：anchor→contractId 查 deal，并先用 `resolvedCollection.item.evidence`；补 collection anchor 回归 |
| P2-2 | BUG-509 的 `includes('合同')` 过宽，合同回款计划.csv 被误标 | **已修**：改精确 `noExt === '合同'`；补 Receivables Schedule 非回归 |
| P2-3 | BUG-511 只改抽屉/Evidence，决策台/ToolView/DealCanvas 仍中文 locator | **已修**：全部显示点接 `localizeEvidenceLocator`；补 helper 断言与 EN 面回归 |

修复后复测：`node --test tests/client/w4-client-contract-hardening.client.test.ts tests/client/e2e-hunt-known-bugs.client.test.ts tests/client/config-hub.client.test.ts tests/client/wave2-v8-modal-and-board.client.test.ts` → 30 pass；`US-V8-11` PASS（`otherRiskDrawers=3 otherResidualCjkCount=0`）；`US-V8-02` PASS；真 Chrome contrast light 49 checked below 0 / dark 49 checked below 0；`pnpm typecheck` 0。
