# 生意管家 V2 · DSH 原生定制化 Harness 离线研究原型

> 从 [研究题名页](../README.md) 或 [独立审计与 V2 蓝图](../2026-12-19-independent-audit-and-v2-blueprint.md) 进入。本目录是面向第二版体验重构的**离线研究原型**：所有业务数值、原文摘录与 SHA-256 哈希均由仓库真实引擎（`buildHomeSnapshot` / `readOriginalEvidence`）从演示工作区 `deals-workspace/生意管家` 自动提取，不含任何手抄假数字；未接入真实企业账号、MCP/OAuth 或 LLM，不写回任何业务系统。

## 打开方式

直接用浏览器打开单文件 [boss-harness-v2.html](boss-harness-v2.html)（内置 CSP `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:`，零外部请求、无需服务器、刷新即重置）。

## 核心视图与交互

1. **本周晨报（`brief`）**：
   - 顶栏支持一键切换三种真实数据视角：`完整账本` / `滞后与冲突`（邮箱滞后 9 天穿透 M1/M2/会话 + 好业财月结会计应收 vs 合同回款双口径差异 + 合并单元格 xlsx 跳过）/ `首次空态`（3 步零录入冷启动指引，跨晨报/问管家/来源零演示残留）；「重新读取」即时刷新本地重读时间戳；
   - 首屏「今天先拍板这 3 件事」由规则交叉触发，正下方附轻量快捷跳转条直跳 01/02/03 模块：江北机场报价跌破底线 × Pipeline 虚高 × 历史人天偏低、岚山港缺口头号候选 × 4 项红灯、宁海化工回款逾期 ¥750,000 × 48 小时临期签约；
   - **01 钱够不够（M1）**：季度覆盖堆叠条、缺口三单联接 M2 健康度与上周变动、本周变动与回款计划双栏直显；
   - **02 哪单要出事（M2）**：筛选全部关注 / 危险与观察 / 待核实，默认直出关键原文摘录与可点击证据芯片；滞后态下透传 `邮件滞后 9 天 · 近 9 天「未见异常」不可定论` 提示；
   - **03 这笔报价能不能接（M5）**：基准账本 + `-10%..30%` 四段毛利红线标尺（含 `0% 盈亏线`、超界箭头与双层零重叠标签）+ 四类成本精确到分明细 + 历史同类偏差 + **实时谈判筹码沙盒**（含税报价支持 6 位小数精确到分、人天/质保/垫资 4 个毛利筹码 + 独立分组的首付比例红线 + 脏输入阻断带入会话 + 防自欺历史 1,600 人天压力护栏 + 58 年质保无有限解诚实提示）。
2. **问管家（`session`）**：模拟 DSH `deals` 只读会话，带非破坏性草稿保护栏（替换 / 追加到末尾 / 保留，追加内容完整保留并附说明条）、按当前数据现实态与定制规则联动的真实引擎剧本、定制化 `tool.call.toolview` 业务账本卡与右侧原文同屏联动；顶部内建**模型口子**抽屉（预置离线确定性路由、DeepSeek API `https://api.deepseek.com/anthropic`、企业自建网关、Anthropic、Gemini 配置，按协议限定推理等级、拒绝明文密钥并生成真实 DSH 顶层补丁 YAML），自由输入框接通**本地确定性路由模拟器**（支持自然语言报价复算、单商机检索、连接器与自定义 MCP 状态查询、只读守卫红线拦截与诚实兜底，零伪造 LLM）。空态下不暴露任何演示回放按钮。
3. **数据与接入（`sources`）**：三标签页结构——`已读与血缘`（真实 SHA-256 清单、跳过清单、L0/L1/L2 接入矩阵，空态 0 份零演示泄漏）、`连接器与 MCP 定制`（5 个默认槽位对齐 DSH 官方契约，支持模拟连通/滞后、`toolLoading` 切换、默认拒绝只读白名单预演、新增与移除自定义只读 MCP）、`规则与配置导出`（`规则.json` 明确拆分为 6 项实时联动 M1/M5 引擎 + 2 项需 Host 重扫生效，一键复制 `规则.json` / 经真实 `dsh --dump-config` 校验的 `company-overlay.cordis.yml` / `readonly-guard-policy.json`，零明文密钥）。
4. **周报节奏（`rhythm`）**：周一/周三 08:30、周五 16:30 主动简报预览，回放确认预览后侧栏与页面同步更新为 `已预览·未创建`，明确「仅在用户明确要求时创建」。
5. **右侧停靠原文工作台**：点击全站任意证据芯片（含会话工具卡内芯片），在右侧滑出真实原文全文与 `<mark>` 高亮、表格原行或快照条目；支持多证据切换、`Escape` 关闭并将焦点恢复至原触发按钮。

## 迁入正式插件对照与避坑表（01–04 执行必读）

> 离线原型为了单文件零依赖验证，采用了少量不可原样照搬的实现捷径。各执行卡迁入 `packages/dsh-deals-butler/` 时按本表区分「复用」与「严禁照搬」：

| 原型文件 | 对应卡 | 可复用 / 借鉴 | 严禁照搬与必改点 |
|---|---|---|---|
| [quote-engine.ts](quote-engine.ts) | [01](../../../settled_issues/2026-12-19-01-v2-quote-core-shared-engine.md) | 零依赖 BigInt 算术核、`roundedDivBig`/`solvePriceAtMarginBig`、6 位小数万元解析与纯 BigInt `parseMoneyYuanToCents` | 须分离 CSV 引擎上限（`personDays >= 0`、`warrantyYears: 0..100`、`fundingDays: 0..36_500`）与交互沙盒上限 `SANDBOX_INPUT_BOUNDS`；`quote.ts` 保留 `number | null` 向后兼容返回 |
| [cross-links.ts](cross-links.ts) | [02](../../../settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) · [03](../../../settled_issues/2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) | 跨模块联表顺序、3 条规则触发警报与 `buildSessionScenarios` 结构 | **禁止照搬**从 `collections.evidence` 摘录文本用正则抠逾期单的做法，改为 `overview.ts` 输出结构化逾期明细 |
| [styles.ts](styles.ts) | [02](../../../settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) | 浅/深双主题层级、56px 不透明顶栏、4 段标尺与窄屏几何约束 | 正式插件必须全部映射为真实 DSH 14 个 `--dsw-alias-*` token 与 `--dsh-frame-top-clearance`，不自带独立设计变量表 |
| [app.ts](app.ts) | [02](../../../settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) · [03](../../../settled_issues/2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) | 晨报/沙盒/标尺/抽屉/空态/草稿保护与 `Escape` 焦点恢复交互 | **严禁照搬假 `<aside class="sidebar">`**（真实左栏由 `dsh-client-ui-sidebar` 托管），也禁止照搬 `root.replaceChildren()`（正式插件使用 React `React.createElement`） |
| [extensibility.ts](extensibility.ts) | [04](../../../settled_issues/2026-12-19-04-v2-readonly-guard-and-customization-ports.md) | 默认拒绝只读守卫模型、`mergeRules()` 校验与 DSH 0.3.0-rc.4 顶层补丁 YAML 生成、明文密钥阻断 | 正式 `tooling.ts` 必须使用真实内置工具名（`ask_user_question`、`schedule_create`/`schedule_list`/`schedule_view`/`schedule_edit`、`skill`）；**不把本地正则自由追问模拟器 `routeFreeformQuery` 迁入正式插件**（正式会话由真实 LLM + `deals_*` 工具回答） |
| [build.ts](build.ts) · [check/*.ts](check/) | [01](../../../settled_issues/2026-12-19-01-v2-quote-core-shared-engine.md) · [02](../../../settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) · [04](../../../settled_issues/2026-12-19-04-v2-readonly-guard-and-customization-ports.md) | 复用 TS API classic-script 打包思路、28+ 差分用例与 `assertIconsBounded`/`assertTopbarNoClip`/`assertRulerNoOverlap` 几何断言 | 真实 `dsh --dump-config` 校验归 `probes/`（`pnpm check:runtime`），不得把依赖本机 `dsh` 二进制的用例放进 keyless `tests/`（`pnpm check`） |

## 源文件与重建 / 验证命令

- [extract-snapshot.ts](extract-snapshot.ts)：调用仓库 `buildHomeSnapshot`、`readOriginalEvidence` 与真实 `loadRules(DATA_DIR)` 生成 [generated-data.ts](generated-data.ts)（含 56 份验证原件）。
- [quote-engine.ts](quote-engine.ts)：与 `packages/dsh-deals-butler/src/engine/{money,quote}.ts` 100% 算术同构的零依赖 BigInt 引擎（含纯 `BigInt` `parseMoneyYuanToCents` 与 6 位小数万元解析）。
- [cross-links.ts](cross-links.ts)：跨模块联表、规则触发警报（支持定制规则覆盖）、不完美现实叠加与会话剧本。
- [extensibility.ts](extensibility.ts)：4 个标准扩展口子（L0/L1/L2 连接器槽位、只读守卫预演、`规则.json` 导出、DSH overlay YAML、`llm-pi-ai` 模型口子与本地确定性自由追问路由器）。
- [styles.ts](styles.ts)：浅/深双主题设计系统（注释对应 DSH `--dsw-alias-*` 语义映射）。
- [app.ts](app.ts)：交互视图与状态渲染。
- [build.ts](build.ts)：一键提取 + strict 转译打包单文件 HTML。
- 检查脚本：[check/typecheck.ts](check/typecheck.ts) · [check/diff-engine.ts](check/diff-engine.ts) · [check/red-team-e2e.ts](check/red-team-e2e.ts)。

```sh
node _backlog/research/boss-first-minute/prototype-v2/build.ts
node _backlog/research/boss-first-minute/prototype-v2/check/typecheck.ts
node --test --test-timeout=20000 _backlog/research/boss-first-minute/prototype-v2/check/diff-engine.ts
node _backlog/research/boss-first-minute/prototype-v2/check/red-team-e2e.ts
```

## 截图证据

位于 [screenshots/](screenshots/)（共 16 张）：[v2-brief-light.png](screenshots/v2-brief-light.png)、[v2-brief-dark.png](screenshots/v2-brief-dark.png)、[v2-evidence-drawer.png](screenshots/v2-evidence-drawer.png)、[v2-quote-ruler.png](screenshots/v2-quote-ruler.png)、[v2-quote-sandbox.png](screenshots/v2-quote-sandbox.png)、[v2-quote-unsolvable.png](screenshots/v2-quote-unsolvable.png)、[v2-session-draft-guard.png](screenshots/v2-session-draft-guard.png)、[v2-session-toolcard.png](screenshots/v2-session-toolcard.png)、[v2-rhythm.png](screenshots/v2-rhythm.png)、[v2-imperfect-brief.png](screenshots/v2-imperfect-brief.png)、[v2-imperfect-sources.png](screenshots/v2-imperfect-sources.png)、[v2-empty-coldstart.png](screenshots/v2-empty-coldstart.png)、[v2-connectors-studio.png](screenshots/v2-connectors-studio.png)、[v2-rules-export.png](screenshots/v2-rules-export.png)、[v2-session-freeform-sim.png](screenshots/v2-session-freeform-sim.png)、[v2-brief-mobile.png](screenshots/v2-brief-mobile.png)。

## 已知边界

- 离线研究原型，不是正式 DSH 插件落地；未改动 `packages/`、`presets/*.patch.yml`、`docs/`、`checks/`、`tests/` 或任何 DSH profile。
- 无真实企业数据源、无 MCP/OAuth、无 LLM 实时调用、无真人可用性测试、无完整读屏/跨浏览器/全键盘遍历验收。
