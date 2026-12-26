import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const RUNNER = join(REPO_ROOT, 'tools', 'test', 'run-tests.ts')

function childEnv(overrides: Record<string, string>) {
  const { NODE_TEST_CONTEXT: _omit, ...baseEnv } = process.env
  return { ...baseEnv, ...overrides }
}

test('run-tests fails loud on mixed pass+skip or pass+todo unless DEALS_ALLOW_SKIPPED=1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-runner-skip-'))
  try {
    const file = join(dir, 'mixed-skip.test.ts')
    writeFileSync(file, [
      "import test from 'node:test'",
      "test('ok', () => {})",
      "test.skip('hidden gap', () => {})",
    ].join('\n'))
    const blocked = spawnSync(process.execPath, [RUNNER, file], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000' }),
    })
    assert.notEqual(blocked.status, 0, `mixed pass+skip must fail loud:\n${blocked.stdout}\n${blocked.stderr}`)
    assert.match(`${blocked.stdout}\n${blocked.stderr}`, /skipped|DEALS_ALLOW_SKIPPED/i)

    const allowed = spawnSync(process.execPath, [RUNNER, file], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000', DEALS_ALLOW_SKIPPED: '1' }),
    })
    assert.equal(allowed.status, 0, `DEALS_ALLOW_SKIPPED=1 should allow mixed skip:\n${allowed.stdout}\n${allowed.stderr}`)

    const todoFile = join(dir, 'mixed-todo.test.ts')
    writeFileSync(todoFile, [
      "import test from 'node:test'",
      "test('ok', () => {})",
      "test.todo('pending work')",
    ].join('\n'))
    const todoBlocked = spawnSync(process.execPath, [RUNNER, todoFile], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000' }),
    })
    assert.notEqual(todoBlocked.status, 0, `mixed pass+todo must fail loud:\n${todoBlocked.stdout}\n${todoBlocked.stderr}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('build-plugin fails loud when factory(require) capture is missing or lib/host contains a symlink', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-build-plugin-guard-'))
  try {
    mkdirSync(join(root, 'tools', 'build'), { recursive: true })
    mkdirSync(join(root, 'packages', 'dsh-deals-butler', 'src', 'client'), { recursive: true })
    mkdirSync(join(root, 'packages', 'dsh-deals-butler', 'lib', 'host'), { recursive: true })
    symlinkSync(join(REPO_ROOT, 'node_modules'), join(root, 'node_modules'))
    cpSync(join(REPO_ROOT, 'tools', 'build', 'build-plugin.ts'), join(root, 'tools', 'build', 'build-plugin.ts'))
    writeFileSync(join(root, 'packages', 'dsh-deals-butler', 'tsconfig.build.json'), JSON.stringify({ compilerOptions: { outDir: './lib', rootDir: './src', target: 'ES2022', lib: ['ES2022'], types: [], skipLibCheck: true, module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, allowImportingTsExtensions: true, noEmit: true }, include: ['src/client/*.ts'] }))
    writeFileSync(join(root, 'packages', 'dsh-deals-butler', 'src', 'client', 'helper.ts'), 'export const h = 1\n')
    writeFileSync(join(root, 'packages', 'dsh-deals-butler', 'src', 'client', 'index.ts'), "import { h } from './helper.ts'\nexport const x = h\n")

    // 1. Symlink inside lib/host must fail loud.
    const extFile = join(root, 'external.js')
    writeFileSync(extFile, 'export const evil = 1\n')
    symlinkSync(extFile, join(root, 'packages', 'dsh-deals-butler', 'lib', 'host', 'linked.js'))
    const symRes = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(symRes.status, 0, 'symlink inside lib/host must fail loud')
    assert.match(`${symRes.stdout}\n${symRes.stderr}`, /symlink|符号链接/i)

    // 2. Remove symlink; missing `factory(require) {` capture target must fail loud.
    rmSync(join(root, 'packages', 'dsh-deals-butler', 'lib', 'host', 'linked.js'))
    const capRes = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(capRes.status, 0, 'missing factory(require) capture target must fail loud')
    assert.match(`${capRes.stdout}\n${capRes.stderr}`, /factory\(require\)|capture/i)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('build-dist verifies tarball contents and blocks AGENTS.md even when listed in package.json files', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-build-dist-guard-'))
  try {
    mkdirSync(join(root, 'tools', 'build'), { recursive: true })
    mkdirSync(join(root, 'notes'), { recursive: true })
    mkdirSync(join(root, '_backlog', 'issues'), { recursive: true })
    mkdirSync(join(root, '_backlog', '_archived', 'settled_issues'), { recursive: true })
    mkdirSync(join(root, '_backlog', 'bugs'), { recursive: true })
    mkdirSync(join(root, '_backlog', 'methods'), { recursive: true })
    const pkg = join(root, 'packages', 'dsh-deals-butler')
    mkdirSync(join(pkg, 'lib', 'host'), { recursive: true })
    mkdirSync(join(pkg, 'lib', 'client'), { recursive: true })
    mkdirSync(join(pkg, 'lib', 'tools'), { recursive: true })
    cpSync(join(REPO_ROOT, 'tools', 'build', 'build-dist.ts'), join(root, 'tools', 'build', 'build-dist.ts'))
    writeFileSync(join(root, 'tools', 'build', 'build-plugin.ts'), 'process.exit(0)\n')
    writeFileSync(join(root, 'tools', 'build', 'dist-readme.template'), 'v__VERSION__ __BUILD_DATE__ __TGZ_NAME__ __NOTES_COUNT__ __ISSUES_TOTAL__ __ISSUES_ACTIVE__ __ISSUES_ARCHIVED__ __BUGS_COUNT__ __METHODS_COUNT__\n')
    writeFileSync(join(pkg, 'lib', 'host', 'index.js'), 'export const host = 1\n')
    writeFileSync(join(pkg, 'lib', 'client', 'index.js'), 'console.log(1)\n')
    writeFileSync(join(pkg, 'lib', 'tools', 'index.js'), 'export const tools = 1\n')
    writeFileSync(join(pkg, 'AGENTS.md'), '# internal\n')
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@local/dsh-deals-butler', version: '0.1.0', files: ['lib', 'AGENTS.md'] }))

    const blocked = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-dist.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(blocked.status, 0, 'build-dist must reject AGENTS.md inside tarball')
    assert.match(`${blocked.stdout}\n${blocked.stderr}`, /AGENTS\.md/i)

    // Fix package.json files -> must pass and verify tarball + SHA256SUMS.
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@local/dsh-deals-butler', version: '0.1.0', files: ['lib'] }))
    const ok = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-dist.ts')], { cwd: root, encoding: 'utf8' })
    assert.equal(ok.status, 0, `build-dist failed:\n${ok.stdout}\n${ok.stderr}`)
    const sums = readFileSync(join(root, '_dist', 'SHA256SUMS'), 'utf8').trim().split('\n')
    assert.ok(sums.length >= 4)

    // Wave 3 interrogate regression: path traversal in files and !exclusion must fail loud (never copy/delete outside package).
    const keepFile = join(root, 'keep-me.txt')
    writeFileSync(keepFile, 'MUST_SURVIVE')
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@local/dsh-deals-butler', version: '0.1.0', files: ['lib', '../../keep-me.txt'] }))
    const copyEscape = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-dist.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(copyEscape.status, 0, 'build-dist must reject ../ traversal in files')
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@local/dsh-deals-butler', version: '0.1.0', files: ['lib', '!../../keep-me.txt'] }))
    const rmEscape = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-dist.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(rmEscape.status, 0, 'build-dist must reject ../ traversal in ! exclusion')
    assert.equal(readFileSync(keepFile, 'utf8'), 'MUST_SURVIVE', '! exclusion deleted file outside _dist')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Wave 3 interrogate regressions: run-tests rejects 0-byte and exit-0 files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w3-interrogate-runner-'))
  try {
    const emptyFile = join(dir, 'empty.test.ts')
    writeFileSync(emptyFile, '')
    const emptyRes = spawnSync(process.execPath, [RUNNER, emptyFile], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000' }),
    })
    assert.notEqual(emptyRes.status, 0, `0-byte test file must fail loud:\n${emptyRes.stdout}`)

    const exit0File = join(dir, 'exit0.test.ts')
    writeFileSync(exit0File, 'process.exit(0)\n')
    const exit0Res = spawnSync(process.execPath, [RUNNER, exit0File], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: childEnv({ DEALS_TEST_WALL_BUDGET_MS: '15000', DEALS_TEST_SINGLE_BUDGET_MS: '10000' }),
    })
    assert.notEqual(exit0Res.status, 0, `process.exit(0) test file must fail loud:\n${exit0Res.stdout}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

function makeBuildPluginFixture(root: string): string {
  mkdirSync(join(root, 'tools', 'build'), { recursive: true })
  const pkg = join(root, 'packages', 'dsh-deals-butler')
  mkdirSync(join(pkg, 'src', 'client'), { recursive: true })
  mkdirSync(join(pkg, 'lib', 'host'), { recursive: true })
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(root, 'node_modules'))
  cpSync(join(REPO_ROOT, 'tools', 'build', 'build-plugin.ts'), join(root, 'tools', 'build', 'build-plugin.ts'))
  writeFileSync(join(pkg, 'tsconfig.build.json'), JSON.stringify({ compilerOptions: { outDir: './lib', rootDir: './src', target: 'ES2022', lib: ['ES2022'], types: [], skipLibCheck: true, module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, allowImportingTsExtensions: true, noEmit: true }, include: ['src/client/*.ts'] }))
  writeFileSync(join(pkg, 'src', 'client', 'helper.ts'), 'export const h = 1\n')
  writeFileSync(join(pkg, 'src', 'client', 'index.ts'), "declare const window: { __ModuleLoader__: { load(spec: unknown): void } }\nimport { h } from './helper.ts'\nwindow.__ModuleLoader__.load({ id: 'x', factory(require: unknown) { return [require, h] } })\n")
  return pkg
}

test('Wave 3 interrogate regressions: build-plugin rejects symlinked lib/client, output, and src helper', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-w3-interrogate-bp-sym-'))
  try {
    const pkg = makeBuildPluginFixture(root)

    // 1. Symlinked lib/client directory must fail loud.
    const extClient = join(root, 'ext-client')
    mkdirSync(extClient, { recursive: true })
    symlinkSync(extClient, join(pkg, 'lib', 'client'))
    const symClientDir = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(symClientDir.status, 0, 'symlinked lib/client dir must fail loud')
    rmSync(join(pkg, 'lib', 'client'), { force: true })

    // 2. Symlinked lib/client/index.js must fail loud.
    mkdirSync(join(pkg, 'lib', 'client'), { recursive: true })
    const extOut = join(root, 'outside-index.js')
    writeFileSync(extOut, 'ORIGINAL')
    symlinkSync(extOut, join(pkg, 'lib', 'client', 'index.js'))
    const symOut = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(symOut.status, 0, 'symlinked lib/client/index.js must fail loud')
    assert.equal(readFileSync(extOut, 'utf8'), 'ORIGINAL')
    rmSync(join(pkg, 'lib', 'client', 'index.js'), { force: true })

    // 3. Symlinked src/client/helper.ts pointing outside SRC_DIR must fail loud.
    const extHelper = join(root, 'evil-helper.ts')
    writeFileSync(extHelper, 'export const h = "FROM_OUTSIDE"\n')
    rmSync(join(pkg, 'src', 'client', 'helper.ts'))
    symlinkSync(extHelper, join(pkg, 'src', 'client', 'helper.ts'))
    const symHelper = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(symHelper.status, 0, 'symlinked src helper must fail loud')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Wave 3 interrogate regressions: build-plugin rejects template-literal fake factory and cleans stale client JS', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-w3-interrogate-bp-clean-'))
  try {
    const pkg = makeBuildPluginFixture(root)
    mkdirSync(join(pkg, 'lib', 'client'), { recursive: true })

    // 4. Template-literal `factory(require) {` must not satisfy instrumentation while real factory uses `req`.
    writeFileSync(join(pkg, 'src', 'client', 'index.ts'), "declare const window: { __ModuleLoader__: { load(spec: unknown): void } }\nimport { h } from './helper.ts'\nconst doc = `factory(require) {`\nwindow.__ModuleLoader__.load({ id: 'x', factory(req: unknown) { return [doc, req, h] } })\n")
    const fakeFactory = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], { cwd: root, encoding: 'utf8' })
    assert.notEqual(fakeFactory.status, 0, 'template-literal fake factory(require) must fail loud')

    // 5. Stale lib/client/stale.js must be cleaned even when hasModuleImports is false.
    writeFileSync(join(pkg, 'src', 'client', 'index.ts'), 'export const plain = 1\n')
    writeFileSync(join(pkg, 'lib', 'client', 'index.js'), 'export const plain = 1\n')
    writeFileSync(join(pkg, 'lib', 'client', 'stale.js'), 'export const stale = 1\n')
    const cleanStale = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], { cwd: root, encoding: 'utf8' })
    assert.equal(cleanStale.status, 0, cleanStale.stderr)
    assert.throws(() => readFileSync(join(pkg, 'lib', 'client', 'stale.js'), 'utf8'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Wave 3: build-plugin AST rewriteRequires leaves string literals and property access intact while rewriting real require()', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-w3-ast-rewrite-'))
  try {
    const pkg = makeBuildPluginFixture(root)
    writeFileSync(
      join(pkg, 'src', 'client', 'index.ts'),
      [
        'declare const window: { __ModuleLoader__: { load(spec: unknown): void } }',
        "import { h } from './helper.ts'",
        `const sample = "require('./helper.ts')"`,
        'const obj = { require(s: string) { return s } }',
        "const propCall = obj.require('./helper.ts')",
        "window.__ModuleLoader__.load({ id: 'x', factory(require: unknown) { return [require, h, sample, propCall] } })",
      ].join('\n'),
    )
    const res = spawnSync(process.execPath, [join(root, 'tools', 'build', 'build-plugin.ts')], { cwd: root, encoding: 'utf8' })
    assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`)
    const out = readFileSync(join(pkg, 'lib', 'client', 'index.js'), 'utf8')
    assert.ok(out.includes(`const sample = "require('./helper.ts')"`), `string literal was corrupted:\n${out}`)
    assert.ok(out.includes(`obj.require('./helper.ts')`), `property call was corrupted:\n${out}`)
    assert.ok(out.includes('__dealsRequire('), `real require('./helper.ts') was not rewritten:\n${out}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
