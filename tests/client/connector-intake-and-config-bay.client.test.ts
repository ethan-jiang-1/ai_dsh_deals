import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { friendlyFileTitle } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { collectSnapshotSources } from '../../packages/dsh-deals-butler/src/client/snapshot-summary.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'

function stripCollapsedRawPathsBody(html: string): string {
  return html.replace(
    /(<details[^>]*data-testid="lineage-raw-paths"[^>]*>[\s\S]*?<\/summary>)[\s\S]*?(<\/details>)/g,
    '$1$2',
  )
}

function maskFixtureDocTitles(text: string, snapshot: Parameters<typeof collectSnapshotSources>[0]): string {
  let out = text
  for (const doc of collectSnapshotSources(snapshot).docs) {
    const title = friendlyFileTitle(doc.file, doc.kind, true)
    if (title) out = out.replaceAll(title, '')
  }
  return out
}

const require = createRequire(import.meta.url)
const React = require('react')

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = resolve(repoRoot, 'deals-workspace/生意管家')
const bundleSource = readFileSync(new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url), 'utf8')

const rawSnapshot = await buildHomeSnapshot(demoDataDir, { asOf: '2026-12-18', demo: true })
const STANDALONE_SNAPSHOT: any = {
  ...rawSnapshot,
  ok: true,
  shellMode: 'standalone',
  workspaceBinding: {
    dataDir: demoDataDir,
    sharedViaEnv: true,
    expectedWorkspaceDir: dirname(demoDataDir),
    autoCreateAllowed: true,
  },
}

const EXPECTED_BANNED_TERMS = [
  'MCP', 'CLI', 'BigInt', '血缘', 'Schema', 'streamable-http', '${credential:',
  '放行', '写拦', '.json', '.csv', 'CRM', '锚点', '全库', '搬迁',
  '实体别名', '跨源仲裁', '缺口 #3A', 'Codex', 'Claude Code', '@deepseek-ai/',
]

function loadClientPlugin(options: { lang?: 'zh' | 'en' } = {}) {
  const dict: Record<string, any> = options.lang === 'en' ? en : zh
  const t = (key: string) => {
    const parts = key.split('.')
    let cur: any = dict
    for (const p of parts) cur = cur?.[p]
    return typeof cur === 'string' ? cur : key
  }
  let definition: any
  const windowObj = {
    __ModuleLoader__: { load(value: any) { definition = value } },
    addEventListener() {},
    removeEventListener() {},
    innerWidth: 1440,
    innerHeight: 900,
  }
  vm.runInNewContext(bundleSource, {
    window: windowObj,
    fetch: async () => new Response('{}', { status: 200 }),
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  })
  const plugin = definition.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
  const regs: Array<{ opts: any; comp: any; disposed: boolean }> = []
  const disposers: Array<() => void> = []
  const ctx: any = {
    effect(fn: any) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    },
    get() { return undefined },
    inject() {},
    locale: { register: () => () => {}, bind: () => t },
    slots: {
      inject(_name: string, fn: any) {
        const d = fn()
        if (typeof d === 'function') disposers.push(d)
      },
      register(opts: any, comp: any) {
        const entry = { opts, comp, disposed: false }
        regs.push(entry)
        return () => { entry.disposed = true }
      },
    },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
  }
  plugin.apply(ctx)
  const activeRegs = () => regs.filter((r) => !r.disposed)
  const disposeAll = () => { for (const d of disposers.splice(0)) d() }
  return { plugin, ctx, t, activeRegs, disposeAll }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}

function assertNoBannedJargon(text: string, label: string, banned: readonly string[]) {
  const lower = text.toLowerCase()
  for (const term of banned) {
    assert.equal(lower.includes(term.toLowerCase()), false, `${label} leaked banned boss jargon "${term}" in: ${text.slice(0, 260)}`)
  }
}

test('Issue 02 Layer A: plugin exposes connectorStore, connectorApi, 27 shared static slots, and strictly isolates shared profiles', () => {
  const env = loadClientPlugin()
  assert.ok(env.plugin.connectorStore, 'plugin must expose connectorStore')
  assert.ok(env.plugin.connectorApi, 'plugin must expose connectorApi')
  const banned: string[] = env.plugin.connectorApi.BOSS_BANNED_JARGON
  assert.equal(banned.length, 21, 'BOSS_BANNED_JARGON must cover all 21 banned terms')
  for (const term of EXPECTED_BANNED_TERMS) {
    assert.ok(banned.includes(term), `missing banned term ${term}`)
  }

  // Shared mode keeps only 1 left-sidebar primary nav item (管家设置 mounts dynamically only in standalone)
  const panellistItems = env.activeRegs().filter((r) => r.opts.name === 'sidebar.panellist')
  assert.equal(panellistItems.length, 1, 'shared mode must keep only deals panellist item')
  assert.equal(panellistItems[0].opts.id, 'deals')

  // Single root shell.overlay slot registered (27 static shared-safe slots)
  assert.equal(env.activeRegs().filter((r) => r.opts.name === 'shell.overlay' && r.opts.id === 'deals-connector-overlay').length, 1)
  assert.equal(env.activeRegs().length, 27)

  // Shared mode: overlay stays null and Seam #1/#2 extensions remain empty
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, shellMode: 'shared' })
  env.plugin.connectorStore.openCommonIntake()
  const overlayReg = env.activeRegs().find((r) => r.opts.name === 'shell.overlay' && r.opts.id === 'deals-connector-overlay')!
  assert.equal(renderToStaticMarkup(React.createElement(overlayReg.comp, { t: env.t })), '')
  const sharedExt = env.plugin.fusionStore.getSnapshot().seamExtensions
  assert.equal(sharedExt?.extraSources?.length ?? 0, 0)
  assert.equal(sharedExt?.inputMenuSourcesSection ?? null, null)
})

test('Issue 02 Layer A: Layer 1 seams and Layer 2 common intake pass 21-term zero-jargon boss gate', () => {
  const env = loadClientPlugin({ lang: 'zh' })
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  env.plugin.connectorStore.seedDemoConnectedState()
  const banned = env.plugin.connectorApi.BOSS_BANNED_JARGON

  // Layer 1: Hero inline prompt (Seam #2) & standalone panellist trailing dot
  const dockReg = env.activeRegs().find((r) => r.opts.name === 'conversation.input.dock' && r.opts.id === 'deals-intent-dock')!
  const heroHtml = renderToStaticMarkup(React.createElement(dockReg.comp, {
    sessionId: 's-blank',
    t: env.t,
    useSessions: (sel: any) => sel({ byId: { 's-blank': { blank: true, projectionValues: { agentPreset: 'deals' } } } }),
    useSession: (sel: any) => sel({ blank: true }),
    useInput: (sel: any) => sel({ draft: '' }),
  }))
  assertNoBannedJargon(stripTags(heroHtml), 'Layer 1 hero dock', banned)
  assert.match(heroHtml, /万元/)

  // Layer 2: Common Intake 3x2 grid + collapsed-path LineageCardView inside full-width deals-config-hub
  env.plugin.connectorStore.openCommonIntake()
  const hubReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub')!
  assert.ok(hubReg, 'standalone mode must register full-width deals-config-hub main panel')
  const layer2Html = renderToStaticMarkup(React.createElement(hubReg.comp, { t: env.t }))
  const layer2WithoutRaw = stripCollapsedRawPathsBody(layer2Html)
  assertNoBannedJargon(stripTags(layer2WithoutRaw), 'Layer 2 common intake', banned)
  for (const app of ['腾讯文档', '企业微信', '飞书', '钉钉', '腾讯会议']) {
    assert.ok(layer2Html.includes(app), `Layer 2 must include ${app}`)
  }
  assert.equal(layer2Html.includes('Notion'), false, 'Layer 2 must omit Notion')
  assert.equal(layer2Html.includes('Linear'), false, 'Layer 2 must omit Linear')
  assert.match(layer2Html, /查看接入向导/)
  assert.match(layer2Html, /高级配置舱/)

  // English mode Layer 2 has zero CJK UI chrome leaks (aside from user-authored doc titles & collapsed raw paths)
  const enEnv = loadClientPlugin({ lang: 'en' })
  enEnv.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  enEnv.plugin.connectorStore.seedDemoConnectedState()
  enEnv.plugin.connectorStore.openCommonIntake()
  const enHubReg = enEnv.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub')!
  const enL2Html = stripCollapsedRawPathsBody(renderToStaticMarkup(React.createElement(enHubReg.comp, { t: enEnv.t })))
  const enL2Text = maskFixtureDocTitles(stripTags(enL2Html), STANDALONE_SNAPSHOT)
  assert.equal(/[\u4e00-\u9fff]/.test(enL2Text.replace(/生意管家/g, '')), false, `EN Layer 2 leaked CJK: ${enL2Text.slice(0, 300)}`)
})

test('Issue 02 Layer A: Layer 3 AI Concierge secret block, proposal dry-run + undo, vendor brief, and IT 4-tab console', () => {
  const env = loadClientPlugin({ lang: 'zh' })
  env.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
  env.plugin.connectorStore.seedDemoConnectedState()
  const cs = env.plugin.connectorStore

  // Perspective A: AI Concierge secret interception blocks zero-byte-to-LLM
  const beforeCount = cs.getSnapshot().aiMessages.length
  const secretRes = cs.submitAiPrompt('帮我接入，key 是 sk-live-secret123456')
  assert.equal(secretRes.blocked, true)
  assert.equal(cs.getSnapshot().aiMessages.length, beforeCount, 'secret prompt must NOT be added to AI conversation')
  assert.ok(cs.getSnapshot().aiSecretError)

  // Change Proposal Card: default clean empty state (null); opt-in loadDemoProposal shows card without mutating sources; confirm applies + 3-row dry-run; undo rolls back
  const beforeActive = cs.getActiveSourceCount()
  assert.equal(cs.getSnapshot().pendingProposal, null, 'initial AI Concierge must default to clean empty state')
  cs.loadDemoProposal()
  assert.ok(cs.getSnapshot().pendingProposal, 'explicit loadDemoProposal populates read-only demo Change Proposal card')
  assert.equal(cs.getActiveSourceCount(), beforeActive)
  cs.confirmPendingProposal()
  assert.equal(cs.getActiveSourceCount(), beforeActive, 'demo preview template must NOT inflate active connected source count')
  assert.equal(cs.getSnapshot().custom.find((c: { serverName: string; demoPreview?: boolean }) => c.serverName === 'yonyou_fin')?.demoPreview, true)
  assert.equal(cs.getSnapshot().lastDryRunRows.length, 3, 'post-apply renders 3-row local snapshot preview')
  assert.equal(cs.getSnapshot().undoStack.length, 1)
  cs.undoLastChange()
  assert.equal(cs.getActiveSourceCount(), beforeActive, 'undo rolls back source count exactly')
  assert.equal(cs.getSnapshot().custom.find((c: { serverName: string }) => c.serverName === 'yonyou_fin'), undefined)

  // Vendor read-only brief for no-API SMEs
  const brief = cs.generateVendorReadonlyBrief()
  assert.match(brief, /只读/)
  assert.match(brief, /周五/)

  // Render Layer 3 AI Concierge and IT Console 4 tabs inside full-width deals-config-hub
  cs.openConfigBay('ai')
  const hubReg = env.activeRegs().find((r) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub')!
  const aiHtml = renderToStaticMarkup(React.createElement(hubReg.comp, { t: env.t }))
  assert.doesNotMatch(aiHtml, /data-testid="config-hub-return-btn"/, 'direct left-nav visit to Hub has no modal return button')
  assert.match(aiHtml, /配置向导预览（演示样例）/)
  assert.match(aiHtml, /本地静态预览/)

  for (const tab of ['systems', 'mapping', 'conflicts', 'firewall'] as const) {
    cs.setConfigTab(tab)
    cs.setConfigPerspective('it')
    const html = renderToStaticMarkup(React.createElement(hubReg.comp, { t: env.t }))
    if (tab === 'systems') {
      assert.match(html, /Tier 1/)
      assert.match(html, /Tier 2/)
      assert.match(html, /Notion/)
      assert.match(html, /Linear/)
    } else if (tab === 'mapping') {
      assert.match(html, /数据源映射/)
      assert.match(html, /1,200/)
    } else if (tab === 'conflicts') {
      assert.match(html, /江北机场/)
      assert.match(html, /1,000/)
    } else if (tab === 'firewall') {
      assert.match(html, /真引擎拦截/)
      assert.match(html, /策略演练/)
      assert.match(html, /dsh-mcp-client/)
      assert.match(html, /maxInstructionBytes: 1/)
    }
  }
})

test('Issue 02 Layer A: buildRealConflict returns null on empty/non-demo snapshots, heroMeta avoids fake conflicts, and extractRealDryRunRows preserves cents & sign', async () => {
  const { buildRealConflict, extractRealDryRunRows } = await import('../../packages/dsh-deals-butler/src/client/connector-model.ts')
  assert.equal(buildRealConflict({ ok: true, asOf: '2027-01-10', overview: { weekOverWeek: { changes: [] } } }, 'prefer-newer-verified'), null)
  const env = loadClientPlugin({ lang: 'zh' })
  env.plugin.fusionStore.setSnapshotData({ ...STANDALONE_SNAPSHOT, overview: { ...STANDALONE_SNAPSHOT.overview, weekOverWeek: { changes: [] } } })
  env.plugin.connectorStore.seedDemoConnectedState()
  const meta = env.plugin.fusionStore.getSnapshot().seamExtensions.heroCardMetaByAnchor
  assert.equal(meta?.['OPP-1101']?.conflictNote, undefined, 'must not fabricate conflictNote when no real conflict exists')

  const rows = extractRealDryRunRows({
    overview: {
      collections: {
        items: [
          { contractId: 'HT-1', customer: 'A', dueDate: '2026-12-31', outstandingCents: 123456, overdue: false },
          { contractId: 'HT-2', customer: 'B', dueDate: '2026-12-31', outstandingCents: -10050, overdue: false },
        ],
      },
    },
  })
  assert.equal(rows[0].outstandingYuan, '¥1,234.56')
  assert.equal(rows[1].outstandingYuan, '-¥100.50')

  // P2-B: en.guideSandboxDesc must not leak banned term BigInt
  assertNoBannedJargon(en.guideSandboxDesc, 'EN Layer 1 guideSandboxDesc', env.plugin.connectorApi.BOSS_BANNED_JARGON)

  // Duplicate custom serverName rejected cleanly
  assert.equal(env.plugin.connectorStore.addCustomMcp({ serverName: 'dup_srv', url: 'https://dup.example.com/mcp' }).ok, true)
  assert.equal(env.plugin.connectorStore.addCustomMcp({ serverName: 'dup_srv', url: 'https://dup2.example.com/mcp' }).ok, false)
})
