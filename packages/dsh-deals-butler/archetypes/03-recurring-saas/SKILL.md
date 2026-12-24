---
name: archetype-recurring-saas
description: 订阅/续费/托管运维单型心法：首年现金缺口、静态回本周期与续约锁死校验。
disable-model-invocation: true
user-invocable: true
---

# 03 订阅 / 续费 / 托管运维（recurring-saas）

## 识别边界
- 强特征：席位/年费订阅、实施与获客前置成本、计费频率与续约锁定。

## 必查坑位
- 允许每年末无责解约时，有效合同年限只能按 1 年核算。
- 重点核查回本周期（月）与首年现金谷底，避免被多年名义收入迷惑。
- 正式联审请调用 `deals_audit_workflow`（`wf-saas-retention-sla-audit`）：并行核验多年锁约与实施 SLA 边界后由宿主纯代码裁判。
