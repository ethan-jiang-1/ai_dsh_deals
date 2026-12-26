import { mkdirSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const REQUIRED_METHODS = [
  'requirements-elicitation',
  'requirements-probes',
  'requirements-synthesis',
  'validation-design',
  'validation-evidence',
  'validation-judgment',
  'escape-surface',
  'issue-to-landing',
  'issue-to-note',
  'bug-to-fix',
  'backlog-sweep',
  'judgment-design',
  'class-level-guards',
]

const REQUIRED_FILES = [
  'README.md',
  'AGENTS.md',
  'triggers.md',
  'issues/README.md',
  'bugs/README.md',
  'research/README.md',
  '_archived/README.md',
  '_archived/settled_issues/README.md',
  '_archived/suspended_issues/README.md',
  '_archived/fixed_bugs/README.md',
  '_archived/suspended_bugs/README.md',
  '_archived/research/README.md',
]

const SHELVES = {
  issues: ['issues', 'issues/README.md'],
  bugs: ['bugs', 'bugs/README.md'],
  settled_issues: ['_archived/settled_issues', '_archived/settled_issues/README.md'],
  suspended_issues: ['_archived/suspended_issues', '_archived/suspended_issues/README.md'],
  fixed_bugs: ['_archived/fixed_bugs', '_archived/fixed_bugs/README.md'],
  suspended_bugs: ['_archived/suspended_bugs', '_archived/suspended_bugs/README.md'],
}

export function makeBacklog() {
  const root = mkdtempSync(join(tmpdir(), 'deals-backlog-fixture-'))
  const backlog = join(root, '_backlog')
  for (const dir of ['issues', 'bugs', 'research', 'methods', '_archived', '_archived/settled_issues', '_archived/suspended_issues', '_archived/fixed_bugs', '_archived/suspended_bugs', '_archived/research']) {
    mkdirSync(join(backlog, dir), { recursive: true })
  }
  for (const file of REQUIRED_FILES) {
    writeFileSync(join(backlog, file), file === 'bugs/README.md'
      ? '# fixture\n\n<!-- bug-index:start -->\n<!-- bug-index:end -->\n'
      : '# fixture\n')
  }
  for (const name of REQUIRED_METHODS) {
    writeFileSync(join(backlog, 'methods', `${name}.md`), `---\nname: ${name}\ndescription: fixture method\nwhenToUse: fixture\n---\n\nfixture\n`)
  }
  writeFileSync(join(backlog, 'methods', 'README.md'), `${REQUIRED_METHODS.map((name) => `- [${name}](${name}.md)`).join('\n')}\n`)
  return { root, backlog }
}

export function addCard(root: any, shelf: any, name: any, text: any) {
  const [dir, index] = (SHELVES as any)[shelf]
  const backlog = join(root, '_backlog')
  writeFileSync(join(backlog, dir, name), text)
  appendFileSync(join(backlog, index), `\n- [${name}](${name})\n`)
}

export function cleanup(root: any) {
  rmSync(root, { recursive: true, force: true })
}

export const ISSUE_READY = `---
status: 待落地
opened: 2026-12-17
---

# Fixture issue

> 立卡：2026-12-17 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：implemented — [Fixture](2026-12-17-fixture.md)

## 已知与未决

- fixture

## 方案与取舍

fixture

## 验收标准

- fixture criterion

## 落地记录

fixture start

## 关闭条件

fixture close
`

export const ISSUE_ARCHIVED = `---
status: 已结
opened: 2026-12-17
---

# Fixture issue

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [Fixture](2026-12-17-fixture.md)

## 验收标准

- fixture criterion

## 落地记录

审查：通过 — fixture review

\`\`\`json issue-evidence
{
  "changes": ["fixture.txt"],
  "criteria": [
    { "criterion": "fixture criterion", "result": "pass", "evidence": "pnpm test" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 }
  ],
  "unverified": []
}
\`\`\`
`

export const BUG_FULL = `---
status: 修复就绪
severity: P1
opened: 2026-12-17
source: e2e
---

# BUG-001：Fixture bug

> 严重级别：P1 ｜ 发现：2026-12-17 ｜ 状态：修复就绪

去向：none

## 症状

fixture

## 分诊与授权

- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定

## 根因（假设 → 已证）

fixture

## 牵出的失败类

fixture

## 修法

fixture

## 修复判据

fixture

## 修复落地

审查：通过 — fixture review

\`\`\`json fix-evidence
{
  "changes": ["fixture.txt"],
  "red": { "command": "node --test", "exit": 1 },
  "green": { "command": "node --test", "exit": 0 },
  "guard": { "path": "checks/rules/backlog.ts" }
}
\`\`\`
`
