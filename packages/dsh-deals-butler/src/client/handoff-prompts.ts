/**
 * Single bilingual session handoff prompt builder (L1 fix for
 * `en-chrome-hardcoded-zh-leak`, BUG-456).
 *
 * Browser-safe: zero `node:*` imports, zero top-level `react` imports, zero `any`.
 * Centralizes every "send to session / insert draft / compare latest ledger"
 * prompt across Dossier, SessionDesk, QuoteSandbox, and DriftBanner so EN mode
 * emits zero hardcoded Chinese chrome (only preserving raw data entity names).
 */

export type HandoffTranslateFn = (key: string) => string

export function isEnglishTranslator(t: HandoffTranslateFn | undefined): boolean {
  if (typeof t !== 'function') return false
  return t('readonly') === 'Read-only'
}

export function buildQuoteDeskPrompt(
  t: HandoffTranslateFn | undefined,
  params: {
    readonly subject: string
    readonly quoteId: string
    readonly trueMarginText: string
    readonly verdictText: string
  },
): string {
  if (isEnglishTranslator(t)) {
    return `${params.subject} (${params.quoteId}) decision review: true margin ${params.trueMarginText} (${params.verdictText}). Please prioritize negotiation terms with verified source evidence (read-only).`
  }
  return `${params.subject}（${params.quoteId}）决策研判：真实毛利 ${params.trueMarginText}（${params.verdictText}），请按只读口径给出谈判优先级与原文依据。`
}

export function buildDealRiskHandoffPrompt(
  t: HandoffTranslateFn | undefined,
  params: {
    readonly name: string
    readonly opportunityId: string
    readonly confirmedRiskCount: number
  },
): string {
  if (isEnglishTranslator(t)) {
    return `${params.name} (${params.opportunityId}) risk review: please check ${params.confirmedRiskCount} confirmed risk(s) against verified source evidence (read-only).`
  }
  return `${params.name}（${params.opportunityId}）风险复核：请按只读口径核查 ${params.confirmedRiskCount} 项已发现风险与原文依据。`
}

export function buildCollectionFollowupPrompt(
  t: HandoffTranslateFn | undefined,
  params: {
    readonly customer: string
    readonly contractId: string
    readonly dueText?: string
    readonly receivedText?: string
    readonly outstandingText: string
    readonly overdueDaysLabel: string | number
  },
): string {
  if (isEnglishTranslator(t)) {
    const amounts = params.dueText !== undefined && params.receivedText !== undefined
      ? `due ${params.dueText}, received ${params.receivedText}, outstanding ${params.outstandingText}`
      : `outstanding ${params.outstandingText}`
    return `${params.customer} (${params.contractId}) collection follow-up: ${amounts} (${params.overdueDaysLabel} days overdue). Please verify contract terms and recent communication evidence (read-only).`
  }
  const amounts = params.dueText !== undefined && params.receivedText !== undefined
    ? `应回 ${params.dueText}、已回 ${params.receivedText}、未回 ${params.outstandingText}`
    : `未回 ${params.outstandingText}`
  return `${params.customer}（${params.contractId}）回款跟进：${amounts}（逾期 ${params.overdueDaysLabel} 天），请按只读口径核对合同约定与近期沟通证据。`
}

export interface SandboxDraftChange {
  readonly kind: 'amount' | 'personDays' | 'advance' | 'warranty' | 'funding'
  readonly from: string
  readonly to: string
}

export function buildSandboxDraftPrompt(
  t: HandoffTranslateFn | undefined,
  params: {
    readonly title: string
    readonly quoteAmountText: string
    readonly personDaysText: string
    readonly advanceText: string
    readonly warrantyYears: number
    readonly fundingDays: number
    readonly trueMarginText: string
    readonly verdictText: string
    readonly changes: readonly SandboxDraftChange[]
  },
): string {
  const en = isEnglishTranslator(t)
  const formatChange = (c: SandboxDraftChange): string => {
    if (en) {
      if (c.kind === 'amount') return `Price incl. tax ${c.from} -> ${c.to}`
      if (c.kind === 'personDays') return `Effort ${c.from} -> ${c.to}`
      if (c.kind === 'advance') return `Advance ${c.from} -> ${c.to}`
      if (c.kind === 'warranty') return `Warranty ${c.from}y -> ${c.to}y`
      return `Funding ${c.from}d -> ${c.to}d`
    }
    if (c.kind === 'amount') return `含税价 ${c.from} → ${c.to}`
    if (c.kind === 'personDays') return `人天 ${c.from} → ${c.to}`
    if (c.kind === 'advance') return `首付 ${c.from} → ${c.to}`
    if (c.kind === 'warranty') return `质保 ${c.from} 年 → ${c.to} 年`
    return `垫资 ${c.from} 天 → ${c.to} 天`
  }

  if (en) {
    return [
      `${params.title} simulation result (read-only sandbox; original quote unchanged):`,
      `- Simulated price incl. tax: ${params.quoteAmountText}, effort ${params.personDaysText} person-days, advance ${params.advanceText}, warranty ${params.warrantyYears}y, funding ${params.fundingDays}d`,
      ...(params.changes.length > 0 ? [`- Changes from original quote: ${params.changes.map(formatChange).join(', ')}`] : []),
      `- True margin: ${params.trueMarginText} (${params.verdictText}). Please suggest negotiation advice with source evidence.`,
    ].join('\n')
  }
  return [
    `${params.title} 试算结果（只读模拟，未改原报价）：`,
    `- 推演含税价：${params.quoteAmountText}，人天 ${params.personDaysText}，首付 ${params.advanceText}，质保 ${params.warrantyYears} 年，垫资 ${params.fundingDays} 天`,
    ...(params.changes.length > 0 ? [`- 较原报价调整：${params.changes.map(formatChange).join('，')}`] : []),
    `- 真实毛利：${params.trueMarginText}（${params.verdictText}），请给出谈判建议与原文依据。`,
  ].join('\n')
}

export function buildDriftFollowupPrompt(
  t: HandoffTranslateFn | undefined,
  params: {
    readonly anchorLabel: string
    readonly sameDay: boolean
    readonly lastAsOf: string
    readonly liveAsOf: string
  },
): string {
  if (isEnglishTranslator(t)) {
    return params.sameDay
      ? `${params.anchorLabel} (ledger file updated on ${params.liveAsOf}): please recalculate from the latest ledger files and compare changes against the prior conclusion (keep historical messages immutable).`
      : `${params.anchorLabel} (new as-of date ${params.liveAsOf}): please recalculate from the latest ledger and compare changes against the prior ${params.lastAsOf} conclusion (keep historical messages immutable).`
  }
  return params.sameDay
    ? `${params.anchorLabel}（${params.liveAsOf} 底表文件已更新）：请按最新账本文件复算并对比与原结论的变化（保持历史消息不变）。`
    : `${params.anchorLabel}（新口径 ${params.liveAsOf}）：请按最新账本复算并对比与原 ${params.lastAsOf} 结论的变化（保持历史消息不变）。`
}

export function buildWeeklyCheckinPrompt(t: HandoffTranslateFn | undefined): string {
  if (isEnglishTranslator(t)) {
    return '/deals-weekly Run the weekly read-only review: call deals_scan first, then summarize the three questions and items awaiting decision.'
  }
  return '/deals-weekly 请按本周只读巡检口径，先调用 deals_scan，再给三问摘要和待拍板事项。'
}

export function buildQuickQuoteCheckPrompt(t: HandoffTranslateFn | undefined): string {
  if (isEnglishTranslator(t)) {
    return 'Please review the most urgent below-floor quote (read-only): check true margin, floor price, and must-negotiate terms.'
  }
  return '请按只读口径核查当前最急破底线报价的真实毛利、底线价与必谈条款。'
}

export function formatAnchorMention(
  t: HandoffTranslateFn | undefined,
  shortLabel: string,
  id: string,
): string {
  return isEnglishTranslator(t) ? `@${shortLabel} (${id}) ` : `@${shortLabel}（${id}） `
}

export type ConnectorHandoffTarget = 'finance' | 'sales' | 'comms'

export function buildConnectorHandoffMessage(
  t: HandoffTranslateFn | undefined,
  target: ConnectorHandoffTarget,
): string {
  if (isEnglishTranslator(t)) {
    const label = target === 'finance'
      ? 'Accounting & Collections system'
      : (target === 'sales' ? 'Sales Pipeline system' : 'Corporate Email & Meeting Notes')
    const sampleUrl = target === 'finance'
      ? 'https://erp.company.example/mcp'
      : (target === 'sales' ? 'https://crm.company.example/mcp' : 'https://mail-ro.company.example/mcp')
    return [
      `Hi, could you enable a READ-ONLY data source for our "${label}" (standard read-only MCP endpoint or Data Connector) so Minke can read figures without writing back?`,
      '',
      'Three safety requirements:',
      '1. Query/read permissions only — disable all create, edit, delete, approval, messaging, and external share/export permissions.',
      '2. Never send plaintext passwords or secrets in chat; prefer browser sign-in or a local credential variable name.',
      `3. Once ready, share the read-only endpoint URL (e.g. ${sampleUrl}) so I can preview 3 sample rows and verify amount units in Data Assistant.`,
    ].join('\n')
  }
  const label = target === 'finance'
    ? '财务回款系统'
    : (target === 'sales' ? '销售跟进系统' : '企业邮箱与纪要系统')
  const sampleUrl = target === 'finance'
    ? 'https://erp.company.example/mcp'
    : (target === 'sales' ? 'https://crm.company.example/mcp' : 'https://mail-ro.company.example/mcp')
  return [
    `麻烦帮我把公司外面的「${label}」给生意管家开一个【只读】数据通道（支持标准 MCP 只读接口或 Data Connector），只用来查账和看进度，绝不改写原系统。`,
    '',
    '三个安全要求：',
    '1. 只开查询/读取权限，关闭全部修改、删除、审批、发消息与外发导出权限；',
    '2. 不要把明文密码发微信，优先开启企业浏览器授权登录，或单独配本机只读口令变量；',
    `3. 开好后把只读接口地址（如 ${sampleUrl}）发我，我在「数据助手 → 公司业务系统」里试拉 3 条样本核对金额单位就行。`,
  ].join('\n')
}

export function buildHeroQuotePrompt(
  t: HandoffTranslateFn | undefined,
  params: { readonly shortName: string; readonly quoteId: string; readonly marginText: string },
): string {
  if (isEnglishTranslator(t)) {
    return `${params.shortName} (${params.quoteId}) true margin ${params.marginText}: please review cost structure, floor price, and must-negotiate terms with verified source evidence (read-only).`
  }
  return `${params.shortName}（${params.quoteId}）真实毛利 ${params.marginText}：请按只读口径核查成本结构、底线价与必谈条款，并附原文依据。`
}

export function buildHeroDealPrompt(
  t: HandoffTranslateFn | undefined,
  params: { readonly name: string; readonly opportunityId: string },
): string {
  if (isEnglishTranslator(t)) {
    return `${params.name} (${params.opportunityId}) risk review: please check deal health and verified source evidence, and list the top questions to verify this week (read-only).`
  }
  return `${params.name}（${params.opportunityId}）风险复核：请按只读口径核查健康度与原文证据，列出本周最该核实的问题。`
}

export function buildHeroOverduePrompt(
  t: HandoffTranslateFn | undefined,
  params: { readonly shortName: string; readonly contractId: string; readonly outstandingLabel: string },
): string {
  if (isEnglishTranslator(t)) {
    return `${params.shortName} (${params.contractId}) overdue collection ${params.outstandingLabel}: please verify the payment schedule and recent communication evidence (read-only).`
  }
  return `${params.shortName}（${params.contractId}）逾期回款 ${params.outstandingLabel}：请按只读口径核对合同回款计划与近期沟通证据。`
}
