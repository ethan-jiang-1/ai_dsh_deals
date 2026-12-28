---
topic: ai_dsh_deals（生意管家）对外门面现状盘点、仓内门禁约束与重塑蓝图
intent: 对照 DSH 生态标杆与五类风格库，实码盘点本仓根部 README、品牌标识、视觉资产、门禁红线与私有/开源合同冲突，给出贴合 V9 真实能力的 9 段门面蓝图与待 Owner 拍板清单。
---

# `ai_dsh_deals`（生意管家）对外门面现状盘点、仓内门禁约束与重塑蓝图

## 一、本仓 7 项实码现状盘点（改造前事实基线）

对照 [五类风格库与生态共性底线](2026-12-28-dsh-readme-style-library-and-conventions.md)，逐项核验本仓真实文件得出 7 个现状事实：

### 1. 叙事严重滞后于真实产品

当前根部 [README.md](../../../../README.md)（138 行）与包内双语元数据 [locale/zh.json](../../../../packages/dsh-deals-butler/locale/zh.json)、[locale/en.json](../../../../packages/dsh-deals-butler/locale/en.json) 仍停留在早期「生意管家 V0.1 · 三问首页（M1/M2/M5）· 阶段一已交付」口径，**几乎完全漏掉了后续已经全量落地归档的核心体验**：

- **V6.1 自适应单型经济核与配置中心**：6+1 类封闭正交纯 BigInt 经济核（`01-fixed-delivery` 至 `06b-general-fallback`）、`deals_analyze_deal`、双语决策画布与全幅 4 Tab 配置中心；
- **V7.2 双模式联审会签与规程工作室**：全 6 类局部性优先（Locality-First）v2 多角色流水线齐平、前台纯净会签单 ⇄ 后台深色规程工作室、owner-only 同源防 CSRF 保存/撤销 `定制叠加/`（AI 工具零写权限）；
- **V8.2 眼前生意盘与渐进深潜**：告别「周报节拍大门」，升级为 L0 眼前生意盘四态（探索 / 在谈待拍板 / 正在做等回款 / 过去已结）+ 跨季回款底座 + Day 0 零表冷启动；
- **V9 跨页体验收口**：左栏单锚点全局导航（+ 390px 移动底栏）、单层抽屉原地二级原文视图（零双层叠抽屉）、会话「决策研判」真 BigInt 利润拆解桥与三条达线谈判路径（自动收起右栏防重影）、纯本单 `伴读台` 与只读 `业务资料` 速览；
- **会话融合、连接器 Phase B1.5 与伴生模板**：对象级续聊路由 / 漂移灯、混合账本 `数据源映射.json` 与 `缓存/L0/`、`缓存/L1/` 只读消费、以及零依赖 Layer 2 [伴生模板](../../../../packages/dsh-deals-companion-template/README.md)。

> 真实产品定位正本已更新在 [PRODUCT.md](../../../../docs/product/PRODUCT.md) 与 [ROADMAP.md](../../../../docs/product/ROADMAP.md)，但根部 README 与 locale 元数据尚未跟上。

### 2. 读者严重错位

原 [README.md](../../../../README.md) 把大量主屏篇幅花在维护者内部便签上：如 `same-origin bootstrap`、`pnpm probe:firefox-link`、`DEALS_TEST_WORKERS` / `DEALS_TEST_NICE`、`pnpm bug:new` / `pnpm bug:stats`、以及「`pnpm verify` 不能替代真页面观察」等开发门禁区分。陌生访客或老板/架构师评估者在首屏找不到直观界面、产品差异与 3 分钟体验路径。

### 3. 品牌、命名与版本口径盘点（天然具备图标同源优势）

- **包名与版本**：根包 `ai-dsh-deals@0.1.0`，主包 `@local/dsh-deals-butler@0.1.0`，伴生包 `@local/dsh-deals-companion-template@0.1.0`；当前验证 DSH 版本在 [current-dsh.json](../../../../docs/verification/current-dsh.json) 维护（`0.3.0-rc.4`，Node `^24.22.3 || >=26.13.1`）。
- **中文名**：统一为「生意管家」，但根 README 一级标题仍挂着过时的 `V0.1` 后缀（建议门面主标题去后缀，版本/阶段在徽章或边界节诚实说明）。
- **英文名大小写不统一**：现行 [locale/en.json](../../../../packages/dsh-deals-butler/locale/en.json)、[src/client/locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts) 与 [src/client/cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts) 使用 `Business butler`（首字母小写 `b`），且 [link-access-diagnostics.unit.test.ts](../../../../tests/probes/link-access-diagnostics.unit.test.ts) 有对应字面量断言。若仅规范 README/Hero 展示为 `Business Butler`，对客户端测试零影响；若同步改运行时 locale，须一并更新断言并复跑门禁。
- **天然优势（无需重造 Logo）**：[icon.svg](../../../../packages/dsh-deals-butler/icon.svg)（6 行、`36×36`、纯矢量几何无文字）、[src/client/helpers.ts](../../../../packages/dsh-deals-butler/src/client/helpers.ts) 的 `FAVICON_SVG` 与 `BrandMark`（`Icon name='book'`，[src/client/index.ts](../../../../packages/dsh-deals-butler/src/client/index.ts)）**已经完全同源**——均采用**蓝青双色简约账本母题**（主描边 `#2563EB` / `#1D4ED8`，内页横线与圆点 `#0F766E`）。本轮无需淘汰重画图标，只需以该母题直接派生明暗双态 Hero Banner SVG 即可。

### 4. 零视觉资产，但具备极佳脱敏出图底座

- 目前仓库内没有任何 Hero Banner 或真实 UI 截图，陌生访客看不到「生意管家」的真实桌面工作台质感。
- 但本仓自带 100% 合成演示工作区 `deals-workspace/生意管家/` 以及成熟的隔离 headless Chrome 探针基建（`probes/browser/`、`probes/e2e/`），可在不触碰任何真实经营数据与个人 `~/.dsh` 的前提下，稳定采出高清明暗双态实拍截图。

### 5. 核心护城河被内部代号掩埋

`M1/M2/M5`、`L0/L1`、`V6–V9`、`Layer A/B`、`US-V8-*` 等内部代号在外部读者眼里毫无画面感。对外门面需要将其翻译为四张 30 秒可读的王牌：

1. **零录入 + Day 0 起手**：只读现有 Excel/CSV/纪要，一张表都没有也能先丢一段话聊眼前这一单；
2. **纯 BigInt 零心算账本 + 原文证据硬校验**：所有金额、毛利、敏感性与达线路径由确定性代码用整数分/基点算清，找不到原文就只能标「待核实」；
3. **只读红线 + 双层默认拒绝防火墙**：不写回 CRM/财务/邮箱、不外发、不挂载写/Shell 工具；AI 唯一本地写是周快照，规程叠加仅老板本人同源点击保存并可一键撤销；
4. **6+1 生意原型 + 局部性优先多角色联审 + 3 层零代码定制**：随包标准蓝图 → 工作区纯数据 `定制叠加/` → 零依赖伴生插件扩展。

### 6. 私有仓硬锁 vs 开源门面的制度冲突（必须 Owner 拍板）

与纯开源仓库不同，本仓目前在多处代码与测试中**显式硬锁为私有非发布仓库**：

| 位置 | 当前硬锁事实 |
|---|---|
| [AGENTS.md](../../../../AGENTS.md) | 声明「私有仓无 LICENSE 不外发、不提交真实经营数据」 |
| [packages/dsh-deals-butler/package.json](../../../../packages/dsh-deals-butler/package.json) | `"name": "@local/dsh-deals-butler"`、`"private": true`、`"license": "UNLICENSED"` |
| [packages/dsh-deals-companion-template/package.json](../../../../packages/dsh-deals-companion-template/package.json) | `"name": "@local/dsh-deals-companion-template"`、`"private": true`、`"license": "UNLICENSED"` |
| [package-manifest.contract.test.ts](../../../../tests/checks/package-manifest.contract.test.ts) | 显式断言两个包均为 `private === true` 且 `license === 'UNLICENSED'` |
| [bundle.ts](../../../../checks/rules/bundle.ts) | 强制校验主包名匹配正则 `/^@local\/[a-z0-9-]+$/` |
| [dist-readme.template](../../../../tools/build/dist-readme.template) | 明确写出「私有仓、无 LICENSE；不要公开分发/tarball/registry」 |

因此，是否补齐仓根 `LICENSE`（例如 MIT）、是否放开 `UNLICENSED` 与 `@local/` 合同、以及对外安装口径怎么写，**不能由执行者擅自决定，必须由 Owner 明确拍板**。

### 7. 三份文档分工与同步缺口

- **仓根 [README.md](../../../../README.md)**：对外产品门面、视觉展示、差异化与快速上手（本次重塑主目标）；
- **随包 [packages/dsh-deals-butler/README.md](../../../../packages/dsh-deals-butler/README.md)**：随 tarball 分发的自闭装包契约（同样滞留在旧「三问首页」口径，且文末含 `../../docs/verification/VERIFICATION.md` 跨包根链接）；
- **发布暂存模板 [tools/build/dist-readme.template](../../../../tools/build/dist-readme.template)**：`pnpm build:dist` 生成 `_dist/README.md` 的来源模板（仍写着旧「私有仓无 LICENSE」与旧工具列表，需与 Owner 拍板后的许可/工具口径保持一致）。

## 二、本仓机械门禁与历史 Agent Notes 约束清单

### 1. 必守机械门禁

| 门禁文件 | 具体约束 | 对本任务的直接影响 |
|---|---|---|
| [repo-layout.ts](../../../../checks/rules/repo-layout.ts) | `ALLOWED_ROOT_DIRS` 闭集检查仓库顶层目录 | 若新建顶层 `assets/`，**必须先获用户明确批准**并登记 `ALLOWED_ROOT_DIRS`（同步 [AGENTS.md](../../../../AGENTS.md) 硬约束 12）；或改放 `docs/assets/` 免增顶层目录 |
| [docs-and-links.ts](../../../../checks/rules/docs-and-links.ts) | `checkPackagesReadmeParity`、`checkLinks`、`checkAgents`（根 `AGENTS.md` ≤ 70 行 / 8 KiB）、`checkRoadmapPhase` | 重写后的根 `README.md` **必须提及 `packages/dsh-deals-butler` 与 `packages/dsh-deals-companion-template`**；所有相对链接零死链；不改 `待落地` 计数或同步更新 [ROADMAP.md](../../../../docs/product/ROADMAP.md) |
| [bundle.ts](../../../../checks/rules/bundle.ts) | 包名 `/^@local\/[a-z0-9-]+$/`、`icon.svg` ≤ 256 KiB 且禁 `<script>`/事件/外链、`locale/{zh,en}.json` `meta.title` 非空且互异、preset 只读/禁写工具校验 | 绝不擅改 [presets/deals.patch.yml](../../../../packages/dsh-deals-butler/presets/deals.patch.yml)；保留现有安全 `icon.svg`；改包名或元数据须过门禁 |
| [hygiene.ts](../../../../checks/rules/hygiene.ts) | 禁提交非 `deals-workspace/` 的 `.csv/.xlsx/.xls`、禁提交 `runtime/`（除 `README.md`）与 `.tgz` | 截图与 Hero 只存 SVG/PNG，绝不混入临时表格、日志、运行残留或 tarball |
| [verification-current.ts](../../../../checks/rules/verification-current.ts) | `DIGEST_FILES` 包含 `README.md` | 落地修改根 `README.md` 后须完整复跑验证并刷新 [current-verification.json](../../../../docs/verification/current-verification.json) |
| `package-manifest.contract.test.ts` | 见 [测试文件](../../../../tests/checks/package-manifest.contract.test.ts) | 若拍板改 MIT 开源，必须同步更新该合同测试与两份包清单；若维持私有则保留原样 |

### 2. 历史 Agent Notes 与术语约束核对

- [插件交付自己的 harness](../../../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md)：安装与启动主路径必须优先教用户用隔离 `DSH_HOME` / 专用 profile（`pnpm harness setup` → `pnpm start` 或 `dsh plugin --profile <专用> add <tgz>`），严禁诱导装进全局 `web` profile。
- [授权边界 Note](../../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：默认不读 `~/.dsh`，显式 `--inherit-default-model` 才按最小 allowlist 继承；给用户的启动只出 URL，不自动 `--open`。
- [数字由代码算](../../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md) & [V0.1 只读边界](../../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：对外文案不得承诺 AI 预测准确率，必须准确区分只读边界与两处有限本地写（`deals_snapshot` → `快照/`；老板同源点击保存 → `定制叠加/`）。
- [老板专属保存 Note](../../../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)：写清 AI 工具无权调用规程保存路由。
- [V8.2 Note](../../../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) & [V9 Note](../../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)：门面叙事以「眼前生意盘 + 单锚点导航 + 单层原文抽屉 + 利润拆解桥」为准，不再把「本周三问」当作压迫老板的唯一首屏。
- [GLOSSARY.md](../../../../docs/GLOSSARY.md)：严格区分「老板 / 客户 / 商机 / 在途 / 待核实」，并避免混用四套 `L` 编号（数据层级 / 界面展示深度 / 规程定制层级 / `behavior-eval` 与 `leverageLayer`）。
- [triggers.md](../../../triggers.md)：无与本次 README 门面重塑冲突的已触发项；门面需如实反映「连接器 Phase B2 真实企业 OAuth 仍挂起」「真双厂商模型 `behavior-eval` 与真人视觉签收仍未验证」。

## 三、风格选型与根部 README 9 段推荐蓝图

### 1. 风格选型：风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑

- **为什么不单选风格 B**：会把一套拥有 L0→L3 完整桌面工作台、6+1 原型经济核和多角色联审的发行版压扁成普通功能插件清单。
- **为什么不单选风格 D**：面向老板看钱、签单、底价与风控的高信任场景，过度消费级情绪化叙事会削弱严谨确定性优势。
- **为什么不单选风格 E**：会彻底藏起 V8.2/V9 投入最重的桌面工作台视觉与交互打磨。
- **推荐组合**：
  - **风格 A 为骨**：居中明暗双态 Hero Banner + 首屏主界面全景图 + 源码开发折叠沉底；
  - **风格 C 为魂**：`Why` 六维架构对比表 + 端到端数据/核验流转 Mermaid 图 + 诚实 `已知边界` 清单；
  - **风格 B 补安装防坑**：兼容门槛表前置 + 隔离启动 / TGZ / 应用内三路径 + 重启与 `Cmd/Ctrl + Shift + R` 硬刷新提醒；
  - **点缀风格 D 温度**：「首次打开试这 3 句话」+ 去内部代号的人话亮点。

### 2. 根部 `README.md` 9 段推荐骨架

1. **居中 Hero 首屏**：明暗自适应宽幅 SVG Banner（蓝青简约账本母题派生，占位路径 `` `assets/hero-light.svg` `` / `` `assets/hero-dark.svg` ``）+ 标题「生意管家」+ 一句话定位（*「给老板本人用的只读生意参谋——把散落表格与纪要算成眼前几单生意，纯代码算账、逐条溯源原文、零代码定制审单规程」*）+ 4–5 枚高信号徽章（DSH 兼容范围 / 版本 / CI 工作流 / License 或 Private 状态）+ 页内锚点导航 + 社区独立项目声明（*Overlay, not a fork*）。
2. **界面预览（30 秒看懂）**：明暗自适应 L0「眼前生意盘」全景图 + 4 张核心场景实拍图（下表规划）。
3. **为什么是它？（6 维对比表）**：横向对比「通用云端 AI 聊天 vs 传统 BI/CRM 看板 vs 默认编程向 DSH vs **生意管家**」，涵盖录入负担、数字可信度、证据核验、写回风险、多角色审单与行业定制门槛。
4. **怎么工作？（流转图 + 6+1 生意原型矩阵）**：紧凑 Mermaid 流转图（`现有文件夹/L1导出 → 确定性 BigInt 引擎 & 原文校验 → 眼前生意盘 / 单子简明账 / 决策研判 → 局部性优先多角色联审 → 老板拍板`）+ 6+1 类生意原型与核心指标速查表（`01` 至 `06B`）。
5. **核心体验亮点（4 块，去内部代号）**：
   - 一打开就是眼前几单生意（L0→L3 渐进深潜，Day 0 无表也能开聊）；
   - 算账不靠大模型猜（纯 BigInt 利润拆解桥 + 三条达线谈判路径 + 报价防自欺沙盒）；
   - 每条风险都能点回原文（单层抽屉原地高亮原文，找不到就诚实标「待核实」）；
   - 前台纯净跑单，后台 30 秒改规程（局部性优先多角色联审 + 规程工作室老板一键保存/撤销）。
6. **快速开始与上手（终端用户 / 隔离体验优先）**：前置要求表（DSH `^0.3.0-rc.4` / Node `^24.22.3 || >=26.13.1` / pnpm `11.28.5`）→ 路径 A 仓库隔离 harness（`pnpm harness setup` → `pnpm start`）→ 路径 B 本地导出 TGZ 装进专用 profile（`pnpm build:dist` + `dsh plugin --profile <专用> add ...` + 硬刷新提醒）→ 路径 C 零浏览器终端演示（`node tools/deals/demo.ts --asOf 2026-12-17`）→ 「首次打开，试试这 3 句话」→ 升级/卸载说明。
7. **30 秒声明式定制 & 伴生扩展**：精简 `<dataDir>/定制叠加/archetypes/` 覆盖理念与 `pnpm wf:explain` / `pnpm wf:dry-run` 一秒闭环，同时显式链接 [packages/dsh-deals-butler/README.md](../../../../packages/dsh-deals-butler/README.md) 与 [packages/dsh-deals-companion-template/README.md](../../../../packages/dsh-deals-companion-template/README.md)（守住 `checkPackagesReadmeParity`）。
8. **安全、隐私与已知边界**：本地目录与数据留存、只读红线与两处有限本地写、双层默认拒绝防火墙、不碰全局 DSH、以及诚实已知边界（`xlsx` 受限矩阵、L1 仅本地导出 / 连接器 Phase B2 待企业授权、不自动建 `schedule`、英文模式下后端引擎结论句暂为中文、真人视觉签收与在线双厂商模型 `behavior-eval` 仍未验证）。
9. **源码开发、文档地图、致谢与许可**：`<details>` 折叠全部研发/门禁命令（`typecheck`/`build`/`check`/`check:full`/`probe:*`/`bug:*`），文档地图链接 `AGENTS.md` / `CHARTER.md` / `docs/README.md` / `PRODUCT.md` / `ARCHITECTURE.md` / `DATA-CONTRACT.md` / `OPERATIONS.md` / `VERIFICATION.md` / `notes/README.md`，致谢 DeepSeek Harness 并按 Owner 拍板标注 MIT License 或私有声明。

### 3. 脱敏视觉资产规划（目标单图 `≤ 300 KiB`、硬限 `< 1 MiB`）

全部基于 100% 合成演示工作区 `deals-workspace/生意管家/` 在隔离 `runtime/harness-home/` + headless Chrome 下实拍，**不含任何真实经营数据与一次性登录 token**，产出后逐张人工 `read_file` 目检：

| 规划文件名（位置待拍板：`assets/` 或 `docs/assets/`） | 画面内容 | 证明什么 |
|---|---|---|
| `hero-light.svg` / `hero-dark.svg` | 宽幅矢量品牌横幅（蓝青简约账本母题 +「生意管家」主视觉，明暗双态） | 首屏品牌气质与 GitHub 明暗适配 |
| `preview-board-light.png` / `preview-board-dark.png` | V9 眼前生意盘首页（亮色 / 暗色双态，含今日先盯 3 件事、钱袋子水位、四态生意盘、左栏单锚点） | 产品主面貌、明暗适配与视觉品质 |
| `preview-brief-original.png` | 单子简明账抽屉原地二级原文视图（高亮风险摘录与行号出处） | 「每条判断能点回原文、零双层叠抽屉」 |
| `preview-decision-desk.png` | 会话「决策研判」视图（真 BigInt 利润拆解桥 + 三条达线谈判路径，右栏自动收起） | 「算账不靠大模型猜、谈单底牌一目了然」 |
| `preview-audit-studio.png` | 后台「资料与规程」工作台（百分数 `%` 阈值 + 人机唯一编码 / 6+1 生意原型与规则卡片） | 「前台纯净跑单，后台零代码改规程」 |

## 四、待 Owner 拍板的 6 项核心决策

| # | 决策项 | 选项 | 推荐与影响 |
|---|---|---|---|
| 1 | **仓库许可与开源定位** | **A**：补齐仓根 MIT `LICENSE` 并同步调整两份包清单、`package-manifest.contract.test.ts` 与 `dist-readme.template`（仍严禁提交真实经营数据）<br>**B**：维持私有仓 `UNLICENSED` 无 `LICENSE`（仅重塑门面阅读体验，不声明开源许可） | 视仓库是否准备公开开源而定；若对外展示建议 **A**，否则选 **B** 并在首屏徽章诚实标 `Private` |
| 2 | **包名与对外分发口径** | **A**：保持 `@local/dsh-deals-butler` / `@local/dsh-deals-companion-template` 不变，安装段按真实可用的隔离 harness + 本地 `pnpm build:dist` TGZ 撰写<br>**B**：另立发布卡改公开 npm scope 与 `checks/rules/bundle.ts` 正则 | 推荐 **A**（零破坏性变更、不写未发布的空头安装命令） |
| 3 | **README 语言策略** | **A**：纯中文单语 `README.md`（不设 `README.en.md`）<br>**B**：`README.md`（中文）+ `README.en.md`（英文）<br>**C**：`README.md`（英文）+ `README.zh.md`（中文） | 推荐 **A**（中国 To B 老板产品定位明确，零双份同步漂移成本） |
| 4 | **品牌展名与英文口径** | **A**：中文去 `V0.1` 后缀统一「生意管家」，沿用现有蓝青简约账本母题；英文副标在 README/Hero 规范为 `Business Butler`，不改运行时 `locale/en.json`<br>**B**：同步把 `locale/en.json`、`src/client/locales.ts` 等处 `Business butler` 改为 `Business Butler`（并更新 `link-access-diagnostics.unit.test.ts`） | 推荐 **A**（最小改动面、零客户端测试扰动；或随 **B** 一次统一） |
| 5 | **视觉资产目录落点** | **A**：批准新增仓库顶层 `assets/` 并登记 `checks/rules/repo-layout.ts` 的 `ALLOWED_ROOT_DIRS` 与 `AGENTS.md`<br>**B**：放入现有 `docs/assets/`（免新增顶层目录、免改 `ALLOWED_ROOT_DIRS`） | 推荐 **A**（与 DSH 生态发行版惯例一致，不污染 `docs/` 文档分区；需 Owner 明确批准硬约束 12） |
| 6 | **配套包内 README 与元信息同步** | **A**：同步刷新 `packages/dsh-deals-butler/README.md`、`locale/{zh,en}.json` 简介与 `tools/build/dist-readme.template` 到 V9 口径（严格零改 `presets/deals.patch.yml`）<br>**B**：本轮仅改仓根 `README.md`，包内文档留待下次发版 | 推荐 **A**（防止仓根说 V9 眼前生意盘、插件管理器描述却还停留在 V0.1 三问首页） |
