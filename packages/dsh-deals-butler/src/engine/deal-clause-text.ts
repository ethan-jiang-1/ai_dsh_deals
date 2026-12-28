/**
 * Pure, browser-safe deal clause text formatters shared between `engine/workflow/`
 * and `tools/render.ts` so `engine/` never imports from `tools/`.
 * Zero `node:*` imports, zero external packages, zero explicit `any`.
 */
import { formatBps, formatCents } from './money.ts'

function optionalMoney(cents: unknown): string {
  return typeof cents === 'number' && Number.isFinite(cents) ? formatCents(cents) : '—'
}

function optionalPct(bps: unknown): string {
  return typeof bps === 'number' && Number.isFinite(bps) ? formatBps(bps) : '—'
}

function optionalScalar(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—'
  if (typeof value === 'string' && value.trim() !== '') return value
  return '—'
}

export function formatDealClauseZh(clause: { key: string; params?: Readonly<Record<string, string | number>> }): string {
  const p = clause.params ?? {}
  if (p.customOverride === 1 && typeof p.label === 'string' && p.label.trim() !== '') {
    return typeof p.demand === 'string' && p.demand.trim() !== ''
      ? `${p.label.trim()}（${p.demand.trim()}）`
      : p.label.trim()
  }
  if (clause.key.startsWith('fixed.') && typeof p.label === 'string' && typeof p.demand === 'string') {
    return `${p.label}（${p.demand}）`
  }
  switch (clause.key) {
    case 'trade.lockRebate':
      return `厂商返点书面锁约（当前返点 ${optionalPct(p.rebateRateBps)} 未签书面协议，不计入底线利润）`
    case 'trade.backToBackTerms':
      return `背靠背账期条款（下游 ${optionalScalar(p.customerPayDays)} 天 vs 上游 ${optionalScalar(p.supplierPayDays)} 天，须争取供应商同步账期或压缩客户账期）`
    case 'trade.arrivalAcceptance':
      return `到货验收即回款（质保金比例 ${optionalPct(p.retentionBps)}，禁止把设备回款绑在系统终验后）`
    case 'trade.priceFloor':
      return `报价水平（需补足至目标净利率 ${optionalPct(p.targetNetMarginBps)}）`
    case 'saas.lockMultiYear':
      return `锁死不可撤销年限（合同谈 ${optionalScalar(p.contractYears)} 年但未锁约，中途解约须补足前置投入）`
    case 'saas.onboardingFee':
      return `一次性上线实施费（须覆盖前置实施与获客净缺口 ${optionalMoney(p.minFeeCents)}）`
    case 'saas.annualPrepay':
      return '按年预付条款（改为年付以消除首年现金垫资）'
    case 'saas.discountCap':
      return `折扣上限与续费调价权（当前折让 ${optionalPct(p.discountBps)}，续费不得延续首年特价）`
    case 'tm.removeFreeCap':
      return '取消免费加班与总价封顶（超额工时须按实另结，避免驻场异化为一口价）'
    case 'tm.monthlyTimesheet':
      return `月度工时单确认即结算（当前结算周期 ${optionalScalar(p.billingCycleDays)} 天，明确逾期默认确认）`
    case 'tm.handoverBuffer':
      return `替补与交接缓冲期（当前闲置损耗 ${optionalPct(p.idleRateBps)}，正常替补不扣整月人月费）`
    case 'mfg.bindMoq':
      return `刚性最低起订量约束（意向 ${optionalScalar(p.orderQty)} 件，盈亏平衡须 ≥${optionalScalar(p.breakEvenQty)} 件，砍单须补摊研发/开模费）`
    case 'mfg.bindMoqUnreachable':
      return `刚性最低起订量约束（意向 ${optionalScalar(p.orderQty)} 件，按当前单价与成本无法达到盈亏平衡，砍单须补摊研发/开模费）`
    case 'mfg.nreUpfront':
      return `开模/研发费预付分摊（当前客户承担 ${optionalPct(p.customerNreShareBps)}，开工前先收定金）`
    case 'mfg.yieldStandard':
      return `良率与验收标准（当前不良损耗 ${optionalPct(p.scrapRateBps)}，明确合格率边界）`
    case 'composite.masterSubContract':
      return '主从合同违约补差（未锁约盈利子包若中途解约，客户须一次性补齐前期亏损子包折让）'
    case 'composite.separateMilestones':
      return '子包独立验收与回款节点（严禁把硬件/阶段款绑死在全盘终验后）'
    case 'composite.slaBoundary':
      return '运维与二开边界（年运维仅含标准巡检与故障响应，新增需求另计）'
    case 'general.fundingCap':
      return '垫付绝对上限（所有代垫款设硬封顶，超出部分由客户预充）'
    case 'general.reconciliationBasis':
      return '唯一书面结算口径（明确可核对的结算依据与每月书面确认日）'
    case 'general.stopLossExit':
      return '止损退出条款（连续不达保底或亏损超限时有权单方终止并结清垫款）'
    default:
      if (typeof p.label === 'string' && p.label.trim() !== '') {
        return typeof p.demand === 'string' && p.demand.trim() !== ''
          ? `${p.label.trim()}（${p.demand.trim()}）`
          : p.label.trim()
      }
      return clause.key
  }
}

export function buildDealMustNegotiateText(clauses: readonly { key: string; params?: Readonly<Record<string, string | number>> }[]): string {
  if (!Array.isArray(clauses) || clauses.length === 0) {
    return '必须谈的条款：当前未触发强制底线项，仍建议签约前逐项复核原始条款。'
  }
  return `必须谈的条款：${clauses.map((c) => formatDealClauseZh(c)).join('；')}。`
}
