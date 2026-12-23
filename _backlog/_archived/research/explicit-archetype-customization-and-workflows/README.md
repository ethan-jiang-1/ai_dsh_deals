---
status: 已定性
opened: 2026-12-23
---

# 6 类生意显性化、公司级定制与工作流挂载：从隐性代码分支到一等声明蓝图

> 状态：已定性 ｜ 问题：当前 V6.1 的 6 类生意算子虽已落地，但“怎么算、行业经验、业务流程与显性配置面”仍分散硬编码在 TS 引擎、渲染器、双语字典与单篇薄 Skill 中，不利于给不同公司定制与 attach workflow；如何将 6 类生意显性化为一等声明对象，并最大化借力 DSH `0.3.0-rc.4` 原生插件与扩展 seam？ ｜ 消费者：[Phase 1 执行卡](../../settled_issues/2026-12-23-explicit-archetype-blueprints-phase-1.md)（已结；Phase 2/3 待后续立卡） ｜ 产出的卡：[2026-12-23-explicit-archetype-blueprints-phase-1.md](../../settled_issues/2026-12-23-explicit-archetype-blueprints-phase-1.md) ｜ 结论：三棵同构目录树 + 7 大实码暗坑闭环拆弹方案已定稿；Phase 1 已落地并归档（提交 `c192531`，零改 `presets/deals.patch.yml`），持久决定见 [架构 Note](../../../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md) ｜ 归档：2026-12-24

一句话结论：**把 6 类生意从隐性 TS 分支升格为文件系统里一等显性的声明式目录 `archetypes/`（`MAP.md` + 7 个自完备单型目录 + `_shared/`，JSON + Markdown 零外部依赖），`src/engine/` 退化为薄执行核；按「Layer 0 框架只读目录 → Layer 1 纯数据镜像叠加 `定制叠加/archetypes/*/*.override.json`（兼容 `规则.json`）→ Layer 2 同构伴生 Bundle（`ctx.dealsArchetypes`）」三层信任隔离叠加，运行期用 `opaque` 内联防撞沙箱、定制期直读目录树，并已完成 7 大实码落地暗坑闭环拆弹（含 `deals_audit_workflow` 避开 `run` 写动词、浏览器 `/` 缓存分工、`build-dist` 零通配符与跨 scope 注入），借力 DSH `0.3.0-rc.4` 原生底座丝滑落地。**

> **可交互 HTML 原型直达**：**[prototype/explicit-archetypes-ax.html](prototype/explicit-archetypes-ax.html)**（离线单文件、零外链、严格 CSP、直连 5 个真实 BigInt 引擎模块；含 **5 大页签**：6 类全景、**文件系统知识地图（4 根可点击目录树 + 实时文件内容检查器）**、单型解剖与 5 阶段 Workflow 挂载台、3 角色 Fresh Agent X 光及 DSH 映射视图，说明见 [prototype/README.md](prototype/README.md)）。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 6 类生意在当前仓库里的埋点地图（精确行号） | [§一 问题本质与埋点地图](2026-12-23-explicit-archetype-customization-and-workflows.md#一问题本质为什么-v61-已经有了-6-类算子但给不同公司定制仍然很重) |
| DSH `0.3.0-rc.4` 388 个插件实码盘点（3 档可用性 + `dsh-workflow-ptc` 局限） | [§二 DSH 原生能力实码盘点](2026-12-23-explicit-archetype-customization-and-workflows.md#二dsh-030-rc4-原生插件与能力-seam-实码盘点) |
| 文件系统即声明式知识地图（三棵同构目录树、信任隔离与双通道消费） | [§3.2 文件系统知识地图与目录组织](2026-12-23-explicit-archetype-customization-and-workflows.md#32-文件系统即声明式知识地图三棵同构目录树与信任边界) |
| `DealArchetypeBlueprint` 数据模型、4 大投影面与 2 个公司定制实例 | [§三 核心架构方案](2026-12-23-explicit-archetype-customization-and-workflows.md#三核心架构方案把-6-类生意升格为一等声明对象-dealarchetypeblueprint) |
| 两档三层叠加模型、零改 preset 的动态 Skill 接线与门禁对齐 | [§四 三层叠加与安全边界](2026-12-23-explicit-archetype-customization-and-workflows.md#四公司级定制的两档三层叠加模型与安全防注入边界) |
| 复用 `deals-config-hub` 的 6 类生意显性 UI/UX 蓝图 | [§五 显性化 UI/UX 蓝图](2026-12-23-explicit-archetype-customization-and-workflows.md#五显性化-uiux-蓝图老板零黑话--实施顾问双视角) |
| 实码排雷：7 大落地暗坑闭环拆弹 + 6 项红蓝自审 | [§六 实码排雷与闭环拆弹方案](2026-12-23-explicit-archetype-customization-and-workflows.md#六实码排雷7-大落地暗坑的闭环拆弹方案与-6-项红蓝自审) |
| Phase 1 / 2 / 3 分期演进路线与授权边界 | [§七 分三期演进路线](2026-12-23-explicit-archetype-customization-and-workflows.md#七分三期演进路线) |
| 待拍板的 5 项决策与未验证边界 | [§八 待拍板决策与调研边界](2026-12-23-explicit-archetype-customization-and-workflows.md#八待用户拍板的-5-项决策与调研边界) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-23-explicit-archetype-customization-and-workflows.md](2026-12-23-explicit-archetype-customization-and-workflows.md) | 主研究文档：6 类隐性化埋点审计、DSH `0.3.0-rc.4` 原生插件与 `dsh-workflow-ptc` 实码核验、`DealArchetypeBlueprint` 一等对象设计、三层定制模型、显性 UI 蓝图与三期路线 | 2026-12-23 |
| [prototype/explicit-archetypes-ax.html](prototype/explicit-archetypes-ax.html) | 单文件离线可交互 HTML 原型（直连 5 个真实 BigInt 引擎模块）：6+1 全景、文件系统知识地图（4 根同构目录树）、公司定制与 Workflow 挂载台、3 角色 Fresh Agent X 光 (AX)、DSH 原生映射 | 2026-12-23 |
| [prototype/README.md](prototype/README.md) | 原型导览、重建/E2E 复现命令、7 张截图索引与真实引擎 vs 模拟层边界声明 | 2026-12-23 |
| [prototype/](prototype/) | 原型源码（`blueprint-model.ts`、`styles.ts`、`app.ts`、`build.ts`、`check/e2e.ts`）与参考截图目录 `prototype/screenshots/` | 2026-12-23 |

## 调研边界

- **纯研究沉淀**：未改动 `packages/`、`presets/*.patch.yml`、`docs/`、`notes/`、`tests/`、`checks/`、`tools/` 或任何 DSH profile，未执行 `git commit` / `git push`。
- **一手核验来源**：本仓引用均已核对真实文件与行号；DSH `0.3.0-rc.4` 论断均源自本机安装包的包清单、`cordis.patch.yml`、子系统文档与 `src/` 源码（以反引号标注，不建跨 `node_modules` 相对链接）。
- **待实机验证**：`deals-tools` 软注入 `ctx.skills.registerProvider` 的 scope 归属与 `dsh-workflow-ptc` 子代理继承只读 `deals-tools` 守卫的行为，留待立卡实现时通过 `pnpm probe:harness` 实测。
