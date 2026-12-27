---
status: 等人拍板
opened: 2026-12-28
---

# 推敲：对外发布级根部 README、品牌叙事升级与视觉门面重塑

> 立卡：2026-12-28 ｜ 状态：等人拍板 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：proposed — 待 Owner 拍板（若获批新增顶层 `assets/` 或调整私有/开源许可策略，落地时同步写/改 `notes/implemented/process/` Agent Note 并转为 `implemented — [...]`；否则落地后由文档/测试与门禁承载并在结案前确认 live 链接）

**问题与期望结果：** 当前仓根 [README.md](../../README.md) 停留在早期「生意管家 V0.1 · 阶段一已交付 · 三问首页」口径且偏重维护者启动便签，缺少 Hero Banner、真实界面实拍图与去内部代号的差异化表达，未能反映已经交付的 V6.1–V9 核心产品能力。期望基于五类 DSH 生态风格样板与本仓实码盘点，完成根部 README 与配套品牌门面的重塑，同时守住本仓现有门禁与私有/开源授权边界。
**当前情况：** 已完成外部五类 README 风格库提炼与本仓 7 项实码差距盘点（见下方研究链接），推荐「风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑」的门面方案，并沿用本仓已同源的蓝青简约账本图标母题派生明暗双态 Hero Banner；整理出 6 项需 Owner 拍板的核心决策（涉及许可、顶层目录硬约束 12、包名口径、语言策略、英文大小写与配套包文档同步范围）。
**未决问题：** 待 Owner 对下方「待用户拍板的决策项」逐项拍板并授权开工。
**下一步：** 用户确认 6 项决策后，将本卡转为 `待落地`（同步把支撑研究题翻为 `已定性`）并按 S1–S4 切片实施。

## 外部结果三要素

- **触发**：仓库已经完成 V6.1–V9 跨代演进，但根部 `README.md`、插件元数据与发布暂存说明仍停留在 V0.1 开发便签阶段，且零视觉展示资产，陌生访客难以在 30 秒内看懂产品价值与真实界面。
- **用户得到**：一份面向外部读者与评估者的根部 `README.md`（含明暗双态 Hero Banner、100% 合成数据脱敏实拍截图、6 维差异化对比表、工作流转图与 6+1 生意原型矩阵、去黑话亮点、隔离上手三路径、诚实已知边界与折叠源码开发指南），以及与拍板结果一致的许可/品牌/包内简介口径。
- **完成条件**：6 项决策落定 → 视觉资产脱敏压缩并通过逐张人工目检 → 根部 `README.md` 9 段骨架落地且通过 `checkPackagesReadmeParity` 与零死链校验 → 门禁对齐且 `pnpm check` 与真实面探针全绿 → 人类最终视觉走查通过并同变更归档本卡与研究题。

## 研究依据与候选风格库

| 入口 | 内容与作用 |
|---|---|
| [research/public-readme-and-brand-showcase/README.md](../research/public-readme-and-brand-showcase/README.md) | 活跃研究题名页、导读与调研边界 |
| [2026-12-28-dsh-readme-style-library-and-conventions.md](../research/public-readme-and-brand-showcase/2026-12-28-dsh-readme-style-library-and-conventions.md) | 五类 DSH 插件 README 风格横向对比（A–E）、生态 7 条共性底线与 5 分钟选型树 |
| [2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md](../research/public-readme-and-brand-showcase/2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md) | 本仓 7 项实码现状盘点、机械门禁清单、9 段门面蓝图、5 张实拍清单与 6 项决策详情 |

## 已知与未决

- **历史 Agent Notes 与否决边界核对**：
  - [插件交付自己的 harness](../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md) & [授权边界 Note](../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：主安装路径必须保持隔离 `DSH_HOME` / 专用 profile（不碰全局 `web` profile、默认不读 `~/.dsh`、启动只出 URL 不 `--open`）。
  - [数字由代码算](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)、[V0.1 只读边界](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) & [老板专属保存 Note](../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)：如实写明不承诺预测准确率，区分 AI 工具唯一写（`deals_snapshot` → `快照/`）与老板同源点击保存（`定制叠加/`）。
  - [V8.2 Note](../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) & [V9 Note](../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)：以「眼前生意盘 + 单锚点导航 + 单层原文抽屉 + 利润拆解桥」作为现行产品叙事正本。
  - [GLOSSARY.md](../../docs/GLOSSARY.md) & [triggers.md](../triggers.md)：术语严守「老板 / 客户 / 商机 / 在途 / 待核实」，不混用四套 `L`；无与本卡冲突的已触发项，门面须如实标明连接器 Phase B2、真双厂商 `behavior-eval` 与真人视觉签收尚未完成。
- **本仓既有机械门禁制约**：
  - [repo-layout.ts](../../checks/rules/repo-layout.ts) `ALLOWED_ROOT_DIRS` 与 [AGENTS.md](../../AGENTS.md) 硬约束 12（新增顶层 `assets/` 必经用户明确批准）；
  - [docs-and-links.ts](../../checks/rules/docs-and-links.ts) `checkPackagesReadmeParity`（根 README 必须提及 `packages/dsh-deals-butler` 与 `packages/dsh-deals-companion-template`）、`checkLinks`、`checkRoadmapPhase`；
  - [bundle.ts](../../checks/rules/bundle.ts)（`/^@local\/[a-z0-9-]+$/`、`icon.svg` ≤ 256 KiB 无脚本/外链、双语 `meta.title` 非空互异、绝不擅改 [presets/deals.patch.yml](../../packages/dsh-deals-butler/presets/deals.patch.yml)）；
  - [hygiene.ts](../../checks/rules/hygiene.ts)（禁提交非 `deals-workspace/` 表格、`runtime/` 与 `.tgz`）；
  - [package-manifest.contract.test.ts](../../tests/checks/package-manifest.contract.test.ts)（硬锁 `private: true` 与 `license: "UNLICENSED"`）；
  - [verification-current.ts](../../checks/rules/verification-current.ts)（`README.md` 纳入 `DIGEST_FILES`）。
- **本仓 7 项现状实查摘要**：① 叙事滞后于 V6.1–V9；② 主屏被维护者启动便签占据；③ 中文挂过时 `V0.1`、英文 `Business butler` 大小写不一，但 [icon.svg](../../packages/dsh-deals-butler/icon.svg) 与客户端 `FAVICON_SVG` / `BrandMark` **已同源为蓝青简约账本母题**（无需重画）；④ 零视觉资产但已有合成 `deals-workspace/` 与隔离 Chrome 探针底座；⑤ 核心护城河被内部代号掩埋；⑥ 存在 `UNLICENSED` / `@local/` 私有仓硬锁；⑦ 根 [README.md](../../README.md)、随包 [packages/dsh-deals-butler/README.md](../../packages/dsh-deals-butler/README.md) 与 [dist-readme.template](../../tools/build/dist-readme.template) 存在口径滞后。

## 待用户拍板的决策项

| # | 决策项 | 选项 | 推荐 | 涉及的授权触碰面 |
|---|---|---|---|---|
| 1 | 仓库许可定位 | **A**：补仓根 MIT `LICENSE` 并同步更新包清单、合同测试与 `dist-readme.template`；**B**：维持私有 `UNLICENSED` 无 `LICENSE` | 公开展示选 **A**；内部使用选 **B** | 公共行为 / 门禁合同（[package-manifest.contract.test.ts](../../tests/checks/package-manifest.contract.test.ts)） |
| 2 | 包名与分发口径 | **A**：保持 `@local/dsh-deals-butler` 不变，按真实可用的隔离 harness + 本地 `pnpm build:dist` TGZ 撰写；**B**：另立发布卡改公开包名 | **A**（零破坏变更、不写空头支票） | 若选 **B** 须改 [bundle.ts](../../checks/rules/bundle.ts) 与包导出 |
| 3 | README 语言策略 | **A**：纯中文单语 `README.md`；**B**：中文 `README.md` + `README.en.md`；**C**：英文 `README.md` + `README.zh.md` | **A**（零双份同步漂移） | 文档合同范围 |
| 4 | 品牌展名与英文口径 | **A**：中文去 `V0.1` 统一「生意管家」、英文副标仅在 README/Hero 规范为 `Business Butler`；**B**：同步修改 `locale/en.json`、`src/client/locales.ts` 等运行时字符串 | **A**（最小改动面）；或 **B** 一次统一 | 若选 **B** 涉及公共可见名称与断言更新 |
| 5 | 视觉资产落点 | **A**：批准新增顶层 `assets/` 并登记 `ALLOWED_ROOT_DIRS` 与 `AGENTS.md`；**B**：放 `docs/assets/` 免增顶层目录 | **A**（与发行版惯例一致） | [AGENTS.md](../../AGENTS.md) 硬约束 12（必须用户明确批准） |
| 6 | 配套包内文档同步 | **A**：同步刷新 [packages/dsh-deals-butler/README.md](../../packages/dsh-deals-butler/README.md)、`locale/{zh,en}.json` 简介与 [dist-readme.template](../../tools/build/dist-readme.template) 到 V9（零改 preset）；**B**：本轮仅改仓根 `README.md` | **A**（防跨文档口径漂移） | [AUTHORIZATION.md](../../docs/operations/AUTHORIZATION.md) 公共可见元数据 |

## 方案与取舍

### 1. 风格选型：风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑

单选风格 B 会压扁完整桌面工作台，单选风格 D 会削弱金额/风控场景可信度，单选风格 E 会藏起 V8.2/V9 视觉投入。推荐以 **风格 A** 搭产品门面骨架（明暗双态 Hero + 全景实拍 + 源码开发折叠后置），以 **风格 C** 铸就专业说服力（6 维对比表 + 流转 Mermaid 图 + 诚实已知边界），以 **风格 B** 补齐安装防坑（DSH/Node 门槛前置 + 隔离启动/TGZ/终端演示三路径 + 重启与硬刷新提醒）。

### 2. 品牌与视觉母题统一

保留本仓已同源的蓝青简约账本图标（[icon.svg](../../packages/dsh-deals-butler/icon.svg)：`#2563EB`/`#1D4ED8` + `#0F766E`，`36×36`、6 行），不重造第二套 Logo；基于同一视觉母题派生明暗双态宽幅 SVG Hero Banner，并从 100% 合成演示工作区 `deals-workspace/生意管家/` 采出 5 张核心场景实拍图（`preview-board-light.png` / `preview-board-dark.png`、`preview-brief-original.png`、`preview-decision-desk.png`、`preview-audit-studio.png`，目标单图 `≤ 300 KiB`、硬限 `< 1 MiB`）。

### 3. 根部 `README.md` 9 段架构与三份文档分工

- **仓根 `README.md` 9 段**：居中 Hero 首屏 → 界面预览（明暗全景 + 场景实拍）→ 为什么是它（6 维对比表）→ 怎么工作（流转图 + 6+1 生意原型矩阵）→ 核心体验亮点（4 块去代号）→ 快速开始与上手（三路径 + 试 3 句话）→ 30 秒声明式定制 & Layer 2 伴生模板 → 安全、隐私与已知边界 → `<details>` 折叠源码开发 + 文档地图 + 致谢与许可。
- **三份文档分工**：仓根 `README.md` 负责品牌门面与评估转化；随包 [packages/dsh-deals-butler/README.md](../../packages/dsh-deals-butler/README.md) 负责装包/边界/排障契约；[dist-readme.template](../../tools/build/dist-readme.template) 负责 `pnpm build:dist` 生成带 SHA256 的暂存发布手册。

### 4. 计划切片（获批后执行）

| 片 | 目标 | 预计触及面 |
|---|---|---|
| S1 | 许可 / 视觉目录登记 / 品牌与元数据基座 | 按拍板结果更新 `ALLOWED_ROOT_DIRS` 与 `AGENTS.md`（若选 `assets/`）、`LICENSE` 与包清单/测试（若选 MIT）、`locale/{zh,en}.json` 与 `dist-readme.template`（若选同步） |
| S2 | 视觉资产产出与真机截图目检 | 派生明暗双态 `hero-*.svg`，从隔离 `runtime/harness-home/` + headless Chrome 采出 5 张合成演示实拍 PNG（压缩 `≤ 300 KiB`），逐张 `read_file` 目检无裁切/遮挡/token 泄漏 |
| S3 | 重写根部 `README.md`（及可选包内 README 同步） | 落地 9 段骨架，守住 `checkPackagesReadmeParity`、零死链与 `GLOSSARY.md` 术语口径，严格零改 `presets/deals.patch.yml` |
| S4 | 门禁验证、反例走查与指纹刷新 | 实跑 `pnpm check`、`pnpm probe:page` / `pnpm probe:dist`（或 `pnpm check:full`）并更新 `current-verification.json`，补齐证据后交人类终审并归档 |

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 落地须守 `checkPackagesReadmeParity`（同时提及主包与伴生模板）、`bundle.ts` 包名/图标安全正则，以及 Owner 拍板后的 `package-manifest.contract.test.ts` 许可断言 |
| 状态 | 明暗双态 `<picture>` 资源与 `preview-board-light/dark.png` 需在亮/暗两种底色下均清晰可见、无透明底隐身；README 徽章与 `current-dsh.json`、`package.json` 版本一致 |
| 边界 | 视觉资产单文件硬限 `< 1 MiB`（目标 `≤ 300 KiB`），不含未压缩大动图；所有图片与正文零真实经营数据、零一次性登录 token、零本机私路 |
| 多出口 | 仓根 `README.md`、随包 `packages/dsh-deals-butler/README.md`、`locale/{zh,en}.json` 与 `tools/build/dist-readme.template` 四出口口径统一，不出现「仓根讲 V9、插件页讲 V0.1」撕裂 |
| 信任边界 | 严禁擅改 `presets/deals.patch.yml`；严禁未获授权就新增顶层 `assets/` 或将 `UNLICENSED` 改为 `MIT`；安装指引严禁诱导装进全局 `web` profile |
| 漂移 | `README.md` 纳入 `verification-current.ts` `DIGEST_FILES`，落地须复跑门禁并同步刷新 `current-verification.json`；未来 UI 大改需重拍对应截图防陈旧 |

## 真实面

- **当前阶段（推敲待拍板）**：未验证 — 尚未实施与出图。
- **获批落地时必跑真实面**：
  - 隔离 `runtime/harness-home/` + headless Chrome：启动合成演示工作区 `deals-workspace/生意管家/`，采集 5 张实拍 PNG 并经 `read_file` 人工视觉目检；
  - `pnpm probe:page`：验证隔离实例首屏挂载与无 console/API 错误；
  - `pnpm probe:dist`（或 `pnpm check:full`）：验证 TGZ 打包内容与 `dist-readme.template` 渲染；
  - `pnpm check`：验证 `typecheck`、`test`、`verify` 与 `gate-negative` 全绿。
- **落地后仍可能未验证面**：GitHub 真实远端渲染（暗/亮主题实际切换效果）、公开发布平台/插件市场索引渲染、以及真人最终视觉与文案审美走查。

## 验收标准

1. **品牌与图标母题一致**：根部 `README.md`、明暗双态 Hero Banner 与 [icon.svg](../../packages/dsh-deals-butler/icon.svg) / 客户端 `BrandMark` 均统一为「生意管家」与蓝青简约账本母题；英文展示口径严格按决策 #4 执行，无两套图标打架。
2. **根部 `README.md` 9 段骨架完备且守门禁**：完整落地 Hero、预览、6 维对比表、流转图与 6+1 矩阵、4 块亮点、三路径安装上手、定制与伴生扩展、安全与诚实边界、`<details>` 折叠开发与文档地图；通过 `checkPackagesReadmeParity` 与全仓 `checkLinks`（零死链、零未发布空头安装命令）。
3. **视觉资产达标且零敏感泄漏**：明暗 Hero SVG 与 5 张合成演示实拍 PNG 单文件全部 `< 1 MiB`（目标 `≤ 300 KiB`），经 `read_file` 逐张人工目检无文字裁切、无重叠遮挡、无暗色隐身、无真实经营数据、无登录 token 或测试脏串。
4. **授权与许可门禁对齐**：严格按决策 #1（许可）与决策 #5（`assets/` 或 `docs/assets/`）落地；若新增顶层 `assets/`，已同步登记 `ALLOWED_ROOT_DIRS` 与 [AGENTS.md](../../AGENTS.md)；若调整 `UNLICENSED` → `MIT`，已同步更新包清单、`package-manifest.contract.test.ts` 与 `dist-readme.template`。
5. **配套口径一致且零越界**：按决策 #6 同步刷新（或明确豁免）包内 README 与 locale 简介，且**严格零改** [presets/deals.patch.yml](../../packages/dsh-deals-butler/presets/deals.patch.yml) 与全局 `~/.dsh`；符合 `GLOSSARY.md` 术语口径。
6. **门禁与真实面全绿**：`pnpm check` 与对应探针（`pnpm probe:page`、`pnpm probe:dist` 或 `pnpm check:full`）退出码为 `0`，[current-verification.json](../../docs/verification/current-verification.json) 指纹与实际源码一致。

## 落地记录

（尚未开工：等待 Owner 对「待用户拍板的决策项」#1–#6 拍板并授权后，翻转状态为 `待落地` 并按 S1–S4 执行。）

## 反例走查

（待实施完成后由非实现者核对：死链/错锚点、暗色主题下 Logo 与主图清晰度、合成数据与 token 脱敏、跨文档口径一致性、以及 `presets/deals.patch.yml` 零改动与包内导出完整度。）

## 关闭条件

- Owner 对 6 项决策完成拍板并授权实施；
- S1–S4 落地，全部 6 条验收标准达成且 `pnpm check` 与真实面探针全绿；
- 人类维护者完成视觉与文案最终走查；
- 补齐 `json issue-evidence`、`审查：` 行、`去向：` live Markdown link，置 `可关闭：是` 与 `status: 已结`，同变更归档本卡至 `_backlog/_archived/settled_issues/` 并随迁支撑研究目录 [public-readme-and-brand-showcase](../research/public-readme-and-brand-showcase/README.md) 至 `_backlog/_archived/research/`。
