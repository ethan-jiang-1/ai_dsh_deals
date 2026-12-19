/**
 * 生意管家 V2 · DSH 原生定制化 Harness 离线研究原型。
 * 所有业务数值、原件全文、哈希与证据 ID 均来自 generated-data.ts（真实引擎提取）
 * 与 quote-engine.ts（与 engine/quote.ts 同构的 BigInt 算术）。
 */
import {
  IMPERFECT_OVERLAY,
  buildEvidenceIndex,
  buildSessionScenarios,
  deriveGapDealsJoined,
  derivePriorityAlerts,
  extractClosingSoonDeals,
  extractOverdueItems,
  getPrimaryHistoryBaseline,
  getPrimaryQuote,
  getPrimaryQuoteInput,
  type DataRealityMode,
  type EvidenceChipRef,
  type SessionScenario,
  type SessionScenarioId,
  type ToolCallCardSpec,
} from './cross-links.ts'
import {
  LLM_PRESETS,
  allowedReasoningEfforts,
  buildCordisOverlayYaml,
  buildExportedRulesJson,
  buildReadOnlyGuardPolicyJson,
  computeLiveOverviewFigures,
  createDefaultConnectors,
  createDefaultLlmDraft,
  evaluateReadOnlyGuard,
  getDefaultRulesOverride,
  isRulesModified,
  routeFreeformQuery,
  simulateConnectorProbe,
  toQuoteRules,
  validateCredentialRef,
  validateLlmDraft,
  validateServerName,
  type ConnectorProbeResult,
  type ConnectorSpec,
  type CustomRulesOverride,
  type LlmProviderDraft,
} from './extensibility.ts'
import { REAL_ORIGINALS, REAL_SNAPSHOT, REAL_SOURCES } from './generated-data.ts'
import {
  INPUT_BOUNDS,
  evaluateQuoteSandbox,
  evaluateSingleQuote,
  formatBps,
  formatCents,
  formatPersonDays,
  formatSignedBps,
  formatSignedCents,
  formatWanFromCents,
  parsePercentInputToBps,
  parseStrictInt,
  parseWanInputToCents,
  type SandboxPatch,
} from './quote-engine.ts'

type Route = 'brief' | 'session' | 'sources' | 'rhythm'
type RiskFilter = 'all' | 'flagged' | 'unverified'
type ThemeMode = 'light' | 'dark'
type SourcesSubTab = 'lineage' | 'connectors' | 'customize'
type ExportSubTab = 'rules' | 'cordis' | 'guard'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text?: string
  contextTag?: string
  scenario?: SessionScenario
  localNotice?: string
  appendNotice?: string
  routeBadge?: string
  guardBlock?: {
    blockedTool: string
    reason: string
    safeAlternative: string
  }
  fallbackSuggestions?: string[]
  isMetaPort?: boolean
}

interface SandboxFormState {
  quoteWan: string
  personDays: string
  warrantyYears: string
  fundingDays: string
  advancePct: string
  errors: Record<string, string>
}

const SVG_NS = 'http://www.w3.org/2000/svg'

function svgIcon(name: string, size = 16): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.9')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  const paths: Record<string, string[]> = {
    book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
    brief: ['M3 12h18', 'M3 6h18', 'M3 18h12'],
    chat: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
    database: ['M12 5c4.97 0 9-1.34 9-3s-4.03-3-9-3-9 1.34-9 3 4.03 3 9 3z'.replace('-3', '3'), 'M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5', 'M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3'],
    clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
    sun: ['M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M12 2v2', 'M12 20v2', 'M4.93 4.93l1.41 1.41', 'M17.66 17.66l1.41 1.41', 'M2 12h2', 'M20 12h2', 'M6.34 17.66l-1.41 1.41', 'M19.07 4.93l-1.41 1.41'],
    moon: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
    file: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6'],
    close: ['M18 6L6 18', 'M6 6l12 12'],
    refresh: ['M23 4v6h-6', 'M20.49 15a9 9 0 1 1-2.12-9.36L23 10'],
    check: ['M20 6L9 17l-5-5'],
    warn: ['M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4', 'M12 17h.01'],
    plug: ['M12 22v-5', 'M9 8V2', 'M15 8V2', 'M18 8v5a6 6 0 0 1-12 0V8z'],
    copy: ['M9 9h11v11H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
    sliders: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'],
    shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  }
  if (name === 'database') {
    const el = document.createElementNS(SVG_NS, 'ellipse')
    el.setAttribute('cx', '12'); el.setAttribute('cy', '5'); el.setAttribute('rx', '9'); el.setAttribute('ry', '3')
    svg.appendChild(el)
    for (const d of ['M21 12c0 1.66-4 3-9 3s-9-1.34-9-3', 'M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5']) {
      const p = document.createElementNS(SVG_NS, 'path')
      p.setAttribute('d', d)
      svg.appendChild(p)
    }
    return svg
  }
  for (const d of paths[name] ?? paths.file) {
    const p = document.createElementNS(SVG_NS, 'path')
    p.setAttribute('d', d)
    svg.appendChild(p)
  }
  return svg
}

type Child = Node | string | number | null | undefined | false
type Attrs = Record<string, unknown>

function h(tag: string, attrs: Attrs | null = null, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag)
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v === null || v === undefined) continue
      if (k.startsWith('on') && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v as EventListener)
      } else if (k === 'class' || k === 'className') {
        el.className = String(v)
      } else if (k === 'value' && (tag === 'input' || tag === 'textarea' || tag === 'select')) {
        (el as HTMLInputElement).value = String(v)
      } else if (v === true) {
        el.setAttribute(k, '')
      } else {
        el.setAttribute(k, String(v))
      }
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue
    el.append(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c)
  }
  return el
}

function isoWeekOf(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
  const dayNum = dt.getUTCDay() || 7
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1))
  return Math.ceil((((dt.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7)
}

function centsToWanText(cents: number): string {
  const val = BigInt(cents)
  const whole = val / 1_000_000n
  const frac = val % 1_000_000n
  if (frac === 0n) return whole.toString()
  return `${whole.toString()}.${frac.toString().padStart(6, '0').replace(/0+$/, '')}`
}

function bpsToPctText(bps: number): string {
  const whole = Math.floor(bps / 100)
  const frac = bps % 100
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0').replace(/0+$/, '')}`
}

export function mountBossHarnessV2(root: HTMLElement): void {
  const evidenceIndex = buildEvidenceIndex()
  const baseInput = getPrimaryQuoteInput()
  const historyBaseline = getPrimaryHistoryBaseline()
  const primaryQuote = getPrimaryQuote()
  const gapDealsJoined = deriveGapDealsJoined()
  const overdueItems = extractOverdueItems()
  const closingSoonDeals = extractClosingSoonDeals()

  let route: Route = 'brief'
  let theme: ThemeMode = 'light'
  let reality: DataRealityMode = 'complete'
  let riskFilter: RiskFilter = 'all'
  let sourcesTab: SourcesSubTab = 'lineage'
  let exportTab: ExportSubTab = 'rules'
  const expandedDeals = new Set<string>()
  let sandboxPatch: SandboxPatch = {}
  let formState: SandboxFormState = {
    quoteWan: centsToWanText(baseInput.quoteAmountCents),
    personDays: String(Math.round(baseInput.personDaysHundredths / 100)),
    warrantyYears: String(baseInput.warrantyYears),
    fundingDays: String(baseInput.fundingDays),
    advancePct: bpsToPctText(baseInput.advanceRatioBps),
    errors: {},
  }
  let connectors: ConnectorSpec[] = createDefaultConnectors(reality)
  let probeResultById: Record<string, ConnectorProbeResult> = {}
  let customRules: CustomRulesOverride = getDefaultRulesOverride()
  let customRulesForm: Record<keyof CustomRulesOverride, string> = {
    floorMarginBps: bpsToPctText(customRules.floorMarginBps),
    targetMarginBps: bpsToPctText(customRules.targetMarginBps),
    maxStandardWarrantyYears: String(customRules.maxStandardWarrantyYears),
    minAdvanceRatioBps: bpsToPctText(customRules.minAdvanceRatioBps),
    fundingDaysAlert: String(customRules.fundingDaysAlert),
    stagnationDays: String(customRules.stagnationDays),
    promiseBubbleDays: String(customRules.promiseBubbleDays),
    highConfidenceMinBps: bpsToPctText(customRules.highConfidenceMinBps),
  }
  let customRulesErrors: Record<string, string> = {}
  let llmDraft: LlmProviderDraft = createDefaultLlmDraft()
  let modelDrawerOpen = false
  let customMcpForm = {
    name: '',
    serverName: '',
    transport: 'mcp-http' as 'mcp-http' | 'mcp-stdio',
    endpointOrCommand: '',
    credentialRef: '',
    toolsText: 'erp_query_ledger, erp_list_invoices, erp_create_voucher',
    error: '',
  }

  let drawerIds: string[] = []
  let activeDrawerId: string | null = null
  let drawerReturnTarget: { id?: string; evId?: string; evIndex?: number } | null = null

  let chatMessages: ChatMessage[] = []
  let composerDraft = ''
  let pendingScenario: SessionScenario | null = null
  let pendingDraftGuard: { scenario: SessionScenario } | null = null
  let rhythmPreviewed = false
  let lastReadAt = `数据日 ${REAL_SNAPSHOT.asOf} 08:40`
  let toastTimer: number | null = null

  const getRuntime = () => {
    const isMailLagging =
      reality !== 'empty' &&
      connectors.some((c) => c.id === 'l1-mail-imap' && c.enabled && c.simStatus === 'lagging')
    const showFinanceRecon =
      reality !== 'empty' &&
      connectors.some((c) => c.id === 'l2-erp-haoyecai' && c.enabled && c.simStatus === 'connected')
    const effectiveQuoteRules = toQuoteRules(customRules)
    const rulesModified = isRulesModified(customRules)
    const highConfModified = customRules.highConfidenceMinBps !== getDefaultRulesOverride().highConfidenceMinBps
    const liveOverview = computeLiveOverviewFigures(customRules.highConfidenceMinBps)
    const activeExternalCount = connectors.filter((c) => c.layer !== 'L0' && c.enabled).length
    const connectorFlags = {
      mailLagging: isMailLagging,
      financeRecon: showFinanceRecon,
      mailLagDays: IMPERFECT_OVERLAY.mailLagDays,
      mailLastSync: IMPERFECT_OVERLAY.mailLastSync,
    }
    const liveAlerts = derivePriorityAlerts(effectiveQuoteRules)
    return {
      isMailLagging,
      showFinanceRecon,
      effectiveQuoteRules,
      rulesModified,
      highConfModified,
      liveOverview,
      activeExternalCount,
      connectorFlags,
      liveAlerts,
    }
  }

  const syncRulesFormFromOverride = () => {
    customRulesForm = {
      floorMarginBps: bpsToPctText(customRules.floorMarginBps),
      targetMarginBps: bpsToPctText(customRules.targetMarginBps),
      maxStandardWarrantyYears: String(customRules.maxStandardWarrantyYears),
      minAdvanceRatioBps: bpsToPctText(customRules.minAdvanceRatioBps),
      fundingDaysAlert: String(customRules.fundingDaysAlert),
      stagnationDays: String(customRules.stagnationDays),
      promiseBubbleDays: String(customRules.promiseBubbleDays),
      highConfidenceMinBps: bpsToPctText(customRules.highConfidenceMinBps),
    }
    customRulesErrors = {}
  }

  const copyConfigText = (text: string, label: string) => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(
        () => showToast(`已复制 ${label}（零明文密钥）`),
        () => showToast(`浏览器拒绝剪贴板写入，请手动选中复制 ${label}`),
      )
      return
    }
    showToast(`当前环境不支持剪贴板 API，请直接选中文本框复制 ${label}`)
  }

  const toastEl = h('div', { class: 'toast-bar', role: 'status', 'aria-live': 'polite' })
  document.body.appendChild(toastEl)

  const showToast = (msg: string) => {
    toastEl.textContent = msg
    toastEl.classList.add('visible')
    if (toastTimer !== null) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('visible')
    }, 2400)
  }

  const syncFormFromPatch = () => {
    const merged = {
      quoteAmountCents: sandboxPatch.quoteAmountCents ?? baseInput.quoteAmountCents,
      personDaysHundredths: sandboxPatch.personDaysHundredths ?? baseInput.personDaysHundredths,
      warrantyYears: sandboxPatch.warrantyYears ?? baseInput.warrantyYears,
      fundingDays: sandboxPatch.fundingDays ?? baseInput.fundingDays,
      advanceRatioBps: sandboxPatch.advanceRatioBps ?? baseInput.advanceRatioBps,
    }
    formState = {
      quoteWan: centsToWanText(merged.quoteAmountCents),
      personDays: String(Math.round(merged.personDaysHundredths / 100)),
      warrantyYears: String(merged.warrantyYears),
      fundingDays: String(merged.fundingDays),
      advancePct: bpsToPctText(merged.advanceRatioBps),
      errors: {},
    }
  }

  const openEvidence = (ids: string[], initialId?: string, triggerEl?: HTMLElement | null) => {
    const validIds = [...new Set(ids)].filter((id) => evidenceIndex.has(id))
    if (validIds.length === 0) return
    const el = triggerEl ?? (document.activeElement as HTMLElement | null)
    if (el) {
      const evId = el.getAttribute('data-evidence-id') ?? undefined
      if (evId) {
        const allMatches = [...document.querySelectorAll<HTMLElement>(`[data-evidence-id="${evId}"]`)]
        drawerReturnTarget = { evId, evIndex: Math.max(0, allMatches.indexOf(el)) }
      } else if (el.id) {
        drawerReturnTarget = { id: el.id }
      } else {
        drawerReturnTarget = null
      }
    } else {
      drawerReturnTarget = null
    }
    drawerIds = validIds
    activeDrawerId = initialId && validIds.includes(initialId) ? initialId : validIds[0]
    render()
    const closeBtn = document.getElementById('drawer-close-btn')
    closeBtn?.focus({ preventScroll: true })
  }

  const closeDrawer = () => {
    if (!activeDrawerId) return
    const target = drawerReturnTarget
    activeDrawerId = null
    drawerIds = []
    drawerReturnTarget = null
    render()
    if (!target) return
    let focusEl: HTMLElement | null = null
    if (target.evId) {
      const allMatches = [...document.querySelectorAll<HTMLElement>(`[data-evidence-id="${target.evId}"]`)]
      focusEl = allMatches[target.evIndex ?? 0] ?? allMatches[0] ?? null
    } else if (target.id) {
      focusEl = document.getElementById(target.id)
    }
    focusEl?.focus({ preventScroll: true })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && activeDrawerId) {
      e.preventDefault()
      closeDrawer()
    }
  }
  document.addEventListener('keydown', onKeyDown)

  const navigate = (next: Route, scrollTargetId?: string) => {
    route = next
    render()
    if (scrollTargetId) {
      window.setTimeout(() => {
        document.getElementById(scrollTargetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 20)
    } else {
      window.scrollTo(0, 0)
    }
  }

  const launchScenarioToSession = (scenarioId: SessionScenarioId) => {
    const rt = getRuntime()
    const { scenarios } = buildSessionScenarios(sandboxPatch, reality, rt.effectiveQuoteRules, rt.connectorFlags)
    const sc = scenarios.find((s) => s.id === scenarioId)
    if (!sc) return
    if (composerDraft.trim() !== '' && composerDraft.trim() !== sc.promptText.trim()) {
      pendingDraftGuard = { scenario: sc }
      route = 'session'
      render()
      window.scrollTo(0, 0)
      return
    }
    pendingDraftGuard = null
    composerDraft = sc.promptText
    pendingScenario = sc
    route = 'session'
    render()
    window.scrollTo(0, 0)
    const ta = document.getElementById('session-composer-input') as HTMLTextAreaElement | null
    ta?.focus({ preventScroll: true })
  }

  const submitComposer = (forcedScenario?: SessionScenario) => {
    const trimmedDraft = composerDraft.trim()
    const matchedPending = pendingScenario && trimmedDraft.includes(pendingScenario.promptText.trim())
      ? pendingScenario
      : null
    const sc = forcedScenario ?? matchedPending
    const text = forcedScenario ? forcedScenario.promptText : trimmedDraft
    if (!text) return
    const uid = `u_${Date.now()}_${chatMessages.length}`
    const aid = `a_${Date.now()}_${chatMessages.length}`
    if (sc) {
      if (sc.id === 'schedule-enable') rhythmPreviewed = true
      const hasCustomAddition = !forcedScenario && text !== sc.promptText.trim()
      chatMessages.push({
        id: uid,
        role: 'user',
        text,
        contextTag: hasCustomAddition ? `${sc.contextTag} · 含追加草稿` : sc.contextTag,
      })
      chatMessages.push({
        id: aid,
        role: 'assistant',
        scenario: sc,
        appendNotice: hasCustomAddition
          ? `已保留你的全部草稿与追加内容；下方工具卡与结论对应已关联场景「${sc.label}」（离线原型未接真实大模型处理额外自由文字）。`
          : undefined,
      })
      composerDraft = ''
      pendingScenario = null
      pendingDraftGuard = null
      render()
      window.setTimeout(() => {
        document.getElementById(`msg-${aid}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      }, 30)
      return
    }
    // Honest deterministic local freeform query simulator (zero fake LLM claims, zero external calls)
    const rt = getRuntime()
    const routed = routeFreeformQuery(text, {
      sandboxPatch,
      quoteRules: rt.effectiveQuoteRules,
      connectors,
      reality,
    })
    if (routed.kind === 'scenario') {
      if (routed.scenario.id === 'schedule-enable') rhythmPreviewed = true
      chatMessages.push({ id: uid, role: 'user', text, contextTag: routed.intentLabel })
      chatMessages.push({
        id: aid,
        role: 'assistant',
        scenario: routed.scenario,
        routeBadge: routed.routeBadge,
        isMetaPort: routed.intentLabel === '连接器与规则状态' || routed.scenario.id === 'schedule-enable',
      })
    } else if (routed.kind === 'guard-blocked') {
      chatMessages.push({ id: uid, role: 'user', text, contextTag: routed.intentLabel })
      chatMessages.push({
        id: aid,
        role: 'assistant',
        routeBadge: routed.routeBadge,
        guardBlock: {
          blockedTool: routed.blockedTool,
          reason: routed.reason,
          safeAlternative: routed.safeAlternative,
        },
        isMetaPort: true,
      })
    } else {
      chatMessages.push({ id: uid, role: 'user', text, contextTag: '自由追问' })
      chatMessages.push({
        id: aid,
        role: 'assistant',
        routeBadge: routed.routeBadge,
        localNotice: routed.notice,
        fallbackSuggestions: routed.suggestions,
        isMetaPort: true,
      })
    }
    composerDraft = ''
    pendingScenario = null
    render()
    window.setTimeout(() => {
      document.getElementById(`msg-${aid}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 30)
  }

  const renderEvidenceChip = (ref: EvidenceChipRef, groupIds?: string[]) =>
    h(
      'button',
      {
        type: 'button',
        class: 'ev-chip',
        'data-evidence-id': ref.evidenceId,
        onclick: (e: Event) => {
          openEvidence(groupIds && groupIds.length > 0 ? groupIds : [ref.evidenceId], ref.evidenceId, e.currentTarget as HTMLElement)
        },
        title: `打开原文：${ref.file}${ref.locator ? `（${ref.locator}）` : ''}`,
      },
      svgIcon('file'),
      h('span', null, ref.label),
    )

  const renderToolCard = (tool: ToolCallCardSpec) => {
    const groupIds = tool.evidenceChips.map((c) => c.evidenceId)
    return h(
      'div',
      { class: 'tool-card', 'data-tool-card': tool.toolName },
      h(
        'div',
        { class: 'tool-card-head' },
        h(
          'div',
          { class: 'tool-card-title' },
          h('span', { class: 'badge neutral mono' }, tool.toolName),
          h('span', null, tool.title),
        ),
        h('span', { class: 'badge good' }, tool.statusText),
      ),
      h(
        'div',
        { class: 'tool-card-body' },
        h('div', { class: 'mono', style: 'color:var(--ink-tertiary)' }, tool.argsSummary),
        ...tool.rows.map((r) =>
          h(
            'div',
            { class: 'tool-row' },
            h('span', { class: 'tl' }, r.label),
            h('span', { class: `tv num${r.tone ? ` ${r.tone}` : ''}` }, r.value),
          )
        ),
        tool.evidenceChips.length > 0
          ? h('div', { class: 'ev-chips-row' }, ...tool.evidenceChips.map((c) => renderEvidenceChip(c, groupIds)))
          : null,
      ),
    )
  }

  const renderDrawer = () => {
    if (!activeDrawerId) return null
    const ref = evidenceIndex.get(activeDrawerId)
    const orig = REAL_ORIGINALS[activeDrawerId] as {
      ok?: boolean
      kind?: string
      file?: string
      locator?: string
      excerpt?: string
      verified?: boolean
      text?: string
      highlight?: { start: number; end: number }
      row?: { headers: string[]; values: string[]; rowNumber: number }
      note?: string
    } | undefined

    const kindLabel =
      orig?.kind === 'document'
        ? '原始文档'
        : orig?.kind === 'table'
          ? '数据表原行'
          : orig?.kind === 'snapshot'
            ? '周快照条目'
            : '证据原件'

    const bodyNodes: Child[] = []
    if (!orig || orig.ok !== true) {
      bodyNodes.push(h('p', { class: 'risk-detail' }, '无法读取该条证据原件。'))
    } else if (orig.kind === 'document' && typeof orig.text === 'string') {
      const docEl = h('div', { class: 'drawer-doc', 'data-testid': 'drawer-doc' })
      const hl = orig.highlight
      if (hl && hl.start >= 0 && hl.end > hl.start && hl.end <= orig.text.length) {
        docEl.append(
          document.createTextNode(orig.text.slice(0, hl.start)),
          h('mark', { 'data-testid': 'drawer-highlight' }, orig.text.slice(hl.start, hl.end)),
          document.createTextNode(orig.text.slice(hl.end)),
        )
      } else {
        docEl.textContent = orig.text
      }
      bodyNodes.push(docEl)
    } else if (orig.kind === 'table' && orig.row) {
      const kv = h('div', { class: 'drawer-kv' })
      orig.row.headers.forEach((header, idx) => {
        const val = orig.row!.values[idx] ?? ''
        kv.append(
          h(
            'div',
            { class: 'drawer-kv-row' },
            h('span', { class: 'dk' }, header),
            h('span', { class: 'dv num' }, val === '' ? '—' : val),
          ),
        )
      })
      bodyNodes.push(kv)
    } else if (orig.kind === 'snapshot' && typeof orig.text === 'string') {
      bodyNodes.push(h('pre', { class: 'drawer-doc mono' }, orig.text))
    }

    if (ref?.excerpt) {
      bodyNodes.push(
        h(
          'div',
          { class: 'panel' },
          h('div', { class: 'panel-title' }, '引擎核对摘录'),
          h('p', { class: 'risk-detail' }, ref.excerpt),
        ),
      )
    }

    const srcEntry = REAL_SOURCES.read.find((s) => s.file === (orig?.file ?? ref?.file)) as
      | { sha256?: string; bytes?: number; rows?: number }
      | undefined
    if (srcEntry?.sha256) {
      bodyNodes.push(
        h(
          'div',
          { class: 'mono', style: 'color:var(--ink-tertiary);word-break:break-all;' },
          `SHA-256: ${srcEntry.sha256.slice(0, 24)}… · ${srcEntry.bytes ?? 0} B${srcEntry.rows ? ` · ${srcEntry.rows} 行` : ''}`,
        ),
      )
    }

    return h(
      'aside',
      {
        class: 'evidence-drawer',
        id: 'evidence-drawer',
        role: 'dialog',
        'aria-modal': 'false',
        'aria-label': '证据原文工作台',
      },
      h(
        'div',
        { class: 'drawer-head' },
        h(
          'div',
          { class: 'drawer-head-info' },
          h(
            'div',
            { class: 'drawer-kicker' },
            h('span', null, kindLabel),
            orig?.verified ? h('span', { class: 'badge good' }, '原文已核对') : h('span', { class: 'badge warn' }, '待核实'),
          ),
          h('div', { class: 'drawer-title' }, `${orig?.file ?? ref?.file ?? ''}${orig?.locator ? ` · ${orig.locator}` : ''}`),
        ),
        h(
          'button',
          {
            id: 'drawer-close-btn',
            type: 'button',
            class: 'btn btn-sm',
            'aria-label': '关闭原文工作台',
            onclick: closeDrawer,
          },
          svgIcon('close'),
          '关闭',
        ),
      ),
      drawerIds.length > 1
        ? h(
            'div',
            { class: 'drawer-tabs', role: 'tablist', 'aria-label': '相关证据切换' },
            ...drawerIds.map((id) => {
              const r = evidenceIndex.get(id)
              if (!r) return null
              const active = id === activeDrawerId
              return h(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': active ? 'true' : 'false',
                  class: 'seg-btn',
                  style: active ? 'background:var(--bg-canvas);color:var(--ink-primary);box-shadow:var(--shadow-sm);font-weight:620;border:1px solid var(--line-subtle)' : 'border:1px solid transparent',
                  onclick: () => {
                    activeDrawerId = id
                    render()
                  },
                },
                r.label,
              )
            }),
          )
        : null,
      h('div', { class: 'drawer-body' }, ...bodyNodes),
    )
  }

  const renderSidebar = () => {
    const rt = getRuntime()
    const { scenarios } = buildSessionScenarios(sandboxPatch, reality, rt.effectiveQuoteRules, rt.connectorFlags)
    const sourceDotClass = reality === 'empty' ? 'muted' : rt.isMailLagging || rt.showFinanceRecon ? 'warn' : 'good'
    const criticalCount = rt.liveAlerts.filter((a) => a.severity === 'critical').length
    return h(
      'aside',
      { class: 'sidebar', 'aria-label': '生意管家导航' },
      h(
        'div',
        { class: 'brand-row' },
        h('div', { class: 'brand-mark' }, svgIcon('book', 16)),
        h(
          'div',
          null,
          h('div', { class: 'brand-title' }, '生意管家'),
          h('div', { class: 'brand-sub' }, '老板只读参谋'),
        ),
      ),
      h(
        'nav',
        { class: 'nav-primary' },
        h(
          'button',
          {
            type: 'button',
            class: 'nav-btn',
            'data-nav': 'brief',
            'aria-current': route === 'brief' ? 'page' : false,
            onclick: () => navigate('brief'),
          },
          svgIcon('brief'),
          h('span', null, '本周晨报'),
          reality !== 'empty' && criticalCount > 0
            ? h('span', { class: 'nav-badge', title: '需优先拍板的危急警报' }, String(criticalCount))
            : null,
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'nav-btn',
            'data-nav': 'session',
            'aria-current': route === 'session' ? 'page' : false,
            onclick: () => navigate('session'),
          },
          svgIcon('chat'),
          h('span', null, '问管家'),
        ),
      ),
      h('div', { class: 'sidebar-section-label' }, '快捷业务追问'),
      h(
        'div',
        { class: 'history-list' },
        ...(reality === 'empty'
          ? [h('div', { class: 'history-btn', style: 'color:var(--ink-tertiary);cursor:default' }, '接入业务数据后自动生成')]
          : scenarios.slice(0, 3).map((sc) =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'history-btn',
                  onclick: () => launchScenarioToSession(sc.id),
                },
                h('span', { class: 'history-btn-text' }, sc.label),
              )
            )),
      ),
      h(
        'div',
        { class: 'sidebar-footer' },
        h(
          'button',
          {
            type: 'button',
            class: 'nav-btn',
            'data-nav': 'sources',
            'aria-current': route === 'sources' ? 'page' : false,
            onclick: () => navigate('sources'),
          },
          svgIcon('database'),
          h('span', null, '数据与接入'),
          h('span', { class: `dot ${sourceDotClass}`, 'aria-hidden': 'true' }),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'nav-btn',
            'data-nav': 'rhythm',
            'aria-current': route === 'rhythm' ? 'page' : false,
            onclick: () => navigate('rhythm'),
          },
          svgIcon('clock'),
          h('span', null, '周报节奏'),
          h('span', { class: 'status-label-right', 'data-testid': 'rhythm-status-label' }, rhythmPreviewed ? '已预览·未创建' : '未开启'),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'nav-btn',
            id: 'theme-toggle-btn',
            onclick: () => {
              theme = theme === 'light' ? 'dark' : 'light'
              document.documentElement.setAttribute('data-theme', theme)
              render()
            },
          },
          svgIcon(theme === 'light' ? 'moon' : 'sun'),
          h('span', null, theme === 'light' ? '深色模式' : '浅色模式'),
        ),
      ),
    )
  }

  const renderTopbar = () => {
    const rt = getRuntime()
    const pillClass = `source-pill${rt.isMailLagging || rt.showFinanceRecon ? ' warn' : reality === 'empty' ? ' empty' : ''}`
    const sourceBreakdown = `${REAL_SOURCES.read.filter((s) => s.kind === 'table').length} 表 · ${REAL_SOURCES.read.filter((s) => s.kind === 'document').length} 原件 · ${REAL_SOURCES.read.filter((s) => s.kind === 'snapshot').length} 快照 · ${REAL_SOURCES.read.filter((s) => s.kind === 'rules').length} 规则`
    const pillText =
      reality === 'empty'
        ? '未接入业务表'
        : rt.isMailLagging && rt.showFinanceRecon
          ? '邮箱滞后 9 天 · 1 项口径冲突'
          : rt.isMailLagging
            ? '邮箱滞后 9 天'
            : rt.showFinanceRecon
              ? '好业财口径并列中'
              : rt.activeExternalCount > 0
                ? `${REAL_SOURCES.read.length} 份来源 · +${rt.activeExternalCount} 模拟`
                : `${REAL_SOURCES.read.length} 份已读来源`

    return h(
      'header',
      { class: 'topbar', id: 'sticky-topbar' },
      h(
        'div',
        { class: 'topbar-left' },
        h(
          'span',
          { class: 'topbar-title' },
          reality === 'empty'
            ? '生意管家 · 首次接入'
            : `${REAL_SNAPSHOT.quarter} · 第 ${isoWeekOf(REAL_SNAPSHOT.asOf)} 周晨报`,
        ),
        reality === 'empty' ? null : h('span', { class: 'topbar-sep' }, '|'),
        reality === 'empty' ? null : h('span', { class: 'topbar-meta num' }, `截至 ${REAL_SNAPSHOT.asOf}`),
        reality === 'empty'
          ? null
          : h('span', { class: 'demo-pill', title: '当前展示仓库演示账本的真实引擎计算结果，非真实企业机密' }, '演示账本'),
        h(
          'button',
          {
            type: 'button',
            class: pillClass,
            onclick: () => navigate('sources'),
            title: reality === 'empty' ? '查看 L0/L1/L2 接入清单' : `已读明细：${sourceBreakdown}`,
          },
          h('span', { class: 'p-dot', 'aria-hidden': 'true' }),
          h('span', null, pillText),
        ),
      ),
      h(
        'div',
        { class: 'topbar-right' },
        h(
          'div',
          { class: 'segmented', role: 'group', 'aria-label': '数据现实态切换' },
          ...([
            ['complete', '完整账本'],
            ['imperfect', '滞后与冲突'],
            ['empty', '首次空态'],
          ] as const).map(([key, label]) =>
            h(
              'button',
              {
                type: 'button',
                class: 'seg-btn',
                'data-reality': key,
                'aria-pressed': reality === key ? 'true' : 'false',
                onclick: () => {
                  reality = key
                  connectors = createDefaultConnectors(key)
                  probeResultById = {}
                  if (key === 'empty') sourcesTab = 'lineage'
                  render()
                  showToast(`已切换视角：${label}`)
                },
              },
              label,
            )
          ),
        ),
        h(
          'button',
          {
            type: 'button',
            id: 'reread-btn',
            class: 'btn btn-sm',
            onclick: () => {
              const now = new Date()
              const hh = String(now.getHours()).padStart(2, '0')
              const mm = String(now.getMinutes()).padStart(2, '0')
              const ss = String(now.getSeconds()).padStart(2, '0')
              lastReadAt = `本地重读 ${hh}:${mm}:${ss} · 数据日 ${REAL_SNAPSHOT.asOf}`
              render()
              showToast(`已重读本地快照（${hh}:${mm}:${ss}），未改变原账本`)
            },
          },
          svgIcon('refresh'),
          '重新读取',
        ),
      ),
    )
  }

  const renderEmptyView = () =>
    h(
      'div',
      { class: 'empty-state', 'data-testid': 'empty-state' },
      h('div', { class: 'empty-icon' }, svgIcon('book', 24)),
      h(
        'div',
        null,
        h('h1', { class: 'brief-title' }, '还没有读到你的经营资料'),
        h(
          'p',
          { class: 'brief-sub', style: 'margin:8px auto 0' },
          '不用填新表、不用改 CRM。把现有导出表格与原始邮件/纪要放到只读目录，生意管家就会替你算清钱够不够、哪单要出事、哪笔报价能不能接。',
        ),
      ),
      h(
        'div',
        { class: 'empty-steps' },
        h(
          'div',
          { class: 'empty-step' },
          h('span', { class: 'empty-step-num' }, 'STEP 01'),
          h('h3', null, '放入现有表格'),
          h('p', null, '将目标、商机、合同、回款与报价单导出（CSV 或同名无合并单元格 .xlsx）交给管理员配置目录。'),
        ),
        h(
          'div',
          { class: 'empty-step' },
          h('span', { class: 'empty-step-num' }, 'STEP 02'),
          h('h3', null, '挂载原始往来材料'),
          h('p', null, '把纪要/邮件导出放进 原始资料/，无原文支撑的风险一律标「待核实」，绝不编造结论。'),
        ),
        h(
          'div',
          { class: 'empty-step' },
          h('span', { class: 'empty-step-num' }, 'STEP 03'),
          h('h3', null, '打开即看三问'),
          h('p', null, '所有金额由代码按整数分与基点核算；本工具只读、不写回业务系统、不代发外部消息。'),
        ),
      ),
      h(
        'div',
        { style: 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-primary',
            onclick: () => {
              reality = 'complete'
              connectors = createDefaultConnectors('complete')
              probeResultById = {}
              render()
              showToast('已载入 2026Q4 演示账本')
            },
          },
          '体验演示账本（2026Q4）',
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => navigate('sources'),
          },
          '查看 L0/L1/L2 接入清单',
        ),
      ),
    )

  const renderBriefView = () => {
    if (reality === 'empty') return renderEmptyView()

    const rt = getRuntime()
    const quoteRules = rt.effectiveQuoteRules
    const priorityAlerts = rt.liveAlerts
    const ov = REAL_SNAPSHOT.overview
    const hl = REAL_SNAPSHOT.health
    const fig = ov.figures
    const liveFig = rt.liveOverview
    const sandboxEval = evaluateQuoteSandbox(baseInput, sandboxPatch, quoteRules, historyBaseline)
    const sim = sandboxEval.sim
    const base = sandboxEval.base
    const totalTarget = Math.max(1, liveFig.targetCents)
    const signedPct = Math.min(100, (liveFig.signedCents / totalTarget) * 100)
    const highPct = Math.min(100 - signedPct, (liveFig.highConfidenceCents / totalTarget) * 100)
    const gapPct = Math.max(0, 100 - signedPct - highPct)

    const figEvidenceIds = [
      ...ov.figureEvidence.target.map((e) => e.evidenceId),
      ...ov.figureEvidence.signed.map((e) => e.evidenceId),
      ...ov.figureEvidence.highConfidence.map((e) => e.evidenceId),
    ]

    const header = h(
      'div',
      { class: 'brief-header', id: 'brief-hero' },
      h(
        'div',
        null,
        h(
          'div',
          { class: 'brief-eyebrow' },
          h('span', null, `${REAL_SNAPSHOT.asOf.slice(0, 4)} 年第 ${isoWeekOf(REAL_SNAPSHOT.asOf)} 周 · `),
          h('span', { 'data-testid': 'last-read-at' }, lastReadAt),
        ),
        h('h1', { class: 'brief-title' }, '今天先拍板这 3 件事'),
        h(
          'p',
          { class: 'brief-sub' },
          '按规则从季度结果、高危商机与在谈报价里自动交叉筛出；每条结论都能点开右侧原件核对。',
        ),
      ),
    )

    const imperfectBanner =
      rt.isMailLagging
        ? h(
            'div',
            { class: 'notice-bar', role: 'status', 'data-testid': 'mail-lag-banner' },
            svgIcon('warn'),
            h(
              'div',
              null,
              h('strong', null, '数据新鲜度提醒：'),
              IMPERFECT_OVERLAY.mailLagMessage,
              reality === 'imperfect' ? ' 另有一份导出表因含合并单元格已安全跳过（点击顶栏来源胶囊查看详情）。' : '',
            ),
          )
        : null

    const alertGrid = h(
      'section',
      { class: 'alert-grid', 'aria-label': '优先拍板警报' },
      ...priorityAlerts.map((a) =>
        h(
          'article',
          { class: `alert-card ${a.severity}`, 'data-alert-id': a.id },
          h(
            'div',
            { class: 'alert-eyebrow' },
            h('span', null, a.eyebrow),
            h('span', { class: `badge ${a.severity === 'critical' ? 'danger' : 'warn'}` }, a.severity === 'critical' ? '红灯' : '琥珀'),
          ),
          h('h2', { class: 'alert-title' }, a.title),
          h('p', { class: 'alert-summary' }, a.summary),
          h('div', { class: 'alert-tags' }, ...a.linkedBadges.map((b) => h('span', { class: 'badge neutral' }, b))),
          h(
            'div',
            { class: 'alert-actions' },
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-sm btn-primary',
                onclick: (e: Event) => {
                  if (a.primaryAction.target === 'sandbox') {
                    document.getElementById('quote-sandbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  } else if (a.primaryAction.target === 'evidence') {
                    openEvidence(a.evidenceIds, a.primaryAction.payload, e.currentTarget as HTMLElement)
                  } else {
                    document.getElementById('sec-money')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                },
              },
              a.primaryAction.label,
            ),
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-sm',
                onclick: () => launchScenarioToSession(a.secondaryAction.scenarioId),
              },
              `${a.secondaryAction.label} →`,
            ),
          ),
          h('div', { class: 'alert-rule' }, a.ruleLabel),
        )
      ),
    )

    const jumpStrip = h(
      'nav',
      { class: 'jump-strip', 'aria-label': '快速跳转到模块', 'data-testid': 'jump-strip' },
      h(
        'button',
        {
          type: 'button',
          class: 'jump-pill danger',
          onclick: () => document.getElementById('sec-money')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        },
        h('span', { class: 'jp-num' }, '01'),
        h('span', null, '钱够不够'),
        h('span', { class: 'jp-meta num' }, liveFig.gapCents > 0 ? `· 差 ${formatWanFromCents(liveFig.gapCents)}` : `· 超 ${formatWanFromCents(-liveFig.gapCents)}`),
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'jump-pill warn',
          onclick: () => document.getElementById('sec-risk')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        },
        h('span', { class: 'jp-num' }, '02'),
        h('span', null, '哪单要出事'),
        h('span', { class: 'jp-meta num' }, `· ${hl.flaggedDealCount} 单红灯/观察`),
      ),
      h(
        'button',
        {
          type: 'button',
          class: `jump-pill ${base.verdict === '不能接' ? 'danger' : base.verdict === '有条件接' ? 'warn' : 'good'}`,
          onclick: () => document.getElementById('sec-quote')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        },
        h('span', { class: 'jp-num' }, '03'),
        h('span', null, '报价与沙盒'),
        h('span', { class: 'jp-meta num' }, `· ${formatBps(base.costs.grossMarginBps)} ${base.verdict}`),
      ),
    )

    // ===== 01 钱够不够 (M1) =====
    const moneySection = h(
      'section',
      { class: 'section', id: 'sec-money' },
      h(
        'div',
        { class: 'section-head' },
        h(
          'div',
          null,
          h('div', { class: 'section-num' }, '01 · 钱够不够（M1 生意总览）'),
          h(
            'div',
            { class: 'section-hero-row' },
            h(
              'span',
              { class: `hero-number ${liveFig.gapCents > 0 ? 'danger' : 'good'} num` },
              liveFig.gapCents > 0 ? `还差 ${formatCents(liveFig.gapCents)}` : liveFig.gapCents === 0 ? '刚好覆盖目标' : `超出目标 ${formatCents(-liveFig.gapCents)}`,
            ),
            h('span', { class: 'badge info' }, fig.confidence.gap),
          ),
        ),
        h(
          'div',
          { class: 'section-actions' },
          rt.highConfModified
            ? h('span', { class: 'badge info' }, `高置信门槛 ${formatBps(customRules.highConfidenceMinBps)}（定制）`)
            : null,
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm',
              onclick: (e: Event) => openEvidence(figEvidenceIds, figEvidenceIds[0], e.currentTarget as HTMLElement),
            },
            '查看数字出处',
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm',
              onclick: () => launchScenarioToSession('cash-overdue'),
            },
            '问管家 →',
          ),
        ),
      ),
      h(
        'div',
        { class: 'kpi-strip' },
        h('div', { class: 'kpi-cell' }, h('div', { class: 'kpi-label' }, '本季目标', h('span', { class: 'badge good' }, fig.confidence.target)), h('div', { class: 'kpi-value num' }, formatCents(liveFig.targetCents))),
        h('div', { class: 'kpi-cell' }, h('div', { class: 'kpi-label' }, '已签合同', h('span', { class: 'badge good' }, fig.confidence.signed)), h('div', { class: 'kpi-value num' }, formatCents(liveFig.signedCents))),
        h('div', { class: 'kpi-cell' }, h('div', { class: 'kpi-label' }, '高置信在途', h('span', { class: 'badge info' }, fig.confidence.highConfidence)), h('div', { class: 'kpi-value num' }, formatCents(liveFig.highConfidenceCents))),
        h('div', { class: 'kpi-cell' }, h('div', { class: 'kpi-label' }, '缺口', h('span', { class: `badge ${liveFig.gapCents > 0 ? 'danger' : 'good'}` }, fig.confidence.gap)), h('div', { class: 'kpi-value num', style: liveFig.gapCents > 0 ? 'color:var(--danger)' : 'color:var(--good)' }, formatCents(liveFig.gapCents))),
      ),
      h(
        'div',
        { class: 'coverage-bar-wrap' },
        h(
          'div',
          { class: 'coverage-bar', role: 'img', 'aria-label': `已签 ${formatCents(liveFig.signedCents)}，高置信在途 ${formatCents(liveFig.highConfidenceCents)}，缺口 ${formatCents(liveFig.gapCents)}` },
          h('div', { class: 'seg-signed', style: `width:${signedPct.toFixed(2)}%` }),
          h('div', { class: 'seg-high', style: `width:${highPct.toFixed(2)}%` }),
          h('div', { class: 'seg-gap', style: `width:${gapPct.toFixed(2)}%` }),
        ),
        h(
          'div',
          { class: 'coverage-legend' },
          h('span', { class: 'leg-item' }, h('span', { class: 'leg-swatch signed' }), `已签 ${Math.round(signedPct)}%`),
          h('span', { class: 'leg-item' }, h('span', { class: 'leg-swatch high' }), `高置信在途 ${Math.round(highPct)}%`),
          h('span', { class: 'leg-item' }, h('span', { class: 'leg-swatch gap' }), `缺口 ${Math.round(gapPct)}%`),
        ),
      ),
      h(
        'div',
        { class: 'panel' },
        h(
          'div',
          { class: 'panel-head' },
          h('h3', { class: 'panel-title' }, '缺口候选三单（按金额，已联接商机体检）'),
          h('span', { class: 'panel-sub' }, '不按赢单概率排序；红灯单不能盲目计入确定收入'),
        ),
        h(
          'div',
          { class: 'gap-table' },
          ...gapDealsJoined.map((d) =>
            h(
              'div',
              { class: `gap-row${d.healthLabel === '危险' ? ' danger-row' : ''}` },
              h(
                'div',
                null,
                h('div', { class: 'gap-name' }, d.name),
                h('div', { class: 'gap-meta' }, `${d.opportunityId} · ${d.stage}（概率 ${formatBps(d.probabilityBps)}）`),
              ),
              h(
                'div',
                null,
                h('div', { class: 'gap-amount num' }, formatCents(d.amountCents)),
                d.wowDeltaCents !== null
                  ? h('div', { class: 'gap-delta num' }, `上周 ${formatSignedCents(d.wowDeltaCents)}`)
                  : null,
              ),
              h(
                'div',
                null,
                h(
                  'span',
                  { class: `badge ${d.healthLabel === '危险' ? 'danger' : d.healthLabel === '观察' ? 'warn' : 'neutral'}` },
                  d.healthLabel === '危险'
                    ? `危险 · ${d.flaggedCount} 红灯`
                    : d.healthLabel === '观察'
                      ? `观察 · ${d.flaggedCount} 项`
                      : `待核实 · ${d.unknownCount} 项`,
                ),
              ),
              h('div', { class: 'gap-missing' }, `还差：${d.missingCondition}`),
              h(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-sm',
                  onclick: (e: Event) => openEvidence(d.evidenceIds, d.evidenceIds[0], e.currentTarget as HTMLElement),
                },
                '看原件',
              ),
            )
          ),
        ),
      ),
      h(
        'div',
        { class: 'two-col' },
        h(
          'div',
          { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', { class: 'panel-title' }, '本周变动'), h('span', { class: 'panel-sub' }, `对比快照 ${ov.weekOverWeek.baselineCapturedAt}`)),
          ...ov.weekOverWeek.changes.map((c) => {
            const evIds = c.evidence.map((e) => e.evidenceId)
            const isUp = (c.deltaCents ?? 0) > 0
            return h(
              'div',
              { class: 'wow-item' },
              h(
                'div',
                { class: 'wow-left' },
                h('div', { class: 'wow-title' }, c.name),
                h('div', { class: 'wow-reason' }, c.reason ?? '未说明变动原因'),
                h('div', { style: 'margin-top:4px' }, h('button', { type: 'button', class: 'btn-chip', onclick: (e: Event) => openEvidence(evIds, evIds[0], e.currentTarget as HTMLElement) }, '对照前后证据')),
              ),
              h('div', { class: `wow-delta num ${isUp ? 'up' : 'down'}` }, formatSignedCents(c.deltaCents)),
            )
          }),
        ),
        h(
          'div',
          { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', { class: 'panel-title' }, '本季回款计划'), h('span', { class: 'panel-sub' }, '来自合同约定回款节点')),
          h(
            'div',
            { class: 'kv-table' },
            h('div', { class: 'kv-row' }, h('span', { class: 'k' }, '本季应回'), h('span', { class: 'v num' }, formatCents(ov.collections.dueCents))),
            h('div', { class: 'kv-row' }, h('span', { class: 'k' }, '已到账'), h('span', { class: 'v num', style: 'color:var(--good)' }, formatCents(ov.collections.receivedCents))),
            h('div', { class: 'kv-row' }, h('span', { class: 'k' }, '本季未回'), h('span', { class: 'v num' }, formatCents(ov.collections.outstandingCents))),
            h('div', { class: 'kv-row' }, h('span', { class: 'k' }, '其中已逾期', h('span', { class: 'badge danger' }, '需催收')), h('span', { class: 'v num', style: 'color:var(--danger)' }, formatCents(ov.collections.overdueCents))),
          ),
          h(
            'div',
            { class: 'ev-chips-row' },
            ...overdueItems
              .filter((i) => i.overdue)
              .map((i) => {
                const ref = evidenceIndex.get(i.evidenceId)
                return ref ? renderEvidenceChip(ref, ov.collections.evidence.map((e) => e.evidenceId)) : null
              }),
          ),
        ),
      ),
      rt.showFinanceRecon
        ? h(
            'div',
            { class: 'recon-card', 'data-testid': 'finance-reconciliation' },
            h('div', { class: 'recon-head' }, svgIcon('warn'), h('span', null, '业财口径差异提示：会计应收余额与合同回款计划存在差异，已分开展示、不混算')),
            h(
              'div',
              { class: 'recon-grid' },
              h(
                'div',
                { class: 'recon-box' },
                h('div', { class: 'label' }, IMPERFECT_OVERLAY.financeSourceName),
                h('div', { class: 'val num' }, formatCents(IMPERFECT_OVERLAY.financeReceivableBalanceCents)),
                h('div', { class: 'sub' }, `${IMPERFECT_OVERLAY.financePeriod} · 会计科目余额`),
              ),
              h(
                'div',
                { class: 'recon-box' },
                h('div', { class: 'label' }, '业务回款计划 · 本季未回'),
                h('div', { class: 'val num' }, formatCents(ov.collections.outstandingCents)),
                h('div', { class: 'sub' }, `其中已逾期 ${formatCents(ov.collections.overdueCents)} · 合同约定现金流`),
              ),
            ),
            h('p', { class: 'recon-note' }, IMPERFECT_OVERLAY.financeDiffReason),
          )
        : null,
    )

    // ===== 02 哪单要出事 (M2) =====
    const allFocusDeals = hl.opportunities.filter((o) => o.health.flaggedCount > 0 || o.health.unknownCount > 0)
    const filteredDeals = allFocusDeals.filter((o) => {
      if (riskFilter === 'flagged') return o.health.flaggedCount > 0
      if (riskFilter === 'unverified') return o.health.flaggedCount === 0 && o.health.unknownCount > 0
      return true
    })

    const riskSection = h(
      'section',
      { class: 'section', id: 'sec-risk' },
      h(
        'div',
        { class: 'section-head' },
        h(
          'div',
          null,
          h('div', { class: 'section-num' }, '02 · 哪单要出事（M2 商机体检）'),
          h(
            'div',
            { class: 'section-hero-row' },
            h('span', { class: 'hero-number num' }, `${hl.flaggedDealCount} 单有已发现风险`),
            h('span', { class: 'badge warn' }, `${hl.unknownDealCount} 单待核实`),
            rt.isMailLagging
              ? h('span', { class: 'badge warn', 'data-testid': 'm2-lag-badge' }, `邮件滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天 · 近 ${IMPERFECT_OVERLAY.mailLagDays} 天「未见异常」不可定论`)
              : null,
          ),
        ),
        h(
          'div',
          { class: 'segmented', role: 'group', 'aria-label': '商机筛选' },
          ...([
            ['all', `全部关注 (${allFocusDeals.length})`],
            ['flagged', `危险与观察 (${hl.flaggedDealCount})`],
            ['unverified', `待核实 (${hl.unknownDealCount})`],
          ] as const).map(([key, label]) =>
            h(
              'button',
              {
                type: 'button',
                class: 'seg-btn',
                'aria-pressed': riskFilter === key ? 'true' : 'false',
                onclick: () => {
                  riskFilter = key
                  render()
                },
              },
              label,
            )
          ),
        ),
      ),
      h(
        'div',
        { class: 'deal-list' },
        ...filteredDeals.map((opp) => {
          const isExpanded = expandedDeals.has(opp.opportunityId)
          const visibleRisks = isExpanded ? opp.risks : opp.risks.filter((r) => r.state !== '未见异常').slice(0, 2)
          const hiddenCount = opp.risks.length - visibleRisks.length
          const toneClass = opp.health.label === '危险' ? 'danger' : opp.health.label === '观察' ? 'watch' : 'unverified'
          const badgeClass = opp.health.label === '危险' ? 'danger' : opp.health.label === '观察' ? 'warn' : 'neutral'
          return h(
            'article',
            { class: `deal-card ${toneClass}`, 'data-deal-id': opp.opportunityId },
            h(
              'div',
              { class: 'deal-top' },
              h(
                'div',
                { class: 'deal-id-block' },
                h('span', { class: `badge ${badgeClass}` }, opp.health.label),
                rt.isMailLagging
                  ? h('span', { class: 'badge warn' }, `邮件滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天`)
                  : null,
                h('h3', { class: 'deal-name' }, opp.name),
                h('span', { class: 'deal-meta num' }, `${formatCents(opp.amountCents)} · ${opp.stage} · ${opp.owner} · 预计 ${opp.expectedCloseDate}`),
              ),
              h(
                'div',
                { style: 'display:flex;gap:6px;flex-wrap:wrap' },
                opp.opportunityId === 'OPP-1102'
                  ? h('button', { type: 'button', class: 'btn btn-sm', onclick: () => launchScenarioToSession('risk-lanshan') }, '追问此单 →')
                  : opp.opportunityId === 'OPP-1101'
                    ? h('button', { type: 'button', class: 'btn btn-sm', onclick: () => launchScenarioToSession('quote-jiangbei') }, '对照报价 →')
                    : null,
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'btn btn-sm btn-ghost',
                    onclick: () => {
                      if (expandedDeals.has(opp.opportunityId)) expandedDeals.delete(opp.opportunityId)
                      else expandedDeals.add(opp.opportunityId)
                      render()
                    },
                  },
                  isExpanded ? '收起体检项' : `展开全部 ${opp.risks.length} 项${hiddenCount > 0 ? ` (+${hiddenCount})` : ''}`,
                ),
              ),
            ),
            h(
              'div',
              { class: 'risk-item-list' },
              ...visibleRisks.map((r) => {
                const evs = 'evidence' in r ? r.evidence : []
                const groupIds = evs.map((e) => e.evidenceId)
                const docEv = evs.find((e) => e.kind === 'document')
                const stateTone = r.state === '已发现' ? 'danger' : r.state === '待核实' ? 'warn' : 'good'
                return h(
                  'div',
                  { class: 'risk-row' },
                  h(
                    'div',
                    { class: 'risk-row-head' },
                    h('strong', null, r.label),
                    h('span', { class: `badge ${stateTone}` }, r.state),
                    h('span', { class: 'badge neutral' }, r.confidence),
                  ),
                  h('p', { class: 'risk-detail' }, r.detail),
                  docEv ? h('p', { class: 'risk-quote' }, `“${docEv.excerpt}”`) : null,
                  evs.length > 0
                    ? h(
                        'div',
                        { class: 'ev-chips-row' },
                        ...evs.map((e) => {
                          const ref = evidenceIndex.get(e.evidenceId)
                          return ref ? renderEvidenceChip(ref, groupIds) : null
                        }),
                      )
                    : null,
                )
              }),
            ),
          )
        }),
      ),
    )

    // ===== 03 这笔报价能不能接 (M5 + 实时谈判沙盒) =====
    const RULER_MIN_BPS = -1000
    const RULER_MAX_BPS = 3000
    const RULER_SPAN_BPS = RULER_MAX_BPS - RULER_MIN_BPS
    const rulerPoint = (bps: bigint | null): { pct: number; clampedLow: boolean; clampedHigh: boolean } | null => {
      if (bps === null) return null
      const rawPct = ((Number(bps) - RULER_MIN_BPS) / RULER_SPAN_BPS) * 100
      return {
        pct: Math.max(0, Math.min(100, rawPct)),
        clampedLow: rawPct < 0,
        clampedHigh: rawPct > 100,
      }
    }
    const labelAlignClass = (pct: number) => (pct < 12 ? ' align-left' : pct > 88 ? ' align-right' : '')
    const basePoint = rulerPoint(base.costs.grossMarginBps)
    const simPoint = rulerPoint(sim.costs.grossMarginBps)
    const clampPct = (v: number) => Math.max(0, Math.min(100, v))
    const breakevenPos = clampPct(((0 - RULER_MIN_BPS) / RULER_SPAN_BPS) * 100)
    const floorPos = clampPct(((quoteRules.floorMarginBps - RULER_MIN_BPS) / RULER_SPAN_BPS) * 100)
    const targetPos = clampPct(((quoteRules.targetMarginBps - RULER_MIN_BPS) / RULER_SPAN_BPS) * 100)
    const formErrorEntries = Object.entries(formState.errors)
    const hasFormErrors = formErrorEntries.length > 0

    const totalCostNum = Number(base.costs.totalCostCents) || 1
    const costDirectPct = (base.input.directCostCents / totalCostNum) * 100
    const costLaborPct = (Number(base.costs.laborCostCents) / totalCostNum) * 100
    const costWarrantyPct = (Number(base.costs.warrantyCostCents) / totalCostNum) * 100
    const costFundPct = Math.max(0, 100 - costDirectPct - costLaborPct - costWarrantyPct)

    const applyField = (field: Exclude<keyof SandboxFormState, 'errors'>, raw: string) => {
      formState[field] = raw
      const errs = { ...formState.errors }
      delete errs[field]
      if (field === 'quoteWan') {
        const res = parseWanInputToCents(raw)
        if (!res.ok) errs[field] = res.reason
        else sandboxPatch = { ...sandboxPatch, quoteAmountCents: res.value }
      } else if (field === 'personDays') {
        const res = parseStrictInt(raw, INPUT_BOUNDS.personDaysMin, INPUT_BOUNDS.personDaysMax, '实施人天')
        if (!res.ok) errs[field] = res.reason
        else sandboxPatch = { ...sandboxPatch, personDaysHundredths: res.value * 100 }
      } else if (field === 'warrantyYears') {
        const res = parseStrictInt(raw, INPUT_BOUNDS.warrantyYearsMin, INPUT_BOUNDS.warrantyYearsMax, '质保年数')
        if (!res.ok) errs[field] = res.reason
        else sandboxPatch = { ...sandboxPatch, warrantyYears: res.value }
      } else if (field === 'fundingDays') {
        const res = parseStrictInt(raw, INPUT_BOUNDS.fundingDaysMin, INPUT_BOUNDS.fundingDaysMax, '垫资天数')
        if (!res.ok) errs[field] = res.reason
        else sandboxPatch = { ...sandboxPatch, fundingDays: res.value }
      } else if (field === 'advancePct') {
        const res = parsePercentInputToBps(raw)
        if (!res.ok) errs[field] = res.reason
        else sandboxPatch = { ...sandboxPatch, advanceRatioBps: res.value }
      }
      formState.errors = errs
      // Preserve caret and focus across live recalculation
      const activeId = (document.activeElement as HTMLElement | null)?.id
      const selStart = activeId ? (document.activeElement as HTMLInputElement).selectionStart : null
      render()
      if (activeId) {
        const nextEl = document.getElementById(activeId) as HTMLInputElement | null
        if (nextEl) {
          nextEl.focus({ preventScroll: true })
          if (selStart !== null && typeof nextEl.setSelectionRange === 'function') {
            try { nextEl.setSelectionRange(selStart, selStart) } catch { /* noop */ }
          }
        }
      }
    }

    const resetSandbox = () => {
      sandboxPatch = {}
      syncFormFromPatch()
      render()
      showToast('已还原原报价单 BJ-2026-1201')
    }

    const quoteSection = h(
      'section',
      { class: 'section', id: 'sec-quote' },
      h(
        'div',
        { class: 'section-head' },
        h(
          'div',
          null,
          h('div', { class: 'section-num' }, `03 · 这笔报价能不能接（M5 报价算账 · ${primaryQuote.quoteId}）`),
          h(
            'div',
            { class: 'section-hero-row' },
            h('span', { class: `hero-number ${base.verdict === '不能接' ? 'danger' : 'warn'}` }, base.verdict),
            h('span', { class: 'badge neutral num' }, `${primaryQuote.project} · 真实毛利 ${formatBps(base.costs.grossMarginBps)}`),
          ),
        ),
        h(
          'div',
          { class: 'section-actions' },
          rt.rulesModified
            ? h(
                'button',
                {
                  type: 'button',
                  class: 'btn-chip',
                  style: 'border-color:var(--info-line);background:var(--info-bg);color:var(--info)',
                  onclick: () => {
                    customRules = getDefaultRulesOverride()
                    syncRulesFormFromOverride()
                    render()
                    showToast('已还原默认规则阈值')
                  },
                },
                '定制规则生效 · 还原默认',
              )
            : null,
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm',
              onclick: (e: Event) => openEvidence([primaryQuote.evidence[0].evidenceId, ...primaryQuote.historyDeviation.evidence.map((x) => x.evidenceId)], primaryQuote.evidence[0].evidenceId, e.currentTarget as HTMLElement),
            },
            '查看报价单与历史样本',
          ),
        ),
      ),

      // Baseline Ledger Card + Margin Ruler
      h(
        'div',
        { class: 'ruler-card' },
        h(
          'div',
          { class: 'ruler-wrap', 'aria-label': `毛利红线尺（-10% 至 30%）：基准 ${formatBps(base.costs.grossMarginBps)}，底线 ${formatBps(quoteRules.floorMarginBps)}，目标 ${formatBps(quoteRules.targetMarginBps)}` },
          h(
            'div',
            {
              class: 'ruler-track',
              style: `--ruler-zero-pct:${breakevenPos.toFixed(2)}%;--ruler-floor-pct:${floorPos.toFixed(2)}%;--ruler-target-pct:${Math.max(floorPos, targetPos).toFixed(2)}%`,
            },
            h('div', { class: 'ruler-tick breakeven', style: `left:${breakevenPos.toFixed(2)}%` }),
            h('span', { class: 'ruler-tick-label', style: `left:${breakevenPos.toFixed(2)}%` }, '0% 盈亏线'),
            h('div', { class: 'ruler-tick floor', style: `left:${floorPos.toFixed(2)}%` }),
            h('span', { class: 'ruler-tick-label', style: `left:${floorPos.toFixed(2)}%` }, `底线 ${bpsToPctText(quoteRules.floorMarginBps)}%`),
            h('div', { class: 'ruler-tick target', style: `left:${targetPos.toFixed(2)}%` }),
            h('span', { class: 'ruler-tick-label', style: `left:${targetPos.toFixed(2)}%` }, `目标 ${bpsToPctText(quoteRules.targetMarginBps)}%`),
            basePoint !== null
              ? h('div', { class: 'ruler-marker base', style: `left:${basePoint.pct.toFixed(2)}%`, title: `原报价基准 ${formatBps(base.costs.grossMarginBps)}` })
              : null,
            basePoint !== null
              ? h(
                  'span',
                  { class: `ruler-marker-label base${labelAlignClass(basePoint.pct)}`, style: `left:${basePoint.pct.toFixed(2)}%` },
                  `${basePoint.clampedLow ? '← ' : ''}原稿 ${formatBps(base.costs.grossMarginBps)}${basePoint.clampedHigh ? ' →' : ''}`,
                )
              : null,
            sandboxEval.isModified && simPoint !== null
              ? h('div', { class: 'ruler-marker sim', style: `left:${simPoint.pct.toFixed(2)}%`, title: `沙盒推演 ${formatBps(sim.costs.grossMarginBps)}` })
              : null,
            sandboxEval.isModified && simPoint !== null
              ? h(
                  'span',
                  { class: `ruler-marker-label sim${labelAlignClass(simPoint.pct)}`, style: `left:${simPoint.pct.toFixed(2)}%` },
                  `${simPoint.clampedLow ? '← ' : ''}推演 ${formatBps(sim.costs.grossMarginBps)}${simPoint.clampedHigh ? ' →' : ''}`,
                )
              : null,
          ),
          h(
            'div',
            { class: 'ruler-scale-ends', 'aria-hidden': 'true' },
            h('span', null, '-10%（亏损）'),
            h('span', null, '30%'),
          ),
        ),
        h(
          'div',
          { class: 'price-grid' },
          h('div', { class: 'price-box' }, h('div', { class: 'lbl' }, '当前含税报价'), h('div', { class: 'val num' }, formatCents(base.input.quoteAmountCents, true)), h('div', { class: 'sub num' }, `不含税收入 ${formatCents(base.costs.revenueExVatCents, true)}`)),
          h('div', { class: 'price-box' }, h('div', { class: 'lbl' }, `含税底线价（${formatBps(quoteRules.floorMarginBps)}）`), h('div', { class: 'val num', style: 'color:var(--danger)' }, base.floor.priceCents !== null ? formatCents(base.floor.priceCents, true) : '无有限报价解'), h('div', { class: 'sub num' }, base.floor.priceCents !== null ? `距底线差 ${formatSignedCents(BigInt(base.input.quoteAmountCents) - base.floor.priceCents, true)}` : base.floor.reason ?? '')),
          h('div', { class: 'price-box' }, h('div', { class: 'lbl' }, `含税目标价（${formatBps(quoteRules.targetMarginBps)}）`), h('div', { class: 'val num', style: 'color:var(--good)' }, base.target.priceCents !== null ? formatCents(base.target.priceCents, true) : '无有限报价解'), h('div', { class: 'sub num' }, base.target.priceCents !== null ? `距目标差 ${formatSignedCents(BigInt(base.input.quoteAmountCents) - base.target.priceCents, true)}` : base.target.reason ?? '')),
        ),
        h(
          'div',
          { class: 'two-col' },
          h(
            'div',
            null,
            h('div', { class: 'panel-title', style: 'margin-bottom:8px' }, '原报价四类成本（到分精算）'),
            h(
              'div',
              { class: 'cost-bar', role: 'img', 'aria-label': '四类成本占比' },
              h('div', { class: 'cost-seg-direct', style: `width:${costDirectPct.toFixed(2)}%` }),
              h('div', { class: 'cost-seg-labor', style: `width:${costLaborPct.toFixed(2)}%` }),
              h('div', { class: 'cost-seg-warranty', style: `width:${costWarrantyPct.toFixed(2)}%` }),
              h('div', { class: 'cost-seg-fund', style: `width:${costFundPct.toFixed(2)}%` }),
            ),
            h(
              'div',
              { class: 'kv-table', style: 'margin-top:8px' },
              h('div', { class: 'kv-row' }, h('span', { class: 'k' }, h('span', { class: 'swatch-dot cost-seg-direct' }), '直接成本'), h('span', { class: 'v num' }, formatCents(base.input.directCostCents, true))),
              h('div', { class: 'kv-row' }, h('span', { class: 'k' }, h('span', { class: 'swatch-dot cost-seg-labor' }), `实施人天（${formatPersonDays(base.input.personDaysHundredths)} × ${formatCents(base.input.dayRateCents)}）`), h('span', { class: 'v num' }, formatCents(base.costs.laborCostCents, true))),
              h('div', { class: 'kv-row' }, h('span', { class: 'k' }, h('span', { class: 'swatch-dot cost-seg-warranty' }), `质保（${base.input.warrantyYears} 年 × ${formatBps(base.input.warrantyRateBps)}）`), h('span', { class: 'v num' }, formatCents(base.costs.warrantyCostCents, true))),
              h('div', { class: 'kv-row' }, h('span', { class: 'k' }, h('span', { class: 'swatch-dot cost-seg-fund' }), `资金（${base.input.fundingDays} 天）与附加税费`), h('span', { class: 'v num' }, formatCents(base.costs.financingCostCents + base.costs.taxSurchargeCents, true))),
              h('div', { class: 'kv-row' }, h('span', { class: 'k', style: 'font-weight:650;color:var(--ink-primary)' }, '总成本 / 真实毛利'), h('span', { class: 'v num' }, `${formatCents(base.costs.totalCostCents, true)} / ${formatCents(base.costs.grossProfitCents, true)}`)),
            ),
          ),
          h(
            'div',
            null,
            h('div', { class: 'panel-title', style: 'margin-bottom:8px' }, `历史同类工程偏差（${primaryQuote.historyDeviation.sampleSize} 个样本中位数）`),
            h(
              'div',
              { class: 'history-grid' },
              ...primaryQuote.historyDeviation.items.map((it) =>
                h(
                  'div',
                  { class: `history-card${it.flagged ? ' flagged' : ''}` },
                  h('div', { class: 'lbl' }, it.label),
                  h('div', { class: 'cur num' }, it.currentText),
                  h('div', { class: 'base num' }, `中位数 ${it.baselineText}`),
                  h('div', { style: 'margin-top:4px' }, h('span', { class: `badge ${it.flagged ? 'danger' : 'neutral'} num` }, formatSignedBps(it.deviationBps))),
                )
              ),
            ),
            h('p', { class: 'panel-sub', style: 'margin-top:8px' }, '原报价实施人天与工期明显低于同类工程中位数，存在交付超支风险。'),
          ),
        ),
      ),

      // Interactive Negotiation Sandbox
      h(
        'div',
        { class: 'sandbox-panel', id: 'quote-sandbox' },
        h(
          'div',
          { class: `sandbox-banner${hasFormErrors ? ' invalid' : sandboxEval.isModified ? ' modified' : ''}`, 'data-testid': 'sandbox-banner' },
          h(
            'span',
            null,
            hasFormErrors
              ? h('strong', null, `输入待修正（${formErrorEntries.length} 项错误）：下方推演数字仍为上一组有效参数，修正前不可带入会话`)
              : sandboxEval.isModified
                ? h('strong', null, `沙盒试算中 · 原报价单 ${primaryQuote.quoteId} 未改动（已调整 ${sandboxEval.modifiedFields.length} 项）`)
                : '谈判筹码实时沙盒（直接调参即时推演底线与毛利，不影响原报价单）',
          ),
          sandboxEval.isModified || hasFormErrors
            ? h('button', { type: 'button', class: 'btn btn-sm', id: 'sandbox-reset-btn', onclick: resetSandbox }, '还原原报价')
            : null,
        ),
        h(
          'div',
          { class: 'sandbox-body' },
          h(
            'div',
            null,
            h('div', { class: 'lever-group-title' }, '直接影响真实毛利率的 4 个筹码'),
            h(
              'div',
              { class: 'lever-grid' },
              h(
                'div',
                { class: 'lever-box' },
                h('label', { for: 'sb-quote-wan' }, '含税报价'),
                h('div', { class: 'lever-input-row' }, h('input', { id: 'sb-quote-wan', type: 'text', inputmode: 'decimal', class: 'lever-input', value: formState.quoteWan, oninput: (e: Event) => applyField('quoteWan', (e.target as HTMLInputElement).value) }), h('span', { class: 'lever-unit' }, '万元')),
                h(
                  'div',
                  { class: 'lever-quick' },
                  base.floor.priceCents !== null
                    ? h('button', { type: 'button', class: 'btn-chip', onclick: () => { sandboxPatch = { ...sandboxPatch, quoteAmountCents: Number(base.floor.priceCents) }; syncFormFromPatch(); render() } }, `底线 ${formatWanFromCents(base.floor.priceCents)}`)
                    : null,
                  base.target.priceCents !== null
                    ? h('button', { type: 'button', class: 'btn-chip', onclick: () => { sandboxPatch = { ...sandboxPatch, quoteAmountCents: Number(base.target.priceCents) }; syncFormFromPatch(); render() } }, `目标 ${formatWanFromCents(base.target.priceCents)}`)
                    : null,
                ),
                formState.errors.quoteWan ? h('span', { class: 'lever-err' }, formState.errors.quoteWan) : null,
              ),
              h(
                'div',
                { class: 'lever-box' },
                h('label', { for: 'sb-days' }, '实施人天'),
                h('div', { class: 'lever-input-row' }, h('input', { id: 'sb-days', type: 'text', inputmode: 'numeric', class: 'lever-input', value: formState.personDays, oninput: (e: Event) => applyField('personDays', (e.target as HTMLInputElement).value) }), h('span', { class: 'lever-unit' }, '天')),
                historyBaseline
                  ? h('div', { class: 'lever-quick' }, h('button', { type: 'button', class: 'btn-chip', id: 'btn-stress-days', onclick: () => { sandboxPatch = { ...sandboxPatch, personDaysHundredths: historyBaseline.personDaysHundredths }; syncFormFromPatch(); render() } }, `历史中位数 ${formatPersonDays(historyBaseline.personDaysHundredths)} 天`))
                  : null,
                formState.errors.personDays ? h('span', { class: 'lever-err' }, formState.errors.personDays) : null,
              ),
              h(
                'div',
                { class: 'lever-box' },
                h('label', { for: 'sb-warranty' }, '质保年数'),
                h('div', { class: 'lever-input-row' }, h('input', { id: 'sb-warranty', type: 'text', inputmode: 'numeric', class: 'lever-input', value: formState.warrantyYears, oninput: (e: Event) => applyField('warrantyYears', (e.target as HTMLInputElement).value) }), h('span', { class: 'lever-unit' }, '年')),
                h('div', { class: 'lever-quick' }, h('button', { type: 'button', class: 'btn-chip', onclick: () => { sandboxPatch = { ...sandboxPatch, warrantyYears: quoteRules.maxStandardWarrantyYears }; syncFormFromPatch(); render() } }, `压回标准 ${quoteRules.maxStandardWarrantyYears} 年`)),
                formState.errors.warrantyYears ? h('span', { class: 'lever-err' }, formState.errors.warrantyYears) : null,
              ),
              h(
                'div',
                { class: 'lever-box' },
                h('label', { for: 'sb-funding' }, '垫资天数'),
                h('div', { class: 'lever-input-row' }, h('input', { id: 'sb-funding', type: 'text', inputmode: 'numeric', class: 'lever-input', value: formState.fundingDays, oninput: (e: Event) => applyField('fundingDays', (e.target as HTMLInputElement).value) }), h('span', { class: 'lever-unit' }, '天')),
                h('div', { class: 'lever-quick' }, h('button', { type: 'button', class: 'btn-chip', onclick: () => { sandboxPatch = { ...sandboxPatch, fundingDays: quoteRules.fundingDaysAlert }; syncFormFromPatch(); render() } }, `压至 ${quoteRules.fundingDaysAlert} 天`)),
                formState.errors.fundingDays ? h('span', { class: 'lever-err' }, formState.errors.fundingDays) : null,
              ),
            ),
          ),

          h(
            'div',
            { class: 'cashline-strip' },
            h(
              'div',
              { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' },
              h('label', { for: 'sb-advance', style: 'font-size:12.5px;font-weight:620;color:var(--ink-secondary)' }, '现金流条款红线 · 首付比例'),
              h('div', { class: 'lever-input-row', style: 'width:110px' }, h('input', { id: 'sb-advance', type: 'text', inputmode: 'decimal', class: 'lever-input', value: formState.advancePct, oninput: (e: Event) => applyField('advancePct', (e.target as HTMLInputElement).value) }), h('span', { class: 'lever-unit' }, '%')),
              h('button', { type: 'button', class: 'btn-chip', onclick: () => { sandboxPatch = { ...sandboxPatch, advanceRatioBps: quoteRules.minAdvanceRatioBps }; syncFormFromPatch(); render() } }, `提至底线 ${bpsToPctText(quoteRules.minAdvanceRatioBps)}%`),
            ),
            h('span', { class: 'cashline-note' }, '首付比例决定必谈条款与前期现金流压力；当前模型按「平均垫资额」静态计息，不把首付直接折算进毛利率公式。'),
            formState.errors.advancePct ? h('span', { class: 'lever-err' }, formState.errors.advancePct) : null,
          ),

          h(
            'div',
            { class: 'compare-grid' },
            h(
              'div',
              { class: 'compare-box' },
              h('div', { class: 'lbl' }, h('span', null, '原报价基准（锁定）'), h('span', { class: `badge ${base.verdict === '不能接' ? 'danger' : 'warn'}` }, base.verdict)),
              h('div', { class: 'big num', style: base.verdict === '不能接' ? 'color:var(--danger)' : '' }, formatBps(base.costs.grossMarginBps)),
              h('div', { class: 'meta num' }, `含税 ${formatCents(base.input.quoteAmountCents, true)} · 毛利额 ${formatCents(base.costs.grossProfitCents, true)}`),
            ),
            h(
              'div',
              { class: `compare-box${sandboxEval.isModified ? ' sim' : ''}${hasFormErrors ? ' stale' : ''}`, 'data-testid': 'sandbox-sim-box' },
              h(
                'div',
                { class: 'lbl' },
                h('span', null, hasFormErrors ? '上一组有效推演（输入待修正）' : sandboxEval.isModified ? '当前沙盒推演' : '与基准一致'),
                h('span', { class: `badge ${hasFormErrors ? 'danger' : sim.verdict === '不能接' ? 'danger' : sim.verdict === '有条件接' ? 'warn' : 'good'}` }, hasFormErrors ? '输入待修正' : sim.verdict),
              ),
              h(
                'div',
                { class: 'big num' },
                formatBps(sim.costs.grossMarginBps),
                sandboxEval.isModified && sandboxEval.marginDeltaBps !== null
                  ? h('span', { style: `font-size:13px;margin-left:8px;color:${sandboxEval.marginDeltaBps >= 0n ? 'var(--good)' : 'var(--danger)'}` }, formatSignedBps(sandboxEval.marginDeltaBps))
                  : null,
              ),
              h('div', { class: 'meta num' }, `毛利额 ${formatCents(sim.costs.grossProfitCents, true)}${sandboxEval.isModified ? `（${formatSignedCents(sandboxEval.profitDeltaCents, true)}）` : ''}`),
              h(
                'div',
                { class: 'meta num' },
                `新底线 ${sim.floor.priceCents !== null ? formatCents(sim.floor.priceCents, true) : '无有限解'} · 新目标 ${sim.target.priceCents !== null ? formatCents(sim.target.priceCents, true) : '无有限解'}`,
              ),
            ),
          ),

          sim.floor.priceCents === null || sim.target.priceCents === null
            ? h(
                'div',
                { class: 'unsolvable-box', 'data-testid': 'unsolvable-notice' },
                sim.floor.priceCents === null
                  ? `底线价无有限报价解：${sim.floor.reason ?? ''}`
                  : `目标价无有限报价解：${sim.target.reason ?? ''}`,
              )
            : null,

          sandboxEval.historyStress
            ? h(
                'div',
                { class: 'stress-guard', 'data-testid': 'history-stress-guard' },
                h(
                  'div',
                  { class: 'stress-guard-copy' },
                  h('strong', null, '历史现实压力提醒：'),
                  `当前按 ${formatPersonDays(sandboxEval.historyStress.currentPersonDays)} 人天估算，较同类工程中位数 ${formatPersonDays(sandboxEval.historyStress.baselinePersonDays)} 人天偏低 ${formatBps(-sandboxEval.historyStress.deviationBps)}。若实际交付跑满 ${formatPersonDays(sandboxEval.historyStress.baselinePersonDays)} 人天，本方案真实毛利率将跌至 `,
                  h('strong', { class: 'num' }, formatBps(sandboxEval.historyStress.stressMarginBps)),
                  `（毛利额 ${formatCents(sandboxEval.historyStress.stressProfitCents, true)} · ${sandboxEval.historyStress.stressVerdict}）。`,
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'btn btn-sm',
                    onclick: () => {
                      sandboxPatch = { ...sandboxPatch, personDaysHundredths: sandboxEval.historyStress!.baselinePersonDays }
                      syncFormFromPatch()
                      render()
                    },
                  },
                  `按 ${formatPersonDays(sandboxEval.historyStress.baselinePersonDays)} 人天压力试算`,
                ),
              )
            : null,

          h(
            'div',
            null,
            h('div', { class: 'lever-group-title' }, `当前方案必须谈的条款（${sim.mustNegotiate.length} 项）`),
            sim.mustNegotiate.length > 0
              ? h(
                  'div',
                  { class: 'terms-list' },
                  ...sim.mustNegotiate.map((m) => h('div', { class: 'term-item' }, h('span', { class: 'term-tag' }, m.label), h('span', null, m.demand))),
                )
              : h('p', { class: 'panel-sub', style: 'color:var(--good)' }, '当前参数已达到目标毛利且无硬性必谈条款红线。'),
          ),

          h(
            'div',
            { style: 'display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap' },
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-primary',
                id: 'send-sandbox-session-btn',
                disabled: hasFormErrors,
                title: hasFormErrors ? '请先修正沙盒输入错误再带入会话' : '将当前有效沙盒推演带入 deals 会话',
                onclick: () => {
                  if (hasFormErrors) return
                  launchScenarioToSession('quote-jiangbei')
                },
              },
              hasFormErrors ? '请先修正上方输入错误' : '带当前推演方案去问管家 → 生成谈判要点',
            ),
          ),
        ),
      ),
    )

    return h(
      'div',
      { style: 'display:flex;flex-direction:column;gap:24px;' },
      header,
      imperfectBanner,
      alertGrid,
      jumpStrip,
      moneySection,
      riskSection,
      quoteSection,
    )
  }

  const renderModelPortDrawer = () => {
    if (!modelDrawerOpen) return null
    const llmErrors = validateLlmDraft(llmDraft)
    const hasLlmErrors = Object.keys(llmErrors).length > 0
    const efforts = allowedReasoningEfforts(llmDraft.protocol)
    const snippetYaml = buildCordisOverlayYaml([], llmDraft)
    const isCustom = llmDraft.mode === 'custom-provider'
    const applyLlmText = (field: 'providerId' | 'baseURL' | 'apiKeyEnv' | 'modelId', val: string) => {
      llmDraft = { ...llmDraft, [field]: val }
      renderKeepCaret()
    }
    return h(
      'div',
      { class: 'model-drawer', id: 'model-port-drawer', 'data-testid': 'model-port-drawer' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' },
          svgIcon('sliders', 15),
          h('strong', { style: 'font-size:13.5px' }, '模型与路由口子（对齐 DSH llm-pi-ai / DeepSeek）'),
          h('span', { class: `badge ${hasLlmErrors ? 'danger' : 'info'}` }, hasLlmErrors ? '存在校验错误 · 已阻断导出' : isCustom ? `配置预览：${llmDraft.protocol}（仍走本地模拟）` : '当前运行：离线确定性路由'),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-sm btn-ghost',
            onclick: () => {
              modelDrawerOpen = false
              render()
            },
          },
          svgIcon('close', 14),
          '收起',
        ),
      ),
      h(
        'div',
        { class: 'scenario-chips' },
        ...LLM_PRESETS.map((preset) =>
          h(
            'button',
            {
              type: 'button',
              class: `btn btn-sm${llmDraft.providerId === preset.providerId && llmDraft.protocol === preset.protocol ? ' btn-primary' : ''}`,
              'data-llm-preset': preset.providerId,
              onclick: () => {
                const nextEfforts = allowedReasoningEfforts(preset.protocol)
                const safeEffort = nextEfforts.includes(preset.reasoningEffort) ? preset.reasoningEffort : nextEfforts[0]
                llmDraft = { ...preset, reasoningEffort: safeEffort }
                render()
                showToast(`已切换模型口子配置：${preset.displayName}（离线不发请求）`)
              },
            },
            preset.displayName,
          )
        ),
      ),
      isCustom
        ? h(
            'div',
            { class: 'custom-form-grid' },
            llmDraft.protocol !== 'deepseek-api'
              ? h(
                  'div',
                  { class: 'form-field' },
                  h('label', { for: 'llm-provider-id' }, 'Provider ID（小写唯一）'),
                  h('input', {
                    id: 'llm-provider-id',
                    type: 'text',
                    class: 'form-input mono',
                    value: llmDraft.providerId,
                    oninput: (e: Event) => applyLlmText('providerId', (e.target as HTMLInputElement).value),
                  }),
                  llmErrors.providerId ? h('span', { class: 'lever-err' }, llmErrors.providerId) : null,
                )
              : null,
            llmDraft.protocol !== 'deepseek-api'
              ? h(
                  'div',
                  { class: 'form-field' },
                  h('label', { for: 'llm-model-id' }, '模型 ID'),
                  h('input', {
                    id: 'llm-model-id',
                    type: 'text',
                    class: 'form-input mono',
                    value: llmDraft.modelId,
                    oninput: (e: Event) => applyLlmText('modelId', (e.target as HTMLInputElement).value),
                  }),
                  llmErrors.modelId ? h('span', { class: 'lever-err' }, llmErrors.modelId) : null,
                )
              : null,
            h(
              'div',
              { class: 'form-field' },
              h('label', { for: 'llm-base-url' }, '网关基础 URL（HTTPS 或本机回环）'),
              h('input', {
                id: 'llm-base-url',
                type: 'text',
                class: 'form-input mono',
                value: llmDraft.baseURL,
                oninput: (e: Event) => applyLlmText('baseURL', (e.target as HTMLInputElement).value),
              }),
              llmErrors.baseURL ? h('span', { class: 'lever-err' }, llmErrors.baseURL) : null,
            ),
            h(
              'div',
              { class: 'form-field' },
              h('label', { for: 'llm-apikey-env' }, '凭据环境变量名（绝不填明文密钥）'),
              h('input', {
                id: 'llm-apikey-env',
                type: 'text',
                class: 'form-input mono',
                value: llmDraft.apiKeyEnv,
                oninput: (e: Event) => applyLlmText('apiKeyEnv', (e.target as HTMLInputElement).value),
              }),
              llmErrors.apiKeyEnv ? h('span', { class: 'lever-err' }, llmErrors.apiKeyEnv) : null,
            ),
            h(
              'div',
              { class: 'form-field' },
              h('label', { for: 'llm-reasoning' }, `推理等级（${llmDraft.protocol} 支持）`),
              h(
                'select',
                {
                  id: 'llm-reasoning',
                  class: 'form-select',
                  value: llmDraft.reasoningEffort,
                  onchange: (e: Event) => {
                    llmDraft = { ...llmDraft, reasoningEffort: (e.target as HTMLSelectElement).value as LlmProviderDraft['reasoningEffort'] }
                    render()
                  },
                },
                ...efforts.map((eff) =>
                  h('option', { value: eff, selected: llmDraft.reasoningEffort === eff }, eff === 'off' ? 'off（关闭）' : eff)
                ),
              ),
              llmErrors.reasoningEffort ? h('span', { class: 'lever-err' }, llmErrors.reasoningEffort) : null,
            ),
          )
        : h('p', { class: 'panel-sub' }, '当前使用纯前端「本地确定性路由模拟」：无需 API Key、零网络请求；所有数字仍由 BigInt quote-engine 与真实快照算出。选择上方任一真实提供商可生成对应 DSH 目标行补丁 YAML。'),
      h(
        'div',
        { class: 'code-export-wrap' },
        h(
          'div',
          { class: 'code-export-head' },
          h('span', { class: 'mono', style: 'font-size:11.5px;color:var(--ink-secondary)' }, `protocol: ${llmDraft.protocol} · 零明文密钥`),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm',
              disabled: hasLlmErrors,
              onclick: () => copyConfigText(snippetYaml, '模型配置 YAML'),
            },
            svgIcon('copy', 13),
            hasLlmErrors ? '修正错误后可复制' : '复制 YAML',
          ),
        ),
        h('pre', { class: 'code-export' }, snippetYaml),
      ),
    )
  }

  const renderKeepCaret = () => {
    const active = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null
    const activeId = active?.id
    const selStart = active && typeof active.selectionStart === 'number' ? active.selectionStart : null
    render()
    if (activeId) {
      const nextEl = document.getElementById(activeId) as HTMLInputElement | HTMLTextAreaElement | null
      if (nextEl) {
        nextEl.focus({ preventScroll: true })
        if (selStart !== null && typeof nextEl.setSelectionRange === 'function') {
          try { nextEl.setSelectionRange(selStart, selStart) } catch { /* noop */ }
        }
      }
    }
  }

  const renderSessionView = () => {
    const rt = getRuntime()
    const isEmpty = reality === 'empty'
    const { scenarios } = buildSessionScenarios(sandboxPatch, reality, rt.effectiveQuoteRules, rt.connectorFlags)
    const visibleScenarios = isEmpty ? scenarios.filter((sc) => sc.id === 'schedule-enable') : scenarios
    const visibleMessages = isEmpty
      ? chatMessages.filter(
          (m) =>
            m.localNotice ||
            m.isMetaPort ||
            m.scenario?.id === 'schedule-enable' ||
            m.contextTag?.startsWith('schedule') ||
            m.contextTag?.startsWith('写回') ||
            m.contextTag?.startsWith('连接器') ||
            m.contextTag === '自由追问',
        )
      : chatMessages
    const msgNodes = visibleMessages.map((m) => {
      if (m.role === 'user') {
        return h(
          'div',
          { class: 'msg-user', id: `msg-${m.id}` },
          m.contextTag ? h('div', { class: 'msg-user-ctx' }, `上下文 · ${m.contextTag}`) : null,
          h('div', null, m.text ?? ''),
        )
      }
      if (m.guardBlock) {
        return h(
          'div',
          { class: 'msg-assistant', id: `msg-${m.id}` },
          m.routeBadge ? h('span', { class: 'route-badge' }, svgIcon('shield', 12), m.routeBadge) : null,
          h(
            'div',
            { class: 'guard-block-card', 'data-testid': 'guard-block-card' },
            h('div', { style: 'display:flex;align-items:center;gap:7px' }, svgIcon('shield', 15), h('h3', null, `只读守卫已拦截：${m.guardBlock.blockedTool}`)),
            h('p', null, m.guardBlock.reason),
            h('p', { class: 'panel-sub' }, `安全替代：${m.guardBlock.safeAlternative}`),
          ),
        )
      }
      if (m.localNotice) {
        return h(
          'div',
          { class: 'msg-assistant', id: `msg-${m.id}` },
          m.routeBadge ? h('span', { class: 'route-badge' }, m.routeBadge) : null,
          h(
            'div',
            { class: 'assistant-answer' },
            h('p', null, m.localNotice),
            m.fallbackSuggestions && m.fallbackSuggestions.length > 0
              ? h(
                  'div',
                  { class: 'fallback-chips' },
                  ...m.fallbackSuggestions.map((s) =>
                    h(
                      'button',
                      {
                        type: 'button',
                        class: 'btn-chip',
                        onclick: () => {
                          composerDraft = s
                          pendingScenario = null
                          submitComposer()
                        },
                      },
                      `试试：${s}`,
                    )
                  ),
                )
              : null,
          ),
        )
      }
      const sc = m.scenario!
      return h(
        'div',
        { class: 'msg-assistant', id: `msg-${m.id}` },
        m.routeBadge ? h('span', { class: 'route-badge' }, m.routeBadge) : null,
        m.appendNotice
          ? h('div', { class: 'notice-bar', role: 'status', 'data-testid': 'append-notice' }, svgIcon('warn'), h('span', null, m.appendNotice))
          : null,
        ...sc.tools.map((tool) => renderToolCard(tool)),
        h(
          'div',
          { class: 'assistant-answer' },
          h('h3', null, sc.answerTitle),
          h('p', null, sc.answerLead),
          ...sc.answerSections.map((sec) =>
            h(
              'div',
              { class: 'answer-section' },
              h('h4', null, sec.heading),
              h('ul', null, ...sec.bullets.map((b) => h('li', null, b))),
              sec.evidenceIds && sec.evidenceIds.length > 0
                ? h(
                    'div',
                    { class: 'ev-chips-row', style: 'margin-top:6px' },
                    ...sec.evidenceIds
                      .map((id) => evidenceIndex.get(id))
                      .filter((r): r is EvidenceChipRef => Boolean(r))
                      .map((ref) => renderEvidenceChip(ref, sec.evidenceIds)),
                  )
                : null,
            )
          ),
          h('div', { class: 'blind-spot' }, sc.blindSpotNote),
        ),
      )
    })

    const draftGuardEl = pendingDraftGuard
      ? h(
          'div',
          { class: 'draft-guard', role: 'alert', 'data-testid': 'draft-guard' },
          h('div', null, h('strong', null, '你有一段尚未发送的草稿，'), `是否用新追问「${pendingDraftGuard.scenario.label}」处理当前输入框？`),
          h(
            'div',
            { style: 'display:flex;gap:8px;flex-wrap:wrap' },
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-sm btn-primary',
                onclick: () => {
                  const sc = pendingDraftGuard!.scenario
                  composerDraft = sc.promptText
                  pendingScenario = sc
                  pendingDraftGuard = null
                  render()
                },
              },
              '替换草稿',
            ),
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-sm',
                onclick: () => {
                  const sc = pendingDraftGuard!.scenario
                  composerDraft = `${composerDraft.trim()}\n\n${sc.promptText}`
                  pendingScenario = sc
                  pendingDraftGuard = null
                  render()
                },
              },
              '追加到末尾',
            ),
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-sm btn-ghost',
                onclick: () => {
                  pendingDraftGuard = null
                  render()
                },
              },
              '保留原草稿',
            ),
          ),
        )
      : null

    return h(
      'div',
      { class: 'session-shell' },
      h(
        'div',
        { class: 'session-header' },
        h(
          'div',
          { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' },
          h('span', { class: 'preset-pill' }, svgIcon('book'), '生意管家 · deals 只读会话'),
          h(
            'button',
            {
              type: 'button',
              id: 'model-port-toggle',
              class: 'btn btn-sm',
              'aria-expanded': modelDrawerOpen ? 'true' : 'false',
              onclick: () => {
                modelDrawerOpen = !modelDrawerOpen
                render()
              },
            },
            svgIcon('sliders', 13),
            llmDraft.mode === 'custom-provider'
              ? `模型口子：${llmDraft.displayName}（配置预览·仍走本地模拟）`
              : `模型口子：${llmDraft.displayName}`,
          ),
        ),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: () => navigate('brief') }, '← 回本周晨报'),
      ),
      renderModelPortDrawer(),
      h(
        'div',
        { class: 'scenario-chips' },
        ...visibleScenarios.map((sc) =>
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm',
              'data-scenario': sc.id,
              onclick: () => submitComposer(sc),
            },
            `回放：${sc.label}`,
          )
        ),
        isEmpty
          ? h(
              'button',
              {
                type: 'button',
                class: 'btn btn-sm btn-primary',
                onclick: () => {
                  reality = 'complete'
                  connectors = createDefaultConnectors('complete')
                  probeResultById = {}
                  render()
                  showToast('已载入 2026Q4 演示账本')
                },
              },
              '体验演示账本（2026Q4）',
            )
          : null,
      ),
      visibleMessages.length === 0
        ? h(
            'div',
            { class: 'panel', style: 'padding:28px;text-align:center;align-items:center' },
            h('h2', { style: 'font-size:16px;font-weight:660' }, isEmpty ? '尚未接入业务数据，暂不显示演示追问' : '把晨报里的任意对象带进来，或直接试问自由追问'),
            h('p', { class: 'panel-sub', style: 'max-width:560px' }, isEmpty ? '请先接入只读业务表格与原始文档，或点击上方按钮载入演示账本；当前仍可预览每周主动简报节奏、配置模型口子或测试只读守卫拦截。' : '自由输入框已接通本地确定性路由模拟（如「如果江北机场报价 960 万、质保 2 年能接吗？」「海川新材有什么风险？」「帮我给宁海化工发一封催款邮件」）；点击上方「模型口子」可定制未来接入的 DeepSeek / 企业自建网关配置。'),
          )
        : h('div', { class: 'chat-stream' }, ...msgNodes),
      draftGuardEl,
      h(
        'div',
        { class: 'composer' },
        h('textarea', {
          id: 'session-composer-input',
          placeholder: '在这里输入你的追问（不会自动发送）…',
          value: composerDraft,
          oninput: (e: Event) => {
            composerDraft = (e.target as HTMLTextAreaElement).value
          },
          onkeydown: (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              submitComposer()
            }
          },
        }),
        h(
          'div',
          { class: 'composer-foot' },
          h('span', { class: 'composer-hint' }, pendingScenario ? `已关联场景：${pendingScenario.label} · ⌘/Ctrl + Enter 发送` : '只读会话 · 不写回业务系统、不代发邮件'),
          h(
            'div',
            { style: 'display:flex;gap:8px' },
            composerDraft
              ? h('button', { type: 'button', class: 'btn btn-sm btn-ghost', onclick: () => { composerDraft = ''; pendingScenario = null; render() } }, '清空')
              : null,
            h('button', { type: 'button', class: 'btn btn-sm btn-primary', id: 'session-send-btn', onclick: () => submitComposer() }, '发送追问'),
          ),
        ),
      ),
    )
  }

  const renderSourcesConnectorsTab = () => {
    const updateConnector = (id: string, patch: Partial<ConnectorSpec>) => {
      connectors = connectors.map((c) => (c.id === id ? { ...c, ...patch } : c))
      delete probeResultById[id]
      render()
    }
    const handleAddCustomMcp = () => {
      const name = customMcpForm.name.trim()
      if (!name) {
        customMcpForm = { ...customMcpForm, error: '请填写连接器显示名称' }
        render()
        return
      }
      const sn = validateServerName(customMcpForm.serverName)
      if (!sn.ok) {
        customMcpForm = { ...customMcpForm, error: sn.reason }
        render()
        return
      }
      if (connectors.some((c) => c.serverName === sn.value)) {
        customMcpForm = { ...customMcpForm, error: `serverName "${sn.value}" 已存在，请换一个唯一名称` }
        render()
        return
      }
      const cred = validateCredentialRef(customMcpForm.credentialRef)
      if (!cred.ok) {
        customMcpForm = { ...customMcpForm, error: cred.reason }
        render()
        return
      }
      const endpoint = customMcpForm.endpointOrCommand.trim()
      if (!endpoint) {
        customMcpForm = { ...customMcpForm, error: customMcpForm.transport === 'mcp-http' ? '请填写 Streamable HTTP MCP URL' : '请填写 stdio 启动命令' }
        render()
        return
      }
      const tools = customMcpForm.toolsText
        .split(/[,，\n]/)
        .map((t) => t.trim())
        .filter(Boolean)
      const created: ConnectorSpec = {
        id: `custom-${sn.value}`,
        layer: 'L2',
        name,
        adapterKind: customMcpForm.transport,
        serverName: sn.value,
        enabled: true,
        simStatus: 'connected',
        endpointOrCommand: endpoint,
        ...(customMcpForm.transport === 'mcp-stdio' ? { args: [] } : {}),
        credentialRef: cred.value,
        toolLoading: 'on-demand',
        discoveredTools: tools.length > 0 ? tools : ['query_readonly'],
        reconciliationMode: 'separate-books',
        notes: '用户自定义只读 MCP 槽位；已纳入只读守卫预演与 dsh --patch YAML 导出。',
        isCustom: true,
      }
      connectors = [...connectors, created]
      probeResultById = { ...probeResultById, [created.id]: simulateConnectorProbe(created) }
      customMcpForm = {
        name: '',
        serverName: '',
        transport: 'mcp-http',
        endpointOrCommand: '',
        credentialRef: '',
        toolsText: 'erp_query_ledger, erp_list_invoices, erp_create_voucher',
        error: '',
      }
      render()
      showToast(`已添加自定义只读 MCP：${created.serverName}`)
    }

    return h(
      'div',
      { style: 'display:flex;flex-direction:column;gap:16px', 'data-testid': 'connectors-studio' },
      h(
        'div',
        { class: 'notice-bar', role: 'status' },
        svgIcon('plug'),
        h(
          'div',
          null,
          h('strong', null, '离线定制槽位（零真实网络请求）：'),
          '本页对齐 DSH 0.3.0-rc.4 官方 ',
          h('span', { class: 'mono' }, '@deepseek-ai/dsh-feishu / dsh-dingtalk / dsh-mcp-client / ctx.credentials'),
          ' 契约。切换「邮箱滞后」或「好业财连通」会实时联动晨报与会话；点「模拟探测」可预演 ',
          h('span', { class: 'mono' }, 'ctx.tools.guard()'),
          ' 如何单调拦截写/发/删/审批工具。',
        ),
      ),
      h(
        'div',
        { class: 'connector-grid' },
        ...connectors.map((c) => {
          const guard = evaluateReadOnlyGuard(c.discoveredTools)
          const probe = probeResultById[c.id]
          const stateBadge =
            c.simStatus === 'connected'
              ? h('span', { class: 'badge good' }, '模拟连通')
              : c.simStatus === 'lagging'
                ? h('span', { class: 'badge warn' }, `滞后 ${c.lagDays ?? 0} 天`)
                : h('span', { class: 'badge neutral' }, '已停用')
          return h(
            'article',
            {
              class: `connector-card${c.simStatus === 'connected' ? ' active' : c.simStatus === 'lagging' ? ' lagging' : ''}`,
              'data-connector-id': c.id,
            },
            h(
              'div',
              { class: 'connector-head' },
              h(
                'div',
                { style: 'min-width:0' },
                h(
                  'div',
                  { style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px' },
                  h('span', { class: 'badge neutral' }, c.layer),
                  h('span', { class: 'badge info mono' }, c.adapterKind),
                  c.isCustom ? h('span', { class: 'badge good' }, '自定义') : null,
                ),
                h('h3', { class: 'connector-title' }, c.name),
                h('div', { class: 'connector-meta mono' }, `serverName: ${c.serverName} · ${c.endpointOrCommand}`),
                c.credentialRef
                  ? h('div', { class: 'connector-meta mono' }, `凭据引用: \${credential:${c.credentialRef}}`)
                  : null,
              ),
              stateBadge,
            ),
            h('p', { class: 'connector-notes' }, c.notes),
            h(
              'div',
              { class: 'tool-pills' },
              ...guard.allowed.map((t) => h('span', { class: 'tool-pill allow', title: '只读白名单放行' }, `✓ ${t}`)),
              ...guard.denied.map((d) => h('span', { class: 'tool-pill deny', title: d.reason }, `✕ ${d.tool}${d.kind === 'default-deny' ? '（未核准）' : ''}`)),
            ),
            h(
              'div',
              { class: 'connector-actions' },
              c.adapterKind !== 'builtin-l0'
                ? h(
                    'div',
                    { style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap' },
                    h(
                      'div',
                      { class: 'segmented', role: 'group', 'aria-label': `${c.name} 模拟状态` },
                      h(
                        'button',
                        {
                          type: 'button',
                          class: 'seg-btn',
                          'aria-pressed': !c.enabled ? 'true' : 'false',
                          onclick: () => updateConnector(c.id, { enabled: false, simStatus: 'disabled', lagDays: undefined, lastSync: undefined }),
                        },
                        '停用',
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          class: 'seg-btn',
                          'aria-pressed': c.enabled && c.simStatus === 'connected' ? 'true' : 'false',
                          onclick: () => updateConnector(c.id, { enabled: true, simStatus: 'connected', lagDays: undefined, lastSync: undefined }),
                        },
                        '模拟连通',
                      ),
                      c.id === 'l1-mail-imap'
                        ? h(
                            'button',
                            {
                              type: 'button',
                              class: 'seg-btn',
                              'aria-pressed': c.enabled && c.simStatus === 'lagging' ? 'true' : 'false',
                              onclick: () =>
                                updateConnector(c.id, {
                                  enabled: true,
                                  simStatus: 'lagging',
                                  lagDays: IMPERFECT_OVERLAY.mailLagDays,
                                  lastSync: IMPERFECT_OVERLAY.mailLastSync,
                                }),
                            },
                            `模拟滞后 ${IMPERFECT_OVERLAY.mailLagDays} 天`,
                          )
                        : null,
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        class: 'btn-chip mono',
                        'data-tool-loading-btn': c.id,
                        title: '切换 DSH mcp-client toolLoading 模式',
                        onclick: () => updateConnector(c.id, { toolLoading: c.toolLoading === 'on-demand' ? 'eager' : 'on-demand' }),
                      },
                      c.toolLoading,
                    ),
                    c.isCustom
                      ? h(
                          'button',
                          {
                            type: 'button',
                            class: 'btn btn-sm btn-ghost',
                            'data-remove-connector': c.id,
                            style: 'color:var(--danger)',
                            onclick: () => {
                              connectors = connectors.filter((item) => item.id !== c.id)
                              delete probeResultById[c.id]
                              render()
                              showToast(`已移除自定义连接器：${c.serverName}`)
                            },
                          },
                          '移除',
                        )
                      : null,
                  )
                : h('span', { class: 'panel-sub' }, '内置 L0 由顶栏现实态控制'),
              h(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-sm',
                  'data-probe-btn': c.id,
                  onclick: () => {
                    probeResultById = { ...probeResultById, [c.id]: simulateConnectorProbe(c) }
                    render()
                  },
                },
                svgIcon('shield', 13),
                '模拟探测 & 守卫预演',
              ),
            ),
            probe
              ? h(
                  'div',
                  { class: 'probe-panel', 'data-probe-result': c.id },
                  h(
                    'div',
                    { class: 'probe-head' },
                    h('strong', null, probe.summary),
                    h('span', { class: 'panel-sub mono' }, probe.simulatedLatencyLabel),
                  ),
                  ...probe.warnings.map((w) => h('div', { class: 'probe-warn' }, `• ${w}`)),
                )
              : null,
          )
        }),
      ),
      h(
        'div',
        { class: 'panel', id: 'custom-mcp-panel' },
        h(
          'div',
          { class: 'panel-head' },
          h('h3', { class: 'panel-title' }, '+ 新增自定义只读 MCP 连接器（如金蝶云星辰 / 自建 OA / 合同库）'),
          h('span', { class: 'panel-sub' }, '加入后立即进入守卫预演与 dsh --patch YAML 导出'),
        ),
        h(
          'div',
          { class: 'custom-form-grid' },
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'mcp-name' }, '连接器显示名称'),
            h('input', {
              id: 'mcp-name',
              type: 'text',
              class: 'form-input',
              placeholder: '如：金蝶云星辰应收只读',
              value: customMcpForm.name,
              oninput: (e: Event) => { customMcpForm = { ...customMcpForm, name: (e.target as HTMLInputElement).value, error: '' }; renderKeepCaret() },
            }),
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'mcp-server-name' }, 'serverName（1–32 位字母/数字/_/-）'),
            h('input', {
              id: 'mcp-server-name',
              type: 'text',
              class: 'form-input mono',
              placeholder: '如：kingdee_star',
              value: customMcpForm.serverName,
              oninput: (e: Event) => { customMcpForm = { ...customMcpForm, serverName: (e.target as HTMLInputElement).value, error: '' }; renderKeepCaret() },
            }),
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'mcp-transport' }, '传输方式'),
            h(
              'select',
              {
                id: 'mcp-transport',
                class: 'form-select',
                value: customMcpForm.transport,
                onchange: (e: Event) => {
                  customMcpForm = { ...customMcpForm, transport: (e.target as HTMLSelectElement).value as 'mcp-http' | 'mcp-stdio', error: '' }
                  render()
                },
              },
              h('option', { value: 'mcp-http', selected: customMcpForm.transport === 'mcp-http' }, 'streamable-http（远程内网 MCP）'),
              h('option', { value: 'mcp-stdio', selected: customMcpForm.transport === 'mcp-stdio' }, 'stdio（本机进程 MCP）'),
            ),
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'mcp-cred-ref' }, '凭据环境变量名（POSIX 大写，不填明文密钥）'),
            h('input', {
              id: 'mcp-cred-ref',
              type: 'text',
              class: 'form-input mono',
              placeholder: '如：KINGDEE_READ_TOKEN',
              value: customMcpForm.credentialRef,
              oninput: (e: Event) => { customMcpForm = { ...customMcpForm, credentialRef: (e.target as HTMLInputElement).value, error: '' }; renderKeepCaret() },
            }),
          ),
          h(
            'div',
            { class: 'form-field full' },
            h('label', { for: 'mcp-endpoint' }, customMcpForm.transport === 'mcp-http' ? 'MCP URL（HTTPS / 本机内网）' : 'stdio 启动命令'),
            h('input', {
              id: 'mcp-endpoint',
              type: 'text',
              class: 'form-input mono',
              placeholder: customMcpForm.transport === 'mcp-http' ? 'https://kingdee-ro.internal.example/mcp' : 'node ./adapters/custom-ro.js',
              value: customMcpForm.endpointOrCommand,
              oninput: (e: Event) => { customMcpForm = { ...customMcpForm, endpointOrCommand: (e.target as HTMLInputElement).value, error: '' }; renderKeepCaret() },
            }),
          ),
          h(
            'div',
            { class: 'form-field full' },
            h('label', { for: 'mcp-tools' }, '模拟发现工具列表（逗号分隔，含 write/create/send 等词会自动演示拦截）'),
            h('input', {
              id: 'mcp-tools',
              type: 'text',
              class: 'form-input mono',
              value: customMcpForm.toolsText,
              oninput: (e: Event) => { customMcpForm = { ...customMcpForm, toolsText: (e.target as HTMLInputElement).value }; renderKeepCaret() },
            }),
          ),
        ),
        customMcpForm.error ? h('div', { class: 'lever-err', 'data-testid': 'mcp-form-error' }, customMcpForm.error) : null,
        h(
          'div',
          { style: 'display:flex;justify-content:flex-end' },
          h('button', { type: 'button', class: 'btn btn-primary btn-sm', id: 'mcp-add-btn', onclick: handleAddCustomMcp }, '添加到只读槽位并预演守卫'),
        ),
      ),
    )
  }

  const renderSourcesCustomizeTab = () => {
    const rt = getRuntime()
    const previewEval = evaluateSingleQuote(baseInput, rt.effectiveQuoteRules)
    const rulesWarning =
      customRules.targetMarginBps < customRules.floorMarginBps
        ? '提示：目标毛利率低于底线毛利率；与真实引擎 rules.ts 一致，两个口径都保留，请复核。'
        : ''

    const applyRulePercent = (key: 'floorMarginBps' | 'targetMarginBps' | 'minAdvanceRatioBps' | 'highConfidenceMinBps', raw: string) => {
      customRulesForm = { ...customRulesForm, [key]: raw }
      const errs = { ...customRulesErrors }
      delete errs[key]
      const res = parsePercentInputToBps(raw)
      if (!res.ok) errs[key] = '请输入 0–100 之间的数字（最多 2 位小数）'
      else customRules = { ...customRules, [key]: res.value }
      customRulesErrors = errs
      renderKeepCaret()
    }

    const applyRuleInt = (key: 'maxStandardWarrantyYears' | 'fundingDaysAlert' | 'stagnationDays' | 'promiseBubbleDays', min: number, max: number, label: string, raw: string) => {
      customRulesForm = { ...customRulesForm, [key]: raw }
      const errs = { ...customRulesErrors }
      delete errs[key]
      const res = parseStrictInt(raw, min, max, label)
      if (!res.ok) errs[key] = res.reason
      else customRules = { ...customRules, [key]: res.value }
      customRulesErrors = errs
      renderKeepCaret()
    }

    const exportContent =
      exportTab === 'rules'
        ? buildExportedRulesJson(customRules)
        : exportTab === 'cordis'
          ? buildCordisOverlayYaml(connectors, llmDraft)
          : buildReadOnlyGuardPolicyJson(connectors)
    const exportFilename =
      exportTab === 'rules'
        ? '规则.json'
        : exportTab === 'cordis'
          ? 'company-overlay.cordis.yml'
          : 'readonly-guard-policy.json'

    return h(
      'div',
      { style: 'display:flex;flex-direction:column;gap:16px', 'data-testid': 'customize-studio' },
      h(
        'div',
        { class: 'panel' },
        h(
          'div',
          { class: 'panel-head' },
          h('h3', { class: 'panel-title' }, '业务规则定制（规则.json 实时覆盖）'),
          rt.rulesModified
            ? h(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-sm',
                  id: 'rules-reset-btn',
                  onclick: () => {
                    customRules = getDefaultRulesOverride()
                    syncRulesFormFromOverride()
                    render()
                    showToast('已还原默认规则阈值')
                  },
                },
                '还原默认规则',
              )
            : h('span', { class: 'badge good' }, '当前与仓库默认规则一致'),
        ),
        h('div', { class: 'lever-group-title' }, '实时联动本页引擎（6 项 · 即改即重算 M1 与 M5）'),
        h(
          'div',
          { class: 'rules-grid' },
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'rule-floor-pct' }, '底线毛利率 (%)'),
            h('input', { id: 'rule-floor-pct', type: 'text', inputmode: 'decimal', class: 'form-input num', value: customRulesForm.floorMarginBps, oninput: (e: Event) => applyRulePercent('floorMarginBps', (e.target as HTMLInputElement).value) }),
            customRulesErrors.floorMarginBps ? h('span', { class: 'lever-err' }, customRulesErrors.floorMarginBps) : null,
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'rule-target-pct' }, '目标毛利率 (%)'),
            h('input', { id: 'rule-target-pct', type: 'text', inputmode: 'decimal', class: 'form-input num', value: customRulesForm.targetMarginBps, oninput: (e: Event) => applyRulePercent('targetMarginBps', (e.target as HTMLInputElement).value) }),
            customRulesErrors.targetMarginBps ? h('span', { class: 'lever-err' }, customRulesErrors.targetMarginBps) : null,
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'rule-warranty' }, '标准质保上限 (年)'),
            h('input', { id: 'rule-warranty', type: 'text', inputmode: 'numeric', class: 'form-input num', value: customRulesForm.maxStandardWarrantyYears, oninput: (e: Event) => applyRuleInt('maxStandardWarrantyYears', 0, 100, '标准质保', (e.target as HTMLInputElement).value) }),
            customRulesErrors.maxStandardWarrantyYears ? h('span', { class: 'lever-err' }, customRulesErrors.maxStandardWarrantyYears) : null,
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'rule-advance-pct' }, '最低首付比例 (%)'),
            h('input', { id: 'rule-advance-pct', type: 'text', inputmode: 'decimal', class: 'form-input num', value: customRulesForm.minAdvanceRatioBps, oninput: (e: Event) => applyRulePercent('minAdvanceRatioBps', (e.target as HTMLInputElement).value) }),
            customRulesErrors.minAdvanceRatioBps ? h('span', { class: 'lever-err' }, customRulesErrors.minAdvanceRatioBps) : null,
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'rule-funding' }, '垫资警报天数'),
            h('input', { id: 'rule-funding', type: 'text', inputmode: 'numeric', class: 'form-input num', value: customRulesForm.fundingDaysAlert, oninput: (e: Event) => applyRuleInt('fundingDaysAlert', 0, 100000, '垫资警报天数', (e.target as HTMLInputElement).value) }),
            customRulesErrors.fundingDaysAlert ? h('span', { class: 'lever-err' }, customRulesErrors.fundingDaysAlert) : null,
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'rule-high-conf-pct' }, '高置信阈值 (%)'),
            h('input', { id: 'rule-high-conf-pct', type: 'text', inputmode: 'decimal', class: 'form-input num', value: customRulesForm.highConfidenceMinBps, oninput: (e: Event) => applyRulePercent('highConfidenceMinBps', (e.target as HTMLInputElement).value) }),
            customRulesErrors.highConfidenceMinBps ? h('span', { class: 'lever-err' }, customRulesErrors.highConfidenceMinBps) : null,
          ),
        ),
        h('div', { class: 'lever-group-title', style: 'margin-top:6px' }, '写入导出 规则.json，需 Host 重扫原始文档生效（2 项 · 离线原型不伪造重扫）'),
        h(
          'div',
          { class: 'rules-grid' },
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'rule-stagnation' }, '进度停滞阈值 (天)'),
            h('input', { id: 'rule-stagnation', type: 'text', inputmode: 'numeric', class: 'form-input num', value: customRulesForm.stagnationDays, oninput: (e: Event) => applyRuleInt('stagnationDays', 1, 3650, '进度停滞阈值', (e.target as HTMLInputElement).value) }),
            customRulesErrors.stagnationDays ? h('span', { class: 'lever-err' }, customRulesErrors.stagnationDays) : null,
          ),
          h(
            'div',
            { class: 'form-field' },
            h('label', { for: 'rule-promise' }, '承诺泡沫阈值 (天)'),
            h('input', { id: 'rule-promise', type: 'text', inputmode: 'numeric', class: 'form-input num', value: customRulesForm.promiseBubbleDays, oninput: (e: Event) => applyRuleInt('promiseBubbleDays', 1, 3650, '承诺泡沫阈值', (e.target as HTMLInputElement).value) }),
            customRulesErrors.promiseBubbleDays ? h('span', { class: 'lever-err' }, customRulesErrors.promiseBubbleDays) : null,
          ),
        ),
        rulesWarning ? h('div', { class: 'probe-warn' }, rulesWarning) : null,
        h(
          'div',
          { class: 'rule-preview-strip', 'data-testid': 'rule-live-preview' },
          h(
            'span',
            null,
            `M5 实时联动（${primaryQuote.quoteId} · 真实毛利 ${formatBps(previewEval.costs.grossMarginBps)}）：`,
            h('strong', { style: `margin-left:4px;color:${previewEval.verdict === '不能接' ? 'var(--danger)' : previewEval.verdict === '有条件接' ? 'var(--warn)' : 'var(--good)'}` }, previewEval.verdict),
            h('span', { class: 'panel-sub num', style: 'margin-left:8px' }, `底线价 ${previewEval.floor.priceCents !== null ? formatCents(previewEval.floor.priceCents, true) : '无有限解'} · 目标价 ${previewEval.target.priceCents !== null ? formatCents(previewEval.target.priceCents, true) : '无有限解'}`),
          ),
          h(
            'span',
            { class: 'panel-sub num' },
            `M1 高置信在途 ${formatCents(rt.liveOverview.highConfidenceCents)}（${rt.liveOverview.includedDealCount} 单） · 缺口 `,
            h('strong', { style: `color:${rt.liveOverview.gapCents > 0 ? 'var(--danger)' : 'var(--good)'}` }, formatCents(rt.liveOverview.gapCents)),
          ),
        ),
      ),
      h(
        'div',
        { class: 'code-export-wrap' },
        h(
          'div',
          { class: 'code-export-head' },
          h(
            'div',
            { class: 'segmented', role: 'tablist', 'aria-label': '导出配置切换' },
            ...([
              ['rules', '规则.json'],
              ['cordis', 'company-overlay.cordis.yml'],
              ['guard', 'readonly-guard-policy.json'],
            ] as const).map(([key, label]) =>
              h(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': exportTab === key ? 'true' : 'false',
                  class: 'seg-btn',
                  'data-export-tab': key,
                  style: exportTab === key ? 'background:var(--bg-canvas);color:var(--ink-primary);box-shadow:var(--shadow-sm);font-weight:620' : '',
                  onclick: () => {
                    exportTab = key
                    render()
                  },
                },
                label,
              )
            ),
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm',
              onclick: () => copyConfigText(exportContent, exportFilename),
            },
            svgIcon('copy', 13),
            `复制 ${exportFilename}`,
          ),
        ),
        h('pre', { class: 'code-export', 'data-testid': 'export-code-block' }, exportContent),
      ),
    )
  }

  const renderSourcesView = () => {
    const rt = getRuntime()
    const isEmpty = reality === 'empty'
    const readEntries = isEmpty ? [] : REAL_SOURCES.read
    const skippedEntries = isEmpty
      ? []
      : reality === 'imperfect'
        ? [...REAL_SOURCES.skipped, IMPERFECT_OVERLAY.skippedExtra]
        : [...REAL_SOURCES.skipped]

    const subtabBar = h(
      'div',
      { class: 'subtab-bar', role: 'tablist', 'aria-label': '数据与定制视图切换' },
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'subtab-btn',
          'data-sources-tab': 'lineage',
          'aria-selected': sourcesTab === 'lineage' ? 'true' : 'false',
          onclick: () => {
            sourcesTab = 'lineage'
            render()
          },
        },
        svgIcon('database', 14),
        '已读与血缘',
      ),
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'subtab-btn',
          'data-sources-tab': 'connectors',
          'aria-selected': sourcesTab === 'connectors' ? 'true' : 'false',
          onclick: () => {
            sourcesTab = 'connectors'
            render()
          },
        },
        svgIcon('plug', 14),
        `连接器与 MCP 定制（${rt.activeExternalCount}）`,
      ),
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'subtab-btn',
          'data-sources-tab': 'customize',
          'aria-selected': sourcesTab === 'customize' ? 'true' : 'false',
          onclick: () => {
            sourcesTab = 'customize'
            render()
          },
        },
        svgIcon('sliders', 14),
        rt.rulesModified ? '规则与配置导出 · 已改' : '规则与配置导出',
      ),
    )

    const lineageContent: Child[] = [
      rt.isMailLagging
        ? h(
            'div',
            { class: 'notice-bar', role: 'status' },
            svgIcon('warn'),
            h('div', null, h('strong', null, '当前为邮箱滞后模拟态：'), IMPERFECT_OVERLAY.mailLagMessage),
          )
        : null,
      h(
        'div',
        { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h3', { class: 'panel-title' }, `跳过 / 未读入清单（${skippedEntries.length}）`), h('span', { class: 'panel-sub' }, '读不到的表绝不当成 0')),
        skippedEntries.length === 0
          ? h('p', { class: 'panel-sub', style: isEmpty ? '' : 'color:var(--good)' }, isEmpty ? '尚未接入业务目录，暂无跳过记录。' : '当前完整演示账本中 0 份文件被跳过。切换到顶栏「滞后与冲突」可预览合并单元格 xlsx 被安全跳过与邮箱滞后的真实边界。')
          : h(
              'div',
              { class: 'kv-table' },
              ...skippedEntries.map((s) =>
                h('div', { class: 'kv-row' }, h('span', { class: 'k mono' }, String(s.file)), h('span', { class: 'v', style: 'color:var(--warn)' }, String(s.reason)))
              ),
            ),
      ),
      h(
        'div',
        { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h3', { class: 'panel-title' }, `本期已读账本与原件（${readEntries.length}）`), h('span', { class: 'panel-sub' }, isEmpty ? '接入后逐文件记录 SHA-256 摘要' : '每个文件均保留 SHA-256 摘要，保证可核查')),
        isEmpty
          ? h(
              'div',
              { style: 'display:flex;flex-direction:column;gap:12px;align-items:flex-start' },
              h('p', { class: 'panel-sub' }, '当前为首次冷启动空态，尚未读取任何演示账本或企业文件。'),
              h(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-sm btn-primary',
                  onclick: () => {
                    reality = 'complete'
                    connectors = createDefaultConnectors('complete')
                    probeResultById = {}
                    render()
                    showToast('已载入 2026Q4 演示账本')
                  },
                },
                '体验演示账本（2026Q4）',
              ),
            )
          : h(
              'div',
              { class: 'source-table' },
              h(
                'div',
                { class: 'source-row head' },
                h('span', null, '文件'),
                h('span', null, '类型'),
                h('span', { class: 'col-hide-sm' }, '体积'),
                h('span', { class: 'col-hide-sm' }, 'SHA-256 校验'),
              ),
              ...readEntries.map((e) => {
                const rec = e as { file: string; kind: string; bytes?: number; rows?: number; sha256?: string }
                return h(
                  'div',
                  { class: 'source-row' },
                  h('span', { class: 'file mono', title: rec.file }, rec.file),
                  h('span', null, rec.kind === 'table' ? `表格${rec.rows ? ` (${rec.rows}行)` : ''}` : rec.kind === 'snapshot' ? '周快照' : rec.kind === 'rules' ? '规则配置' : '原始文档'),
                  h('span', { class: 'num col-hide-sm', style: 'color:var(--ink-tertiary)' }, `${rec.bytes ?? 0} B`),
                  h('span', { class: 'mono col-hide-sm', style: 'color:var(--ink-tertiary)' }, rec.sha256 ? `${rec.sha256.slice(0, 16)}…` : '—'),
                )
              }),
            ),
      ),
      h(
        'div',
        { style: 'display:flex;flex-direction:column;gap:10px' },
        h('h2', { style: 'font-size:16px;font-weight:670' }, '中国中小 To B 企业 L0 / L1 / L2 只读接入架构'),
        h(
          'div',
          { class: 'matrix-grid' },
          h(
            'div',
            { class: 'matrix-card' },
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('h3', null, 'L0 本地表格与文档'), h('span', { class: 'badge good' }, '已支持')),
            h('p', null, '直读 CSV、受限同名 .xlsx 与 Markdown/文本原件，零外部依赖、零上传。'),
            h('ul', null, h('li', null, '遇到合并单元格/隐藏表直接整表跳过并说明'), h('li', null, '周快照只写本地 快照/ 目录')),
          ),
          h(
            'div',
            { class: 'matrix-card' },
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('h3', null, 'L1 往来沟通只读采证'), h('span', { class: 'badge info' }, '可定制模拟')),
            h('p', null, '本地导出已支持；远程只读复用 DSH 官方飞书/钉钉连接器与 MCP 客户端，严格裁剪写工具。'),
            h('ul', null, h('li', null, '企业邮：IMAP EXAMINE 只读（注意默认 30 天拉取限制）'), h('li', null, '飞书/钉钉：@deepseek-ai/dsh-feishu / dsh-dingtalk 只读 Scope'), h('li', null, '企微会话存档：高成本 + 双向知情同意门槛，不作默认前提')),
          ),
          h(
            'div',
            { class: 'matrix-card' },
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('h3', null, 'L2 业财/合同只读适配器'), h('span', { class: 'badge neutral' }, '可接自定义 MCP')),
            h('p', null, '适配好业财、好会计、金蝶云星辰 OpenAPI/MCP，仅开放只读查询并严格分离业财口径。'),
            h('ul', null, h('li', null, '会计应收余额 ≠ 合同回款现金流，必须并列不混算'), h('li', null, '不让老板自建公网回调服务器或交出写账密钥')),
          ),
        ),
      ),
    ]

    return h(
      'div',
      { style: 'display:flex;flex-direction:column;gap:20px' },
      h(
        'div',
        { class: 'brief-header' },
        h(
          'div',
          null,
          h('div', { class: 'brief-eyebrow' }, '数据血缘、连接器槽位与定制导出'),
          h('h1', { class: 'brief-title' }, '读了哪些材料，以及怎么往下游定制'),
          h(
            'p',
            { class: 'brief-sub' },
            isEmpty
              ? '尚未配置只读业务目录；可切换上方标签页查看连接器槽位、规则覆盖与可导出 DSH patch。'
              : `数据目录：${REAL_SNAPSHOT.dataDir} · 规则文件：${REAL_SOURCES.rulesSource?.file ?? '默认规则'}（SHA-256 ${(REAL_SOURCES.rulesSource?.sha256 ?? '').slice(0, 12)}…）`,
          ),
        ),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: () => navigate('brief') }, '← 回本周晨报'),
      ),
      subtabBar,
      ...(sourcesTab === 'lineage'
        ? lineageContent
        : sourcesTab === 'connectors'
          ? [renderSourcesConnectorsTab()]
          : [renderSourcesCustomizeTab()]),
    )
  }

  const renderRhythmView = () =>
    h(
      'div',
      { style: 'display:flex;flex-direction:column;gap:22px' },
      h(
        'div',
        { class: 'brief-header' },
        h(
          'div',
          null,
          h('div', { class: 'brief-eyebrow' }, '主动节奏 · 仅在明确要求时创建'),
          h('h1', { class: 'brief-title' }, '每周三次，只说该看的几件事'),
          h('p', { class: 'brief-sub' }, rhythmPreviewed
            ? '当前状态：已预览·未创建。你已在会话里查看过周报计划预览，但原型与未授权环境不会真正写入定时任务；正式开启后仅在本机 DSH Host 在线时投递。'
            : '当前状态：尚未开启。V0.1 绝不后台静默创建定时任务；提醒仅在本机 DSH Host 在线时投递到专属「生意管家」会话。'),
        ),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => launchScenarioToSession('schedule-enable') }, '去会话中预览并确认开启 →'),
      ),
      h(
        'div',
        { class: 'rhythm-grid' },
        h('div', { class: 'rhythm-card' }, h('span', { class: 'badge neutral' }, '周一 · 周初定盘'), h('div', { class: 'rhythm-time num' }, '08:30'), h('p', { class: 'panel-sub' }, '发出本周三问晨报：本季缺口、高危商机与本周待谈报价，方便周一例会前 1 分钟看清重点。')),
        h('div', { class: 'rhythm-card' }, h('span', { class: 'badge neutral' }, '周三 · 周中复核'), h('div', { class: 'rhythm-time num' }, '08:30'), h('p', { class: 'panel-sub' }, '盯停滞商机、临期签约与逾期回款变化；没有新变化就安静简报，不制造噪音。')),
        h('div', { class: 'rhythm-card' }, h('span', { class: 'badge neutral' }, '周五 · 周末快照'), h('div', { class: 'rhythm-time num' }, '16:30'), h('p', { class: 'panel-sub' }, '汇总本周变动并提示保存周快照，供下周一做金额/阶段周环比与 Pipeline 虚高检测。')),
      ),
    )

  const render = () => {
    const activeId = (document.activeElement as HTMLElement | null)?.id
    const body = h(
      'main',
      { class: 'stage', id: 'main-stage' },
      route === 'brief'
        ? renderBriefView()
        : route === 'session'
          ? renderSessionView()
          : route === 'sources'
            ? renderSourcesView()
            : renderRhythmView(),
      h(
        'footer',
        { class: 'page-footer' },
        h('span', null, '只读判断 · 不写回业务系统、不代发外部消息 · 离线研究原型（刷新重置）'),
        h('span', { class: 'num' }, reality === 'empty' ? '未接入业务数据 · 0 份已读文件' : `基准引擎快照 ${REAL_SNAPSHOT.asOf} · ${REAL_SOURCES.read.length} 份已读文件`),
      ),
    )

    const mainCol = h('div', { class: 'main-col' }, renderTopbar(), body)
    const frame = h('div', { class: `app-frame${activeDrawerId ? ' has-drawer' : ''}` }, renderSidebar(), mainCol, renderDrawer())
    root.replaceChildren(frame)
    if (activeId && activeId.startsWith('sb-')) {
      const next = document.getElementById(activeId) as HTMLInputElement | null
      next?.focus({ preventScroll: true })
    }
  }

  document.documentElement.setAttribute('data-theme', theme)
  render()
}
