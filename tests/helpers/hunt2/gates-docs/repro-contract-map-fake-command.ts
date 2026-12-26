#!/usr/bin/env node
/**
 * repro-contract-map-fake-command.ts — BUG candidate (gates-docs, round 2)
 *
 * CONTRACT-TEST-MAP.md rows may claim coverage either with tests/probes/checks
 * links or with a "复跑命令". checks/contract-map.ts only regexes the command
 * shape (`/(^|\n)\s*(?:node --test|pnpm |npm run|npx )\S/`); it never checks
 * that the command exists, let alone that it can pass. Replacing a row's only
 * evidence with `pnpm no-such-script-xyz` leaves the whole contract trace and
 * verify green (the script has no such package.json entry).
 *
 * This is the residual of BUG-079's "见 pnpm 文档可当复跑命令" class: any
 * command-shaped text is "machine evidence".
 *
 * Exit 1 while verifyContractTestMap accepts the fabricated command.
 */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyContractTestMap } from '../../../../checks/rules/contract-map.ts'

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url))
const temp = mkdtempSync(join(tmpdir(), 'hunt2-gates-docs-contract-map-'))

try {
  cpSync(join(ROOT, 'docs'), join(temp, 'docs'), { recursive: true })
  for (const name of ['tests', 'probes', 'checks']) symlinkSync(join(ROOT, name), join(temp, name))

  const baseline = verifyContractTestMap(temp)
  assert.deepEqual(baseline.problems, [], `fixture baseline must be clean: ${baseline.problems.slice(0, 3).join(' | ')}`)

  const mapPath = join(temp, 'docs', 'verification', 'CONTRACT-TEST-MAP.md')
  const map = readFileSync(mapPath, 'utf8')
  const row = '| DC-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | Host、工具与 `DEALS_DATA_DIR` 的优先级与 basename 共享一致 | [tooling.test.ts](../../tests/tools/tooling.test.ts)、[host-route.test.ts](../../tests/host/host-route.test.ts) | — |'
  assert.ok(map.includes(row), 'fixture: DC-01 row not found (map changed?)')
  writeFileSync(
    mapPath,
    map.replace(row, '| DC-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | Host、工具与 `DEALS_DATA_DIR` 的优先级与 basename 共享一致 | pnpm no-such-script-xyz | — |'),
  )

  const mutated = verifyContractTestMap(temp)
  assert.ok(
    mutated.problems.length > 0,
    'contract-map-fake-command: a clause whose ONLY evidence is `pnpm no-such-script-xyz` (no such package.json script) still passes verifyContractTestMap with 0 problems; the command regex never resolves the command',
  )
  console.log('ok: fabricated command is rejected')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
