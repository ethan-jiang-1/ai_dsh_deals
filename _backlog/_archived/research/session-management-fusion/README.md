---
status: 已定性
opened: 2026-12-20
---

# 新会话自然融合与突破性会话管理：系统性架构与产品思考

> 状态：已定性 ｜ 问题：为何当前「新会话」与生意管家系统割裂、原生会话管理被半截打残？从老板真实经营心流与 3 个月后会话膨胀场景换位推敲，在严格遵守 DSH 0.3.0-rc.4 官方边界与 V0.1 只读红线的前提下，如何把「通用聊天记录」重构为「零整理的经营议题活体网络」？ ｜ 消费者：[会话融合总计划 00](../../settled_issues/2026-12-20-00-session-fusion-plan.md) 及执行卡 `01–04` ｜ 产出的卡：[00 会话融合总计划](../../settled_issues/2026-12-20-00-session-fusion-plan.md) · [01 专属壳默认预设与搜索恢复](../../settled_issues/2026-12-20-01-session-shell-defaults-and-search.md) · [02 活议题发起台与粘贴即识别](../../settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) · [03 智能路由、双向回链与漂移灯](../../settled_issues/2026-12-20-03-smart-router-bidirectional-links-and-drift.md) · [04 侧栏活水代谢与按事聚合卷宗](../../settled_issues/2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) ｜ 结论：2026-12-20 全部按推荐方案（独立壳默认 `deals`、空白 Hero 活议题发起台、零依赖 `dealsMatter` 投影 + `ledgerSignature`、Route C Phase 1 侧栏 4 官方槽位、上游 `EmptyHero`/`SidebarRoot` 缺口如实留档）落地并经独立非实现者反例走查（5 P1 + 7 P2 全修）与 `pnpm check:full` 归档，详见 [架构 Note](../../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)。 ｜ 归档：2026-12-20

**先打开这个（可交互单文件 UI/UX 原型）：[prototype/session-fusion-prototype.html](prototype/session-fusion-prototype.html)**（零外部请求、内嵌真实 `deals-workspace/生意管家` 56 份已验证原件与真实 `quote-core.ts` BigInt 算账引擎；支持一屏切换 Phase 2 / Phase 1 / 现状对照、本周 / 3个月(44条) / 12-20 底表更新 / 首次空态、浅/深色、窄栏折叠与 DSH Slot 透视）。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 换位思考：老板真实一周、3 种发起场景、「零整理」铁律与 3 个月规模压力测试 | [§一 换位思考](2026-12-20-session-management-fusion.md#一换位思考把工程视角放下站进三个真实角色的鞋子里) |
| 7 处源码级根因诊断（本仓 + DSH `0.3.0-rc.4` 实证） | [§二 源码级诊断](2026-12-20-session-management-fusion.md#二源码级诊断7-处结构性割裂全部核对实码) |
| 突破性范式：「零整理的经营议题活体网络」5 大原则 | [§三 突破性范式重构](2026-12-20-session-management-fusion.md#三突破性范式重构零整理的经营议题活体网络) |
| 反复推敲与红蓝自审：否决 4 个诱人但必翻车的伪突破 | [§四 伪突破排雷](2026-12-20-session-management-fusion.md#四反复推敲与红蓝自审主动排掉-4-个诱人但必翻车的伪突破) |
| DSH `0.3.0-rc.4` 原生能力底座盘点与 4 处上游边界 | [§五 DSH 原生能力底座](2026-12-20-session-management-fusion.md#五dsh-030-rc4-原生能力底座实盘盘点与-4-处上游边界) |
| 路线 A / B / C 深度对比与双层解耦两阶段演进方案 | [§六 三条架构路径对比](2026-12-20-session-management-fusion.md#六三条架构路径对比与推荐演进方案) |
| 7 类高危逃逸面预演与待用户拍板的 4 个关键决策点 | [§七 反例预演](2026-12-20-session-management-fusion.md#七反例与逃逸面预演7-类高危失败面与防线) · [§八 待拍板清单](2026-12-20-session-management-fusion.md#八需要用户拍板的-4-个关键决策点) |
| 正式执行总计划与原型迁入避坑表 | [00 会话融合总计划](../../settled_issues/2026-12-20-00-session-fusion-plan.md) · [原型迁入避坑表](prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) |

## 产出的会话融合顺序卡（00 → 04）

| 序号 | 卡片 | 状态 | 必读研究段落 | 原型参考与关键截图 |
|---|---|---|---|---|
| 00 | [会话融合总计划：新会话自然融合与活议题会话管理](../../settled_issues/2026-12-20-00-session-fusion-plan.md) | `已结` | [§二 源码级诊断](2026-12-20-session-management-fusion.md#二源码级诊断7-处结构性割裂全部核对实码) · [§六 路径对比](2026-12-20-session-management-fusion.md#六三条架构路径对比与推荐演进方案) · [§八 待拍板清单](2026-12-20-session-management-fusion.md#八需要用户拍板的-4-个关键决策点) | [prototype/README.md](prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · [session-fusion-prototype.html](prototype/session-fusion-prototype.html) |
| 01 | [专属壳默认 deals 预设、撤除侧栏 CSS 遮蔽与全文检索恢复](../../settled_issues/2026-12-20-01-session-shell-defaults-and-search.md) | `已结` | [§1.5 空间与共享边界](2026-12-20-session-management-fusion.md#15-信任防呆空间体验与共享-dsh-用户视角) · [§二 源码级诊断](2026-12-20-session-management-fusion.md#二源码级诊断7-处结构性割裂全部核对实码) · [§五.1 Host 配置](2026-12-20-session-management-fusion.md#51-配置与-host-侧原生能力) | [07-phase1-slot-xray.png](prototype/screenshots/07-phase1-slot-xray.png) · [08-current-pain-contrast.png](prototype/screenshots/08-current-pain-contrast.png) · [09-dark-theme-rail.png](prototype/screenshots/09-dark-theme-rail.png) |
| 02 | [新会话活议题发起台、粘贴即识别与待发便签（Draft Tray）](../../settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) | `已结` | [§1.2 触发场景](2026-12-20-session-management-fusion.md#12-老板发起对话的-3-种真实触发场景不是只有一种) · [§3.1 五大设计原则](2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§3.2 二三轮增量](2026-12-20-session-management-fusion.md#32-二轮深度推敲增量已在可交互-html-原型中具象表达) | [sessions-model.ts](prototype/sessions-model.ts) · [app.ts](prototype/app.ts) · [01-launcher-phase2-light.png](prototype/screenshots/01-launcher-phase2-light.png) · [02-paste-to-anchor-light.png](prototype/screenshots/02-paste-to-anchor-light.png) · [10-mobile-390.png](prototype/screenshots/10-mobile-390.png) |
| 03 | [对象级智能续聊路由、首页↔会话双向回链与底表漂移灯](../../settled_issues/2026-12-20-03-smart-router-bidirectional-links-and-drift.md) | `已结` | [§3.1 五大设计原则](2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§五 投影与边界](2026-12-20-session-management-fusion.md#五dsh-030-rc4-原生能力底座实盘盘点与-4-处上游边界) | [03-active-session-evidence.png](prototype/screenshots/03-active-session-evidence.png) · [04-drift-banner-12-20.png](prototype/screenshots/04-drift-banner-12-20.png) · [05-brief-smart-router.png](prototype/screenshots/05-brief-smart-router.png) |
| 04 | [侧栏活水代谢增强（Phase 1 槽位增强 / Phase 2 按事聚合卷宗）](../../settled_issues/2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | `已结` | [§1.4 3个月压力](2026-12-20-session-management-fusion.md#14-三个月后的规模压力测试80-条会话的真实世界) · [§3.1 五大设计原则](2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§四 伪突破排雷](2026-12-20-session-management-fusion.md#四反复推敲与红蓝自审主动排掉-4-个诱人但必翻车的伪突破) | [06-scale-3months-search.png](prototype/screenshots/06-scale-3months-search.png) · [07-phase1-slot-xray.png](prototype/screenshots/07-phase1-slot-xray.png) · [01-launcher-phase2-light.png](prototype/screenshots/01-launcher-phase2-light.png) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-20-session-management-fusion.md](2026-12-20-session-management-fusion.md) | 主研究文档：多视角换位思考（一周心流 / 3 种触发场景 / 3 个月膨胀 / 信任与空间测试）、7 处源码根因、经营议题活体网络范式、二轮 6 项 UI/UX 突破增量、4 项伪突破排雷、DSH `0.3.0-rc.4` 原生落点、三路径对比、7 类逃逸面与 4 项待拍板决策 | 2026-12-20 |
| [prototype/session-fusion-prototype.html](prototype/session-fusion-prototype.html) | 单文件离线可交互 UI/UX 研究原型（390,233 字节，严格 CSP，真实 56 份原件 + 真实 `quote-core.ts` BigInt 算账，已完成三轮打磨） | 2026-12-20 |
| [prototype/README.md](prototype/README.md) | 原型说明、3 分钟 Review 路线、重建与 headless Chrome E2E 命令、10 张视口截图索引 | 2026-12-20 |
| [prototype/extract-snapshot.ts](prototype/extract-snapshot.ts) · [generated-data.ts](prototype/generated-data.ts) | 调用仓库真实 `buildHomeSnapshot` / `readOriginalEvidence` / `loadRules` 提取快照与 56 份原件 | 2026-12-20 |
| [prototype/sessions-model.ts](prototype/sessions-model.ts) · [styles.ts](prototype/styles.ts) · [app.ts](prototype/app.ts) · [build.ts](prototype/build.ts) | 4 套场景数据集、Paste-to-Anchor 实时识别、全文高亮检索、浅/深双主题与 Slot 透视样式、交互视图与打包器 | 2026-12-20 |
| [prototype/check/e2e.ts](prototype/check/e2e.ts) · [prototype/screenshots/](prototype/screenshots/) | 真实 headless Chrome CDP 端到端验证（0 JS 异常、0 外部请求）与 10 张高分辨率截图 | 2026-12-20 |

## 调研边界

- **本次仅做只读源码查证、设计推敲与 issue 升格**：未改动 `packages/`、`presets/*.patch.yml`、`docs/`、`checks/`、`tests/`、`tools/` 或任何 DSH profile，未执行 `git commit` / `git push`。已于 2026-12-20 产出活跃 issue 序列 `00–04`（均待用户拍板与授权）。
- **事实与未验证边界分离**：现状根因与 DSH 槽位均已对照本仓与运行版 `@deepseek-ai/dsh@0.3.0-rc.4` 真实源码核验；尚未在隔离运行实例实测的能力（如 `sessions.create` 绕开单空白会话复用、`sessionProjections` 零外部依赖 schema 校验）在正文显式标明为待验证项，绝不当作已证实结论。
