import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { captureSnapshot, latestSnapshotBefore, listSnapshots } from '../../packages/dsh-deals-butler/src/engine/snapshot.ts'

test('capturing a snapshot writes a local baseline, refuses to overwrite, and is not its own prior baseline', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-snapshot-'))
  const data = join(root, '生意管家')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    writeFileSync(join(data, '销售/商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-1,测试单,客户A,张三,1000000,方案报价,2026-12-30,是,是,,,',
      '',
    ].join('\n'))
    const first = await captureSnapshot(data, '2026-12-17')
    assert.equal(first.status, 'written')
    assert.equal(first.count, 1)
    // BUG-229 / DC-06: verify captureSnapshot writes ONLY under <dataDir>/快照/ (no extra files anywhere).
    const walkFiles = (dir: string, prefix = ''): string[] => {
      const out: string[] = []
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name
        if (entry.isDirectory()) out.push(...walkFiles(join(dir, entry.name), rel))
        else if (entry.isFile()) out.push(rel)
      }
      return out.sort()
    }
    assert.deepEqual(walkFiles(root), ['生意管家/快照/2026-12-17.json', '生意管家/销售/商机表.csv'])
    const raw = JSON.parse(readFileSync(join(data, '快照/2026-12-17.json'), 'utf8'))
    assert.equal(raw.capturedAt, '2026-12-17')
    assert.equal(raw.opportunities['OPP-1'].amountCents, 100000000)

    const second = await captureSnapshot(data, '2026-12-17')
    assert.equal(second.status, 'exists')
    assert.equal((await listSnapshots(data)).snapshots.length, 1)
    assert.equal((await latestSnapshotBefore(data, '2026-12-17')).snapshot, null)
    assert.equal((await latestSnapshotBefore(data, '2026-12-18')).snapshot!.file, '快照/2026-12-17.json')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
