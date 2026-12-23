# 6+1 类生意知识地图总入口（archetypes/MAP.md）

> 本目录是「生意管家」的**单一声明式事实源（Layer 0，随包只读）**。
> 机器消费的声明清单统一用 **JSON**（零外部依赖 `JSON.parse()`），经验与轻 SOP 统一用 **Markdown**（≤ 6 KiB）。

| 编号 | 目录 | 生意类型 | 核心指标 | 默认工作流 |
|---|---|---|---|---|
| 01 | `01-fixed-delivery/` | 定制交付 / 工程项目 | 真实毛利率 | `wf-fixed-sow-check`, `wf-post-boss-negotiation-brief` |
| 02 | `02-trade-epc/` | 设备分销 / 背靠背贸易 | 真实净利率 | `wf-post-boss-negotiation-brief` |
| 03 | `03-recurring-saas/` | 订阅 / 续费 / 托管运维 | 静态回本周期 | `wf-post-boss-negotiation-brief` |
| 04 | `04-time-material/` | 按人月 / 驻场服务（T&M） | 综合净毛利率 | `wf-post-boss-negotiation-brief` |
| 05 | `05-milestone-mfg/` | 定制生产 / OEM 里程碑 | 综合毛利率 | `wf-oem-moq-stress`, `wf-post-boss-negotiation-brief` |
| 06A | `06a-composite/` | 混合拆包大单 | 实锁保证毛利率 | `wf-post-boss-negotiation-brief` |
| 06B | `06b-general-fallback/` | 通用收支兜底守门 | 已知上限毛利率 | `wf-general-clarify-gate`, `wf-post-boss-negotiation-brief` |

## 2 跳定位指南（工程 / 实施定制会话）

1. 在本表定位目标单型目录（如 `02-trade-epc/`）。
2. 进入该目录即可一次看清：`blueprint.json`（边界）、`economics.json`（算式/默认红线）、`experience.json`（条款 AST/澄清卡）、`workflows.json`（S1–S5 挂点）、`SKILL.md`（心法）与 `examples/`（基准样例兼回归断言）。

> **双通道边界**：运行期老板会话中，`ArchetypeSkillProvider` 强制以 `resourceBase: { kind: "opaque" }` 内联投递（≤ 6 KiB），完整参数/样例走只读 `deals_archetypes`，绝不诱导 `read` 访问工作区外的安装包路径。

## 轻量化公司定制（Layer 1，严格纯数据白名单）

在 `<dataDir>/定制叠加/archetypes/<slug>/` 镜像放置 `economics.override.json`、`experience.override.json`、`workflows.override.json`（严守硬约束 9：硬拒 `.md`/`.js`/`.ts`/符号链接逃逸，兼容旧版 `<dataDir>/规则.json`）。
