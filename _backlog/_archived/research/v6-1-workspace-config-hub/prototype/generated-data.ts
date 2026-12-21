// Auto-generated from deals-workspace/生意管家 via real engine.
// Do not edit by hand; rerun `node _backlog/research/v6-1-workspace-config-hub/prototype/build.ts`.
export const V61_SNAPSHOT = {
  "asOf": "2026-12-21",
  "quarter": "2026Q4",
  "generatedAt": "2026-12-21T08:58:40.006Z",
  "demo": true,
  "rulesSource": {
    "file": "规则.json",
    "status": "read",
    "bytes": 439,
    "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
    "modifiedAt": "2026-12-16T18:30:18.211Z"
  },
  "effectiveRules": {
    "stageProbabilitiesBps": {
      "线索": 1000,
      "初步接触": 2000,
      "需求确认": 3500,
      "方案报价": 5000,
      "商务谈判": 7000,
      "已中标待签约": 9000,
      "已签约": 10000,
      "丢单": 0
    },
    "highConfidenceMinBps": 6000,
    "risk": {
      "stagnationDays": 21,
      "signalWindowDays": 90,
      "promiseBubbleDays": 14,
      "pipelineIncreaseBps": 1500,
      "healthRiskMinRisks": 3
    },
    "quote": {
      "floorMarginBps": 1200,
      "targetMarginBps": 1800,
      "maxStandardWarrantyYears": 2,
      "minAdvanceRatioBps": 3000,
      "fundingDaysAlert": 120,
      "historyDeviationThresholdBps": 1500,
      "minHistoricalSamples": 2
    }
  },
  "rulesOverrides": {
    "highConfidenceMinBps": 6000,
    "risk": {
      "stagnationDays": 21,
      "signalWindowDays": 90,
      "promiseBubbleDays": 14,
      "pipelineIncreaseBps": 1500,
      "healthRiskMinRisks": 3
    },
    "quote": {
      "floorMarginBps": 1200,
      "targetMarginBps": 1800,
      "maxStandardWarrantyYears": 2,
      "minAdvanceRatioBps": 3000,
      "fundingDaysAlert": 120,
      "historyDeviationThresholdBps": 1500,
      "minHistoricalSamples": 2
    }
  },
  "overview": {
    "figures": {
      "targetCents": 4000000000,
      "signedCents": 1150000000,
      "highConfidenceCents": 2000000000,
      "gapCents": 850000000,
      "confidence": {
        "target": "已证实",
        "signed": "已证实",
        "highConfidence": "推断",
        "gap": "推断"
      }
    },
    "thresholdPreviewPool": [
      {
        "expectedCloseDate": "2026-12-28",
        "stage": "商务谈判",
        "amountCents": 1200000000
      },
      {
        "expectedCloseDate": "2026-12-31",
        "stage": "方案报价",
        "amountCents": 900000000
      },
      {
        "expectedCloseDate": "2027-01-15",
        "stage": "需求确认",
        "amountCents": 700000000
      },
      {
        "expectedCloseDate": "2026-12-20",
        "stage": "商务谈判",
        "amountCents": 600000000
      },
      {
        "expectedCloseDate": "2026-12-22",
        "stage": "方案报价",
        "amountCents": 400000000
      },
      {
        "expectedCloseDate": "2026-12-26",
        "stage": "方案报价",
        "amountCents": 300000000
      },
      {
        "expectedCloseDate": "2026-12-19",
        "stage": "已中标待签约",
        "amountCents": 200000000
      }
    ],
    "collections": {
      "available": true,
      "partial": false,
      "dueCents": 655000000,
      "receivedCents": 340000000,
      "outstandingCents": 315000000,
      "overdueCents": 75000000,
      "evidence": [
        {
          "kind": "table",
          "file": "销售/回款计划.csv",
          "locator": "第 2 行",
          "excerpt": "合同ID=HT-2026-041；应回款日=2026-11-30；应回款金额=2400000；已回款金额=2400000",
          "verified": true,
          "evidenceId": "ev_d61453cfc5c49c3b250a"
        },
        {
          "kind": "table",
          "file": "销售/回款计划.csv",
          "locator": "第 3 行",
          "excerpt": "合同ID=HT-2026-041；应回款日=2026-12-31；应回款金额=2400000；已回款金额=0",
          "verified": true,
          "evidenceId": "ev_d1d67784a3022100c9a6"
        },
        {
          "kind": "table",
          "file": "销售/回款计划.csv",
          "locator": "第 4 行",
          "excerpt": "合同ID=HT-2026-047；应回款日=2026-12-15；应回款金额=1750000；已回款金额=1000000",
          "verified": true,
          "evidenceId": "ev_c2a97cd9adc093a2409f"
        }
      ],
      "items": [
        {
          "contractId": "HT-2026-041",
          "customer": "华辰集团",
          "dueDate": "2026-11-30",
          "dueCents": 240000000,
          "receivedCents": 240000000,
          "outstandingCents": 0,
          "overdue": false,
          "overdueDays": 0,
          "evidence": [
            {
              "kind": "table",
              "file": "销售/回款计划.csv",
              "locator": "第 2 行",
              "excerpt": "合同ID=HT-2026-041；应回款日=2026-11-30；应回款金额=2400000；已回款金额=2400000",
              "verified": true,
              "evidenceId": "ev_d61453cfc5c49c3b250a"
            }
          ]
        },
        {
          "contractId": "HT-2026-041",
          "customer": "华辰集团",
          "dueDate": "2026-12-31",
          "dueCents": 240000000,
          "receivedCents": 0,
          "outstandingCents": 240000000,
          "overdue": false,
          "overdueDays": 0,
          "evidence": [
            {
              "kind": "table",
              "file": "销售/回款计划.csv",
              "locator": "第 3 行",
              "excerpt": "合同ID=HT-2026-041；应回款日=2026-12-31；应回款金额=2400000；已回款金额=0",
              "verified": true,
              "evidenceId": "ev_d1d67784a3022100c9a6"
            }
          ]
        },
        {
          "contractId": "HT-2026-047",
          "customer": "宁海化工",
          "dueDate": "2026-12-15",
          "dueCents": 175000000,
          "receivedCents": 100000000,
          "outstandingCents": 75000000,
          "overdue": true,
          "overdueDays": 6,
          "evidence": [
            {
              "kind": "table",
              "file": "销售/回款计划.csv",
              "locator": "第 4 行",
              "excerpt": "合同ID=HT-2026-047；应回款日=2026-12-15；应回款金额=1750000；已回款金额=1000000",
              "verified": true,
              "evidenceId": "ev_c2a97cd9adc093a2409f"
            }
          ]
        }
      ]
    },
    "weekOverWeek": {
      "available": true,
      "baselineFile": "快照/2026-12-10.json",
      "baselineCapturedAt": "2026-12-10",
      "changes": [
        {
          "opportunityId": "OPP-1101",
          "name": "江北机场智慧运维一期",
          "field": "金额",
          "fromCents": 1000000000,
          "toCents": 1200000000,
          "deltaCents": 200000000,
          "reason": "客户口头把二期纳入本期，尚未上会确认",
          "evidence": [
            {
              "kind": "table",
              "file": "销售/商机表.csv",
              "locator": "第 2 行",
              "excerpt": "商机ID=OPP-1101；金额=12000000；金额变化原因=客户口头把二期纳入本期，尚未上会确认",
              "verified": true,
              "evidenceId": "ev_861293ba787a1de98674"
            },
            {
              "kind": "snapshot",
              "file": "快照/2026-12-10.json",
              "locator": "opportunities.OPP-1101",
              "excerpt": "金额=1000000000 分；阶段=商务谈判",
              "verified": true,
              "evidenceId": "ev_a04d0ebc79449c05d8fd"
            }
          ]
        },
        {
          "opportunityId": "OPP-1102",
          "name": "岚山港设备数字孪生",
          "field": "金额",
          "fromCents": 1000000000,
          "toCents": 900000000,
          "deltaCents": -100000000,
          "reason": "客户主动缩减一期范围",
          "evidence": [
            {
              "kind": "table",
              "file": "销售/商机表.csv",
              "locator": "第 3 行",
              "excerpt": "商机ID=OPP-1102；金额=9000000；金额变化原因=客户主动缩减一期范围",
              "verified": true,
              "evidenceId": "ev_35f635707be2f4035c85"
            },
            {
              "kind": "snapshot",
              "file": "快照/2026-12-10.json",
              "locator": "opportunities.OPP-1102",
              "excerpt": "金额=1000000000 分；阶段=方案报价",
              "verified": true,
              "evidenceId": "ev_f284fe2ebf2078401cb3"
            }
          ]
        }
      ]
    },
    "unknowns": [],
    "assumptions": [
      "季度：2026Q4；已签按签约日在本季的合同统计。",
      "高置信在途：预计签约日在本季且阶段概率 ≥ 6000 bps 的在途商机金额，属于推断。",
      "缺口 = 本季目标 - 已签 - 高置信在途。",
      "阶段概率（bps）：线索=1000，初步接触=2000，需求确认=3500，方案报价=5000，商务谈判=7000，已中标待签约=9000，已签约=10000，丢单=0"
    ]
  },
  "health": {
    "attentionCount": 4,
    "unknowns": [],
    "assumptions": [
      "进度停滞：最近一次实质接触距 2026-12-21 超过 21 天。",
      "竞品渗透：最近 90 天内信号表出现「竞品提及」或「比价」。",
      "关键人失联：最近 90 天内信号表出现「关键人失联」。",
      "承诺泡沫：最新「销售承诺」之后没有「事实进展」，且已过 14 天。",
      "Pipeline 虚高：对比上一份快照，金额涨幅 ≥ 1500 bps 且阶段未推进。",
      "决策链缺口：已见决策人或已见预算口为「否」。",
      "健康度：已发现风险达到 3 项为危险，少于该数为观察；无任何已发现风险但有待核实为待核实，否则为健康。",
      "风险结论只采用通过原文摘录校验的证据；给不出证据的风险降至待核实。"
    ]
  },
  "quotes": {
    "rejectCount": 1,
    "unknowns": [],
    "assumptions": [
      "口径日期：2026-12-21；报价按含税口径输入。",
      "不含税收入 = 含税报价 / (1 + 增值税率)；增值税本身不作为成本，只把按增值税额计的附加税费计入成本。",
      "直接成本与人天成本按不含税口径；质保成本 = 不含税收入 × 质保费率 × 质保年数；资金成本 = 平均垫资额 × 年化资金成本率 × 垫资天数 / 365。",
      "真实毛利率 = (不含税收入 - 四类成本) / 不含税收入；所有金额与比例用整数分和基点计算，四舍五入。",
      "底线毛利率 12.00%，目标毛利率 18.00%；标准质保 2 年，首付款下限 30.00%，垫资提醒 120 天，历史偏差阈值 15.00%。"
    ]
  },
  "lineage": {
    "tables": [
      {
        "file": "销售/目标.csv",
        "format": "csv",
        "rows": 2
      },
      {
        "file": "销售/商机表.csv",
        "format": "csv",
        "rows": 7
      },
      {
        "file": "销售/合同.csv",
        "format": "csv",
        "rows": 3
      },
      {
        "file": "销售/回款计划.csv",
        "format": "csv",
        "rows": 4
      },
      {
        "file": "销售/互动态.csv",
        "format": "csv",
        "rows": 7
      },
      {
        "file": "销售/信号.csv",
        "format": "csv",
        "rows": 5
      },
      {
        "file": "报价/报价单.csv",
        "format": "csv",
        "rows": 1
      },
      {
        "file": "报价/历史项目.csv",
        "format": "csv",
        "rows": 4
      }
    ],
    "docs": [
      {
        "file": "原始资料/2026-11-03-岚山港-方案交流.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-11-18-锦程物流-方案沟通.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-11-25-岚山港-竞品邮件.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-11-28-岚山港-承诺邮件.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-11-28-岚山港-比价邮件.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-11-30-海川新材-离职通知.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-12-01-海川新材-电话纪要.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-12-12-江北机场-标前沟通.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-12-14-青禾食品-中标确认.md",
        "sourceType": "document"
      },
      {
        "file": "原始资料/2026-12-15-北岸医院-合同沟通.md",
        "sourceType": "document"
      }
    ],
    "snapshots": [
      {
        "file": "快照/2026-12-10.json"
      }
    ],
    "skipped": []
  }
} as const;
