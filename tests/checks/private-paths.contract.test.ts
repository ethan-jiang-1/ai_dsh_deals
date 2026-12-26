import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { verifyPrivateHostPaths } from '../../checks/rules/private-paths.ts'

function withTempRepo(files: Record<string, string>, fn: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'deals-private-paths-'))
  try {
    for (const [rel, content] of Object.entries(files)) {
      const abs = join(root, rel)
      mkdirSync(dirname(abs), { recursive: true })
      writeFileSync(abs, content, 'utf8')
    }
    fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('private host path gate rejects a developer-home path and points at the dynamic resolver', () => {
  const privateHome = ['', 'Users', 'alice'].join('/')
  withTempRepo(
    {
      'tests/client/sample.client.test.ts': [
        `const dsh = '${privateHome}/.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh'`,
        'export { dsh }',
      ].join('\n'),
    },
    (root) => {
      const result = verifyPrivateHostPaths(root)
      assert.equal(result.scanned, 1)
      assert.equal(result.problems.length, 1)
      assert.match(result.problems[0], /tests\/client\/sample\.client\.test\.ts:1/)
      assert.match(result.problems[0], /resolveInstalledDshPackageDir/)
    },
  )
})

test('private host path gate permits synthetic fixture paths, temp paths, and Chrome candidate paths', () => {
  withTempRepo(
    {
      'tests/client/sample.client.test.ts': [
        "const sample = '/Users/boss/生意管家'",
        "const temp = '/tmp/deals-fixture'",
        "const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'",
        'export { sample, temp, chrome }',
      ].join('\n'),
    },
    (root) => {
      assert.deepEqual(verifyPrivateHostPaths(root).problems, [])
    },
  )
})

test('current repository has no private host path dependency', () => {
  assert.deepEqual(verifyPrivateHostPaths(process.cwd()).problems, [])
})
