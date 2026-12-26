import { V8_DATA } from './generated-data.ts'
import {
  evaluateQuoteSandbox,
  evaluateSingleQuote,
  type HistoryBaseline,
  type QuoteCalcInput,
  type QuoteRules,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'

type LifecycleStage = 'negotiating' | 'active' | 'exploring' | 'past'
type Tone = 'danger' | 'warn' | 'ok' | 'neutral'
type L2Mode = 'none' | 'sandbox' | 'audit' | 'qualify' | 'collections'
type GateDecision = 'pending' | 'verified' | 'override'

interface EvidenceItem {
  id: string
  file: string
  friendlySource: string
  locator: string
  excerpt: string
  readableExcerpt: string
  verified: boolean
  rawText?: string
}

interface PaymentMilestone {
  dueDate: string
  dueCents: number
  receivedCents: number
  outstandingCents: number
  overdueDays: number
}

interface QualificationItem {
  id: string
  label: string
  hint: string
  checked: boolean
}

interface DealPromptOption {
  label: string
  question: string
}

interface DealItem {
  id: string
  name: string
  customer: string
  owner: string
  stage: LifecycleStage
  stageText: string
  amountCents: number
  quoteAmountCents?: number
  expectedDate?: string
  tone: Tone
  badgeText: string
  oneLineSummary: string
  l1Headline: string
  l1Copy: string
  facts: { label: string; main: string; sub?: string }[]
  evidences: EvidenceItem[]
  quoteInput?: QuoteCalcInput
  isEstimatedQuote?: boolean
  historyBaseline?: HistoryBaseline
  payments?: PaymentMilestone[]
  unscheduledCents?: number
  qualification?: QualificationItem[]
  quickAsks: DealPromptOption[]
  pastMeta?: {
    projectType: string
    personDays: number
    dayRateYuan: number
    durationDays: number
    marginText: string
  }
  isCustom?: boolean
}

interface SandboxDraft {
  quoteWanInt: number
  personDaysInt: number
  warrantyYears: number
  fundingDays: number
  advancePct: number
}

interface InlineReply {
  question: string
  answer: string
  actionLabel?: string
  actionMode?: L2Mode
  actionPatch?: Partial<SandboxDraft>
}

interface AppState {
  scene: 'daily' | 'day0' | 'fresh'
  viewMode: 'list' | 'kanban'
  theme: 'light' | 'dark'
  immersive: boolean
  showCashTimeline: boolean
  stageFilter: 'all' | LifecycleStage
  searchQuery: string
  pastExpanded: boolean
  selectedDealId: string | null
  l2Mode: L2Mode
  expandedEvidenceIds: Set<string>
  showSettings: boolean
  reminderEnabled: boolean
  toast: string | null
  rules: QuoteRules
  sandboxDrafts: Record<string, SandboxDraft>
  qualifyState: Record<string, Record<string, boolean>>
  gateState: Record<string, Record<string, GateDecision>>
  dealReplies: Record<string, InlineReply[]>
  dealAskDraft: string
  customDeals: DealItem[]
  day0Draft: string
  quickDraft: string
  copiedNote: string | null
  showBattleCard: boolean
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function parseYuanToCents(raw: string): number {
  const cleaned = String(raw ?? '').replaceAll(',', '').trim()
  if (!cleaned) return 0
  const n = Number(cleaned)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100)
}

function parsePctToBps(raw: string): number {
  const cleaned = String(raw ?? '').replace('%', '').trim()
  const n = Number(cleaned)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100)
}

function formatWanFromCents(cents: number | bigint): string {
  const big = typeof cents === 'bigint' ? cents : BigInt(Math.round(cents))
  const neg = big < 0n
  const abs = neg ? -big : big
  const tenthsWan = (abs + 50_000n) / 100_000n
  const whole = tenthsWan / 10n
  const frac = tenthsWan % 10n
  const body = frac === 0n ? `${whole.toString()}万` : `${whole.toString()}.${frac.toString()}万`
  return `${neg ? '-¥' : '¥'}${body}`
}

function formatBpsPct(bps: bigint | number | null): string {
  if (bps === null) return '算不出'
  const big = typeof bps === 'bigint' ? bps : BigInt(Math.round(bps))
  const neg = big < 0n
  const abs = neg ? -big : big
  const tenths = (abs + 5n) / 10n
  const whole = tenths / 10n
  const frac = tenths % 10n
  return `${neg ? '-' : ''}${whole.toString()}.${frac.toString()}%`
}

function daysBetween(startIso: string, endIso: string): number {
  const a = Date.parse(`${startIso}T00:00:00Z`)
  const b = Date.parse(`${endIso}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
  return Math.floor((b - a) / 86_400_000)
}

function friendlySourceName(file: string): string {
  if (file.includes('商机表')) return '商机登记表'
  if (file.includes('合同')) return '已签合同表'
  if (file.includes('回款计划')) return '回款排期表'
  if (file.includes('报价单')) return '项目报价表'
  if (file.includes('历史项目')) return '历史结案账'
  if (file.includes('目标')) return '季度目标表'
  if (file.includes('互动态')) return '跟进互动记录'
  if (file.includes('信号')) return '现场信号记录'
  if (file.includes('原始资料/')) {
    const base = file.split('/').at(-1)?.replace(/\.(md|txt)$/i, '') ?? file
    return `沟通原文 · ${base}`
  }
  return file
}

function makeExcerptReadable(excerpt: string): string {
  // Turn raw 7-8 digit yuan numbers in CSV table excerpts (e.g. 金额=12000000) into human-friendly ¥1200万
  return excerpt.replace(/(金额|报价|直接成本|垫资额|合同金额|应回款金额|已回款金额)=([0-9]{5,})/g, (_, key, numStr) => {
    const cents = BigInt(numStr) * 100n
    return `${key} ${formatWanFromCents(cents)}`
  })
}

function lookupRawText(evidenceId: string): string | undefined {
  const entry = (V8_DATA.originalsById as Record<string, Record<string, unknown>>)[evidenceId]
  if (!entry) return undefined
  if (typeof entry.text === 'string' && entry.text.trim()) return entry.text.trim()
  if (typeof entry.content === 'string' && entry.content.trim()) return entry.content.trim()
  const row = entry.row as { headers?: string[]; values?: string[] } | undefined
  if (row?.headers && row?.values) {
    return row.headers.map((h, i) => `${h}：${row.values?.[i] ?? ''}`).join('\n')
  }
  return undefined
}

function collectDealEvidences(oppId: string, customer: string, quoteId?: string, contractId?: string): EvidenceItem[] {
  const found: EvidenceItem[] = []
  const seen = new Set<string>()
  const pushRef = (ev: Record<string, unknown>) => {
    const id = String(ev.evidenceId ?? '')
    if (!id || seen.has(id)) return
    seen.add(id)
    const file = String(ev.file ?? '')
    const excerpt = String(ev.excerpt ?? '')
    found.push({
      id,
      file,
      friendlySource: friendlySourceName(file),
      locator: String(ev.locator ?? ''),
      excerpt,
      readableExcerpt: makeExcerptReadable(excerpt),
      verified: Boolean(ev.verified),
      rawText: lookupRawText(id),
    })
  }

  const healthDeals = (V8_DATA.snapshot.health as unknown as { opportunities?: Record<string, unknown>[] })?.opportunities ?? []
  for (const hd of healthDeals) {
    if (String(hd.opportunityId ?? '') === oppId) {
      for (const risk of (hd.risks as Record<string, unknown>[]) ?? []) {
        for (const ev of (risk.evidence as Record<string, unknown>[]) ?? []) pushRef(ev)
      }
      for (const ev of (hd.evidence as Record<string, unknown>[]) ?? []) pushRef(ev)
    }
  }

  if (quoteId) {
    const quotes = (V8_DATA.snapshot.quotes as unknown as { quotes?: Record<string, unknown>[] })?.quotes ?? []
    for (const q of quotes) {
      if (String(q.quoteId ?? '') === quoteId) {
        for (const ev of (q.evidence as Record<string, unknown>[]) ?? []) pushRef(ev)
        const hist = q.history as { evidence?: Record<string, unknown>[] } | undefined
        for (const ev of hist?.evidence ?? []) pushRef(ev)
      }
    }
  }

  const ov = V8_DATA.snapshot.overview as unknown as {
    collections?: { items?: Record<string, unknown>[] }
    gapCoverage?: { deals?: Record<string, unknown>[] }
  }
  for (const c of ov.collections?.items ?? []) {
    if (contractId && String(c.contractId ?? '') === contractId) {
      for (const ev of (c.evidence as Record<string, unknown>[]) ?? []) pushRef(ev)
    }
  }
  for (const d of ov.gapCoverage?.deals ?? []) {
    if (String(d.opportunityId ?? d.id ?? '') === oppId || String(d.customer ?? '') === customer) {
      for (const ev of (d.evidence as Record<string, unknown>[]) ?? []) pushRef(ev)
    }
  }

  return found
}

function buildQuoteInputFromRow(row: Record<string, string>): QuoteCalcInput {
  return {
    quoteAmountCents: parseYuanToCents(row['含税报价']),
    vatRateBps: parsePctToBps(row['增值税率']),
    directCostCents: parseYuanToCents(row['直接成本']),
    personDaysHundredths: Math.round(Number(row['实施人天'] || '0') * 100),
    dayRateCents: parseYuanToCents(row['人天单价']),
    warrantyYears: Math.round(Number(row['质保年数'] || '0')),
    warrantyRateBps: parsePctToBps(row['质保费率']),
    avgFundedCents: parseYuanToCents(row['平均垫资额']),
    annualCapitalRateBps: parsePctToBps(row['年化资金成本率']),
    fundingDays: Math.round(Number(row['垫资天数'] || '0')),
    surchargeRateBps: parsePctToBps(row['附加税费率']),
    advanceRatioBps: parsePctToBps(row['首付款比例']),
    scopeDefined: row['范围边界是否明确'] === '是' ? true : row['范围边界是否明确'] === '否' ? false : null,
    plannedDurationDays: Math.round(Number(row['计划工期天'] || '0')),
  }
}

function buildEstimatedQuoteInput(amountCents: number): QuoteCalcInput {
  // Transparent rough estimation baseline when no formal quote sheet exists yet:
  // ~50% direct cost, proportional labor days at 1900 yuan/day, 2y warranty, 30% advance, 90d funding
  const directCostCents = Math.round(amountCents * 0.5)
  const dayRateCents = 190_000
  const estLaborBudgetCents = Math.round(amountCents * 0.22)
  const personDays = Math.max(100, Math.round(estLaborBudgetCents / dayRateCents / 20) * 20)
  return {
    quoteAmountCents: amountCents,
    vatRateBps: 900,
    directCostCents,
    personDaysHundredths: personDays * 100,
    dayRateCents,
    warrantyYears: 2,
    warrantyRateBps: 150,
    avgFundedCents: Math.round(amountCents * 0.4),
    annualCapitalRateBps: 600,
    fundingDays: 90,
    surchargeRateBps: 1200,
    advanceRatioBps: 3000,
    scopeDefined: false,
    plannedDurationDays: 120,
  }
}

function buildBaseDeals(rules: QuoteRules): DealItem[] {
  const deals: DealItem[] = []
  const asOf = V8_DATA.asOf

  const healthDeals = (V8_DATA.snapshot.health as unknown as { opportunities?: Record<string, unknown>[] })?.opportunities ?? []
  const healthById = new Map<string, Record<string, unknown>>()
  for (const h of healthDeals) healthById.set(String(h.opportunityId ?? ''), h)

  const quoteRows = V8_DATA.tables.quotes as unknown as Record<string, string>[]
  const quoteByProject = new Map<string, Record<string, string>>()
  for (const q of quoteRows) quoteByProject.set(String(q['项目'] ?? ''), q)

  const historyRows = V8_DATA.tables.history as unknown as Record<string, string>[]
  const engDays = historyRows
    .filter((r) => r['项目类型'] === '工程')
    .map((r) => Number(r['人天数']))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b)
  const medianEngDays = engDays.length > 0 ? engDays[Math.floor(engDays.length / 2)] : 1600

  const contractNames = new Set(
    (V8_DATA.tables.contracts as unknown as Record<string, string>[]).map((c) => c['合同名称']),
  )

  for (const opp of V8_DATA.tables.opportunities as unknown as Record<string, string>[]) {
    const id = opp['商机ID']
    const rawName = opp['商机名称']
    const name = contractNames.has(rawName) ? `${rawName}（新中标增补）` : rawName
    const customer = opp['客户']
    const owner = opp['负责人']
    const amountCents = parseYuanToCents(opp['金额'])
    const stageText = opp['阶段']
    const expectedDate = opp['预计签约日']
    const missing = opp['还差什么'] || '暂无明显卡点'
    const decisionSeen = opp['已见决策人']
    const budgetSeen = opp['已见预算口']

    const health = healthById.get(id)
    const healthObj = health?.health as { label?: string } | undefined
    const healthLabel = String(healthObj?.label ?? '')
    const translateRiskText = (rawLabel: string, rawReason: string): string => {
      if (rawLabel.includes('Pipeline')) return '金额涨了但推进阶段没往前走（防口头虚高）'
      if (rawLabel.includes('停滞')) return '很久没有实质推进'
      if (rawLabel.includes('无决策人')) return '还没见到真正能拍板的人'
      if (rawLabel.includes('无预算')) return '预算口还没落定'
      if (rawLabel.includes('竞品')) return '竞品已进场比价'
      return rawReason ? `${rawLabel}（${rawReason}）` : rawLabel
    }
    const risks = ((health?.risks as Record<string, unknown>[]) ?? [])
      .filter((r) => r.state === '已发现')
      .map((r) => translateRiskText(String(r.label ?? ''), String(r.reasoning ?? '')))
      .filter(Boolean)

    const quoteRow = quoteByProject.get(rawName)
    const quoteInput = quoteRow ? buildQuoteInputFromRow(quoteRow) : undefined
    const quoteId = quoteRow ? quoteRow['报价ID'] : undefined
    const historyBaseline: HistoryBaseline | undefined = quoteInput
      ? { personDaysHundredths: medianEngDays * 100, thresholdBps: 2000 }
      : undefined

    const isExploring = stageText === '需求确认' || (decisionSeen === '未知' && budgetSeen === '未知')
    const evidences = collectDealEvidences(id, customer, quoteId)

    if (quoteInput) {
      const evaluated = evaluateSingleQuote(quoteInput, rules)
      const stressEval = evaluateQuoteSandbox(quoteInput, {}, rules, historyBaseline ?? null)
      const baseMargin = formatBpsPct(evaluated.costs.grossMarginBps)
      const stressMargin = stressEval.historyStress
        ? formatBpsPct(stressEval.historyStress.stressMarginBps)
        : null
      const tone: Tone =
        evaluated.verdict === '不能接'
          ? 'danger'
          : stressEval.historyStress?.stressVerdict === '不能接' || evaluated.verdict === '有条件接'
            ? 'warn'
            : 'ok'

      const badgeText =
        evaluated.verdict === '不能接'
          ? '低于底线 · 别接'
          : stressEval.historyStress?.stressVerdict === '不能接'
            ? '改条件再接 · 怕超支'
            : evaluated.verdict === '有条件接'
              ? '改条件再接'
              : '账面能接'

      const oneLineSummary =
        evaluated.verdict === '不能接'
          ? `报 ${formatWanFromCents(quoteInput.quoteAmountCents)}，真毛利 ${baseMargin} 已破底线；首付 ${Math.round(quoteInput.advanceRatioBps / 100)}%，垫资 ${quoteInput.fundingDays} 天`
          : `报 ${formatWanFromCents(quoteInput.quoteAmountCents)}（纸面毛利 ${baseMargin}，按老账超支算掉到 ${stressMargin ?? baseMargin}）；垫资 ${quoteInput.fundingDays} 天、缺控股会签`

      deals.push({
        id,
        name,
        customer,
        owner,
        stage: 'negotiating',
        stageText,
        amountCents,
        quoteAmountCents: quoteInput.quoteAmountCents,
        expectedDate,
        tone,
        badgeText,
        oneLineSummary,
        l1Headline:
          evaluated.verdict === '不能接'
            ? `目前这口价不能直接接（真毛利 ${baseMargin}，低于你的底线 ${formatBpsPct(rules.floorMarginBps)}）`
            : `先别直接签：纸面毛利 ${baseMargin}，但按以前同类活算可能跌破底线，且垫资重`,
        l1Copy: `客户盘子 ${formatWanFromCents(amountCents)}，当前报价 ${formatWanFromCents(quoteInput.quoteAmountCents)}。除了价格和 180 天垫资压力，现场还差「${missing}」。`,
        facts: [
          {
            label: '真赚不赚钱（扣完隐性成本）',
            main: `当前真实毛利 ${baseMargin}（毛利额 ${formatWanFromCents(evaluated.costs.grossProfitCents)}）`,
            sub: stressMargin
              ? `按以前 3 单同类工程的中位数（${medianEngDays} 人天）算，若人天超支，毛利会掉到 ${stressMargin}`
              : `你的底线是 ${formatBpsPct(rules.floorMarginBps)}，目标是 ${formatBpsPct(rules.targetMarginBps)}`,
          },
          {
            label: '现金流与垫资压力',
            main: `首付只给 ${Math.round(quoteInput.advanceRatioBps / 100)}%，预计要垫 ${formatWanFromCents(quoteInput.avgFundedCents)} 约 ${quoteInput.fundingDays} 天`,
            sub: `质保 ${quoteInput.warrantyYears} 年；且客户口头加了二期，范围边界还没写死`,
          },
          {
            label: '现在卡在哪一步',
            main: missing,
            sub: risks.length > 0 ? `已查到风险提醒：${risks.slice(0, 2).join('；')}` : `负责人 ${owner} · 预计 ${expectedDate} 签约`,
          },
        ],
        evidences,
        quoteInput,
        isEstimatedQuote: false,
        historyBaseline,
        quickAsks: [
          { label: '如果二期单算、人天压到 1000 天呢？', question: '如果二期单算、人天压到 1000 天呢？' },
          { label: '首付提到 35% + 账期 90 天能接吗？', question: '首付提到 35% + 账期 90 天能接吗？' },
        ],
      })
      continue
    }

    if (isExploring) {
      const hasDeparture = missing.includes('离职')
      const qualItems: QualificationItem[] = [
        { id: 'dm', label: '见到真正能拍板的人', hint: `当前记录：${decisionSeen}`, checked: decisionSeen === '是' },
        { id: 'budget', label: '确认对方今年真有这笔预算', hint: `当前记录：${budgetSeen}`, checked: budgetSeen === '是' },
        {
          id: 'blocker',
          label: hasDeparture ? '重新搭上新接口人，确认项目没黄' : '确认招标准入资质，避免白陪跑',
          hint: missing,
          checked: false,
        },
        { id: 'cap', label: '限定前期投入上限（未摸清前最多投 2 人天）', hint: '防止售前和老板精力被吸干', checked: false },
      ]
      deals.push({
        id,
        name,
        customer,
        owner,
        stage: 'exploring',
        stageText,
        amountCents,
        expectedDate,
        tone: hasDeparture ? 'warn' : 'neutral',
        badgeText: hasDeparture ? '先停一停 · 关键人离职' : '先核资质 · 别急着投人',
        oneLineSummary: `${missing}（拍板人：${decisionSeen}，预算：${budgetSeen}）`,
        l1Headline: hasDeparture
          ? '先别急着派人写方案：原对接人已离职，拍板人和预算都还没着落'
          : '先核准入资质，确认能进场再决定花不花精力追',
        l1Copy: `这单还在早期观望阶段，不要一上来就投入大量售前和方案人天。把最关键的几件情报摸清楚，再决定是推进报价还是果断放手。`,
        facts: [
          {
            label: '值不值得现在花精力',
            main: `潜在盘子 ${formatWanFromCents(amountCents)}，但关键前提还没确认`,
            sub: `拍板人：${decisionSeen} · 预算口：${budgetSeen}`,
          },
          {
            label: '眼前最大的未知',
            main: missing,
            sub: `负责人 ${owner} · 原预计推进窗口 ${expectedDate}`,
          },
          {
            label: '老板注意力建议',
            main: '只花 1 个电话摸底，不要先免费出整套方案',
            sub: risks.length > 0 ? `材料提示：${risks[0]}` : '摸清后再进「在谈/报价」',
          },
        ],
        evidences,
        qualification: qualItems,
        quickAsks: [
          { label: '这单现在最多值得投多少精力？', question: '这单现在最多值得投多少精力？' },
          { label: '第一步该让负责人先问哪句话？', question: '第一步该让负责人先问哪句话？' },
        ],
      })
      continue
    }

    const isDanger = healthLabel === '危险' || decisionSeen === '否'
    const isOk = stageText.includes('已中标')
    const tone: Tone = isOk ? 'ok' : isDanger ? 'warn' : 'warn'
    const badgeText = isOk
      ? '已中标 · 催盖章'
      : healthLabel === '危险'
        ? '要盯紧 · 有风险'
        : decisionSeen === '否'
          ? '缺拍板人 · 别盲目降价'
          : '在谈条款'

    const estQuote = buildEstimatedQuoteInput(amountCents)
    deals.push({
      id,
      name,
      customer,
      owner,
      stage: 'negotiating',
      stageText,
      amountCents,
      expectedDate,
      tone,
      badgeText,
      oneLineSummary: isOk
        ? `已中标，只差合同盖章（负责人 ${owner}，预计 ${expectedDate}）`
        : `${missing}${risks.length > 0 ? ` · ${risks[0]}` : ''}`,
      l1Headline: isOk
        ? '这单基本稳了，盯着把合同盖章落袋就行'
        : decisionSeen === '否'
          ? '目前还没见到拍板人，推进卡点较重，别轻易让步报价'
          : `核心卡在商务与条款：${missing}`,
      l1Copy: `意向金额 ${formatWanFromCents(amountCents)}，处于「${stageText}」，由 ${owner} 跟进。${
        isOk ? '当前未见异常红灯，重点确认签约与首付款落袋时间。' : '目前尚未录入正式报价表，但你可以直接用「粗算沙盒」拉滑杆摸底线。'
      }`,
      facts: [
        {
          label: '这单盘子与时间',
          main: `${formatWanFromCents(amountCents)} · 预计签约 ${expectedDate}`,
          sub: `当前阶段：${stageText} · 跟进人：${owner}`,
        },
        {
          label: '关键条件摸底',
          main: `已见拍板人：${decisionSeen} ｜ 已见预算：${budgetSeen}`,
          sub: opp['备注'] ? `备注：${opp['备注']}` : '暂无额外备注',
        },
        {
          label: '还差什么能签下来',
          main: missing,
          sub: risks.length > 0 ? `已查到提醒：${risks.slice(0, 2).join('；')}` : '当前材料未见额外红灯',
        },
      ],
      evidences,
      quoteInput: estQuote,
      isEstimatedQuote: true,
      quickAsks: [
        { label: '如果客户压价 10%，大概还能赚吗？', question: '如果客户压价 10%，大概还能赚吗？' },
        { label: '现在最该让销售先搞定哪件事？', question: '现在最该让销售先搞定哪件事？' },
      ],
    })
  }

  const collectionsRaw = V8_DATA.tables.collections as unknown as Record<string, string>[]
  for (const contract of V8_DATA.tables.contracts as unknown as Record<string, string>[]) {
    const cid = contract['合同ID']
    const customer = contract['客户']
    const rawName = contract['合同名称']
    const signedDate = contract['签约日']
    const name = rawName === '青禾食品产线数字化一期' ? `${rawName}（9月已签）` : rawName
    const contractCents = parseYuanToCents(contract['合同金额'])

    const rows = collectionsRaw.filter((r) => r['合同ID'] === cid)
    const payments: PaymentMilestone[] = rows.map((r) => {
      const dueCents = parseYuanToCents(r['应回款金额'])
      const receivedCents = parseYuanToCents(r['已回款金额'])
      const outstandingCents = Math.max(0, dueCents - receivedCents)
      const dueDate = r['应回款日']
      const overdueDays = outstandingCents > 0 && dueDate < asOf ? daysBetween(dueDate, asOf) : 0
      return { dueDate, dueCents, receivedCents, outstandingCents, overdueDays }
    })

    const scheduledTotal = payments.reduce((sum, p) => sum + p.dueCents, 0)
    const unscheduledCents = Math.max(0, contractCents - scheduledTotal)
    const receivedTotal = payments.reduce((sum, p) => sum + p.receivedCents, 0)
    const outstandingPlanned = payments.reduce((sum, p) => sum + p.outstandingCents, 0)
    const overdueTotal = payments.filter((p) => p.overdueDays > 0).reduce((sum, p) => sum + p.outstandingCents, 0)
    const maxOverdueDays = payments.reduce((max, p) => Math.max(max, p.overdueDays), 0)
    const evidences = collectDealEvidences(contract['商机ID'] || '', customer, undefined, cid)

    const tone: Tone = overdueTotal > 0 ? 'danger' : unscheduledCents > 0 ? 'warn' : 'ok'
    const badgeText =
      overdueTotal > 0
        ? `尾款逾期 ${maxOverdueDays} 天`
        : payments.length === 0
          ? '缺回款排期 · 待补'
          : unscheduledCents > 0
            ? `另有 ${formatWanFromCents(unscheduledCents)} 未排期`
            : '回款正常跟进'

    const oneLineSummary =
      overdueTotal > 0
        ? `已收 ${formatWanFromCents(receivedTotal)}，有 ${formatWanFromCents(overdueTotal)} 已超期 ${maxOverdueDays} 天，另 ${formatWanFromCents(outstandingPlanned - overdueTotal)} 待到期`
        : payments.length === 0
          ? `合同已签 ${formatWanFromCents(contractCents)}（${signedDate}），但回款表里还没有排期记录`
          : `已收 ${formatWanFromCents(receivedTotal)}，下笔 ${formatWanFromCents(outstandingPlanned)} 预计 ${payments.find((p) => p.outstandingCents > 0)?.dueDate ?? '待定'} 到期${unscheduledCents > 0 ? `；另有 ${formatWanFromCents(unscheduledCents)} 尾款未登记日期` : ''}`

    deals.push({
      id: cid,
      name,
      customer,
      owner: '已签约项目',
      stage: 'active',
      stageText: '已签待回款',
      amountCents: contractCents,
      expectedDate: signedDate,
      tone,
      badgeText,
      oneLineSummary,
      l1Headline:
        overdueTotal > 0
          ? `今天先盯这笔钱：${formatWanFromCents(overdueTotal)} 已经超期 ${maxOverdueDays} 天没到账`
          : payments.length === 0
            ? '合同已经签了，但账上还没登记回款节点，别把钱忘在半路'
            : unscheduledCents > 0
              ? `已收回 ${formatWanFromCents(receivedTotal)}，但合同里还有 ${formatWanFromCents(unscheduledCents)} 没登回款日期`
              : `已顺利收回 ${formatWanFromCents(receivedTotal)}，盯紧月底下一笔回款即可`,
      l1Copy: `合同 ${cid}（签约日 ${signedDate}），总额 ${formatWanFromCents(contractCents)}。这里把已入账、已排期应收和尚未登记排期的尾款全部对清，不留糊涂账。`,
      facts: [
        {
          label: '这笔合同的完整钱账',
          main: `合同 ${formatWanFromCents(contractCents)} = 已入账 ${formatWanFromCents(receivedTotal)} + 排期待收 ${formatWanFromCents(outstandingPlanned)}${unscheduledCents > 0 ? ` + 未排期 ${formatWanFromCents(unscheduledCents)}` : ''}`,
          sub: overdueTotal > 0 ? `其中已超期 ${formatWanFromCents(overdueTotal)}（${maxOverdueDays} 天）` : '暂无超期款项',
        },
        {
          label: '眼前要盯的节点',
          main:
            overdueTotal > 0
              ? `原定 ${payments.find((p) => p.overdueDays > 0)?.dueDate} 应到账，少到 ${formatWanFromCents(overdueTotal)}`
              : payments.find((p) => p.outstandingCents > 0)
                ? `下一笔 ${formatWanFromCents(payments.find((p) => p.outstandingCents > 0)!.outstandingCents)} 到期日 ${payments.find((p) => p.outstandingCents > 0)!.dueDate}`
                : '请财务/经办人补登首付款与尾款日期',
        },
        {
          label: '老板动作建议',
          main: overdueTotal > 0 ? '先核对验收单与开票情况，再给对方负责人打催款电话' : '核对未排期尾款日期，并提前 5 天提醒开票对账',
          sub: '只读提醒，绝不会自动替你发任何催款消息',
        },
      ],
      evidences,
      payments,
      unscheduledCents,
      quickAsks: [
        { label: overdueTotal > 0 ? '催款电话怎么开口既不伤和气又管用？' : '未排期的钱该怎么补齐防漏账？', question: overdueTotal > 0 ? '催款电话怎么开口既不伤和气又管用？' : '未排期的钱该怎么补齐防漏账？' },
        { label: '这单目前真实回款进度是多少？', question: '这单目前真实回款进度是多少？' },
      ],
    })
  }

  for (const h of historyRows) {
    const pid = h['项目ID']
    const ptype = h['项目类型']
    const days = Math.round(Number(h['人天数'] || '0'))
    const dayRate = Math.round(Number(h['人天单价'] || '0'))
    const duration = Math.round(Number(h['工期天'] || '0'))
    const marginText = h['实际毛利率']
    const estCostCents = days * dayRate * 100

    deals.push({
      id: pid,
      name: `过往${ptype}项目（${pid}）`,
      customer: `${ptype}类老单`,
      owner: '已结清复盘',
      stage: 'past',
      stageText: '过去已结',
      amountCents: estCostCents,
      tone: 'neutral',
      badgeText: `实际落袋 ${marginText}`,
      oneLineSummary: `实际干了 ${days} 人天 · 工期 ${duration} 天 · 最终真实毛利 ${marginText}`,
      l1Headline: `这笔老单最后真落袋毛利 ${marginText}（实际耗了 ${days} 人天 / ${duration} 天）`,
      l1Copy: `过去的单子不是摆设——它是老板谈新单时最硬的“防自欺镜子”。比如江北机场新单只按 1200 人天报价，而这类老工程动辄干到 1450–1700 人天。`,
      facts: [
        {
          label: '最终真实结果',
          main: `实际落袋毛利率 ${marginText}`,
          sub: `项目类型：${ptype}`,
        },
        {
          label: '真实耗掉的人手与时间',
          main: `实际投入 ${days} 人天（人天单价 ¥${dayRate}）· 总工期 ${duration} 天`,
          sub: `光人工成本就占了 ${formatWanFromCents(estCostCents)}`,
        },
        {
          label: '对现在谈新单的用处',
          main: ptype === '工程' ? '已自动作为「江北机场」等工程新单的超支压力对照样本' : '可作为后续软件类项目的报价底线参考',
        },
      ],
      evidences: [
        {
          id: `past-${pid}`,
          file: '报价/历史项目.csv',
          friendlySource: '历史结案账',
          locator: `项目 ${pid}`,
          excerpt: `${pid} · ${ptype} · ${days}人天 · ¥${dayRate}/天 · 工期${duration}天 · 实际毛利率 ${marginText}`,
          readableExcerpt: `${pid} · ${ptype} · 实际 ${days} 人天 · ¥${dayRate}/天 · 工期 ${duration} 天 · 实际毛利 ${marginText}`,
          verified: true,
        },
      ],
      pastMeta: {
        projectType: ptype,
        personDays: days,
        dayRateYuan: dayRate,
        durationDays: duration,
        marginText,
      },
      quickAsks: [
        { label: '这笔老单对新报价最大的教训是什么？', question: '这笔老单对新报价最大的教训是什么？' },
      ],
    })
  }

  const stageRank: Record<LifecycleStage, number> = { negotiating: 0, active: 1, exploring: 2, past: 3 }
  const toneRank: Record<Tone, number> = { danger: 0, warn: 1, ok: 2, neutral: 3 }
  deals.sort((a, b) => stageRank[a.stage] - stageRank[b.stage] || toneRank[a.tone] - toneRank[b.tone])
  return deals
}

function createQuickTriagedDeal(text: string): DealItem {
  const trimmed = text.trim()
  const wanMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*万/)
  const amountCents = wanMatch ? Math.round(Number(wanMatch[1]) * 1_000_000) : 400_000_000
  const mentionsPrepayRisk = /先做后付|垫资|账期|首付\s*1\d%|首付\s*0|无首付/.test(trimmed)
  const mentionsFreeProposal = /免费|先出.*方案|预算没说|大饼|没说预算/.test(trimmed)
  const mentionsWarranty = /3\s*年质保|三年质保|质保/.test(trimmed)

  const id = `NEW-${Date.now().toString().slice(-4)}`
  const name =
    trimmed.length > 22
      ? `${trimmed.slice(0, 20).replace(/[，。！？、\s]+$/, '')}…`
      : trimmed || '随手记的新生意'

  const isNegotiating = Boolean(wanMatch) && !mentionsFreeProposal
  const tone: Tone = mentionsPrepayRisk ? 'danger' : 'warn'
  const badgeText = mentionsPrepayRisk
    ? '先别直接接 · 垫资风险重'
    : mentionsFreeProposal
      ? '先别免费投人 · 缺预算与拍板人'
      : '刚记下 · 待摸底'

  const concerns: string[] = []
  if (mentionsPrepayRisk) concerns.push('对方要求先做后付/低首付，容易把账上现金垫进去')
  if (mentionsWarranty) concerns.push('质保年限拉长会吃掉后期运维毛利')
  if (mentionsFreeProposal) concerns.push('还没确认预算和拍板人就先免费出方案，大概率白忙活')
  if (concerns.length === 0) concerns.push('信息还不全，建议先问清预算、拍板人和付款节奏再报价')

  const estQuote = isNegotiating ? buildEstimatedQuoteInput(amountCents) : undefined
  if (estQuote && mentionsPrepayRisk) {
    estQuote.advanceRatioBps = 1000
    estQuote.fundingDays = 180
  }
  if (estQuote && mentionsWarranty) {
    estQuote.warrantyYears = 3
  }

  return {
    id,
    name: `新记：${name}`,
    customer: '刚丢进来的新线索',
    owner: '老板本人',
    stage: isNegotiating ? 'negotiating' : 'exploring',
    stageText: isNegotiating ? '刚问报价' : '在探索摸底',
    amountCents,
    tone,
    badgeText,
    oneLineSummary: concerns[0],
    l1Headline: mentionsPrepayRisk
      ? '这单先踩一脚刹车：付款条件太吃现金，必须先谈首付和节点'
      : '先花 1 个电话摸清底细，别急着派团队免费干活',
    l1Copy: `这是你刚刚随手丢进来的一段原话。哪怕手里一张表格都没有，也可以先把这单立在盘子里，顺着下面 3 个要点先挡住最容易亏钱的坑。`,
    facts: [
      { label: '你刚才丢进来的原话', main: trimmed },
      { label: '眼下最要防的坑', main: concerns.join('；'), sub: '先别被大金额吸引，先把付款和边界问明白' },
      { label: '建议怎么往下走', main: '点下方展开摸底清单或粗算沙盒，摸清底线再决定', sub: '只存在你当前预览里，不改任何原文件' },
    ],
    evidences: [
      {
        id: `note-${id}`,
        file: '老板随手输入',
        friendlySource: '老板随手输入',
        locator: '刚才',
        excerpt: trimmed,
        readableExcerpt: trimmed,
        verified: true,
      },
    ],
    quoteInput: estQuote,
    isEstimatedQuote: Boolean(estQuote),
    qualification: [
      { id: 'dm', label: '确认真正拍板的人是谁，能不能直接说上话', hint: '别只和没有预算权的中层耗时间', checked: false },
      { id: 'budget', label: '确认对方预算范围与决策时间', hint: '预算模糊的往往是在套方案比价', checked: !mentionsFreeProposal },
      { id: 'pay', label: '把首付比例（建议 ≥30%）和阶段收款先摆在桌面上', hint: '拒绝先干完活等半年再结账', checked: !mentionsPrepayRisk },
      { id: 'cap', label: '约定前期沟通上限，不白干整套方案', hint: '保护团队和小老板最贵的注意力', checked: false },
    ],
    quickAsks: [
      { label: '这单我要回客户一句什么话最稳妥？', question: '这单我要回客户一句什么话最稳妥？' },
    ],
    isCustom: true,
  }
}

function answerDealQuestion(deal: DealItem, question: string, rules: QuoteRules): InlineReply {
  const q = question.trim()
  if (deal.quoteInput && (/1000\s*天|砍掉二期|人天压/.test(q))) {
    const sim = evaluateSingleQuote({ ...deal.quoteInput, personDaysHundredths: 100_000 }, rules)
    return {
      question: q,
      answer: `刚用真引擎替你算了一遍：如果把二期单算、实施人天压回 1000 天（其他条件先不变），真实毛利会从 8.9% 升到 ${formatBpsPct(sim.costs.grossMarginBps)}（毛利额 ${formatWanFromCents(sim.costs.grossProfitCents)}），已经越过 ${formatBpsPct(rules.floorMarginBps)} 底线！不过首付 20% 和垫资 180 天依然踩现金红线，还得把付款条款谈下来。`,
      actionLabel: '带这组参数进沙盒继续调 →',
      actionMode: 'sandbox',
      actionPatch: { personDaysInt: 1000 },
    }
  }
  if (deal.quoteInput && (/35%|首付|90\s*天|账期/.test(q))) {
    const sim = evaluateSingleQuote({ ...deal.quoteInput, advanceRatioBps: 3500, fundingDays: 90 }, rules)
    return {
      question: q,
      answer: `如果谈到首付 35% + 账期 90 天：现金流红线就解开了，资金占用成本会少一半，真实毛利升到 ${formatBpsPct(sim.costs.grossMarginBps)}（结论：${sim.verdict}）。如果想直接稳妥到「放心能接」，建议把报价再往底线价 ${sim.floor.priceCents ? formatWanFromCents(sim.floor.priceCents) : '上'} 顶一顶。`,
      actionLabel: '带首付 35% 进沙盒看看 →',
      actionMode: 'sandbox',
      actionPatch: { advancePct: 35, fundingDays: 90 },
    }
  }
  if (deal.quoteInput && (/压价\s*10%|砍\s*10%/.test(q))) {
    const cutCents = Math.round(deal.quoteInput.quoteAmountCents * 0.9)
    const sim = evaluateSingleQuote({ ...deal.quoteInput, quoteAmountCents: cutCents }, rules)
    return {
      question: q,
      answer: `按目前粗算底账，如果对方再压 10% 到 ${formatWanFromCents(cutCents)}，真实毛利只剩 ${formatBpsPct(sim.costs.grossMarginBps)}（毛利额 ${formatWanFromCents(sim.costs.grossProfitCents)}，结论：${sim.verdict}）。建议先拿付款节点和范围缩减换价，别干降价。`,
      actionLabel: '打开粗算沙盒自己拉拉看 →',
      actionMode: 'sandbox',
      actionPatch: { quoteWanInt: Math.round(cutCents / 1_000_000) },
    }
  }
  if (deal.stage === 'active') {
    const overdue = (deal.payments ?? []).find((p) => p.overdueDays > 0)
    if (overdue) {
      return {
        question: q,
        answer: `稳妥三步开口：① 先用对账语气确认“验收单和发票财务都收齐了吧？”（不先指责对方拖款）；② 顺手问“目前付款审批走到哪一步了，需要我们补什么材料吗？”；③ 落一个具体日期“那咱们暂定这周五前能走完打款吧？”。这笔 ${formatWanFromCents(overdue.outstandingCents)} 已超期 ${overdue.overdueDays} 天，建议这周直接电话确认。`,
        actionLabel: '查看完整回款排期与提纲 →',
        actionMode: 'collections',
      }
    }
    const received = (deal.payments ?? []).reduce((s, p) => s + p.receivedCents, 0)
    const pct = deal.amountCents > 0 ? Math.round((received * 100) / deal.amountCents) : 0
    return {
      question: q,
      answer: `这笔合同总额 ${formatWanFromCents(deal.amountCents)}，目前真金白银已入账 ${formatWanFromCents(received)}（约 ${pct}%）。${
        (deal.unscheduledCents ?? 0) > 0
          ? `最容易漏的是还有 ${formatWanFromCents(deal.unscheduledCents!)} 合同额没登进回款排期，建议今天让财务/经办人把约定日期补全。`
          : '其余款项按排期盯紧开票和验收节点即可。'
      }`,
      actionLabel: '打开回款明细 →',
      actionMode: 'collections',
    }
  }
  if (deal.stage === 'exploring') {
    return {
      question: q,
      answer: `当前阶段最划算的投入上限是「1 个电话 + 最多半天摸底」，绝不先写整套免费方案。第一步就让经办人直接问清两件事：① 现在具体谁拍板、什么时候能安排 15 分钟对齐？② 这笔预算有没有进了今年盘子？问不清就放着观察，别把主力团队陷进去。`,
      actionLabel: '打开探索摸底清单 →',
      actionMode: 'qualify',
    }
  }
  if (deal.stage === 'past') {
    return {
      question: q,
      answer: `这笔老单最大的镜子作用是：真实交付耗了 ${deal.pastMeta?.personDays ?? 0} 人天、工期 ${deal.pastMeta?.durationDays ?? 0} 天，最终落袋 ${deal.pastMeta?.marginText ?? ''}。下次同类新单如果销售只按乐观人天报价，记得拿这笔老账把超支余量先扣出来。`,
    }
  }
  return {
    question: q,
    answer: `针对「${deal.name}」，眼前最紧要的是先把「${deal.facts[2]?.main ?? '关键条款与拍板人'}」落到纸面上。如果想细算价格或查条款漏项，直接点下方进入专业流程。`,
    actionLabel: '进入签前 4 关查漏 →',
    actionMode: 'audit',
  }
}

export function mountOwnerDealDeskV8(root: HTMLElement | null): void {
  if (!root) return

  const initialRules: QuoteRules = {
    floorMarginBps: V8_DATA.rules.quote.floorMarginBps,
    targetMarginBps: V8_DATA.rules.quote.targetMarginBps,
    maxStandardWarrantyYears: V8_DATA.rules.quote.maxStandardWarrantyYears,
    minAdvanceRatioBps: V8_DATA.rules.quote.minAdvanceRatioBps,
    fundingDaysAlert: V8_DATA.rules.quote.fundingDaysAlert,
  }

  const state: AppState = {
    scene: 'daily',
    viewMode: 'list',
    theme: 'light',
    immersive: false,
    showCashTimeline: false,
    stageFilter: 'all',
    searchQuery: '',
    pastExpanded: false,
    selectedDealId: null,
    l2Mode: 'none',
    expandedEvidenceIds: new Set<string>(),
    showSettings: false,
    reminderEnabled: false,
    toast: null,
    rules: initialRules,
    sandboxDrafts: {},
    qualifyState: {},
    gateState: {},
    dealReplies: {},
    dealAskDraft: '',
    customDeals: [],
    day0Draft: '',
    quickDraft: '',
    copiedNote: null,
    showBattleCard: false,
  }

  let toastTimer: ReturnType<typeof setTimeout> | null = null
  function showToast(msg: string) {
    state.toast = msg
    render()
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      state.toast = null
      render()
    }, 2600)
  }

  function getActiveDeals(): DealItem[] {
    if (state.scene === 'fresh') return [...state.customDeals]
    return [...state.customDeals, ...buildBaseDeals(state.rules)]
  }

  function computePortfolioCash(allDeals: DealItem[]) {
    const activeDeals = allDeals.filter((d) => d.stage === 'active')
    let receivedTotal = 0
    let scheduledOutstanding = 0
    let overdueTotal = 0
    let unscheduledTotal = 0
    let overdueDeal: DealItem | null = null
    let unscheduledDeal: DealItem | null = null

    for (const d of activeDeals) {
      unscheduledTotal += d.unscheduledCents ?? 0
      if ((d.unscheduledCents ?? 0) > 0 && !unscheduledDeal) unscheduledDeal = d
      for (const p of d.payments ?? []) {
        receivedTotal += p.receivedCents
        scheduledOutstanding += p.outstandingCents
        if (p.overdueDays > 0) {
          overdueTotal += p.outstandingCents
          if (!overdueDeal) overdueDeal = d
        }
      }
    }
    return { receivedTotal, scheduledOutstanding, overdueTotal, unscheduledTotal, overdueDeal, unscheduledDeal }
  }

  function getSandboxDraft(deal: DealItem): SandboxDraft {
    if (!state.sandboxDrafts[deal.id] && deal.quoteInput) {
      state.sandboxDrafts[deal.id] = {
        quoteWanInt: Math.round(deal.quoteInput.quoteAmountCents / 1_000_000),
        personDaysInt: Math.round(deal.quoteInput.personDaysHundredths / 100),
        warrantyYears: deal.quoteInput.warrantyYears,
        fundingDays: deal.quoteInput.fundingDays,
        advancePct: Math.round(deal.quoteInput.advanceRatioBps / 100),
      }
    }
    return state.sandboxDrafts[deal.id]
  }

  function getQualifyChecked(deal: DealItem, itemId: string, fallback: boolean): boolean {
    const map = state.qualifyState[deal.id]
    if (map && typeof map[itemId] === 'boolean') return map[itemId]
    return fallback
  }

  function getGateDecision(dealId: string, gateIdx: number): GateDecision {
    return state.gateState[dealId]?.[String(gateIdx)] ?? 'pending'
  }

  function mapMarginPctPos(bps: bigint | number | null): number {
    if (bps === null) return 0
    const n = Number(bps)
    const pct = ((n + 500) / 3000) * 100
    return Math.max(2, Math.min(98, Math.round(pct * 10) / 10))
  }

  function renderCardMicroVisual(deal: DealItem): string {
    if (deal.stage === 'active' && deal.amountCents > 0) {
      const received = (deal.payments ?? []).reduce((s, p) => s + p.receivedCents, 0)
      const overdue = (deal.payments ?? []).filter((p) => p.overdueDays > 0).reduce((s, p) => s + p.outstandingCents, 0)
      const waiting = (deal.payments ?? []).filter((p) => p.overdueDays === 0).reduce((s, p) => s + p.outstandingCents, 0)
      const unsched = deal.unscheduledCents ?? 0
      const pOk = Math.round((received * 100) / deal.amountCents)
      const pOver = Math.round((overdue * 100) / deal.amountCents)
      const pWait = Math.round((waiting * 100) / deal.amountCents)
      const pUn = Math.max(0, 100 - pOk - pOver - pWait)
      const parts: string[] = []
      if (pOk > 0) parts.push(`已收 ${pOk}%`)
      if (pOver > 0) parts.push(`逾期 ${pOver}%`)
      if (pWait > 0) parts.push(`待到期 ${pWait}%`)
      if (unsched > 0) parts.push(`未排期 ${pUn}%`)
      return `
        <div class="micro-viz">
          <div class="micro-bar" aria-hidden="true">
            <div class="micro-seg-ok" style="width:${pOk}%"></div>
            <div class="micro-seg-danger" style="width:${pOver}%"></div>
            <div class="micro-seg-wait" style="width:${pWait}%"></div>
            <div class="micro-seg-unsched" style="width:${pUn}%"></div>
          </div>
          <span class="micro-caption num">${esc(parts.join(' · '))}</span>
        </div>
      `
    }

    if (deal.quoteInput && !deal.isEstimatedQuote) {
      const ev = evaluateSingleQuote(deal.quoteInput, state.rules)
      const curPos = mapMarginPctPos(ev.costs.grossMarginBps)
      const floorPos = mapMarginPctPos(state.rules.floorMarginBps)
      const isBad = ev.costs.grossMarginBps !== null && ev.costs.grossMarginBps < BigInt(state.rules.floorMarginBps)
      return `
        <div class="micro-viz">
          <div class="micro-bar" style="position:relative;overflow:visible;background:var(--line)" aria-hidden="true">
            <div style="position:absolute;left:${floorPos}%;top:-3px;width:1.5px;height:11px;background:var(--ink-3)"></div>
            <div style="position:absolute;left:${curPos}%;top:-3px;width:10px;height:10px;border-radius:999px;transform:translateX(-50%);background:${isBad ? 'var(--danger)' : 'var(--ok)'};border:1.5px solid var(--surface)"></div>
          </div>
          <span class="micro-caption num">真毛利 ${esc(formatBpsPct(ev.costs.grossMarginBps))} vs 底线 ${esc(formatBpsPct(state.rules.floorMarginBps))}</span>
        </div>
      `
    }

    if (deal.stage === 'exploring' && deal.qualification && deal.qualification.length > 0) {
      const shortLabels = ['拍板人', '预算', '关键前提', '投入上限']
      return `
        <div class="micro-viz">
          <div class="micro-dots">
            ${deal.qualification
              .slice(0, 4)
              .map((q, i) => {
                const on = getQualifyChecked(deal, q.id, q.checked)
                return `<span class="micro-dot-item"><i class="micro-dot${on ? ' on' : ''}"></i>${esc(shortLabels[i] ?? q.label.slice(0, 4))}</span>`
              })
              .join('')}
          </div>
        </div>
      `
    }
    return ''
  }

  function renderDealCard(deal: DealItem): string {
    const selected = state.selectedDealId === deal.id
    const amountLabel = deal.quoteAmountCents
      ? `报 ${formatWanFromCents(deal.quoteAmountCents)}`
      : deal.stage === 'past'
        ? deal.pastMeta?.marginText ?? ''
        : formatWanFromCents(deal.amountCents)
    const subAmount =
      deal.quoteAmountCents && deal.quoteAmountCents !== deal.amountCents
        ? `商机 ${formatWanFromCents(deal.amountCents)}`
        : deal.stage === 'past'
          ? `耗时 ${deal.pastMeta?.personDays ?? 0} 人天`
          : deal.expectedDate
            ? `${deal.stage === 'active' ? '签约' : '预计'} ${deal.expectedDate}`
            : ''

    return `
      <button type="button" class="deal-card tone-${deal.tone}${selected ? ' selected' : ''}" data-open-deal="${esc(deal.id)}">
        <div>
          <div class="deal-top">
            <span class="deal-name">${esc(deal.name)}</span>
            <span class="badge ${deal.tone}">${esc(deal.badgeText)}</span>
            <span class="deal-meta-inline">${esc(deal.customer)} · ${esc(deal.stageText)}</span>
          </div>
          <p class="deal-summary">${esc(deal.oneLineSummary)}</p>
          ${renderCardMicroVisual(deal)}
        </div>
        <div class="deal-right">
          <span class="deal-amount num">${esc(amountLabel)}</span>
          <span class="deal-cta num">${esc(subAmount ? `${subAmount} · 看详情 →` : '看详情 →')}</span>
        </div>
      </button>
    `
  }

  function renderKanbanCard(deal: DealItem): string {
    const amountLabel = deal.quoteAmountCents
      ? `报 ${formatWanFromCents(deal.quoteAmountCents)}`
      : deal.stage === 'past'
        ? `落袋 ${deal.pastMeta?.marginText ?? ''}`
        : formatWanFromCents(deal.amountCents)
    return `
      <button type="button" class="kanban-card tone-${deal.tone}" data-open-deal="${esc(deal.id)}">
        <div class="kanban-card-name">${esc(deal.name)}</div>
        <span class="badge ${deal.tone}">${esc(deal.badgeText)}</span>
        <div class="kanban-card-amt num">${esc(amountLabel)}</div>
        <p class="kanban-card-sum">${esc(deal.oneLineSummary)}</p>
      </button>
    `
  }

  function renderCashPulse(allDeals: DealItem[]): string {
    if (state.scene === 'fresh') {
      return `
        <section class="cash-pulse" aria-label="我的新盘子起步状态">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <strong style="font-size:15px">你的专属生意盘已起好步（当前 ${allDeals.length} 单）</strong>
              <div class="pulse-note" style="margin-top:3px">继续在下面随手丢进你的下一单，不用整理标准表格；也可以随时切去看 14 单装满后的样例盘子。</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn-secondary" data-switch-scene="daily">切到 14 单真实样例盘子</button>
            </div>
          </div>
        </section>
      `
    }

    const cash = computePortfolioCash(allDeals)
    const negotiatingDeals = allDeals.filter((d) => d.stage === 'negotiating')
    const exploringDeals = allDeals.filter((d) => d.stage === 'exploring')
    const negotiatingTotal = negotiatingDeals.reduce((s, d) => s + d.amountCents, 0)
    const exploringTotal = exploringDeals.reduce((s, d) => s + d.amountCents, 0)
    const toughQuoteDeal = negotiatingDeals.find((d) => d.quoteInput && !d.isEstimatedQuote)

    const ovFigs = (V8_DATA.snapshot.overview as unknown as { figures?: Record<string, number> })?.figures ?? {}
    const signedCents = ovFigs.signedCents ?? 0
    const gapCents = ovFigs.gapCents ?? 0
    const priorContractsCents = allDeals
      .filter((d) => d.stage === 'active' && d.expectedDate && d.expectedDate < '2026-10-01')
      .reduce((s, d) => s + d.amountCents, 0)

    const runningDeals = allDeals.filter((d) => d.stage !== 'past')
    const urgentItems: { id: string; label: string; warn?: boolean }[] = []
    if (cash.overdueDeal) {
      urgentItems.push({
        id: cash.overdueDeal.id,
        label: `${cash.overdueDeal.customer} ${formatWanFromCents(cash.overdueTotal)} 尾款超期`,
      })
    }
    if (toughQuoteDeal && toughQuoteDeal.tone === 'danger') {
      urgentItems.push({
        id: toughQuoteDeal.id,
        label: `${toughQuoteDeal.customer} 报价破底线`,
      })
    } else if (toughQuoteDeal) {
      urgentItems.push({
        id: toughQuoteDeal.id,
        label: `${toughQuoteDeal.customer} 垫资重待谈条款`,
        warn: true,
      })
    }
    const calmRestCount = Math.max(0, runningDeals.length - urgentItems.length)

    const timelineSlots: { when: string; amt: string; who: string; dealId: string; tone?: string }[] = []
    const activeDeals = allDeals.filter((d) => d.stage === 'active')
    for (const d of activeDeals) {
      for (const p of d.payments ?? []) {
        if (p.outstandingCents <= 0) continue
        timelineSlots.push({
          when: p.overdueDays > 0 ? `已超期 ${p.overdueDays} 天（原定 ${p.dueDate}）` : `预计到账 ${p.dueDate}`,
          amt: formatWanFromCents(p.outstandingCents),
          who: `${d.customer} · 合同尾款`,
          dealId: d.id,
          tone: p.overdueDays > 0 ? 'danger' : '',
        })
      }
    }
    timelineSlots.sort((a, b) => (a.tone === 'danger' ? -1 : b.tone === 'danger' ? 1 : a.when.localeCompare(b.when)))
    if (cash.unscheduledTotal > 0 && cash.unscheduledDeal) {
      timelineSlots.push({
        when: '未登记日期（防漏钱）',
        amt: formatWanFromCents(cash.unscheduledTotal),
        who: '青禾 ¥520万 + 华辰尾款 ¥320万',
        dealId: cash.unscheduledDeal.id,
        tone: 'warn',
      })
    }

    return `
      <section class="cash-pulse" aria-label="今日生意定调与钱袋子一瞥">
        <div class="calm-lead">
          <div class="calm-lead-text">
            ${
              urgentItems.length > 0
                ? `眼下 <strong class="num">${runningDeals.length}</strong> 单在跑，先盯 <strong>${urgentItems.length} 件事</strong>：${urgentItems
                    .map(
                      (u) =>
                        `<button type="button" class="focus-chip${u.warn ? ' warn' : ''}" data-open-deal="${esc(u.id)}">${esc(u.label)} →</button>`,
                    )
                    .join('')} 其余 <span class="num">${calmRestCount}</span> 单按节奏走就行。`
                : `眼下 <strong class="num">${runningDeals.length}</strong> 单在跑，整体稳当，没有着火的单子。`
            }
          </div>
          <button type="button" class="btn-quiet" data-toggle-timeline="1">${state.showCashTimeline ? '收起回款进账轴 ▴' : '看接下来钱怎么进兜 ▾'}</button>
        </div>

        <div class="cash-pulse-grid">
          <div class="pulse-cell">
            <span class="pulse-label">已排期应收（已入账 ${esc(formatWanFromCents(cash.receivedTotal))}）</span>
            <span class="pulse-value num">${esc(formatWanFromCents(cash.scheduledOutstanding))}</span>
            ${
              cash.overdueDeal
                ? `<button type="button" class="pulse-link" data-open-deal="${esc(cash.overdueDeal.id)}">急：${esc(cash.overdueDeal.customer)} ${esc(formatWanFromCents(cash.overdueTotal))} 已逾期 → 点看</button>`
                : `<span class="pulse-note">暂无逾期回款</span>`
            }
            ${
              cash.unscheduledTotal > 0 && cash.unscheduledDeal
                ? `<button type="button" class="pulse-link warn" data-open-deal="${esc(cash.unscheduledDeal.id)}">另有 ${esc(formatWanFromCents(cash.unscheduledTotal))} 已签合同未登回款排期 →</button>`
                : ''
            }
          </div>
          <div class="pulse-cell">
            <span class="pulse-label">在谈待拍板（${negotiatingDeals.length} 单）</span>
            <span class="pulse-value num">${esc(formatWanFromCents(negotiatingTotal))}</span>
            ${
              toughQuoteDeal
                ? `<button type="button" class="pulse-link warn" data-open-deal="${esc(toughQuoteDeal.id)}">${esc(toughQuoteDeal.customer)}报价破底线且垫资重 → 点看</button>`
                : `<span class="pulse-note">按单看值不值得接</span>`
            }
          </div>
          <div class="pulse-cell">
            <span class="pulse-label">在探索观望（${exploringDeals.length} 单）</span>
            <span class="pulse-value num">估 ${esc(formatWanFromCents(exploringTotal))}</span>
            <span class="pulse-note">拍板人与预算未齐，先别免费投人天</span>
          </div>
        </div>

        ${
          state.showCashTimeline && timelineSlots.length > 0
            ? `
          <div class="cash-timeline" data-cash-timeline="1">
            ${timelineSlots
              .map(
                (slot) => `
              <button type="button" class="tl-slot ${slot.tone ?? ''}" data-open-deal="${esc(slot.dealId)}">
                <div class="tl-when">${esc(slot.when)}</div>
                <div class="tl-amt num">${esc(slot.amt)}</div>
                <div class="tl-who">${esc(slot.who)}</div>
              </button>
            `,
              )
              .join('')}
          </div>
        `
            : ''
        }

        <div class="pulse-foot">
          <span class="num">本季新签 ${esc(formatWanFromCents(signedCents))}${priorContractsCents > 0 ? `（另有前期在手合同 ${esc(formatWanFromCents(priorContractsCents))}）` : ''} · 离季度目标还差 ${esc(formatWanFromCents(gapCents))}（仅供参考，不催汇报）</span>
          <span>数据更新于 ${esc(V8_DATA.asOf)} · 只读查看，绝不改原文件</span>
        </div>
      </section>
    `
  }

  function renderDailyBoard(allDeals: DealItem[]): string {
    const q = state.searchQuery.trim().toLowerCase()
    const filtered = allDeals.filter((d) => {
      if (state.viewMode === 'list' && state.stageFilter !== 'all' && d.stage !== state.stageFilter) return false
      if (!q) return true
      return `${d.name} ${d.customer} ${d.owner} ${d.oneLineSummary} ${d.stageText}`.toLowerCase().includes(q)
    })

    const counts = {
      all: allDeals.length,
      negotiating: allDeals.filter((d) => d.stage === 'negotiating').length,
      active: allDeals.filter((d) => d.stage === 'active').length,
      exploring: allDeals.filter((d) => d.stage === 'exploring').length,
      past: allDeals.filter((d) => d.stage === 'past').length,
    }

    const groups: { key: LifecycleStage; title: string; hint: string }[] = [
      { key: 'negotiating', title: '在谈 / 待拍板', hint: '这几单该不该接、真赚不赚钱、底线在哪' },
      { key: 'active', title: '正在做 / 等回款', hint: '已经签了的活，盯紧尾款别拖黄、别漏排期' },
      { key: 'exploring', title: '在探索 / 观望', hint: '先摸清拍板人和预算，别盲目浪费精力' },
      { key: 'past', title: '过去已结', hint: '以前干完的真实落袋账，留着给新单当镜子' },
    ]

    let mainBoardHtml = ''
    if (state.viewMode === 'kanban') {
      const kanbanCols: { key: LifecycleStage; title: string }[] = [
        { key: 'exploring', title: '在探索 / 观望' },
        { key: 'negotiating', title: '在谈 / 待拍板' },
        { key: 'active', title: '正在做 / 等回款' },
        { key: 'past', title: '过去已结' },
      ]
      mainBoardHtml = `
        <div class="kanban-grid" data-view="kanban">
          ${kanbanCols
            .map((col) => {
              const items = filtered.filter((d) => d.stage === col.key)
              return `
                <section class="kanban-col" data-group="${col.key}">
                  <div class="kanban-col-head">
                    <h2 class="kanban-col-title">${esc(col.title)}</h2>
                    <span class="deal-meta-inline num">${items.length} 单</span>
                  </div>
                  <div class="kanban-col-list">
                    ${items.length > 0 ? items.map(renderKanbanCard).join('') : `<div class="deal-meta-inline" style="padding:12px 4px">暂无</div>`}
                  </div>
                </section>
              `
            })
            .join('')}
        </div>
      `
    } else {
      const groupHtml = groups
        .map((g) => {
          const items = filtered.filter((d) => d.stage === g.key)
          if (items.length === 0) return ''
          if (g.key === 'past' && state.stageFilter === 'all' && !q && !state.pastExpanded) {
            return `
              <section class="group-block" data-group="past">
                <button type="button" class="group-toggle" data-toggle-past="1">
                  <span><strong>▸ 过去已结（${items.length} 单）</strong> · 历史真实落袋毛利 17.8%–22.0%，平时折叠不打扰眼前</span>
                  <span>点开翻老账 →</span>
                </button>
              </section>
            `
          }
          return `
            <section class="group-block" data-group="${g.key}">
              <div class="group-header">
                <div class="group-title-wrap">
                  <h2 class="group-title">${esc(g.title)}（${items.length}）</h2>
                  <span class="group-hint">${esc(g.hint)}</span>
                </div>
                ${
                  g.key === 'past' && state.stageFilter === 'all' && !q
                    ? `<button type="button" class="btn-quiet" data-toggle-past="1">收起老账</button>`
                    : ''
                }
              </div>
              <div class="deal-list">
                ${items.map(renderDealCard).join('')}
              </div>
            </section>
          `
        })
        .join('')
      mainBoardHtml = groupHtml || `<div class="verdict-box"><p class="verdict-copy">没找到匹配的生意，清空搜索词再看看全部盘子。</p></div>`
    }

    return `
      ${renderCashPulse(allDeals)}

      <div class="board-controls">
        <div class="stage-tabs" role="tablist" aria-label="按生意状态筛选">
          ${
            state.viewMode === 'list'
              ? `
            <button type="button" class="stage-tab${state.stageFilter === 'all' ? ' active' : ''}" data-stage="all">全部 <span class="stage-count num">${counts.all}</span></button>
            <button type="button" class="stage-tab${state.stageFilter === 'negotiating' ? ' active' : ''}" data-stage="negotiating">在谈 / 待拍板 <span class="stage-count num">${counts.negotiating}</span></button>
            <button type="button" class="stage-tab${state.stageFilter === 'active' ? ' active' : ''}" data-stage="active">正在做 / 等回款 <span class="stage-count num">${counts.active}</span></button>
            <button type="button" class="stage-tab${state.stageFilter === 'exploring' ? ' active' : ''}" data-stage="exploring">在探索 / 观望 <span class="stage-count num">${counts.exploring}</span></button>
            <button type="button" class="stage-tab${state.stageFilter === 'past' ? ' active' : ''}" data-stage="past">过去已结 <span class="stage-count num">${counts.past}</span></button>
          `
              : `<span class="deal-meta-inline">四列全盘横览：从探索 → 在谈 → 在做 → 已结，一屏扫全</span>`
          }
        </div>
        <div class="board-controls-right">
          <div class="view-toggle" role="group" aria-label="切换清单或看板">
            <button type="button" class="${state.viewMode === 'list' ? 'active' : ''}" data-view-mode="list">清单</button>
            <button type="button" class="${state.viewMode === 'kanban' ? 'active' : ''}" data-view-mode="kanban">四列看板</button>
          </div>
          <input type="search" class="search-input" data-search-input="1" placeholder="搜客户、项目或卡点…" value="${esc(state.searchQuery)}" aria-label="搜索生意" />
        </div>
      </div>

      ${mainBoardHtml}

      <section class="quick-strip" aria-label="随手问一单">
        <p class="quick-strip-title">手头刚冒出个新想法，或客户刚发来一句压价微信？直接丢进来先看值不值得追：</p>
        <form class="quick-form" data-quick-form="1">
          <input type="text" class="quick-input" data-quick-input="1" placeholder="例如：老王介绍个物流单，报 400 万，要 3 年质保先做后付，值不值得追？" value="${esc(state.quickDraft)}" />
          <button type="submit" class="btn-primary">帮我初判这一单</button>
        </form>
        <div class="quick-samples">
          <button type="button" class="sample-chip" data-quick-sample="老王介绍个物流单，报 400 万，要 3 年质保、先做后付，值不值得追？">试一试：400万物流单要3年质保先做后付</button>
          <button type="button" class="sample-chip" data-quick-sample="新客户聊了个 600 万的大饼，预算没说，让我先免费出两周方案，该不该做？">试一试：没说预算先让免费出两周方案</button>
        </div>
      </section>
    `
  }

  function renderDay0(): string {
    return `
      <section class="day0-wrap" aria-label="第 0 天零门槛起步">
        <div class="day0-hero">
          <span class="day0-kicker">只读助手 · 不要求填表，也不改你任何原文件</span>
          <h1 class="day0-title">不用先整理表格。眼下正纠结哪一单生意？直接丢一段话聊聊</h1>
          <p class="day0-sub">不管是一句客户压价微信、口头报价，还是刚听说的机会——先花 1 分钟帮你把这一单算明白，从属于你的第 1 张生意卡开始，绝不拿一堆陌生数据吓你。</p>
          <form data-day0-form="1">
            <textarea class="day0-textarea" data-day0-input="1" placeholder="把你眼下最拿不准的那一单随便写几句（客户是谁、大概多少钱、什么付款条件、你担心什么）…">${esc(state.day0Draft)}</textarea>
            <div class="day0-actions">
              <span class="brand-sub">哪怕只有 20 个字，也能先帮你立出第一张生意卡</span>
              <button type="submit" class="btn-primary">先帮我看透这一单 →</button>
            </div>
          </form>

          <div class="day0-examples">
            <div class="day0-examples-label">或者直接点一个常见小老板场景体验（会进到你自己的干净盘子）：</div>
            <div class="day0-example-grid">
              <button type="button" class="day0-example-card" data-day0-sample="朋友介绍个 400 万仓库改造单，对方要求先做后付、质保 3 年，我怕垫资太重，值不值得追？">
                <strong>怕垫资的大单</strong>
                <span>400 万单子要 3 年质保先做后付，该不该接？</span>
              </button>
              <button type="button" class="day0-example-card" data-day0-sample="有个新客户找上门说想做 600 万数字化升级，预算没说死，先让我们免费出两周方案，该不该投精力？">
                <strong>拿不准该不该探索</strong>
                <span>预算没说先让免费出方案，值不值得追？</span>
              </button>
              <button type="button" class="day0-example-card" data-day0-sample="老客户新单压价到 320 万，首付只肯给 15%，说后面还有二期大单，能不能接？">
                <strong>老客户画大饼压价</strong>
                <span>首付只给 15% 说后面有大单，接不接？</span>
              </button>
            </div>
          </div>
        </div>

        <div class="day0-alt">
          <span>想先看看一家公司装满 14 单真实生意后长什么样？</span>
          <button type="button" class="btn-secondary" data-switch-scene="daily">看一眼 14 单真实样例盘子 →</button>
        </div>
      </section>
    `
  }

  function renderEvidenceSection(deal: DealItem): string {
    if (deal.evidences.length === 0) {
      return `
        <div class="section-kicker"><span>原话与原始依据</span></div>
        <div class="evidence-card"><p class="evidence-quote">这单目前还没有挂接原始纪要或邮件，标为待补材料，绝不替你编造。</p></div>
      `
    }
    return `
      <div class="section-kicker">
        <span>原话与原始依据（共 ${deal.evidences.length} 条已核对）</span>
        <span style="font-weight:400">点开能直接看原文件</span>
      </div>
      ${deal.evidences
        .map((ev) => {
          const open = state.expandedEvidenceIds.has(ev.id)
          return `
            <div class="evidence-card">
              <div class="evidence-head">
                <span>${esc(ev.friendlySource)}${ev.locator ? ` · ${esc(ev.locator)}` : ''}</span>
                <span>${ev.verified ? '已核对原文' : '待核实'}${
                  ev.rawText
                    ? ` · <button type="button" class="pulse-link warn" style="display:inline" data-toggle-ev="${esc(ev.id)}">${open ? '收起原文' : '看完整原文'}</button>`
                    : ''
                }</span>
              </div>
              <p class="evidence-quote">${esc(ev.readableExcerpt)}</p>
              ${open && ev.rawText ? `<pre class="evidence-raw">原文件：${esc(ev.file)}\n\n${esc(ev.rawText)}</pre>` : ''}
            </div>
          `
        })
        .join('')}
    `
  }

  function renderInlineAskBox(deal: DealItem): string {
    const replies = state.dealReplies[deal.id] ?? []
    return `
      <div class="ask-box">
        <p class="ask-box-title">关于「${esc(deal.customer)}」这单，顺口问管家一句：</p>
        <div class="ask-chips">
          ${deal.quickAsks
            .map(
              (qa) => `<button type="button" class="ask-chip" data-deal-ask-chip="${esc(qa.question)}">${esc(qa.label)}</button>`,
            )
            .join('')}
        </div>
        <form class="quick-form" data-deal-ask-form="1">
          <input type="text" class="quick-input" data-deal-ask-input="1" placeholder="比如：这单还能压多少成本？或者合同条款有啥坑？" value="${esc(state.dealAskDraft)}" />
          <button type="submit" class="btn-secondary">问一下</button>
        </form>
        ${
          replies.length > 0
            ? `
          <div class="reply-thread">
            ${replies
              .map(
                (reply, idx) => `
              <div class="ask-reply" data-deal-reply="${idx}">
                <div class="ask-reply-meta">管家答复 · 问：「${esc(reply.question)}」</div>
                <div>${esc(reply.answer)}</div>
                ${
                  reply.actionLabel && reply.actionMode
                    ? `<div style="margin-top:8px"><button type="button" class="btn-accent" data-reply-action="${idx}">${esc(reply.actionLabel)}</button></div>`
                    : ''
                }
              </div>
            `,
              )
              .join('')}
          </div>
        `
            : ''
        }
      </div>
    `
  }

  function renderL2Sandbox(deal: DealItem, allDeals: DealItem[]): string {
    if (!deal.quoteInput) return ''
    const draft = getSandboxDraft(deal)
    const simResult = evaluateQuoteSandbox(
      deal.quoteInput,
      {
        quoteAmountCents: draft.quoteWanInt * 1_000_000,
        personDaysHundredths: draft.personDaysInt * 100,
        warrantyYears: draft.warrantyYears,
        fundingDays: draft.fundingDays,
        advanceRatioBps: draft.advancePct * 100,
      },
      state.rules,
      deal.historyBaseline ?? null,
    )

    const sim = simResult.sim
    const costs = sim.costs
    const totalOut =
      BigInt(sim.input.directCostCents) +
      costs.laborCostCents +
      costs.warrantyCostCents +
      costs.financingCostCents +
      costs.taxSurchargeCents
    const rev = costs.revenueExVatCents > 0n ? costs.revenueExVatCents : 1n
    const pct = (part: bigint) => {
      if (part <= 0n) return 0
      const p = Number((part * 1000n) / rev) / 10
      return Math.min(100, Math.max(0, p))
    }
    const pDirect = pct(BigInt(sim.input.directCostCents))
    const pLabor = pct(costs.laborCostCents)
    const pWarranty = pct(costs.warrantyCostCents)
    const pFinTax = pct(costs.financingCostCents + costs.taxSurchargeCents)
    const pProfit = costs.grossProfitCents > 0n ? pct(costs.grossProfitCents) : 0

    const verdictTone: Tone =
      sim.verdict === '不能接' ? 'danger' : sim.verdict === '有条件接' ? 'warn' : 'ok'

    const floorWan = sim.floor.priceCents !== null ? formatWanFromCents(sim.floor.priceCents) : '无解'
    const targetWan = sim.target.priceCents !== null ? formatWanFromCents(sim.target.priceCents) : '无解'

    const baseWan = Math.round(deal.quoteInput.quoteAmountCents / 1_000_000)
    const minSliderWan = Math.max(50, Math.round(baseWan * 0.65 / 5) * 5)
    const maxSliderWan = Math.max(baseWan + 200, Math.round(baseWan * 1.45 / 5) * 5)
    const baseDays = Math.round(deal.quoteInput.personDaysHundredths / 100)
    const minDays = Math.max(60, Math.round(baseDays * 0.5 / 20) * 20)
    const maxDays = Math.max(baseDays + 400, Math.round(baseDays * 1.7 / 20) * 20)

    const cash = computePortfolioCash(allDeals)
    const showPortfolioCashAlert =
      state.scene === 'daily' &&
      (draft.fundingDays > state.rules.fundingDaysAlert || draft.advancePct < Math.round(state.rules.minAdvanceRatioBps / 100)) &&
      (cash.overdueTotal > 0 || cash.unscheduledTotal > 0)

    return `
      ${
        deal.isEstimatedQuote
          ? `<div class="stress-card" style="background:var(--accent-soft);border-color:var(--line)"><strong>粗算估算模式：</strong>这单还没读到正式报价表，先按商机金额与行业常规成本给你搭了一套草算底稿，拉滑杆按你的真实经验随便调。</div>`
          : ''
      }

      <div class="verdict-box ${verdictTone}">
        <h3 class="verdict-headline">
          <span>实时试算结论：${esc(sim.verdict)}</span>
          <span class="badge ${verdictTone}">真实毛利 ${esc(formatBpsPct(costs.grossMarginBps))}</span>
        </h3>
        <p class="verdict-copy">${esc(sim.verdictReason)}（仅试算，绝不改动原报价表）</p>
      </div>

      ${
        showPortfolioCashAlert
          ? `
        <div class="portfolio-alert">
          <strong>叠加全盘资金水位提醒（CFO 视角）：</strong>你手头已有 <strong class="num">${esc(formatWanFromCents(cash.overdueTotal))}</strong> 尾款逾期、另有 <strong class="num">${esc(formatWanFromCents(cash.unscheduledTotal))}</strong> 合同尚未登记回款日期；如果这单再按首付 <span class="num">${draft.advancePct}%</span> 垫资 <span class="num">${draft.fundingDays}</span> 天，公司接下来资金会明显吃紧。
        </div>
      `
          : ''
      }

      <div class="sandbox-presets">
        <button type="button" class="preset-btn" data-sb-preset="base">恢复原数（${baseWan}万）</button>
        <button type="button" class="preset-btn" data-sb-preset="sweet">一键看怎么谈成「放心能接」</button>
        <button type="button" class="preset-btn" data-sb-preset="advance35">首付 35% + 账期 90天</button>
        <button type="button" class="preset-btn" data-sb-preset="cut6">如果客户再砍 6%</button>
      </div>

      ${(() => {
        const simPos = mapMarginPctPos(costs.grossMarginBps)
        const floorPos = mapMarginPctPos(state.rules.floorMarginBps)
        const targetPos = mapMarginPctPos(state.rules.targetMarginBps)
        const stressPos = simResult.historyStress ? mapMarginPctPos(simResult.historyStress.stressMarginBps) : null
        const simCls = verdictTone === 'danger' ? 'danger' : verdictTone === 'ok' ? 'ok' : 'sim'
        return `
          <div style="margin:6px 0 12px">
            <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--ink-2)">
              <span>毛利标尺：<strong>当前试算 ${esc(formatBpsPct(costs.grossMarginBps))}</strong>${simResult.historyStress ? ` vs <strong style="color:var(--warn)">按老账超支 ${esc(formatBpsPct(simResult.historyStress.stressMarginBps))}</strong>` : ''}</span>
              <span class="num">底线 ${esc(formatBpsPct(state.rules.floorMarginBps))} · 目标 ${esc(formatBpsPct(state.rules.targetMarginBps))}</span>
            </div>
            <div class="ruler-box" aria-hidden="true">
              <div class="ruler-track" style="background:linear-gradient(90deg,var(--danger-line) 0%,var(--danger-line) ${floorPos}%,var(--warn-line) ${floorPos}%,var(--warn-line) ${targetPos}%,var(--ok-line) ${targetPos}%,var(--ok-line) 100%)"></div>
              <div class="ruler-tick" style="left:${floorPos}%" title="底线"></div>
              <div class="ruler-tick" style="left:${targetPos}%" title="目标"></div>
              ${stressPos !== null ? `<div class="ruler-marker stress" style="left:${stressPos}%" title="按老账跑满人天"></div>` : ''}
              <div class="ruler-marker ${simCls}" style="left:${simPos}%" title="当前试算毛利"></div>
            </div>
            <div class="ruler-labels num" style="position:relative;height:16px">
              <span style="position:absolute;left:0">-5%</span>
              <span style="position:absolute;left:${floorPos}%;transform:translateX(-50%)">底线 ${esc(formatBpsPct(state.rules.floorMarginBps))}</span>
              <span style="position:absolute;left:${targetPos}%;transform:translateX(-50%)">目标 ${esc(formatBpsPct(state.rules.targetMarginBps))}</span>
              <span style="position:absolute;right:0">25%+</span>
            </div>
          </div>
        `
      })()}

      <div class="sandbox-kpis">
        <div class="kpi-tile">
          <div class="k-label">真实落袋毛利额</div>
          <div class="k-val num">${esc(formatWanFromCents(costs.grossProfitCents))}</div>
          <div class="k-sub num">不含税收入 ${esc(formatWanFromCents(costs.revenueExVatCents))}</div>
        </div>
        <div class="kpi-tile">
          <div class="k-label">你的底线含税价</div>
          <div class="k-val num">${esc(floorWan)}</div>
          <div class="k-sub num">对应底线 ${esc(formatBpsPct(state.rules.floorMarginBps))}</div>
        </div>
        <div class="kpi-tile">
          <div class="k-label">理想目标含税价</div>
          <div class="k-val num">${esc(targetWan)}</div>
          <div class="k-sub num">对应目标 ${esc(formatBpsPct(state.rules.targetMarginBps))}</div>
        </div>
      </div>

      <div class="cost-bar-wrap">
        <div class="cost-bar" aria-label="成本与毛利拆解">
          <div class="cost-seg" style="width:${pDirect}%;background:#475569"></div>
          <div class="cost-seg" style="width:${pLabor}%;background:#64748B"></div>
          <div class="cost-seg" style="width:${pWarranty}%;background:#D97706"></div>
          <div class="cost-seg" style="width:${pFinTax}%;background:#B9382C"></div>
          <div class="cost-seg" style="width:${pProfit}%;background:#166534"></div>
        </div>
        <div class="cost-legend num">
          <span><i class="dot" style="background:#475569"></i>直接成本 ${esc(formatWanFromCents(sim.input.directCostCents))}</span>
          <span><i class="dot" style="background:#64748B"></i>实施人工 ${esc(formatWanFromCents(costs.laborCostCents))}</span>
          <span><i class="dot" style="background:#D97706"></i>质保准备 ${esc(formatWanFromCents(costs.warrantyCostCents))}</span>
          <span><i class="dot" style="background:#B9382C"></i>垫资与税附 ${esc(formatWanFromCents(costs.financingCostCents + costs.taxSurchargeCents))}</span>
          <span><i class="dot" style="background:#166534"></i>真实毛利 ${esc(formatWanFromCents(costs.grossProfitCents))}</span>
        </div>
      </div>

      ${
        simResult.historyStress?.triggered
          ? `
        <div class="stress-card">
          <strong>老账泼冷水提醒：</strong>当前只按 <span class="num">${draft.personDaysInt}</span> 人天算；但以前同类工程实际中位数跑了 <span class="num">${Math.round(simResult.historyStress.baselinePersonDays / 100)}</span> 人天。如果这单也按老账跑满人天，真实毛利会掉到 <strong class="num">${esc(formatBpsPct(simResult.historyStress.stressMarginBps))}</strong>（结论变成：<strong>${esc(simResult.historyStress.stressVerdict)}</strong>）。
        </div>
      `
          : ''
      }

      <div class="slider-grid">
        <label class="slider-card">
          <div class="slider-row"><span>含税报价</span><strong class="num">${draft.quoteWanInt} 万元</strong></div>
          <input type="range" min="${minSliderWan}" max="${maxSliderWan}" step="5" value="${draft.quoteWanInt}" data-sb-field="quoteWanInt" />
        </label>
        <label class="slider-card">
          <div class="slider-row"><span>实施人天</span><strong class="num">${draft.personDaysInt} 人天</strong></div>
          <input type="range" min="${minDays}" max="${maxDays}" step="20" value="${draft.personDaysInt}" data-sb-field="personDaysInt" />
        </label>
        <label class="slider-card">
          <div class="slider-row"><span>首付款比例（管现金流）</span><strong class="num">${draft.advancePct}%</strong></div>
          <input type="range" min="0" max="60" step="5" value="${draft.advancePct}" data-sb-field="advancePct" />
        </label>
        <label class="slider-card">
          <div class="slider-row"><span>垫资账期</span><strong class="num">${draft.fundingDays} 天</strong></div>
          <input type="range" min="0" max="360" step="15" value="${draft.fundingDays}" data-sb-field="fundingDays" />
        </label>
        <label class="slider-card">
          <div class="slider-row"><span>质保年限</span><strong class="num">${draft.warrantyYears} 年</strong></div>
          <input type="range" min="0" max="5" step="1" value="${draft.warrantyYears}" data-sb-field="warrantyYears" />
        </label>
        <div class="slider-card">
          <div class="slider-row"><span>全部成本合计</span><strong class="num">${esc(formatWanFromCents(totalOut))}</strong></div>
          <div style="font-size:12px;color:var(--ink-3)">所有数字由真实整数引擎实时算出，不靠心算</div>
        </div>
      </div>

      <div class="section-kicker"><span>必须和客户谈下来的条款（${sim.mustNegotiate.length} 条）</span></div>
      ${
        sim.mustNegotiate.length === 0
          ? `<div class="gate-card"><p class="gate-desc">按当前试算条件，没有踩到硬红线，可以放心推进签约。</p></div>`
          : `<div class="gate-list">${sim.mustNegotiate
              .map(
                (item) => `
              <div class="gate-card">
                <div class="gate-top">
                  <span class="gate-title">${esc(item.label)}</span>
                  <span class="badge ${item.severity === 'danger' ? 'danger' : 'warn'}">${item.severity === 'danger' ? '硬红线' : '必须谈'}</span>
                </div>
                <p class="gate-desc">${esc(item.demand)}</p>
              </div>
            `,
              )
              .join('')}</div>`
      }

      ${(() => {
        const battleText = [
          `【${deal.name} · 明早进场谈单底牌（仅供老板私人参考，绝不自动外发）】`,
          `• 开场锚定价：先报 ${targetWan}（留出让步空间，目标毛利 ${formatBpsPct(state.rules.targetMarginBps)}）`,
          `• 坚决不签底线：低于 ${floorWan}（底线毛利 ${formatBpsPct(state.rules.floorMarginBps)}）直接说不；当前试算 ¥${draft.quoteWanInt}万 真实毛利 ${formatBpsPct(costs.grossMarginBps)}（${sim.verdict}）`,
          `• 现金流换条件筹码：价格微调可以谈，但首付必须提到 ≥${Math.max(30, Math.round(state.rules.minAdvanceRatioBps / 100))}%、垫资账期压回 ≤${Math.min(90, state.rules.fundingDaysAlert)} 天、质保 ≤${state.rules.maxStandardWarrantyYears} 年`,
          simResult.historyStress
            ? `• 防自欺提醒：同类老工程实际跑了 ${Math.round(simResult.historyStress.baselinePersonDays / 100)} 人天，现场绝不能口头答应“免费顺带把二期做了”`
            : `• 范围提醒：把交付清单和验收标准写进纸面，避免后期无休止返工`,
          sim.mustNegotiate.length > 0
            ? `• 本次必谈 ${sim.mustNegotiate.length} 条：${sim.mustNegotiate.map((m) => m.label).join('、')}`
            : `• 当前试算条件已无硬红线，可推进落纸面签约`,
        ].join('\n')
        return `
          <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn-accent" data-toggle-battle="1">${state.showBattleCard ? '收起谈单底牌' : '生成明早谈单底牌（一页纸）'}</button>
            ${state.showBattleCard ? `<button type="button" class="btn-secondary" data-copy-note="${esc(battleText)}">复制底牌存微信</button>` : ''}
          </div>
          ${
            state.showBattleCard
              ? `<div class="battle-card" data-battle-card="1"><div class="battle-card-head"><h4 class="battle-card-title">老板私人谈单底牌（只读一页纸）</h4><span class="badge neutral">不自动外发</span></div><pre>${esc(battleText)}</pre></div>`
              : ''
          }
        `
      })()}
    `
  }

  function renderL2Audit(deal: DealItem): string {
    const hasFormalQuote = Boolean(deal.quoteInput && !deal.isEstimatedQuote)
    const evalQuote = deal.quoteInput ? evaluateSingleQuote(deal.quoteInput, state.rules) : null
    const gates = [
      {
        title: '1. 财务利润关（真赚不赚钱）',
        tone: !hasFormalQuote
          ? ('warn' as Tone)
          : evalQuote!.verdict === '不能接'
            ? ('danger' as Tone)
            : ('warn' as Tone),
        status: !hasFormalQuote ? '待补正式报价' : evalQuote!.verdict === '不能接' ? '踩红线' : '偏紧 · 需防超支',
        desc: hasFormalQuote
          ? `当前真实毛利 ${formatBpsPct(evalQuote!.costs.grossMarginBps)}，底线 ${formatBpsPct(state.rules.floorMarginBps)}；同类老工程实际耗时高出 33%，必须把超支余量算进去。`
          : '这单目前只有粗算参考，还没读到正式成本与报价测算表；建议在出最终价前先点「粗算沙盒」过一遍底线。',
      },
      {
        title: '2. 现金流与账期关（会不会垫死自己）',
        tone: hasFormalQuote && deal.quoteInput!.fundingDays > state.rules.fundingDaysAlert ? ('danger' as Tone) : ('warn' as Tone),
        status: hasFormalQuote && deal.quoteInput!.fundingDays > state.rules.fundingDaysAlert ? '资金占用过高' : '待锁定付款节点',
        desc: hasFormalQuote
          ? `首付 ${Math.round(deal.quoteInput!.advanceRatioBps / 100)}%（低于建议 ${Math.round(state.rules.minAdvanceRatioBps / 100)}%），垫资 ${deal.quoteInput!.fundingDays} 天；建议把首付提到 30% 以上，并写死验收后 30 天内付清。`
          : '签约前务必确认首付比例、分阶段收款节点，以及“不接受等甲方终端客户付款后再结”的背靠背条款。',
      },
      {
        title: '3. 范围与法务关（防后期扯皮返工）',
        tone: hasFormalQuote && deal.quoteInput!.scopeDefined === false ? ('danger' as Tone) : ('warn' as Tone),
        status: hasFormalQuote && deal.quoteInput!.scopeDefined === false ? '边界没写死' : '核对卡点',
        desc: hasFormalQuote
          ? '客户口头把二期塞进本期，但尚未上会确认且范围边界未锁定；不写清验收清单，后期返工会直接吃光利润。'
          : `当前未决卡点：${deal.facts[2]?.main ?? '条款待确认'}。务必把验收标准写成量化清单，不要写“客户满意为止”。`,
      },
      {
        title: '4. 交付人手关（团队吃不吃得下）',
        tone: 'ok' as Tone,
        status: '由老板拍板确认',
        desc: '对照眼下正在做的 3 单已签项目，确认核心实施负责人能否腾出手，避免接了新大单却拖垮老客户回款。',
      },
    ]

    const decisionLabel: Record<GateDecision, string> = {
      pending: '待处理',
      verified: '已核过',
      override: '老板特批',
    }

    const noteText = `【${deal.name} · 签前核查便签】\n${gates
      .map((g, idx) => {
        const d = getGateDecision(deal.id, idx)
        return `${idx + 1}) ${g.title.replace(/^\d+\.\s*/, '')}：${g.status}（${decisionLabel[d]}）`
      })
      .join('\n')}\n签前必补：${deal.facts[2]?.main ?? '请补齐关键条款确认'}`

    return `
      <div class="verdict-box">
        <h3 class="verdict-headline">签前四关拍板台（帮你查漏，由你拍板）</h3>
        <p class="verdict-copy">不是卡脖子的审批流——想看哪关看哪关，你也可以直接标记“已核过”或“老板特批”，再一键生成补材料便签。</p>
      </div>
      <div class="gate-list">
        ${gates
          .map((g, idx) => {
            const dec = getGateDecision(deal.id, idx)
            const badgeTone: Tone = dec === 'verified' ? 'ok' : dec === 'override' ? 'neutral' : g.tone
            const badgeTxt = dec === 'pending' ? g.status : `${decisionLabel[dec]} · 原标${g.status}`
            return `
              <div class="gate-card">
                <div class="gate-top">
                  <span class="gate-title">${esc(g.title)}</span>
                  <span class="badge ${badgeTone}">${esc(badgeTxt)}</span>
                </div>
                <p class="gate-desc">${esc(g.desc)}</p>
                <div class="gate-actions">
                  <button type="button" class="gate-pill${dec === 'pending' ? ' active' : ''}" data-gate-deal="${esc(deal.id)}" data-gate-idx="${idx}" data-gate-val="pending">待处理</button>
                  <button type="button" class="gate-pill${dec === 'verified' ? ' active' : ''}" data-gate-deal="${esc(deal.id)}" data-gate-idx="${idx}" data-gate-val="verified">已核实放行</button>
                  <button type="button" class="gate-pill${dec === 'override' ? ' active' : ''}" data-gate-deal="${esc(deal.id)}" data-gate-idx="${idx}" data-gate-val="override">风险我担着（特批）</button>
                </div>
              </div>
            `
          })
          .join('')}
      </div>
      <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn-accent" data-copy-note="${esc(noteText)}">生成给经办人的补材料便签</button>
      </div>
      ${state.copiedNote ? `<pre class="evidence-raw" style="margin-top:10px">${esc(state.copiedNote)}</pre>` : ''}
    `
  }

  function renderL2Qualify(deal: DealItem): string {
    const items = deal.qualification ?? []
    const checkedCount = items.filter((it) => getQualifyChecked(deal, it.id, it.checked)).length
    const ready = checkedCount >= items.length && items.length > 0
    return `
      <div class="verdict-box ${ready ? 'ok' : 'warn'}">
        <h3 class="verdict-headline">
          <span>探索摸底进度：已确认 ${checkedCount} / ${items.length} 项</span>
          <span class="badge ${ready ? 'ok' : 'warn'}">${ready ? '条件齐了 · 可以投入报价' : '情报未齐 · 暂缓投方案人天'}</span>
        </h3>
        <p class="verdict-copy">小企业最贵的是老板和骨干的精力。下面几件事问清楚一项勾一项，没摸清前别轻易免费干活。</p>
      </div>
      ${items
        .map((it) => {
          const checked = getQualifyChecked(deal, it.id, it.checked)
          return `
            <label class="check-row">
              <input type="checkbox" ${checked ? 'checked' : ''} data-qualify-deal="${esc(deal.id)}" data-qualify-item="${esc(it.id)}" />
              <div>
                <div style="font-weight:580">${esc(it.label)}</div>
                <div style="font-size:12.5px;color:var(--ink-2)">${esc(it.hint)}</div>
              </div>
            </label>
          `
        })
        .join('')}
    `
  }

  function renderL2Collections(deal: DealItem): string {
    const payments = deal.payments ?? []
    const overdueRow = payments.find((p) => p.overdueDays > 0)
    const callScript = overdueRow
      ? `【${deal.customer} 回款核对要点（仅供老板本人参考，不会自动发送）】\n• 合同：${deal.name}（${deal.id}）\n• 原定 ${overdueRow.dueDate} 应回 ${formatWanFromCents(overdueRow.dueCents)}，目前已到 ${formatWanFromCents(overdueRow.receivedCents)}，尚差 ${formatWanFromCents(overdueRow.outstandingCents)}（已超期 ${overdueRow.overdueDays} 天）\n• 沟通确认三件事：1) 发票和验收单对方财务是否已入账？ 2) 付款审批卡在哪个环节？ 3) 具体哪天能安排打款？`
      : `【${deal.customer} 回款节点提醒（仅供老板参考）】\n• 合同：${deal.name}（${deal.id}），总额 ${formatWanFromCents(deal.amountCents)}\n${(deal.unscheduledCents ?? 0) > 0 ? `• 提醒：尚有 ${formatWanFromCents(deal.unscheduledCents!)} 未登记具体回款日期，请财务/经办人补全。\n` : ''}• 建议提前 5 天核对验收材料与开票信息，避免月底跨期。`

    return `
      <div class="verdict-box ${overdueRow ? 'danger' : (deal.unscheduledCents ?? 0) > 0 ? 'warn' : 'ok'}">
        <h3 class="verdict-headline">${
          overdueRow
            ? `有 ${formatWanFromCents(overdueRow.outstandingCents)} 已超期 ${overdueRow.overdueDays} 天`
            : (deal.unscheduledCents ?? 0) > 0
              ? `另有 ${formatWanFromCents(deal.unscheduledCents!)} 合同尾款尚未登记回款日期`
              : '回款排期明细'
        }</h3>
        <p class="verdict-copy">这里只看合同真金白银的回款节奏，不把没落袋的应收混成利润。</p>
      </div>
      ${
        payments.length > 0
          ? `
        <table class="pay-table num">
          <thead>
            <tr><th>应回款日</th><th>应回金额</th><th>已回金额</th><th>还差多少</th><th>状态</th></tr>
          </thead>
          <tbody>
            ${payments
              .map(
                (p) => `
              <tr>
                <td>${esc(p.dueDate)}</td>
                <td>${esc(formatWanFromCents(p.dueCents))}</td>
                <td>${esc(formatWanFromCents(p.receivedCents))}</td>
                <td><strong>${esc(formatWanFromCents(p.outstandingCents))}</strong></td>
                <td>${
                  p.outstandingCents === 0
                    ? '<span class="badge ok">已结清</span>'
                    : p.overdueDays > 0
                      ? `<span class="badge danger">超期 ${p.overdueDays} 天</span>`
                      : '<span class="badge neutral">待到期</span>'
                }</td>
              </tr>
            `,
              )
              .join('')}
          </tbody>
        </table>
      `
          : `<div class="gate-card"><p class="gate-desc">当前回款排期表里还没有登记这笔合同的分期节点，建议让经办人把首付/进度款/尾款日期补进表格。</p></div>`
      }
      <div class="section-kicker"><span>老板催款/对账沟通提纲（只读参考，不自动外发）</span></div>
      <pre class="evidence-raw">${esc(callScript)}</pre>
    `
  }

  function renderDrawer(allDeals: DealItem[]): string {
    if (!state.selectedDealId) return ''
    const deal = allDeals.find((d) => d.id === state.selectedDealId)
    if (!deal) return ''

    const inL2 = state.l2Mode !== 'none'
    const l2Buttons: { mode: L2Mode; label: string; primary?: boolean }[] = []
    if (deal.quoteInput) {
      l2Buttons.push({
        mode: 'sandbox',
        label: deal.isEstimatedQuote ? '按经验粗算一笔（估算沙盒）' : '拉滑杆细算谈价（CFO 沙盒）',
        primary: true,
      })
    }
    if (deal.stage === 'negotiating') {
      l2Buttons.push({ mode: 'audit', label: '按规矩全套过一遍风险（4 关拍板）', primary: !deal.quoteInput })
    }
    if (deal.stage === 'exploring' || deal.qualification) {
      l2Buttons.push({ mode: 'qualify', label: '展开探索摸底清单（先问清再投人）', primary: !deal.quoteInput })
    }
    if (deal.stage === 'active') {
      l2Buttons.push({ mode: 'collections', label: '看回款排期与催款核对提纲', primary: true })
    }

    let bodyHtml = ''
    if (!inL2) {
      bodyHtml = `
        <div class="verdict-box ${deal.tone}">
          <h3 class="verdict-headline">
            <span class="badge ${deal.tone}">${esc(deal.badgeText)}</span>
            <span>${esc(deal.l1Headline)}</span>
          </h3>
          <p class="verdict-copy">${esc(deal.l1Copy)}</p>
        </div>

        <div class="fact-list">
          ${deal.facts
            .map(
              (f) => `
            <div class="fact-item">
              <div class="fact-label">${esc(f.label)}</div>
              <div class="fact-main num">${esc(f.main)}</div>
              ${f.sub ? `<div class="fact-sub">${esc(f.sub)}</div>` : ''}
            </div>
          `,
            )
            .join('')}
        </div>

        ${renderInlineAskBox(deal)}

        ${
          l2Buttons.length > 0
            ? `
          <div class="pull-zone">
            <p class="pull-zone-title">想看更细的账，或按专业规矩过一遍这单？</p>
            <div class="pull-buttons">
              ${l2Buttons
                .map(
                  (b) => `
                <button type="button" class="${b.primary ? 'btn-accent' : 'btn-secondary'}" data-enter-l2="${b.mode}">${esc(b.label)} →</button>
              `,
                )
                .join('')}
            </div>
          </div>
        `
            : ''
        }

        ${renderEvidenceSection(deal)}
      `
    } else {
      const l2TabsHtml = `
        <div class="l2-tabs">
          <button type="button" class="l2-tab" data-enter-l2="none">← 回到简明账</button>
          ${l2Buttons
            .map(
              (b) => `
            <button type="button" class="l2-tab${state.l2Mode === b.mode ? ' active' : ''}" data-enter-l2="${b.mode}">${esc(b.label)}</button>
          `,
            )
            .join('')}
        </div>
      `
      let deepContent = ''
      if (state.l2Mode === 'sandbox') deepContent = renderL2Sandbox(deal, allDeals)
      else if (state.l2Mode === 'audit') deepContent = renderL2Audit(deal)
      else if (state.l2Mode === 'qualify') deepContent = renderL2Qualify(deal)
      else if (state.l2Mode === 'collections') deepContent = renderL2Collections(deal)

      bodyHtml = `${l2TabsHtml}${deepContent}${renderEvidenceSection(deal)}`
    }

    const curIndex = allDeals.findIndex((d) => d.id === deal.id)
    const prevDeal = curIndex > 0 ? allDeals[curIndex - 1] : null
    const nextDeal = curIndex >= 0 && curIndex < allDeals.length - 1 ? allDeals[curIndex + 1] : null

    return `
      <div class="drawer-backdrop" data-close-drawer-bg="1">
        <aside class="drawer-panel${inL2 ? ' wide' : ''}" role="dialog" aria-label="${esc(deal.name)}">
          <div class="drawer-head">
            <div>
              <div class="drawer-breadcrumb">
                <span>${inL2 ? '专业细节与流程' : '本单简明账'}</span>
                <span>·</span>
                <span>${esc(deal.customer)}</span>
                <span>·</span>
                <span>${esc(deal.stageText)}</span>
              </div>
              <h2 class="drawer-title">${esc(deal.name)}</h2>
              <div class="drawer-sub num">
                ${deal.quoteAmountCents ? `当前报价 ${esc(formatWanFromCents(deal.quoteAmountCents))}（商机 ${esc(formatWanFromCents(deal.amountCents))}）` : `金额 ${esc(formatWanFromCents(deal.amountCents))}`}
                · ${esc(deal.owner)}
              </div>
            </div>
            <div class="drawer-head-actions">
              <button type="button" class="nav-step-btn" title="上一单（键盘 ←）" ${prevDeal ? `data-step-deal="${esc(prevDeal.id)}"` : 'disabled'}>‹ 上一单</button>
              <button type="button" class="nav-step-btn" title="下一单（键盘 →）" ${nextDeal ? `data-step-deal="${esc(nextDeal.id)}"` : 'disabled'}>下一单 ›</button>
              <button type="button" class="drawer-close" data-close-drawer="1">关闭</button>
            </div>
          </div>
          <div class="drawer-body">
            ${bodyHtml}
          </div>
        </aside>
      </div>
    `
  }

  function renderSettingsModal(): string {
    if (!state.showSettings) return ''
    const floorPct = Math.round(state.rules.floorMarginBps / 100)
    const targetPct = Math.round(state.rules.targetMarginBps / 100)
    return `
      <div class="modal-backdrop" data-close-modal-bg="1">
        <div class="modal-card" role="dialog" aria-label="我的标准与资料">
          <div class="modal-head">
            <h2>我的标准与资料（平时安静收在角落）</h2>
            <button type="button" class="drawer-close" data-close-modal="1">完成</button>
          </div>
          <p class="brand-sub" style="margin-top:0">当你用顺手了，可以在这里按自己公司的脾气微调红线。改完立即生效到所有生意判断，不改原始文件。</p>

          <div class="setting-row">
            <div>
              <strong>底线毛利率（低于这条直接拦）</strong>
              <div class="brand-sub">当前每单真落袋毛利低于这个数就会亮红灯</div>
            </div>
            <label><input type="number" class="setting-num num" min="0" max="60" value="${floorPct}" data-rule-field="floorPct" /> %</label>
          </div>
          <div class="setting-row">
            <div>
              <strong>理想目标毛利率</strong>
              <div class="brand-sub">高于目标且条款没坑才算「放心能接」</div>
            </div>
            <label><input type="number" class="setting-num num" min="0" max="70" value="${targetPct}" data-rule-field="targetPct" /> %</label>
          </div>
          <div class="setting-row">
            <div>
              <strong>垫资天数警戒线</strong>
              <div class="brand-sub">超过这个天数会重点提醒现金流压力</div>
            </div>
            <label><input type="number" class="setting-num num" min="15" max="365" value="${state.rules.fundingDaysAlert}" data-rule-field="fundingDaysAlert" /> 天</label>
          </div>
          <div class="setting-row">
            <div>
              <strong>每周轻提醒（默认关闭）</strong>
              <div class="brand-sub">绝不强迫看周报；只有你真想每周五看一次变动才自己打开</div>
            </div>
            <label style="display:flex;align-items:center;gap:6px">
              <input type="checkbox" ${state.reminderEnabled ? 'checked' : ''} data-toggle-reminder="1" />
              <span>${state.reminderEnabled ? '已开启' : '已关闭'}</span>
            </label>
          </div>
          <div class="setting-row">
            <div>
              <strong>当前只读资料目录</strong>
              <div class="brand-sub">${esc(V8_DATA.dataDirLabel)}（已读 ${V8_DATA.sourceFiles.length} 份文件 · 演示样例）</div>
            </div>
            <span class="badge ok">只读保护</span>
          </div>
        </div>
      </div>
    `
  }

  function render() {
    document.documentElement.setAttribute('data-theme', state.theme)
    const allDeals = getActiveDeals()

    root!.innerHTML = `
      ${
        state.immersive
          ? `<button type="button" class="immerse-restore" data-toggle-immersive="1">显示原型切换条</button>`
          : `
      <div class="proto-bar">
        <div class="proto-bar-left">
          <span class="proto-tag">体验原型 V8.2 · 极致打磨版</span>
          <div class="proto-pill-group" role="group" aria-label="切换体验阶段">
            <button type="button" class="proto-pill${state.scene === 'daily' ? ' active' : ''}" data-switch-scene="daily">日常扫盘（14 单真实样例）</button>
            <button type="button" class="proto-pill${state.scene === 'day0' ? ' active' : ''}" data-switch-scene="day0">第 0 天冷启动（零表格起步）</button>
            ${
              state.customDeals.length > 0
                ? `<button type="button" class="proto-pill${state.scene === 'fresh' ? ' active' : ''}" data-switch-scene="fresh">我的新盘子（${state.customDeals.length} 单）</button>`
                : ''
            }
          </div>
        </div>
        <div class="proto-bar-right">
          <button type="button" class="proto-pill" data-toggle-immersive="1">沉浸预览</button>
          <button type="button" class="proto-pill" data-toggle-theme="1">${state.theme === 'light' ? '深色模式' : '浅色模式'}</button>
        </div>
      </div>`
      }

      <header class="topbar">
        <div class="brand">
          <h1 class="brand-title">生意管家</h1>
          <span class="brand-sub">${
            state.scene === 'day0'
              ? '零录入 · 先看眼前这一单'
              : state.scene === 'fresh'
                ? `你的专属盘子 · 当前 ${allDeals.length} 单 · 只读保护`
                : `眼前 ${allDeals.length} 单生意 · 示例数据 · 只读保护`
          }</span>
        </div>
        <div class="topbar-actions">
          <button type="button" class="btn-quiet" data-open-settings="1">我的标准与资料</button>
        </div>
      </header>

      <main class="shell">
        ${state.scene === 'day0' ? renderDay0() : renderDailyBoard(allDeals)}
      </main>

      ${renderDrawer(allDeals)}
      ${renderSettingsModal()}
      ${state.toast ? `<div class="toast" role="status">${esc(state.toast)}</div>` : ''}
    `
  }

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null
    if (!target) return

    const sceneBtn = target.closest<HTMLElement>('[data-switch-scene]')
    if (sceneBtn) {
      const next = sceneBtn.dataset.switchScene
      state.scene = next === 'day0' ? 'day0' : next === 'fresh' ? 'fresh' : 'daily'
      state.selectedDealId = null
      state.l2Mode = 'none'
      render()
      return
    }

    const viewBtn = target.closest<HTMLElement>('[data-view-mode]')
    if (viewBtn) {
      state.viewMode = viewBtn.dataset.viewMode === 'kanban' ? 'kanban' : 'list'
      render()
      return
    }

    if (target.closest('[data-toggle-theme]')) {
      state.theme = state.theme === 'light' ? 'dark' : 'light'
      render()
      return
    }

    if (target.closest('[data-toggle-immersive]')) {
      state.immersive = !state.immersive
      render()
      return
    }

    if (target.closest('[data-toggle-timeline]')) {
      state.showCashTimeline = !state.showCashTimeline
      render()
      return
    }

    if (target.closest('[data-toggle-battle]')) {
      state.showBattleCard = !state.showBattleCard
      render()
      return
    }

    const stepBtn = target.closest<HTMLElement>('[data-step-deal]')
    if (stepBtn && stepBtn.dataset.stepDeal) {
      state.selectedDealId = stepBtn.dataset.stepDeal
      state.l2Mode = 'none'
      state.copiedNote = null
      state.showBattleCard = false
      state.dealAskDraft = ''
      render()
      return
    }

    const stageBtn = target.closest<HTMLElement>('[data-stage]')
    if (stageBtn) {
      state.stageFilter = (stageBtn.dataset.stage as AppState['stageFilter']) || 'all'
      render()
      return
    }

    if (target.closest('[data-toggle-past]')) {
      state.pastExpanded = !state.pastExpanded
      render()
      return
    }

    const openDealBtn = target.closest<HTMLElement>('[data-open-deal]')
    if (openDealBtn) {
      state.selectedDealId = openDealBtn.dataset.openDeal ?? null
      state.l2Mode = 'none'
      state.copiedNote = null
      state.showBattleCard = false
      state.dealAskDraft = ''
      render()
      return
    }

    if (target.closest('[data-close-drawer]') || target.dataset.closeDrawerBg === '1') {
      state.selectedDealId = null
      state.l2Mode = 'none'
      state.copiedNote = null
      state.showBattleCard = false
      render()
      return
    }

    const l2Btn = target.closest<HTMLElement>('[data-enter-l2]')
    if (l2Btn) {
      state.l2Mode = (l2Btn.dataset.enterL2 as L2Mode) || 'none'
      state.copiedNote = null
      render()
      return
    }

    const evBtn = target.closest<HTMLElement>('[data-toggle-ev]')
    if (evBtn) {
      const id = evBtn.dataset.toggleEv!
      if (state.expandedEvidenceIds.has(id)) state.expandedEvidenceIds.delete(id)
      else state.expandedEvidenceIds.add(id)
      render()
      return
    }

    const askChip = target.closest<HTMLElement>('[data-deal-ask-chip]')
    if (askChip && state.selectedDealId) {
      const deal = getActiveDeals().find((d) => d.id === state.selectedDealId)
      if (deal) {
        const prev = state.dealReplies[deal.id] ?? []
        const nextReply = answerDealQuestion(deal, askChip.dataset.dealAskChip ?? '', state.rules)
        state.dealReplies[deal.id] = [...prev.slice(-2), nextReply]
        render()
      }
      return
    }

    const replyActionBtn = target.closest<HTMLElement>('[data-reply-action]')
    if (replyActionBtn && state.selectedDealId) {
      const deal = getActiveDeals().find((d) => d.id === state.selectedDealId)
      const list = state.dealReplies[state.selectedDealId] ?? []
      const idx = Number(replyActionBtn.dataset.replyAction ?? list.length - 1)
      const reply = list[idx] ?? list.at(-1)
      if (deal && reply?.actionMode) {
        if (reply.actionPatch && deal.quoteInput) {
          const cur = getSandboxDraft(deal)
          state.sandboxDrafts[deal.id] = { ...cur, ...reply.actionPatch }
        }
        state.l2Mode = reply.actionMode
        render()
      }
      return
    }

    const gateBtn = target.closest<HTMLElement>('[data-gate-deal]')
    if (gateBtn) {
      const did = gateBtn.dataset.gateDeal!
      const idx = gateBtn.dataset.gateIdx!
      const val = (gateBtn.dataset.gateVal as GateDecision) || 'pending'
      state.gateState[did] = { ...(state.gateState[did] ?? {}), [idx]: val }
      render()
      return
    }

    const presetBtn = target.closest<HTMLElement>('[data-sb-preset]')
    if (presetBtn && state.selectedDealId) {
      const deal = getActiveDeals().find((d) => d.id === state.selectedDealId)
      if (deal?.quoteInput) {
        const mode = presetBtn.dataset.sbPreset
        const baseDraft: SandboxDraft = {
          quoteWanInt: Math.round(deal.quoteInput.quoteAmountCents / 1_000_000),
          personDaysInt: Math.round(deal.quoteInput.personDaysHundredths / 100),
          warrantyYears: deal.quoteInput.warrantyYears,
          fundingDays: deal.quoteInput.fundingDays,
          advancePct: Math.round(deal.quoteInput.advanceRatioBps / 100),
        }
        if (mode === 'base') {
          state.sandboxDrafts[deal.id] = baseDraft
        } else if (mode === 'advance35') {
          state.sandboxDrafts[deal.id] = { ...baseDraft, advancePct: 35, fundingDays: 90 }
        } else if (mode === 'sweet') {
          const safeTermsInput: QuoteCalcInput = {
            ...deal.quoteInput,
            advanceRatioBps: Math.max(3000, state.rules.minAdvanceRatioBps),
            fundingDays: Math.min(90, state.rules.fundingDaysAlert),
            warrantyYears: Math.min(2, state.rules.maxStandardWarrantyYears),
          }
          const ev = evaluateSingleQuote(safeTermsInput, state.rules)
          const targetWan =
            ev.target.priceCents !== null
              ? Math.ceil(Number(ev.target.priceCents) / 1_000_000)
              : baseDraft.quoteWanInt
          state.sandboxDrafts[deal.id] = {
            ...baseDraft,
            quoteWanInt: targetWan,
            advancePct: Math.round(safeTermsInput.advanceRatioBps / 100),
            fundingDays: safeTermsInput.fundingDays,
            warrantyYears: safeTermsInput.warrantyYears,
          }
        } else if (mode === 'cut6') {
          state.sandboxDrafts[deal.id] = { ...baseDraft, quoteWanInt: Math.round((baseDraft.quoteWanInt * 94) / 100) }
        }
        render()
      }
      return
    }

    const copyBtn = target.closest<HTMLElement>('[data-copy-note]')
    if (copyBtn) {
      const note = copyBtn.dataset.copyNote ?? ''
      state.copiedNote = note
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(note).catch(() => {})
      }
      showToast('已生成只读补材料便签（不自动发送）')
      return
    }

    const day0Sample = target.closest<HTMLElement>('[data-day0-sample]')
    if (day0Sample) {
      const text = day0Sample.dataset.day0Sample ?? ''
      const created = createQuickTriagedDeal(text)
      state.customDeals = [created, ...state.customDeals]
      state.scene = 'fresh'
      state.selectedDealId = created.id
      state.l2Mode = 'none'
      showToast('已立出你的第 1 单，先看简明判断')
      return
    }

    const quickSample = target.closest<HTMLElement>('[data-quick-sample]')
    if (quickSample) {
      const text = quickSample.dataset.quickSample ?? ''
      const created = createQuickTriagedDeal(text)
      state.customDeals = [created, ...state.customDeals]
      state.selectedDealId = created.id
      state.l2Mode = 'none'
      showToast('已记入盘子并打开简明初判')
      return
    }

    if (target.closest('[data-open-settings]')) {
      state.showSettings = true
      render()
      return
    }

    if (target.closest('[data-close-modal]') || target.dataset.closeModalBg === '1') {
      state.showSettings = false
      render()
      return
    }
  })

  root.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement | null
    if (!target) return

    if (target.dataset.searchInput === '1') {
      state.searchQuery = target.value
      render()
      const next = root.querySelector<HTMLInputElement>('[data-search-input="1"]')
      if (next) {
        next.focus()
        next.setSelectionRange(next.value.length, next.value.length)
      }
      return
    }

    if (target.dataset.day0Input === '1') {
      state.day0Draft = target.value
      return
    }

    if (target.dataset.quickInput === '1') {
      state.quickDraft = target.value
      return
    }

    if (target.dataset.dealAskInput === '1') {
      state.dealAskDraft = target.value
      return
    }

    if (target.dataset.sbField && state.selectedDealId) {
      const deal = getActiveDeals().find((d) => d.id === state.selectedDealId)
      if (!deal?.quoteInput) return
      const draft = getSandboxDraft(deal)
      const val = Number(target.value)
      if (Number.isFinite(val)) {
        const field = target.dataset.sbField as keyof SandboxDraft
        draft[field] = Math.round(val)
        render()
      }
      return
    }

    if (target.dataset.ruleField) {
      const val = Number(target.value)
      if (!Number.isFinite(val) || val < 0) return
      if (target.dataset.ruleField === 'floorPct') {
        state.rules = { ...state.rules, floorMarginBps: Math.min(60, Math.round(val)) * 100 }
      } else if (target.dataset.ruleField === 'targetPct') {
        state.rules = { ...state.rules, targetMarginBps: Math.min(70, Math.round(val)) * 100 }
      } else if (target.dataset.ruleField === 'fundingDaysAlert') {
        state.rules = { ...state.rules, fundingDaysAlert: Math.max(15, Math.min(365, Math.round(val))) }
      }
      render()
    }
  })

  root.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement | null
    if (!target) return

    if (target.dataset.qualifyDeal && target.dataset.qualifyItem) {
      const did = target.dataset.qualifyDeal
      const iid = target.dataset.qualifyItem
      state.qualifyState[did] = { ...(state.qualifyState[did] ?? {}), [iid]: target.checked }
      render()
      return
    }

    if (target.dataset.toggleReminder === '1') {
      state.reminderEnabled = target.checked
      render()
      showToast(state.reminderEnabled ? '已开启每周轻提醒（仅预览）' : '已关闭周提醒')
    }
  })

  root.addEventListener('submit', (event) => {
    const form = event.target as HTMLFormElement | null
    if (!form) return
    if (form.dataset.day0Form === '1') {
      event.preventDefault()
      if (!state.day0Draft.trim()) {
        showToast('随便写两句你的纠结，或直接点下面样例试试')
        return
      }
      const created = createQuickTriagedDeal(state.day0Draft)
      state.customDeals = [created, ...state.customDeals]
      state.day0Draft = ''
      state.scene = 'fresh'
      state.selectedDealId = created.id
      state.l2Mode = 'none'
      showToast('已帮你立出你的第 1 单并生成简明判断')
      return
    }
    if (form.dataset.quickForm === '1') {
      event.preventDefault()
      if (!state.quickDraft.trim()) {
        showToast('先输入几句客户需求或报价，或点下方样例')
        return
      }
      const created = createQuickTriagedDeal(state.quickDraft)
      state.customDeals = [created, ...state.customDeals]
      state.quickDraft = ''
      state.selectedDealId = created.id
      state.l2Mode = 'none'
      showToast('已加入盘子并打开初判')
      return
    }
    if (form.dataset.dealAskForm === '1' && state.selectedDealId) {
      event.preventDefault()
      const deal = getActiveDeals().find((d) => d.id === state.selectedDealId)
      if (!deal || !state.dealAskDraft.trim()) {
        showToast('随便问一句，或者点上面的快捷问题')
        return
      }
      const prev = state.dealReplies[deal.id] ?? []
      state.dealReplies[deal.id] = [...prev.slice(-2), answerDealQuestion(deal, state.dealAskDraft, state.rules)]
      state.dealAskDraft = ''
      render()
    }
  })

  document.addEventListener('keydown', (event) => {
    const tag = (event.target as HTMLElement | null)?.tagName
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
    if (event.key === 'Escape') {
      if (state.showSettings) {
        state.showSettings = false
        render()
      } else if (state.selectedDealId) {
        state.selectedDealId = null
        state.l2Mode = 'none'
        state.showBattleCard = false
        render()
      }
      return
    }
    if (!isTyping && state.selectedDealId && !state.showSettings && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      const allDeals = getActiveDeals()
      const idx = allDeals.findIndex((d) => d.id === state.selectedDealId)
      const nextIdx = event.key === 'ArrowLeft' ? idx - 1 : idx + 1
      if (nextIdx >= 0 && nextIdx < allDeals.length) {
        state.selectedDealId = allDeals[nextIdx].id
        state.l2Mode = 'none'
        state.showBattleCard = false
        state.copiedNote = null
        render()
      }
    }
  })

  render()
}
