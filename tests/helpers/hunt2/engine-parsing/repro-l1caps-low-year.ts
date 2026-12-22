/**
 * Round-2 candidate: enforceL1FetchCaps validates its asOf/date with
 * Date.UTC(y, ...), which maps years 0..99 to 1900..1999; its own round-trip
 * check then rejects those valid four-digit dates. BUG-022 fixed the same
 * Date.UTC 0..99 trap for host dates ("four-digit low years keep valid dates and
 * quarters"); dates.parseIsoDate accepts 0099-01-02. Here every L1 candidate is
 * dropped with "基准日期无效，拒绝放宽 L1 拉取窗口".
 *
 * Baseline: 5fef2c2. Repro: node runtime/hunt2/engine-parsing/repro-l1caps-low-year.ts (exit 1)
 */
import assert from 'node:assert/strict'
import { parseIsoDate } from '../../../../packages/dsh-deals-butler/src/engine/dates.ts'
import { enforceL1FetchCaps } from '../../../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'

const asOf = '0099-01-02'
assert.notEqual(parseIsoDate(asOf), null, 'dates.ts accepts the four-digit low year')
const res = enforceL1FetchCaps(
  [{ id: 'doc', oppId: 'OPP-1', date: '0099-01-01', byteLength: 10 }],
  { asOf },
)
assert.equal(res.kept.length, 1,
  `valid low-year asOf was rejected: ${JSON.stringify(res.dropped)}`)
