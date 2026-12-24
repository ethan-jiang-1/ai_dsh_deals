---
name: archetype-composite
description: 混合拆包大单心法：子包独立核算、严防未锁约年费补贴硬件亏损、主从合同与独立回款节点。
disable-model-invocation: true
user-invocable: true
---

# 06a 混合拆包大单（composite）

## 识别边界
- 强特征：同一项目含 ≥2 个不同商业逻辑的子包（如设备贸易 + 定制实施 + 多年运维）。
- 改判：若仅有一个主包且附带费用可简单归入成本，回归 #01–#05 单型。

## 必查坑位
- 永远并列报出「名义合计数」与「合同实锁数」；主判严防用未锁约子包掩盖硬件亏损。
- 亏损子包与未锁约子包并存时，必谈 `composite.masterSubContract` 与 `composite.separateMilestones`。
- 明确硬件返修与软件 SLA 边界，避免终验互相卡壳。
- 需多角色并行拆包核验锁约原文与子包风险时，调用 `deals_audit_workflow`（`workflowId: "wf-composite-parallel-audit"`，先 `mode: "dry-run"` 预演）。
