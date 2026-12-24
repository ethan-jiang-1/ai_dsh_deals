import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DATA_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DATA_DIR, { asOf: '2026-12-21', demo: true })
const STANDALONE_SNAPSHOT: Record<string, unknown> = {
  ...rawSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: DEMO_DATA_DIR,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(DEMO_DATA_DIR),
    autoCreateAllowed: true,
  },
}

function loadClient(lang: 'zh' | 'en') {
  const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')
  const dict: Record<string, unknown> = lang === 'en' ? en : zh
  const t = (key: string) => {
    const parts = key.split('.')
    let cur: unknown = dict
    for (const p of parts) {
      cur = (cur && typeof cur === 'object') ? (cur as Record<string, unknown>)[p] : undefined
    }
    return typeof cur === 'string' ? cur : key
  }
  let definition: { factory: (req: (n: string) => unknown) => Record<string, unknown> } | undefined
  vm.runInNewContext(bundleSource, {
    window: { __ModuleLoader__: { load(value: typeof definition) { definition = value } }, innerWidth: 1440, innerHeight: 900 },
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition!.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  }) as {
    apply: (ctx: Record<string, unknown>) => void
    fusionStore: { setSnapshotData: (s: unknown) => void }
    connectorStore: { openConfigHub: (tab: string) => void }
    connectorApi: { BOSS_BANNED_JARGON: string[] }
  }
  const regs: Array<{ opts: { name: string; key?: string }; comp: unknown; disposed: boolean }> = []
  const disposers: Array<() => void> = []
  const ctx = {
    effect(fn: () => unknown) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d as () => void)
    },
    get() { return undefined },
    inject() { return { dispose() {} } },
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_name: string, fn: () => unknown) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d as () => void)
      },
      register(opts: { name: string; key?: string }, comp: unknown) {
        const entry = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }), subscribe: () => () => {} },
      selectPanel() {},
    },
  }
  plugin.apply(ctx)
  return {
    plugin,
    t,
    regs,
    hubComp: () => regs.find((r) => !r.disposed && r.opts.name === 'main' && r.opts.key === 'deals-config-hub')?.comp,
    auditToolview: () => regs.find((r) => !r.disposed && r.opts.name === 'tool.call.toolview' && r.opts.key === 'deals_audit_workflow')?.comp,
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

function extractArchetypeHub(html: string): string {
  const start = html.indexOf('data-testid="archetype-hub-view"')
  if (start < 0) return ''
  const after = html.slice(start)
  const end = after.indexOf('data-testid="archetype-hub-end"')
  return end > 0 ? after.slice(0, end) : after
}

function stripConsultantDrawer(html: string): string {
  return html.replace(/<details[^>]*data-testid="archetype-consultant-drawer"[\s\S]*?<\/details>/g, '')
}

function hasCjk(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text)
}

test('Tab 3 shows multi-role workflow summary badges in boss view (zero jargon, EN zero CJK) and wave/gate table in consultant drawer', () => {
  const zhEnv = loadClient('zh')
  const enEnv = loadClient('en')
  try {
    // Verify locales parity for new multi-role keys
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort(), 'zh and en locale top-level keys must match')

    zhEnv.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    zhEnv.plugin.connectorStore.openConfigHub('rules')
    const hubZh = zhEnv.hubComp()
    assert.ok(hubZh)
    const htmlZh = renderToStaticMarkup(React.createElement(hubZh, { t: zhEnv.t }))

    const hubOnlyZh = extractArchetypeHub(htmlZh)
    const bossHtmlZh = stripConsultantDrawer(hubOnlyZh)
    assert.match(bossHtmlZh, /data-testid="archetype-v2-wf-summary"/, 'boss view should show compact v2 workflow summary badge')
    for (const term of zhEnv.plugin.connectorApi.BOSS_BANNED_JARGON) {
      assert.equal(bossHtmlZh.includes(term), false, `boss view leaked banned jargon: ${term}`)
    }
    assert.match(hubOnlyZh, /data-testid="consultant-v2-wf-table"/, 'consultant drawer should show wave/role/gate matrix')
    assert.match(hubOnlyZh, /invariant/, 'consultant drawer should show invariant lock badge')
    assert.match(hubOnlyZh, /policy/, 'consultant drawer should show policy lock badge')

    enEnv.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    enEnv.plugin.connectorStore.openConfigHub('rules')
    const hubEn = enEnv.hubComp()
    assert.ok(hubEn)
    const htmlEn = renderToStaticMarkup(React.createElement(hubEn, { t: enEnv.t }))
    const bossHtmlEn = stripConsultantDrawer(extractArchetypeHub(htmlEn))
    const textOnlyEn = bossHtmlEn.replace(/<[^>]+>/g, ' ')
    assert.equal(hasCjk(textOnlyEn), false, `EN boss view leaked CJK characters`)
  } finally {
    zhEnv.disposeAll()
    enEnv.disposeAll()
  }
})

test('deals_audit_workflow toolview registers and renders pending, completed, escalated, degraded, and error states with zero jargon', () => {
  const zhEnv = loadClient('zh')
  const enEnv = loadClient('en')
  try {
    const tvZh = zhEnv.auditToolview()
    const tvEn = enEnv.auditToolview()
    assert.ok(tvZh, 'deals_audit_workflow tool.call.toolview must be registered')
    assert.ok(tvEn)

    const pendingHtml = renderToStaticMarkup(React.createElement(tvZh, {
      t: zhEnv.t,
      phase: 'start',
      toolName: 'deals_audit_workflow',
      block: {},
    }))
    assert.match(pendingHtml, /dbt-tv-pending/)

    const baseMeta = {
      schemaVersion: 1,
      kind: 'workflow-audit',
      workflowId: 'wf-composite-parallel-audit',
      title: '混合大单多角色并行锁约与毛利复核',
      mode: 'live',
      verdict: '待核实',
      asOf: '2026-12-24',
      quarter: '2026Q4',
      evidenceRouteCompatible: true,
      headline: '已完成 4 步核查',
      humanApprovalNeeded: false,
      roles: [
        { stepId: 'scope-lock-audit', roleId: 'scope-auditor', titleZh: '拆包与锁约审校', kind: 'llm-subagent', wave: 0, status: 'completed', attempts: 1 },
      ],
      gateSummary: { total: 4, passed: 3, retried: 1, downgraded: 0, escalated: 0, blocked: 0 },
      evidenceChips: [
        { evidenceId: 'ev_1234567890abcdef1234', kind: 'document', file: '原始资料/合同.md', locator: '第1段', excerpt: '锁定条款', verified: true },
      ],
    }

    for (const status of ['completed', 'clarified', 'escalated', 'degraded', 'error'] as const) {
      const html = renderToStaticMarkup(React.createElement(tvZh, {
        t: zhEnv.t,
        phase: 'result',
        toolName: 'deals_audit_workflow',
        block: {
          isError: status === 'error',
          meta: status === 'error' ? undefined : { ...baseMeta, status, humanApprovalNeeded: status === 'escalated' },
          content: [{ type: 'text', text: 'raw fallback text' }],
        },
      }))
      assert.match(html, /data-testid="deals-audit-workflow-tv"|dbt-tv-error/)
      for (const term of zhEnv.plugin.connectorApi.BOSS_BANNED_JARGON) {
        assert.equal(html.includes(term), false, `toolview (${status}) leaked banned jargon: ${term}`)
      }
      if (status !== 'error') {
        assert.match(html, /原始资料\/合同\.md/, `toolview (${status}) should show evidence chip`)
      }
    }

    const enCompleted = renderToStaticMarkup(React.createElement(tvEn, {
      t: enEnv.t,
      phase: 'result',
      toolName: 'deals_audit_workflow',
      block: {
        meta: { ...baseMeta, status: 'completed', title: 'Composite Deal Review', headline: '4 steps finished', roles: [{ ...baseMeta.roles[0], titleZh: 'Scope Check' }], evidenceChips: [] },
        content: [],
      },
    }))
    assert.equal(hasCjk(enCompleted.replace(/<[^>]+>/g, ' ')), false, 'EN audit toolview must contain zero CJK')
  } finally {
    zhEnv.disposeAll()
    enEnv.disposeAll()
  }
})
