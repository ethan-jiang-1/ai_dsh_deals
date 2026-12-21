---
status: 已定性
opened: 2026-12-20
---

# 专属外壳去噪与四区协同老板指挥舱：红框除终端、两处绿框激活与极致 UI/UX 研究

> 状态：已定性 ｜ 问题：围绕用户 2026-12-20 实机截图圈选的红框（右侧栏「新建终端」）与两处绿框（左上「+ 新会话」、左下「... 更多」底栏），结合 `@deepseek-ai/dsh@0.3.0-rc.4` 真实源码与老板决策心流，如何在严格遵守 DSH 官方 slot 边界与 V0.1 只读红线的前提下，去掉开发态外壳噪音、激活两处黄金位置，并把整屏升级为极致体验的「四区协同老板指挥舱」？ ｜ 消费者：历史消费者 [Issue 01](../../settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) 与 [Issue 02 Layer A](../../settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) 均已于 2026-12-21 落地归档；视觉演进已转入 [V5 研究](../../../research/v5-decision-desk-and-workbench-elevation/README.md)，连接器 Layer B 遗留由 [connector-data-intake-and-hybrid-ledger](../../../research/connector-data-intake-and-hybrid-ledger/README.md) 及其活跃卡继续跟踪 ｜ 产出的卡：[Issue 01：专属外壳去噪、四区协同老板指挥舱与连接器预留接缝](../../settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)（已结）、[Issue 02：连接器只读接入、混合账本引擎与双视角配置舱（含 AI 代配顾问）](../../settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)（已结，Layer A） ｜ 结论：2026-12-21 Issue 01 已通过三轮独立对抗复核（0 P0 / 0 P1 / 0 P2）与 6 项探针全绿收口归档，全部 30 个官方 slot、4 项可选原生服务、移除终端与默认只读锁及 Seam #1–#5 已进入正式插件；无活跃消费者，整目录归档冻结 ｜ 归档：2026-12-21

一句话结论：**不要把生意管家当成「贴了皮肤的开发者聊天壳」**——红框彻底移除无意义的终端能力，两处绿框分别升级为「意图速启舱」与「账本护盾与状态舱」，右栏重构为「本单台账 + 报价试算 + 原始资料库」三门伴读工作台，中央画布从 6 层堆叠瘦身为 3 层呼吸节奏，并彻底消除 `只读不写回` vs `工作区内修改` 的信任撕裂。

**先打开这个（V4 可交互单文件 UI/UX 原型）：[prototype/executive-cockpit-v4.html](prototype/executive-cockpit-v4.html)**（零外部请求、严格 CSP，内嵌真实 `deals-workspace/生意管家` 56 份已验证原件、23 份真实文件与真 `quote-core.ts`/`rules-core.ts`；支持暗/浅色、现状红绿框对照、56px 窄轨、2-pane 分屏报价试算、空目录冷启动与 Slot 透视）。

> 并行互补研究与合流裁决：数据接入与混合账本见 [connector-data-intake-and-hybrid-ledger](../../../research/connector-data-intake-and-hybrid-ledger/README.md)；8 处跨研究矛盾裁决与 5 条预留接缝契约见 [统一界面演进与 5 条预留接缝契约](../../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md)。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 截图 3 处圈选区与 4 处连带体验硬伤全景诊断 | [§一 截图全景诊断](2026-12-20-executive-shell-and-workbench-ux.md#一截图全景诊断从-3-个圈选区看见整屏的开发工具外壳感) |
| DSH `0.3.0-rc.4` 原生能力底座、利用率审计（已用 8 / 待深挖 7 / 实验 3）与上游缺口 | [§二 DSH 原生能力底座实码盘点](2026-12-20-executive-shell-and-workbench-ux.md#二dsh-030-rc4-原生能力底座实码盘点) |
| 「四区协同老板决策指挥舱」空间职责与 Before/After 图 | [§三 整体产品重构哲学](2026-12-20-executive-shell-and-workbench-ux.md#三整体产品重构哲学四区协同的老板决策指挥舱) |
| 视觉规范、键盘/Portal 细节与 4 形态 × 6 边界态矩阵 | [§四 深度交互规范与极端状态矩阵](2026-12-20-executive-shell-and-workbench-ux.md#四深度交互细节视觉规范与极端状态矩阵) |
| 主动排掉 5 个「看似炫酷、实则翻车」的伪极致方案 | [§五 红蓝自审伪极致排雷](2026-12-20-executive-shell-and-workbench-ux.md#五红蓝自审主动排掉-5-个看似炫酷实则翻车的伪极致方案) |
| Wave 1 / 2 / 3 演进路线与 2 项 DSH 上游扩展位提案 | [§六 分阶段演进路线与上游建议](2026-12-20-executive-shell-and-workbench-ux.md#六分阶段演进路线与-dsh-上游建议清单) |
| 待用户拍板的 5 个品味与取舍点（含推荐项） | [§七 待拍板清单](2026-12-20-executive-shell-and-workbench-ux.md#七需要用户拍板的-5-个关键品味与取舍点) |
| 二轮深度推敲增量（从「比上版好」到「10/10 极致指挥舱」的 7 项跃升） | [§八 二轮深度推敲增量](2026-12-20-executive-shell-and-workbench-ux.md#八二轮深度推敲增量从比上版好到1010-极致指挥舱的-7-项跃升) |
| 跨研究合流裁决与 5 条预留接缝契约（Issue 01 → Issue 02） | [统一界面演进与 5 条预留接缝契约](../../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-20-executive-shell-and-workbench-ux.md](2026-12-20-executive-shell-and-workbench-ux.md) | 主研究文档：2026-12-20 实机截图诊断、DSH `0.3.0-rc.4` 一手源码坐标表、四区协同指挥舱设计、状态矩阵、5 项伪突破排雷、Issue 01/02 映射、2 项上游提案与 2026-12-21 已拍板 5 项决策 | 2026-12-20 |
| [../../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md](../../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md) | 跨研究唯一裁决正本：8 处矛盾裁决、Seam #1–#5 接缝规格与 4 项上游缺口统一编号 | 2026-12-21 |
| [prototype/executive-cockpit-v4.html](prototype/executive-cockpit-v4.html) | V4 单文件离线可交互 UI/UX 研究原型（默认暗色，严格 CSP，真 56 份原件 + 23 份文件 + 真 `quote-core.ts`/`rules-core.ts`） | 2026-12-20 |
| [prototype/README.md](prototype/README.md) | 原型使用说明、3 分钟 Review 路线、迁入正式插件对照与避坑表、重建与 E2E 命令、12 张视口截图索引 | 2026-12-20 |
| [prototype/extract-snapshot.ts](prototype/extract-snapshot.ts) · [prototype/generated-data.ts](prototype/generated-data.ts) | 调用真实 `buildHomeSnapshot` / `readOriginalEvidence` / `loadRules` 提取快照、56 份原件与 23 份文件预览 | 2026-12-20 |
| [prototype/cockpit-model.ts](prototype/cockpit-model.ts) · [prototype/styles.ts](prototype/styles.ts) · [prototype/app.ts](prototype/app.ts) · [prototype/build.ts](prototype/build.ts) | 四区状态模型、4 套边界态、暗/浅双主题与容器查询 CSS、可交互视图与单文件 TS 构建器 | 2026-12-20 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · [prototype/screenshots/](prototype/screenshots/) | 真实 headless Chrome CDP 端到端验证（0 JS 异常、0 外部请求、冷启动零泄漏、浮层零遮挡与页签可见性几何断言）与 12 张高分辨率截图 | 2026-12-20 |

## 调研边界

- **仅做只读源码核验与研究沉淀**：未改动 `packages/`、`presets/*.patch.yml`、`tools/`、`docs/`、`notes/`、`tests/`、`checks/` 或任何 DSH profile，未执行 `git commit` / `git push`。
- **事实与未验证项分离**：
  - **已核验源码事实**：所有关于本仓实现与 `@deepseek-ai/dsh@0.3.0-rc.4` 槽位、依赖图、CSS 布局和配置键的论断均标注一手文件路径与行号（安装包路径以反引号呈现）。
  - **已确认上游缺口**：`sidebar.right.tab.guide` chain 派发未传 `sessionId`、`EmptyHero` 标题文本无公开定制 slot。
  - **待真机验证项**：独立壳 `tools/harness.patch.yml` 禁用 `ui-sidebar-terminal` / `terminal-controller` 并把 `permission` 设为 `read-only` 后的实机运行与 `probe:page` 表现；新 `sidebar.footer.action` 浮层与 `sidebar.session.action` 分体控件在 56px 窄轨、390px 窄屏、macOS/Windows 标题栏与浅/深色主题下的视觉表现；人类老板真实使用评审。
