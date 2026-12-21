// AUTO-GENERATED from deals-workspace/生意管家 via buildHomeSnapshot, readOriginalEvidence & loadRules.
// Do not edit by hand; rerun `node _backlog/research/executive-shell-and-workbench-ux/prototype/extract-snapshot.ts` or `build.ts`.
export const REAL_SNAPSHOT = {
  "schemaVersion": 1,
  "generatedAt": "2026-12-20T15:49:57.738Z",
  "asOf": "2026-12-18",
  "quarter": "2026Q4",
  "dataDir": "deals-workspace/生意管家",
  "demo": true,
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
  "freshness": {
    "available": false,
    "file": "原始资料/L1/来源状态.json",
    "lagDays": 0
  },
  "overview": {
    "question": "钱够不够",
    "asOf": "2026-12-18",
    "quarter": "2026Q4",
    "headline": "本季目标 ¥40,000,000；已签 ¥11,500,000，高置信在途 ¥20,000,000，缺口 ¥8,500,000。缺口候选（按金额，不代表最终会签）：岚山港设备数字孪生、锦程物流调度升级、远达化工安全大脑。",
    "confidence": "推断",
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
    "figureEvidence": {
      "target": [
        {
          "kind": "table",
          "file": "销售/目标.csv",
          "locator": "第 3 行",
          "excerpt": "季度=2026Q4；目标金额=40000000",
          "verified": true,
          "evidenceId": "ev_6ed68330368fa99bfe6a"
        }
      ],
      "signed": [
        {
          "kind": "table",
          "file": "销售/合同.csv",
          "locator": "第 3 行",
          "excerpt": "合同ID=HT-2026-041；签约日=2026-10-15；合同金额=8000000",
          "verified": true,
          "evidenceId": "ev_754e2cc28f8bc8ac84f5"
        },
        {
          "kind": "table",
          "file": "销售/合同.csv",
          "locator": "第 4 行",
          "excerpt": "合同ID=HT-2026-047；签约日=2026-11-28；合同金额=3500000",
          "verified": true,
          "evidenceId": "ev_4b0cd565e7e0734de324"
        }
      ],
      "highConfidence": [
        {
          "kind": "table",
          "file": "销售/商机表.csv",
          "locator": "第 2 行",
          "excerpt": "商机ID=OPP-1101；商机名称=江北机场智慧运维一期；金额=12000000；阶段=商务谈判",
          "verified": true,
          "evidenceId": "ev_1853b60dedaf7bff00ad"
        },
        {
          "kind": "table",
          "file": "销售/商机表.csv",
          "locator": "第 5 行",
          "excerpt": "商机ID=OPP-1104；商机名称=北岸医院后勤一体化；金额=6000000；阶段=商务谈判",
          "verified": true,
          "evidenceId": "ev_99fb4b47fa33a90ea59a"
        },
        {
          "kind": "table",
          "file": "销售/商机表.csv",
          "locator": "第 8 行",
          "excerpt": "商机ID=OPP-1107；商机名称=青禾食品产线数字化一期；金额=2000000；阶段=已中标待签约",
          "verified": true,
          "evidenceId": "ev_b2bdd7ed0245315859ee"
        }
      ],
      "gap": []
    },
    "gapCoverage": {
      "neededCents": 850000000,
      "deals": [
        {
          "opportunityId": "OPP-1102",
          "name": "岚山港设备数字孪生",
          "amountCents": 900000000,
          "stage": "方案报价",
          "probabilityBps": 5000,
          "missingCondition": "预算口未确认；方案范围未锁定；决策人未见",
          "evidence": [
            {
              "kind": "table",
              "file": "销售/商机表.csv",
              "locator": "第 3 行",
              "excerpt": "商机ID=OPP-1102；商机名称=岚山港设备数字孪生；金额=9000000；阶段=方案报价；还差什么=预算口未确认；方案范围未锁定；决策人未见",
              "verified": true,
              "evidenceId": "ev_a5118f9c8d7854c5918d"
            }
          ]
        },
        {
          "opportunityId": "OPP-1105",
          "name": "锦程物流调度升级",
          "amountCents": 400000000,
          "stage": "方案报价",
          "probabilityBps": 5000,
          "missingCondition": "质保年限待谈；采购流程未走",
          "evidence": [
            {
              "kind": "table",
              "file": "销售/商机表.csv",
              "locator": "第 6 行",
              "excerpt": "商机ID=OPP-1105；商机名称=锦程物流调度升级；金额=4000000；阶段=方案报价；还差什么=质保年限待谈；采购流程未走",
              "verified": true,
              "evidenceId": "ev_a391f106533b8aa3ca23"
            }
          ]
        },
        {
          "opportunityId": "OPP-1106",
          "name": "远达化工安全大脑",
          "amountCents": 300000000,
          "stage": "方案报价",
          "probabilityBps": 5000,
          "missingCondition": "招标准入资质未确认；技术交流刚启动",
          "evidence": [
            {
              "kind": "table",
              "file": "销售/商机表.csv",
              "locator": "第 7 行",
              "excerpt": "商机ID=OPP-1106；商机名称=远达化工安全大脑；金额=3000000；阶段=方案报价；还差什么=招标准入资质未确认；技术交流刚启动",
              "verified": true,
              "evidenceId": "ev_874d587f4e6840783d69"
            }
          ]
        }
      ],
      "candidateCount": 3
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
          "overdueDays": 3,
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
    "unknowns": [],
    "assumptions": [
      "季度：2026Q4；已签按签约日在本季的合同统计。",
      "高置信在途：预计签约日在本季且阶段概率 ≥ 6000 bps 的在途商机金额，属于推断。",
      "缺口 = 本季目标 - 已签 - 高置信在途。",
      "阶段概率（bps）：线索=1000，初步接触=2000，需求确认=3500，方案报价=5000，商务谈判=7000，已中标待签约=9000，已签约=10000，丢单=0"
    ],
    "sources": {
      "read": [
        {
          "file": "销售/目标.csv",
          "kind": "table",
          "rows": 2,
          "bytes": 52,
          "sha256": "a8730b26bafa9ffa139d5282c88fbf8af5c423a682dd238563526b1fd191bc06",
          "modifiedAt": "2026-12-16T18:19:58.989Z"
        },
        {
          "file": "销售/商机表.csv",
          "kind": "table",
          "rows": 7,
          "bytes": 1345,
          "sha256": "262cf16c8c3f133142a42056558c501be97c3baa5bf0403b6cb25b0fb9ac1e23",
          "modifiedAt": "2026-12-16T18:19:59.003Z"
        },
        {
          "file": "销售/合同.csv",
          "kind": "table",
          "rows": 3,
          "bytes": 311,
          "sha256": "8d2455a8e40950e91415f5bf108bd17728ac0d9544d961a60113fba718bf8c26",
          "modifiedAt": "2026-12-16T18:19:58.994Z"
        },
        {
          "file": "销售/回款计划.csv",
          "kind": "table",
          "rows": 4,
          "bytes": 198,
          "sha256": "bcd59e1f71d853bd48e5caf79dce28febe6ee2040224e66441377be63077cc1f",
          "modifiedAt": "2026-12-16T18:19:58.998Z"
        },
        {
          "file": "规则.json",
          "kind": "rules",
          "bytes": 439,
          "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
          "modifiedAt": "2026-12-16T18:30:18.211Z"
        },
        {
          "file": "快照/2026-12-10.json",
          "kind": "snapshot",
          "capturedAt": "2026-12-10",
          "opportunities": 7,
          "bytes": 616,
          "sha256": "4f8965e2d528969eee5a680ea20175529a256b29c552f7d1849f1f691fbc6625",
          "modifiedAt": "2026-12-16T18:19:59.027Z"
        }
      ],
      "skipped": []
    },
    "rulesSource": {
      "file": "规则.json",
      "status": "read",
      "bytes": 439,
      "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
      "modifiedAt": "2026-12-16T18:30:18.211Z"
    },
    "rulesWarnings": []
  },
  "health": {
    "question": "哪单要出事",
    "asOf": "2026-12-18",
    "headline": "7 单中 4 单有已发现风险，最需要关注：岚山港设备数字孪生（4 项）、锦程物流调度升级（2 项）、海川新材智能工厂（1 项）；另有 1 单材料不足待核实。",
    "confidence": "推断",
    "checkedCount": 7,
    "opportunityTableRead": true,
    "requestedOpportunityId": null,
    "requestedOpportunityFound": null,
    "flaggedDealCount": 4,
    "unknownDealCount": 1,
    "filter": null,
    "attention": [
      {
        "opportunityId": "OPP-1102",
        "name": "岚山港设备数字孪生",
        "customer": "岚山港",
        "owner": "周敏",
        "amountCents": 900000000,
        "stage": "方案报价",
        "expectedCloseDate": "2026-12-31",
        "health": {
          "label": "危险",
          "flaggedCount": 4,
          "unknownCount": 0
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "最近一次标为实质接触的日期已超过停滞阈值。",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-03-岚山港-方案交流.md",
                "locator": "第 2 段",
                "excerpt": "方案框架已确认，下一步等客户内部立项。",
                "verified": true,
                "evidenceId": "ev_556a778f0fcf4a35c5fc"
              }
            ],
            "detail": "最近一次实质接触在 2026-11-03，距 2026-12-18 已 45 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "已发现",
            "confidence": "已证实",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-28-岚山港-比价邮件.md",
                "locator": "第 1 段",
                "excerpt": "客户开始比较两家报价，希望我们说明差异。",
                "verified": true,
                "evidenceId": "ev_20d5508b1109adbf22dd"
              },
              {
                "kind": "document",
                "file": "原始资料/2026-11-25-岚山港-竞品邮件.md",
                "locator": "第 1 段",
                "excerpt": "客户提到友商云枢已进入第二期交流。",
                "verified": true,
                "evidenceId": "ev_58704419caea9e897e87"
              }
            ],
            "detail": "出现友商提及或比价：2026-11-28 比价；2026-11-25 竞品提及。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "承诺之后没有事实进展信号，且超过观察窗。",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-28-岚山港-承诺邮件.md",
                "locator": "第 1 段",
                "excerpt": "我们承诺月底前给出最终方案。",
                "verified": true,
                "evidenceId": "ev_3443345b239486a87950"
              }
            ],
            "detail": "最新销售承诺在 2026-11-28（「月底前给最终方案」），之后未见事实进展；距 2026-12-18 已 20 天（阈值 14 天）。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 3 行",
                "excerpt": "商机ID=OPP-1102；金额=9000000；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_1ef83d03e1733a64bef1"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1102",
                "excerpt": "金额=1000000000 分；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_f284fe2ebf2078401cb3"
              }
            ],
            "detail": "金额从 ¥10,000,000 变为 ¥9,000,000（-1000 bps），阶段从「方案报价」到「方案报价」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "商机表的字段标明相应决策角色尚未见到。",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 3 行",
                "excerpt": "商机ID=OPP-1102；已见决策人=否；已见预算口=否",
                "verified": true,
                "evidenceId": "ev_a8ccb31facd356470019"
              }
            ],
            "detail": "尚未见到：拍板人、预算口。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 3 行",
            "excerpt": "商机ID=OPP-1102；商机名称=岚山港设备数字孪生；金额=9000000；阶段=方案报价；预计签约日=2026-12-31",
            "verified": true,
            "evidenceId": "ev_ba165c5f802e7acf8ab0"
          }
        ],
        "unknowns": []
      },
      {
        "opportunityId": "OPP-1105",
        "name": "锦程物流调度升级",
        "customer": "锦程物流",
        "owner": "李想",
        "amountCents": 400000000,
        "stage": "方案报价",
        "expectedCloseDate": "2026-12-22",
        "health": {
          "label": "观察",
          "flaggedCount": 2,
          "unknownCount": 0
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "最近一次标为实质接触的日期已超过停滞阈值。",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-18-锦程物流-方案沟通.md",
                "locator": "第 1 段",
                "excerpt": "技术方案通过，客户内部采购流程尚未启动。",
                "verified": true,
                "evidenceId": "ev_a1c11b98451b41315670"
              }
            ],
            "detail": "最近一次实质接触在 2026-11-18，距 2026-12-18 已 30 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 6 行",
                "excerpt": "商机ID=OPP-1105；金额=4000000；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_e5976b0bf362dd3ae739"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1105",
                "excerpt": "金额=400000000 分；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_62864f6ae883faf42885"
              }
            ],
            "detail": "金额从 ¥4,000,000 变为 ¥4,000,000（+0 bps），阶段从「方案报价」到「方案报价」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "商机表的字段标明相应决策角色尚未见到。",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 6 行",
                "excerpt": "商机ID=OPP-1105；已见决策人=否；已见预算口=是",
                "verified": true,
                "evidenceId": "ev_1c9d90d8f2c39d291056"
              }
            ],
            "detail": "尚未见到：拍板人。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 6 行",
            "excerpt": "商机ID=OPP-1105；商机名称=锦程物流调度升级；金额=4000000；阶段=方案报价；预计签约日=2026-12-22",
            "verified": true,
            "evidenceId": "ev_1c5e4402de39b971d182"
          }
        ],
        "unknowns": []
      },
      {
        "opportunityId": "OPP-1103",
        "name": "海川新材智能工厂",
        "customer": "海川新材",
        "owner": "李想",
        "amountCents": 700000000,
        "stage": "需求确认",
        "expectedCloseDate": "2027-01-15",
        "health": {
          "label": "观察",
          "flaggedCount": 1,
          "unknownCount": 1
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-12-01-海川新材-电话纪要.md",
                "locator": "第 1 段",
                "excerpt": "客户确认原对接人已离职，新接口人还在安排。",
                "verified": true,
                "evidenceId": "ev_cfcaed6a01de4c504650"
              }
            ],
            "detail": "最近一次实质接触在 2026-12-01，距 2026-12-18 已 17 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "已发现",
            "confidence": "已证实",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-30-海川新材-离职通知.md",
                "locator": "第 1 段",
                "excerpt": "原项目对接人已离职，新接口人尚未确定。",
                "verified": true,
                "evidenceId": "ev_a63cc2ffb73bef8de659"
              }
            ],
            "detail": "出现关键人失联信号：2026-11-30 关键人失联。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 4 行",
                "excerpt": "商机ID=OPP-1103；金额=7000000；阶段=需求确认",
                "verified": true,
                "evidenceId": "ev_698859ad66369d0228ab"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1103",
                "excerpt": "金额=700000000 分；阶段=需求确认",
                "verified": true,
                "evidenceId": "ev_67b0482c002d70856a89"
              }
            ],
            "detail": "金额从 ¥7,000,000 变为 ¥7,000,000（+0 bps），阶段从「需求确认」到「需求确认」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "待核实",
            "confidence": "缺失",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 4 行",
                "excerpt": "商机ID=OPP-1103；已见决策人=未知；已见预算口=未知",
                "verified": true,
                "evidenceId": "ev_7f8664fab911780cc5e1"
              }
            ],
            "detail": "拍板人、预算口字段未填写，无法判断决策链是否完整。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 4 行",
            "excerpt": "商机ID=OPP-1103；商机名称=海川新材智能工厂；金额=7000000；阶段=需求确认；预计签约日=2027-01-15",
            "verified": true,
            "evidenceId": "ev_3d7a7b5ca40919096d92"
          }
        ],
        "unknowns": [
          "决策链缺口：拍板人、预算口字段未填写，无法判断决策链是否完整。"
        ]
      },
      {
        "opportunityId": "OPP-1101",
        "name": "江北机场智慧运维一期",
        "customer": "江北机场",
        "owner": "周敏",
        "amountCents": 1200000000,
        "stage": "商务谈判",
        "expectedCloseDate": "2026-12-28",
        "health": {
          "label": "观察",
          "flaggedCount": 1,
          "unknownCount": 0
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-12-12-江北机场-标前沟通.md",
                "locator": "第 2 段",
                "excerpt": "评标结果预计下周出，控股领导会签仍需时间。",
                "verified": true,
                "evidenceId": "ev_2bfa435fd60e42e47c2c"
              }
            ],
            "detail": "最近一次实质接触在 2026-12-12，距 2026-12-18 已 6 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "金额涨幅达到阈值，但阶段没有向前推进（或退缩）。",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 2 行",
                "excerpt": "商机ID=OPP-1101；金额=12000000；阶段=商务谈判",
                "verified": true,
                "evidenceId": "ev_820c6142f65095d6f600"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1101",
                "excerpt": "金额=1000000000 分；阶段=商务谈判",
                "verified": true,
                "evidenceId": "ev_a04d0ebc79449c05d8fd"
              }
            ],
            "detail": "金额从 ¥10,000,000 变为 ¥12,000,000（+2000 bps），阶段从「商务谈判」到「商务谈判」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 2 行",
                "excerpt": "商机ID=OPP-1101；已见决策人=是；已见预算口=是",
                "verified": true,
                "evidenceId": "ev_5d70900273cc2c9b8e1b"
              }
            ],
            "detail": "已见决策人与预算口。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 2 行",
            "excerpt": "商机ID=OPP-1101；商机名称=江北机场智慧运维一期；金额=12000000；阶段=商务谈判；预计签约日=2026-12-28",
            "verified": true,
            "evidenceId": "ev_26a89e80cb87204cd35a"
          }
        ],
        "unknowns": []
      }
    ],
    "needsVerification": [
      {
        "opportunityId": "OPP-1106",
        "name": "远达化工安全大脑",
        "customer": "远达化工",
        "owner": "王倩",
        "amountCents": 300000000,
        "stage": "方案报价",
        "expectedCloseDate": "2026-12-26",
        "health": {
          "label": "待核实",
          "flaggedCount": 0,
          "unknownCount": 2
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "待核实",
            "confidence": "缺失",
            "detail": "互动态中没有本商机的实质接触记录。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 7 行",
                "excerpt": "商机ID=OPP-1106；金额=3000000；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_e48ba8d5ae900dafcd1f"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1106",
                "excerpt": "金额=300000000 分；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_273390754f4786d87ef8"
              }
            ],
            "detail": "金额从 ¥3,000,000 变为 ¥3,000,000（+0 bps），阶段从「方案报价」到「方案报价」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "待核实",
            "confidence": "缺失",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 7 行",
                "excerpt": "商机ID=OPP-1106；已见决策人=未知；已见预算口=未知",
                "verified": true,
                "evidenceId": "ev_3e3d0b3fa9e24612de91"
              }
            ],
            "detail": "拍板人、预算口字段未填写，无法判断决策链是否完整。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 7 行",
            "excerpt": "商机ID=OPP-1106；商机名称=远达化工安全大脑；金额=3000000；阶段=方案报价；预计签约日=2026-12-26",
            "verified": true,
            "evidenceId": "ev_2a5de30b4edf336a7f7e"
          }
        ],
        "unknowns": [
          "进度停滞：互动态中没有本商机的实质接触记录。",
          "决策链缺口：拍板人、预算口字段未填写，无法判断决策链是否完整。"
        ]
      }
    ],
    "opportunities": [
      {
        "opportunityId": "OPP-1102",
        "name": "岚山港设备数字孪生",
        "customer": "岚山港",
        "owner": "周敏",
        "amountCents": 900000000,
        "stage": "方案报价",
        "expectedCloseDate": "2026-12-31",
        "health": {
          "label": "危险",
          "flaggedCount": 4,
          "unknownCount": 0
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "最近一次标为实质接触的日期已超过停滞阈值。",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-03-岚山港-方案交流.md",
                "locator": "第 2 段",
                "excerpt": "方案框架已确认，下一步等客户内部立项。",
                "verified": true,
                "evidenceId": "ev_556a778f0fcf4a35c5fc"
              }
            ],
            "detail": "最近一次实质接触在 2026-11-03，距 2026-12-18 已 45 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "已发现",
            "confidence": "已证实",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-28-岚山港-比价邮件.md",
                "locator": "第 1 段",
                "excerpt": "客户开始比较两家报价，希望我们说明差异。",
                "verified": true,
                "evidenceId": "ev_20d5508b1109adbf22dd"
              },
              {
                "kind": "document",
                "file": "原始资料/2026-11-25-岚山港-竞品邮件.md",
                "locator": "第 1 段",
                "excerpt": "客户提到友商云枢已进入第二期交流。",
                "verified": true,
                "evidenceId": "ev_58704419caea9e897e87"
              }
            ],
            "detail": "出现友商提及或比价：2026-11-28 比价；2026-11-25 竞品提及。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "承诺之后没有事实进展信号，且超过观察窗。",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-28-岚山港-承诺邮件.md",
                "locator": "第 1 段",
                "excerpt": "我们承诺月底前给出最终方案。",
                "verified": true,
                "evidenceId": "ev_3443345b239486a87950"
              }
            ],
            "detail": "最新销售承诺在 2026-11-28（「月底前给最终方案」），之后未见事实进展；距 2026-12-18 已 20 天（阈值 14 天）。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 3 行",
                "excerpt": "商机ID=OPP-1102；金额=9000000；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_1ef83d03e1733a64bef1"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1102",
                "excerpt": "金额=1000000000 分；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_f284fe2ebf2078401cb3"
              }
            ],
            "detail": "金额从 ¥10,000,000 变为 ¥9,000,000（-1000 bps），阶段从「方案报价」到「方案报价」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "商机表的字段标明相应决策角色尚未见到。",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 3 行",
                "excerpt": "商机ID=OPP-1102；已见决策人=否；已见预算口=否",
                "verified": true,
                "evidenceId": "ev_a8ccb31facd356470019"
              }
            ],
            "detail": "尚未见到：拍板人、预算口。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 3 行",
            "excerpt": "商机ID=OPP-1102；商机名称=岚山港设备数字孪生；金额=9000000；阶段=方案报价；预计签约日=2026-12-31",
            "verified": true,
            "evidenceId": "ev_ba165c5f802e7acf8ab0"
          }
        ],
        "unknowns": []
      },
      {
        "opportunityId": "OPP-1105",
        "name": "锦程物流调度升级",
        "customer": "锦程物流",
        "owner": "李想",
        "amountCents": 400000000,
        "stage": "方案报价",
        "expectedCloseDate": "2026-12-22",
        "health": {
          "label": "观察",
          "flaggedCount": 2,
          "unknownCount": 0
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "最近一次标为实质接触的日期已超过停滞阈值。",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-18-锦程物流-方案沟通.md",
                "locator": "第 1 段",
                "excerpt": "技术方案通过，客户内部采购流程尚未启动。",
                "verified": true,
                "evidenceId": "ev_a1c11b98451b41315670"
              }
            ],
            "detail": "最近一次实质接触在 2026-11-18，距 2026-12-18 已 30 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 6 行",
                "excerpt": "商机ID=OPP-1105；金额=4000000；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_e5976b0bf362dd3ae739"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1105",
                "excerpt": "金额=400000000 分；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_62864f6ae883faf42885"
              }
            ],
            "detail": "金额从 ¥4,000,000 变为 ¥4,000,000（+0 bps），阶段从「方案报价」到「方案报价」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "商机表的字段标明相应决策角色尚未见到。",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 6 行",
                "excerpt": "商机ID=OPP-1105；已见决策人=否；已见预算口=是",
                "verified": true,
                "evidenceId": "ev_1c9d90d8f2c39d291056"
              }
            ],
            "detail": "尚未见到：拍板人。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 6 行",
            "excerpt": "商机ID=OPP-1105；商机名称=锦程物流调度升级；金额=4000000；阶段=方案报价；预计签约日=2026-12-22",
            "verified": true,
            "evidenceId": "ev_1c5e4402de39b971d182"
          }
        ],
        "unknowns": []
      },
      {
        "opportunityId": "OPP-1103",
        "name": "海川新材智能工厂",
        "customer": "海川新材",
        "owner": "李想",
        "amountCents": 700000000,
        "stage": "需求确认",
        "expectedCloseDate": "2027-01-15",
        "health": {
          "label": "观察",
          "flaggedCount": 1,
          "unknownCount": 1
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-12-01-海川新材-电话纪要.md",
                "locator": "第 1 段",
                "excerpt": "客户确认原对接人已离职，新接口人还在安排。",
                "verified": true,
                "evidenceId": "ev_cfcaed6a01de4c504650"
              }
            ],
            "detail": "最近一次实质接触在 2026-12-01，距 2026-12-18 已 17 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "已发现",
            "confidence": "已证实",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-11-30-海川新材-离职通知.md",
                "locator": "第 1 段",
                "excerpt": "原项目对接人已离职，新接口人尚未确定。",
                "verified": true,
                "evidenceId": "ev_a63cc2ffb73bef8de659"
              }
            ],
            "detail": "出现关键人失联信号：2026-11-30 关键人失联。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 4 行",
                "excerpt": "商机ID=OPP-1103；金额=7000000；阶段=需求确认",
                "verified": true,
                "evidenceId": "ev_698859ad66369d0228ab"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1103",
                "excerpt": "金额=700000000 分；阶段=需求确认",
                "verified": true,
                "evidenceId": "ev_67b0482c002d70856a89"
              }
            ],
            "detail": "金额从 ¥7,000,000 变为 ¥7,000,000（+0 bps），阶段从「需求确认」到「需求确认」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "待核实",
            "confidence": "缺失",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 4 行",
                "excerpt": "商机ID=OPP-1103；已见决策人=未知；已见预算口=未知",
                "verified": true,
                "evidenceId": "ev_7f8664fab911780cc5e1"
              }
            ],
            "detail": "拍板人、预算口字段未填写，无法判断决策链是否完整。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 4 行",
            "excerpt": "商机ID=OPP-1103；商机名称=海川新材智能工厂；金额=7000000；阶段=需求确认；预计签约日=2027-01-15",
            "verified": true,
            "evidenceId": "ev_3d7a7b5ca40919096d92"
          }
        ],
        "unknowns": [
          "决策链缺口：拍板人、预算口字段未填写，无法判断决策链是否完整。"
        ]
      },
      {
        "opportunityId": "OPP-1101",
        "name": "江北机场智慧运维一期",
        "customer": "江北机场",
        "owner": "周敏",
        "amountCents": 1200000000,
        "stage": "商务谈判",
        "expectedCloseDate": "2026-12-28",
        "health": {
          "label": "观察",
          "flaggedCount": 1,
          "unknownCount": 0
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-12-12-江北机场-标前沟通.md",
                "locator": "第 2 段",
                "excerpt": "评标结果预计下周出，控股领导会签仍需时间。",
                "verified": true,
                "evidenceId": "ev_2bfa435fd60e42e47c2c"
              }
            ],
            "detail": "最近一次实质接触在 2026-12-12，距 2026-12-18 已 6 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "已发现",
            "confidence": "推断",
            "reasoning": "金额涨幅达到阈值，但阶段没有向前推进（或退缩）。",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 2 行",
                "excerpt": "商机ID=OPP-1101；金额=12000000；阶段=商务谈判",
                "verified": true,
                "evidenceId": "ev_820c6142f65095d6f600"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1101",
                "excerpt": "金额=1000000000 分；阶段=商务谈判",
                "verified": true,
                "evidenceId": "ev_a04d0ebc79449c05d8fd"
              }
            ],
            "detail": "金额从 ¥10,000,000 变为 ¥12,000,000（+2000 bps），阶段从「商务谈判」到「商务谈判」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 2 行",
                "excerpt": "商机ID=OPP-1101；已见决策人=是；已见预算口=是",
                "verified": true,
                "evidenceId": "ev_5d70900273cc2c9b8e1b"
              }
            ],
            "detail": "已见决策人与预算口。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 2 行",
            "excerpt": "商机ID=OPP-1101；商机名称=江北机场智慧运维一期；金额=12000000；阶段=商务谈判；预计签约日=2026-12-28",
            "verified": true,
            "evidenceId": "ev_26a89e80cb87204cd35a"
          }
        ],
        "unknowns": []
      },
      {
        "opportunityId": "OPP-1106",
        "name": "远达化工安全大脑",
        "customer": "远达化工",
        "owner": "王倩",
        "amountCents": 300000000,
        "stage": "方案报价",
        "expectedCloseDate": "2026-12-26",
        "health": {
          "label": "待核实",
          "flaggedCount": 0,
          "unknownCount": 2
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "待核实",
            "confidence": "缺失",
            "detail": "互动态中没有本商机的实质接触记录。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 7 行",
                "excerpt": "商机ID=OPP-1106；金额=3000000；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_e48ba8d5ae900dafcd1f"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1106",
                "excerpt": "金额=300000000 分；阶段=方案报价",
                "verified": true,
                "evidenceId": "ev_273390754f4786d87ef8"
              }
            ],
            "detail": "金额从 ¥3,000,000 变为 ¥3,000,000（+0 bps），阶段从「方案报价」到「方案报价」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "待核实",
            "confidence": "缺失",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 7 行",
                "excerpt": "商机ID=OPP-1106；已见决策人=未知；已见预算口=未知",
                "verified": true,
                "evidenceId": "ev_3e3d0b3fa9e24612de91"
              }
            ],
            "detail": "拍板人、预算口字段未填写，无法判断决策链是否完整。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 7 行",
            "excerpt": "商机ID=OPP-1106；商机名称=远达化工安全大脑；金额=3000000；阶段=方案报价；预计签约日=2026-12-26",
            "verified": true,
            "evidenceId": "ev_2a5de30b4edf336a7f7e"
          }
        ],
        "unknowns": [
          "进度停滞：互动态中没有本商机的实质接触记录。",
          "决策链缺口：拍板人、预算口字段未填写，无法判断决策链是否完整。"
        ]
      },
      {
        "opportunityId": "OPP-1104",
        "name": "北岸医院后勤一体化",
        "customer": "北岸医院",
        "owner": "王倩",
        "amountCents": 600000000,
        "stage": "商务谈判",
        "expectedCloseDate": "2026-12-20",
        "health": {
          "label": "健康",
          "flaggedCount": 0,
          "unknownCount": 0
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-12-15-北岸医院-合同沟通.md",
                "locator": "第 1 段",
                "excerpt": "法务已确认付款条款，质保年限还在谈。",
                "verified": true,
                "evidenceId": "ev_e216653374e2b7e53516"
              }
            ],
            "detail": "最近一次实质接触在 2026-12-15，距 2026-12-18 已 3 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 5 行",
                "excerpt": "商机ID=OPP-1104；金额=6000000；阶段=商务谈判",
                "verified": true,
                "evidenceId": "ev_a59fb16bd925eaa3904b"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1104",
                "excerpt": "金额=600000000 分；阶段=商务谈判",
                "verified": true,
                "evidenceId": "ev_b4078579ef36d9a54747"
              }
            ],
            "detail": "金额从 ¥6,000,000 变为 ¥6,000,000（+0 bps），阶段从「商务谈判」到「商务谈判」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 5 行",
                "excerpt": "商机ID=OPP-1104；已见决策人=是；已见预算口=是",
                "verified": true,
                "evidenceId": "ev_bad6d79fe514a3acde15"
              }
            ],
            "detail": "已见决策人与预算口。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 5 行",
            "excerpt": "商机ID=OPP-1104；商机名称=北岸医院后勤一体化；金额=6000000；阶段=商务谈判；预计签约日=2026-12-20",
            "verified": true,
            "evidenceId": "ev_6555500e0461becd5415"
          }
        ],
        "unknowns": []
      },
      {
        "opportunityId": "OPP-1107",
        "name": "青禾食品产线数字化一期",
        "customer": "青禾食品",
        "owner": "周敏",
        "amountCents": 200000000,
        "stage": "已中标待签约",
        "expectedCloseDate": "2026-12-19",
        "health": {
          "label": "健康",
          "flaggedCount": 0,
          "unknownCount": 0
        },
        "risks": [
          {
            "id": "stagnation",
            "label": "进度停滞",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "document",
                "file": "原始资料/2026-12-14-青禾食品-中标确认.md",
                "locator": "第 1 段",
                "excerpt": "中标通知已收到，合同正在走盖章流程。",
                "verified": true,
                "evidenceId": "ev_b185fcb7974e32250083"
              }
            ],
            "detail": "最近一次实质接触在 2026-12-14，距 2026-12-18 已 4 天（阈值 21 天）。"
          },
          {
            "id": "competitor",
            "label": "竞品渗透",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现友商提及或比价；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "keyContact",
            "label": "关键人失联",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "出现关键人失联信号；已读信号表的最近 90 天未见对应信号。"
          },
          {
            "id": "promiseBubble",
            "label": "承诺泡沫",
            "state": "未见异常",
            "confidence": "推断",
            "detail": "已读信号表中未见销售承诺信号。"
          },
          {
            "id": "pipelineInflation",
            "label": "Pipeline 虚高",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 8 行",
                "excerpt": "商机ID=OPP-1107；金额=2000000；阶段=已中标待签约",
                "verified": true,
                "evidenceId": "ev_5936772a47198f4fdf62"
              },
              {
                "kind": "snapshot",
                "file": "快照/2026-12-10.json",
                "locator": "opportunities.OPP-1107",
                "excerpt": "金额=200000000 分；阶段=已中标待签约",
                "verified": true,
                "evidenceId": "ev_4162185ed3cfdca5924d"
              }
            ],
            "detail": "金额从 ¥2,000,000 变为 ¥2,000,000（+0 bps），阶段从「已中标待签约」到「已中标待签约」。"
          },
          {
            "id": "decisionChain",
            "label": "决策链缺口",
            "state": "未见异常",
            "confidence": "推断",
            "evidence": [
              {
                "kind": "table",
                "file": "销售/商机表.csv",
                "locator": "第 8 行",
                "excerpt": "商机ID=OPP-1107；已见决策人=是；已见预算口=是",
                "verified": true,
                "evidenceId": "ev_4a08831da70bcce9a43d"
              }
            ],
            "detail": "已见决策人与预算口。"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "销售/商机表.csv",
            "locator": "第 8 行",
            "excerpt": "商机ID=OPP-1107；商机名称=青禾食品产线数字化一期；金额=2000000；阶段=已中标待签约；预计签约日=2026-12-19",
            "verified": true,
            "evidenceId": "ev_9f318822dcae4711edbf"
          }
        ],
        "unknowns": []
      }
    ],
    "unknowns": [],
    "assumptions": [
      "进度停滞：最近一次实质接触距 2026-12-18 超过 21 天。",
      "竞品渗透：最近 90 天内信号表出现「竞品提及」或「比价」。",
      "关键人失联：最近 90 天内信号表出现「关键人失联」。",
      "承诺泡沫：最新「销售承诺」之后没有「事实进展」，且已过 14 天。",
      "Pipeline 虚高：对比上一份快照，金额涨幅 ≥ 1500 bps 且阶段未推进。",
      "决策链缺口：已见决策人或已见预算口为「否」。",
      "健康度：已发现风险达到 3 项为危险，少于该数为观察；无任何已发现风险但有待核实为待核实，否则为健康。",
      "风险结论只采用通过原文摘录校验的证据；给不出证据的风险降至待核实。"
    ],
    "evidenceChecks": [
      {
        "file": "原始资料/2026-11-03-岚山港-方案交流.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-11-18-锦程物流-方案沟通.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-11-25-岚山港-竞品邮件.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-11-28-岚山港-承诺邮件.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-11-28-岚山港-比价邮件.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-11-30-海川新材-离职通知.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-12-01-海川新材-电话纪要.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-12-12-江北机场-标前沟通.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-12-14-青禾食品-中标确认.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      },
      {
        "file": "原始资料/2026-12-15-北岸医院-合同沟通.md",
        "checks": 1,
        "verified": 1,
        "failed": 0,
        "reasons": []
      }
    ],
    "rulesSource": {
      "file": "规则.json",
      "status": "read",
      "bytes": 439,
      "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
      "modifiedAt": "2026-12-16T18:30:18.211Z"
    },
    "rulesWarnings": [],
    "sources": {
      "read": [
        {
          "file": "销售/商机表.csv",
          "kind": "table",
          "rows": 7,
          "bytes": 1345,
          "sha256": "262cf16c8c3f133142a42056558c501be97c3baa5bf0403b6cb25b0fb9ac1e23",
          "modifiedAt": "2026-12-16T18:19:59.003Z"
        },
        {
          "file": "销售/互动态.csv",
          "kind": "table",
          "rows": 7,
          "bytes": 1451,
          "sha256": "69645cf32a831ef25aa3ef240d9850f2bf69310142d440f73c80daba547f9fa5",
          "modifiedAt": "2026-12-16T18:19:59.009Z"
        },
        {
          "file": "销售/信号.csv",
          "kind": "table",
          "rows": 5,
          "bytes": 985,
          "sha256": "01f5afe5085ebbee7c121c5ccee109cd922feee86a5da9893afab55bb9d3c47a",
          "modifiedAt": "2026-12-16T18:19:59.013Z"
        },
        {
          "file": "规则.json",
          "kind": "rules",
          "bytes": 439,
          "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
          "modifiedAt": "2026-12-16T18:30:18.211Z"
        },
        {
          "file": "原始资料/2026-11-03-岚山港-方案交流.md",
          "kind": "document",
          "bytes": 125,
          "sha256": "e2de8ab16e48c66d6464f1b1331fa42b2780bc6b8596eb9fef9928495db454f3",
          "modifiedAt": "2026-12-17T18:15:06.058Z"
        },
        {
          "file": "原始资料/2026-11-18-锦程物流-方案沟通.md",
          "kind": "document",
          "bytes": 100,
          "sha256": "7931c9d814384bf0c8cfa355929974a0998cddbb0ad3c6da0f37a87b710b9764",
          "modifiedAt": "2026-12-17T18:15:06.057Z"
        },
        {
          "file": "原始资料/2026-11-25-岚山港-竞品邮件.md",
          "kind": "document",
          "bytes": 77,
          "sha256": "7a293e45615286b8c1fbd6bd6171e03edde9422257104cec6477e8a0b76e5130",
          "modifiedAt": "2026-12-17T18:15:06.055Z"
        },
        {
          "file": "原始资料/2026-11-28-岚山港-承诺邮件.md",
          "kind": "document",
          "bytes": 68,
          "sha256": "827748577fee4e00537deb7d5ab17ee69d67fc8d23299f2a24dd177f93870253",
          "modifiedAt": "2026-12-17T18:15:06.057Z"
        },
        {
          "file": "原始资料/2026-11-28-岚山港-比价邮件.md",
          "kind": "document",
          "bytes": 86,
          "sha256": "4770084e6dfa24d1f14b3369cca7b11fe7064396b5b8a9c9239041680e3d7e28",
          "modifiedAt": "2026-12-17T18:15:06.057Z"
        },
        {
          "file": "原始资料/2026-11-30-海川新材-离职通知.md",
          "kind": "document",
          "bytes": 89,
          "sha256": "8aaadc0975ecd891b5001454c0477f7098b89cc9cc72f633384e578a4232906d",
          "modifiedAt": "2026-12-17T18:15:06.056Z"
        },
        {
          "file": "原始资料/2026-12-01-海川新材-电话纪要.md",
          "kind": "document",
          "bytes": 103,
          "sha256": "520e716823031ae7a8485e70d9c3c860cc3068b7258448941e1dd91a1ac66643",
          "modifiedAt": "2026-12-17T18:15:06.053Z"
        },
        {
          "file": "原始资料/2026-12-12-江北机场-标前沟通.md",
          "kind": "document",
          "bytes": 180,
          "sha256": "87f9e2a996dd1adf1d6124216c737a9cdecaf99ac92392ad0587c581f4e0cff6",
          "modifiedAt": "2026-12-17T18:15:06.054Z"
        },
        {
          "file": "原始资料/2026-12-14-青禾食品-中标确认.md",
          "kind": "document",
          "bytes": 94,
          "sha256": "31b917bd4b6f8010ae6b22d7b6ea0242a9270cf47de67d11fa8810adbf08ae14",
          "modifiedAt": "2026-12-17T18:15:06.056Z"
        },
        {
          "file": "原始资料/2026-12-15-北岸医院-合同沟通.md",
          "kind": "document",
          "bytes": 94,
          "sha256": "79edc3a61e68fd4e5cc193e4f69501393015bf1378ab49c6d8d3d9e8d5b2b94c",
          "modifiedAt": "2026-12-17T18:15:06.054Z"
        },
        {
          "file": "快照/2026-12-10.json",
          "kind": "snapshot",
          "capturedAt": "2026-12-10",
          "opportunities": 7,
          "bytes": 616,
          "sha256": "4f8965e2d528969eee5a680ea20175529a256b29c552f7d1849f1f691fbc6625",
          "modifiedAt": "2026-12-16T18:19:59.027Z"
        }
      ],
      "skipped": []
    }
  },
  "quotes": {
    "question": "这笔报价能不能接",
    "asOf": "2026-12-18",
    "headline": "江北机场智慧运维一期：不能接。真实毛利率 8.86%，低于底线 12.00%。",
    "confidence": "推断",
    "quotesTableRead": true,
    "requestedQuoteId": null,
    "requestedQuoteFound": null,
    "quotes": [
      {
        "quoteId": "BJ-2026-1201",
        "opportunityId": null,
        "project": "江北机场智慧运维一期",
        "customer": "江北机场",
        "projectType": "工程",
        "quoteDate": "2026-12-08",
        "inputs": {
          "quoteAmountCents": 880000000,
          "vatRateBps": 900,
          "directCostCents": 460000000,
          "personDaysHundredths": 120000,
          "dayRateCents": 180000,
          "warrantyYears": 3,
          "warrantyRateBps": 150,
          "avgFundedCents": 500000000,
          "annualCapitalRateBps": 600,
          "fundingDays": 180,
          "surchargeRateBps": 1200,
          "advanceRatioBps": 2000,
          "scopeDefined": false,
          "plannedDurationDays": 150
        },
        "verdict": "不能接",
        "verdictReason": "真实毛利率 8.86%，低于底线 12.00%。",
        "confidence": "推断",
        "trueMarginBps": 886,
        "targetMarginBps": 1800,
        "floorMarginBps": 1200,
        "floorPriceCents": 913516565,
        "targetPriceCents": 985235235,
        "priceVsFloorCents": -33516565,
        "priceVsTargetCents": -105235235,
        "costs": {
          "categories": [
            {
              "key": "direct",
              "label": "直接成本",
              "cents": 460000000
            },
            {
              "key": "labor",
              "label": "实施人天",
              "cents": 216000000
            },
            {
              "key": "warranty",
              "label": "质保",
              "cents": 36330275
            },
            {
              "key": "fundingAndTax",
              "label": "资金与税费",
              "cents": 23513787
            }
          ],
          "funding": {
            "key": "fundingAndTax",
            "label": "资金与税费",
            "cents": 23513787,
            "financingCents": 14794521,
            "taxSurchargeCents": 8719266,
            "vatCents": 72660550
          },
          "totalCents": 735844062,
          "revenueExVatCents": 807339450,
          "grossProfitCents": 71495388
        },
        "sensitivity": [
          {
            "key": "labor10",
            "label": "人天加一成",
            "marginBps": 618,
            "deltaBps": -268
          },
          {
            "key": "terms30",
            "label": "账期拖三十天",
            "marginBps": 855,
            "deltaBps": -31
          },
          {
            "key": "warranty1",
            "label": "质保多一年",
            "marginBps": 736,
            "deltaBps": -150
          }
        ],
        "historyDeviation": {
          "available": true,
          "projectType": "工程",
          "sampleSize": 3,
          "baseline": {
            "personDaysHundredths": 160000,
            "dayRateCents": 200000,
            "durationDays": 230
          },
          "thresholdBps": 1500,
          "items": [
            {
              "key": "personDays",
              "label": "实施人天",
              "current": 120000,
              "baseline": 160000,
              "currentText": "1,200 人天",
              "baselineText": "1,600 人天",
              "deviationBps": -2500,
              "direction": "低于",
              "flagged": true
            },
            {
              "key": "dayRate",
              "label": "人天单价",
              "current": 180000,
              "baseline": 200000,
              "currentText": "¥1,800/人天",
              "baselineText": "¥2,000/人天",
              "deviationBps": -1000,
              "direction": "低于",
              "flagged": false
            },
            {
              "key": "durationDays",
              "label": "计划工期",
              "current": 150,
              "baseline": 230,
              "currentText": "150 天",
              "baselineText": "230 天",
              "deviationBps": -3478,
              "direction": "低于",
              "flagged": true
            }
          ],
          "flaggedCount": 2,
          "evidence": [
            {
              "kind": "table",
              "file": "报价/历史项目.csv",
              "locator": "第 2 行",
              "excerpt": "项目ID=HJ-2025-03；项目类型=工程；人天数=1600；人天单价=2000；工期天=230",
              "verified": true,
              "evidenceId": "ev_1f9879d358a933c95f5f"
            },
            {
              "kind": "table",
              "file": "报价/历史项目.csv",
              "locator": "第 3 行",
              "excerpt": "项目ID=HJ-2025-08；项目类型=工程；人天数=1450；人天单价=1950；工期天=210",
              "verified": true,
              "evidenceId": "ev_0da6e8e93214ae277dac"
            },
            {
              "kind": "table",
              "file": "报价/历史项目.csv",
              "locator": "第 4 行",
              "excerpt": "项目ID=HJ-2026-01；项目类型=工程；人天数=1700；人天单价=2050；工期天=240",
              "verified": true,
              "evidenceId": "ev_e9a9b6f17d31189908bb"
            }
          ],
          "confidence": "推断"
        },
        "mustNegotiate": [
          {
            "key": "payment",
            "label": "付款节点",
            "demand": "首付款比例从 20.00% 提到不低于 30.00%"
          },
          {
            "key": "scope",
            "label": "范围边界",
            "demand": "把范围上限与排除项写进合同附件"
          },
          {
            "key": "warranty",
            "label": "质保范围",
            "demand": "质保年限从 3 年压到不超过 2 年，或单独计价"
          },
          {
            "key": "terms",
            "label": "账期",
            "demand": "垫资天数从 180 天压到 120 天以内，或调整付款节点"
          },
          {
            "key": "price",
            "label": "报价水平",
            "demand": "含税报价至少提到 ¥9,852,352.35，才能达到目标毛利 18.00%（底线 ¥9,135,165.65）"
          }
        ],
        "mustNegotiateText": "必须谈的条款：付款节点（首付款比例从 20.00% 提到不低于 30.00%）；范围边界（把范围上限与排除项写进合同附件）；质保范围（质保年限从 3 年压到不超过 2 年，或单独计价）；账期（垫资天数从 180 天压到 120 天以内，或调整付款节点）；报价水平（含税报价至少提到 ¥9,852,352.35，才能达到目标毛利 18.00%（底线 ¥9,135,165.65））",
        "unknowns": [
          {
            "item": "历史偏差 · 实施人天",
            "reason": "1,200 人天 相对同类中位数 1,600 人天 偏离 -25.00%",
            "needed": "核对人天、单价或工期估算"
          },
          {
            "item": "历史偏差 · 计划工期",
            "reason": "150 天 相对同类中位数 230 天 偏离 -34.78%",
            "needed": "核对人天、单价或工期估算"
          }
        ],
        "evidence": [
          {
            "kind": "table",
            "file": "报价/报价单.csv",
            "locator": "第 2 行",
            "excerpt": "报价ID=BJ-2026-1201；项目=江北机场智慧运维一期；项目类型=工程；含税报价=8800000；直接成本=4600000；实施人天=1200；人天单价=1800；质保年数=3；质保费率=1.5%；平均垫资额=5000000；垫资天数=180；首付款比例=20%；范围边界是否明确=否；计划工期天=150",
            "verified": true,
            "evidenceId": "ev_229003eeb76a183ccd2a"
          }
        ]
      }
    ],
    "invalidQuotes": [],
    "unknowns": [],
    "assumptions": [
      "口径日期：2026-12-18；报价按含税口径输入。",
      "不含税收入 = 含税报价 / (1 + 增值税率)；增值税本身不作为成本，只把按增值税额计的附加税费计入成本。",
      "直接成本与人天成本按不含税口径；质保成本 = 不含税收入 × 质保费率 × 质保年数；资金成本 = 平均垫资额 × 年化资金成本率 × 垫资天数 / 365。",
      "真实毛利率 = (不含税收入 - 四类成本) / 不含税收入；所有金额与比例用整数分和基点计算，四舍五入。",
      "底线毛利率 12.00%，目标毛利率 18.00%；标准质保 2 年，首付款下限 30.00%，垫资提醒 120 天，历史偏差阈值 15.00%。"
    ],
    "rulesSource": {
      "file": "规则.json",
      "status": "read",
      "bytes": 439,
      "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
      "modifiedAt": "2026-12-16T18:30:18.211Z"
    },
    "rulesWarnings": [],
    "sources": {
      "read": [
        {
          "file": "报价/报价单.csv",
          "kind": "table",
          "rows": 1,
          "bytes": 406,
          "sha256": "7edbba448331aa03b4285a105ec4a879ea0e4ef999e5c78cce688f6e8e320699",
          "modifiedAt": "2026-12-16T18:19:59.018Z"
        },
        {
          "file": "报价/历史项目.csv",
          "kind": "table",
          "rows": 4,
          "bytes": 222,
          "sha256": "cd5290ebc5cb4028502565228d8659cac63a39d57741a7b25d432113be488d79",
          "modifiedAt": "2026-12-16T18:19:59.022Z"
        },
        {
          "file": "规则.json",
          "kind": "rules",
          "bytes": 439,
          "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
          "modifiedAt": "2026-12-16T18:30:18.211Z"
        }
      ],
      "skipped": []
    }
  },
  "crossBrief": {
    "quoteOpportunityLinks": {
      "BJ-2026-1201": "OPP-1101"
    },
    "gapDealsJoined": [
      {
        "opportunityId": "OPP-1102",
        "name": "岚山港设备数字孪生",
        "amountCents": 900000000,
        "stage": "方案报价",
        "probabilityBps": 5000,
        "missingCondition": "预算口未确认；方案范围未锁定；决策人未见",
        "healthLabel": "危险",
        "flaggedCount": 4,
        "unknownCount": 0,
        "wowDeltaCents": -100000000,
        "wowReason": "客户主动缩减一期范围",
        "evidenceIds": [
          "ev_a5118f9c8d7854c5918d",
          "ev_556a778f0fcf4a35c5fc",
          "ev_20d5508b1109adbf22dd",
          "ev_58704419caea9e897e87",
          "ev_3443345b239486a87950",
          "ev_a8ccb31facd356470019"
        ]
      },
      {
        "opportunityId": "OPP-1105",
        "name": "锦程物流调度升级",
        "amountCents": 400000000,
        "stage": "方案报价",
        "probabilityBps": 5000,
        "missingCondition": "质保年限待谈；采购流程未走",
        "healthLabel": "观察",
        "flaggedCount": 2,
        "unknownCount": 0,
        "wowDeltaCents": null,
        "wowReason": null,
        "evidenceIds": [
          "ev_a391f106533b8aa3ca23",
          "ev_a1c11b98451b41315670",
          "ev_1c9d90d8f2c39d291056"
        ]
      },
      {
        "opportunityId": "OPP-1106",
        "name": "远达化工安全大脑",
        "amountCents": 300000000,
        "stage": "方案报价",
        "probabilityBps": 5000,
        "missingCondition": "招标准入资质未确认；技术交流刚启动",
        "healthLabel": "待核实",
        "flaggedCount": 0,
        "unknownCount": 2,
        "wowDeltaCents": null,
        "wowReason": null,
        "evidenceIds": [
          "ev_874d587f4e6840783d69"
        ]
      }
    ],
    "closingSoonDeals": [
      {
        "opportunityId": "OPP-1107",
        "name": "青禾食品产线数字化一期",
        "customer": "青禾食品",
        "owner": "周敏",
        "amountCents": 200000000,
        "stage": "已中标待签约",
        "expectedCloseDate": "2026-12-19",
        "daysLeft": 1,
        "evidenceId": "ev_9f318822dcae4711edbf"
      },
      {
        "opportunityId": "OPP-1104",
        "name": "北岸医院后勤一体化",
        "customer": "北岸医院",
        "owner": "王倩",
        "amountCents": 600000000,
        "stage": "商务谈判",
        "expectedCloseDate": "2026-12-20",
        "daysLeft": 2,
        "evidenceId": "ev_6555500e0461becd5415"
      }
    ],
    "priorityAlerts": [
      {
        "id": "quote-breach",
        "severity": "critical",
        "eyebrow": "报价跌破底线 · BJ-2026-1201",
        "title": "江北机场 880 万报价毛利 8.86%，不能接",
        "summary": "真实毛利率 8.86%，低于底线 12.00%，距底线差 3.14%（差 ¥335,165.65）。",
        "ruleLabel": "真实毛利 < 12.00% 底线",
        "linkedBadges": [
          "商机 Pipeline 虚高",
          "人天偏低 -25.00%"
        ],
        "targetQuoteId": "BJ-2026-1201",
        "targetOpportunityId": "OPP-1101",
        "evidenceIds": [
          "ev_229003eeb76a183ccd2a",
          "ev_820c6142f65095d6f600",
          "ev_a04d0ebc79449c05d8fd",
          "ev_1f9879d358a933c95f5f",
          "ev_0da6e8e93214ae277dac",
          "ev_e9a9b6f17d31189908bb"
        ],
        "primaryAction": {
          "kind": "sandbox",
          "quoteId": "BJ-2026-1201"
        }
      },
      {
        "id": "gap-hero-danger",
        "severity": "critical",
        "eyebrow": "缺口候选高危 · OPP-1102",
        "title": "岚山港设备数字孪生（900 万）已亮 4 项红灯",
        "summary": "补齐本季 850 万 缺口的重要候选，但存在已发现风险：进度停滞、竞品渗透、承诺泡沫、决策链缺口。",
        "ruleLabel": "缺口候选 × 健康度=危险",
        "linkedBadges": [
          "进度停滞",
          "竞品渗透",
          "承诺泡沫",
          "决策链缺口"
        ],
        "targetOpportunityId": "OPP-1102",
        "evidenceIds": [
          "ev_a5118f9c8d7854c5918d",
          "ev_556a778f0fcf4a35c5fc",
          "ev_20d5508b1109adbf22dd",
          "ev_58704419caea9e897e87",
          "ev_3443345b239486a87950",
          "ev_a8ccb31facd356470019"
        ],
        "primaryAction": {
          "kind": "evidence",
          "evidenceId": "ev_a5118f9c8d7854c5918d",
          "opportunityId": "OPP-1102"
        }
      },
      {
        "id": "cash-overdue-closing",
        "severity": "warning",
        "eyebrow": "回款逾期 · HT-2026-047",
        "title": "宁海化工已逾期 ¥750,000",
        "summary": "应于 2026-12-15 回款 ¥1,750,000，已回 ¥1,000,000。另有 2 单 48h 内临期签约。",
        "ruleLabel": "应回款日 < 今日且未回 > 0",
        "linkedBadges": [
          "逾期 3 天",
          "青禾食品 已中标待签约",
          "北岸医院 商务谈判"
        ],
        "evidenceIds": [
          "ev_c2a97cd9adc093a2409f",
          "ev_9f318822dcae4711edbf",
          "ev_6555500e0461becd5415"
        ],
        "primaryAction": {
          "kind": "evidence",
          "evidenceId": "ev_c2a97cd9adc093a2409f"
        }
      }
    ]
  }
} as const;
export const REAL_ORIGINALS: Record<string, Record<string, unknown>> = {
  "ev_0da6e8e93214ae277dac": {
    "ok": true,
    "kind": "table",
    "file": "报价/历史项目.csv",
    "locator": "第 3 行",
    "excerpt": "项目ID=HJ-2025-08；项目类型=工程；人天数=1450；人天单价=1950；工期天=210",
    "verified": true,
    "row": {
      "headers": [
        "项目ID",
        "项目类型",
        "人天数",
        "人天单价",
        "工期天",
        "实际毛利率"
      ],
      "values": [
        "HJ-2025-08",
        "工程",
        "1450",
        "1950",
        "210",
        "19.2%"
      ],
      "rowNumber": 3
    }
  },
  "ev_1853b60dedaf7bff00ad": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 2 行",
    "excerpt": "商机ID=OPP-1101；商机名称=江北机场智慧运维一期；金额=12000000；阶段=商务谈判",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1101",
        "江北机场智慧运维一期",
        "江北机场",
        "周敏",
        "12000000",
        "商务谈判",
        "2026-12-28",
        "是",
        "是",
        "控股领导会签；技术评标结果待出",
        "客户口头把二期纳入本期，尚未上会确认",
        "技术分已过，商务待定"
      ],
      "rowNumber": 2
    }
  },
  "ev_1c5e4402de39b971d182": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 6 行",
    "excerpt": "商机ID=OPP-1105；商机名称=锦程物流调度升级；金额=4000000；阶段=方案报价；预计签约日=2026-12-22",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1105",
        "锦程物流调度升级",
        "锦程物流",
        "李想",
        "4000000",
        "方案报价",
        "2026-12-22",
        "否",
        "是",
        "质保年限待谈；采购流程未走",
        "",
        ""
      ],
      "rowNumber": 6
    }
  },
  "ev_1c9d90d8f2c39d291056": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 6 行",
    "excerpt": "商机ID=OPP-1105；已见决策人=否；已见预算口=是",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1105",
        "锦程物流调度升级",
        "锦程物流",
        "李想",
        "4000000",
        "方案报价",
        "2026-12-22",
        "否",
        "是",
        "质保年限待谈；采购流程未走",
        "",
        ""
      ],
      "rowNumber": 6
    }
  },
  "ev_1ef83d03e1733a64bef1": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 3 行",
    "excerpt": "商机ID=OPP-1102；金额=9000000；阶段=方案报价",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1102",
        "岚山港设备数字孪生",
        "岚山港",
        "周敏",
        "9000000",
        "方案报价",
        "2026-12-31",
        "否",
        "否",
        "预算口未确认；方案范围未锁定；决策人未见",
        "客户主动缩减一期范围",
        "竞品已进入第二期交流"
      ],
      "rowNumber": 3
    }
  },
  "ev_1f9879d358a933c95f5f": {
    "ok": true,
    "kind": "table",
    "file": "报价/历史项目.csv",
    "locator": "第 2 行",
    "excerpt": "项目ID=HJ-2025-03；项目类型=工程；人天数=1600；人天单价=2000；工期天=230",
    "verified": true,
    "row": {
      "headers": [
        "项目ID",
        "项目类型",
        "人天数",
        "人天单价",
        "工期天",
        "实际毛利率"
      ],
      "values": [
        "HJ-2025-03",
        "工程",
        "1600",
        "2000",
        "230",
        "18.5%"
      ],
      "rowNumber": 2
    }
  },
  "ev_20d5508b1109adbf22dd": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-11-28-岚山港-比价邮件.md",
    "locator": "第 1 段",
    "excerpt": "客户开始比较两家报价，希望我们说明差异。",
    "verified": true,
    "highlight": {
      "start": 11,
      "end": 31
    },
    "text": "# 岚山港比价动态\n\n客户开始比较两家报价，希望我们说明差异。\n"
  },
  "ev_229003eeb76a183ccd2a": {
    "ok": true,
    "kind": "table",
    "file": "报价/报价单.csv",
    "locator": "第 2 行",
    "excerpt": "报价ID=BJ-2026-1201；项目=江北机场智慧运维一期；项目类型=工程；含税报价=8800000；直接成本=4600000；实施人天=1200；人天单价=1800；质保年数=3；质保费率=1.5%；平均垫资额=5000000；垫资天数=180；首付款比例=20%；范围边界是否明确=否；计划工期天=150",
    "verified": true,
    "row": {
      "headers": [
        "报价ID",
        "项目",
        "客户",
        "项目类型",
        "含税报价",
        "增值税率",
        "直接成本",
        "实施人天",
        "人天单价",
        "质保年数",
        "质保费率",
        "平均垫资额",
        "年化资金成本率",
        "垫资天数",
        "附加税费率",
        "首付款比例",
        "范围边界是否明确",
        "计划工期天",
        "报价日期"
      ],
      "values": [
        "BJ-2026-1201",
        "江北机场智慧运维一期",
        "江北机场",
        "工程",
        "8800000",
        "9%",
        "4600000",
        "1200",
        "1800",
        "3",
        "1.5%",
        "5000000",
        "6%",
        "180",
        "12%",
        "20%",
        "否",
        "150",
        "2026-12-08"
      ],
      "rowNumber": 2
    }
  },
  "ev_26a89e80cb87204cd35a": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 2 行",
    "excerpt": "商机ID=OPP-1101；商机名称=江北机场智慧运维一期；金额=12000000；阶段=商务谈判；预计签约日=2026-12-28",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1101",
        "江北机场智慧运维一期",
        "江北机场",
        "周敏",
        "12000000",
        "商务谈判",
        "2026-12-28",
        "是",
        "是",
        "控股领导会签；技术评标结果待出",
        "客户口头把二期纳入本期，尚未上会确认",
        "技术分已过，商务待定"
      ],
      "rowNumber": 2
    }
  },
  "ev_273390754f4786d87ef8": {
    "ok": true,
    "kind": "snapshot",
    "file": "快照/2026-12-10.json",
    "locator": "opportunities.OPP-1106",
    "excerpt": "金额=300000000 分；阶段=方案报价",
    "verified": true,
    "text": "{\n  \"amountCents\": 300000000,\n  \"stage\": \"方案报价\"\n}"
  },
  "ev_2a5de30b4edf336a7f7e": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 7 行",
    "excerpt": "商机ID=OPP-1106；商机名称=远达化工安全大脑；金额=3000000；阶段=方案报价；预计签约日=2026-12-26",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1106",
        "远达化工安全大脑",
        "远达化工",
        "王倩",
        "3000000",
        "方案报价",
        "2026-12-26",
        "未知",
        "未知",
        "招标准入资质未确认；技术交流刚启动",
        "",
        ""
      ],
      "rowNumber": 7
    }
  },
  "ev_2bfa435fd60e42e47c2c": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-12-12-江北机场-标前沟通.md",
    "locator": "第 2 段",
    "excerpt": "评标结果预计下周出，控股领导会签仍需时间。",
    "verified": true,
    "highlight": {
      "start": 50,
      "end": 71
    },
    "text": "# 2026-12-12 江北机场标前沟通\n\n参与人：周敏、客户技术负责人。\n技术评标材料已完成。\n评标结果预计下周出，控股领导会签仍需时间。\n"
  },
  "ev_3443345b239486a87950": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-11-28-岚山港-承诺邮件.md",
    "locator": "第 1 段",
    "excerpt": "我们承诺月底前给出最终方案。",
    "verified": true,
    "highlight": {
      "start": 11,
      "end": 25
    },
    "text": "# 岚山港跟进承诺\n\n我们承诺月底前给出最终方案。\n"
  },
  "ev_35f635707be2f4035c85": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 3 行",
    "excerpt": "商机ID=OPP-1102；金额=9000000；金额变化原因=客户主动缩减一期范围",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1102",
        "岚山港设备数字孪生",
        "岚山港",
        "周敏",
        "9000000",
        "方案报价",
        "2026-12-31",
        "否",
        "否",
        "预算口未确认；方案范围未锁定；决策人未见",
        "客户主动缩减一期范围",
        "竞品已进入第二期交流"
      ],
      "rowNumber": 3
    }
  },
  "ev_3d7a7b5ca40919096d92": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 4 行",
    "excerpt": "商机ID=OPP-1103；商机名称=海川新材智能工厂；金额=7000000；阶段=需求确认；预计签约日=2027-01-15",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1103",
        "海川新材智能工厂",
        "海川新材",
        "李想",
        "7000000",
        "需求确认",
        "2027-01-15",
        "未知",
        "未知",
        "原对接人已离职，新接口人待确认",
        "",
        "关键人变动"
      ],
      "rowNumber": 4
    }
  },
  "ev_3e3d0b3fa9e24612de91": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 7 行",
    "excerpt": "商机ID=OPP-1106；已见决策人=未知；已见预算口=未知",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1106",
        "远达化工安全大脑",
        "远达化工",
        "王倩",
        "3000000",
        "方案报价",
        "2026-12-26",
        "未知",
        "未知",
        "招标准入资质未确认；技术交流刚启动",
        "",
        ""
      ],
      "rowNumber": 7
    }
  },
  "ev_4162185ed3cfdca5924d": {
    "ok": true,
    "kind": "snapshot",
    "file": "快照/2026-12-10.json",
    "locator": "opportunities.OPP-1107",
    "excerpt": "金额=200000000 分；阶段=已中标待签约",
    "verified": true,
    "text": "{\n  \"amountCents\": 200000000,\n  \"stage\": \"已中标待签约\"\n}"
  },
  "ev_4a08831da70bcce9a43d": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 8 行",
    "excerpt": "商机ID=OPP-1107；已见决策人=是；已见预算口=是",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1107",
        "青禾食品产线数字化一期",
        "青禾食品",
        "周敏",
        "2000000",
        "已中标待签约",
        "2026-12-19",
        "是",
        "是",
        "合同盖章流程",
        "",
        "已中标"
      ],
      "rowNumber": 8
    }
  },
  "ev_4b0cd565e7e0734de324": {
    "ok": true,
    "kind": "table",
    "file": "销售/合同.csv",
    "locator": "第 4 行",
    "excerpt": "合同ID=HT-2026-047；签约日=2026-11-28；合同金额=3500000",
    "verified": true,
    "row": {
      "headers": [
        "合同ID",
        "商机ID",
        "客户",
        "合同名称",
        "签约日",
        "合同金额"
      ],
      "values": [
        "HT-2026-047",
        "",
        "宁海化工",
        "宁海化工安全培训平台",
        "2026-11-28",
        "3500000"
      ],
      "rowNumber": 4
    }
  },
  "ev_556a778f0fcf4a35c5fc": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-11-03-岚山港-方案交流.md",
    "locator": "第 2 段",
    "excerpt": "方案框架已确认，下一步等客户内部立项。",
    "verified": true,
    "highlight": {
      "start": 33,
      "end": 52
    },
    "text": "# 2026-11-03 岚山港方案交流\n\n客户技术与采购参加。\n方案框架已确认，下一步等客户内部立项。\n"
  },
  "ev_58704419caea9e897e87": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-11-25-岚山港-竞品邮件.md",
    "locator": "第 1 段",
    "excerpt": "客户提到友商云枢已进入第二期交流。",
    "verified": true,
    "highlight": {
      "start": 11,
      "end": 28
    },
    "text": "# 岚山港竞品动态\n\n客户提到友商云枢已进入第二期交流。\n"
  },
  "ev_5936772a47198f4fdf62": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 8 行",
    "excerpt": "商机ID=OPP-1107；金额=2000000；阶段=已中标待签约",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1107",
        "青禾食品产线数字化一期",
        "青禾食品",
        "周敏",
        "2000000",
        "已中标待签约",
        "2026-12-19",
        "是",
        "是",
        "合同盖章流程",
        "",
        "已中标"
      ],
      "rowNumber": 8
    }
  },
  "ev_5d70900273cc2c9b8e1b": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 2 行",
    "excerpt": "商机ID=OPP-1101；已见决策人=是；已见预算口=是",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1101",
        "江北机场智慧运维一期",
        "江北机场",
        "周敏",
        "12000000",
        "商务谈判",
        "2026-12-28",
        "是",
        "是",
        "控股领导会签；技术评标结果待出",
        "客户口头把二期纳入本期，尚未上会确认",
        "技术分已过，商务待定"
      ],
      "rowNumber": 2
    }
  },
  "ev_62864f6ae883faf42885": {
    "ok": true,
    "kind": "snapshot",
    "file": "快照/2026-12-10.json",
    "locator": "opportunities.OPP-1105",
    "excerpt": "金额=400000000 分；阶段=方案报价",
    "verified": true,
    "text": "{\n  \"amountCents\": 400000000,\n  \"stage\": \"方案报价\"\n}"
  },
  "ev_6555500e0461becd5415": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 5 行",
    "excerpt": "商机ID=OPP-1104；商机名称=北岸医院后勤一体化；金额=6000000；阶段=商务谈判；预计签约日=2026-12-20",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1104",
        "北岸医院后勤一体化",
        "北岸医院",
        "王倩",
        "6000000",
        "商务谈判",
        "2026-12-20",
        "是",
        "是",
        "合同条款待法务；质保年限有争议",
        "",
        "法务条款在走"
      ],
      "rowNumber": 5
    }
  },
  "ev_67b0482c002d70856a89": {
    "ok": true,
    "kind": "snapshot",
    "file": "快照/2026-12-10.json",
    "locator": "opportunities.OPP-1103",
    "excerpt": "金额=700000000 分；阶段=需求确认",
    "verified": true,
    "text": "{\n  \"amountCents\": 700000000,\n  \"stage\": \"需求确认\"\n}"
  },
  "ev_698859ad66369d0228ab": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 4 行",
    "excerpt": "商机ID=OPP-1103；金额=7000000；阶段=需求确认",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1103",
        "海川新材智能工厂",
        "海川新材",
        "李想",
        "7000000",
        "需求确认",
        "2027-01-15",
        "未知",
        "未知",
        "原对接人已离职，新接口人待确认",
        "",
        "关键人变动"
      ],
      "rowNumber": 4
    }
  },
  "ev_6ed68330368fa99bfe6a": {
    "ok": true,
    "kind": "table",
    "file": "销售/目标.csv",
    "locator": "第 3 行",
    "excerpt": "季度=2026Q4；目标金额=40000000",
    "verified": true,
    "row": {
      "headers": [
        "季度",
        "目标金额"
      ],
      "values": [
        "2026Q4",
        "40000000"
      ],
      "rowNumber": 3
    }
  },
  "ev_754e2cc28f8bc8ac84f5": {
    "ok": true,
    "kind": "table",
    "file": "销售/合同.csv",
    "locator": "第 3 行",
    "excerpt": "合同ID=HT-2026-041；签约日=2026-10-15；合同金额=8000000",
    "verified": true,
    "row": {
      "headers": [
        "合同ID",
        "商机ID",
        "客户",
        "合同名称",
        "签约日",
        "合同金额"
      ],
      "values": [
        "HT-2026-041",
        "OPP-1088",
        "华辰集团",
        "华辰集团仓储数字化一期",
        "2026-10-15",
        "8000000"
      ],
      "rowNumber": 3
    }
  },
  "ev_7f8664fab911780cc5e1": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 4 行",
    "excerpt": "商机ID=OPP-1103；已见决策人=未知；已见预算口=未知",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1103",
        "海川新材智能工厂",
        "海川新材",
        "李想",
        "7000000",
        "需求确认",
        "2027-01-15",
        "未知",
        "未知",
        "原对接人已离职，新接口人待确认",
        "",
        "关键人变动"
      ],
      "rowNumber": 4
    }
  },
  "ev_820c6142f65095d6f600": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 2 行",
    "excerpt": "商机ID=OPP-1101；金额=12000000；阶段=商务谈判",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1101",
        "江北机场智慧运维一期",
        "江北机场",
        "周敏",
        "12000000",
        "商务谈判",
        "2026-12-28",
        "是",
        "是",
        "控股领导会签；技术评标结果待出",
        "客户口头把二期纳入本期，尚未上会确认",
        "技术分已过，商务待定"
      ],
      "rowNumber": 2
    }
  },
  "ev_861293ba787a1de98674": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 2 行",
    "excerpt": "商机ID=OPP-1101；金额=12000000；金额变化原因=客户口头把二期纳入本期，尚未上会确认",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1101",
        "江北机场智慧运维一期",
        "江北机场",
        "周敏",
        "12000000",
        "商务谈判",
        "2026-12-28",
        "是",
        "是",
        "控股领导会签；技术评标结果待出",
        "客户口头把二期纳入本期，尚未上会确认",
        "技术分已过，商务待定"
      ],
      "rowNumber": 2
    }
  },
  "ev_874d587f4e6840783d69": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 7 行",
    "excerpt": "商机ID=OPP-1106；商机名称=远达化工安全大脑；金额=3000000；阶段=方案报价；还差什么=招标准入资质未确认；技术交流刚启动",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1106",
        "远达化工安全大脑",
        "远达化工",
        "王倩",
        "3000000",
        "方案报价",
        "2026-12-26",
        "未知",
        "未知",
        "招标准入资质未确认；技术交流刚启动",
        "",
        ""
      ],
      "rowNumber": 7
    }
  },
  "ev_99fb4b47fa33a90ea59a": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 5 行",
    "excerpt": "商机ID=OPP-1104；商机名称=北岸医院后勤一体化；金额=6000000；阶段=商务谈判",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1104",
        "北岸医院后勤一体化",
        "北岸医院",
        "王倩",
        "6000000",
        "商务谈判",
        "2026-12-20",
        "是",
        "是",
        "合同条款待法务；质保年限有争议",
        "",
        "法务条款在走"
      ],
      "rowNumber": 5
    }
  },
  "ev_9f318822dcae4711edbf": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 8 行",
    "excerpt": "商机ID=OPP-1107；商机名称=青禾食品产线数字化一期；金额=2000000；阶段=已中标待签约；预计签约日=2026-12-19",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1107",
        "青禾食品产线数字化一期",
        "青禾食品",
        "周敏",
        "2000000",
        "已中标待签约",
        "2026-12-19",
        "是",
        "是",
        "合同盖章流程",
        "",
        "已中标"
      ],
      "rowNumber": 8
    }
  },
  "ev_a04d0ebc79449c05d8fd": {
    "ok": true,
    "kind": "snapshot",
    "file": "快照/2026-12-10.json",
    "locator": "opportunities.OPP-1101",
    "excerpt": "金额=1000000000 分；阶段=商务谈判",
    "verified": true,
    "text": "{\n  \"amountCents\": 1000000000,\n  \"stage\": \"商务谈判\"\n}"
  },
  "ev_a1c11b98451b41315670": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-11-18-锦程物流-方案沟通.md",
    "locator": "第 1 段",
    "excerpt": "技术方案通过，客户内部采购流程尚未启动。",
    "verified": true,
    "highlight": {
      "start": 23,
      "end": 43
    },
    "text": "# 2026-11-18 锦程物流方案沟通\n\n技术方案通过，客户内部采购流程尚未启动。\n"
  },
  "ev_a391f106533b8aa3ca23": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 6 行",
    "excerpt": "商机ID=OPP-1105；商机名称=锦程物流调度升级；金额=4000000；阶段=方案报价；还差什么=质保年限待谈；采购流程未走",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1105",
        "锦程物流调度升级",
        "锦程物流",
        "李想",
        "4000000",
        "方案报价",
        "2026-12-22",
        "否",
        "是",
        "质保年限待谈；采购流程未走",
        "",
        ""
      ],
      "rowNumber": 6
    }
  },
  "ev_a5118f9c8d7854c5918d": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 3 行",
    "excerpt": "商机ID=OPP-1102；商机名称=岚山港设备数字孪生；金额=9000000；阶段=方案报价；还差什么=预算口未确认；方案范围未锁定；决策人未见",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1102",
        "岚山港设备数字孪生",
        "岚山港",
        "周敏",
        "9000000",
        "方案报价",
        "2026-12-31",
        "否",
        "否",
        "预算口未确认；方案范围未锁定；决策人未见",
        "客户主动缩减一期范围",
        "竞品已进入第二期交流"
      ],
      "rowNumber": 3
    }
  },
  "ev_a59fb16bd925eaa3904b": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 5 行",
    "excerpt": "商机ID=OPP-1104；金额=6000000；阶段=商务谈判",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1104",
        "北岸医院后勤一体化",
        "北岸医院",
        "王倩",
        "6000000",
        "商务谈判",
        "2026-12-20",
        "是",
        "是",
        "合同条款待法务；质保年限有争议",
        "",
        "法务条款在走"
      ],
      "rowNumber": 5
    }
  },
  "ev_a63cc2ffb73bef8de659": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-11-30-海川新材-离职通知.md",
    "locator": "第 1 段",
    "excerpt": "原项目对接人已离职，新接口人尚未确定。",
    "verified": true,
    "highlight": {
      "start": 13,
      "end": 32
    },
    "text": "# 海川新材对接人变动\n\n原项目对接人已离职，新接口人尚未确定。\n"
  },
  "ev_a8ccb31facd356470019": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 3 行",
    "excerpt": "商机ID=OPP-1102；已见决策人=否；已见预算口=否",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1102",
        "岚山港设备数字孪生",
        "岚山港",
        "周敏",
        "9000000",
        "方案报价",
        "2026-12-31",
        "否",
        "否",
        "预算口未确认；方案范围未锁定；决策人未见",
        "客户主动缩减一期范围",
        "竞品已进入第二期交流"
      ],
      "rowNumber": 3
    }
  },
  "ev_b185fcb7974e32250083": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-12-14-青禾食品-中标确认.md",
    "locator": "第 1 段",
    "excerpt": "中标通知已收到，合同正在走盖章流程。",
    "verified": true,
    "highlight": {
      "start": 23,
      "end": 41
    },
    "text": "# 2026-12-14 青禾食品中标确认\n\n中标通知已收到，合同正在走盖章流程。\n"
  },
  "ev_b2bdd7ed0245315859ee": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 8 行",
    "excerpt": "商机ID=OPP-1107；商机名称=青禾食品产线数字化一期；金额=2000000；阶段=已中标待签约",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1107",
        "青禾食品产线数字化一期",
        "青禾食品",
        "周敏",
        "2000000",
        "已中标待签约",
        "2026-12-19",
        "是",
        "是",
        "合同盖章流程",
        "",
        "已中标"
      ],
      "rowNumber": 8
    }
  },
  "ev_b4078579ef36d9a54747": {
    "ok": true,
    "kind": "snapshot",
    "file": "快照/2026-12-10.json",
    "locator": "opportunities.OPP-1104",
    "excerpt": "金额=600000000 分；阶段=商务谈判",
    "verified": true,
    "text": "{\n  \"amountCents\": 600000000,\n  \"stage\": \"商务谈判\"\n}"
  },
  "ev_ba165c5f802e7acf8ab0": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 3 行",
    "excerpt": "商机ID=OPP-1102；商机名称=岚山港设备数字孪生；金额=9000000；阶段=方案报价；预计签约日=2026-12-31",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1102",
        "岚山港设备数字孪生",
        "岚山港",
        "周敏",
        "9000000",
        "方案报价",
        "2026-12-31",
        "否",
        "否",
        "预算口未确认；方案范围未锁定；决策人未见",
        "客户主动缩减一期范围",
        "竞品已进入第二期交流"
      ],
      "rowNumber": 3
    }
  },
  "ev_bad6d79fe514a3acde15": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 5 行",
    "excerpt": "商机ID=OPP-1104；已见决策人=是；已见预算口=是",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1104",
        "北岸医院后勤一体化",
        "北岸医院",
        "王倩",
        "6000000",
        "商务谈判",
        "2026-12-20",
        "是",
        "是",
        "合同条款待法务；质保年限有争议",
        "",
        "法务条款在走"
      ],
      "rowNumber": 5
    }
  },
  "ev_c2a97cd9adc093a2409f": {
    "ok": true,
    "kind": "table",
    "file": "销售/回款计划.csv",
    "locator": "第 4 行",
    "excerpt": "合同ID=HT-2026-047；应回款日=2026-12-15；应回款金额=1750000；已回款金额=1000000",
    "verified": true,
    "row": {
      "headers": [
        "合同ID",
        "应回款日",
        "应回款金额",
        "已回款金额"
      ],
      "values": [
        "HT-2026-047",
        "2026-12-15",
        "1750000",
        "1000000"
      ],
      "rowNumber": 4
    }
  },
  "ev_cfcaed6a01de4c504650": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-12-01-海川新材-电话纪要.md",
    "locator": "第 1 段",
    "excerpt": "客户确认原对接人已离职，新接口人还在安排。",
    "verified": true,
    "highlight": {
      "start": 23,
      "end": 44
    },
    "text": "# 2026-12-01 海川新材电话纪要\n\n客户确认原对接人已离职，新接口人还在安排。\n"
  },
  "ev_d1d67784a3022100c9a6": {
    "ok": true,
    "kind": "table",
    "file": "销售/回款计划.csv",
    "locator": "第 3 行",
    "excerpt": "合同ID=HT-2026-041；应回款日=2026-12-31；应回款金额=2400000；已回款金额=0",
    "verified": true,
    "row": {
      "headers": [
        "合同ID",
        "应回款日",
        "应回款金额",
        "已回款金额"
      ],
      "values": [
        "HT-2026-041",
        "2026-12-31",
        "2400000",
        "0"
      ],
      "rowNumber": 3
    }
  },
  "ev_d61453cfc5c49c3b250a": {
    "ok": true,
    "kind": "table",
    "file": "销售/回款计划.csv",
    "locator": "第 2 行",
    "excerpt": "合同ID=HT-2026-041；应回款日=2026-11-30；应回款金额=2400000；已回款金额=2400000",
    "verified": true,
    "row": {
      "headers": [
        "合同ID",
        "应回款日",
        "应回款金额",
        "已回款金额"
      ],
      "values": [
        "HT-2026-041",
        "2026-11-30",
        "2400000",
        "2400000"
      ],
      "rowNumber": 2
    }
  },
  "ev_e216653374e2b7e53516": {
    "ok": true,
    "kind": "document",
    "file": "原始资料/2026-12-15-北岸医院-合同沟通.md",
    "locator": "第 1 段",
    "excerpt": "法务已确认付款条款，质保年限还在谈。",
    "verified": true,
    "highlight": {
      "start": 23,
      "end": 41
    },
    "text": "# 2026-12-15 北岸医院合同沟通\n\n法务已确认付款条款，质保年限还在谈。\n"
  },
  "ev_e48ba8d5ae900dafcd1f": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 7 行",
    "excerpt": "商机ID=OPP-1106；金额=3000000；阶段=方案报价",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1106",
        "远达化工安全大脑",
        "远达化工",
        "王倩",
        "3000000",
        "方案报价",
        "2026-12-26",
        "未知",
        "未知",
        "招标准入资质未确认；技术交流刚启动",
        "",
        ""
      ],
      "rowNumber": 7
    }
  },
  "ev_e5976b0bf362dd3ae739": {
    "ok": true,
    "kind": "table",
    "file": "销售/商机表.csv",
    "locator": "第 6 行",
    "excerpt": "商机ID=OPP-1105；金额=4000000；阶段=方案报价",
    "verified": true,
    "row": {
      "headers": [
        "商机ID",
        "商机名称",
        "客户",
        "负责人",
        "金额",
        "阶段",
        "预计签约日",
        "已见决策人",
        "已见预算口",
        "还差什么",
        "金额变化原因",
        "备注"
      ],
      "values": [
        "OPP-1105",
        "锦程物流调度升级",
        "锦程物流",
        "李想",
        "4000000",
        "方案报价",
        "2026-12-22",
        "否",
        "是",
        "质保年限待谈；采购流程未走",
        "",
        ""
      ],
      "rowNumber": 6
    }
  },
  "ev_e9a9b6f17d31189908bb": {
    "ok": true,
    "kind": "table",
    "file": "报价/历史项目.csv",
    "locator": "第 4 行",
    "excerpt": "项目ID=HJ-2026-01；项目类型=工程；人天数=1700；人天单价=2050；工期天=240",
    "verified": true,
    "row": {
      "headers": [
        "项目ID",
        "项目类型",
        "人天数",
        "人天单价",
        "工期天",
        "实际毛利率"
      ],
      "values": [
        "HJ-2026-01",
        "工程",
        "1700",
        "2050",
        "240",
        "17.8%"
      ],
      "rowNumber": 4
    }
  },
  "ev_f284fe2ebf2078401cb3": {
    "ok": true,
    "kind": "snapshot",
    "file": "快照/2026-12-10.json",
    "locator": "opportunities.OPP-1102",
    "excerpt": "金额=1000000000 分；阶段=方案报价",
    "verified": true,
    "text": "{\n  \"amountCents\": 1000000000,\n  \"stage\": \"方案报价\"\n}"
  }
};
export const REAL_SOURCES = {
  "read": [
    {
      "file": "原始资料/2026-11-03-岚山港-方案交流.md",
      "kind": "document",
      "bytes": 125,
      "sha256": "e2de8ab16e48c66d6464f1b1331fa42b2780bc6b8596eb9fef9928495db454f3",
      "modifiedAt": "2026-12-17T18:15:06.058Z"
    },
    {
      "file": "原始资料/2026-11-18-锦程物流-方案沟通.md",
      "kind": "document",
      "bytes": 100,
      "sha256": "7931c9d814384bf0c8cfa355929974a0998cddbb0ad3c6da0f37a87b710b9764",
      "modifiedAt": "2026-12-17T18:15:06.057Z"
    },
    {
      "file": "原始资料/2026-11-25-岚山港-竞品邮件.md",
      "kind": "document",
      "bytes": 77,
      "sha256": "7a293e45615286b8c1fbd6bd6171e03edde9422257104cec6477e8a0b76e5130",
      "modifiedAt": "2026-12-17T18:15:06.055Z"
    },
    {
      "file": "原始资料/2026-11-28-岚山港-承诺邮件.md",
      "kind": "document",
      "bytes": 68,
      "sha256": "827748577fee4e00537deb7d5ab17ee69d67fc8d23299f2a24dd177f93870253",
      "modifiedAt": "2026-12-17T18:15:06.057Z"
    },
    {
      "file": "原始资料/2026-11-28-岚山港-比价邮件.md",
      "kind": "document",
      "bytes": 86,
      "sha256": "4770084e6dfa24d1f14b3369cca7b11fe7064396b5b8a9c9239041680e3d7e28",
      "modifiedAt": "2026-12-17T18:15:06.057Z"
    },
    {
      "file": "原始资料/2026-11-30-海川新材-离职通知.md",
      "kind": "document",
      "bytes": 89,
      "sha256": "8aaadc0975ecd891b5001454c0477f7098b89cc9cc72f633384e578a4232906d",
      "modifiedAt": "2026-12-17T18:15:06.056Z"
    },
    {
      "file": "原始资料/2026-12-01-海川新材-电话纪要.md",
      "kind": "document",
      "bytes": 103,
      "sha256": "520e716823031ae7a8485e70d9c3c860cc3068b7258448941e1dd91a1ac66643",
      "modifiedAt": "2026-12-17T18:15:06.053Z"
    },
    {
      "file": "原始资料/2026-12-12-江北机场-标前沟通.md",
      "kind": "document",
      "bytes": 180,
      "sha256": "87f9e2a996dd1adf1d6124216c737a9cdecaf99ac92392ad0587c581f4e0cff6",
      "modifiedAt": "2026-12-17T18:15:06.054Z"
    },
    {
      "file": "原始资料/2026-12-14-青禾食品-中标确认.md",
      "kind": "document",
      "bytes": 94,
      "sha256": "31b917bd4b6f8010ae6b22d7b6ea0242a9270cf47de67d11fa8810adbf08ae14",
      "modifiedAt": "2026-12-17T18:15:06.056Z"
    },
    {
      "file": "原始资料/2026-12-15-北岸医院-合同沟通.md",
      "kind": "document",
      "bytes": 94,
      "sha256": "79edc3a61e68fd4e5cc193e4f69501393015bf1378ab49c6d8d3d9e8d5b2b94c",
      "modifiedAt": "2026-12-17T18:15:06.054Z"
    },
    {
      "file": "快照/2026-12-10.json",
      "kind": "snapshot",
      "capturedAt": "2026-12-10",
      "opportunities": 7,
      "bytes": 616,
      "sha256": "4f8965e2d528969eee5a680ea20175529a256b29c552f7d1849f1f691fbc6625",
      "modifiedAt": "2026-12-16T18:19:59.027Z"
    },
    {
      "file": "报价/历史项目.csv",
      "kind": "table",
      "rows": 4,
      "bytes": 222,
      "sha256": "cd5290ebc5cb4028502565228d8659cac63a39d57741a7b25d432113be488d79",
      "modifiedAt": "2026-12-16T18:19:59.022Z"
    },
    {
      "file": "报价/报价单.csv",
      "kind": "table",
      "rows": 1,
      "bytes": 406,
      "sha256": "7edbba448331aa03b4285a105ec4a879ea0e4ef999e5c78cce688f6e8e320699",
      "modifiedAt": "2026-12-16T18:19:59.018Z"
    },
    {
      "file": "规则.json",
      "kind": "rules",
      "bytes": 439,
      "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
      "modifiedAt": "2026-12-16T18:30:18.211Z"
    },
    {
      "file": "销售/互动态.csv",
      "kind": "table",
      "rows": 7,
      "bytes": 1451,
      "sha256": "69645cf32a831ef25aa3ef240d9850f2bf69310142d440f73c80daba547f9fa5",
      "modifiedAt": "2026-12-16T18:19:59.009Z"
    },
    {
      "file": "销售/信号.csv",
      "kind": "table",
      "rows": 5,
      "bytes": 985,
      "sha256": "01f5afe5085ebbee7c121c5ccee109cd922feee86a5da9893afab55bb9d3c47a",
      "modifiedAt": "2026-12-16T18:19:59.013Z"
    },
    {
      "file": "销售/合同.csv",
      "kind": "table",
      "rows": 3,
      "bytes": 311,
      "sha256": "8d2455a8e40950e91415f5bf108bd17728ac0d9544d961a60113fba718bf8c26",
      "modifiedAt": "2026-12-16T18:19:58.994Z"
    },
    {
      "file": "销售/商机表.csv",
      "kind": "table",
      "rows": 7,
      "bytes": 1345,
      "sha256": "262cf16c8c3f133142a42056558c501be97c3baa5bf0403b6cb25b0fb9ac1e23",
      "modifiedAt": "2026-12-16T18:19:59.003Z"
    },
    {
      "file": "销售/回款计划.csv",
      "kind": "table",
      "rows": 4,
      "bytes": 198,
      "sha256": "bcd59e1f71d853bd48e5caf79dce28febe6ee2040224e66441377be63077cc1f",
      "modifiedAt": "2026-12-16T18:19:58.998Z"
    },
    {
      "file": "销售/目标.csv",
      "kind": "table",
      "rows": 2,
      "bytes": 52,
      "sha256": "a8730b26bafa9ffa139d5282c88fbf8af5c423a682dd238563526b1fd191bc06",
      "modifiedAt": "2026-12-16T18:19:58.989Z"
    }
  ],
  "skipped": [],
  "rulesSource": {
    "file": "规则.json",
    "status": "read",
    "bytes": 439,
    "sha256": "e2b6c8bb059114b046f073b74664a5fc3e3c3e5b184440557d26eda5a83746fc",
    "modifiedAt": "2026-12-16T18:30:18.211Z"
  },
  "rulesWarnings": [],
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
  }
} as const;
export const REAL_FILES = [
  {
    "path": "报价/报价单.csv",
    "dir": "报价",
    "name": "报价单.csv",
    "ext": ".csv",
    "bytes": 406,
    "lines": 3,
    "truncated": false,
    "preview": "报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期\nBJ-2026-1201,江北机场智慧运维一期,江北机场,工程,8800000,9%,4600000,1200,1800,3,1.5%,5000000,6%,180,12%,20%,否,150,2026-12-08\n"
  },
  {
    "path": "报价/历史项目.csv",
    "dir": "报价",
    "name": "历史项目.csv",
    "ext": ".csv",
    "bytes": 222,
    "lines": 6,
    "truncated": false,
    "preview": "项目ID,项目类型,人天数,人天单价,工期天,实际毛利率\nHJ-2025-03,工程,1600,2000,230,18.5%\nHJ-2025-08,工程,1450,1950,210,19.2%\nHJ-2026-01,工程,1700,2050,240,17.8%\nHJ-2026-05,软件,800,2200,120,22.0%\n"
  },
  {
    "path": "规则.json",
    "dir": "",
    "name": "规则.json",
    "ext": ".json",
    "bytes": 439,
    "lines": 20,
    "truncated": false,
    "preview": "{\n  \"highConfidenceMinBps\": 6000,\n  \"risk\": {\n    \"stagnationDays\": 21,\n    \"signalWindowDays\": 90,\n    \"promiseBubbleDays\": 14,\n    \"pipelineIncreaseBps\": 1500,\n    \"healthRiskMinRisks\": 3\n  },\n  \"quote\": {\n    \"floorMarginBps\": 1200,\n    \"targetMarginBps\": 1800,\n    \"maxStandardWarrantyYears\": 2,\n    \"minAdvanceRatioBps\": 3000,\n    \"fundingDaysAlert\": 120,\n    \"historyDeviationThresholdBps\": 1500,\n    \"minHistoricalSamples\": 2\n  }\n}\n"
  },
  {
    "path": "快照/2026-12-10.json",
    "dir": "快照",
    "name": "2026-12-10.json",
    "ext": ".json",
    "bytes": 616,
    "lines": 15,
    "truncated": false,
    "preview": "{\n  \"format\": 1,\n  \"capturedAt\": \"2026-12-10\",\n  \"note\": \"演示：上一周基线\",\n  \"opportunities\": {\n    \"OPP-1101\": { \"amountCents\": 1000000000, \"stage\": \"商务谈判\" },\n    \"OPP-1102\": { \"amountCents\": 1000000000, \"stage\": \"方案报价\" },\n    \"OPP-1103\": { \"amountCents\": 700000000, \"stage\": \"需求确认\" },\n    \"OPP-1104\": { \"amountCents\": 600000000, \"stage\": \"商务谈判\" },\n    \"OPP-1105\": { \"amountCents\": 400000000, \"stage\": \"方案报价\" },\n    \"OPP-1106\": { \"amountCents\": 300000000, \"stage\": \"方案报价\" },\n    \"OPP-1107\": { \"amountCents\": 200000000, \"stage\": \"已中标待签约\" }\n  }\n}\n"
  },
  {
    "path": "销售/合同.csv",
    "dir": "销售",
    "name": "合同.csv",
    "ext": ".csv",
    "bytes": 311,
    "lines": 5,
    "truncated": false,
    "preview": "合同ID,商机ID,客户,合同名称,签约日,合同金额\nHT-2026-039,OPP-1090,青禾食品,青禾食品产线数字化一期,2026-09-28,5200000\nHT-2026-041,OPP-1088,华辰集团,华辰集团仓储数字化一期,2026-10-15,8000000\nHT-2026-047,,宁海化工,宁海化工安全培训平台,2026-11-28,3500000\n"
  },
  {
    "path": "销售/互动态.csv",
    "dir": "销售",
    "name": "互动态.csv",
    "ext": ".csv",
    "bytes": 1451,
    "lines": 9,
    "truncated": false,
    "preview": "互动ID,商机ID,日期,类型,是否实质,参与角色,摘要,来源文件,定位,原文摘录\nINT-1101-01,OPP-1101,2026-12-12,拜访,是,技术口;商务口,确认评标时间,原始资料/2026-12-12-江北机场-标前沟通.md,第 2 段,评标结果预计下周出，控股领导会签仍需时间。\nINT-1102-01,OPP-1102,2026-11-03,会议,是,技术口,方案交流,原始资料/2026-11-03-岚山港-方案交流.md,第 2 段,方案框架已确认，下一步等客户内部立项。\nINT-1102-02,OPP-1102,2026-12-05,邮件,否,商务口,礼节性跟进,原始资料/2026-12-05-岚山港-礼节邮件.md,第 1 段,感谢上周交流，后续有进展再联系。\nINT-1103-01,OPP-1103,2026-12-01,电话,是,技术口,新接口人尚未明确,原始资料/2026-12-01-海川新材-电话纪要.md,第 1 段,客户确认原对接人已离职，新接口人还在安排。\nINT-1104-01,OPP-1104,2026-12-15,会议,是,商务口;法务,合同条款确认,原始资料/2026-12-15-北岸医院-合同沟通.md,第 1 段,法务已确认付款条款，质保年限还在谈。\nINT-1105-01,OPP-1105,2026-11-18,会议,是,技术口,采购流程沟通,原始资料/2026-11-18-锦程物流-方案沟通.md,第 1 段,技术方案通过，客户内部采购流程尚未启动。\nINT-1107-01,OPP-1107,2026-12-14,电话,是,商务口,合同盖章,原始资料/2026-12-14-青禾食品-中标确认.md,第 1 段,中标通知已收到，合同正在走盖章流程。\n"
  },
  {
    "path": "销售/回款计划.csv",
    "dir": "销售",
    "name": "回款计划.csv",
    "ext": ".csv",
    "bytes": 198,
    "lines": 6,
    "truncated": false,
    "preview": "合同ID,应回款日,应回款金额,已回款金额\nHT-2026-041,2026-11-30,2400000,2400000\nHT-2026-041,2026-12-31,2400000,0\nHT-2026-047,2026-12-15,1750000,1000000\nHT-2026-047,2027-01-15,1750000,0\n"
  },
  {
    "path": "销售/目标.csv",
    "dir": "销售",
    "name": "目标.csv",
    "ext": ".csv",
    "bytes": 52,
    "lines": 4,
    "truncated": false,
    "preview": "季度,目标金额\n2026Q3,35000000\n2026Q4,40000000\n"
  },
  {
    "path": "销售/商机表.csv",
    "dir": "销售",
    "name": "商机表.csv",
    "ext": ".csv",
    "bytes": 1345,
    "lines": 9,
    "truncated": false,
    "preview": "商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\nOPP-1101,江北机场智慧运维一期,江北机场,周敏,12000000,商务谈判,2026-12-28,是,是,控股领导会签；技术评标结果待出,客户口头把二期纳入本期，尚未上会确认,技术分已过，商务待定\nOPP-1102,岚山港设备数字孪生,岚山港,周敏,9000000,方案报价,2026-12-31,否,否,预算口未确认；方案范围未锁定；决策人未见,客户主动缩减一期范围,竞品已进入第二期交流\nOPP-1103,海川新材智能工厂,海川新材,李想,7000000,需求确认,2027-01-15,未知,未知,原对接人已离职，新接口人待确认,,关键人变动\nOPP-1104,北岸医院后勤一体化,北岸医院,王倩,6000000,商务谈判,2026-12-20,是,是,合同条款待法务；质保年限有争议,,法务条款在走\nOPP-1105,锦程物流调度升级,锦程物流,李想,4000000,方案报价,2026-12-22,否,是,质保年限待谈；采购流程未走,,\nOPP-1106,远达化工安全大脑,远达化工,王倩,3000000,方案报价,2026-12-26,未知,未知,招标准入资质未确认；技术交流刚启动,,\nOPP-1107,青禾食品产线数字化一期,青禾食品,周敏,2000000,已中标待签约,2026-12-19,是,是,合同盖章流程,,已中标\n"
  },
  {
    "path": "销售/信号.csv",
    "dir": "销售",
    "name": "信号.csv",
    "ext": ".csv",
    "bytes": 985,
    "lines": 7,
    "truncated": false,
    "preview": "信号ID,商机ID,日期,类型,内容,来源文件,定位,原文摘录\nSIG-1102-01,OPP-1102,2026-11-25,竞品提及,友商云枢进入第二期交流,原始资料/2026-11-25-岚山港-竞品邮件.md,第 1 段,客户提到友商云枢已进入第二期交流。\nSIG-1102-02,OPP-1102,2026-11-28,比价,客户开始比较两家报价,原始资料/2026-11-28-岚山港-比价邮件.md,第 1 段,客户开始比较两家报价，希望我们说明差异。\nSIG-1102-03,OPP-1102,2026-11-28,销售承诺,月底前给最终方案,原始资料/2026-11-28-岚山港-承诺邮件.md,第 1 段,我们承诺月底前给出最终方案。\nSIG-1102-04,OPP-1102,2026-11-06,事实进展,完成现场调研,原始资料/2026-11-06-岚山港-调研纪要.md,第 1 段,完成现场调研并提交调研记录。\nSIG-1103-01,OPP-1103,2026-11-30,关键人失联,原对接人已离职,原始资料/2026-11-30-海川新材-离职通知.md,第 1 段,原项目对接人已离职，新接口人尚未确定。\n"
  },
  {
    "path": "原始资料/2026-11-03-岚山港-方案交流.md",
    "dir": "原始资料",
    "name": "2026-11-03-岚山港-方案交流.md",
    "ext": ".md",
    "bytes": 125,
    "lines": 5,
    "truncated": false,
    "preview": "# 2026-11-03 岚山港方案交流\n\n客户技术与采购参加。\n方案框架已确认，下一步等客户内部立项。\n"
  },
  {
    "path": "原始资料/2026-11-06-岚山港-调研纪要.md",
    "dir": "原始资料",
    "name": "2026-11-06-岚山港-调研纪要.md",
    "ext": ".md",
    "bytes": 68,
    "lines": 4,
    "truncated": false,
    "preview": "# 岚山港现场调研\n\n完成现场调研并提交调研记录。\n"
  },
  {
    "path": "原始资料/2026-11-18-锦程物流-方案沟通.md",
    "dir": "原始资料",
    "name": "2026-11-18-锦程物流-方案沟通.md",
    "ext": ".md",
    "bytes": 100,
    "lines": 4,
    "truncated": false,
    "preview": "# 2026-11-18 锦程物流方案沟通\n\n技术方案通过，客户内部采购流程尚未启动。\n"
  },
  {
    "path": "原始资料/2026-11-25-岚山港-竞品邮件.md",
    "dir": "原始资料",
    "name": "2026-11-25-岚山港-竞品邮件.md",
    "ext": ".md",
    "bytes": 77,
    "lines": 4,
    "truncated": false,
    "preview": "# 岚山港竞品动态\n\n客户提到友商云枢已进入第二期交流。\n"
  },
  {
    "path": "原始资料/2026-11-28-岚山港-比价邮件.md",
    "dir": "原始资料",
    "name": "2026-11-28-岚山港-比价邮件.md",
    "ext": ".md",
    "bytes": 86,
    "lines": 4,
    "truncated": false,
    "preview": "# 岚山港比价动态\n\n客户开始比较两家报价，希望我们说明差异。\n"
  },
  {
    "path": "原始资料/2026-11-28-岚山港-承诺邮件.md",
    "dir": "原始资料",
    "name": "2026-11-28-岚山港-承诺邮件.md",
    "ext": ".md",
    "bytes": 68,
    "lines": 4,
    "truncated": false,
    "preview": "# 岚山港跟进承诺\n\n我们承诺月底前给出最终方案。\n"
  },
  {
    "path": "原始资料/2026-11-30-海川新材-离职通知.md",
    "dir": "原始资料",
    "name": "2026-11-30-海川新材-离职通知.md",
    "ext": ".md",
    "bytes": 89,
    "lines": 4,
    "truncated": false,
    "preview": "# 海川新材对接人变动\n\n原项目对接人已离职，新接口人尚未确定。\n"
  },
  {
    "path": "原始资料/2026-12-01-海川新材-电话纪要.md",
    "dir": "原始资料",
    "name": "2026-12-01-海川新材-电话纪要.md",
    "ext": ".md",
    "bytes": 103,
    "lines": 4,
    "truncated": false,
    "preview": "# 2026-12-01 海川新材电话纪要\n\n客户确认原对接人已离职，新接口人还在安排。\n"
  },
  {
    "path": "原始资料/2026-12-05-岚山港-礼节邮件.md",
    "dir": "原始资料",
    "name": "2026-12-05-岚山港-礼节邮件.md",
    "ext": ".md",
    "bytes": 68,
    "lines": 4,
    "truncated": false,
    "preview": "# 致谢与问候\n\n感谢上周交流，后续有进展再联系。\n"
  },
  {
    "path": "原始资料/2026-12-12-江北机场-标前沟通.md",
    "dir": "原始资料",
    "name": "2026-12-12-江北机场-标前沟通.md",
    "ext": ".md",
    "bytes": 180,
    "lines": 6,
    "truncated": false,
    "preview": "# 2026-12-12 江北机场标前沟通\n\n参与人：周敏、客户技术负责人。\n技术评标材料已完成。\n评标结果预计下周出，控股领导会签仍需时间。\n"
  },
  {
    "path": "原始资料/2026-12-14-青禾食品-中标确认.md",
    "dir": "原始资料",
    "name": "2026-12-14-青禾食品-中标确认.md",
    "ext": ".md",
    "bytes": 94,
    "lines": 4,
    "truncated": false,
    "preview": "# 2026-12-14 青禾食品中标确认\n\n中标通知已收到，合同正在走盖章流程。\n"
  },
  {
    "path": "原始资料/2026-12-15-北岸医院-合同沟通.md",
    "dir": "原始资料",
    "name": "2026-12-15-北岸医院-合同沟通.md",
    "ext": ".md",
    "bytes": 94,
    "lines": 4,
    "truncated": false,
    "preview": "# 2026-12-15 北岸医院合同沟通\n\n法务已确认付款条款，质保年限还在谈。\n"
  },
  {
    "path": "README.md",
    "dir": "",
    "name": "README.md",
    "ext": ".md",
    "bytes": 1081,
    "lines": 22,
    "truncated": false,
    "preview": "# 生意管家 · 演示数据\n\n这是 V0.1 的 L0 数据示例：只读现有表格与文件，不要求任何人填表。\n\n- `销售/目标.csv` — 季度目标\n- `销售/商机表.csv` — 在途商机与补齐条件\n- `销售/合同.csv` — 已签合同\n- `销售/回款计划.csv` — 本季回款计划\n- `销售/互动态.csv` — 会议、邮件、电话的实质接触记录\n- `销售/信号.csv` — 从原始材料里提取的竞品、承诺、事实进展、关键人信号\n- `报价/报价单.csv` — 当前报价参数\n- `报价/历史项目.csv` — 同类项目历史基线\n- `快照/2026-12-10.json` — 上一周基线\n- `原始资料/` — 证据原文（Markdown）\n- `规则.json` — 可调的业务假设\n\n完整字段说明、证据格式与计算口径见 [数据合同](../../docs/design/DATA-CONTRACT.md) 与 [证据规则](../../docs/design/EVIDENCE.md)。\n\n## 这是合成数据\n\n本目录中的人名、公司、项目和金额均为虚构。不要把它当作真实经营数据；替换为真实数据前，请先由老板确认口径与权限。\n"
  }
] as const;
