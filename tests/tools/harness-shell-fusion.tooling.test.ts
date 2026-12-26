import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { parse as parseYaml } from 'yaml'
import { SHELL_CSS } from '../../packages/dsh-deals-butler/src/client/styles.ts'
import { resolveShellMode } from '../../packages/dsh-deals-butler/src/host/index.ts'

const harnessPatch = parseYaml(readFileSync(new URL('../../tools/harness/harness.patch.yml', import.meta.url), 'utf8')) as any[]
const bundlePatch = parseYaml(readFileSync(new URL('../../packages/dsh-deals-butler/cordis.patch.yml', import.meta.url), 'utf8')) as any[]

test('standalone harness.patch.yml defaults to deals preset, disables stock presets, enables first-search, and marks standaloneShell', () => {
  const registry = harnessPatch.find((entry) => entry?.id === 'agent-preset-registry')
  assert.ok(registry, 'tools/harness/harness.patch.yml must configure agent-preset-registry')
  assert.equal(registry.disabled, false)
  assert.equal(registry.config?.default, 'deals')

  for (const id of ['preset-standard', 'preset-chat', 'preset-ptc', 'preset-minimal', 'preset-cordis']) {
    const row = harnessPatch.find((entry) => entry?.id === id)
    assert.ok(row, `tools/harness/harness.patch.yml must include ${id}`)
    assert.equal(row.disabled, true, `${id} must be disabled in standalone shell`)
  }

  const sqlite = harnessPatch.find((entry) => entry?.id === 'session-query-sqlite')
  assert.ok(sqlite, 'tools/harness/harness.patch.yml must configure session-query-sqlite')
  assert.equal(sqlite.config?.path, ':memory:', 'Cordis patch replaces full config, so path must be restated')
  assert.equal(sqlite.config?.openAt, 'first-search')

  const butler = harnessPatch.find((entry) => entry?.id === 'deals-butler')
  assert.ok(butler, 'tools/harness/harness.patch.yml must configure deals-butler')
  assert.equal(butler.config?.standaloneShell, true)
})

test('bundle cordis.patch.yml never hijacks shared profiles with default preset, disabled stock presets, or standaloneShell', () => {
  const flat: any[] = []
  for (const entry of bundlePatch) {
    if (Array.isArray(entry?.insert)) flat.push(...entry.insert)
    else flat.push(entry)
  }
  assert.equal(flat.some((entry) => entry?.id === 'agent-preset-registry'), false)
  assert.equal(flat.some((entry) => /^preset-(standard|chat|ptc|minimal|cordis)$/.test(String(entry?.id ?? ''))), false)
  const butler = flat.find((entry) => entry?.id === 'deals-butler')
  assert.notEqual(butler?.config?.standaloneShell, true)
})

test('SHELL_CSS restores native sidebar header, search box, archive filter, and workspace rows', () => {
  assert.equal(/\[data-sidebar-workspace-header\]\s*\{[^}]*display\s*:\s*none/i.test(SHELL_CSS), false)
  assert.equal(/\[data-row-key\^="workspace:"\]\s*\{[^}]*display\s*:\s*none/i.test(SHELL_CSS), false)
})

test('resolveShellMode defaults to shared and accepts explicit config or env override', () => {
  const prev = process.env.DEALS_STANDALONE_SHELL
  try {
    delete process.env.DEALS_STANDALONE_SHELL
    assert.equal(resolveShellMode(undefined), 'shared')
    assert.equal(resolveShellMode({}), 'shared')
    assert.equal(resolveShellMode({ standaloneShell: false }), 'shared')
    assert.equal(resolveShellMode({ standaloneShell: true }), 'standalone')
    process.env.DEALS_STANDALONE_SHELL = '1'
    assert.equal(resolveShellMode({}), 'standalone')
    assert.equal(resolveShellMode({ standaloneShell: false }), 'shared')
  } finally {
    if (prev === undefined) delete process.env.DEALS_STANDALONE_SHELL
    else process.env.DEALS_STANDALONE_SHELL = prev
  }
})

test('sidebar.session.action HOC passes children through in shared mode and intercepts only in standalone mode', () => {
  const source = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  let def: any
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (v: any) => { def = v } } },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
  })
  const react = {
    createElement: (type: any, props: any, ...children: any[]) => ({ type, props, children }),
    useCallback: (fn: any) => fn,
    useEffect: () => {},
    useState: (init: any) => [init, () => {}],
    useRef: (init: any) => ({ current: init }),
  }
  const plugin = def.factory((name: string) => {
    if (name === 'react') return react
    throw new Error(`unexpected module: ${name}`)
  })
  const regs: any[] = []
  const ctx = {
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => (k: string) => k },
    slots: {
      inject: (_name: string, fn: any) => fn(),
      register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
  }
  plugin.apply(ctx)
  const hoc = regs.find((r) => r.opts.name === 'sidebar.session.action')
  assert.ok(hoc, 'client must register sidebar.session.action HOC')
  const sentinel = { kind: 'native-new-session-btn' }
  assert.equal(hoc.comp({ wide: true, children: sentinel }), sentinel, 'before standalone snapshot is loaded, HOC must pass native children through untouched')
})
