---
name: archetype-trade-epc
description: 设备分销/背靠背贸易单型心法：进销项税对账、返点锁约门禁与账期错配垫资控制。
disable-model-invocation: true
user-invocable: true
---

# 02 设备分销 / 背靠背贸易（trade-epc）

## 识别边界
- 强特征：采购成本占绝对大头、厂商返点、上下游预付/账期差。
- 改判：含大比例定制开发或多年运维时，拆入 `composite`。

## 必查坑位
- 未签书面返点函前，返点严格按 0 计入底线利润。
- 必须同时核对净利率与峰值净垫资；上游先付下游晚收最易压垮现金流。
