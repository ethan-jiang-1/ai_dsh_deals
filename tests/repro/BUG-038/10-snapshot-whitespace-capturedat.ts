// listSnapshots accepts " 2026-12-10 " because parseIsoDate trims, stores the
// raw capturedAt, then latestSnapshotBefore compares strings so the accepted
// snapshot never qualifies. Either reject it (skipped) or normalize it.
import { rmSync } from 'node:fs'
import { finish, loadRepo, tempData, writeDataFile } from '../repro-helpers.ts'

const { listSnapshots, latestSnapshotBefore } = await loadRepo('packages/dsh-deals-butler/src/engine/snapshot.ts')
const root = tempData('hunt-10-')
try {
  writeDataFile(root, '快照/2026-12-10.json', JSON.stringify({
    format: 1,
    capturedAt: ' 2026-12-30 ',
    note: 'test',
    opportunities: { 'OPP-A': { amountCents: 100, stage: '方案报价' } },
  }))
  const listed = await listSnapshots(root)
  const latest = await latestSnapshotBefore(root, '2026-12-17')
  console.log(`listed=${listed.snapshots.length} listedSkipped=${JSON.stringify(listed.skipped)} baseline=${JSON.stringify(latest.snapshot?.capturedAt ?? null)} baselineSkipped=${JSON.stringify(latest.skipped)}`)
  // The accepted date is 2026-12-30, i.e. after asOf 2026-12-17; it must not be a baseline.
  const ok = latest.snapshot === null || latest.skipped.length > 0
  finish(ok, `future snapshot capturedAt=${JSON.stringify(latest.snapshot?.capturedAt)} was accepted as the strictly-earlier baseline for asOf 2026-12-17`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
