---
name: archetype-trade-epc
---

# 贸易与设备集成（Layer 2 伴生模板覆写口径）

本口径来自管理员显式安装的 Layer 2 伴生模板：

1. 净利率底线抬升至 `floorNetMarginBps=900`（9.00%）。
2. 自动计入 `companion-freight-insurance`（伴生货运保险预提，按不含税收入 50bps）。
3. 交付前必须额外执行轻流程 `wf-companion-epc-margin-guard` 复核货运险与厂商返点书面锁价。
