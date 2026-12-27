import test from 'node:test'
import assert from 'node:assert/strict'
import { formatMoney } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import {
  evaluateArchetypeDetailCycle,
  evaluatePartialTableOracle,
  evaluatePaymentRowsMatch,
  evaluateProfitBridgeConservation,
  parseDisplayedMoneyToCents,
} from '../../probes/e2e/oracles.ts'

test('payment table oracle fails when row counts match but a due amount differs from backend', () => {
  const payments = [
    { dueDate: '2026-11-30', dueCents: 120_000_00, receivedCents: 120_000_00, outstandingCents: 0 },
    { dueDate: '2026-12-15', dueCents: 80_000_00, receivedCents: 10_000_00, outstandingCents: 70_000_00 },
  ]
  const matching = payments.map((row) => ({
    dueDateText: row.dueDate,
    dueText: formatMoney(row.dueCents),
    receivedText: formatMoney(row.receivedCents),
    outstandingText: formatMoney(row.outstandingCents),
  }))
  assert.equal(evaluatePaymentRowsMatch(matching, payments, formatMoney).ok, true)

  const drifted = matching.map((row, index) => (
    index === 1 ? { ...row, dueText: formatMoney(80_000_00 + 1) } : row
  ))
  const mismatch = evaluatePaymentRowsMatch(drifted, payments, formatMoney)
  assert.equal(mismatch.ok, false)
  assert.match(mismatch.summary, /due/)
})

test('profit-bridge oracle fails when five rows exist but revenue minus costs does not equal net', () => {
  const conserved = evaluateProfitBridgeConservation([
    { label: '收入', amountText: '¥1,000,000' },
    { label: '− 直接成本', amountText: '¥400,000' },
    { label: '− 人力', amountText: '¥200,000' },
    { label: '− 其他', amountText: '¥100,000' },
    { label: '= 真实毛利', amountText: '¥300,000 (8.86%)' },
  ])
  assert.equal(conserved.ok, true)

  const broken = evaluateProfitBridgeConservation([
    { label: '收入', amountText: '¥1,000,000' },
    { label: '− 直接成本', amountText: '¥400,000' },
    { label: '− 人力', amountText: '¥200,000' },
    { label: '− 其他', amountText: '¥100,000' },
    { label: '= 真实毛利', amountText: '¥299,000 (8.86%)' },
  ])
  assert.equal(broken.ok, false)
  assert.match(broken.summary, /conserv/)
})

test('profit-bridge oracle accepts wan-formatted desk amounts and still fails a drifted net', () => {
  const conserved = evaluateProfitBridgeConservation([
    { label: '收入', amountText: '100 万' },
    { label: '− 直接成本', amountText: '40 万' },
    { label: '− 人力', amountText: '20 万' },
    { label: '− 其他', amountText: '10 万' },
    { label: '= 真实毛利', amountText: '30 万 (8.86%)' },
  ])
  assert.equal(conserved.ok, true)

  const broken = evaluateProfitBridgeConservation([
    { label: '收入', amountText: '100 万' },
    { label: '− 直接成本', amountText: '40 万' },
    { label: '− 人力', amountText: '20 万' },
    { label: '− 其他', amountText: '10 万' },
    { label: '= 真实毛利', amountText: '20 万 (8.86%)' },
  ])
  assert.equal(broken.ok, false)
  assert.match(broken.summary, /conserv/)
})

test('partial-table oracle fails when missing cash is rendered as ¥0 instead of the missing-table label', () => {
  const contractsOnly = evaluatePartialTableOracle({
    fixtureId: 'v8-contracts-only',
    snapshotOk: true,
    tableAvailability: {
      targets: false,
      opportunities: false,
      contracts: true,
      receivables: false,
      quotes: false,
      history: false,
    },
    cashSummary: {
      receivedCents: null,
      scheduledOutstandingCents: null,
      overdueCents: null,
      unscheduledCents: null,
      negotiatingTotalCents: null,
      exploringTotalCents: null,
      activeContractTotalCents: 500_000_000,
    },
    walletText: '暂未接入 暂未接入 暂未接入',
    missingLabel: '暂未接入',
  })
  assert.equal(contractsOnly.ok, true)

  const fakeZero = evaluatePartialTableOracle({
    fixtureId: 'v8-contracts-only',
    snapshotOk: true,
    tableAvailability: {
      targets: false,
      opportunities: false,
      contracts: true,
      receivables: false,
      quotes: false,
      history: false,
    },
    cashSummary: {
      receivedCents: 0,
      scheduledOutstandingCents: 0,
      overdueCents: 0,
      unscheduledCents: 0,
      negotiatingTotalCents: 0,
      exploringTotalCents: 0,
      activeContractTotalCents: 500_000_000,
    },
    walletText: '¥0 ¥0 ¥0',
    missingLabel: '暂未接入',
  })
  assert.equal(fakeZero.ok, false)
})

test('archetype detail cycle fails when a card click succeeds but the detail panel never renders', () => {
  const ids = ['fixed-delivery', 'trade-epc', 'recurring-saas', 'time-material', 'milestone-mfg', 'composite', 'general-fallback']
  const rendered = ids.map((id) => ({ id, clicked: true, detailReady: true, detailText: `${id} thresholds` }))
  assert.equal(evaluateArchetypeDetailCycle(rendered, ids).ok, true)

  const missingDetail = rendered.map((visit, index) => (
    index === 3 ? { ...visit, detailReady: false, detailText: '' } : visit
  ))
  const failed = evaluateArchetypeDetailCycle(missingDetail, ids)
  assert.equal(failed.ok, false)
  assert.match(failed.summary, /time-material/)
})

test('displayed money parser reads exact yuan, wan, and compact wallet amounts', () => {
  assert.deepEqual(parseDisplayedMoneyToCents('¥1,234.56'), { cents: 123_456, slackCents: 0 })
  assert.deepEqual(parseDisplayedMoneyToCents('12.34 万'), { cents: 12_340_000, slackCents: 5_000 })
  assert.deepEqual(parseDisplayedMoneyToCents('¥1200万'), { cents: 1_200_000_000, slackCents: 50_000 })
  assert.equal(parseDisplayedMoneyToCents('暂未接入'), null)
})
