// Hunt EMQ-08: weeklyChanges computes deltaCents with plain Number subtraction.
// With a safe-integer snapshot amount and a legal safe-integer CSV amount whose
// difference exceeds Number.MAX_SAFE_INTEGER, the delta is emitted as an unsafe,
// silently rounded Number instead of null/unknown (contract: 差额超出安全整数
// 范围时应记为 null/不可用并写入 unknowns).
// Exit 1 = defect reproduced.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const overview = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/overview.ts')).href)

const dir = mkdtempSync(join(tmpdir(), 'emq-08-weekly-delta-overflow-'))
try {
  mkdirSync(join(dir, '销售'), { recursive: true })
  mkdirSync(join(dir, '快照'), { recursive: true })
  writeFileSync(join(dir, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
  // 90071992547409.91 元 == Number.MAX_SAFE_INTEGER cents.
  writeFileSync(join(dir, '销售/商机表.csv'),
    '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
    + 'O1,大额单,客户甲,90071992547409.91,线索,2026-11-01,是,是\n')
  // listSnapshots accepts any safe integer amountCents (including -2); no
  // contract rule forbids it. Exact delta = 9007199254740991 - (-2) = 9007199254740993.
  writeFileSync(join(dir, '快照/2026-12-10.json'), JSON.stringify({
    format: 1,
    capturedAt: '2026-12-10',
    opportunities: { O1: { amountCents: -2, stage: '线索' } },
  }))

  const result = await overview.runOverview(dir, { asOf: '2026-12-17' })
  const change = (result.weekOverWeek?.changes ?? []).find((c: any) => c.field === '金额')
  const exact = 9007199254740991n - -2n
  const unsafe = change !== undefined && !Number.isSafeInteger(change.deltaCents)
  const imprecise = change !== undefined && BigInt(change.deltaCents) !== exact
  console.log(JSON.stringify({
    change: change ? { fromCents: change.fromCents, toCents: change.toCents, deltaCents: change.deltaCents, deltaIsSafeInteger: Number.isSafeInteger(change.deltaCents) } : null,
    exactDelta: exact.toString(),
    deltaMatchesExactBigInt: change ? BigInt(change.deltaCents) === exact : null,
    unknownDelta: (result.unknowns ?? []).filter((u: any) => /周环比|差额|溢出/.test(String(u.item ?? '') + String(u.reason ?? ''))),
  }, null, 2))
  if (unsafe || imprecise) {
    console.log('DEFECT EMQ-08: weeklyChanges returns a non-safe (and, for -2, rounded) deltaCents with no unknown instead of declaring the difference unavailable.')
    process.exit(1)
  }
  console.log('no defect')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
