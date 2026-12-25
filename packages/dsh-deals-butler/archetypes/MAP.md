# 6+1 类生意知识地图总入口（archetypes/MAP.md）

> 本目录是「生意管家」的**单一声明式事实源（Layer 0，随包只读）**。
> 机器消费的声明清单统一用 **JSON**（零外部依赖 `JSON.parse()`），经验、轻 SOP 与多角色手册统一用 **Markdown**（`SKILL.md` ≤ 6 KiB，`WORKFLOW.md`/`roles/*.md` ≤ 4 KiB）。

| 编号 | 目录 | 生意类型 | 核心指标 | 默认工作流 |
|---|---|---|---|---|
| 01 | `01-fixed-delivery/` | 定制交付 / 工程项目 | 真实毛利率 | `wf-fixed-delivery-sow-audit` (v2), `wf-fixed-sow-check`, `wf-post-boss-negotiation-brief` |
| 02 | `02-trade-epc/` | 设备分销 / 背靠背贸易 | 真实净利率 | `wf-trade-compliance-cashflow-audit` (v2), `wf-post-boss-negotiation-brief` |
| 03 | `03-recurring-saas/` | 订阅 / 续费 / 托管运维 | 静态回本周期 | `wf-saas-retention-sla-audit` (v2), `wf-post-boss-negotiation-brief` |
| 04 | `04-time-material/` | 按人月 / 驻场服务（T&M） | 综合净毛利率 | `wf-general-clarify-gate`, `wf-tm-utilization-rate-audit` (v2), `wf-post-boss-negotiation-brief` |
| 05 | `05-milestone-mfg/` | 定制生产 / OEM 里程碑 | 综合毛利率 | `wf-general-clarify-gate`, `wf-mfg-moq-tooling-audit` (v2), `wf-oem-moq-stress`, `wf-post-boss-negotiation-brief` |
| 06A | `06a-composite/` | 混合拆包大单 | 实锁保证毛利率 | `wf-general-clarify-gate`, `wf-fixed-sow-check`, `wf-composite-parallel-audit` (v2), `wf-post-boss-negotiation-brief` |
| 06B | `06b-general-fallback/` | 通用收支兜底守门 | 已知上限毛利率 | `wf-general-clarify-gate`, `wf-post-boss-negotiation-brief` |

## 多角色协作 Workflow（局部性优先 · 每条流水线自带专属角色）

> **设计原则：局部性优先（Locality-First / Self-Contained Pipeline）**。每条生意流水线都是一个独立文件夹 `workflows/<wf-id>/{workflow.json,WORKFLOW.md,roles/*.md}`——拷贝一份改局部，**零跨业务爆炸半径**，AI Agent 打开一个文件夹就能读完、改完并校验。`_shared/roles/` 仅作起手拷贝模板库（显式 `roleRef` 仅留作跨流水线强统一的可选项）。

| 工作流 ID | 目录 | 拓扑波次 | 局部性 | 专属角色（`promptRef`） | 宿主裁判算子 |
|---|---|---|---|---|---|
| `wf-fixed-delivery-sow-audit` | `01-fixed-delivery/workflows/fixed-delivery-sow-audit/` | Wave 1 并行 2 岗 → Wave 2 汇合 | `self-contained` | `sow-scope-auditor`、`delivery-payment-reviewer` | `evaluate-deal-with-audit` |
| `wf-trade-compliance-cashflow-audit` | `02-trade-epc/workflows/trade-compliance-cashflow-audit/` | Wave 1 采证 → Wave 2 账期 → Wave 3 汇合 | `self-contained` | `trade-evidence-collector`、`cashflow-risk-reviewer` | `evaluate-deal-with-audit` |
| `wf-saas-retention-sla-audit` | `03-recurring-saas/workflows/saas-retention-sla-audit/` | Wave 1 并行 2 岗 → Wave 2 汇合 | `self-contained` | `saas-term-lock-auditor`、`saas-sla-boundary-reviewer` | `evaluate-deal-with-audit` |
| `wf-tm-utilization-rate-audit` | `04-time-material/workflows/tm-utilization-rate-audit/` | Wave 1 并行 2 岗 → Wave 2 汇合 | `self-contained` | `tm-rate-settlement-auditor`、`tm-bench-risk-reviewer` | `evaluate-deal-with-audit` |
| `wf-mfg-moq-tooling-audit` | `05-milestone-mfg/workflows/mfg-moq-tooling-audit/` | Wave 1 并行 2 岗 → Wave 2 汇合 | `self-contained` | `mfg-moq-tooling-auditor`、`mfg-supply-credit-reviewer` | `evaluate-deal-with-audit` |
| `wf-composite-parallel-audit` | `06a-composite/workflows/parallel-subpackage-audit/` | Wave 1 拆包 → Wave 2 并行 2 子包 → Wave 3 汇合 | `self-contained` | `scope-auditor`、`trade-subpkg-auditor`、`delivery-ops-auditor` | `reconcile-composite-locks-and-evaluate` |

角色起手模板与 5 段式微模板见 [`_shared/roles/INDEX.md`](_shared/roles/INDEX.md)。单型无关算子 `aggregate-audit-verdict` 供未来新增合规/法务/标前审查流零改 TS 直接复用。

## 2 跳定位指南（工程 / AI Agent 定制会话）

1. 在本表定位目标单型目录（如 `06a-composite/` 或 `02-trade-epc/`）或新流水线起手模板 `_shared/roles/`。
2. 进入目标流水线目录即可一次看清：`workflow.json`（唯一 `steps[].dependsOn[]` 拓扑与锁级别 Gate）、`WORKFLOW.md`（人/AI 一屏图）、`roles/*.md`（本流水线专属 5 段式角色卡，改它不影响别处）。
3. 4 条零模型 AI 工具命令（1 秒闭环）：
   - `pnpm wf:check` — 校验全部 v2 流水线（含局部性 `self-contained` 标记、`invariant`/`policy` 门禁数）
   - `pnpm wf:explain <wf-id>` — 一屏吐出目录路径、可改文件清单、波次、工具/证据范围、门禁锁与复跑命令
   - `pnpm wf:dry-run <wf-id>` — 零模型预演波次、`runWhen` 裁剪与入口 Gate
   - `pnpm wf:scaffold <slug> <wf-id>` — 在 stdout 生成 100% 合法、局部自完备的 3 文件骨架（零副作用）

> **双通道边界**：运行期老板会话中，`ArchetypeSkillProvider` 强制以 `resourceBase: { kind: "opaque" }` 内联投递（≤ 6 KiB），完整参数/样例/波次走只读 `deals_archetypes` 与 `deals_audit_workflow`，绝不诱导 `read` 访问工作区外的安装包路径。

## 3 层定制决策树（AI Agent 绝不放错地方）

1. **Layer 1（公司纯数据热生效，零改代码）**：`<dataDir>/定制叠加/archetypes/<slug>/{economics,experience,workflows}.override.json` — 启停已有流程、调整阈值、开关 `policy` 级 Gate 检查或新增闭集 `predicate`（**严守硬约束 9：禁 `.md`/脚本/软链；禁止弱化 `invariant` 锁**）。
2. **Layer 2（管理员伴生 Bundle，走 `ctx.dealsArchetypes`）**：新增公司专有 `roles/*.md`、全新 v2 多角色 `workflow.json`、`SKILL.override.md` 或经守恒校验的纯 BigInt 算子（参考 `packages/dsh-deals-companion-template/`）。
3. **Layer 0（随包标准库）**：通用商业形态标杆与 `_shared/roles/` 共享角色。
