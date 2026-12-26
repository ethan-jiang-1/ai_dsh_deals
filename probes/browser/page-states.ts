#!/usr/bin/env node
/**
 * Fixed non-demo page-state gate. It runs the real isolated-harness page
 * probe for two states the demo path cannot show:
 *
 *   1. the data directory exists but has no readable data: the page must show
 *      the empty-data first-run state instead of three empty answer cards.
 *   2. an imperfect-reality fixture (stale L1, reconciliation source, custom
 *      rules) must show the lag and the real amount, not the demo banner.
 *
 * The missing-opportunities and missing-quotes state text oracles were
 * downshifted on 2026-12-25 to the fast snapshot contract test
 * tests/engine/page-state-data-oracle.contract.test.ts (same facts, no
 * browser). Keeping those two fixtures here would re-run two harness+Chrome
 * starts for a fact a deterministic engine test already proves.
 *
 * Each case starts its own throwaway harness/Chrome profile via page-inspect;
 * this is deliberately slower than the SSR tests because these are page
 * states, not component states. It proves only these states, not visual design.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { redactToken } from '../shared/page-diagnostics.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const inspect = join(root, 'probes', 'browser', 'page-inspect.ts')

const cases = [
  {
    fixture: 'empty-dir',
    args: [],
    expect: ['还没有读到生意数据', '没有找到可读的生意数据'],
    reject: ['本季缺口暂时算不出来'],
  },
  {
    fixture: 'imperfect-reality',
    args: ['--expand-all'],
    expect: ['L1 原始资料同步滞后', '金蝶云星空', '2,450,000'],
    reject: ['演示数据'],
  },
]

let failed = false
for (const item of cases) {
  const args = [
    inspect,
    '--fixture', item.fixture,
    '--json',
    ...item.args,
    ...item.expect.flatMap((text) => ['--expect', text]),
    ...item.reject.flatMap((text) => ['--reject', text]),
  ]
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' })
  let report
  try {
    report = JSON.parse(result.stdout)
  } catch {
    failed = true
    console.error(`page-states: failed — ${item.fixture}: page-inspect 没有输出 JSON（exit ${result.status}）`)
    const tail = redactToken(`${result.stdout ?? ''}\n${result.stderr ?? ''}`).split('\n').slice(-20).join('\n')
    if (tail.trim() !== '') console.error(tail)
    continue
  }
  const failures = Array.isArray(report.expectationsFailed) ? report.expectationsFailed : []
  if (result.status !== 0 || failures.length > 0) {
    failed = true
    console.error(`page-states: failed — ${item.fixture}: ${failures.join('；') || `exit ${result.status}`}`)
    const tail = redactToken(report.initialText ?? '').split('\n').slice(0, 30).join('\n')
    if (tail.trim() !== '') console.error(tail)
    continue
  }
  console.log(`page-states: ok — ${item.fixture} (${item.expect.join(' / ')})`)
}
if (failed) process.exitCode = 1
else console.log('page-states: ok — empty-dir and imperfect-reality page states rendered from real harness fixtures (missing-opportunities/missing-quotes text oracles live in tests/engine/page-state-data-oracle.contract.test.ts)')
