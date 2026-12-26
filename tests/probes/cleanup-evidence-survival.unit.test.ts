import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  assertEvidenceSurvivedCleanup,
  captureScratchDirs,
  loadDshToolSchemaOracle,
} from '../../probes/shared/runtime-fixture.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

test('assertEvidenceSurvivedCleanup accepts persistent non-empty files and rejects scratch-nested, missing, or empty files', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-ev-scratch-'))
  const out = mkdtempSync(join(tmpdir(), 'deals-ev-out-'))
  try {
    const inside = join(scratch, 'inside.png')
    writeFileSync(inside, 'png-bytes')
    assert.throws(
      () => assertEvidenceSurvivedCleanup([inside], [scratch]),
      /scratch|清理|临时/,
    )

    const empty = join(out, 'empty.png')
    writeFileSync(empty, '')
    assert.throws(
      () => assertEvidenceSurvivedCleanup([empty], [scratch]),
      /empty|空|0/,
    )

    const saved = join(out, 'saved.png')
    writeFileSync(saved, 'valid-png-bytes')
    rmSync(scratch, { recursive: true, force: true })
    assert.doesNotThrow(() => assertEvidenceSurvivedCleanup([saved], [scratch]))

    const missing = join(out, 'missing.png')
    assert.throws(
      () => assertEvidenceSurvivedCleanup([missing], [scratch]),
      /missing|不存在/,
    )

    // Wave 3 interrogate regression: pre-captured real scratch paths catch evidence under deleted symlinked scratch dir.
    const realScratch = mkdtempSync(join(tmpdir(), 'deals-ev-real-scratch-'))
    const symScratch = join(out, 'sym-scratch')
    symlinkSync(realScratch, symScratch)
    const trappedEv = join(realScratch, 'trapped.png')
    writeFileSync(trappedEv, 'png-bytes')
    const captured = captureScratchDirs([symScratch])
    rmSync(symScratch, { force: true })
    assert.throws(
      () => assertEvidenceSurvivedCleanup([trappedEv], captured),
      /临时清理目录/,
    )
    rmSync(realScratch, { recursive: true, force: true })
  } finally {
    rmSync(scratch, { recursive: true, force: true })
    rmSync(out, { recursive: true, force: true })
  }
})

test('loadDshToolSchemaOracle rejects unsupported minimum keyword and accepts all 8 registered deals tool schemas', async () => {
  const oracle = await loadDshToolSchemaOracle()
  assert.ok(oracle !== null, 'installed DSH dsh-tools schema oracle must be loadable')
  assert.throws(
    () => oracle.assertObjectJsonSchema({ type: 'object', properties: { x: { type: 'number', minimum: 0 } } }),
    /minimum|unsupported/i,
  )
  const badArgsErrors = oracle.validateJsonSchemaValue(
    { type: 'object', properties: { x: { type: 'number' } } },
    { x: 'not-a-number' },
  )
  assert.ok(badArgsErrors.length > 0, 'validateJsonSchemaValue must reject invalid argument type')

  const tools: Array<{ name: string; parameters: Record<string, unknown> }> = []
  registerTools({
    tools: {
      register(tool: { name: string; parameters: Record<string, unknown> }) {
        tools.push(tool)
        return () => {}
      },
      guard() { return () => {} },
    },
    workingDirectory: {
      async ensure() { return process.cwd() },
      get() { return process.cwd() },
    },
  }, {})
  assert.equal(tools.length, 8)
  for (const tool of tools) {
    assert.doesNotThrow(() => oracle.assertObjectJsonSchema(tool.parameters), `${tool.name} schema rejected by DSH`)
  }
})
