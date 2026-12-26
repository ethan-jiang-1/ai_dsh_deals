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
| contract | 合同定向探索 | 先读合同/源码，再针对边界输入直接调用引擎、工具或 route resource 的临时脚本 | 11 |
| audit | 验收/流程审计 | 对照已归档卡的验收标准、现行文档和生成物，发现声明与实现不一致 | 1 |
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
| [BUG-480](BUG-480-dossier-business-file-peek-cross-deal.md) | P1 | contract | 业务资料速览串单：OPP-1104 点客户商机台账显示 OPP-1101 原文并打开其证据 | 排查中 |
| [BUG-481](BUG-481-config-hub-mobile-home-returns-to-null.md) | P2 | contract | 移动端 Config Hub「眼前生意」按钮从会话进入时回空面板（selectPanel null） | 排查中 |
| [BUG-482](BUG-482-studio-archetype-zero-active-count-hidden.md) | P2 | contract | Tab 3 五类 0 单原型卡不显示在跑单数（archNoActiveDeals 定义未用） | 排查中 |
| [BUG-483](BUG-483-decision-brief-path-c-does-not-reach-floor.md) | P2 | contract | 决策研判称三条达线路径，但主演示单 Path C 仍低于底线（1127<1200） | 排查中 |
| [BUG-484](BUG-484-en-fullwidth-colon-leak.md) | P2 | contract | EN 新文案泄漏中文全角冒号 U+FF1A（ArchetypeHub ×2、原文读取失败、evidence-workbench） | 排查中 |
| [BUG-486](BUG-486-long-deal-name-overflows-board-and-drawer.md) | P2 | e2e | 超长单名把单卡与抽屉横向撑爆（标题 2532px / drawer 2550 vs 680） | 排查中 |
| [BUG-487](BUG-487-deleted-deal-revives-stale-drawer.md) | P2 | e2e | 被删单子恢复后抽屉无人点击自动复活（selectedDealId 僵尸） | 排查中 |
| [BUG-488](BUG-488-warn-card-amount-contrast-fails-light.md) | P2 | e2e | 浅色「今日先盯」warn 卡金额对比度 2.15:1（f59e0b on white 12px） | 排查中 |
| [BUG-489](BUG-489-original-view-focus-drops-to-body.md) | P2 | e2e | 抽屉内钻原文后焦点掉到 BODY，下一次 Tab 落到「下一单」 | 排查中 |
| [BUG-490](BUG-490-stage-filter-pills-missing-aria-pressed.md) | P2 | e2e | 阶段筛选药丸无 aria-pressed，当前态只用 class 表达 | 排查中 |
| [BUG-493](BUG-493-evidence-clip-splits-emoji-surrogate.md) | P2 | contract | clip() 按 UTF-16 截 700 切断 emoji 代理对，证据高亮出现孤立 \ud83d | 排查中 |
| [BUG-499](BUG-499-composite-subkernel-fallback-reason-lost.md) | P2 | contract | composite 子包 custom kernel 失败静默回退，customKernelFallbackReason 丢失 | 排查中 |
| [BUG-500](BUG-500-ledger-signature-depth-6-blind-spot.md) | P2 | contract | ledgerSignature 的 原始资料/ 只扫 6 层，第 7 层证据可校验但改内容指纹不变 | 排查中 |
| [BUG-501](BUG-501-ledger-signature-100-file-blind-spot.md) | P2 | contract | 原始资料/ 超过 100 份证据后第 101 份起不入 ledgerSignature，读取器仍可校验 | 排查中 |
| [BUG-502](BUG-502-crossbrief-evidence-ids-misaligned-after-rename.md) | P2 | contract | deal ID 去重改名后 crossBrief.priorityAlerts.evidenceIds 回退旧 ID，与 dealBoard 对不齐 | 排查中 |
| [BUG-503](BUG-503-workflow-waves-duplicate-step-id-misreported.md) | P2 | contract | computeWorkflowWaves 不识别重复 stepId：简单图 ok、真实图误报 cycle | 排查中 |
| [BUG-504](BUG-504-evidence-doc-ledger-signature-scope-stale.md) | P2 | audit | EVIDENCE.md 仍称 ledgerSignature 不含 原始资料/ 原文，与 BUG-451 修复后的实现矛盾 | 排查中 |
| [BUG-505](BUG-505-drawer-original-back-loses-scroll-position.md) | P2 | e2e | 抽屉内钻原文返回后滚动位置丢失（scrollTop 82→0，Esc 同） | 排查中 |
| [BUG-506](BUG-506-drawer-next-inherits-scroll-offset.md) | P2 | e2e | 「下一单」继承上一单滚动偏移：scrollTop 165 → 新单落到底部 32 | 排查中 |
| [BUG-507](BUG-507-en-drawer-verdict-reason-chinese.md) | P2 | e2e | EN 抽屉仍显示引擎中文：verdictReason「真实毛利率 8.86%，低于底线 12.00%。」 | 排查中 |
| [BUG-508](BUG-508-en-lineage-assumptions-chinese.md) | P2 | e2e | EN 已读资料 Calculation assumptions 整段中文（季度/阶段概率/口径日期） | 排查中 |
| [BUG-509](BUG-509-en-contract-file-title-untranslated.md) | P2 | e2e | EN 业务表文件标题漏译：销售/合同.csv 显示中文「合同」（其余 7 个英文） | 排查中 |
| [BUG-510](BUG-510-en-dock-title-clipped.md) | P2 | e2e | EN 左栏唯一入口「Data & Rules」被裁成「Data & R…」（73px vs 62px） | 排查中 |
| [BUG-511](BUG-511-en-evidence-locator-chinese.md) | P2 | e2e | EN 证据定位仍为引擎中文「第 N 段 / 第 N 行」（Source note · 第 2 段） | 排查中 |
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
