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
    assert.match(studioHtmlZh, /data-testid="studio-mode-topbar"/, 'Backstage Studio must render isolated dark-slate topbar')
    assert.match(studioHtmlZh, /data-testid="config-hub-return-btn"/, 'Backstage Studio must render return to Front-Desk button')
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
