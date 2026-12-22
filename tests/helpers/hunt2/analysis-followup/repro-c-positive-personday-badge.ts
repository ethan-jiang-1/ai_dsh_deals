// Candidate: deriveCrossBrief labels ANY flagged personDays deviation as "人天偏低",
// even when the quote's personDays is ABOVE the historical median (positive deviation).
// The homepage priority alert then says "人天偏低 +30.00%" — wrong direction.
// Run: node runtime/hunt2/analysis-followup/repro-c-positive-personday-badge.ts
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-badge-'))
try {
  const data = join(root, '生意管家')
  cpSync(join(import.meta.dirname, '../../../../deals-workspace/生意管家'), data, { recursive: true })
  const qf = join(data, '报价/报价单.csv')
  const lines = readFileSync(qf, 'utf8').split('\n')
  // Bump the first quote's 实施人天 (column 8) far above the 工程 median (1600).
  const cols = lines[1].split(',')
  cols[7] = '2600'
  lines[1] = cols.join(',')
  writeFileSync(qf, lines.join('\n'))
  const snap: any = await buildHomeSnapshot(data, { asOf: '2026-12-18' })
  const q = snap.quotes.quotes[0]
  const pd = q.historyDeviation.items.find((i: any) => i.key === 'personDays')
  console.log('quote verdict', q.verdict, 'personDays', q.inputs.personDaysHundredths, 'baseline', q.historyDeviation.baseline.personDaysHundredths, 'deviationBps', pd.deviationBps, 'flagged', pd.flagged)
  const alert = (snap.crossBrief.priorityAlerts ?? []).find((a: any) => a.id === 'quote-breach')
  console.log('alert badges', alert?.linkedBadges)
  assert.ok(pd.flagged && pd.deviationBps > 0, 'setup: positive flagged personDays deviation')
  assert.ok(!(alert?.linkedBadges ?? []).some((b: string) => /偏低/.test(b)),
    `homepage alert says "人天偏低" for a quote whose personDays is ABOVE the median: ${JSON.stringify(alert?.linkedBadges)}`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
