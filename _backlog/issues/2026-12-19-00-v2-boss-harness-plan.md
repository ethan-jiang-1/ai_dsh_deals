---
status: 等人拍板
opened: 2026-12-19
---

# V2 总计划：老板的第一分钟（DSH 原生定制化 Harness）

> 立卡：2026-12-19 ｜ 状态：等人拍板 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：implemented — `docs/product/ROADMAP.md` 与本序列 01–04 交付载体

**问题与期望结果：** 阶段一（V0.1）已完成框架骨架与基础三问面板，但独立审计指出它仍像通用只读看板，缺少「今天先拍板这 3 件事」的交叉秩序、零心算防自欺报价谈判沙盒、从晨报直达 `deals` 会话的上下文桥、结构化工具账本卡、以及面向下游定制的标准扩展口子与默认拒绝外部工具只读守卫。期望以 [boss-first-minute 研究](../research/boss-first-minute/README.md)、[独立审计与 V2 蓝图](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md) 与离线原型 [prototype-v2/boss-harness-v2.html](../research/boss-first-minute/prototype-v2/boss-harness-v2.html) 为依据，按 `01 → 04` 有序迁入 `packages/dsh-deals-butler/`，每张卡独立过逃逸面清单、红/绿证据、门禁与非实现者反例走查。
**当前情况：** 研究原型 `prototype-v2` 已完成第六轮架构推敲与真实 DSH 0.3.0-rc.4 CLI 校验（strict 类型 0 错误、7/7 差分测试、9/9 Chrome CDP 端到端与 16 张截图目视签收），且目录内旧噪点已于 2026-12-19 清理；正式插件代码、`presets/*.patch.yml`、`docs/` 与 DSH profile 均未改动。本序列 `00` 为总计划，`01–04` 全部尚未获实施授权，活跃 `待落地` 卡仍为 0 张。
**未决问题：** 见下方「待用户拍板清单」（4 项决定点），答复前不翻 `待落地`、不开工。
**下一步：** 等待用户就 4 项决定点拍板；获批后将对应执行卡翻 `待落地`，按 `01 → 02 → 03 → 04` 顺序落地。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [数字由代码计算](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：所有金额、毛利与报价求解必须由确定性整数/BigInt 引擎计算，禁止模型心算。
  - [V0.1 只读](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：不写回 CRM/财务/邮箱、不对外发送或生成文件、不自动创建 `schedule`；本地写入仅 `<dataDir>/快照/`。
  - [首页读只读 Host 路由](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)：面板不读本地文件、不接收路径参数；`02` 需确认客户端无状态沙盒是否允许打包零依赖 `quote-core.ts`。
  - [单一公司数据目录](../../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)：首页与会话工具读同一份 `DEALS_DATA_DIR`；`03` 的会话桥须校验目录一致性。
  - [证据原文按 ID 从只读 Host 路由提供](../../notes/implemented/architecture/2026-12-17-evidence-open-by-route.md)：`evidenceId` 只解析当前快照证据集，不扩为通用文件 API。
  - [L1 本地只读导出](../../notes/implemented/architecture/2026-12-17-l1-local-export-evidence.md)：明确要求接入真实邮箱/飞书连接器或扩大 L1 范围前，必须先做工具面评审。
  - [隔离验证与 profile 操作授权](../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：改 `presets/*.patch.yml`、写已有/共享/全局 DSH profile、创建 `schedule` 与推送均必须单独获得用户明确授权。
  - [Feature 防逃逸](../../notes/implemented/process/2026-12-19-feature-escape-prevention.md)：`opened ≥ 2026-12-19` 的已结卡必须含六格 `## 逃逸面清单` 与非实现者 `## 反例走查`。
- **研究输入：** [研究题名页](../research/boss-first-minute/README.md) · [独立审计与 V2 蓝图](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md) · [prototype-v2 说明](../research/boss-first-minute/prototype-v2/README.md)。

### 执行 Agent 速查导航（每张卡的必读研究、源码与截图）

> 接手任一子卡的新会话 Agent 无需回翻历史对话；先按本表打开对应的研究段落、原型参考、截图与仓内正本：

| 序号 / 卡片 | 必读研究与蓝图段落 | 原型参考与截图 | 主要仓内源码与门禁 |
|---|---|---|---|
| [01 报价内核单源](2026-12-19-01-v2-quote-core-shared-engine.md) | [§1.3 算术 Bug](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#13-前作代码中实证存在的-4-个算术逻辑-bug已查源码行号) · [§3.2 #1](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) · [§四 第四轮](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第四轮深度自审捕获与修复实录逐行审查发现-11-项问题全部闭环) | [quote-engine.ts](../research/boss-first-minute/prototype-v2/quote-engine.ts) · [build.ts](../research/boss-first-minute/prototype-v2/build.ts) · [diff-engine.ts](../research/boss-first-minute/prototype-v2/check/diff-engine.ts) | [quote.ts](../../packages/dsh-deals-butler/src/engine/quote.ts) · [money.ts](../../packages/dsh-deals-butler/src/engine/money.ts) · [tsconfig.build.json](../../packages/dsh-deals-butler/tsconfig.build.json) · [quote.test.ts](../../tests/engine/quote.test.ts) · [client-module.test.ts](../../tests/client/client-module.test.ts) |
| [02 晨报与沙盒面板](2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) | [§1.2 方向失误](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#12-六大方向性失误为什么前作不能作为-v2-产品方向) · [§三 原生蓝图](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§四 第三轮](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第三轮视觉红蓝终审捕获与修复实录逐张目视-8-张真实截图) · [DSH UI 调研 §1/§3/§6/§7](../_archived/research/ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md#1-主面板与侧栏) | [cross-links.ts](../research/boss-first-minute/prototype-v2/cross-links.ts) · [styles.ts](../research/boss-first-minute/prototype-v2/styles.ts) · [app.ts](../research/boss-first-minute/prototype-v2/app.ts) · [red-team-e2e.ts](../research/boss-first-minute/prototype-v2/check/red-team-e2e.ts) · [brief-light](../research/boss-first-minute/prototype-v2/screenshots/v2-brief-light.png) / [quote-ruler](../research/boss-first-minute/prototype-v2/screenshots/v2-quote-ruler.png) / [quote-sandbox](../research/boss-first-minute/prototype-v2/screenshots/v2-quote-sandbox.png) / [empty-coldstart](../research/boss-first-minute/prototype-v2/screenshots/v2-empty-coldstart.png) | [src/client/index.ts](../../packages/dsh-deals-butler/src/client/index.ts) · [src/engine/home.ts](../../packages/dsh-deals-butler/src/engine/home.ts) · [src/host/index.ts](../../packages/dsh-deals-butler/src/host/index.ts) · [tools/harness.patch.yml](../../tools/harness.patch.yml) · [probes/page-states.ts](../../probes/page-states.ts) |
| [03 会话桥与证据工作台](2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) | [§三 原生蓝图](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§3.2 #2–#3](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) · [DSH UI 调研 §2/§3/§4/§7](../_archived/research/ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md#2-会话跳转与-preset-选择) | [cross-links.ts](../research/boss-first-minute/prototype-v2/cross-links.ts) · [app.ts](../research/boss-first-minute/prototype-v2/app.ts) · [draft-guard](../research/boss-first-minute/prototype-v2/screenshots/v2-session-draft-guard.png) / [toolcard](../research/boss-first-minute/prototype-v2/screenshots/v2-session-toolcard.png) / [rhythm](../research/boss-first-minute/prototype-v2/screenshots/v2-rhythm.png) | [src/tools/tooling.ts](../../packages/dsh-deals-butler/src/tools/tooling.ts) · [src/tools/render.ts](../../packages/dsh-deals-butler/src/tools/render.ts) · [bundle package.json](../../packages/dsh-deals-butler/package.json) · [tooling.test.ts](../../tests/tools/tooling.test.ts) · [harness-smoke.ts](../../probes/harness-smoke.ts) |
| [04 只读守卫与定制口子](2026-12-19-04-v2-readonly-guard-and-customization-ports.md) | [§二 接入架构](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#二中国中小-to-b-企业真实数据现实与四层只读接入架构) · [§3.3 扩展口子](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#33-面向下游定制的-4-个标准扩展口子customization-seams) · [§四 第六轮](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第六轮反复推敲与真实-dsh-030-rc4-cli-核验加固) · [§附 一手来源](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#附关键一手外部参考来源精炼自早期研究稿) | [extensibility.ts](../research/boss-first-minute/prototype-v2/extensibility.ts) · [diff-engine.ts](../research/boss-first-minute/prototype-v2/check/diff-engine.ts) · [imperfect-brief](../research/boss-first-minute/prototype-v2/screenshots/v2-imperfect-brief.png) / [connectors-studio](../research/boss-first-minute/prototype-v2/screenshots/v2-connectors-studio.png) / [rules-export](../research/boss-first-minute/prototype-v2/screenshots/v2-rules-export.png) | [src/tools/tooling.ts](../../packages/dsh-deals-butler/src/tools/tooling.ts) · [presets/deals.patch.yml](../../packages/dsh-deals-butler/presets/deals.patch.yml) · [src/engine/rules.ts](../../packages/dsh-deals-butler/src/engine/rules.ts) · [read-boundary.tooling.test.ts](../../tests/tools/read-boundary.tooling.test.ts) · [harness-smoke.ts](../../probes/harness-smoke.ts) |

### 待用户拍板清单（4 项决定点）

1. **执行顺序与首批授权：** 是否批准按 `01 → 02 → 03 → 04` 顺序推进，以及首批授权启动哪几张卡？（建议先授权 `01`，或 `01 + 02`。）
2. **`02` 报价沙盒算术共享机制：** 推荐构建期把零依赖 `quote-core.ts` 单源打包进 `lib/client/index.js`（零网络往返、兼容 `window.__ModuleLoader__` 单脚本加载，同步修订 `home-panel-reads-a-host-route` Note 边界）；备选为 Host 新增只读 `/deals-butler/quote-simulate` 往返接口。
3. **`03` 公共行为与注入面授权：** 是否授权在 `deals_overview` / `deals_health` / `deals_quote` 上新增 `output.presentationMeta(args, value)`，把有界 `{ schemaVersion: 1, ... }` + `evidenceId` 持久化进 `result.meta`（保持 `output.render` 模型可见文本纯净；DSH 0.3.0-rc.4 Web Client 不转发 `execute()` 返回值，也不消费 `presentResult`），并按运行版本源码核实后将 `dsh.client.inject` 扩展为含 `@deepseek-ai/dsh-client-ui-workspace`、`@deepseek-ai/dsh-client-ui-tool`、`@deepseek-ai/dsh-client-ui-sidebar-right`？
4. **`04` 双层切分与授权门：** 是否确认先落地 Layer A（默认拒绝 `mcp__*` 只读守卫加固 + `规则.json`/overlay/模型配置定制口子 + 不完美现实态 UI，零外部网络、零明文密钥、不改 `presets/*.patch.yml`），把 Layer B（真实企业连接器安装/凭证、修改 `presets/deals.patch.yml`、提示注入与保留期评审、创建真实 `schedule`）继续留作按户单独授权门？

## 方案与取舍

### 执行顺序（01 → 04）

顺序以本卡和执行卡文件名前缀 `01–04` 为准，不在别处另维护第二份顺序。

| 序号 | 执行卡 | 类型 | 依赖 / 前置门 | 主要触及面 | 授权门 | 完成时的可观察结果 |
|---|---|---|---|---|---|---|
| 01 | [报价内核单源](2026-12-19-01-v2-quote-core-shared-engine.md) | Task | `00` 获批；阻塞 `02` | `src/engine/quote-core.ts`、`src/engine/quote.ts`、构建脚本、`tests/engine/` | 非 preset 源文件（随批授权） | Host 与客户端共享唯一 BigInt 算术真源，28+ 差分用例与 1 分钱最优边界全绿 |
| 02 | [晨报与沙盒面板](2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) | Feature | 依赖 `01`；受决定点 2 约束 | `src/client/`、`src/engine/home.ts`、`tests/client/`、`probes/` | 非 preset 源文件 + Note 边界修订 | 首屏三问与 3 列警报、`-10%..30%` 标尺、防自欺报价沙盒、停靠原文工作台与冷启动空态落地 |
| 03 | [会话桥与证据工作台](2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) | Feature | 依赖 `02`；受决定点 3 约束 | `src/tools/`、`src/client/`、`package.json`（inject） | 公共工具输出 schema 变更需明确授权；默认不改 `presets/deals.patch.yml` | 晨报/沙盒带 `dataDir` 校验直达 `deals` 会话、草稿保护、结构化 `tool.call.toolview` 账本卡与 `sidebarRight` 原文高亮 |
| 04 | [只读守卫与定制口子](2026-12-19-04-v2-readonly-guard-and-customization-ports.md) | Feature | Layer A UI 依赖 `02`+`03`（守卫加固可在 `01` 后独立前置） | `src/tools/tooling.ts`、`src/client/`、`docs/`、tests | Layer A 零外网/不改 preset；Layer B 装连接器/凭证/改 preset/建 schedule 须单独授权 | 外部 `mcp__*` 升级为默认拒绝只读白名单；规则/overlay/模型导出与不完美现实态穿透 UI 落地；Layer B 保持独立授权门 |

### 明确不做（V2 序列范围外）

- 不写回 CRM、财务、邮箱或审批系统；不生成或对外发送报价单/邮件/投标文件。
- 不引入外部运行时 npm 依赖；client 不 `require` Harness Client 包，不嵌 iframe/HTML 字符串。
- 不碰全局/共享 DSH profile；不自动创建或修改 `schedule`。
- 不做多租户、私有化部署编排与 M3/M4/M6/M7（按 `docs/product/ROADMAP.md` 后续版本推进）。

## 逃逸面清单

本卡是顺序与授权总计划，不含可运行代码；按 [逃逸面清单](../methods/escape-surface.md) 对计划层面逐格登记，具体实现逃逸面由 `01–04` 各自承担。

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 计划对齐 [ARCHITECTURE.md](../../docs/design/ARCHITECTURE.md)、[DATA-CONTRACT.md](../../docs/design/DATA-CONTRACT.md)、[EVIDENCE.md](../../docs/design/EVIDENCE.md) 与 [OPERATIONS.md](../../docs/operations/OPERATIONS.md)；收口前核对 `01–04` 对 `docs/verification/CONTRACT-TEST-MAP.md` 与指纹的同步。 |
| 状态 | 本卡只控制序列状态与拍板项；各执行卡均须覆盖空态、缺表、不可读、脏输入、stale 与失败重试。 |
| 边界 | 范围外清单已显式列出；不把 Layer B（真实外接/改 preset/建 schedule）混入 Layer A。 |
| 多出口 | 执行顺序唯一正本为本卡及 `01–04` 文件名；待落地计数唯一正本为 `docs/product/ROADMAP.md`（由 `pnpm verify` 校验）。 |
| 信任边界 | 4 项授权门已显式标出；尤其 `04` 强制关闭当前 `createReadBoundaryGuard` 对 `mcp__*` 默认放行的缺口。 |
| 漂移 | `01–04` 全部收口时须同步 `docs/product/ROADMAP.md`、`docs/verification/VERIFICATION.md`、`docs/verification/CONTRACT-TEST-MAP.md` 与研究题名页状态。 |

## 验收标准

1. **拍板留痕：** 4 项待用户拍板决定点均有明确用户答复并记录在本卡与对应执行卡中，不靠猜测开工。
2. **有序推进：** `01 → 04` 按本卡依赖顺序推进；任何顺序或范围调整先改本卡与对应文件名，不另建进度表。
3. **子卡收口：** `01–04` 各自满足其验收标准、六格逃逸面清单、红/绿证据、`json issue-evidence`、非实现者反例走查与审查记录并归档；Layer B 未获授权项保留在未验证/待授权边界，不冒充已验收。
4. **门禁与合同同步：** 收口时 `pnpm check` 与对应探针（`probe:harness`、`probe:page`、`probe:page:states`）通过；`ROADMAP.md`、`VERIFICATION.md` 与 `CONTRACT-TEST-MAP.md` 同步且零失效链接。
5. **未验证边界诚实保留：** 真实企业账号/ERP 账套、真实远端 LLM 会话、真人老板实景可用性、全量无障碍与跨浏览器观察若未实跑，必须显式记入 `unverified`。

## 落地记录

尚未开工；待用户就 4 项决定点拍板后翻 `待落地`，再记录开工日期、授权范围、子卡收口进度、红/绿证据、`json issue-evidence` 与 `审查：` 行。

## 反例走查

待 `01–04` 收口前由非实现者按六格逃逸面清单填写：日期/执行者、核对的命令与卡片状态、实际结果、发现的问题、未覆盖边界。

## 关闭条件

用户就本计划作出明确拍板，且 `01–04` 按授权范围全部完成并归档（或用户明确调整/叫停本序列）；`去向` 指向 live Markdown 链接载体，`可关闭` 随归档翻为 `是`。
