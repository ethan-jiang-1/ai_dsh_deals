/**
 * Repro: composite's verdict is not purely the "实锁保证口径": an unlocked
 * sub-package's profit sitting at exactly 0 vs -1 cent flips top-level
 * 能接 → 有条件接, although the locked sub-packages are identical.
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'

const quoteInput = {
  quoteAmountCents: 1_000_000, vatRateBps: 900, directCostCents: 500_000, personDaysHundredths: 0,
  dayRateCents: 0, warrantyYears: 0, warrantyRateBps: 0, avgFundedCents: 0, annualCapitalRateBps: 0,
  fundingDays: 0, surchargeRateBps: 0, advanceRatioBps: 3000, scopeDefined: true, plannedDurationDays: 10,
}
const costAtZero = 1_000_000
const mk = (cost: number): any => ({
  archetypeId: 'composite', dealId: 'COMP-UNLOCKED-FLIP', title: '未锁子包 1 分钱翻转顶层判断', customer: 'C',
  asOf: '2026-12-22', unknowns: [], evidence: [],
  composite: {
    floorMarginBps: 1200, targetMarginBps: 1800,
    subPackages: [
      { id: 'locked', label: '锁约交付', lockedByContract: true, archetypeId: 'fixed-delivery', fixedDelivery: { quoteInput } },
      { id: 'open', label: '未锁通用包', lockedByContract: false, archetypeId: 'general-fallback', generalFallback: {
        grossRevenueCents: 1_000_000, vatRateBps: 0, surchargeRateBps: 0,
        knownCosts: [{ label: '成本', amountCents: cost, verified: true }],
        knownFundingDays: 0, annualCapitalRateBps: 0, floorMarginBps: -10000, targetMarginBps: -10000,
        hasCriticalCostUnknown: false,
      } },
    ],
  },
})

const zero = evaluateDealEconomics(mk(costAtZero))
const minusOne = evaluateDealEconomics(mk(costAtZero + 1))
const zOpen = zero.composite!.subPackages.find((s) => s.id === 'open')!
const mOpen = minusOne.composite!.subPackages.find((s) => s.id === 'open')!
console.log('unlocked profit 0   -> top verdict =', zero.verdict, 'lockedMargin =', zero.composite!.lockedMarginBps, 'clauses =', zero.clauses.map((c) => `${c.key}:${c.severity}`).join(','))
console.log('unlocked profit -1  -> top verdict =', minusOne.verdict, 'lockedMargin =', minusOne.composite!.lockedMarginBps, 'hasLossLeader =', minusOne.composite!.hasLossLeader)
console.log('unlocked child profit:', zOpen.profitCents, '->', mOpen.profitCents, '(cost +1 cent)')
console.log('locked child unchanged:', zero.composite!.lockedProfitCents === minusOne.composite!.lockedProfitCents)

if (zero.verdict === '能接' && minusOne.verdict === '有条件接' && zero.composite!.lockedProfitCents === minusOne.composite!.lockedProfitCents) {
  console.error('BUG: 仅未锁子包从 0 变成 -1 分（锁约部分完全不变），composite 顶层从 能接 翻成 有条件接；判定没有按 DATA-CONTRACT:260 的「实锁保证口径」与未锁子包解耦')
  process.exit(1)
}
console.log('OK: unlocked sub-package economics does not change top verdict')
