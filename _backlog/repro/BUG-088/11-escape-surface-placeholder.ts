#!/usr/bin/env node
/**
 * 11 — the escape-surface hard gate accepts the placeholder `不适用 —`
 * without a reason. notApplicable() is `/不适用\s*(?:[—–:：-]\s*)?.+/`
 * whose `.+` can match the dash itself, so "不适用 —" (no 理由) satisfies both
 * the six-field 逃逸面清单 and the five-field 反例走查 for a brand-new 已结
 * issue. A complete archived issue card otherwise passes everything else.
 *
 * exit 1 = bug reproduced.
 */
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { backlogVerify, makeFixture, verify } from './repro-common.ts'

const root = makeFixture('11-escape-placeholder')
const cardName = '2026-12-20-placeholder-escape.md'
writeFileSync(join(root, '_backlog', '_archived', 'settled_issues', cardName), [
  '---',
  'status: 已结',
  'opened: 2026-12-20',
  '---',
  '',
  '# 占位符逃逸面',
  '',
  '> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是',
  '',
  '去向：implemented — [Fixture](2026-12-20-placeholder-escape.md)',
  '',
  '## 验收标准',
  '',
  '- fixture criterion',
  '',
  '## 逃逸面清单',
  '',
  '不适用 —',
  '',
  '## 反例走查',
  '',
  '不适用 —',
  '',
  '## 落地记录',
  '',
  '审查：通过 — fixture review',
  '',
  '```json issue-evidence',
  '{',
  '  "changes": ["fixture.txt"],',
  '  "criteria": [{ "criterion": "fixture", "result": "pass", "evidence": "pnpm test" }],',
  '  "gates": [{ "command": "pnpm check", "exit": 0 }],',
  '  "unverified": []',
  '}',
  '```',
  '',
].join('\n'))
appendFileSync(join(root, '_backlog', '_archived', 'settled_issues', 'README.md'), `\n- [占位符逃逸面](${cardName})\n`)

const b = backlogVerify(root)
const v = verify(root)
console.log(`backlog:verify exit: ${b.status}; ${(b.stdout + b.stderr).trim().split('\n').slice(-1)[0]}`)
console.log(`verify exit: ${v.status}`)

if (b.status === 0 && v.status === 0) {
  console.error('REPRO 11: escape checklists containing only "不适用 —" (no reason) pass the opened>=2026-12-19 hard gate')
  console.error('REPRO RESULT: exit 1 — bug reproduced (escape-surface placeholder bypass)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
