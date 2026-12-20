#!/usr/bin/env node
/**
 * 04 — a brand-new 已结 issue archive with NO `## 落地记录` section passes
 * both `backlog:verify` and `verify`; the landing-record conditional in
 * verifyIssueCard is never entered, so 验收标准 / issue-evidence / 审查 are
 * all skipped. The documented "旧卡没有落地记录的按历史卡处理" exemption has
 * no date or legacy predicate (opened is 2026-12-20 here).
 *
 * exit 1 = bug reproduced.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { backlogVerify, makeFixture, verify } from './repro-common.ts'

const root = makeFixture('04-no-landing-record')
const cardName = '2026-12-20-no-landing.md'
writeFileSync(join(root, '_backlog', '_archived', 'settled_issues', cardName), [
  '---',
  'status: 已结',
  'opened: 2026-12-20',
  '---',
  '',
  '# 新卡没有落地记录也能已结',
  '',
  '> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是',
  '',
  '去向：implemented — [fixture](2026-12-20-no-landing.md)',
  '',
  '## 逃逸面清单',
  '',
  '不适用 — fixture 是纯形状卡，没有可执行行为改动。',
  '',
  '## 反例走查',
  '',
  '不适用 — fixture 无行为改动，不需要反例走查。',
  '',
].join('\n'))
appendFileSync(join(root, '_backlog', '_archived', 'settled_issues', 'README.md'), `\n- [无落地记录的新卡](${cardName})\n`)

const b = backlogVerify(root)
const v = verify(root)
console.log(`backlog:verify exit: ${b.status}`)
console.log((b.stdout + b.stderr).trim().split('\n').slice(-1)[0])
console.log(`verify exit: ${v.status}`)
const cardText = readFileSync(join(root, '_backlog', '_archived', 'settled_issues', cardName), 'utf8')
console.log('card has 落地记录:', /^## 落地记录/m.test(cardText))
console.log('card has issue-evidence:', /issue-evidence/.test(cardText))
console.log('card has 审查:', /审查[：:]/.test(cardText))

if (b.status === 0 && v.status === 0) {
  console.error('REPRO 04: a new 已结 issue without 落地记录 skips 验收标准/issue-evidence/审查 and both gates stay green')
  console.error('REPRO RESULT: exit 1 — bug reproduced (landing-record evidence gate bypass)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
