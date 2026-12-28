import test from 'node:test'
import assert from 'node:assert/strict'
import { CsvError, parseCsv } from '../../packages/dsh-deals-butler/src/engine/csv.ts'

test('parses headers, quoted commas, quoted newlines, escaped quotes, and row numbers', () => {
  const text = '名称,金额,备注\r\n"岚山港,一期",9000000,"含 ""二期""\n待确认"\r\n\r\n锦程,4000000,普通\r\n'
  const parsed = parseCsv(text)
  assert.deepEqual(parsed.headers, ['名称', '金额', '备注'])
  assert.equal(parsed.records.length, 2)
  assert.equal(parsed.records[0].rowNumber, 2)
  assert.equal(parsed.records[0].values[0], '岚山港,一期')
  assert.equal(parsed.records[0].values[2], '含 "二期"\n待确认')
  assert.equal(parsed.records[1].rowNumber, 4)
})

test('strips a BOM and pads short rows to the header width', () => {
  const parsed = parseCsv('\uFEFFa,b,c\n1,2\n')
  assert.deepEqual(parsed.headers, ['a', 'b', 'c'])
  assert.deepEqual(parsed.records[0].values, ['1', '2', ''])
})

test('rejects an unclosed quote', () => {
  assert.throws(() => parseCsv('a,b\n1,"oops\n'), CsvError)
})

test('empty input has no headers', () => {
  assert.deepEqual(parseCsv('\n\n'), { headers: [], records: [] })
})

test('BUG-295: rejects trailing garbage after closing quote and bare quotes inside unquoted fields', () => {
  assert.throws(() => parseCsv('商机ID,金额\nOPP-1,"100"000\n'), CsvError)
  assert.throws(() => parseCsv('商机ID,金额\nOPP-1,"1,000"extra\n'), CsvError)
  assert.throws(() => parseCsv('a,b\nfoo"bar,baz\n'), CsvError)
  // Valid RFC 4180 forms must still pass
  const valid = parseCsv('a,b\n"100""000","x"\r\n')
  assert.deepEqual(valid.records[0].values, ['100"000', 'x'])
})
