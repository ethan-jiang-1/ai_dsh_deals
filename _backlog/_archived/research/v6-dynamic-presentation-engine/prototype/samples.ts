/**
 * 7 high-span benchmark deals spanning ALL 6 closed orthogonal archetypes + 1 unknown long-tail fallback:
 * 1. BJ-2026-1201 (Fixed Delivery) — pulled LIVE from REAL_SNAPSHOT & REAL_ORIGINALS (zero hardcoded math!)
 * 2. DEAL-EPC-204 (Trade / Back-to-Back EPC)
 * 3. DEAL-SAAS-308 (Recurring SaaS / Managed O&M)
 * 4. DEAL-TM-412 (Time & Material Staffing)
 * 5. DEAL-OEM-509 (Custom OEM / NRE Milestone Mfg)
 * 6. DEAL-COMP-601 (Composite Multi-Subpackage Mega Deal — Cross-Subsidy Trap)
 * 7. DEAL-TAIL-999 (Unknown Long-Tail Deal — Guaranteed Fallback Match #6)
 */
import { REAL_ORIGINALS, REAL_SNAPSHOT, REAL_SOURCES } from './generated-data.ts'
import type { DealEvidenceItem, DealRecord } from './economics-core.ts'

export function buildRealFixedDeliveryDeal(): DealRecord {
  const realQuote = REAL_SNAPSHOT.quotes.quotes[0]
  const rawEv = [
    ...(realQuote.evidence ?? []),
    ...(realQuote.historyDeviation?.evidence ?? []),
  ]
  const evidence: DealEvidenceItem[] = rawEv.map((e: any) => {
    const orig = REAL_ORIGINALS[e.evidenceId] as Record<string, any> | undefined
    return {
      evidenceId: String(e.evidenceId),
      kind: (e.kind ?? 'table') as 'table' | 'document' | 'snapshot',
      file: String(e.file ?? ''),
      locator: String(e.locator ?? ''),
      excerpt: String(e.excerpt ?? ''),
      verified: Boolean(e.verified),
      sourceTag: '真实演示工作区',
      fullText: orig?.content ? String(orig.content) : (orig?.row ? JSON.stringify(orig.row, null, 2) : String(e.excerpt ?? '')),
    }
  })

  const hb = realQuote.historyDeviation?.available && realQuote.historyDeviation?.baseline
    ? {
        projectType: String(realQuote.historyDeviation.projectType),
        sampleSize: Number(realQuote.historyDeviation.sampleSize),
        personDaysHundredths: Number(realQuote.historyDeviation.baseline.personDaysHundredths),
        dayRateCents: Number(realQuote.historyDeviation.baseline.dayRateCents),
        durationDays: Number(realQuote.historyDeviation.baseline.durationDays),
        thresholdBps: Number(realQuote.historyDeviation.thresholdBps),
      }
    : null

  return {
    dealId: String(realQuote.quoteId),
    title: String(realQuote.project),
    customer: String(realQuote.customer),
    asOf: String(REAL_SNAPSHOT.asOf),
    sourceChannel: 'real-ledger',
    projectTypeHint: String(realQuote.projectType),
    summaryNote: '来自仓库真实演示工作区 deals-workspace/生意管家（回归验证：与 V5 quote-core.ts 1 分不差）',
    fixedDelivery: {
      quoteInput: { ...realQuote.inputs },
      rules: {
        floorMarginBps: REAL_SOURCES.effectiveRules.quote.floorMarginBps,
        targetMarginBps: REAL_SOURCES.effectiveRules.quote.targetMarginBps,
        maxStandardWarrantyYears: REAL_SOURCES.effectiveRules.quote.maxStandardWarrantyYears,
        minAdvanceRatioBps: REAL_SOURCES.effectiveRules.quote.minAdvanceRatioBps,
        fundingDaysAlert: REAL_SOURCES.effectiveRules.quote.fundingDaysAlert,
      },
      historyBaseline: hb,
    },
    evidence,
    unknowns: [
      {
        field: '现场第三方联调范围边界',
        missingSource: '江北机场 SOW 技术附件（范围边界=否）',
        impact: '若未划清边界，实施人天极易从 1,200 滑向历史中位 1,600 人天',
      },
    ],
  }
}

export function buildV6DealDeck(): DealRecord[] {
  const realFixed = buildRealFixedDeliveryDeal()
  const asOf = String(REAL_SNAPSHOT.asOf)

  const tradeEpc: DealRecord = {
    dealId: 'DEAL-EPC-204',
    title: '华东三甲医院 CT 影像设备集成采购',
    customer: '华东医科大学附属医院',
    asOf,
    sourceChannel: 'simulated-ledger',
    summaryNote: '典型设备分销背靠背垫资单：账面差价看似赚钱，实则被 180 天回款 vs 30 天现款与口头返点压穿。',
    tradeEpc: {
      quoteAmountCents: 1_200_000_000, // 1200 万
      vatRateBps: 1300,
      bomCostCents: 1_070_000_000, // 1070 万 BOM 进价
      bomVatRateBps: 1300,
      rebateRateBps: 400, // 4% 厂商返点（但未书面锁死！）
      rebateLocked: false,
      logisticsAndInstallCents: 28_000_000, // 28 万物流吊装与机房配合
      customerAdvanceBps: 1000, // 医院首付仅 10%
      upstreamPrepayBps: 10000, // 厂商 30 天内全款
      customerPayDays: 180,
      supplierPayDays: 30,
      annualCapitalRateBps: 600,
      surchargeRateBps: 1200,
      floorNetMarginBps: 600, // 贸易底线 6%
      targetNetMarginBps: 1200, // 贸易目标 12%
      peakCashCapCents: 500_000_000, // 单笔垫资红线 500 万
    },
    evidence: [
      {
        evidenceId: 'ev_v6_trade_01',
        kind: 'table',
        file: '模拟台账/医疗设备投标报价.xlsx',
        locator: 'Sheet1 第 4 行',
        excerpt: '中标限价=1200万；厂商供货价=1070万（13%专票）；医院首付10%，验收后180天结算；上游供货30天内全款。',
        verified: true,
        sourceTag: 'V6 跨业态样本',
        fullText: '项目：华东三甲医院 CT 影像设备集成采购\n含税投标总价：¥12,000,000（13% 增值税）\n上游 BOM 采购价：¥10,700,000（厂商要求发货后 30 天付清）\n吊装/物流/机房改造配合费：¥280,000\n医院付款节奏：签约 10%，验收合格后 180 天付 70%，质保金 20%。',
      },
      {
        evidenceId: 'ev_v6_trade_02',
        kind: 'document',
        file: '模拟纪要/厂商渠道经理微信截图.md',
        locator: '2026-12-18',
        excerpt: '渠道经理口头表示「年底冲量可以申请 4% 返点，但要先走完内部审批，目前无法写进本单供货合同」。',
        verified: true,
        sourceTag: 'V6 跨业态样本',
        fullText: '【2026-12-18 微信沟通摘录】\n销售：这单医院压价狠，没有 4% 返点我们净利不够覆盖垫资。\n厂商渠道经理：年底冲量原则上给你们申请 4% 季度返点，但要等明年 Q1 考核完统一折让，这单采购合同里先不写。',
      },
    ],
    unknowns: [
      {
        field: '厂商 4% 季度返点书面协议',
        missingSource: '厂商盖章补充协议 / 返点政策附件',
        impact: '未书面锁死，按防自欺规则当前计 ¥0；若落空将少赚约 ¥37.9 万',
        askPrompt: {
          header: '确认返点锁约策略',
          question: '对于厂商口头承诺的 4% 返点，您倾向于怎么处理？',
          options: [
            { label: '不写进合同绝不计入利润（推荐）', description: '按裸价倒逼医院提价或上游给 90 天账期' },
            { label: '要求厂商先出书面特批函再签单', description: '锁定返点后再推进签约' },
          ],
        },
      },
    ],
  }

  const recurringSaas: DealRecord = {
    dealId: 'DEAL-SAAS-308',
    title: '连锁零售 300 门店智慧巡检 SaaS',
    customer: '鲜果优选连锁集团',
    asOf,
    sourceChannel: 'simulated-ledger',
    summaryNote: '典型 SaaS 订阅单：没有「1200 人天」，死穴在首年大折扣叠加前置实施/获客成本 + 多年未锁约导致的假 3 年真 1 年陷阱。',
    recurringSaas: {
      seats: 300,
      seatUnitLabel: '家门店',
      listAnnualPriceCents: 480_000, // 4800 元/店/年，目录 ARR 144 万
      discountBps: 3000, // 销售给了 30% 大折扣 → 折后 100.8 万/年
      contractYears: 3,
      onboardingFeeCents: 10_000_000, // 仅收 10 万上线费
      onboardingCostCents: 65_000_000, // 300 门店对接 ERP/POS 前置投入 65 万
      cacCents: 35_000_000, // 渠道+销售获客 35 万
      variableCloudOpsBps: 1800, // 云资源与客户成功变动成本 18%
      vatRateBps: 600,
      prepaidAnnually: true,
      renewalLocked: false, // 致命坑：按 3 年价打折，但允许满 1 年无责退出！
      maxPaybackMonthsTenths: 120, // 回本红线 <= 12.0 个月
      targetPaybackMonthsTenths: 80, // 优秀 <= 8.0 个月
      floorMarginBps: 4500, // 锁约期毛利底线 45%
    },
    evidence: [
      {
        evidenceId: 'ev_v6_saas_01',
        kind: 'table',
        file: '模拟台账/SaaS订阅报价测算.csv',
        locator: '第 2 行',
        excerpt: '300家门店 × ¥4,800/店/年，客户要求7折（折让30%），一次性上线费¥100,000；前置对接投入¥650,000 + 获客¥350,000。',
        verified: true,
        sourceTag: 'V6 跨业态样本',
        fullText: '客户：鲜果优选连锁集团（300 门店）\n目录年费：¥4,800/门店/年（目录 ARR ¥144 万）\n谈判方案：7 折（折后含税 ARR ¥100.8 万），口头意向合作 3 年，上线对接费 ¥10 万。\n交付评估：需定制对接老旧 POS 网关，前置实施成本 ¥65 万；销售与渠道返佣 ¥35 万；云与客服变动成本约占 ARR 18%。',
      },
      {
        evidenceId: 'ev_v6_saas_02',
        kind: 'document',
        file: '模拟法务/鲜果优选主服务协议批注.md',
        locator: '第 8.3 条',
        excerpt: '客户法务批注：「集团预算按自然年审批，满 12 个月后甲方提前 30 天书面通知即可不续约且不承担违约责任」。',
        verified: true,
        sourceTag: 'V6 跨业态样本',
        fullText: '第 8.3 条（客户法务修订）：本协议名义合作期 3 年，但因甲方预算按年审批，第一服务年届满前 30 日甲方有权书面通知终止后续年度，双方互不承担违约金。',
      },
    ],
    unknowns: [
      {
        field: '第 2 年起门店扩张增购定价权',
        missingSource: '主服务协议增购附件',
        impact: '若未约定新开门店按目录价计费，客户将把 7 折无限期锁定到所有新增门店',
      },
    ],
  }

  const timeMaterial: DealRecord = {
    dealId: 'DEAL-TM-412',
    title: '城商行数据中台 12 人驻场服务（6 个月）',
    customer: '江南城市商业银行',
    asOf,
    sourceChannel: 'simulated-ledger',
    summaryNote: '典型按人月驻场单（T&M）：没有 BOM 和 MOQ，死穴在银行压价 10% + 12% 替补空窗 + 季结 105 天 + 变相免费加班封顶。',
    timeMaterial: {
      roles: [
        { role: '架构师/高级', count: 3, months: 6, monthlyRateCents: 4_200_000, monthlyCostCents: 2_850_000 },
        { role: '中级数据开发', count: 6, months: 6, monthlyRateCents: 3_100_000, monthlyCostCents: 2_100_000 },
        { role: '测试/ETL 运维', count: 3, months: 6, monthlyRateCents: 2_300_000, monthlyCostCents: 1_550_000 },
      ],
      discountBps: 1000, // 银行采购压价 10%
      idleRateBps: 1200, // 入场背景调查+替补交接+请假折损约 12%
      billingCycleDays: 105, // 季结+行内审批 105 天
      vatRateBps: 600,
      surchargeRateBps: 1200,
      annualCapitalRateBps: 600,
      overtimeCappedFree: true,
      floorMarginBps: 2000,
      targetMarginBps: 3000,
    },
    evidence: [
      {
        evidenceId: 'ev_v6_tm_01',
        kind: 'table',
        file: '模拟台账/驻场外包费率表.csv',
        locator: '第 2–4 行',
        excerpt: '高级3人(¥4.2万/月)、中级6人(¥3.1万/月)、测试3人(¥2.3万/月)，服务6个月共72人月；采购要求总费率下浮10%且季度验收后结算。',
        verified: true,
        sourceTag: 'V6 跨业态样本',
        fullText: '客户：江南城市商业银行\n角色配置：高级 3 人（费率 4.2万/成本 2.85万）、中级 6 人（费率 3.1万/成本 2.1万）、测试 3 人（费率 2.3万/成本 1.55万），周期 6 个月（72 人月）。\n结算条款：按季度汇总工时单，审批后 30 天付款（平均回款周期 ~105 天）；上线期间免费配合加班且总价封顶。',
      },
    ],
    unknowns: [
      {
        field: '行内安全背调周期是否计费',
        missingSource: '驻场 SLA 附件',
        impact: '若 2 周背调空窗期不计费，实际闲置损耗将从 12% 升至 16%',
      },
    ],
  }

  const milestoneMfg: DealRecord = {
    dealId: 'DEAL-OEM-509',
    title: '工业边缘网关定制研发 + 首批 2000 台 OEM',
    customer: '远景装备制造集团',
    asOf,
    sourceChannel: 'simulated-ledger',
    summaryNote: '典型定制制造/OEM 里程碑单：死穴在 80 万开模与硬件研发费沉淀，一旦客户把 2000 台意向砍到 800 台立刻从盈利变巨亏！',
    milestoneMfg: {
      orderQty: 2000,
      unitLabel: '台',
      unitPriceCents: 210_000, // ¥2,100/台（2000台总价420万；按2000台看似有条件接，一砍单立刻倒亏！）
      unitMaterialProcessCostCents: 112_000, // 物料+SMT加工 ¥1,120/台
      nreCostCents: 80_000_000, // 模具+工业设计+3C认证研发 NRE 80 万
      customerNreShareBps: 2500, // 客户只愿承担 25%（20万），我方倒垫 60 万
      scrapRateBps: 400, // 4% 首批良率/返修损耗
      prepayMaterialDays: 90,
      customerAdvanceBps: 2500,
      vatRateBps: 1300,
      annualCapitalRateBps: 600,
      moqBindingClause: false, // 仅意向框架，无砍单补差！
      floorMarginBps: 1500,
      targetMarginBps: 2400,
    },
    evidence: [
      {
        evidenceId: 'ev_v6_oem_01',
        kind: 'table',
        file: '模拟台账/OEM开模与批量核算.xlsx',
        locator: 'BOM页 第 6 行',
        excerpt: '意向首批2000台×¥2,100/台；单台BOM与加工¥1,120（按4%良率损耗）；模具+认证+硬件NRE合计¥800,000，客户仅付25%。',
        verified: true,
        sourceTag: 'V6 跨业态样本',
        fullText: '项目：工业边缘网关定制研发与 OEM 生产\n开模/NRE/3C防爆认证总投入：¥800,000（客户仅同意支付 ¥200,000 开发费）\n意向采购量：2,000 台，含税单价 ¥2,100/台；单台物料+SMT+测试成本 ¥1,120，首批预计良率损耗 4%。\n风险点：框架协议中「2,000 台」写为预计采购量，未约定未满起订量时的 NRE 补差。',
      },
    ],
    unknowns: [
      {
        field: '芯片长交期备料买断责任',
        missingSource: '供应链备料补充条款',
        impact: '工业级主控芯片交期 12 周，若客户取消第二批提货，已备呆滞料无追索权',
      },
    ],
  }

  const compositeMega: DealRecord = {
    dealId: 'DEAL-COMP-601',
    title: '滨海港「硬件 + 平台集成 + 3 年运维」混合大单',
    customer: '滨海港务集团',
    asOf,
    sourceChannel: 'simulated-ledger',
    summaryNote: '第 6 类多子包混合态：同时包含 #2 硬件 + #1 定制平台 + #3 3 年运维；核心威力是揭穿「硬件亏 62 万指望未锁死的 3 年运维填坑」的致命交叉补贴陷阱！',
    compositeGeneral: {
      mode: 'composite',
      floorMarginBps: 1200,
      targetMarginBps: 1800,
      subPackages: [
        {
          id: 'pkg-hw',
          label: '子包 A · 智能闸口与边缘服务器',
          archetypeId: 'trade-epc',
          revenueExVatCents: 680_000_000, // 680 万不含税
          costCents: 720_000_000, // 为中标硬件倒贴 40 万！
          financingCostCents: 22_000_000, // 加上垫资实亏 62 万
          peakCashOutCents: 340_000_000,
          lockedByContract: true,
          lockNote: '一期硬件采购必执行',
        },
        {
          id: 'pkg-impl',
          label: '子包 B · 调度平台定制集成',
          archetypeId: 'fixed-delivery',
          revenueExVatCents: 420_000_000, // 420 万不含税
          costCents: 350_000_000,
          financingCostCents: 12_000_000,
          peakCashOutCents: 150_000_000,
          lockedByContract: true,
          lockNote: '一期交付必执行',
        },
        {
          id: 'pkg-om',
          label: '子包 C · 3 年智慧运维年费包',
          archetypeId: 'recurring-saas',
          revenueExVatCents: 360_000_000, // 3 年共 360 万
          costCents: 140_000_000,
          financingCostCents: 5_000_000,
          peakCashOutCents: 20_000_000,
          lockedByContract: false, // 致命雷：运维合同一年一签，第 2 年可换人！
          lockNote: '条款允许每年末单方不续签（未锁死）',
        },
      ],
    },
    evidence: [
      {
        evidenceId: 'ev_v6_comp_01',
        kind: 'table',
        file: '模拟台账/滨海港总包分项报价.xlsx',
        locator: '汇总页 第 2–5 行',
        excerpt: '硬件子包不含税680万（采购+垫资742万，亏62万）；平台集成420万（净赚58万）；3年运维360万（净赚215万，一年一签）。',
        verified: true,
        sourceTag: 'V6 混合大单样本',
        fullText: '项目：滨海港智慧闸口与调度平台总包\n销售汇报口径：整包不含税收入 1,460 万，净毛利 211 万，综合毛利率 14.45%（看似高于 12% 红线）。\n引擎拆包穿透：\n1. 硬件子包：实亏 -¥62 万（销售为拿标压低硬件报价）；\n2. 平台集成子包：净赚 +¥58 万（刚好抵掉硬件亏损，一期整体倒亏 -¥4 万）；\n3. 3 年运维子包：预计净赚 +¥215 万，但招标文件注明「运维服务按年考核续签」，未与硬件让利绑定！',
      },
    ],
    unknowns: [
      {
        field: '港口主从合同捆绑违约金',
        missingSource: '滨海港招投标澄清函',
        impact: '若不能将 3 年运维与硬件让利绑定，一期交付结束即面临实亏 -¥4 万的风险',
      },
    ],
  }

  const longTailFallback: DealRecord = {
    dealId: 'DEAL-TAIL-999',
    title: '跨境出海品牌「GMV 抽佣代运营 + 垫付投放」',
    customer: '星海消费电子出海部',
    asOf,
    sourceChannel: 'simulated-ledger',
    summaryNote: '故意设计的全新长尾奇葩单（不在 1–5 任何一类）：验证第 3 段保底合同 100% Guaranteed Match、绝不空白、缺项标「待核实」且可一键换镜头！',
    compositeGeneral: {
      mode: 'general-fallback',
      grossRevenueCents: 240_000_000, // 预估 GMV 3000 万 × 8% 抽佣 = 240 万
      vatRateBps: 600,
      knownCosts: [
        { label: '已承诺先行垫付海外广告投放款', amountCents: 80_000_000, verified: true },
        { label: '运营与设计专班 6 个月固定人力', amountCents: 72_000_000, verified: true },
      ],
      knownFundingDays: null, // 缺失对账回款周期 — 绝不填假 0！
      annualCapitalRateBps: 600,
      floorMarginBps: 1800,
      targetMarginBps: 2800,
      businessDescription: '按海外独立站月度 GMV 8% 阶梯抽佣，但我方须先垫付 80 万首季投放款；无标准人天/BOM/席位/MOQ 字段。',
    },
    evidence: [
      {
        evidenceId: 'ev_v6_tail_01',
        kind: 'document',
        file: '模拟纪要/跨境代运营合作意向书.md',
        locator: '第 2–4 条',
        excerpt: '预计半年 GMV 3000 万按 8% 抽佣（约 240 万）；我方先垫 80 万海外投放预算并配 4 人运营专班；退货扣减口径与对账周期尚未写明。',
        verified: true,
        sourceTag: 'V6 未知长尾样本',
        fullText: '【合作意向书摘录】\n1. 结算方式：不收固定服务费，按海外站点月度 GMV 的 8% 分成（客户口头预计半年做到 3,000 万 GMV）。\n2. 前期投入：我方先行垫付 80 万海外广告投放费用，同时配置 4 人跨境运营专班（6 个月人力约 72 万）。\n3. 缺失项：未约定 GMV 是否剔除退货/拒付、未约定投放款收回顺序、未明确月结对账天数。',
      },
    ],
    unknowns: [
      {
        field: '海外退货与拒付（Chargeback）扣减比例',
        missingSource: '品牌方历史 6 个月独立站退货率报表',
        impact: '若退货率达 12%–18%，按净 GMV 抽佣收入直接缩水 30–43 万',
        askPrompt: {
          header: '澄清未知长尾单口径',
          question: '客户这个跨境品类历史退货率大约在什么区间？垫付的 80 万投放款谁先回收？',
          options: [
            { label: '退货率 <8%，投放款优先从回款扣除', description: '风险可控，可按保守预留继续谈' },
            { label: '退货率 15%+ 或投放款无保底回收', description: '高危敞口，建议改固定服务费 + 客户直充投放账户' },
            { label: '暂无数据（先留待核实）', description: '保持「待核实」，先让客户交历史报表再签' },
          ],
        },
      },
      {
        field: '平台结算与对账回款周期（天）',
        missingSource: '合作协议结算条款',
        impact: '决定 80 万垫付投放款的资金占用成本与坏账暴露期，当前不填假 0',
      },
    ],
  }

  return [realFixed, tradeEpc, recurringSaas, timeMaterial, milestoneMfg, compositeMega, longTailFallback]
}
