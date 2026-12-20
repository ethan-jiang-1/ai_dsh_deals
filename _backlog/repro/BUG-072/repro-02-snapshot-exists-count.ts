/**
 * Candidate 02 (P2) — deals_snapshot's "exists" answer is derived from the
 * CURRENT opportunity table, not from the existing snapshot file, and it never
 * validates the file it refuses to overwrite. The model-visible text says
 * "本日已有 N 单记录" even when the file has a different count or is corrupt,
 * so the model can report a baseline that is not actually readable.
 *
 * Root cause:
 *   packages/dsh-deals-butler/src/engine/snapshot.ts:219-221
 *     EEXIST -> { status:'exists', count: Object.keys(entries).length, ... }  (entries = current table)
 *   packages/dsh-deals-butler/src/tools/render.ts:223-225 ("本日已有 ${value.count} 单记录")
 * Contract:
 *   docs/design/DATA-CONTRACT.md#周快照--周快照yyyy-mm-ddjson ("同一天已有文件时不覆盖")
 *   docs/design/EVIDENCE.md ("工具结果是模型可见的文本，包含数字…")
 *
 * Exit 1 == reproduced.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { registerTools } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/tools/tooling.ts'
import { listSnapshots } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/engine/snapshot.ts'
import { DEMO, REPO } from './lib.ts'

const root = mkdtempSync(join(REPO, 'runtime/hunt/tools-host-evidence/ws-snap-exists-'))
const workspace = join(root, 'ws')
const data = join(workspace, '生意管家')
let failures = 0
try {
  mkdirSync(workspace, { recursive: true })
  cpSync(DEMO, data, { recursive: true })
  const tools = new Map<string, any>()
  registerTools({
    tools: { register(t: any) { tools.set(t.name, t); return () => {} }, guard() { return () => {} } },
    workingDirectory: { async ensure() { return workspace }, get() { return workspace } },
  }, {})
  const snap = tools.get('deals_snapshot')
  const args = { dataDir: '生意管家', asOf: '2026-12-17' }

  // Valid same-day snapshot containing exactly ONE opportunity.
  mkdirSync(join(data, '快照'), { recursive: true })
  const file = join(data, '快照/2026-12-17.json')
  writeFileSync(file, JSON.stringify({ format: 1, capturedAt: '2026-12-17', note: 'x', opportunities: { 'OPP-ONE': { amountCents: 100, stage: '线索' } } }))
  const exists = await snap.execute(args, { agent: {} })
  const text = snap.output.render(args, exists)[0].text
  console.log('valid existing file entries = 1; returned count =', exists.count)
  console.log('MODEL TEXT:', text)
  if (exists.count !== 1) {
    failures++
    console.log('  FAIL: count is the current 商机表 row count (7), not the 1 entry in the existing file')
  }
  if (!text.includes('1 单记录')) {
    failures++
    console.log('  FAIL: "本日已有 N 单记录" is a false statement about the baseline')
  }

  // Corrupt same-day file: refused overwrite is reported as a healthy existing snapshot.
  writeFileSync(file, '{broken')
  const broken = await snap.execute(args, { agent: {} })
  const brokenText = snap.output.render(args, broken)[0].text
  console.log('\ncorrupt same-day file:', JSON.stringify({ status: broken.status, count: broken.count }))
  console.log('MODEL TEXT:', brokenText)
  const list = await listSnapshots(data)
  console.log('listSnapshots skipped:', JSON.stringify(list.skipped))
  if (broken.status === 'exists' && brokenText.includes('单记录') && list.skipped.some((s: any) => s.file === '快照/2026-12-17.json')) {
    failures++
    console.log('  FAIL: a corrupt snapshot is reported as "already has N records"; no warning that it is unusable')
  }
  console.log('\nfile on disk is unchanged:', readFileSync(file, 'utf8'))
} finally {
  rmSync(root, { recursive: true, force: true })
}

if (failures > 0) {
  console.error('\nREPRO: deals_snapshot exists branch lies about the existing snapshot contents.')
  process.exitCode = 1
} else {
  console.log('\nOK: exists branch reports the existing file truthfully.')
}
