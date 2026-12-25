---
name: archetype-fixed-delivery
description: 定制交付/工程项目单型心法：四类成本、范围边界、历史人天偏差与质保垫资守门。
disable-model-invocation: true
user-invocable: true
---

# 01 定制交付 / 工程项目（fixed-delivery）

## 识别边界
- 强特征：一口价总包、明确实施人天、质保年数、范围边界条款。
- 改判：若同时含独立硬件贸易包或未锁约多年维保包，改判 `composite`。

## 必查坑位
- 估算人天低于历史同类项目当前生效的历史偏差阈值（见 `deals_quote` 回显的 `historyDeviationThresholdBps`）时，务必提示核对工期与交付范围。
- 质保超出标准年限或范围边界未书面写清时，必须列为必谈条款。
- 增值税本身不计成本，仅按增值税额计的附加税费计入成本。
- 正式联审请调用 `deals_audit_workflow`（`wf-fixed-delivery-sow-audit`）：并行核验范围锁约与付款质保后由宿主纯代码裁判。
