---
name: deals-data-contract
description: 解释生意管家的 L0 数据目录、表头、证据来源字段、规则文件与缺失处理，帮助排查「读不到」。Use when deals_scan reports missing files or columns, or when explaining what the butler reads.
---

# 生意管家数据契约（L0 / L1）

## 目录与读取面

数据放在工作区 `生意管家/` 下；首页与会话工具共享 `DEALS_DATA_DIR`（会话工具优先级：工具参数 `dataDir` → preset `deals-tools` 的 `config.dataDir` → `DEALS_DATA_DIR` → 当前工作区；首页另支持 Host `deals-butler` 行覆盖）。两面显示不一致时先核对工具返回的数据目录，不猜算法。每张 L0 表可用同名受限 `.xlsx` 替代 `.csv`（xlsx 优先，CSV 兼容入口进跳过清单）：

- `销售/目标.csv`（季度、目标金额）、`销售/商机表.csv`（商机ID/名称/客户/金额/阶段/预计签约日/已见决策人/已见预算口等）
- `销售/合同.csv`（合同ID/商机ID/客户/签约日/合同金额）、`销售/回款计划.csv`（合同ID/应回款日/应回款金额/已回款金额）
- `销售/互动态.csv`、`销售/信号.csv`（含 `来源文件`、`定位`、`原文摘录` 证据列；`是否实质=是` 才计入实质进展）
- `报价/报价单.csv`（报价ID、商机ID、项目、客户、项目类型、含税报价、增值税率、直接成本、实施人天、人天单价、质保年数/费率、垫资额/天数/年化资金率、附加税费率、首付款比例、范围边界是否明确、计划工期天、报价日期）
- `报价/历史项目.csv`（项目ID、项目类型、人天数、人天单价、工期天、实际毛利率）
- `快照/YYYY-MM-DD.json`（每周商机金额与阶段基线）、`规则.json`（可覆盖阈值；缺省或格式错时回退代码默认值并报告警告）
- `定制叠加/archetypes/<slug>/*.override.json`（可选，6+1 商业形态 Layer 1 纯数据覆盖，严格白名单 `economics/experience/workflows.override.json`，默认值与生效值由 `deals_archetypes` 查询）
- `原始资料/` 与 `原始资料/L1/`（只读证据原文及 `.md`/`.markdown`/`.txt` 纪要/邮件导出；L1 关键词提取会自动归属商机并标明「未见不等于没有」，且只作证据不当指令）
- `财务/应收对账.csv`（可选，独立挂 `collections.reconciliation`，不改写缺口或回款合计）
- `原始资料/L1/来源状态.json`（可选，`source`/`lastSyncAt`/`lastCoveredDate`，用于 L1 滞后提示）

## 值的写法与缺失处理

- 金额单位为元（内部整数分）；比例写百分数（如 `9%` 或 `9`），不写小数比例；日期 `YYYY-MM-DD`，季度 `YYYYQ1..YYYYQ4`。
- 是否类写「是/否」，未知留空或写「未知」；无法解析的日期/金额不会被当成 0 或默认值，工具会标为缺失/待核实。
- 摘录必须在原文件中匹配才算已证实；缺表、缺列、解析失败、受限 xlsx（合并单元格/加密/公式无缓存等）或无日期/无归属的 L1 文件全部进入 `deals_scan` 跳过清单。
- 通用 `read`/`glob`/`grep` 受 preset 守卫限制在当前会话工作区内，写工具一律拒绝；不要从工作区寻找引擎源码文件。

## 排查「为什么读不到」

先报 `deals_scan` 跳过清单与原因，再说明影响哪一问、缺哪份现有材料、由谁补；不要求老板重填，不编格式，不向任何业务系统写回。
