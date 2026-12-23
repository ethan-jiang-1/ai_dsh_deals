# research/ · 研究题与活跃材料

研究按**研究题**组织：一个研究题 = 一个目录 + 一张题名页（`README.md`）。题名页是这轮研究的**名头**，回答「研究什么、服务谁、长出了哪些卡、有哪些材料」。研究收结、委托它的消费者离开后，整个目录原样迁入 [`../_archived/research/`](../_archived/research/README.md)。

总流程见 [backlog 入口](../README.md)；与 issue / bug 的边界见 [AGENTS.md](../AGENTS.md)。

## 一个研究题长什么样

```
research/
  README.md              ← 本页：活跃题名索引
  <slug>/                ← 研究题（目录名 = 稳定 slug）
    README.md            ← 题名页（不是研究正文）
    2026-..-<slug>.md    ← 研究正文
```

题名页模板：

```markdown
---
status: 调研中
opened: YYYY-MM-DD
---

# <名头>：<一句话>

> 状态：调研中
> 问题：这轮研究要回答什么
> 消费者：<发起 / 使用它的卡、bug、Agent Note 或授权工作；写链接>
> 产出的卡：<研究结论落地后新立的卡；没有写 —>
> 结论：—（已定性时写一句话或链接）
> 归档：YYYY-MM-DD（归档后补）

## 材料
| 文件 | 作用 | 日期 |
|---|---|---|
| [YYYY-MM-DD-<slug>.md](YYYY-MM-DD-<slug>.md) | 一句话作用 | YYYY-MM-DD |
```

## 约定

- **slug**：小写 kebab-case，不带日期；归档不改名。
- **研究正文**：`YYYY-MM-DD-<slug>.md`，frontmatter 首字段 `topic`、第二字段 `intent`，不写 `status`。
- **材料**：题名页要逐份点名 `.md` 材料；资产（图片、原型）在题名页里按文件或目录点名。
- **界面版本底站（HTML Baseline）**：凡涉及界面结构、信息架构或视觉体系的版本级调整，须在 `_backlog/research/` 下新建独立版本研究题目录（严禁覆盖旧版本目录），并产出单文件离线可交互 HTML 原型（`prototype/*.html`，零外链、严格 CSP、直连仓库真实零依赖引擎与演示快照）及 headless Chrome E2E 断言与参考截图，作为该版本的设计参考与后续回归验证底站；落地收口后随研究题整目录归档冻结。
- **消费者与产出的卡**：都写相对链接，没有就写 `—`。研究结论落地后，卡正文里再链回题名页。
- **归档**：最后一个活跃消费者离开后，`git mv` 整个题名目录到 `_archived/research/<slug>/`；题名页补 `> 归档：YYYY-MM-DD`，`status` 保持 `已定性`。

## 索引

| 研究题 | 一句话 |
|---|---|
| [connector-data-intake-and-hybrid-ledger](connector-data-intake-and-hybrid-ledger/README.md) | 混合账本连接器与双视角配置舱（两类界面分家 + 隔离版 AI 代配顾问 + 真 `guard-policy.ts`）；含 [统一界面演进与 5 条预留接缝契约](connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md)，Layer A、Phase B1 与 Phase B1.5 均已结（[Issue 01](../_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) → [Issue 02](../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) → [Phase B1](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md) → [Phase B1.5](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md)），剩余 Phase B2 按户真实企业试点由 [连接器 Layer B（Phase B2）](../issues/2026-12-21-connector-layer-b-live-wiring.md)（`等人拍板` · 触发条件见 [triggers.md](../triggers.md)）跟踪 |
| [explicit-archetype-customization-and-workflows](explicit-archetype-customization-and-workflows/README.md) | 6 类生意显性化、公司级定制与 DSH 原生工作流挂载深研：埋点地图、DSH `0.3.0-rc.4` 原生插件与 `dsh-workflow-ptc` 实码盘点、**文件系统即声明式知识地图（三棵同构目录树 + 信任边界隔离）**、**7 大实码落地暗坑闭环拆弹**与三期演进路线；含离线可交互 HTML 原型 [explicit-archetypes-ax.html](explicit-archetype-customization-and-workflows/prototype/explicit-archetypes-ax.html)（5 页签：含 4 根目录树浏览器、真实 BigInt 引擎、3 角色 Fresh Agent X 光、7 条排雷拆弹卡 + CDP E2E 与 7 张截图）；已 promote [Phase 1 执行卡](../_archived/settled_issues/2026-12-23-explicit-archetype-blueprints-phase-1.md)（`已结`；Phase 2/3 待后续立卡） |

当前有 2 项活跃研究题；归档题名见 [_archived/research/README.md](../_archived/research/README.md)。

## 收什么 / 不收什么

- **收**：服务活跃卡、值得保留的调研材料；半成品合法。
- **不收**：抛弃型草稿；价值越过所有卡的长期参考（长期语义归 `docs/` 或 Agent Note）。
