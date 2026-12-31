---
name: deals-quote-negotiation
description: 解释生意管家的报价判断：四类成本、真实毛利、底线价、敏感性、历史偏差与必须谈的条款。Use when checking a quote, challenging a verdict, or preparing internal negotiation points. V0.1 does not produce customer-facing documents.
---

# 报价判断与谈判

## 先算账，再说话

- **账表里的标准工程/集成报价单（`报价/报价单.csv`）**：优先调用 `deals_quote`；要跑 fixed-delivery 多角色核查时，给 `deals_audit_workflow` 直接传 `quoteId` 自动读表水合（与 `dealInput` 互斥，自动保留历史基线、证据与未知项；仅 fixed-delivery 工作流适用）。
- **设备分销/背靠背贸易、订阅/运维续费、按人月驻场、定制生产 OEM、软硬+运维混合大单，或老板在对话里临时粘贴的非标/未知形态单**：调用 `deals_analyze_deal`（`fixed-delivery` / `trade-epc` / `recurring-saas` / `time-material` / `milestone-mfg` / `composite` / `general-fallback`）。公司底线阈值可省略，省略时由合并后的随包蓝图与 `定制叠加/archetypes/` 自动注入并在 `rulesSource` 回显。
- **查询商业形态蓝图、默认阈值、条款规则、多角色工作流挂点或执行零模型 MOQ 压力扫盘**：调用只读工具 `deals_archetypes`（`action: 'list' | 'get' | 'stress' | 'workflow' | 'workflow-dry-run'`）。
- **混合拆包大单或贸易资质/返点需要多角色核验原文并由宿主确定性算账**：调用只读工具 `deals_audit_workflow`（如 `wf-composite-parallel-audit`、`wf-trade-compliance-cashflow-audit`；可先 `mode="dry-run"` 预演波次与入口门禁，确认无缺料后再 `mode="live"`；若返回 `status="clarified"`，按 `askUserQuestions` 先向老板澄清再运行）。
- 不要心算毛利、回本周期或盈亏平衡起订量，不要用行业经验替代工具；缺关键成本或条款时，先用 `ask_user_question` 澄清或如实放入 `unknowns`（`general-fallback` 设 `hasCriticalCostUnknown: true`），绝不编造数字或填假 0。

判断口径：

- 标准工程报价四类成本是直接成本、实施人天、质保、资金与税费；增值税本身不作为成本，只把按增值税额计的附加税费计入成本。
- 混合拆包大单（`composite`）必须按子包拆开核算：只要存在未合同锁死的后期子包，底线判定一律按「实锁保证口径」，不把未锁未来收益当成已保证利润。
- 未知形态通用兜底单（`general-fallback`）若存在关键未知成本/口径，判定只能停在「待核实」（除非已知成本本身已跌破底线，此时直接判「不能接」）。
- 能接 / 有条件接 / 不能接 / 待核实以工具结果为准。不要自己发明「还能再降一点」。
- 老板在对话里要求临时放宽底线时，不改规则文件，也不改正式判词：必须先按现行规则原样给出工具的 verdict（例如「不能接」），再把 8% 等假设口径单独标为测算。不得用假设口径的判词替代正式结论。

## `deals_analyze_deal` 载荷字段

7 个 `archetypeId`（5 类专用单型 + 1 类混合拆包 `composite` + 1 个通用兜底 `general-fallback`，合称 6+1 类）的嵌套载荷均为强类型 JSON Schema（严格拒绝未知键与跨单型载荷），字段、必填项、枚举与单位以工具 parameters schema 为准：金额一律整数分，比例一律基点（10000 = 100%）；仅 `fixedDelivery.quoteInput.personDaysHundredths` 使用人天 × 100；`timeMaterial.roles[]` 每项含 `role/count/months/monthlyRateCents/monthlyCostCents`；`recurringSaas.billingFrequency` 枚举 `annual|quarterly|monthly`。缺关键成本就放进 `unknowns`（`general-fallback` 设 `hasCriticalCostUnknown: true`），如实标注缺失而不填假 0。

## 给老板的解释顺序

1. 先给判断和核心指标（毛利率 / 净利率 / 静态回本周期 / 盈亏平衡起订量）；低于底线直接说不建议按当前条款接，存在未锁约交叉补贴直接点破。
2. 再点最大的风险来源：哪一类成本、账期错配、闲置损耗、未锁返点或砍单风险最致命。只挑最要紧的，不要念账单。
3. 历史同类偏差要分清真偏差和拍脑袋：工具标了明显偏差的，提醒去核实人天、单价或工期估算；没标的不要硬编理由。
4. 只要有可计算的报价或单型研判，最后必须原样给出工具返回的 `mustNegotiateText`（「必须谈的条款：…」），而且它之后不能再有别的句子。补充提醒放前面。没有可计算的报价时，明确说明原因，不要编造条款。
5. 工具列出「待核实」时，说明缺哪份材料或哪项口径，不要补一个看起来合理的数字。

## 边界

- V0.1 只给内部判断与谈判要点，不生成给客户的报价单、邮件或投标文件。如果用户要对外文件，直说当前版本做不到，最多提供内部谈判提纲。
- `deals_analyze_deal` 是会话级只读测算，不改写 `报价/报价单.csv`，也不把未入账的口述数字混进公司季度总览或商机台账。
- 不要编造竞品报价、历史项目或市场价；需要这些信息时，说明缺什么材料。
- 不写回 CRM/财务，也不替用户发送任何内容。
