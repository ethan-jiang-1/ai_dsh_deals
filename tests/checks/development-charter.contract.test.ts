import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const CHARTER = new URL('../../CHARTER.md', import.meta.url)
const SKILL = new URL('../../.agents/skills/deals-tdd-bdd/SKILL.md', import.meta.url)
const NOTE = new URL('../../notes/implemented/process/2026-12-17-tdd-bdd-development-charter.md', import.meta.url)

function read(url: any) {
  return readFileSync(fileURLToPath(url), 'utf8')
}

test('development charter turns TDD for code and BDD for agent behavior into a routed repository rule', () => {
  assert.equal(existsSync(fileURLToPath(CHARTER)), true, 'CHARTER.md is missing')
  const charter = read(CHARTER)
  assert.match(charter, /先红后绿/)
  assert.match(charter, /BDD/)
  assert.match(charter, /agent/i)

  const agents = read(new URL('../../AGENTS.md', import.meta.url))
  assert.match(agents, /CHARTER\.md/, 'root AGENTS.md must route to the charter')
  assert.match(agents, /deals-tdd-bdd/, 'root AGENTS.md must route to the TDD/BDD development skill')

  const backlog = read(new URL('../../_backlog/AGENTS.md', import.meta.url))
  assert.match(backlog, /红/, 'backlog protocol must require red evidence for behavioral changes')
  assert.match(backlog, /BDD/, 'backlog protocol must mention BDD for agent behavior')

  assert.equal(existsSync(fileURLToPath(SKILL)), true, 'deals-tdd-bdd skill is missing')
  const skill = read(SKILL)
  assert.match(skill, /^---\r?\n[\s\S]*description:[\s\S]*\r?\n---/, 'skill must have frontmatter with a description')

  assert.equal(existsSync(fileURLToPath(NOTE)), true, 'charter decision note is missing')
  assert.match(read(NOTE), /^Status: implemented$/m)
  assert.match(read(NOTE), /^## Alternatives considered$/m)
})
