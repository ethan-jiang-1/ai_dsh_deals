#!/usr/bin/env node
/**
 * Fixed non-demo page-state gate. Reuses ONE isolated harness profile across
 * both `empty-dir` and `imperfect-reality` fixtures via `inspectPage()` so
 * setup happens once instead of twice.
 */
import { createReusableProfile } from '../e2e/session.ts'
import { cloneReusableProfile } from '../shared/cdp-driver.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { inspectPage } from './page-inspect.ts'

const cases: ReadonlyArray<{
  readonly fixture: string
  readonly expandAll: boolean
  readonly expect: readonly string[]
  readonly reject: readonly string[]
}> = [
  {
    fixture: 'empty-dir',
    expandAll: false,
    expect: ['还没有读到生意数据', '没有找到可读的生意数据'],
    reject: ['本季缺口暂时算不出来'],
  },
  {
    fixture: 'imperfect-reality',
    expandAll: true,
    expect: ['L1 原始资料同步滞后', '金蝶云星空', '2,450,000'],
    reject: ['演示数据'],
  },
]

const reusable = createReusableProfile('deals-page-states-', 'page-states')
let failed = false
try {
  for (const item of cases) {
    const cloned = cloneReusableProfile(reusable, `deals-page-states-${item.fixture}-`)
    try {
      const report = await inspectPage({
        fixture: item.fixture,
        expandAll: item.expandAll,
        expect: item.expect,
        reject: item.reject,
        reusableProfile: cloned,
      })
      if (report.expectationsFailed.length > 0) {
        failed = true
        console.error(`page-states: failed — ${item.fixture}: ${report.expectationsFailed.join('；')}`)
        const tail = redactToken(report.initialText).split('\n').slice(0, 30).join('\n')
        if (tail.trim() !== '') console.error(tail)
        continue
      }
      console.log(`page-states: ok — ${item.fixture} (${item.expect.join(' / ')})`)
    } catch (error) {
      failed = true
      const msg = redactToken(error instanceof Error ? error.message : String(error))
      console.error(`page-states: failed — ${item.fixture}: ${msg}`)
    } finally {
      cloned.cleanup()
    }
  }
} finally {
  reusable.cleanup()
}
if (failed) process.exitCode = 1
else console.log('page-states: ok — empty-dir and imperfect-reality page states rendered from real harness fixtures (missing-opportunities/missing-quotes text oracles live in tests/engine/page-state-data-oracle.contract.test.ts)')
