import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyModuleBoundaries } from '../../checks/rules/module-boundaries.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

function withFixture(files: Readonly<Record<string, string>>, run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'deals-module-boundaries-'))
  try {
    for (const [rel, content] of Object.entries(files)) {
      const abs = join(root, rel)
      mkdirSync(dirname(abs), { recursive: true })
      writeFileSync(abs, content, 'utf8')
    }
    run(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('module-boundaries passes on a clean synthetic repository and allows type-only client -> node-engine imports', () => {
  withFixture({
    'packages/dsh-deals-butler/src/engine/pure.ts': 'export const add = (a: number, b: number) => a + b\n',
    'packages/dsh-deals-butler/src/engine/node-only.ts': [
      "import { readFileSync } from 'node:fs'",
      'export interface Row { readonly id: string }',
      'export const load = (p: string) => readFileSync(p, "utf8")',
    ].join('\n') + '\n',
    'packages/dsh-deals-butler/src/engine/barrel-safe.ts': "export { add } from './pure.ts'\n",
    'packages/dsh-deals-butler/src/client/helper.ts': [
      "import { add } from '../engine/pure.ts'",
      "import type { Row } from '../engine/node-only.ts'",
      'export const fmt = (row: Row) => `${row.id}:${add(1, 2)}`',
    ].join('\n') + '\n',
    'packages/dsh-deals-butler/src/client/index.ts': [
      "import { fmt } from './helper.ts'",
      'export { fmt }',
    ].join('\n') + '\n',
    'packages/dsh-deals-butler/src/host/index.ts': [
      "import { load } from '../engine/node-only.ts'",
      'export { load }',
    ].join('\n') + '\n',
    'packages/dsh-deals-butler/src/tools/index.ts': [
      "import { load } from '../engine/node-only.ts'",
      'export { load }',
    ].join('\n') + '\n',
    'checks/rules/sample.ts': 'export const ok = true\n',
    'tools/sample.ts': "import { ok } from '../checks/rules/sample.ts'\nexport { ok }\n",
    'probes/sample.ts': "import { ok } from '../tools/sample.ts'\nexport { ok }\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.deepEqual(report.problems, [])
    assert.equal(report.cycleCount, 0)
    assert.equal(report.clientRuntimeModules, 3)
  })
})

test('module-boundaries passes on the real repository after breaking cycles and layer inversions', () => {
  const report = verifyModuleBoundaries(REPO_ROOT)
  assert.deepEqual(report.problems, [])
  assert.equal(report.cycleCount, 0)
  assert.ok(report.clientRuntimeModules > 0)
})

test('no-circular-imports detects both runtime cycles and type-only cycles with exact chain', () => {
  withFixture({
    'packages/dsh-deals-butler/src/engine/a.ts': "import { b } from './b.ts'\nexport const a = () => b\n",
    'packages/dsh-deals-butler/src/engine/b.ts': "import { a } from './a.ts'\nexport const b = () => a\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(report.cycleCount >= 1)
    assert.ok(report.problems.some((p) => p.includes('no-circular-imports') && p.includes('a.ts') && p.includes('b.ts')))
  })

  withFixture({
    'packages/dsh-deals-butler/src/engine/t1.ts': "import type { T2 } from './t2.ts'\nexport interface T1 { readonly x?: T2 }\n",
    'packages/dsh-deals-butler/src/engine/t2.ts': "import type { T1 } from './t1.ts'\nexport interface T2 { readonly y?: T1 }\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(report.cycleCount >= 1)
    assert.ok(report.problems.some((p) => p.includes('no-circular-imports') && p.includes('t1.ts') && p.includes('t2.ts')))
  })
})

test('no-star-reexport-barrel rejects export * inside src/ while allowing explicit named re-exports', () => {
  withFixture({
    'packages/dsh-deals-butler/src/engine/leaf.ts': 'export const leaf = 1\n',
    'packages/dsh-deals-butler/src/engine/bad-barrel.ts': "export * from './leaf.ts'\n",
    'packages/dsh-deals-butler/src/engine/good-reexport.ts': "export { leaf } from './leaf.ts'\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(report.problems.some((p) => p.includes('no-star-reexport-barrel') && p.includes('bad-barrel.ts')))
    assert.ok(!report.problems.some((p) => p.includes('good-reexport.ts')))
  })
})

test('layer-direction-boundary rejects every disallowed cross-layer dependency inside src/', () => {
  const disallowed: ReadonlyArray<readonly [string, string]> = [
    ['engine', 'tools'],
    ['engine', 'host'],
    ['engine', 'client'],
    ['client', 'tools'],
    ['client', 'host'],
    ['host', 'tools'],
    ['host', 'client'],
    ['tools', 'host'],
    ['tools', 'client'],
  ]
  for (const [from, to] of disallowed) {
    withFixture({
      [`packages/dsh-deals-butler/src/${to}/target.ts`]: 'export const target = 1\n',
      [`packages/dsh-deals-butler/src/${from}/caller.ts`]: `import { target } from '../${to}/target.ts'\nexport const v = target\n`,
    }, (root) => {
      const report = verifyModuleBoundaries(root)
      assert.ok(
        report.problems.some((p) => p.includes('layer-direction-boundary') && p.includes(`${from} -> ${to}`)),
        `expected layer-direction-boundary failure for ${from} -> ${to}, got: ${JSON.stringify(report.problems)}`,
      )
    })
  }
})

test('client-transitive-browser-safety rejects transitive node:* and indirect require/import leaks', () => {
  withFixture({
    'packages/dsh-deals-butler/src/engine/deep-node.ts': "import { readFileSync } from 'node:fs'\nexport const r = (p: string) => readFileSync(p, 'utf8')\n",
    'packages/dsh-deals-butler/src/engine/mid.ts': "import { r } from './deep-node.ts'\nexport const mid = r\n",
    'packages/dsh-deals-butler/src/client/index.ts': "import { mid } from '../engine/mid.ts'\nexport const out = mid\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(report.problems.some((p) => p.includes('client-transitive-browser-safety') && p.includes('node:fs')))
  })

  withFixture({
    'packages/dsh-deals-butler/src/engine/indirect.ts': "export const load = () => import('node:crypto')\n",
    'packages/dsh-deals-butler/src/client/index.ts': "import { load } from '../engine/indirect.ts'\nexport const out = load\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(report.problems.some((p) => p.includes('client-transitive-browser-safety') && p.includes('node:crypto')))
  })

  withFixture({
    'packages/dsh-deals-butler/src/tools/leak.ts': 'export const leak = 1\n',
    'packages/dsh-deals-butler/src/engine/mid.ts': "import { leak } from '../tools/leak.ts'\nexport const mid = leak\n",
    'packages/dsh-deals-butler/src/client/index.ts': "import { mid } from '../engine/mid.ts'\nexport const out = mid\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(report.problems.some((p) => p.includes('client-transitive-browser-safety') && p.includes('tools/leak.ts')))
  })
})

test('tools-no-probe-import rejects any import from tools/ into probes/', () => {
  withFixture({
    'probes/behavior-eval/ids.ts': "export const IDS = ['S1'] as const\n",
    'tools/governance/check.ts': "import { IDS } from '../../probes/behavior-eval/ids.ts'\nexport { IDS }\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(report.problems.some((p) => p.includes('tools-no-probe-import') && p.includes('tools/governance/check.ts')))
  })
})

test('package-src-containment rejects relative imports escaping packages/<pkg>/src/', () => {
  withFixture({
    'tools/sample.ts': 'export const shared = 1\n',
    'packages/dsh-deals-butler/src/engine/escape.ts': "import { shared } from '../../../../tools/sample.ts'\nexport { shared }\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(
      report.problems.some((p) => p.includes('package-src-containment') && p.includes('escape.ts')),
      `expected package-src-containment for tools escape, got: ${JSON.stringify(report.problems)}`,
    )
  })

  withFixture({
    'packages/dsh-deals-butler/src/engine/pure.ts': 'export const pure = 1\n',
    'packages/dsh-deals-companion-template/src/index.ts': "import { pure } from '../../dsh-deals-butler/src/engine/pure.ts'\nexport { pure }\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(
      report.problems.some((p) => p.includes('package-src-containment') && p.includes('companion-template/src/index.ts')),
      `expected package-src-containment for cross-package src import, got: ${JSON.stringify(report.problems)}`,
    )
  })
})

test('client-transitive-browser-safety catches bare Node built-in specifiers without node: prefix', () => {
  withFixture({
    'packages/dsh-deals-butler/src/engine/bare-node.ts': "import fs from 'fs'\nexport const exists = (p: string) => fs.existsSync(p)\n",
    'packages/dsh-deals-butler/src/client/index.ts': "import { exists } from '../engine/bare-node.ts'\nexport { exists }\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(
      report.problems.some((p) => p.includes('client-transitive-browser-safety') && p.includes('"fs"')),
      `expected client-transitive-browser-safety for bare 'fs', got: ${JSON.stringify(report.problems)}`,
    )
  })
})

test('tests-folder-is-private rejects non-test imports into tests/ from probes/ and benchmarks/', () => {
  withFixture({
    'tests/helpers/x.ts': 'export const helper = 1\n',
    'probes/e2e/f.ts': "import { helper } from '../../tests/helpers/x.ts'\nexport { helper }\n",
    'benchmarks/b.ts': "import { helper } from '../tests/helpers/x.ts'\nexport { helper }\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(
      report.problems.some((p) => p.includes('tests-folder-is-private') && p.includes('probes/e2e/f.ts')),
      `expected tests-folder-is-private for probes/e2e/f.ts, got: ${JSON.stringify(report.problems)}`,
    )
    assert.ok(
      report.problems.some((p) => p.includes('tests-folder-is-private') && p.includes('benchmarks/b.ts')),
      `expected tests-folder-is-private for benchmarks/b.ts, got: ${JSON.stringify(report.problems)}`,
    )
  })
})

test('export-width-ratchet-unregistered rejects any new deep module containing lib/ not listed in DOMAIN_EXPORT_BASELINES', () => {
  withFixture({
    'packages/dsh-deals-butler/src/engine/unreg-mod/lib/impl.ts': 'export const X = 1\n',
    'packages/dsh-deals-butler/src/engine/unreg-mod/index.ts': "export { X } from './lib/impl.ts'\n",
  }, (root) => {
    const report = verifyModuleBoundaries(root)
    assert.ok(
      report.problems.some((p) => p.includes('export-width-ratchet-unregistered') && p.includes('src/engine/unreg-mod')),
      `expected export-width-ratchet-unregistered, got: ${JSON.stringify(report.problems)}`,
    )
  })
})
