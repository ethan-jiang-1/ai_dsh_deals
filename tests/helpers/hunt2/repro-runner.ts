import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const BASE = new URL('./', import.meta.url)

/**
 * Run a known-bug reproduction script from tests/helpers/hunt2 and assert it is
 * fixed (exit 0). While the bug exists the script exits 1 and this throws, which
 * is exactly what knownBug() expects (XFAIL); once fixed, knownBug() reports
 * XPASS and forces the caller to promote the reproduction to a normal test.
 */
export function expectReproFixed(relativePath: string): void {
  const script = fileURLToPath(new URL(relativePath, BASE))
  // A repro may itself spawn `node --test`; inheriting NODE_TEST_CONTEXT would
  // make the nested runner skip the file as a recursive test run.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'))
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 120000, env })
  assert.equal(
    result.status,
    0,
    `repro ${relativePath} exited ${result.status}:\n${`${result.stdout ?? ''}\n${result.stderr ?? ''}`.slice(-1800)}`,
  )
}
