#!/usr/bin/env node
/**
 * 12 — the "active issue index table mirror" is not enforced for rows that
 * are absent. activeIssueIndexProblems() only iterates rows it finds and
 * compares them to cards; a card that is merely linked from prose elsewhere
 * in README satisfies indexProblems(). A new active issue can be dropped from
 * the mirrored index table while backlog:verify / verify stay green.
 *
 * exit 1 = bug reproduced.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { backlogVerify, makeFixture, verify } from './repro-common.ts'

const root = makeFixture('12-active-issue-index-mirror')
const cardName = '2026-12-20-probe-card.md'
writeFileSync(join(root, '_backlog', 'issues', cardName), [
  '---',
  'status: 推敲中',
  'opened: 2026-12-20',
  '---',
  '',
  '# Probe card',
  '',
  '> 立卡：2026-12-20 ｜ 状态：推敲中 ｜ 类型：未定 ｜ 结论倾向：未定 ｜ 可关闭：否',
  '',
  '## 已知与未决',
  '',
  'probe',
  '',
  '## 方案与取舍',
  '',
  'probe',
  '',
].join('\n'))
const readme = join(root, '_backlog', 'issues', 'README.md')
appendFileSync(readme, '\n## 活跃表\n\n| 卡片 | 类型 | 状态 | 结论倾向 |\n|---|---|---|---|\n| [probe card](2026-12-20-probe-card.md) | 未定 | 推敲中 | 未定 |\n')
const withRow = backlogVerify(root)
console.log(`with table row: backlog:verify exit ${withRow.status}`)

const text = readFileSync(readme, 'utf8')
writeFileSync(readme, text.replace('| [probe card](2026-12-20-probe-card.md) | 未定 | 推敲中 | 未定 |\n', '') + '\n另见 [probe card](2026-12-20-probe-card.md)。\n')
const withoutRow = backlogVerify(root)
const v = verify(root)
console.log(`row removed (prose link only): backlog:verify exit ${withoutRow.status}, verify exit ${v.status}`)

if (withRow.status === 0 && withoutRow.status === 0 && v.status === 0) {
  console.error('REPRO 12: an active issue can be removed from the mirrored index table (leaving only a prose link) without any gate going red')
  console.error('REPRO RESULT: exit 1 — bug reproduced (active issue index table mirror bypass)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
