import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { en, zh } from '../../packages/dsh-deals-butler/src/client/locales.ts'
import { buildArchetypeProjection, loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { createArchetypeRegistry } from '../../packages/dsh-deals-butler/src/engine/archetype-registry.ts'
import { evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { evaluateDealWithBlueprint } from '../../packages/dsh-deals-butler/src/engine/declarative-eval.ts'
import { formatCentsBig } from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { createArchetypeHubView } from '../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts'
import { createCustomizationStudio } from '../../packages/dsh-deals-butler/src/client/customization-view.ts'
import { createToolviewModule } from '../../packages/dsh-deals-butler/src/client/toolview.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createConfigHubView } from '../../packages/dsh-deals-butler/src/client/config-hub-view.ts'
import { createUiPrimitives, flattenLocale } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { find, hookReact, html, mount } from '../helpers/client-hooks.ts'

const require = createRequire(import.meta.url)
const React = require('react')

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEMO_DATA_DIR = resolve(REPO_ROOT, 'deals-workspace', '生意管家')
const rawSnapshot = await buildHomeSnapshot(DEMO_DATA_DIR, { asOf: '2026-12-24', demo: true })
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
    fetch: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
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
    connectorStore: {
      openConfigHub: (tab: string, perspective?: string, archetypeId?: string) => void
      getSnapshot: () => Record<string, unknown>
    }
    connectorApi: {
      BOSS_BANNED_JARGON: string[]
      WORKFLOW_BOSS_BANNED_JARGON?: string[]
    }
  }
  const regs: Array<{ opts: { name: string; key?: string; id?: string }; comp: unknown; disposed: boolean }> = []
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
      register(opts: { name: string; key?: string; id?: string }, comp: unknown) {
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
    deskComp: () => regs.find((r) => !r.disposed && r.opts.name === 'conversation.view' && r.opts.id === 'deals-session-desk')?.comp,
    auditToolview: () => regs.find((r) => !r.disposed && r.opts.name === 'tool.call.toolview' && r.opts.key === 'deals_audit_workflow')?.comp,
    disposeAll: () => { for (const d of disposers.splice(0)) d() },
  }
}

function stripConsultantDrawer(html: string): string {
  return html.replace(/<details[^>]*data-testid="archetype-consultant-drawer"[\s\S]*?<\/details>/g, '')
}

function hasCjk(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text)
}

test('Wave 3 & 4: Front-Desk renders V7.2 wave sign-off & zero config controls; Backstage Studio renders dark-slate topbar, 6+1 v2 charters, zero jargon, EN zero CJK', () => {
  const zhEnv = loadClient('zh')
  const enEnv = loadClient('en')
  try {
    // Must export expanded WORKFLOW_BOSS_BANNED_JARGON (21 + V7 terms)
    const wfBanned = zhEnv.plugin.connectorApi.WORKFLOW_BOSS_BANNED_JARGON
    assert.ok(Array.isArray(wfBanned) && wfBanned.length >= 35, 'WORKFLOW_BOSS_BANNED_JARGON must cover legacy 21 + V7 17 terms')

    // Front-Desk: deals_audit_workflow v2 wave sign-off card with zero config leak
    zhEnv.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    const tvZh = zhEnv.auditToolview()
    assert.ok(tvZh)
    const v2Html = renderToStaticMarkup(React.createElement(tvZh, {
      t: zhEnv.t,
      phase: 'result',
      toolName: 'deals_audit_workflow',
      inspect: () => {},
      block: {
        meta: {
          schemaVersion: 2,
          kind: 'workflow-audit',
          workflowId: 'wf-composite-parallel-audit',
          title: '混合大单多角色并行锁约与毛利复核',
          mode: 'live',
          status: 'degraded',
          verdict: '不能接',
          archetypeId: 'composite',
          dealId: 'DEAL-COMP-601',
          asOf: '2026-12-24',
          quarter: '2026Q4',
          ledgerSignature: '0123456789abcdef',
          dataDir: DEMO_DATA_DIR,
          evidenceRouteCompatible: true,
          headline: '发现未锁子包，已按保守实锁重算。',
          humanApprovalNeeded: false,
          roles: [
            { stepId: 'scope-lock-audit', roleId: 'scope-auditor', titleZh: '拆包与锁约审校', kind: 'llm-subagent', wave: 0, status: 'completed', attempts: 1 },
          ],
          steps: [
            {
              stepId: 'scope-lock-audit',
              roleId: 'scope-auditor',
              titleZh: '拆包与锁约审校',
              titleEn: 'Sub-package lock audit',
              kind: 'llm-subagent',
              wave: 0,
              status: 'completed',
              attempts: 2,
              allowedEvidenceScopes: ['原始资料/'],
              checks: [
                { checkId: 'c1', phase: 'exit', labelZh: '锁约声明须经原文核验', labelEn: 'Lock requires proof', lockLevel: 'invariant', severity: 'blocker', passed: false, action: 'downgrade-unverified' },
              ],
              retryStory: {
                firstAttemptIssueZh: '初审缺失原文页码',
                firstAttemptIssueEn: 'Missing locator',
                retriedNoteZh: '重查确认无签章原件',
                retriedNoteEn: 'Confirmed missing stamp',
                finalAction: 'downgrade-unverified',
              },
            },
          ],
          gateSummary: { total: 4, passed: 3, retried: 1, downgraded: 1, escalated: 0, blocked: 0, invariantTotal: 3, policyTotal: 1 },
          auditDelta: {
            preVerdict: '能接',
            postVerdict: '不能接',
            preNetProfitCents: '88780000',
            postNetProfitCents: '59630000',
            preventedOverstatementCents: '29150000',
            primaryUnit: 'bps',
            prePrimaryValue: '1020',
            postPrimaryValue: '685',
            flippedLocks: ['composite.subPackages.ops.lockedByContract'],
          },
          clarifyQuestions: [],
          evidenceChips: [],
        },
        content: [],
      },
    }))
    assert.match(v2Html, /data-testid="audit-delta-strip"/, 'v2 card must render anti-self-deception auditDelta strip')
    assert.match(v2Html, /data-testid="audit-open-desk-btn"/, 'v2 card must render inspect() desk CTA')
    assert.match(v2Html, /data-testid="audit-open-studio-link"/, 'v2 card must render subtle link to Backstage Studio')
    assert.doesNotMatch(v2Html, /<input[^>]+type="range"/, 'Front-Desk must leak zero config sliders')
    assert.doesNotMatch(v2Html, /data-testid="archetype-hub-view"/, 'Front-Desk must leak zero config hub grids')
    const v2Text = v2Html.replace(/<[^>]+>/g, ' ')
    for (const term of wfBanned) {
      assert.equal(v2Text.includes(term), false, `Front-Desk v2 leaked banned jargon: ${term}`)
    }

    // phase: 'start' renders preset wave skeleton from argsRaw instead of blank loading
    const startHtml = renderToStaticMarkup(React.createElement(tvZh, {
      t: zhEnv.t,
      phase: 'start',
      toolName: 'deals_audit_workflow',
      block: { argsRaw: JSON.stringify({ workflowId: 'wf-mfg-moq-tooling-audit' }) },
    }))
    assert.match(startHtml, /data-testid="audit-live-skeleton"/, 'phase=start must render live preset wave skeleton')
    assert.match(startHtml, /MOQ|定制生产/, 'phase=start skeleton must show actual workflow step titles')

    // Backstage Studio: dark-slate isolated topbar + direct archetypeId selection + 6+1 v2 charters
    zhEnv.plugin.connectorStore.openConfigHub('rules', undefined, 'milestone-mfg')
    assert.equal(zhEnv.plugin.connectorStore.getSnapshot().selectedArchetypeId, 'milestone-mfg')
    const hubZh = zhEnv.hubComp()
    assert.ok(hubZh)
    const studioHtmlZh = renderToStaticMarkup(React.createElement(hubZh, { t: zhEnv.t }))
    assert.match(studioHtmlZh, /data-testid="studio-mode-topbar"/, 'Backstage Studio must render unified topbar')
    assert.match(studioHtmlZh, /data-testid="studio-subtab-flow"/, 'Studio must render 3 clear sub-tabs')
    assert.match(studioHtmlZh, /data-testid="studio-subtab-formula"/)
    assert.match(studioHtmlZh, /data-testid="studio-subtab-customize"/)
    const hubStart = studioHtmlZh.indexOf('data-testid="archetype-hub-view"')
    const hubEnd = studioHtmlZh.indexOf('data-testid="archetype-hub-end"')
    const archSectionZh = hubStart >= 0 ? studioHtmlZh.slice(hubStart, hubEnd > hubStart ? hubEnd : undefined) : ''
    const topbarStart = studioHtmlZh.indexOf('data-testid="studio-mode-topbar"')
    const topbarEnd = studioHtmlZh.indexOf('</header>', Math.max(0, topbarStart))
    const topbarZh = topbarStart >= 0 && topbarEnd > topbarStart ? studioHtmlZh.slice(topbarStart, topbarEnd) : ''
    const bossStudioText = stripConsultantDrawer(`${topbarZh} ${archSectionZh}`).replace(/<[^>]+>/g, ' ')
    for (const term of wfBanned) {
      assert.equal(bossStudioText.includes(term), false, `Backstage Studio boss view leaked banned jargon: ${term}`)
    }

    // EN zero CJK in Studio topbar + archetype hub boss view
    enEnv.plugin.fusionStore.setSnapshotData(STANDALONE_SNAPSHOT)
    enEnv.plugin.connectorStore.openConfigHub('rules', undefined, 'milestone-mfg')
    const hubEn = enEnv.hubComp()
    assert.ok(hubEn)
    const studioHtmlEn = renderToStaticMarkup(React.createElement(hubEn, { t: enEnv.t }))
    const enHubStart = studioHtmlEn.indexOf('data-testid="archetype-hub-view"')
    const enHubEnd = studioHtmlEn.indexOf('data-testid="archetype-hub-end"')
    const enArchSection = enHubStart >= 0 ? studioHtmlEn.slice(enHubStart, enHubEnd > enHubStart ? enHubEnd : undefined) : ''
    const enTopStart = studioHtmlEn.indexOf('data-testid="studio-mode-topbar"')
    const enTopEnd = studioHtmlEn.indexOf('</header>', Math.max(0, enTopStart))
    const enTopbar = enTopStart >= 0 && enTopEnd > enTopStart ? studioHtmlEn.slice(enTopStart, enTopEnd) : ''
    const bossStudioTextEn = stripConsultantDrawer(`${enTopbar} ${enArchSection}`).replace(/<[^>]+>/g, ' ')
    assert.equal(hasCjk(bossStudioTextEn), false, `EN Backstage Studio boss view must contain zero CJK: ${bossStudioTextEn.match(/[\u4e00-\u9fff]+/g)?.join(', ')}`)

    // Also test deals-session-desk rendering unified dealsAudit dossier + zero config controls
    const deskComp = zhEnv.deskComp()
    assert.ok(deskComp)
    const deskHtml = renderToStaticMarkup(React.createElement(deskComp, {
      t: zhEnv.t,
      sessionId: 'sess-1',
      useSessions: (selector: (s: Record<string, unknown>) => unknown) => selector({
        byId: {
          'sess-1': {
            projectionValues: {
              dealsAudit: {
                latestCallId: 'call-desk-1',
                entries: [{
                  schemaVersion: 2,
                  kind: 'workflow-audit',
                  callId: 'call-desk-1',
                  workflowId: 'wf-trade-compliance-cashflow-audit',
                  title: '贸易资质返点采证与账期风险复核',
                  mode: 'live',
                  status: 'escalated',
                  verdict: '不能接',
                  dealId: 'DEAL-EPC-204',
                  dealTitle: '华南智慧港口硬件集成',
                  customer: '华南港务',
                  asOf: '2026-12-24',
                  quarter: '2026Q4',
                  ledgerSignature: '0123456789abcdef',
                  dataDir: DEMO_DATA_DIR,
                  evidenceRouteCompatible: true,
                  headline: '缺授权书且返点未核验，已触发老板拍板。',
                  humanApprovalNeeded: true,
                  steps: [{
                    stepId: 'evidence-collect',
                    roleId: 'trade-evidence-collector',
                    titleZh: '资质与返点采证',
                    titleEn: 'Auth & rebate check',
                    kind: 'llm-subagent',
                    wave: 0,
                    status: 'escalated',
                    attempts: 1,
                    allowedEvidenceScopes: ['原始资料/'],
                    checks: [],
                  }],
                  gateSummary: { total: 4, passed: 2, retried: 0, downgraded: 1, escalated: 1, blocked: 0, invariantTotal: 3, policyTotal: 1 },
                  auditDelta: {
                    preVerdict: '能接',
                    postVerdict: '不能接',
                    preNetProfitCents: '88780000',
                    postNetProfitCents: '59630000',
                    preventedOverstatementCents: '29150000',
                    primaryUnit: 'bps',
                    prePrimaryValue: '1020',
                    postPrimaryValue: '685',
                    flippedLocks: ['tradeEpc.rebateLocked'],
                  },
                  clarifyQuestions: [],
                  evidenceChips: [],
                }],
              },
            },
          },
        },
      }),
      viewRequest: { view: 'deals-session-desk', focus: { kind: 'tool-call', callId: 'call-desk-1' } },
    }))
    assert.match(deskHtml, /data-testid="desk-audit-dossier"/, 'session desk must render unified audit dossier')
    assert.match(deskHtml, /data-testid="desk-audit-delta"/, 'session desk must render auditDelta strip')
    assert.match(deskHtml, /data-testid="desk-audit-ask-missing"/, 'session desk must render read-only boss draft button')
    assert.doesNotMatch(deskHtml, /<input[^>]+type="range"/, 'Front-Desk session desk must leak zero config sliders')
    // P1-7: escalated step badge must NOT say "已签收"
    assert.doesNotMatch(deskHtml, /已签收/, 'escalated step badge must not render as 已签收')
    assert.match(deskHtml, /待老板拍板/, 'escalated step badge must render its accurate status label')

    // P2-12: preventedOverstatementCents === '0' must NOT show green "立避虚高" / "¥0.00"
    const zeroDeltaHtml = renderToStaticMarkup(React.createElement(tvZh, {
      t: zhEnv.t,
      phase: 'result',
      toolName: 'deals_audit_workflow',
      block: {
        meta: {
          schemaVersion: 2,
          kind: 'workflow-audit',
          workflowId: 'wf-fixed-delivery-sow-audit',
          title: '定制交付联审',
          mode: 'live',
          status: 'degraded',
          verdict: '有条件接',
          asOf: '2026-12-24',
          quarter: '2026Q4',
          ledgerSignature: '0123456789abcdef',
          dataDir: DEMO_DATA_DIR,
          evidenceRouteCompatible: true,
          headline: '范围未锁，已强制加严必谈条款。',
          humanApprovalNeeded: false,
          roles: [],
          steps: [],
          gateSummary: { total: 2, passed: 1, retried: 0, downgraded: 1, escalated: 0, blocked: 0, invariantTotal: 2, policyTotal: 0 },
          auditDelta: {
            preVerdict: '能接',
            postVerdict: '有条件接',
            preNetProfitCents: '50000000',
            postNetProfitCents: '50000000',
            preventedOverstatementCents: '0',
            primaryUnit: 'bps',
            prePrimaryValue: '1800',
            postPrimaryValue: '1800',
            flippedLocks: ['fixedDelivery.quoteInput.scopeDefined'],
          },
          clarifyQuestions: [],
          evidenceChips: [],
        },
        content: [],
      },
    }))
    assert.doesNotMatch(zeroDeltaHtml, /立避虚高/, 'preventedOverstatementCents=0 must not display 立避虚高')

    // P2-13: EN phase=start skeleton must contain zero CJK
    const tvEn = enEnv.auditToolview()
    assert.ok(tvEn)
    const startHtmlEn = renderToStaticMarkup(React.createElement(tvEn, {
      t: enEnv.t,
      phase: 'start',
      toolName: 'deals_audit_workflow',
      block: { argsRaw: JSON.stringify({ workflowId: 'wf-mfg-moq-tooling-audit' }) },
    }))
    assert.equal(hasCjk(startHtmlEn.replace(/<[^>]+>/g, ' ')), false, 'EN phase=start skeleton must contain zero CJK')

    // P1-1: DealsWorkflowAuditToolView must call same hook count across phase='start' -> phase='result'
    const countHooksOn = (comp: unknown, props: Record<string, unknown>) => {
      let count = 0
      const fakeUseSessions = (sel: (s: Record<string, unknown>) => unknown) => {
        count += 1
        return sel({ byId: {} })
      }
      const prevDispatcher = (React as Record<string, Record<string, unknown>>).__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
        ?? (React as Record<string, Record<string, unknown>>).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
      assert.ok(prevDispatcher !== undefined || true)
      renderToStaticMarkup(React.createElement(comp, { ...props, sessionId: 'sess-hook', useSessions: fakeUseSessions }))
      return count
    }
    const startHookCalls = countHooksOn(tvZh, {
      t: zhEnv.t,
      phase: 'start',
      block: { argsRaw: JSON.stringify({ workflowId: 'wf-mfg-moq-tooling-audit' }), startedAt: 2000 },
    })
    const resultHookCalls = countHooksOn(tvZh, {
      t: zhEnv.t,
      phase: 'result',
      block: { isError: true, content: [] },
    })
    assert.equal(startHookCalls, resultHookCalls, `conditional hook detected in DealsWorkflowAuditToolView: start=${startHookCalls}, result=${resultHookCalls}`)

    // P1-2: ArchetypeHubView must not crash with hook mismatch when blueprints transitions [] -> populated
    const emptySnap = { ...STANDALONE_SNAPSHOT, archetypes: { ...(STANDALONE_SNAPSHOT.archetypes as Record<string, unknown>), blueprints: [] } }
    zhEnv.plugin.fusionStore.setSnapshotData(emptySnap)
    assert.doesNotThrow(() => {
      renderToStaticMarkup(React.createElement(hubZh, { t: zhEnv.t }))
    })
    const srcHub = readFileSync(resolve(REPO_ROOT, 'packages/dsh-deals-butler/src/client/archetype-hub-view.ts'), 'utf8')
    const earlyRetIdx = srcHub.indexOf('if (!selected) return null')
    const lastUseMemoIdx = srcHub.lastIndexOf('useMemo(')
    assert.ok(earlyRetIdx > lastUseMemoIdx, `P1-2: ArchetypeHubView has early return (${earlyRetIdx}) before useMemo (${lastUseMemoIdx})`)
  } finally {
    zhEnv.disposeAll()
    enEnv.disposeAll()
  }
})


const studioFlatZh = flattenLocale(zh)
const studioTZh = (k: string) => (studioFlatZh as Record<string, string>)[k] ?? k
const studioFlatEn = flattenLocale(en)
const studioTEn = (k: string) => (studioFlatEn as Record<string, string>)[k] ?? k

test('BUG-322: studio composite preview passes blueprintById so a child Layer-1 costAdjuster applies', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'deals-studio-322-'))
  try {
    cpSync(DEMO_DATA_DIR, tmp, { recursive: true })
    const dir = join(tmp, '定制叠加', 'archetypes', '02-trade-epc')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'economics.override.json'), JSON.stringify({
      archetypeId: 'trade-epc',
      costAdjusters: [{ id: 'trade.bigFee', label: '大额返点', kind: 'cost', basis: 'fixedCents', fixedCents: 2_000_000, enabled: true }],
    }))
    const projection = await buildArchetypeProjection(tmp)
    const Hub = createArchetypeHubView(hookReact as never, createUiPrimitives(hookReact))
    const view = mount(Hub, { t: studioTZh, projection, canPersistOverrides: true })
    view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'archetype-card-composite').props.onClick())
    view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'studio-subtab-customize').props.onClick())
    const loaded = await loadArchetypeBlueprints(tmp)
    const compBp = loaded.blueprints.find((b) => b.id === 'composite')!
    const byId = new Map(loaded.blueprints.map((b) => [b.id, b]))
    const expected = evaluateDealWithBlueprint(compBp.examples[0].sampleDeal, compBp, {}, { blueprintById: byId }).result
    const out = html(view.element)
    assert.ok(out.includes(formatCentsBig(expected.netProfitCents)), `studio preview must show ${formatCentsBig(expected.netProfitCents)} with child Layer-1 apply`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('BUG-324: studio save in-flight locks inputs and no longer clears edits of a superseded request', async () => {
  const projection = await buildArchetypeProjection(DEMO_DATA_DIR)
  const view = mount(createArchetypeHubView(hookReact as never, createUiPrimitives(hookReact)), { t: studioTZh, projection, canPersistOverrides: true, onArchetypesUpdated: () => {} })
  view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'studio-subtab-customize').props.onClick())
  let input = find(view.element, (n) => n.props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps')
  view.act(() => input.props.onChange({ target: { value: '13' } }))

  let resolveFetch: ((value: unknown) => void) | undefined
  const prevFetch = globalThis.fetch
  globalThis.fetch = (() => new Promise((res) => { resolveFetch = res })) as never
  try {
    view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'studio-save-btn').props.onClick())
    assert.equal(find(view.element, (n) => n.props?.['data-testid'] === 'studio-save-btn').props.disabled, true)
    input = find(view.element, (n) => n.props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps')
    assert.equal(input.props.disabled, true, 'threshold input must be disabled while save is in flight')
    const resetDraft = find(view.element, (n) => n.props?.['data-testid'] === 'studio-reset-draft-btn')
    assert.ok(resetDraft, 'reset-draft button should be visible with a draft')
    assert.equal(resetDraft.props.disabled, true, 'reset-draft must be disabled while save is in flight')
    view.act(() => resetDraft.props.onClick())
    assert.equal(find(view.element, (n) => n.props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps').props.disabled, true)
    view.act(() => input.props.onChange({ target: { value: '14' } }))
    assert.equal(find(view.element, (n) => n.props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps').props.value, '13', 'edit during in-flight save must be ignored')
    assert.equal(find(view.element, (n) => n.props?.['data-testid'] === 'studio-save-btn').props.disabled, true, 'typing must not clear busy')
    resolveFetch!(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const { waitFor } = await import('../../probes/shared/wait-for.ts')
    await waitFor(() => {
      view.rerender()
      return find(view.element, (n) => n.props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps').props.value === '12'
    }, { timeoutMs: 2000, intervalMs: 5, label: 'studio save settle' })
    assert.equal(find(view.element, (n) => n.props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps').props.value, '12')
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('BUG-365: studio MOQ sweep follows the customized floor threshold instead of the sample-deal threshold', async () => {
  const projection = await buildArchetypeProjection(DEMO_DATA_DIR)
  const view = mount(createArchetypeHubView(hookReact as never, createUiPrimitives(hookReact)), { t: studioTZh, projection, canPersistOverrides: true })
  view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'archetype-card-milestone-mfg').props.onClick())
  const before = html(find(view.element, (n) => n.props?.['data-testid'] === 'studio-moq-sweep'))
  view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'studio-subtab-customize').props.onClick())
  const floor = find(view.element, (n) => n.props?.['data-testid'] === 'arch-input-milestone-mfg-floorMarginBps')
  view.act(() => floor.props.onChange({ target: { value: '90' } }))
  view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'studio-subtab-flow').props.onClick())
  const after = html(find(view.element, (n) => n.props?.['data-testid'] === 'studio-moq-sweep'))
  assert.notEqual(after, before, 'changing floorMarginBps must change the 4-tier MOQ sweep')
})

test('BUG-323: shared mode home rules tab renders the read-only ArchetypeHubView', async () => {
  const ui = createUiPrimitives(hookReact)
  const Hub = createArchetypeHubView(hookReact as never, ui)
  const { CustomizationStudio } = createCustomizationStudio(hookReact as never, ui, () => null, Hub)
  const view = mount(CustomizationStudio, { t: studioTZh, data: rawSnapshot, initialTab: 'rules' })
  const hubEl = find(view.element, (n) => n.type === Hub)
  assert.ok(hubEl, 'shared rules tab must contain the ArchetypeHubView')
  assert.equal(hubEl.props.canPersistOverrides, false)
})

test('BUG-367: applyArchetypesUpdate reads the latest store snapshot instead of the render-time closure', () => {
  const fusion = createSessionFusionStore()
  const conn = createConnectorOverlayStore(fusion)
  const ui = createUiPrimitives(hookReact)
  fusion.setSnapshotData({ ok: true, shellMode: 'standalone', asOf: '2026-12-20', ledgerSignature: 'sig-old', archetypes: { blueprints: [] }, overview: { quarter: 'Q4' } })
  conn.setHubTab('rules')
  const RulesStudioView = (props: Record<string, unknown>) => null
  const Hub = createConfigHubView(hookReact as never, ui, { fusionStore: fusion, connectorStore: conn, ConnectorIntakeView: () => null, ConfigBayView: () => null, LineageCardView: () => null, RulesStudioView })
  const view = mount(Hub, { t: studioTZh, snapshot: fusion.getSnapshot().snapshot })
  const el = find(view.element, (n) => n.type === RulesStudioView)
  assert.ok(el)
  fusion.setSnapshotData({ ...fusion.getSnapshot().snapshot, asOf: '2026-12-24', ledgerSignature: 'sig-new' })
  el.props.onArchetypesUpdated(['archetypes'], 'sig-saved')
  assert.equal(fusion.getSnapshot().snapshot?.asOf, '2026-12-24', 'refresh asOf must not roll back')
  assert.equal(fusion.getSnapshot().snapshot?.ledgerSignature, 'sig-saved')
})

test('BUG-360: phase:start uses DSH block.time as startedAt and lights a running step', () => {
  const ui = createUiPrimitives(hookReact)
  const fusion = { getSnapshot: () => ({ shellMode: 'standalone', snapshot: { archetypes: { workflows: [{ id: 'wf-time-test', title: '时点', v2Summary: { steps: [{ stepId: 's1', roleId: 'collector', titleZh: '收集', titleEn: 'Collect', wave: 1, kind: 'llm-subagent' }] } }] } } }) }
  let AuditView: unknown
  const mod = createToolviewModule(hookReact as never, ui, () => null, undefined, fusion, () => null, undefined)
  const fakeCtx = {
    get: () => undefined,
    effect: (fn: () => unknown) => { fn() },
    slots: {
      inject: (_name: string, fn: () => unknown) => { fn() },
      register: (opts: { key?: string }, comp: unknown) => { if (opts.key === 'deals_audit_workflow') AuditView = comp; return () => {} },
    },
  }
  mod.registerToolviews(fakeCtx, 'deals', studioTZh)
  assert.ok(AuditView)
  const catalog = { byId: { s1: { projectionValues: { subagentCatalog: [{ name: 'w1-abcd-collector-a0', state: 'running', createdAt: 1001 }] } } } }
  const view = mount(AuditView as never, {
    t: studioTZh, phase: 'start', sessionId: 's1',
    useSessions: (sel: (s: unknown) => unknown) => sel(catalog),
    block: { argsRaw: JSON.stringify({ workflowId: 'wf-time-test' }), time: 1000 },
  })
  assert.match(html(view.element), /is-phase-running/, 'block.time must be used as startedAt to light the running step')
})

test('BUG-382: useSessions selector returns a stable empty catalog reference (no unstable [] loop)', () => {
  const ui = createUiPrimitives(hookReact)
  let AuditView: unknown
  const mod = createToolviewModule(hookReact as never, ui, () => null, undefined, undefined, () => null, undefined)
  const fakeCtx = {
    get: () => undefined,
    effect: (fn: () => unknown) => { fn() },
    slots: {
      inject: (_name: string, fn: () => unknown) => { fn() },
      register: (opts: { key?: string }, comp: unknown) => { if (opts.key === 'deals_audit_workflow') AuditView = comp; return () => {} },
    },
  }
  mod.registerToolviews(fakeCtx, 'deals', studioTZh)
  let selector: ((s: unknown) => unknown) | undefined
  const view = mount(AuditView as never, {
    t: studioTZh, phase: 'start', sessionId: 's1',
    useSessions: (sel: (s: unknown) => unknown) => { selector = sel; return sel({ byId: {} }) },
    block: { argsRaw: JSON.stringify({ workflowId: 'missing-wf' }) },
  })
  assert.ok(selector)
  const s = { byId: {} }
  assert.ok(Object.is(selector!(s), selector!(s)), 'empty catalog result must be referentially stable')
  view.rerender()
  const again = selector!
  assert.ok(Object.is(again(s), again(s)))
})

test('BUG-364: promoteSessionDeskInspectionTarget makes views.entries().find(accepts tool-call) choose deals-session-desk', async () => {
  const { promoteSessionDeskInspectionTarget } = await import('../../packages/dsh-deals-butler/src/client/session-desk-view.ts')
  const defs = new Map<string, { target: string; accepts: readonly string[] }>([
    ['trajectory', { target: 'trajectory', accepts: ['tool-call', 'request'] }],
    ['deals-session-desk', { target: 'deals-session-desk', accepts: ['tool-call'] }],
  ])
  let cached = [...defs.values()]
  const registry = {
    definitions: defs,
    entries: () => cached,
    refresh: () => { cached = [...registry.definitions.values()] },
  }
  assert.equal(registry.entries().find((d) => d.accepts.includes('tool-call'))?.target, 'trajectory')
  promoteSessionDeskInspectionTarget(registry)
  assert.equal(registry.entries().find((d) => d.accepts.includes('tool-call'))?.target, 'deals-session-desk')
  assert.equal(registry.entries().find((d) => d.accepts.includes('request'))?.target, 'trajectory', 'request-only kind still resolves to trajectory')
})


test('BUG-375: studio preview is suppressed (not silently builtin) when a Layer 2 kernel is active', async () => {
  const registry = createArchetypeRegistry()
  const dispose = registry.register({
    id: 'studio-kernel',
    kernels: { 'trade-epc': (i: any, p: any, o: any) => {
      const r = evaluateDealEconomics(i, p, o)
      return { ...r, clauses: [...r.clauses, { key: 'kernel.marker', severity: 'info' as const }] }
    } },
  })
  try {
    const projection = await buildArchetypeProjection(DEMO_DATA_DIR, { registry })
    assert.deepEqual(projection.customKernelArchetypeIds, ['trade-epc'])
    const Hub = createArchetypeHubView(hookReact as never, createUiPrimitives(hookReact))
    const view = mount(Hub, { t: studioTZh, projection, canPersistOverrides: true })
    view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'archetype-card-trade-epc').props.onClick())
    view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'studio-subtab-customize').props.onClick())
    assert.equal(find(view.element, (n) => n.props?.['data-testid'] === 'studio-trial-preview'), null)
    assert.ok(find(view.element, (n) => n.props?.['data-testid'] === 'studio-kernel-preview-note'))
  } finally {
    dispose()
  }
})

test('BUG-366: EN studio persist banners never leak server Chinese messages', async () => {
  const projection = await buildArchetypeProjection(DEMO_DATA_DIR)
  ;(projection.blueprints[0] as { overrideHistory?: unknown }).overrideHistory = {
    hasOverrides: true, canUndo: true, historyCount: 1, lastSavedAt: '2026-12-24T00:00:00Z',
  }
  const view = mount(createArchetypeHubView(hookReact as never, createUiPrimitives(hookReact)), {
    t: studioTEn, projection, canPersistOverrides: true, onArchetypesUpdated: () => {},
  })
  view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'studio-subtab-customize').props.onClick())
  const prevFetch = globalThis.fetch
  const { waitFor } = await import('../../probes/shared/wait-for.ts')
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      ok: true, message: '已撤销上次保存并恢复上一版规矩',
    }), { status: 200 })) as never
    view.act(() => { void find(view.element, (n) => n.props?.['data-testid'] === 'studio-undo-btn').props.onClick() })
    await waitFor(
      () => !find(view.element, (n) => n.props?.['data-testid'] === 'studio-undo-btn')?.props?.disabled,
      { timeoutMs: 2000, intervalMs: 10, label: 'EN undo ok idle' },
    )
    view.rerender()
    let banner = find(view.element, (n) => n.props?.['data-testid'] === 'studio-persist-banner')
    assert.ok(banner)
    assert.equal(hasCjk(String(banner.props.children)), false, `EN undo banner leaked CJK: ${banner.props.children}`)
    assert.equal(String(banner.props.children), studioTEn('studioSavedOk'))

    globalThis.fetch = (async () => new Response(JSON.stringify({
      ok: false, message: '没有可撤销的历史保存记录',
    }), { status: 404 })) as never
    view.act(() => { void find(view.element, (n) => n.props?.['data-testid'] === 'studio-undo-btn').props.onClick() })
    await new Promise((r) => setImmediate(r))
    view.rerender()
    banner = find(view.element, (n) => n.props?.['data-testid'] === 'studio-persist-banner')
    assert.equal(hasCjk(String(banner?.props.children)), false, `EN undo error banner leaked CJK: ${banner?.props.children}`)

    const input = find(view.element, (n) => n.props?.['data-testid'] === 'arch-input-fixed-delivery-floorMarginBps')
    view.act(() => input.props.onChange({ target: { value: '13' } }))
    globalThis.fetch = (async () => new Response(JSON.stringify({
      ok: false, message: '保存校验未通过：阈值超出范围',
    }), { status: 400 })) as never
    view.act(() => { void find(view.element, (n) => n.props?.['data-testid'] === 'studio-save-btn').props.onClick() })
    await new Promise((r) => setImmediate(r))
    view.rerender()
    banner = find(view.element, (n) => n.props?.['data-testid'] === 'studio-persist-banner')
    assert.equal(hasCjk(String(banner?.props.children)), false, `EN save error banner leaked CJK: ${banner?.props.children}`)
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('BUG-392: EN studio clause summaries cover the real blueprint clause ids (no raw technical ids)', async () => {
  const projection = await buildArchetypeProjection(DEMO_DATA_DIR)
  const tradeIds = ['trade.lockRebate', 'trade.backToBackTerms', 'trade.arrivalAcceptance', 'trade.priceFloor']
  const compIds = ['composite.masterSubContract', 'composite.separateMilestones', 'composite.slaBoundary']
  for (const id of [...tradeIds, ...compIds]) {
    assert.ok(
      projection.blueprints.some((b) => b.clauseRules.some((c) => c.id === id)),
      `fixture must include real clause id ${id}`,
    )
  }
  const view = mount(createArchetypeHubView(hookReact as never, createUiPrimitives(hookReact)), {
    t: studioTEn, projection, canPersistOverrides: true,
  })
  const stripCanonicalClauseChips = (markup: string) => markup.replace(/<button[^>]*data-testid="arch-clause-id-[^"]+"[^>]*>[\s\S]*?<\/button>/g, '')
  view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'archetype-card-trade-epc').props.onClick())
  view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'studio-subtab-formula').props.onClick())
  const tradeHtml = html(view.element)
  const tradeHumanOnly = stripCanonicalClauseChips(tradeHtml)
  for (const id of tradeIds) {
    assert.ok(tradeHtml.includes(`data-testid="arch-clause-id-${id}"`), `canonical clause chip must expose ${id}`)
    assert.equal(tradeHumanOnly.includes(id), false, `EN clause summary must not fall back to raw id ${id}`)
  }
  view.act(() => find(view.element, (n) => n.props?.['data-testid'] === 'archetype-card-composite').props.onClick())
  const compHtml = html(view.element)
  const compHumanOnly = stripCanonicalClauseChips(compHtml)
  for (const id of compIds) {
    assert.ok(compHtml.includes(`data-testid="arch-clause-id-${id}"`), `canonical clause chip must expose ${id}`)
    assert.equal(compHumanOnly.includes(id), false, `EN clause summary must not fall back to raw id ${id}`)
  }
})
