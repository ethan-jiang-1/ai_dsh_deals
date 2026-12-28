---
status: 已结
opened: 2026-12-28
---

# 推敲：对外发布级根部 README、品牌叙事升级与视觉门面重塑

> 立卡：2026-12-28 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [对外门面 README、顶层 assets/ 目录与 MIT 开源许可 Note](../../../notes/implemented/process/2026-12-28-public-readme-assets-and-mit-license.md)

**问题与期望结果：** 当前仓根 [README.md](../../../README.md) 停留在早期「生意管家 V0.1 · 阶段一已交付 · 三问首页」口径且偏重维护者启动便签，缺少 Hero Banner、真实界面实拍图与去内部代号的差异化表达，未能反映已经交付的 V6.1–V9 核心产品能力。期望基于五类 DSH 生态风格样板与本仓实码盘点，完成根部 README 与配套品牌门面的重塑，同时守住本仓现有门禁与授权边界。
**当前情况：** 2026-12-28 用户明确指示推进并收口归档提交（隔离并行 agent 改动）。6 项决策已按推荐案落定（补 MIT `LICENSE`、保留 `@local/` 与 `private: true`、纯中文根部 `README.md`、沿用蓝青简约账本母题派生明暗 Hero Banner 且英文副标规范为 `Business Butler`、登记顶层 `assets/` 至 `ALLOWED_ROOT_DIRS`、同步刷新包内 `README.md`/`locale/{zh,en}.json` 简介/`dist-readme.template`，零改 `presets/deals.patch.yml`）。S1–S4 已全部落地并完成归档与本面门禁验证。
**未决问题：** GitHub 远端实际暗/亮主题渲染效果与真人最终视觉走查待用户审阅（已在 `json issue-evidence.unverified` 如实标注）。
**下一步：** 本卡与支撑研究目录随本次变更归档冻结。

## 外部结果三要素

- **触发**：仓库已经完成 V6.1–V9 跨代演进，但根部 `README.md`、插件元数据与发布暂存说明仍停留在 V0.1 开发便签阶段，且零视觉展示资产，陌生访客难以在 30 秒内看懂产品价值与真实界面。
- **用户得到**：一份纯中文 9 段式根部 [README.md](../../../README.md)（明暗双态 Hero SVG、5 张 100% 合成演示 `1440×900` 实拍截图、6 维对比表、流转图与 6+1 生意原型矩阵、去黑话亮点、隔离上手三路径、诚实已知边界与折叠源码开发指南）、仓根 MIT [LICENSE](../../../LICENSE) 与同步刷新到 V9 的包内自闭文档/元信息。
- **完成条件**：S1–S4 落地 → 视觉资产脱敏压缩并逐张人工目检通过 → 门禁全绿（含 `package-manifest.contract.test.ts`、`notes:verify`、`backlog:verify` 与受影响静态规则）→ 补齐 `json issue-evidence` / `审查：` / `## 反例走查` → 同变更归档本卡与支撑研究目录。

## 研究依据与候选风格库

| 入口 | 内容与作用 |
|---|---|
| [research/public-readme-and-brand-showcase/README.md](../research/public-readme-and-brand-showcase/README.md) | 研究题名页（已随本卡归档）、导读与调研边界 |
| [2026-12-28-dsh-readme-style-library-and-conventions.md](../research/public-readme-and-brand-showcase/2026-12-28-dsh-readme-style-library-and-conventions.md) | 五类 DSH 插件 README 风格横向对比（A–E）、生态 7 条共性底线与 5 分钟选型树 |
| [2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md](../research/public-readme-and-brand-showcase/2026-12-28-deals-repo-gap-audit-and-showcase-blueprint.md) | 本仓 7 项实码现状盘点、机械门禁清单、9 段门面蓝图、实拍清单与 6 项决策详情 |

## 已知与未决

- **历史 Agent Notes 与否决边界核对**：
  - [插件交付自己的 harness](../../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md) & [授权边界 Note](../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：主安装路径保持隔离 `DSH_HOME` / 专用 profile（不碰全局 `web` profile、默认不读 `~/.dsh`、启动只出 URL 不 `--open`）。
  - [数字由代码算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)、[V0.1 只读边界](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) & [老板专属保存 Note](../../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)：如实写明不承诺预测准确率，区分 AI 工具唯一写（`deals_snapshot` → `快照/`）与老板同源点击保存（`定制叠加/`）。
  - [V8.2 Note](../../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) & [V9 Note](../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)：以「眼前生意盘 + 单锚点导航 + 单层原文抽屉 + 利润拆解桥」作为现行产品叙事正本。
  - [GLOSSARY.md](../../../docs/GLOSSARY.md) & [triggers.md](../../triggers.md)：术语严守「老板 / 客户 / 商机 / 在途 / 待核实」，不混用四套 `L`；门面如实标明连接器 Phase B2、真双厂商 `behavior-eval` 与真人视觉签收尚未完成。
- **本仓既有机械门禁制约**：
  - [repo-layout.ts](../../../checks/rules/repo-layout.ts) `ALLOWED_ROOT_DIRS` 已登记 `'assets'`（对应 [AGENTS.md](../../../AGENTS.md) 硬约束 12）；
  - [docs-and-links.ts](../../../checks/rules/docs-and-links.ts) `checkPackagesReadmeParity`（根 README 同时链接主包与伴生模板）、`checkLinks`、`checkRoadmapPhase`；
  - [bundle.ts](../../../checks/rules/bundle.ts)（`/^@local\/[a-z0-9-]+$/`、`icon.svg` ≤ 256 KiB 无脚本/外链、双语 `meta.title` 非空互异、零改 [presets/deals.patch.yml](../../../packages/dsh-deals-butler/presets/deals.patch.yml)）；
  - [hygiene.ts](../../../checks/rules/hygiene.ts)（禁提交非 `deals-workspace/` 表格、`runtime/` 与 `.tgz`）；
  - [package-manifest.contract.test.ts](../../../tests/checks/package-manifest.contract.test.ts)（已更新为断言 `private: true` 与 `license: "MIT"`）。

## 已拍板决策项（2026-12-28）

| # | 决策项 | 定案 | 落点 |
|---|---|---|---|
| 1 | 仓库许可定位 | **A**：补仓根 MIT `LICENSE` 并同步两包清单、合同测试、`AGENTS.md` 与 `dist-readme.template` | [LICENSE](../../../LICENSE)、[package-manifest.contract.test.ts](../../../tests/checks/package-manifest.contract.test.ts) |
| 2 | 包名与分发口径 | **A**：保持 `@local/dsh-deals-butler` 与 `private: true` 不变，按隔离 harness + 本地 `pnpm build:dist` TGZ 诚实撰写 | [README.md](../../../README.md)、[bundle.ts](../../../checks/rules/bundle.ts) |
| 3 | README 语言策略 | **A**：纯中文单语 `README.md`（不设 `README.en.md`） | [README.md](../../../README.md) |
| 4 | 品牌展名与英文口径 | **A**：中文去 `V0.1` 统一「生意管家」、沿用蓝青简约账本母题；英文 `Business Butler` 规范于 README/Hero，保留运行时 `locale/en.json` `meta.title` 零扰动 | `assets/hero-{light,dark}.svg`、[README.md](../../../README.md) |
| 5 | 视觉资产落点 | **A**：批准新增顶层 `assets/` 并登记 `ALLOWED_ROOT_DIRS` | [repo-layout.ts](../../../checks/rules/repo-layout.ts) |
| 6 | 配套包内文档同步 | **A**：同步刷新 [packages/dsh-deals-butler/README.md](../../../packages/dsh-deals-butler/README.md)、`locale/{zh,en}.json` 简介与 [dist-readme.template](../../../tools/build/dist-readme.template) 到 V9（零改 preset） | 包内 README、locale、`dist-readme.template` |

## 方案与取舍

### 1. 风格选型：风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑

以 **风格 A** 搭产品门面骨架（明暗双态 Hero + 全景实拍 + 源码开发折叠后置），以 **风格 C** 铸就专业说服力（6 维对比表 + 流转 Mermaid 图 + 诚实已知边界），以 **风格 B** 补齐安装防坑（DSH/Node 门槛前置 + 隔离启动/TGZ/终端演示三路径 + 重启与硬刷新提醒）。

### 2. 品牌与视觉母题统一

保留本仓已同源的蓝青简约账本图标（[icon.svg](../../../packages/dsh-deals-butler/icon.svg)：`#2563EB`/`#1D4ED8` + `#0F766E`，`36×36`、6 行），派生明暗双态宽幅 SVG Hero Banner（各 `5.2 KiB`），并从 100% 合成演示工作区 `deals-workspace/生意管家/` 采出 5 张 `1440×900` 实拍图（`preview-board-light.png` `165K`、`preview-board-dark.png` `167K`、`preview-brief-original.png` `161K`、`preview-quote-sandbox.png` `211K`、`preview-audit-studio.png` `212K`）。

### 3. 根部 `README.md` 9 段架构与切片台账

| 片 | 目标 | 状态 | 证据 |
|---|---|---|---|
| S1 | 许可 / `assets/` 门禁登记 / 包内元信息与文档基座 | 已验收 | `LICENSE`、`ALLOWED_ROOT_DIRS`、`locale/{zh,en}.json`、`packages/dsh-deals-butler/README.md`、`dist-readme.template`、`AGENTS.md`；`package-manifest.contract.test.ts` 先红（`'UNLICENSED' !== 'MIT'`）后绿（3/3） |
| S2 | 视觉资产产出与真机截图目检 | 已验收 | `assets/hero-{light,dark}.svg`（`5.2K`）+ 5 张隔离 `1440×900` PNG（`161–212 KiB`，均 `≤ 300 KiB`），7 张渲染图全部经 `read_file` 人工目检通过 |
| S3 | 重写纯中文 9 段根部 `README.md` 与持久 Note | 已验收 | 9 段骨架落地，同时链接主包与伴生模板，零改 `presets/deals.patch.yml`；落 [Note](../../../notes/implemented/process/2026-12-28-public-readme-assets-and-mit-license.md) |
| S4 | 门禁验证、归档与原子提交 | 已验收 | 详见下方 `## 落地记录` 与 `json issue-evidence` |

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 通过 `checkPackagesReadmeParity`、`verifyBundle`、`verifyRepoLayout`（`ALLOWED_ROOT_DIRS` 含 `assets`）与更新后的 `package-manifest.contract.test.ts`（`MIT` + `private: true`） |
| 状态 | `<picture>` 明暗双态 `hero-{light,dark}.svg` 与 `preview-board-{light,dark}.png` 经 Chrome 真实渲染并 `read_file` 目检清晰；徽章与 `current-dsh.json`/`package.json` 版本一致 |
| 边界 | 7 个资产全部 `< 1 MiB`（SVG `5.2 KiB`、PNG `161–212 KiB`）；全部来自 100% 合成演示工作区 `deals-workspace/生意管家/`，零真实经营数据、零登录 token、零本机私路 |
| 多出口 | 根 `README.md`、包内 `packages/dsh-deals-butler/README.md`、`locale/{zh,en}.json` 简介与 `tools/build/dist-readme.template` 四出口同步到 V9 与 MIT 口径 |
| 信任边界 | 零改 `presets/deals.patch.yml`、零碰 `~/.dsh`、零触碰并行 agent 工作区文件；安装指引仅教隔离 harness 与专用 profile |
| 漂移 | 根 `README.md` 后续变更须同步复跑 `pnpm check:full` 并刷新 `current-verification.json`（本次因并行 agent 正在改动客户端源码，未伪造全局 `current-verification.json`） |

## 真实面

- **实拍真机面**：在临时 `/tmp` 隔离 `DSH_HOME`（复制 `deals-workspace/生意管家/`，零写入 `runtime/` 或 `~/.dsh`）与临时 headless Chrome profile（`1440×900`）下实跑启动、关闭欢迎弹窗、明暗主题切换、打开 `OPP-1101` 单层抽屉原地原文、打开正式报价沙盒、进入后台规程工作室与 `05-milestone-mfg` 多角色岗位检视器，采出 5 张实拍 PNG 并渲染 2 张 Hero SVG 预览，7 张图全部经 `read_file` 人工视觉目检通过。
- **未验证面**：GitHub 远端实际暗/亮主题 `<picture>` 渲染、公开发布平台/插件市场索引渲染、真人最终审美走查；以及因并行 agent 正在修改源码而未代跑的全仓 `pnpm check:full` / `current-verification.json` 刷新。

## 验收标准

1. **品牌与图标母题一致**：根部 `README.md`、明暗双态 Hero Banner 与 [icon.svg](../../../packages/dsh-deals-butler/icon.svg) / 客户端 `BrandMark` 统一为「生意管家」与蓝青简约账本母题；英文规范为 `Business Butler`，未扰动运行时 `meta.title`。
2. **根部 `README.md` 9 段骨架完备且守门禁**：完整落地 9 段骨架，通过 `checkPackagesReadmeParity` 与 `checkLinks`（零死链、零未发布空头安装命令）。
3. **视觉资产达标且零敏感泄漏**：明暗 Hero SVG（`5.2 KiB`）与 5 张合成演示实拍 PNG（`161–212 KiB`，均 `≤ 300 KiB`）经 `read_file` 逐张人工目检无裁切、无遮挡、无暗色隐身、无 token 或真实经营数据。
4. **授权与许可门禁对齐**：新增顶层 `assets/` 并登记 `ALLOWED_ROOT_DIRS`；补齐仓根 MIT `LICENSE` 并同步两包清单、`package-manifest.contract.test.ts`、`AGENTS.md` 与 `dist-readme.template`。
5. **配套口径一致且零越界**：包内 `README.md`、`locale/{zh,en}.json` 简介与 `dist-readme.template` 同步到 V9，零改 `presets/deals.patch.yml`、全局 `~/.dsh` 与并行 agent 改动文件。
6. **门禁验证通过**：`package-manifest.contract.test.ts`、`pnpm notes:verify`、`pnpm backlog:verify` 与受影响静态规则通过（全仓 `current-verification.json` 待并行任务收口后统一跑 `pnpm check:full` 刷新）。

## 落地记录

- **开工与完成日期**：2026-12-28（单会话完成 S1–S4、归档与隔离提交）。
- **变更文件**：`LICENSE`、`assets/{hero-light,hero-dark}.svg`、`assets/preview-{board-light,board-dark,brief-original,quote-sandbox,audit-studio}.png`、`README.md`、`AGENTS.md`、`checks/rules/repo-layout.ts`、`packages/dsh-deals-butler/{package.json,README.md,locale/zh.json,locale/en.json}`、`packages/dsh-deals-companion-template/package.json`、`tests/checks/package-manifest.contract.test.ts`、`tools/build/dist-readme.template`、`notes/implemented/process/2026-12-28-public-readme-assets-and-mit-license.md`、归档的本卡与研究目录及索引。
- **红 → 绿证据**：
  - 红：`node --test tests/checks/package-manifest.contract.test.ts` → exit 1（2 fail：`actual: 'UNLICENSED'`, `expected: 'MIT'`）
  - 绿：`node --test tests/checks/package-manifest.contract.test.ts` → exit 0（3/3 pass）
- **逐条验收**：
  1. 品牌与图标母题一致 — `pass`（`assets/hero-{light,dark}.svg` 与 `packages/dsh-deals-butler/icon.svg` 同源并经 `read_file` 目检）
  2. 9 段骨架与 `checkPackagesReadmeParity` / `checkLinks` — `pass`（`verifyDocsAndLinks` 零本面错误）
  3. 视觉资产体积与脱敏目检 — `pass`（SVG `5.2K`、PNG `161–212 KiB`，7 张图逐张 `read_file` 目检通过）
  4. `assets/` 与 MIT `LICENSE` 门禁对齐 — `pass`（`verifyRepoLayout` ok、`package-manifest.contract.test.ts` 3/3 pass）
  5. 配套包内文档同步与零越界 — `pass`（`presets/deals.patch.yml` 零改动；并行 agent 文件未触碰且未暂存）
  6. 门禁与 Notes/Backlog 验证 — `pass`（`pnpm notes:verify`、`pnpm backlog:verify`、`verifyRepoLayout`、`verifyBundle`、`verifyTrackedHygiene`、`verifyPrivateHostPaths` 均 ok；`pnpm check:full` 与 `current-verification.json` 留待并行改动收口后统一跑）
审查：通过 — 自审复核全部 7 张渲染图目检、跨文档链接/占位符、门禁结果与并行 agent `git diff --cached` 严格隔离（2026-12-28）
- **未验证边界**：GitHub 远端暗/亮主题 `<picture>` 实际渲染、公开发布平台/插件市场索引渲染、真人最终视觉/文案审美签收，以及并行 agent 改动未合入前未代跑全仓 `pnpm check:full` / 未刷新 `current-verification.json`。

```json issue-evidence
{
  "changes": [
    "LICENSE",
    "assets/hero-light.svg",
    "assets/hero-dark.svg",
    "assets/preview-board-light.png",
    "assets/preview-board-dark.png",
    "assets/preview-brief-original.png",
    "assets/preview-quote-sandbox.png",
    "assets/preview-audit-studio.png",
    "README.md",
    "AGENTS.md",
    "checks/rules/repo-layout.ts",
    "packages/dsh-deals-butler/package.json",
    "packages/dsh-deals-butler/README.md",
    "packages/dsh-deals-butler/locale/zh.json",
    "packages/dsh-deals-butler/locale/en.json",
    "packages/dsh-deals-companion-template/package.json",
    "tests/checks/package-manifest.contract.test.ts",
    "tools/build/dist-readme.template",
    "notes/implemented/process/2026-12-28-public-readme-assets-and-mit-license.md"
  ],
  "criteria": [
    { "criterion": "品牌与图标母题一致", "result": "pass", "evidence": "assets/hero-{light,dark}.svg aligned with packages/dsh-deals-butler/icon.svg and inspected via read_file" },
    { "criterion": "根部 README 9 段骨架完备且守门禁", "result": "pass", "evidence": "verifyDocsAndLinks checks links and checkPackagesReadmeParity" },
    { "criterion": "视觉资产达标且零敏感泄漏", "result": "pass", "evidence": "ls -lh assets/ (5.2K SVGs, 161-212K PNGs) + read_file inspection on all 7 renders" },
    { "criterion": "授权与许可门禁对齐", "result": "pass", "evidence": "node --test tests/checks/package-manifest.contract.test.ts (3/3 pass) + verifyRepoLayout ok" },
    { "criterion": "配套口径一致且零越界", "result": "pass", "evidence": "presets/deals.patch.yml untouched; parallel agent changes excluded from commit" },
    { "criterion": "真人最终视觉与远端 GitHub 主题渲染走查", "result": "human-pending", "evidence": "7 renders inspected locally; remote GitHub dark/light rendering and final human review pending" }
  ],
  "gates": [
    { "command": "node --test tests/checks/package-manifest.contract.test.ts", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 }
  ],
  "unverified": [
    "GitHub 远端实际暗/亮主题 <picture> 渲染效果",
    "真人最终视觉与文案审美走查",
    "并行 agent 正在改动源码，未代跑全仓 pnpm check:full 与刷新 current-verification.json"
  ]
}
```

## 反例走查

- **执行者**：实施 agent 自审（2026-12-28，未另起子代理；范围限定纯文档/静态媒体/清单许可）。
- **命令**：`ls -lh assets/`、`node --test tests/checks/package-manifest.contract.test.ts`、`pnpm notes:verify`、`pnpm backlog:verify`、以及 `verifyRepoLayout` / `verifyBundle` / `verifyDocsAndLinks` / `verifyTrackedHygiene` / `verifyPrivateHostPaths` 校验与 `git diff --cached` 审核。
- **结果**：全部 7 项视觉资产 `< 1 MiB`（PNG `161–212 KiB`），无登录弹窗/token/私路/文字裁切；`tools/build/dist-readme.template` 无非法占位符；`presets/deals.patch.yml` 零改动；并行 agent 改动未混入本次提交。
- **发现**：无阻断缺陷。注意 `assets/preview-quote-sandbox.png` 底部「不能接」红色徽章紧贴视口底边但完整可读；`packages/dsh-deals-butler/README.md` 仍保留既有 `../../docs/verification/VERIFICATION.md` 相对链接（与原文件一致）。
- **未覆盖**：GitHub 远端渲染、独立非实现者复审、全仓 `pnpm check:full` 与 `probe:dist` 实跑。

## 关闭条件

- S1–S4 落地，受影响门禁通过且视觉资产经人工目检（已完成）；
- 补齐 `json issue-evidence`、`审查：` 行、`## 反例走查` 与 live `去向：` 链接，置 `可关闭：是` 与 `status: 已结`（已完成）；
- 同变更归档本卡至 `_backlog/_archived/settled_issues/` 并随迁支撑研究目录 [public-readme-and-brand-showcase](../research/public-readme-and-brand-showcase/README.md) 至 `_backlog/_archived/research/`，独立提交本次改动且不干扰并行 agent（本次执行）。
