---
name: archetype-time-material
description: 按人月/驻场服务单型心法：闲置空档损耗、免费封顶陷阱、首结算周期工资垫资与按月确认工时。
disable-model-invocation: true
user-invocable: true
---

# 04 按人月 / 驻场服务（time-material）

## 识别边界
- 强特征：按角色（架构/开发/测试）× 人数 × 月数 × 月单价结算，重点关注 `idleRateBps` 与 `billingCycleDays`。
- 改判：若约定固定交付功能且总价包干，改判 `fixed-delivery`。

## 必查坑位
- 只要存在「免费加班」或「封顶不另计费」条款，人月单会退化为固定总价风险，必谈 `tm.removeFreeCap`。
- 闲置空档损耗按 `idle/(1-idle)` 计入真实人力成本与资金占用，不能用名义价差当毛利。
- 工资月月刚性支出，结算周期超过当前生效的 `billingAlertDays` 阈值（见文末公司口径摘要）务必提示峰值净垫资压力并推 `tm.monthlyTimesheet`。
- 正式联审请调用 `deals_audit_workflow`（`wf-tm-utilization-rate-audit`）：并行核验单价封顶与闲置垫薪后由宿主纯代码裁判。
