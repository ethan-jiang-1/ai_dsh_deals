---
status: 已定性
opened: 2026-12-18
---

# 老板的第一分钟：第二版生意管家 UX/UI 研究

> 状态：已定性 ｜ 问题：要让第二版老板体验成立，需要哪些有依据的判断、哪些外部资料与准入，DSH 如何串起不同来源？怎样先证明一件真实的活做通，再打磨界面？ ｜ 消费者：[V2 总计划 00](../../settled_issues/2026-12-19-00-v2-boss-harness-plan.md) 及执行卡 `01–04`（2026-12-19 已全部落地并归档） ｜ 产出的卡：[00 V2 总计划](../../settled_issues/2026-12-19-00-v2-boss-harness-plan.md) · [01 报价内核单源](../../settled_issues/2026-12-19-01-v2-quote-core-shared-engine.md) · [02 晨报与沙盒面板](../../settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) · [03 会话桥与证据工作台](../../settled_issues/2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) · [04 只读守卫与定制口子](../../settled_issues/2026-12-19-04-v2-readonly-guard-and-customization-ports.md) ｜ 结论：2026-12-19 已完成独立审计、V2 原型六轮加固，并按 `01 → 04` 顺序全部迁入正式插件（Layer A）且通过独立反例走查与 `pnpm check:full` 归档；Layer B 真实连接器/凭证/改 preset/真实 `schedule` 留作独立按户授权门。 ｜ 归档：2026-12-19

**先打开这个（V2 终版研究原型）：[prototype-v2/boss-harness-v2.html](prototype-v2/boss-harness-v2.html)**（单文件、零外部请求、56 份真实引擎验证原件内嵌，浅/深双主题，刷新重置）。

## 从这里进入

| 你要做什么 | 先读什么 |
|---|---|
| 看独立审计结论、中国中小 To B 真实接入架构、DSH 0.3.0-rc.4 蓝图、红蓝对抗实录与一手外部来源 | [2026-12-19 独立审计与 V2 蓝图](2026-12-19-independent-audit-and-v2-blueprint.md)（主文档） |
| 打开、使用或重建 V2 原型 | [prototype-v2/README.md](prototype-v2/README.md) → [boss-harness-v2.html](prototype-v2/boss-harness-v2.html) |
| 看正式 V2 落地计划与顺序卡 | [00 V2 总计划](../../settled_issues/2026-12-19-00-v2-boss-harness-plan.md)（已全部落地归档） |

## 产出的 V2 顺序卡（00 → 04）

| 序号 | 卡片 | 状态 | 必读蓝图段落 | 原型参考文件与关键截图 |
|---|---|---|---|---|
| 00 | [V2 总计划：老板的第一分钟](../../settled_issues/2026-12-19-00-v2-boss-harness-plan.md) | `已结` | [按执行卡快速导航](2026-12-19-independent-audit-and-v2-blueprint.md#按执行卡快速导航0004-速查) · [§3.2 工程拍板](2026-12-19-independent-audit-and-v2-blueprint.md#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) | [prototype-v2/README.md](prototype-v2/README.md) · [boss-harness-v2.html](prototype-v2/boss-harness-v2.html) |
| 01 | [报价内核单源（共享零依赖 quote-core.ts）](../../settled_issues/2026-12-19-01-v2-quote-core-shared-engine.md) | `已结` | [§1.3 算术 Bug](2026-12-19-independent-audit-and-v2-blueprint.md#13-前作代码中实证存在的-4-个算术逻辑-bug已查源码行号) · [§3.2 #1](2026-12-19-independent-audit-and-v2-blueprint.md#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) · [§四 第四轮](2026-12-19-independent-audit-and-v2-blueprint.md#第四轮深度自审捕获与修复实录逐行审查发现-11-项问题全部闭环) | [quote-engine.ts](prototype-v2/quote-engine.ts) · [build.ts](prototype-v2/build.ts) · [diff-engine.ts](prototype-v2/check/diff-engine.ts) |
| 02 | [老板第一分钟晨报与防自欺报价沙盒面板](../../settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) | `已结` | [§1.2 方向失误](2026-12-19-independent-audit-and-v2-blueprint.md#12-六大方向性失误为什么前作不能作为-v2-产品方向) · [§三 原生蓝图](2026-12-19-independent-audit-and-v2-blueprint.md#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§四 第三轮](2026-12-19-independent-audit-and-v2-blueprint.md#第三轮视觉红蓝终审捕获与修复实录逐张目视-8-张真实截图) | [cross-links.ts](prototype-v2/cross-links.ts) · [styles.ts](prototype-v2/styles.ts) · [app.ts](prototype-v2/app.ts) · [red-team-e2e.ts](prototype-v2/check/red-team-e2e.ts) · [brief-light](prototype-v2/screenshots/v2-brief-light.png) · [quote-ruler](prototype-v2/screenshots/v2-quote-ruler.png) · [quote-sandbox](prototype-v2/screenshots/v2-quote-sandbox.png) · [empty-coldstart](prototype-v2/screenshots/v2-empty-coldstart.png) |
| 03 | [会话上下文桥、结构化工具账本卡与右侧原文工作台](../../settled_issues/2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) | `已结` | [§三 原生蓝图](2026-12-19-independent-audit-and-v2-blueprint.md#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§3.2 #2–#3](2026-12-19-independent-audit-and-v2-blueprint.md#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) | [cross-links.ts](prototype-v2/cross-links.ts) · [app.ts](prototype-v2/app.ts) · [draft-guard](prototype-v2/screenshots/v2-session-draft-guard.png) · [toolcard](prototype-v2/screenshots/v2-session-toolcard.png) · [rhythm](prototype-v2/screenshots/v2-rhythm.png) |
| 04 | [外部工具默认拒绝只读守卫、定制口子与不完美现实态](../../settled_issues/2026-12-19-04-v2-readonly-guard-and-customization-ports.md) | `已结` | [§二 接入架构](2026-12-19-independent-audit-and-v2-blueprint.md#二中国中小-to-b-企业真实数据现实与四层只读接入架构) · [§3.3 扩展口子](2026-12-19-independent-audit-and-v2-blueprint.md#33-面向下游定制的-4-个标准扩展口子customization-seams) · [§四 第六轮](2026-12-19-independent-audit-and-v2-blueprint.md#第六轮反复推敲与真实-dsh-030-rc4-cli-核验加固) | [extensibility.ts](prototype-v2/extensibility.ts) · [diff-engine.ts](prototype-v2/check/diff-engine.ts) · [imperfect-brief](prototype-v2/screenshots/v2-imperfect-brief.png) · [connectors-studio](prototype-v2/screenshots/v2-connectors-studio.png) · [rules-export](prototype-v2/screenshots/v2-rules-export.png) |

## 材料

| 文件 / 资产 | 作用 | 日期 |
|---|---|---|
| [2026-12-19-independent-audit-and-v2-blueprint.md](2026-12-19-independent-audit-and-v2-blueprint.md) | **主蓝图文档**：前作审计、中国中小 To B 接入架构、DSH 0.3.0-rc.4 原生 V2 蓝图、4 个定制口子、六轮对抗实录与一手外部来源表 | 2026-12-19 |
| [prototype-v2/README.md](prototype-v2/README.md) | V2 离线原型说明、重建/验证命令与「迁入正式插件对照与避坑表」 | 2026-12-19 |
| [prototype-v2/boss-harness-v2.html](prototype-v2/boss-harness-v2.html) | 单文件离线研究原型（452,323 字节，严格 CSP，内嵌 56 份真实引擎验证原件） | 2026-12-19 |
| [prototype-v2/extract-snapshot.ts](prototype-v2/extract-snapshot.ts) · [generated-data.ts](prototype-v2/generated-data.ts) | 调用真实 `buildHomeSnapshot` / `readOriginalEvidence` / `loadRules` 提取快照与原件 | 2026-12-19 |
| [prototype-v2/quote-engine.ts](prototype-v2/quote-engine.ts) · [cross-links.ts](prototype-v2/cross-links.ts) · [extensibility.ts](prototype-v2/extensibility.ts) | 零依赖 BigInt 报价引擎、跨模块联表/剧本与 4 个标准扩展口子 | 2026-12-19 |
| [prototype-v2/styles.ts](prototype-v2/styles.ts) · [app.ts](prototype-v2/app.ts) · [build.ts](prototype-v2/build.ts) | 浅/深双主题样式、交互视图渲染与单文件 TS 构建器 | 2026-12-19 |
| [prototype-v2/check/typecheck.ts](prototype-v2/check/typecheck.ts) · [diff-engine.ts](prototype-v2/check/diff-engine.ts) · [red-team-e2e.ts](prototype-v2/check/red-team-e2e.ts) | 严格类型检查、真实引擎/DSH CLI 差分测试与 Chrome CDP 9 段端到端断言 | 2026-12-19 |
| [prototype-v2/screenshots/](prototype-v2/screenshots/) | 16 张真实视口 PNG 截图（全部已完成第六轮目视复验签收） | 2026-12-19 |

*已清理（2026-12-19，Git 历史保留）*：旧 `prototype/`（Q-014B 孤立原型）、`2026-12-18-boss-first-minute.md`、`2026-12-19-design-notes.md`、`2026-12-19-boss-first-minute-review.md`、`2026-12-19-reviewer-brief.md`。

## 已验证与边界（摘要）

- **V2 已验证（2026-12-19，第六轮加固与目视复验签收）**：`build.ts` 通过 `loadRules(DATA_DIR)` 生成 452,323 字节离线 HTML（56 份已核对原件）；`typecheck.ts` 0 错误；`diff-engine.ts` 7/7 通过（含 28 组报价零误差、`规则.json` 经真实 `mergeRules()` 零告警回环、默认拒绝只读白名单、M1 `highConfidenceMinBps` 到分对齐、明文密钥阻断、以及真实 `dsh --profile web --patch <tmp> --dump-config` 只读校验通过）；`red-team-e2e.ts` 9/9 段通过（`errors: 0`、`remoteRequests: 0`、16 张真实截图已全部目视签收、390px 零横向溢出）。
- **不是**：正式 DSH 插件落地、真实企业连接器/MCP 网络连通、远端 LLM 调用、可对外报价/审批/记账系统或真人测试结论。未改 `packages/`、`presets/*.patch.yml`、`docs/`、`checks/`、`tests/`、`tools/` 或任何 DSH profile，未提交、未推送。
- **仍缺**：正式插件迁移（`00–04` 待拍板与实施）、真实数据源/授权实测、真人老板任务实测、完整键盘/读屏/对比度/跨浏览器无障碍验收。
