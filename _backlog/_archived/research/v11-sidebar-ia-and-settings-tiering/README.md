---
status: 已定性
opened: 2026-12-30
---

# V11 侧栏空间释放与分层设置架构：化解蓝框拥挤、用活红框左栏、厘清「常用 / 业务调教 / 高级设置」

> 状态：已定性 ｜ 问题：V10 把业务设置收口进左栏「管家设置」后，实机截图暴露出蓝框顶栏与 3 层嵌套 Tab 过挤、5 张未安装灰卡片反客为主压住老板高频必看的「已读资料与账本状态」，而左侧红框 `sidebar.panellist` 只放了 2 项严重闲置。如何在 DSH `0.3.0-rc.4` 原生侧栏契约内重新编排「常用 / 业务调教 / 低频接入与高级运维」三层信息架构？ ｜ 消费者：[V11 落地 issue](../../settled_issues/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md) ｜ 产出的卡：[2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md](../../settled_issues/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md) ｜ 结论：用户拍板方案 A 精修版（左栏 4 项分层直达：`眼前生意`/`资料账本`/`生意规矩`/`接入与高级`，去蓝框一级 Tab、已读账本居首、未安装办公软件默认折叠）+ Minke 品牌及双形态小须鲸 LOGO，已由 [V11 实施卡](../../settled_issues/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md) 与 [V11 架构 Note](../../../../notes/implemented/architecture/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md) 落地归档 ｜ 归档：2026-12-30

一句话总判断：**蓝框之所以挤且难梳理，不是样式间距问题，而是把三种使用频率与心智完全不同的工作——「高频查底数（资料账本）」「中频调教脾气（生意规矩）」「极低频系统接入与 IT 运维（办公连接器 / MCP / 映射 / 防火墙）」——硬塞进了同一个单入口与三层套娃 Tab 里，同时又把左栏红框的黄金导航位闲置了。**

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| **直接动手点选对比 3 套新方案 + V10 现状（离线 HTML 原型）** | [prototype/v11-ux-prototype.html](prototype/v11-ux-prototype.html) · [体验说明](prototype/README.md) |
| **第一性原理诊断：蓝框为什么挤、哪里频率倒挂** | [§一 截图实证诊断：三处结构性病灶](2026-12-30-v11-sidebar-ia-and-settings-tiering.md#一截图实证诊断蓝框为什么挤信息为什么不好梳理) |
| **全量内容盘点：每块到底属于「常用 / 设置 / 高级调教」哪一层** | [§二 内容分层盘点与频率矩阵](2026-12-30-v11-sidebar-ia-and-settings-tiering.md#二全量功能分层盘点常用--业务调教--低频接入与高级运维) |
| **DSH `0.3.0-rc.4` 侧栏实码核实（红框与底栏原生能力边界）** | [§三 DSH 原生侧栏实码边界](2026-12-30-v11-sidebar-ia-and-settings-tiering.md#三dsh-030-rc4-原生侧栏实码边界红框与底栏能做什么不能做什么) |
| **3 套完整编排方案横评（A 主推 / B 上下分层 / C 页内分组目录）** | [§四 三套新 UI 架构方案深度横评](2026-12-30-v11-sidebar-ia-and-settings-tiering.md#四三套新-ui-架构方案深度横评) |
| **无论选哪套都必须落地的 4 项页内编排升级** | [§五 横切必赢升级：治好信息难梳理](2026-12-30-v11-sidebar-ia-and-settings-tiering.md#五横切必赢升级无论选-abc-哪套都要改的-4-处页面编排) |
| **爆炸半径、不变量约束与待拍板决策** | [§六 爆炸半径、不变量与待拍板决策](2026-12-30-v11-sidebar-ia-and-settings-tiering.md#六爆炸半径不变量敲打与待拍板决策) |

## 材料

| 文件 / 资产 | 作用 | 日期 |
|---|---|---|
| [2026-12-30-v11-sidebar-ia-and-settings-tiering.md](2026-12-30-v11-sidebar-ia-and-settings-tiering.md) | 截图根因诊断、全量模块频率分层、DSH 侧栏源码实证、A/B/C 三套编排方案细则与优劣权衡、页内信息重组方案及爆炸半径评估 | 2026-12-30 |
| [prototype/v11-ux-prototype.html](prototype/v11-ux-prototype.html) | V11 单文件离线可交互 HTML 原型（零外链、严格 CSP、直连 `deals-workspace/生意管家/` 真快照与 `quote-core.ts` BigInt 算账，支持 **方案 A / 方案 B / 方案 C / V10 现状** 一键切换、本机/混合告警态切换、展开/56px 窄轨切换与暗/亮主题切换） | 2026-12-30 |
| [prototype/README.md](prototype/README.md) · [prototype/build.ts](prototype/build.ts) | 原型交互走查指南与单文件构建脚本 | 2026-12-30 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · `prototype/screenshots/` | headless Chrome CDP 自动化断言脚本（`1440×900` / `1200×800` / `390×844`、0 异常、0 外链、0 横向溢出）与多视角视觉复核截图目录（PNG 保持本地不入库） | 2026-12-30 |

## 调研边界

- **本轮范围**：仅产出 `_backlog/research/` 调研分析、单文件离线可交互原型与 headless Chrome CDP 校验截图，**零修改** `packages/`、`tools/`、`tests/`、`probes/`、`presets/` 生产代码。
- **验证面**：基于本仓现行客户端源码（`config-hub-view.ts`、`connector-intake-view.ts`、`customization-view.ts`、`archetype-hub-view.ts`、`config-bay-view.ts`、`cockpit-dock.ts`）与本机安装的 `@deepseek-ai/dsh@0.3.0-rc.4`（`dsh-client-ui-sidebar`）实码核实；原型经 CDP 自动化断言与截图目视审阅。
- **未验证**：用户最终偏好的主架构方案（A / B / C）及条目命名拍板；待拍板 promote 成 issue 后，再进入生产代码落地与 20+ 关联测试/探针同步。
