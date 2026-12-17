import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatBps,
  formatCents,
  formatHundredths,
  medianInteger,
  mulDivCeil,
  mulDivRound,
  parseDecimalHundredths,
  parseInteger,
  parseMoneyToCents,
  parsePercentToBps,
} from '../../packages/dsh-deals-butler/src/engine/money.js'

test('parses currency, separators, negatives, and half-up rounding', () => {
  assert.deepEqual(parseMoneyToCents('¥1,200,000.00'), { ok: true, value: 120000000 })
  assert.deepEqual(parseMoneyToCents('12.345'), { ok: true, value: 1235 })
  assert.deepEqual(parseMoneyToCents('-0.005'), { ok: true, value: -1 })
  assert.equal(parseMoneyToCents('').ok, false)
  assert.equal(parseMoneyToCents('abc').ok, false)
  assert.equal(parseMoneyToCents('1.2.3').ok, false)
})

test('percent fields are basis points and integers reject fractions', () => {
  assert.deepEqual(parsePercentToBps('9%'), { ok: true, value: 900 })
  assert.deepEqual(parsePercentToBps('1.5'), { ok: true, value: 150 })
  assert.deepEqual(parseDecimalHundredths('1200.5'), { ok: true, value: 120050 })
  assert.equal(parseInteger('3.0').ok, false)
  assert.deepEqual(parseInteger('3', { min: 0, max: 5 }), { ok: true, value: 3 })
  assert.equal(parseInteger('6', { min: 0, max: 5 }).ok, false)
})

test('integer multiplication/division rounds half away from zero', () => {
  assert.equal(mulDivRound(1, 1, 2), 1)
  assert.equal(mulDivRound(3, 1, 2), 2)
  assert.equal(mulDivRound(-3, 1, 2), -2)
  assert.equal(mulDivCeil(100, 1, 3), 34)
  assert.equal(medianInteger([10, 20, 30, 40]), 25)
})

test('formatters preserve exact minute units', () => {
  assert.equal(formatCents(123456789), '¥1,234,567.89')
  assert.equal(formatCents(123456700), '¥1,234,567')
  assert.equal(formatBps(886), '8.86%')
  assert.equal(formatBps(-268), '-2.68%')
  assert.equal(formatHundredths(120000), '1,200')
  assert.equal(formatHundredths(120050), '1,200.50')
})

test('safe-integer overflow fails instead of producing a bogus number', () => {
  assert.throws(() => mulDivRound(Number.MAX_SAFE_INTEGER, 10000, 1))
})
