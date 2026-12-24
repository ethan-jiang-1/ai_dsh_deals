---
name: archetype-milestone-mfg
description: 定制生产/研发里程碑单型心法：NRE 摊销、保本起订量 MOQ 锁定、良率损耗与备料垫资守门。
disable-model-invocation: true
user-invocable: true
---

# 05 定制生产 / 研发里程碑（milestone-mfg）

## 识别边界
- 强特征：一次性研发/开模费（NRE）+ 单台报价/BOM/加工费 + 不良率 + 订单起订量 `orderQty`。
- 改判：若无 NRE 研发开模且纯标准品转卖，改判 `trade-epc`。

## 必查坑位
- 决不把客户口头预计量当保底订单；`moqBindingClause` 为假时必谈 `mfg.bindMoq`。
- 算账后建议调用 `deals_archetypes` 的 `stress` 动作执行 40%/70%/100%/130% 提货压力扫盘（零 LLM 确定性管线）。
- 良率损耗与备料前置天数直接决定毛利与峰值垫资。
- 正式联审请调用 `deals_audit_workflow`（`wf-mfg-moq-tooling-audit`）：并行核验 MOQ/NRE 锁约与良率备料后由宿主纯代码裁判。
