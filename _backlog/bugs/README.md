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
| e2e | 端到端测试 | 隔离 harness + 真实浏览器/探针/CDP，在真实页面状态上操作并观察 | 12 |
| contract | 合同定向探索 | 先读合同/源码，再针对边界输入直接调用引擎、工具或 route resource 的临时脚本 | 21 |
| audit | 验收/流程审计 | 对照已归档卡的验收标准、现行文档和生成物，发现声明与实现不一致 | 0 |
| toolchain | 工具链自测 | 对 harness、build-dist、打包等开发工具做隔离自测 | 0 |
| gate | 既有门禁 | 被现有 `pnpm test`/`verify`/`gate-negative`/probe 当场拦住 | 0 |

说明：第四轮（2026-12-23）基线 `pnpm test` 545/545、`pnpm typecheck`、`pnpm verify`、`pnpm gate:negative` 全绿；67 张卡（2 P0 + 65 P1，BUG-245–311）来自消化 `RE-51` / `RE-31` 后的 7 条只读探索 lane（内部核算 PBT/守恒/蜕变、跨报告与风险差分、DSH 工具契约/守卫 ParseGap/有损投影、DSH 组件接缝、Client 状态机与滑块重算漂移、解析器/连接器四向差分 Fuzz、工具链/隔离/Overlay/门禁元变异探针）。同日按 6 批零冲突类级方案完成红→绿修复、永久守卫、独立 diff 审阅与 `check:full` 实跑，已全部原子归档至 `fixed_bugs/`（活跃 0）。

## 建卡工具

`pnpm bug:new --title "<标题>" --severity P0|P1|P2 --source <runtime|e2e|contract|audit|toolchain|gate> --how "<怎么抓到>" (--symptom "<症状>" | --body-file <正文.md>) [--slug <slug>]`
会分配编号、写入 frontmatter（含 `source`）、把正文放在 `## 抓法` 后、更新下方索引与来源计数。`--repro-file` 与 `tests/repro/` 已于 2026-12-22 退役：确定性缺陷直接在所属正式测试文件中用 `knownBug('BUG-NNN', ...)`（[tests/helpers/xfail.ts](../../tests/helpers/xfail.ts)），跨边界缺陷在卡内 `## 复现` 写参数化探针命令。修好或挂起后用 `pnpm bug:archive <BUG-ID> [--to fixed|suspended] [--reason ...]` 原子归档（校验无残留 `knownBug()` 并同步双索引）。`pnpm bug:index` 重建索引/计数；`pnpm bug:stats [--all] [--json]` 按来源、严重级、状态汇总并输出 `reproHealth` 水位。来源字段由 `checks/rules/backlog.ts` 校验，模板见下。

## 去向与 Agent Note

进入 `修复落地` 前必须填写 `去向：none` 或 `去向：implemented — [Agent Note](...)`。Notes 资格按 DSH 原生纪律与 [notes/README.md](../../notes/README.md#什么时候写)：只在修复留下**代码、测试和现行文档解释不了的持久决定理由**（技术、界面或交互规则）时才写/改 `notes/implemented/bug-fix/...`；机械性、局部性或仅局部 UI 呈现/交互调整默认 `none`，不要按严重级或改动大小判断。写前按 [notes/AGENTS.md](../../notes/AGENTS.md) 查重/取代；已有 owner Note 就更新，不建重复；不要把 Note 改成相反决定，每篇新 Note 都做 supersession check。

## 活跃列表

<!-- bug-index:start -->
| 编号 | 严重级 | 来源 | 标题 | 状态 |
|---|---|---|---|---|
| [BUG-424](BUG-424-sandbox-prefill-persondays-dropped.md) | P1 | e2e | V8 L1 抽屉「人天砍掉 1/6」顺口问点「套入沙盒」静默失效 | 排查中 |
| [BUG-425](BUG-425-drawer-flip-leaks-filtered-deals.md) | P1 | e2e | 筛选或搜索后在 V8 L1 抽屉连翻单子会越界进入已过滤项与折叠的过去已结 | 排查中 |
| [BUG-426](BUG-426-deal-drawer-missing-focus-trap.md) | P1 | e2e | V8 DealBriefDrawer 缺少初始焦点与 Tab/Shift+Tab 焦点陷阱 | 排查中 |
| [BUG-427](BUG-427-signed-quote-double-counted-in-negotiating.md) | P1 | contract | 已签合同关联的签前报价单被 deal-board.ts 当作孤儿在谈单重复计入 negotiatingTotalCents | 排查中 |
| [BUG-428](BUG-428-negative-receivable-inflates-unscheduled.md) | P1 | contract | deal-board.ts 未校验回款计划负金额静默虚增未排期余额并产出负已收 | 排查中 |
| [BUG-429](BUG-429-multi-quote-opp-double-counted.md) | P1 | contract | 单商机关联多份备选报价时 deal-board.ts 将次要报价拆为独立在谈单双倍虚增盘子 | 排查中 |
| [BUG-430](BUG-430-future-contract-breaks-conservation.md) | P1 | e2e | 未来季度签约合同被 deal-board.ts 静默漏出 quarterSignedCents 与 priorActiveContractsCents | 排查中 |
| [BUG-431](BUG-431-won-opp-missing-contract-shows-missing-table.md) | P2 | contract | 已赢单但未补录合同行的商机误显示「已入账 缺表」且与 activeContractTotalCents 口径割裂 | 排查中 |
| [BUG-432](BUG-432-overpayment-silently-clamped-no-unknown.md) | P2 | contract | 单笔回款超付被静默钳零 outstandingCents 而未写入 unknowns | 排查中 |
| [BUG-433](BUG-433-duplicate-deal-and-contract-id-collision.md) | P2 | contract | 重复合同 ID 静默丢行无 unknowns 且跨表或历史表重复 deal.id 导致 key 冲突与抽屉错开 | 排查中 |
| [BUG-434](BUG-434-timeline-same-day-duplicate-key.md) | P2 | contract | 同一合同同日多笔回款生成重复 cashTimeline id 触发 React 列表重复 key | 排查中 |
| [BUG-435](BUG-435-en-chrome-hardcoded-zh-stage-and-tag.md) | P2 | e2e | 英文界面下 V8 DealBoardHome 定心总调与 DealBriefDrawer 泄露硬编码中文状态与消歧后缀 | 排查中 |
| [BUG-436](BUG-436-day0-coldstart-workspace-mismatch-draft-wipe.md) | P1 | e2e | Day 0 冷启动提交与起手样例因 DATA_EMPTY 缺失 workspaceBinding 必报 WORKSPACE_MISMATCH 且同步清空草稿 | 排查中 |
| [BUG-437](BUG-437-deal-board-drops-mapped-opportunities.md) | P1 | e2e | V8 deal-board.ts 对数据源映射.json 加载的异构商机表 100% 静默丢单（缺 expectedClose 映射） | 排查中 |
| [BUG-438](BUG-438-unit-guard-bypassed-by-parse-error.md) | P1 | contract | connector-mapping.ts 万元/元万倍量级防线在前 3 行触发 UNIT_PARSE_ERROR 时被短路绕过 | 排查中 |
| [BUG-439](BUG-439-contract-l1-false-clean-risk-verdict.md) | P1 | contract | 仅存在合同级 L1 文档时 runHealth 误将缺失的信号表与互动态表标为已读并把风险判为未见异常 | 排查中 |
| [BUG-440](BUG-440-workflow-judge-unknowns-inverted-to-blocked.md) | P1 | contract | runHostDeterministicOperator 未对 dealInput.unknowns 降级能接，触发出口门禁将盈利单反转为 blocked 不能接 | 排查中 |
| [BUG-441](BUG-441-preview-pasted-quote-ignores-blueprint-overlay.md) | P1 | contract | previewPastedQuote 忽略 blueprintOverlay，导致会话预检毛利与 deals_quote 及沙盒偏离 10% | 排查中 |
| [BUG-442](BUG-442-save-override-drops-default-over-rules-json.md) | P1 | e2e | saveArchetypeOverride 在存在 规则.json 覆盖时丢弃改回默认值的阈值并谎报已保存并立即生效 | 排查中 |
| [BUG-443](BUG-443-multi-installment-overdue-misopen-and-dup-keys.md) | P1 | contract | 多期回款合同首期已结清次期逾期时 SessionDesk 与 Dossier 误开已结清期次且产生重复 React key | 排查中 |
| [BUG-444](BUG-444-session-desk-unconditional-scope-session-regresses-bug-265.md) | P1 | contract | DealsSessionDeskView 对首页快照标签页无条件传 scope=session 到 /deals-butler/evidence，回归 BUG-265 | 排查中 |
| [BUG-445](BUG-445-smart-router-modal-escape-closes-drawer-underneath.md) | P1 | e2e | SmartRouterModal 缺 Escape 与焦点陷阱，叠在 DealBriefDrawer 上按 Escape 误关底层抽屉并卡死弹窗 | 排查中 |
| [BUG-446](BUG-446-config-bay-failed-mcp-cannot-disable.md) | P1 | contract | ConfigBayView 无法停用已启用但连接失败或连接中的自定义 MCP 服务（按钮仍发送 enabled: true） | 排查中 |
| [BUG-447](BUG-447-shared-mode-open-studio-lands-on-lineage.md) | P2 | e2e | 共享模式（shared）点击工作室入口误落入数据血缘页且缺失 onArchetypesUpdated 实时回刷 | 排查中 |
| [BUG-448](BUG-448-datadrawer-and-lineage-omit-dealboard-unknowns.md) | P2 | contract | DataDrawer 与 LineageCardView 完全遗漏 dealBoard.unknowns 与合同级 L1 文档来源 | 排查中 |
| [BUG-449](BUG-449-snapshot-effective-rules-drops-overlay-without-quotes.md) | P2 | contract | buildHomeSnapshot 在缺失或空 报价单.csv 时从 effectiveRules.quote 丢失 Layer-1 01-fixed-delivery 阈值叠加 | 排查中 |
| [BUG-450](BUG-450-scan-omits-contracts-in-load-l1-sources.md) | P2 | contract | runScan（deals_scan）调用 loadL1Sources 遗漏 contracts 导致合同级 L1 文档被误跳过或错归商机 | 排查中 |
| [BUG-451](BUG-451-ledger-signature-ignores-raw-evidence-root.md) | P2 | contract | computeLedgerSignature 遗漏 原始资料/ 根目录证据文件，修改被引用原文后账本指纹不变 | 排查中 |
| [BUG-452](BUG-452-override-post-signature-hardcoded-to-today.md) | P2 | contract | POST /deals-butler/archetype-override 与 /reset 硬编码当日日期计算 ledgerSignature，与固定 asOf 不一致 | 排查中 |
| [BUG-453](BUG-453-studio-range-sliders-unusable-scale.md) | P2 | e2e | ArchetypeHubView 的 peakCashCapCents（max=1e14）与 fundingDaysAlert（max=100000）滑块量程失真不可拖调 | 排查中 |
| [BUG-454](BUG-454-home-coldstart-swallows-refresh-error.md) | P2 | contract | 冷启动空表态下侧栏账本 forceRefresh 报错被 Home 的 storeError 条件静默吞掉 | 排查中 |
| [BUG-455](BUG-455-en-deal-command-configbay-day0-cjk-leak.md) | P2 | e2e | EN 英文界面下 /deal 弹窗工作流、配置舱 AI 代配助手及 Day 0 后端消息泄露硬编码中文 | 排查中 |
| [BUG-456](BUG-456-en-handoff-prompts-hardcoded-chinese.md) | P2 | contract | EN 英文界面下多处会话交接提示词（Dossier/Sandbox/DriftBanner/SessionDesk）硬编码中文 | 排查中 |
<!-- bug-index:end -->

## 最近归档

当前 0 张活跃 bug 卡；第四轮 67 张（BUG-245–311，2 P0 + 65 P1）及历史已修卡只在 [fixed_bugs 索引](../_archived/fixed_bugs/README.md)。

完整归档目录见 [_archived/fixed_bugs/README.md](../_archived/fixed_bugs/README.md) 与 [_archived/suspended_bugs/README.md](../_archived/suspended_bugs/README.md)。

## 缺陷通道

当前阶段能否新建/推进缺陷卡以 [ROADMAP 当前阶段](../../docs/product/ROADMAP.md#当前阶段) 与 [根矩阵](../../AGENTS.md#操作权限矩阵) 为准；P1/P2 发现可以建卡，修复范围按矩阵。流程：**排查中 → 修复就绪 → 修复落地 → 已修**；方法 = [bug-to-fix](../methods/bug-to-fix.md)，守卫 = [checks/rules/backlog.ts](../../checks/rules/backlog.ts)。当场修掉的不建档；延后且需要自授权处理的才建卡。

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
