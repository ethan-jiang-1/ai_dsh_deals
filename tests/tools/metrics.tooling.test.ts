import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { summarizeRecords } from '../../tools/governance/metrics.ts'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
const SAMPLE = [
  {
    id: 'W-2026-12-17-01',
    subject: '2026-12-17 周检 · 岚山港',
    judgment: '竞品渗透风险',
    confidence: '已证实',
    evidence: ['原始资料/2026-11-25-岚山港-竞品邮件.md 第 1 段'],
    feedback: '采纳',
    actualResult: '已向客户确认竞品方案差异',
    recordedAt: '2026-12-18',
    recordedBy: '老板',
  },
  {
    id: 'W-2026-12-17-02',
    subject: '2026-12-17 周检 · 江北机场',
    judgment: 'Pipeline 虚高',
    confidence: '推断',
    evidence: ['快照/2026-12-10.json opportunities.OPP-1101'],
    feedback: '未采纳',
    actualResult: '',
    recordedAt: '2026-12-18',
    recordedBy: '老板',
  },
  {
    id: 'W-2026-12-17-03',
    subject: '2026-12-17 周检 · 报价',
    judgment: '报价不能接',
    confidence: '推断',
    evidence: ['报价/报价单.csv 第 2 行'],
    feedback: '未反馈',
    actualResult: '待补',
    recordedAt: '2026-12-18',
    recordedBy: '老板',
  },
]

test('manual acceptance records summarize adoption, confidence, and pending actual results', () => {
  const summary = summarizeRecords(SAMPLE)
  assert.equal(summary.total, 3)
  assert.equal(summary.valid, 3)
  assert.equal(summary.invalid.length, 0)
  assert.deepEqual(summary.feedback, { 采纳: 1, 未采纳: 1, 未反馈: 1 })
  assert.equal(summary.adoptionRateBps, 5000)
  assert.deepEqual(summary.confidence, { 已证实: 1, 推断: 2, 缺失: 0 })
  assert.equal(summary.actualResult.present, 1)
  assert.equal(summary.actualResult.missing, 2)
  assert.equal(summary.evidenceRefs, 3)
})

test('invalid manual records are reported instead of being silently counted', () => {
  const summary = summarizeRecords([
    { ...SAMPLE[0], id: '', feedback: '采纳', evidence: [] },
    { ...SAMPLE[1], confidence: '也许', feedback: '点了赞' },
    { ...SAMPLE[2], actualResult: undefined, recordedAt: 'not-a-date' },
  ])
  assert.equal(summary.valid, 0)
  assert.equal(summary.invalid.length, 3)
  assert.match(summary.invalid[0].reasons.join(' '), /id/)
  assert.match(summary.invalid[0].reasons.join(' '), /evidence/)
  assert.match(summary.invalid[1].reasons.join(' '), /confidence/)
  assert.match(summary.invalid[1].reasons.join(' '), /feedback/)
  assert.match(summary.invalid[2].reasons.join(' '), /actualResult/)
  assert.match(summary.invalid[2].reasons.join(' '), /recordedAt/)
})

test('metrics CLI is explicit-input, read-only, and supports JSON output', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-metrics-'))
  try {
    const file = join(root, 'records.json')
    writeFileSync(file, JSON.stringify(SAMPLE))
    const before = readFileSync(file, 'utf8')
    const result = spawnSync(process.execPath, ['tools/governance/metrics.ts', '--input', file, '--json'], {
      cwd: repoRoot,
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, result.stderr)
    const summary = JSON.parse(result.stdout)
    assert.equal(summary.valid, 3)
    assert.equal(summary.adoptionRateBps, 5000)
    assert.equal(readFileSync(file, 'utf8'), before)

    const missing = spawnSync(process.execPath, ['tools/governance/metrics.ts'], { cwd: repoRoot, encoding: 'utf8' })
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /--input/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
