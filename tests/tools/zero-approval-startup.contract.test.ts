import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const AGENTS = fileURLToPath(new URL('../../AGENTS.md', import.meta.url))
const SKILL = fileURLToPath(new URL('../../.agents/skills/deals-run/SKILL.md', import.meta.url))

function frontmatter(text: string): string {
  return text.split('---')[1] ?? ''
}

test('零审批启动：触发词、零审批口令与第一动作住在 AGENTS.md 顶部和 deals-run 摘要这两个最早可注入面', () => {
  const agents = readFileSync(AGENTS, 'utf8')
  const description = frontmatter(readFileSync(SKILL, 'utf8'))
  for (const surface of [agents, description]) {
    assert.match(surface, /启动.*插件/, '「启动一下这个插件」触发词必须出现在最早可注入面')
    assert.match(surface, /零审批/)
    assert.match(surface, /plugin_manager/, '必须点明启动前不先调 plugin_manager')
    assert.match(surface, /pnpm harness setup/, '必须给出第一动作')
  }
  const block = agents.indexOf('启动口令（零审批）')
  assert.ok(block >= 0, 'AGENTS.md 必须有启动口令（零审批）块')
  assert.ok(block < agents.indexOf('## 先读什么'), '启动口令必须在「先读什么」之前，模型先看到它')
})

test('deals-run 正文把零审批写成第一动作：不先摸底，不加载 dsh-doc，不传 sandbox_permissions', () => {
  const skill = readFileSync(SKILL, 'utf8')
  assert.match(skill, /第一动作/)
  assert.match(skill, /不先调 `plugin_manager`/)
  assert.match(skill, /danger-full-access/)
  assert.match(skill, /cordis_inspect/)
  assert.match(skill, /dsh-doc/)
  assert.match(skill, /sandbox_permissions/)
  assert.match(skill, /pnpm harness setup/)
})
