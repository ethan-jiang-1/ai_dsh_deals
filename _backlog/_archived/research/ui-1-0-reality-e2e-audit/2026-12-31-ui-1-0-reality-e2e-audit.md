---
topic: ui-1-0-reality-e2e-audit
intent: 记录 Minke UI/UX 1.0 (V12) 落地后真实 harness 逐页走查的现场证据、问题台账、根因归类与体系化处理建议；只报不修。
---

# V12 后真机逐页走查：界面、衔接与底层支持的系统性落差

> 状态：已定性 ｜ 2026-12-31 ｜ 只读取证轮（当时零生产代码改动）；后续已 promote 4 张 issue 并落地
>
> 归档：2026-12-31

## 0. 一眼看结论

**界面主体是站得住的。** V12 的四个一级页（眼前生意 / 知识地图 / 生意规矩 / 数据助手）、会话台、抽屉、设置、EN、暗色、390px 都能打开，标题—计数—刷新—深链返回—离线状态条这些 V12 新接的活体闭环在「演示数据」下是通的。

**但这一轮在「演示数据 + 满门禁绿」之外，真机与 e2e 一起撞出 10 个口子**（下表）。它们不是 10 个孤立小 bug，而反复指向 4 条横向断层：

1. **「数据源真相」有多份**：`snapshot`（本地文件 + remoteCache）、connector host state、`remoteCache.sources` 各自被重新求和，计数与禁词门只读了其中一份（R-01、R-05）。
2. **旧约束只在旧拼装 / 旧 fixture 上被验证**：21 词禁词、字形宽度、Esc 焦点契约，一换新拼装或换一份真实一点的 fixture 就破（R-01、R-06、R-03）。
3. **状态的边界不闭合**：离线开关刷新就复位、新会话看不到状态条、过渡帧里会撞出对比度 flake（R-04、R-10、R-09）。
4. **验证面与快照契约脱节**：e2e runner 的结构假设已被 snapshot 形状打破，e2e 又不在 `check:full` 里，`e2e:charters` 通过并不代表场景跑得通（R-02、R-08）。

| 编号 | 一句话 | 候选级别 | 证据面 | 确认度 |
|---|---|---|---|---|
| R-01 | 知识地图 hero「外部同步 0 处」与同页「已接通的云端业务系统」并存；`CRM 缓存镜像` 泄漏到老板面，US-V8-14 红 | P1 | 真机 + e2e + 源码 | 已确证 |
| R-02 | EN 全应用巡检 US-V8-11 在 snapshot `sources` 形状（`{read,skipped}`）上 TypeError，自 V10 起红 | P1 | e2e | 已确证 |
| R-03 | 页面加载后第一次 Esc 不关抽屉，要按两次；同页第二次起正常 | P2 | 真机 CDP | 已确证；根因未钉死 |
| R-04 | 「离线查看缓存模式」刷新即复位；开启后标题仍写「1 处在线」 | P2 | 真机 + 源码 | 已确证 |
| R-05 | 「已读资料」同页三处口径：20 / 19 / 8 表 + 10 纪要 | P2 | 真机 + 源码 | 已确证 |
| R-06 | EN 侧栏会话字形「Quote」31px 塞进 15px 座位 → 裁切 | P3 | 真机量测 + 截图 | 已确证 |
| R-07 | 数据助手默认 tab 是「公司业务系统（MCP）」，不是 1 号「共享目录与云办公」 | P3（判断） | 真机 + 源码 | 待你拍板 |
| R-08 | `e2e:run --scenario all` 5 红：2 个缺 `--inspector`、1 个凭据门（12-29 起）、R-01/R-02 两个新红 | P1 | e2e | 已确证 |
| R-09 | `check:runtime` 的 interaction-invariants 一次对比度 flake（伴读台 1.18），单跑通过 | P2（flaky） | 门禁 | 一次失败 |
| R-10 | 新会话 composer 不显示 connector 状态条；已有 deals 会话有且深链正常 | P3（观察） | 真机 | 边界现象 |

> 候选级别是研究判断，不替代 bug 卡评级。本轮**不建卡、不修复**。

## 1. 走查设定与基线

### 1.1 启动

- `pnpm harness setup` → 后台 `pnpm start`（隔离 `runtime/harness-home/`，profile `business-butler`）。
- 真 URL：`http://127.0.0.1:61998/?token=<已脱敏>`（token 不入库、不进文档）。`pnpm probe:page --url <url>` 首屏通过。
- 数据：仓库内 `deals-workspace/生意管家` demo 快照；另用 `v8-xlsx-mapped` fixture 起的隔离 scenario server 复现 R-01。
- 真机探针：headless Chrome + CDP，1440×900，zh，再切 EN / dark / 390×844。

### 1.2 同轮门禁基线（全部实跑）

| 命令 | 结果 | 说明 |
|---|---|---|
| `pnpm check` | **exit 0** | typecheck + test + verify + gate-negative（119 mutation）+ test-teeth（39/39） |
| `node probes/e2e/runner.ts --check-charters` | **16/16** | 只证明 charter 形状与 step 覆盖，**不证明场景跑得通** |
| `pnpm e2e:run --scenario all` | **5 红** | 见 R-08；US-V8-11 与 US-V8-14 是 12-29 还是 PASS 的**新红** |
| `pnpm check:runtime` | **exit 1** | 9 条探针过到 `interaction-invariants`，仅一条对比度 flake（R-09） |
| 单跑 `pnpm probe:invariants` | **通过**（51.2s） | 同上重跑绿 → flake 而非稳红 |
| `pnpm check:full` | **未跑** | 会重写 `docs/verification/current-verification.json`；本轮只报不修，不碰验收记录 |

对照历史：`runtime/e2e-runs/20261229-021932-us-v8-14` 与 `20261229-020928-us-v8-11` 都是 passed；
`20261229-021908-us-v8-12-shared` 已经是 failed（凭据门，早于本轮）。因此 R-01/R-02 是 **V10 以后到 V12 之间漂出来的新红**，不是一直如此。

### 1.3 真机走查面（覆盖了哪些）

- **1440×900 中文亮色**：眼前生意（首屏）、知识地图（首屏 / 滚到底 / 展开血缘清单）、生意规矩（首屏 + 7 类模型 + 详情）、数据助手（4 源头 + 3 tab + 2 个子模式 + IT 折叠展开）、新会话 hero、既有会话台、抽屉（OPP-1101）、报价沙盒、数据与口径抽屉、快捷速启舱。
- **交互**：`知识地图 → 数据助手 → 返回知识地图` 的上下文返回条；`重新读取`；topo 4 张筛选卡；`数据助手 → 3 tab → MCP 两子模式`；`IT 运维与安全护栏` 展开；离线勾选；关闭再打开；EN、dark、390。
- **EN**：设置里切语言（不是改 localStorage），四个 V12 页 + 会话台。"数据泄漏"只有业务数据（客户名、会话标题）合理残留；界面 chrome 干净。
- **暗色**：设置里切 Dark，四个 V12 页 + 会话台。
- **390×844**：四个 V12 页，`documentElement.scrollWidth === clientWidth`；底部 `deals-mobile-bottom-nav` 四格在且可点。
- **fixture**：demo 之外跑了 `v8-xlsx-mapped`（异构 XLSX + 映射 + 冲突 + remote cache）→ 才照出 R-01。
- **未做**：没有发真实 LLM 对话轮（会话台看的是 12-29/12-31 的种子会话）；没跑 connector live e2e / OAuth / 源头详情抽屉（demo 没有已生效的 host MCP 源，抽屉进不去）；没跑 schedule；1024 视口没看；没跑 `check:full`。

### 1.4 一句话的走查手法（可复现）

一条 shell 起 harness → 一条 TS 脚本用 `probes/shared/cdp-driver.ts` 的 `createCdpPage()` 开 1440×900 → `Page.navigate` 到 token URL → 等 `[data-testid="v8-deal-board"]` → 用 `evaluate` 调 `data-testid` 点击/读 innerText → `Page.captureScreenshot` 存照 → 对比 `document.documentElement.scrollWidth/clientWidth`、`document.querySelectorAll('[role="tooltip"]')` 等。
（脚本在 `/tmp/deals-audit/`，临时；可复用的模式是「先按 `data-testid` 点，再读 `innerText` + 截图 + 量测」。）

## 2. 逐页记录

### 2.1 眼前生意（`deals`）

- 首屏：`3 条活跃议题 · 2 条口径滞后`、三张聚焦卡（宁海逾期 / 江北低于底线 / 岚山港 ¥900 万）、钱包三张（¥490万 / ¥3300万 / ¥1000万）、全部 14 单、在谈 5 / 正在做 3 / 探索 2 / 过去 4。
- 抽屉（OPP-1101）：8.86% 低于 12% 底线、`拉滑杆细算谈价` → 报价谈判沙盒（含成本条、敏感度、历史压力护栏）、`按本类生意流程真跑一遍`、`查看/调整本类规程`、原文。
- `数据与口径` 抽屉：数据日期 / 季度 / 数据源清单（20 条）/ 口径。
- `⚡` 快捷速启舱：`报价速算 / 全盘经营只读巡检 / 粘贴即查`。
- **发现**：除 R-03（首次 Esc）外，没有新问题；e2e US-V8-01…09 全绿且截图无异常。

### 2.2 知识地图（`deals-ledger`）

- 80% 看清度 = 3 个 full ×2 + 2 个 partial ×1 / 10 的算术是对的；五块家底卡、`工作区已读 20 份`、`外部同步 0 处`、`2 块可补盲区`。
- 展开 `<details>` 后：8 表 + 10 纪要 + 2 周快照与规则 = 20 条清单可核对，内容与 `collectSnapshotSources` 对得上。
- `重新读取` → 按钮变「已刷新 / 已读取于 …」再恢复，无告警。
- `去数据助手接外部源 →` → 数据助手顶部出现 **`从「知识地图」前往数据助手` + 返回「知识地图」**；点返回正确回到知识地图，返回条消失（V12 衔接用对了）。
- `<details>` 默认折叠是 V12 的设计取舍，不是问题。
- **发现**：R-01（外部同步 0 处 vs 已接通云端业务系统 / CRM 泄漏）、R-05（20 vs 19 vs 18）。见 §3。

### 2.3 生意规矩（`deals-rules`）

- 7 类生意形态（01 + 06a/06b）、5 个阶段、6 个多角色核查；在当前快照下 `在跑 8 单 / 在跑 2 单`，其余 `暂无在跑`。
- 详情：`流程与关卡细节 / 算账公式与红线 / 定制本类规矩` 三 tab、3 轮关卡、必核清单、铁律禁令、硬底线/公司规矩。
- `实施顾问视图（目录与增量导出）`、`高级：阶段成交概率与全局参数`、`legacy-rules-details`、复制/下载。
- **发现**：本轮没撞到新问题；e2e US-V8-12（独立壳）通过。

### 2.4 数据助手（`deals-integrations`）

- 上部 4 张源头卡：`共享/同步 19`、`办公云文档 0`、`公司业务系统 0`、`外部专业助手 0`；点击可筛选，`显示全部源头 ×` 可清。
- `已接入的数据源头 (1 处在线)` + `离线查看缓存模式` 勾选框；目录行有 `重新读取`；`接入新数据源` 3 tab。
- tab2 的 `直接连接外部系统 / 发微信请 IT / 软件商开通` 两个子模式、表单、`试探连接并预览样本`、`生成给 IT/软件商的一页清单`。
- tab3 三道只读安检门 + `走只读通道挂载验货 →`（会跳回 tab2 的 connect 子模式）。
- 底部 `IT 运维与安全护栏` 折叠条：默认 `6/6 防护正常`，展开后 4 tab（企业系统与 MCP / 字段与单位映射 / 实体别名与跨源冲突 / 只读防火墙与红队）。
- 可选办公软件连接器：5 项当前环境未安装。
- **发现**：R-04（离线开关不持久 + 「在线」文案不随状态变）、R-05（19 的来历）、R-07（默认 tab）。见 §3。

### 2.5 会话台、新会话与「对话 ↔ 数据助手」活体联动

- 既有 deals 会话（`江北机场报价能否承接评估`）：顶部 `决策研判 / 对话` tab、右侧 `会话面板`、`底表已更新（2026-12-29 → 2026-12-31）…` 漂移条、`在右栏看完整台账`、`按新账本续问对比 / 新开独立推演`、底部 token 用量与上下文 2%。
- 在数据助手开离线 → 回既有 deals 会话 → 输入框上方出现
  `deals-chat-connector-status`：**`Offline read-only mirror active · answering from local cached sync` + `Open Data Assistant`**；点它 → 数据助手顶部返回条写明 `Opened Data Assistant from "江北机场报价能否承接评估"` 并可 `← Back to "江北机场报价能否承接评估"`。**V12 这条闭环是通的。**
- 新会话 hero：`生意管家` 预设、`DeepSeek-V4.1-Flash High`、`伴读台`、`+`、三张意图卡（试算 → 沙盒 / 台账 → 真账本 / 看眼前生意 →）。**此时即使离线已开，也没有状态条（R-10）。**

### 2.6 设置 / EN / 暗色 / 390

- 设置：`通用设置`（语言、外观、字号、会话偏好）、`模型`、`Agent 预设`（只有 `生意管家` / deals，且标注 `新任务默认`）、`远程连接`、`打开配置文件`。`settings.section` 的 `生意管家` 数据源 KPI 卡是 **shared-only**（`createSharedOnlySlotController`），独立壳里看不到——与 V11/V12「独立壳」的既有决定一致，只记观察。
- EN：切语言是设置里的 select → 文案整体换过来；四个 V12 页 0 中文泄漏（除业务数据）。**但侧栏会话字形裁切（R-06）**。
- 暗色：四页 + 会话台无异常；`check:runtime` 的 interaction-invariants 也含 light/dark 对比度。
- 390：四页 `scrollWidth === clientWidth`；`deals-mobile-bottom-nav` 四格（Deals / Map / Rules / Assistant）在且能切页。

## 3. 问题台账（详情、证据、复现）

### R-01（P1，新红）「外部同步 0 处」与同页云端企业系统并存；`CRM 缓存镜像` 泄漏

**现象**（`v8-xlsx-mapped` fixture，`/tmp/deals-audit` 复现，截图 `evidence/14-xlsx-mapped-crm-leak.png`）：
- hero 徽章写 **`外部同步 0 处`**（EN `External sync: 0`）；
- 同一页下方却有 **`已接通的云端业务系统` → `CRM 缓存镜像` → `最近同步 2026-12-16T08:00:00Z` → `只读保护中`**；
- 五块家底里「客户往来与风险信号」仍是 `待接入 / 已读入 0 份`。

**证据**
- `pnpm e2e:run --scenario all` → `US-V8-14` 的 dual-track oracle 失败串：`leakedJargon=[CRM], secretBlocked=true, dealBoardUnknowns=3, lineageShowsDealBoardUnknown=true`；报告在 `runtime/e2e-runs/20261231-174159-us-v8-14/report.md`。
- 现场 DOM：泄漏点是 `.dbt-intake-cloud-info > strong` 的文本 `CRM 缓存镜像`，来自 fixture 的 `缓存/L0/来源元数据.json` 的 `providerLabel`（`probes/e2e/fixtures.ts:332`）。
- 源码两条求和路径：
  - 知识地图 hero：`externalTotal = connectedExternal.length + connectedOfficial.length`（[`config-hub-view.ts:180`](../../../../packages/dsh-deals-butler/src/client/config-hub-view.ts)，只读 connector host state）。
  - 同页云端列表：`connectedCloudCards` 由 `snapshot.remoteCache.sources` 直接拼出（[`connector-intake-view.ts:53-100`](../../../../packages/dsh-deals-butler/src/client/connector-intake-view.ts)），**不进 hero 的 externalTotal**。
- 历史：12-29 的 US-V8-14 是 PASS（`runtime/e2e-runs/20261229-021932-us-v8-14`），V11/V12 之后才红 → 新回归。
- 这不是「`CRM` 三个字母不好看」：`CRM` 是 `BOSS_BANNED_JARGON` 21 词之一（[`connector-model.ts`](../../../../packages/dsh-deals-butler/src/client/connector-model.ts)）；更严重的是**同页两个数据源计数自相矛盾**，老板会看到「外部同步 0」却下面挂着外部系统。

**根因线索**：没有一份「数据源台账」作为单一投影；V12 的知识地图 hero 是新拼的，用 connector store 求和，而列表仍用 snapshot.remoteCache 求和。**同一口径，两种事实。**

**影响面**：知识地图 hero 的外部同步数、同页云端列表、21 词禁词门（只在 demo 这个「干净」fixture 上绿）。

### R-02（P1，新红）US-V8-11 EN 全应用巡检在 `snapshot.sources` 形状上 TypeError

**现象**：`pnpm e2e:run --scenario all` 的 `US-V8-11` 第 3 步 `en-studio-and-configbay` 直接抛：
`TypeError: ((intermediate value) ?? []) is not iterable` at `probes/e2e/runner.ts:1011:43`。

**证据**
- `runtime/e2e-runs/20261231-174025-us-v8-11/report.md`：1、2 步 pass，第 3 步 fail，之后 EN 的 Knowledge Map / Rules / Data Assistant 巡检**根本没跑到**。
- 实测 snapshot：`overview.sources = {read:[…6], skipped:[…0]}`，`health.sources = {read:[…16],…}`，`quotes.sources` 同形；runner 仍按数组展开：
  ```
  ...(rawSnap?.overview?.sources ?? []),
  ...(rawSnap?.health?.sources ?? []),
  ...(rawSnap?.quotes?.sources ?? []),
  ```
- `git log -S "rawSnap?.overview?.sources" -- probes/e2e/runner.ts` → V10 `b36c1d6` 引入；12-29 的 US-V8-11 还是 PASS → **V10 起就红**、到 V12 都没人发现。
- `e2e:charters` 16/16 与 `check:full` 全绿，说明**没有任何常设门禁在跑这条场景**。

**根因线索**：runner 自己的 `SnapshotPayload` 接口没有 `sources` 字段（只在本步局部 `fetchSnapshot<{…sources?: readonly {file…}[]…}>` 里硬写），类型检查看不到；`snapshot` 的 `sources` 形状早在仓库史里就是 `{read, skipped}`。e2e 的 snapshot 视图是**手写的第二套契约**。

### R-03（P2）页面加载后第一次 Esc 被吞，抽屉要按两次才关

**复现**（全新页加载后）：
1. 打开 `眼前生意` → 点 `[data-testid="v8-deal-card-OPP-1101"]` → 抽屉出现，`document.activeElement` 是关闭按钮。
2. 发一次 CDP `Input.dispatchKeyEvent` Escape（与 e2e `session.pressKey` 同形）。
3. **抽屉还在**；再按一次才关。
4. 同页再开同一个抽屉 → **第一次 Esc 就关**；`Page.reload` 之后又复现。
5. 不打开抽屉、先在页面上按一次 Esc（什么也不会关）→ 再开抽屉 → 第一次 Esc 就关。
6. 开抽屉后先 `document.activeElement.blur()`，再 Esc → 第一次就关。

**证据**：
- 我注入 `window.addEventListener('keydown', …, true)` 看到事件确实到达，`e.defaultPrevented` 变 true；
- 覆写 `Event.prototype.preventDefault` 抓栈：调用方是同一个 bundle 的 `handleStackedDialogKeyDown ← onTrapKey`（`deal-brief-drawer.ts` 的 `v8-deal-drawer` 捕获监听）。
- 该函数里先有 `if (event.key === 'Escape' && escapeDismissibles.length > 0)` 分支（先关 tooltip）才轮到 `entry.onEscape()`（[`dialog-focus-trap.ts:194-224`](../../../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts)）。**推测**：页面加载时留下了一条 `escapeDismissible`（tooltip）记录，第一次 Esc 被它「吃掉」；blur 或先按一次 Esc 就清掉。未能在页面内直接读到 `escapeDismissibles`（模块级变量不暴露），此点标为**根因待钉死**。
- e2e **没有**覆盖「开抽屉 → 单次 Esc 关」：`runner.ts` 只在「原文视图」路径用两次 Esc（`US-V8-02`），所以此洞一直没被照到。

**影响**：键盘用户的第一次后退无效；也算一条叠层焦点论据被破。级别 P2。

### R-04（P2）离线查看缓存模式只活在内存里；「在线」文案不随状态变

**证据**：
- 数据助手 → 勾 `[data-testid="intake-offline-toggle"]` → `checked=true` → `Page.reload` → 再进数据助手 → **`checked=false`**。
- 勾上以后，`已接入的数据源头 (1 处在线)` / EN `Connected Data Sources (1 active)` 文案不变。
- 源码：`setOfflineMode(offline)` 只 `state = {...state, offlineMode: offline}; emit()`，无 host 调用、无 storage（[`connector-model.ts:3159`](../../../../packages/dsh-deals-butler/src/client/connector-model.ts)）；host 侧 grep `offline` 为 0。
- 它确实会 feed 到 connector seam（`connector-model.ts` 1145-1236 的 source enable / chatStatus）→「已有会话」能符合 V12 描述地出状态条（我看到了）。

**影响**：老板点开「离线查看缓存模式」以为会一直离线，刷新（或换标签）就回到在线；「在线」徽章还写着 1 处在线。**是否要持久**（profile / workspace / session）需要你拍板。

### R-05（P2）同一个「已读资料」三种口径 20 / 19 / 18

- 侧栏 `知识地图 20 份已读资料`、知识地图 hero `工作区已读 20 份`、`<details>` 的 `20 份已读资料`：`lineageCount = tables + docs + snapshots + (rulesSource ? 1 : 0)`（[`config-hub-view.ts:86-89`](../../../../packages/dsh-deals-butler/src/client/config-hub-view.ts)）。
- 数据助手第一张源头卡 `共享/同步目录 19`：`localFileCount = tables + docs + snapshots`（[`config-bay-view.ts:165`](../../../../packages/dsh-deals-butler/src/client/config-bay-view.ts)），**少算了 rules**。
- 知识地图「本机资料文件夹」卡 `当前已读 8 表已验 · 10 纪要` = 18（不算 snapshot）。
- 三处都叫「已读 / 资料 / 文件(s)」但各算各的。同一个指标多条加法 → 用户一核对就懵。

### R-06（P3）EN 侧栏会话字形裁切

- 中文一个字（`报` / `问`）宽度 15px 正好；EN 的 `Quote` `scrollWidth=31`、`Ask` `scrollWidth=19`，都塞在 `clientWidth=15` 的 `dbt-sb-matter-glyph` 里 → 截图里看到 `Quo` / `As` 并贴着标题（`evidence/11-en-knowledge-map-glyph-clip.png`）。
- `[data-testid="deals-row-glyph"]`，`aria-hidden="true"`（无障碍无碍）；**纯视觉**。
- 根因：glyph 座位是为单汉字设计的固定 15px，英文标签没做长度预算。

### R-07（P3，判断项）数据助手默认落在 MCP tab

- `useState<IntakeTabId>('mcp-system')`（[`config-bay-view.ts:60`](../../../../packages/dsh-deals-butler/src/client/config-bay-view.ts)）。
- 截图 `evidence/05-zh-data-assistant.png`：打开数据助手，顶部高亮的是「公司业务系统（MCP）」，不是 1 号 tab「共享目录与云办公（Data Connector）」。可 V12 研究题的定义是 `Tab 1 共享目录与云办公`。
- 结果：老板第一眼看到的是 `系统简称 / 远端地址 / 安全口令名` 这种 IT 表单——而同页只有本地目录是已接通的。**要不要改默认值是你的 IA 取舍**，我只提出来。

### R-08（P1，汇总）`e2e:run --scenario all` 现在 5 红

```
✗ US-V8-10  INSPECTOR_NOT_REQUESTED (charter 需 --inspector)
✗ US-V8-11  TypeError ... runner.ts:1011                              ← R-02
✗ US-V8-12-shared  waitFor v8-open-studio-btn 15s                     ← 12-29 起已红
✗ US-V8-14  leakedJargon=[CRM]                                        ← R-01
✗ US-V8-16  INSPECTOR_NOT_REQUESTED
```
- US-V8-10/16 是 charter 的 `requiresInspector` 设计，`--scenario all` 不带 `--inspector` 必红（要写清「不能拿 all 当全绿」）。
- US-V8-12-shared 的截图（`evidence/18-shared-e2e-credential-gate.png`）：shared profile 从 default web profile 建、没有继承 ~/.dsh 的模型 → 弹「开始使用 / 登录 DeepSeek 账号，或添加 API Key」模态框挡住了 `v8-open-studio-btn`。**12-29 起一直红**（`runtime/e2e-runs/20261229-021908-us-v8-12-shared` 同因）；是「验证环境无凭据」的既有洞，不是 V12 回归。模态框有关闭 X，测试没关；人可以自己关掉。
- 关键：**这 5 红 `pnpm check` / `check:full` 都照不到**（e2e:run 不在步骤里）；`e2e:charters` 16/16 只检查 charter。

### R-09（P2，flaky）check:runtime 的对比度不变量一次失败

- `pnpm check:runtime` 输出：`interaction-invariants: failed — [rightbar-dossier@1346x779] Inv3(full-dom-light): [{"sel":"deals-companion-toggle-btn","text":"伴读台","ratio":1.18}]`（其他 21 个 surface 都 ok）。
- 紧接着 `pnpm probe:invariants` 单跑 → `ok`，51.2s（22 个 surface 全过）。
- 嫌疑：`.dbt-companion-btn` 有 120ms 的 `background-color / color` 过渡（[`styles.ts:2071-2086`](../../../../packages/dsh-deals-butler/src/client/styles.ts)），`aria-expanded` 在右栏打开时翻 true；对比度审计可能抓到过渡中间帧（1.18）。**合理解释，未证实**。
- 影响：`check:runtime` 偶发红，人要会「重跑一次」——这是门禁可信度问题。

### R-10（P3 观察）新会话没有 connector 状态条

- 数据助手开离线 → 点「新会话」→ 新会话 hero 的 composer 上方**没有** `deals-chat-connector-status`（截图 `evidence/15-offline-on.png` 是数据助手页；新会话无条）。
- 代码原因：该 slot 里先 `if (summary?.projectionValues?.agentPreset !== 'deals') return null`（[`session-fusion.ts:934`](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts)）；新会话还没 session summary → 直接 return。
- 在既有 deals 会话里（summary 有了）带出状态条 → 深链 ↔ 返回条正常（`evidence/16/17`）。
- 也就是说：**正好在「开始一个新会话」这一步，V12 说的「实时 1 行提示条」不见了**——但用户还未挑会话，也许你说的边界就是这样。请拍板。

## 4. 系统性归类：4 条断层（不是 10 张 bug 卡）

### T1 · 「数据源」真相有 3 份

出现了至少三套求和：
- `collectSnapshotSources(snapshot)`：本地表 / 文档 / 快照 / 规则；
- connector host state：`hostManagedServers` + `official`；
- `snapshot.remoteCache.sources`：remote cache 的 providerLabel 列表。

三者的并集没有任何一处是作者；V12 知识地图只用第一套做微信文章、只用第二套做 hero、第三套照旧走老组件。R-01 与 R-05 是同一断层：**每个字节都在，但没有一个「数据源台账」把它们对进同一个投影**。

这其实是 V12 自己宣称的目标（「一眼看清管家已经懂了咱们公司哪些家底、分别来自哪里、还有哪块是盲区」）。要满足这句话，**先得有唯一一张数据源台账**。

### T2 · 约束靠旧拼装继承，新拼装绕开

- 21 词禁词门只在 demo fixture 上跑（demo 没有 remoteCache 云源）→ 一换 `v8-xlsx-mapped` 就穿。**门是拿「干净输入」写的**。
- 侧栏 glyph 的 15px 只够单汉字 → 当年为中文写的 seat，在 EN 上不成立。
- 状态要 `:focus-visible` 才出 tooltip、Esc 两段栈的顺序依赖 effect 注册先后 → 都只在「没变化的那一个状态」测过。

**模式**：每次信息架构升级（V10→V11→V12）都换了新页面、新拼装、新默认页，但「旧约束的验证面」没有跟着换 → 旧门在旧路径上仍绿，新路径没人守。R-01/R-03/R-06 同源。

### T3 · 状态边界不闭合

- 离线开关：client 内存里（R-04）＋ 文案不跟；
- 新会话 vs 会话：summary 依赖导致提示条只在某一类 session 出现（R-10）；
- 过渡帧：120ms 里抓到 1.18 的对比度（R-09）；
- 页面加载 → 抽屉：一次性的 escape 残留（R-03）。

**模式**：状态在「刚打开/刚切换/刚 reload」的边界没有被明确拥有者（profile? workspace? session? React 一次渲染?）。每次都要问：「这个状态的持久层是谁？它跨不跨 page reload、跨不跨 session？」
V12 的活体联动本身对（我们看到了），可它的状态源并不稳定。

### T4 · 验证契约与快照形状漂移

- runner 是自己的 `SnapshotPayload` 接口，不认识 `sources` 的 `{read, skipped}`（R-02）→ V10 引入散列 spread 之后从没被类型检查拦住；
- `e2e:charters` 结构通过 ≠ 反例执行；e2e 不在 `check` / `check:full`；
- shared profile 没模型凭据 → 一直红（R-08），也没人抄出来；
- demo 作为唯一 dashboard 的 fixture → 真实一点的数据就翻车（R-01）。

**模式**：有一堆橙绿的探针，但「**这次改动会弄红哪个场景**」不在提交前能被逼出来的路径上。

## 5. 对「如何体系化解决」的建议（先议，不动手）

1. **先把「数据源台账」立成一个深模块（单一真源）**，而不是再修两个 counting 表达式。
   - 输入：`snapshot` + connector host state（+ 可选 remoteCache 元数据）；
   - 输出：`sources: [{id, kind: local-file | local-snapshot | rules | remote-cache | host-mcp | official, label, count, freshness, quarantined, enabled}]` + `totals`（`all`、`readable`、`external`、`gaps`）；
   - 所有 surface（sidebar 徽标 / hero 三徽章 / 5 张家底卡 / 数据助手 4 张 topo 卡 / 「已接入」标题 / 21 词禁词数据）都只从这份列表算。
   - 不变式测试：`hero.external === topo.connectedExternal + official`、`sidebarCount === sum(sources)`、跨页同一口径相等；**在 `v8-xlsx-mapped` 这种带 remoteCache 的 fixture 上也跑**。
2. **把 e2e 的 snapshot 访问改成一个共享的只读 reader**（一个地方处理 `{read,skipped}` 双形 + 缺段 fail-closed），不再在 runner 里手写 `?? []` 的 spread；加一条 contract 测试「每处 consumer 的读法在四个 fixture 上都能解构」。这是 R-02 的正解，也是 T4 的入口。
3. **把「禁词门」从 demo-only 扩成 fixture × surface 矩阵**（zh/en、demo/xlsx/空/缺表/脏数据/暗色）——因为 R-01 恰恰只会在非 demo 的 fixture 暴露。这个事是门，不是修。
4. **给交互加「过渡后」等待**（或把高的对比度 audit 挪到 `transitionend` / 两帧之后），并把 `reduced-motion` 也当一条路径；否则 check:runtime 的 flake 会教人「重跑」。Esc 那条需要先钉死 escapeDismissibles 的来源（加一条「加载后开抽屉 → 一次 Esc」的场景）。
5. **把「状态 owner」写成一张表**（quiz 给用户）：离线模式 = 持久 / 会话内？状态条 = 新会话也该有？默认 tab = 哪个？「已读资料」包不包含规则与快照？这些问题一旦回答了，R-04/R-05/R-07/R-10 才有一致答案，否则修完还会再漂。
6. **门禁摆放**：让「e2e all（带 --inspector）」有一个能定期/or PR 跑的位置；共享 profile 的凭据门要么跳过并显式记「未验证」，要么给 test profile 提供固定 fake model，避免长期 1 红被当背景色。
7. **小项各自歸位**：EN glyph 加 min-width（纯样式）；默认 tab（等你拍板）；`e2e --scenario all` 文档标注必须 `--inspector`。

**建议的顺序**：先做 1（口径）→ 2（e2e 契约）→ 3（fixture 矩阵）— 这三件一起能防住本轮 5/10 个口子；4–7 随后按你的口径拍板再做。**不建议**先逐条 bug 卡把 R-01…R-10 各修各的 —— 它们共享同一条断层，必然复发。

## 6. 需要你拍板的 4 个问题（一拍板就有唯一答案）

1. 「已读资料」到底包不包含 `规则.json` 与 `周快照`？（当前 20 = 18 + 1 快照 + 1 规则；数据助手 19 = 18 + 1 快照；本机卡 18 = 8 表 + 10 纪要）
2. 离线查看缓存模式是哪一层的状态：profile / workspace / session / 只有本次打开？开的时候「1 处在线」这句要怎么替换？
3. 数据助手默认 tab 应该是 1 号「共享目录与云办公（Data Connector）」吗？
4. 新会话（还没 session）要不要也显示 connector 状态条？（现在只有已有 deals 会话有）

## 7. 证据文件与复现

`evidence/` 目录（均为本轮真机/真 e2e 截图，1440×900 除注明）：

| 文件 | 内容 |
|---|---|
| [01-zh-deals-home.png](evidence/01-zh-deals-home.png) | 眼前生意首屏（zh 亮） |
| [02-zh-knowledge-map.png](evidence/02-zh-knowledge-map.png) | 知识地图首屏（80% / 20 份 / 外部同步 0） |
| [03-zh-knowledge-map-lineage.png](evidence/03-zh-knowledge-map-lineage.png) | 知识地图展开血缘明细 |
| [04-zh-deal-rules.png](evidence/04-zh-deal-rules.png) | 生意规矩（7 类形态） |
| [05-zh-data-assistant.png](evidence/05-zh-data-assistant.png) | 数据助手首屏（默认 MCP tab，R-07） |
| [06-zh-data-assistant-it.png](evidence/06-zh-data-assistant-it.png) | 数据助手 IT 折叠展开（4 tab） |
| [07-zh-new-session.png](evidence/07-zh-new-session.png) | 新会话 hero（无契约状态条，R-10） |
| [08-zh-deal-drawer.png](evidence/08-zh-deal-drawer.png) | OPP-1101 抽屉 |
| [09-zh-quote-sandbox.png](evidence/09-zh-quote-sandbox.png) | 报价谈判沙盒 |
| [10-zh-session-desk.png](evidence/10-zh-session-desk.png) | 既有 deals 会话台（漂移条等） |
| [11-en-knowledge-map-glyph-clip.png](evidence/11-en-knowledge-map-glyph-clip.png) | EN 知识地图；侧栏「Quo…」裁切（R-06） |
| [12-dark-knowledge-map.png](evidence/12-dark-knowledge-map.png) | 暗色知识地图 |
| [13-mobile-knowledge-map.png](evidence/13-mobile-knowledge-map.png) | 390×844 知识地图（无溢出） |
| [14-xlsx-mapped-crm-leak.png](evidence/14-xlsx-mapped-crm-leak.png) | **v8-xlsx-mapped** 下的知识地图：外部同步 0 + CRM 缓存镜像（R-01） |
| [15-offline-on.png](evidence/15-offline-on.png) | 数据助手勾上离线（标题仍「1 处在线」） |
| [16-session-offline-strip.png](evidence/16-session-offline-strip.png) | 会话里的 V12 `deals-chat-connector-status` 状态条 |
| [17-chat-to-assistant-return.png](evidence/17-chat-to-assistant-return.png) | 从会话跳数据助手的返回条 |
| [18-shared-e2e-credential-gate.png](evidence/18-shared-e2e-credential-gate.png) | US-V8-12-shared 被「开始使用」凭据框挡住（R-08） |

复现入口（当前工作树，2026-12-31）：

```sh
# ① 全 e2e 标定（5 红 → 你想要哪几条变成常设门禁）
pnpm e2e:run --scenario all
# ② R-01：US-V8-14 的 dual-track oracle 会打印 leakedJargon=[CRM]
pnpm e2e:run --scenario US-V8-14
# ③ R-02：US-V8-11 第 3 步 TypeError
pnpm e2e:run --scenario US-V8-11
# ④ R-09：可重跑（顺带证明它是 flake 不是稳红）
pnpm probe:invariants
# ⑤ 读「同轮 run 回执」
#    runtime/e2e-runs/20261231-174025-us-v8-11/report.md
#    runtime/e2e-runs/20261231-174159-us-v8-14/report.md
#    runtime/e2e-runs/20261231-174100-us-v8-12-shared/report.md
```

真机 CDP 的数值量测（可复核）：

- snapshot 形状：`overview.sources` = `{read:[…], skipped:[…]}`，`health.sources.read=16`，`quotes.sources` 同形。
- glyph：EN `Quote` `clientWidth=15 / scrollWidth=31`，`Ask 15/19`；zh `报 15/15`。
- 390：四页 `document.documentElement.scrollWidth === clientWidth === 390`。
- 离线：toggle → reload → `checked=false`。
- 知识地图（xlsx-mapped）：hero `外部同步 0 处`，下方 `已接通的云端业务系统` 有 `CRM 缓存镜像`；`客户往来与风险信号 · 待接入 · 已读入 0 份`。
