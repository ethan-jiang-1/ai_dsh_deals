import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

function read(path: string) {
  return readFileSync(`${ROOT}${path}`, 'utf8')
}

test('backlog lifecycle routes research to issue, landing to archive, bugs to batches, and 收口 to sweep', () => {
  assert.equal(existsSync(`${ROOT}_backlog/methods/backlog-sweep.md`), true, 'backlog sweep method must exist')

  const rootAgents = read('AGENTS.md')
  assert.match(rootAgents, /backlog-sweep\.md/, 'root AGENTS must route 收口 to the sweep method')
  assert.match(rootAgents, /先\s*research/, 'root AGENTS must route unclear work to research first')
  assert.match(rootAgents, /并组/, 'root AGENTS must keep the bug-batching rule')

  const backlogAgents = read('_backlog/AGENTS.md')
  assert.match(backlogAgents, /research/)
  assert.match(backlogAgents, /并组/)
  assert.match(backlogAgents, /backlog-sweep\.md/)

  const backlogReadme = read('_backlog/README.md')
  assert.match(backlogReadme, /backlog-sweep\.md/)

  const sweep = read('_backlog/methods/backlog-sweep.md')
  assert.match(sweep, /消费者/)
  assert.match(sweep, /_archived\/research/)
  assert.match(sweep, /pnpm bug:archive/)
  assert.match(sweep, /pnpm backlog:verify/)

  const issueLanding = read('_backlog/methods/issue-to-landing.md')
  assert.match(issueLanding, /_archived\/research/)
  assert.match(issueLanding, /消费者/)

  const issueSkill = read('.agents/skills/deals-issue-landing/SKILL.md')
  assert.match(issueSkill, /_archived\/research/)

  const bugMethod = read('_backlog/methods/bug-to-fix.md')
  assert.match(bugMethod, /Batch selection/)
  assert.match(bugMethod, /Every card still keeps/)

  const bugSkill = read('.agents/skills/deals-bug-fix/SKILL.md')
  assert.match(bugSkill, /并组|一组/)
})

test('backlog sweep is a required method and is linked from the method index', () => {
  assert.match(read('checks/rules/backlog.ts'), /'backlog-sweep'/)
  assert.match(read('_backlog/methods/README.md'), /\(backlog-sweep\.md\)/)
})

test('landing guidance no longer makes experience internalization a mandatory per-card step', () => {
  const issueLanding = read('_backlog/methods/issue-to-landing.md')
  const issueSkill = read('.agents/skills/deals-issue-landing/SKILL.md')
  for (const text of [issueLanding, issueSkill]) {
    assert.equal(text.includes('归档前必问'), false, 'old mandatory step must be gone')
    assert.equal(text.includes('highest fitting durable lever'), false, 'old mandatory routing sentence must be gone')
  }
  assert.match(issueSkill, /Retro[^\n]*仅[^\n]*人类明确要求时做/, 'skill must gate Retro on explicit human request')
  assert.match(issueLanding, /Retro[^\n]*only when a human explicitly asks/i, 'method must gate Retro on explicit human request')
})
