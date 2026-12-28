---
status: 已定性
opened: 2026-12-28
---

# 客户端基础交互、滚动、DSH 槽位契约与验证底座深度调研：从截图表象挖透 5 个结构性根因与 L1/L2/L3 长远治理蓝图

> 归档：2026-12-28 ｜ 状态：已定性 ｜ 问题：用户截图暴露的「中栏/右栏滚不动、输入框消失、按钮没反应」背后，全站 31 个客户端文件还有哪些隐藏的 DSH 契约违背、暗色/刷新/共享模式失配与控件缺陷，以及为什么 1,247 条测试与 14 条 L2 门禁全部漏放？ ｜ 消费者：[客户端契约底座、基础交互修复、L2 静态/真 DSH 门禁与浏览器物理不变量引擎](../../settled_issues/2026-12-28-client-interaction-scroll-and-e2e-fundamentals.md) ｜ 产出的卡：[客户端契约底座、基础交互修复、L2 静态/真 DSH 门禁与浏览器物理不变量引擎](../../settled_issues/2026-12-28-client-interaction-scroll-and-e2e-fundamentals.md) ｜ 结论：已完成 7 轮隔离无头 Chrome 实测（含真实 `body[data-ds-dark-theme]` 暗色 8 面对比度扫描、活跃会话刷新劫持、`shared` 模式 5 面劫持、真 CDP 点击触发器、ToolViews/ActionCard 与窄右栏 `320px`）+ 安装版 DSH `0.3.0-rc.4` 全量 36 处 slot 与 25 项服务对账 + 31 个客户端文件（30 个 `.ts` 共 26,356 行）逐行审计，定位 5 个真正的结构性根因，给出零补丁化、零新增运行时依赖的 L1（6 个单一 owner 原语）/ L2（7 条静态契约 + 真 DSH 令牌门禁）/ L3（测试架构 3.0 第 5 根支柱浏览器物理不变量引擎）四阶段蓝图；Owner 已于 2026-12-28 授权 promote 并推进全量落地。

截图里的「中栏文字被腰斩、输入框消失」「右栏沙盒贴底滚不动」「点 `填入左侧对话草稿` 像没反应」只是冰山一角。顺着挖透之后，真正需要解决的不是 50+ 个散落 bug，而是 **5 个结构性断层**：① **影子客户端契约与四层假绿闭环**——例如真实 DSH 暗色模式是 `body[data-ds-dark-theme]` 且 240 个 `--dsw-*` 令牌挂在 `body` 上，而产品 CSS 在 `:root` 冻结浅色并写死规则 `[data-theme="dark"]`、单测用正则锁死死规则、E2E 量具 `session.ts` 人工注入假 `data-theme="dark"`，结果真实暗色下直接爆出 **4 面 WCAG AA 低对比（行动卡「暂不处理」`1.04:1` 几乎隐身）**；② **`src/client/` 缺少 L1 单一 owner 原语**，导致每个页面都在重复复制滚动阻断（`.dbt-hero-calm-frame` / 3 个右栏 tab / 缺 `data-conversation-composer-overlay`）、非 portal 裁切、刷新活跃会话被踢回首页、`shared` 模式 5 面劫持（标题/favicon/侧栏品牌/默认面板/抹空首页鲸鱼标志）、`/sand` 选后不消 token、剪贴板未捕获拒绝并谎报「已复制」、`SmartRouterModal` 丢弃 `rp.prompt`、`ArchetypeHubView` 16+ 失配类、死按钮等整类缺陷；③ **L2 门禁「后端强、前端盲」**（14 条 AST 规则仅 1 条护 client，`dsh-contract-smoke` 零校验客户端令牌与槽位）；④ **测试架构 3.0 缺第 5 根支柱**——浏览器探针 + 16 Charter 合计 **215 次合成 DOM `.click()` vs 0 次真 CDP 鼠标点击、0 次 `mouseWheel`、0 次滚动断言、0% 右栏交互覆盖**，`<5%` E2E 停止线构成幸存者偏差；⑤ **短对话夹具与视口维度失真**，从未在 `1346×779` / `1280×720` 下触发垂直溢出。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 36 处 DSH slot 注册（23 种 slot，含 `shared` 五面劫持与刷新劫持） | [Slot 注册全景对账](2026-12-28-dsh-slot-and-service-contract-audit.md#一36-处-slot-注册23-种-dsh-slot全景对账) |
| 25 项 DSH 命令式服务调用、`inject` 缺失与 `/sandbox` 真 CDP 实锤 | [命令式服务调用与 inject 审计](2026-12-28-dsh-slot-and-service-contract-audit.md#二25-项客户端命令式-dsh-服务调用与-inject-审计) |
| 96 处 `catch` 中 14 类用户触发静默吞错高危点 | [用户触发动作的静默吞错清单](2026-12-28-dsh-slot-and-service-contract-audit.md#三用户触发动作的静默吞错-catch-清单) |
| DSH 暗色主题 `body[data-ds-dark-theme]` 四层假绿闭环与 3 个幽灵令牌 | [DSH 暗色主题与令牌契约对账](2026-12-28-dsh-slot-and-service-contract-audit.md#四dsh-暗色主题与---dsw--令牌契约对账四层自我印证假绿闭环) |
| 7 轮无头 Chrome 隔离实测基线（含真暗色 8 面对比度、刷新、`shared`、真 CDP 点击） | [无头 Chrome 隔离实测基线](2026-12-28-client-scroll-controls-and-corner-cases-audit.md#一无头-chrome-隔离实测基线) |
| 全量 22 项 CSS / 滚动 / 叠层 / 暗色 / 响应式缺陷（P0 6 项） | [CSS 与滚动叠层缺陷台账](2026-12-28-client-scroll-controls-and-corner-cases-audit.md#二全量-css滚动溢出叠层暗色与响应式缺陷台账22-项其中-p0-增至-6-项) |
| 全量 25 项交互控件、路由劫持、选择、焦点与状态同步缺陷（P0 7 项） | [交互控件与状态缺陷台账](2026-12-28-client-scroll-controls-and-corner-cases-audit.md#三全量交互控件选择焦点与状态同步缺陷台账25-项) |
| 5 个结构性根因与量化失明证据 | [结构性根因](2026-12-28-e2e-blind-spots-and-remediation-blueprint.md#一五个真正的结构性根因) |
| 长远做对的 L1（6 原语）/ L2（7 静态 + 真 DSH 令牌）/ L3（第 5 支柱浏览器引擎）架构 | [L1–L3 长远治理架构](2026-12-28-e2e-blind-spots-and-remediation-blueprint.md#二长远做对的-l1-客户端底座架构6-个单一-owner-原语) |
| 四阶段落地路线图与唯一待 Owner 授权事项 | [四阶段路线图与授权](2026-12-28-e2e-blind-spots-and-remediation-blueprint.md#五四阶段落地路线图与唯一待授权事项) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-28-dsh-slot-and-service-contract-audit.md](2026-12-28-dsh-slot-and-service-contract-audit.md) | 逐项核验安装版 DSH `0.3.0-rc.4` 源码：36 处 slot、刷新/`shared` 五面劫持、25 项服务调用、14 类静默吞错 `catch` 及暗色主题四层假绿闭环 | 2026-12-28 |
| [2026-12-28-client-scroll-controls-and-corner-cases-audit.md](2026-12-28-client-scroll-controls-and-corner-cases-audit.md) | 汇总 7 轮无头 Chrome 实测基线（含真暗色 8 面对比度、刷新、`shared`、真 CDP `/sand`、死芯片、窄右栏）及 31 个客户端文件逐行排查的 47 项 CSS/交互缺陷全账 | 2026-12-28 |
| [2026-12-28-e2e-blind-spots-and-remediation-blueprint.md](2026-12-28-e2e-blind-spots-and-remediation-blueprint.md) | 提炼 5 个结构性根因，给出 L1 客户端底座 6 原语、L2 客户端 7 条静态门禁 + 真 DSH 令牌冒烟、L3 测试架构 3.0 第 5 支柱浏览器不变量引擎及四阶段落地路线图 | 2026-12-28 |

## 调研边界

- 全程为**只读审计 + 临时隔离 `os.tmpdir()` Harness 与无头 Chrome 实测**（所有临时目录、进程与 seeder 均已在结束后清理）。
- 未修改 `packages/`、`tests/`、`probes/`、`checks/`、`docs/`、`notes/`、`presets/` 或任何共享/全局 DSH profile（未触碰 `~/.dsh` 与仓内 `runtime/harness-home/`）。
- 安装版 DSH 源码位置仅以包相对路径行内代码引用，不写入任何本机私有绝对路径；尚不存在的拟新增模块/门禁/探针仅用行内代码反引号标注，不写成可点击死链。
