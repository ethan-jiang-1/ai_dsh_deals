import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const skill = readFileSync(fileURLToPath(new URL('../../packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md', import.meta.url)), 'utf8')
const operations = readFileSync(fileURLToPath(new URL('../../docs/operations/OPERATIONS.md', import.meta.url)), 'utf8')

test('deals-weekly skill carries the owner-approved three-times schedule contract', () => {
  assert.match(skill, /周一 08:30/)
  assert.match(skill, /周三 08:30/)
  assert.match(skill, /周五 16:30/)
  assert.match(skill, /Asia\/Shanghai/)
  assert.match(skill, /this_session/)
  assert.match(skill, /用户明确要求/)
  assert.match(skill, /不要.*自动创建|不要自动创建/)
  assert.match(skill, /deals_scan/)
  assert.match(skill, /读不到/)
  assert.match(skill, /Host.*不在|宿主.*不在/)
})

test('operations carries the same weekly creation and delivery boundaries', () => {
  assert.match(operations, /周一 08:30/)
  assert.match(operations, /周三 08:30/)
  assert.match(operations, /周五 16:30/)
  assert.match(operations, /Asia\/Shanghai/)
  assert.match(operations, /this_session/)
  assert.match(operations, /用户明确要求/)
  assert.match(operations, /Host.*不在|宿主.*不在/)
})
