import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  findInternalAgentDocs,
  findMissingArchetypeDistFiles,
  listRequiredArchetypeDistFiles,
} from '../../probes/shared/dist-diagnostics.ts'

test('installed package tree must contain no internal AGENTS documents', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-dist-agents-'))
  try {
    mkdirSync(join(root, 'presets'), { recursive: true })
    assert.deepEqual(findInternalAgentDocs(root), [])
    writeFileSync(join(root, 'presets', 'AGENTS.md'), 'internal\n')
    assert.deepEqual(findInternalAgentDocs(root), ['presets/AGENTS.md'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('listRequiredArchetypeDistFiles and findMissingArchetypeDistFiles cover top-level, schemas, and all 7 archetypes', () => {
  const pkgRoot = resolve('packages/dsh-deals-butler')
  const archDir = join(pkgRoot, 'archetypes')
  const required = listRequiredArchetypeDistFiles(archDir)

  for (const rel of [
    'archetypes/MAP.md',
    'archetypes/registry.json',
    'archetypes/stages.json',
    'archetypes/_shared/schemas/blueprint.schema.json',
    'archetypes/_shared/schemas/override.schema.json',
    'archetypes/_shared/schemas/workflow.schema.json',
  ]) {
    assert.ok(required.includes(rel), `missing top-level/schema entry: ${rel}`)
  }

  for (const dir of [
    '01-fixed-delivery',
    '02-trade-epc',
    '03-recurring-saas',
    '04-time-material',
    '05-milestone-mfg',
    '06a-composite',
    '06b-general-fallback',
  ]) {
    for (const file of ['blueprint.json', 'economics.json', 'experience.json', 'workflows.json', 'SKILL.md']) {
      const rel = `archetypes/${dir}/${file}`
      assert.ok(required.includes(rel), `missing archetype entry: ${rel}`)
    }
  }

  assert.deepEqual(findMissingArchetypeDistFiles(pkgRoot, required), [])

  const copyRoot = mkdtempSync(join(tmpdir(), 'deals-dist-arch-'))
  try {
    cpSync(archDir, join(copyRoot, 'archetypes'), { recursive: true })
    rmSync(join(copyRoot, 'archetypes', '02-trade-epc', 'SKILL.md'))
    rmSync(join(copyRoot, 'archetypes', 'registry.json'))
    assert.deepEqual(
      findMissingArchetypeDistFiles(copyRoot, required),
      ['archetypes/02-trade-epc/SKILL.md', 'archetypes/registry.json'],
    )
  } finally {
    rmSync(copyRoot, { recursive: true, force: true })
  }
})
