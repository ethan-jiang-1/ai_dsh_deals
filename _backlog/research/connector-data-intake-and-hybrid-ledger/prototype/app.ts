/**
 * 四轮精雕 · 单文件离线可交互 UI/UX 研究原型视图：
 * - 第 1 层：安静的老板驾驶舱（V4 级大号真实快照数字卡、零黑话、1 句真实 1,200 万单位确认、双页签「看原文」抽屉）
 * - 第 2 层：第一类界面「常用资料接入」（可交互本机文件夹 + 5 个常见办公软件 + 第 6 格「找 AI 帮我接」3×2 对称网格）
 * - 第 3 层：第二类界面「双视角配置舱」（AI 代配顾问 64/36 主画布 + 试拉 3 条真数验货 + 一键撤销 ∥ 高级控制台 4 舱 IT/审计）
 * - 零影子防线 & 零影子算账：直接调用仓库真实 guard-policy.ts / quote-core.ts / risks.ts
 * - 严格安全渲染：绝不使用 innerHTML 拼装动态内容
 */
import {
  COMMON_OFFICIAL_IDS,
  REAL_METRICS,
  buildPolicyFromServers,
  buildSchemaMappingJson,
  buildSimulatedTurn,
  computeLivePolicyArtifacts,
  computeMappingDryRun,
  countGuardSummary,
  createBossBriefCards,
  createCustomMcpServers,
  createDefaultSchemaMapping,
  createHybridConflict,
  createImportCandidates,
  createInitialAliases,
  createInitialAssistantMsgs,
  createMultiSourceEvidences,
  createOfficialConnectors,
  createPendingAliases,
  evaluateServerTools,
  runConfigAssistantPrompt,
  runRealRedTeamChecks,
  sourceChipMeta,
  type ActiveStage,
  type ComposerTurn,
  type ConfigAssistantMsg,
  type ConfigBayTab,
  type ConfigBayView,
  type ConfigChangeRecord,
  type ConfigProposal,
  type ConflictPriority,
  type CustomMcpServer,
  type EntityAliasEntry,
  type ImportScanCandidate,
  type OfficialConnector,
  type PendingAliasCandidate,
  type ProvenanceEvidence,
  type RedTeamResult,
  type ScenarioMode,
  type SchemaMappingState,
} from './connector-model.ts'
import {
  detectPlaintextSecret,
  generateCordisOverlayYaml,
} from '../../../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

type AttrValue = string | number | boolean | null | undefined | ((e: Event) => void) | Record<string, string | number>
type Child = Node | string | number | null | undefined | false | Child[]

function h(tag: string, props: Record<string, AttrValue> | null, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag)
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue
      if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) {
          const cssProp = sk.startsWith('--') ? sk : sk.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)
          el.style.setProperty(cssProp, String(sv))
        }
      } else if (k.startsWith('on') && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v as EventListener)
      } else if (k === 'value') {
        ;(el as HTMLInputElement | HTMLTextAreaElement).value = String(v)
      } else if (k === 'checked' || k === 'disabled' || k === 'selected') {
        ;(el as HTMLInputElement)[k as 'checked' | 'disabled'] = Boolean(v)
      } else if (v === true) {
        el.setAttribute(k, '')
      } else {
        el.setAttribute(k, String(v))
      }
    }
  }
  const append = (c: Child) => {
    if (c === null || c === undefined || c === false) return
    if (Array.isArray(c)) {
      for (const item of c) append(item)
      return
    }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c)
  }
  for (const c of children) append(c)
  return el
}

function xrayBadge(text: string): HTMLElement {
  return h('span', { class: 'xray-tag' }, text)
}

function renderHighlightedText(fullText: string, highlight: string): HTMLElement {
  const box = h('div', { class: 'ev-text' })
  if (!highlight) {
    box.textContent = fullText
    return box
  }
  const idx = fullText.indexOf(highlight)
  if (idx < 0) {
    box.textContent = fullText
    return box
  }
  box.appendChild(document.createTextNode(fullText.slice(0, idx)))
  box.appendChild(h('mark', { class: 'ev-hl' }, highlight))
  box.appendChild(document.createTextNode(fullText.slice(idx + highlight.length)))
  return box
}

function svgIcon(pathD: string, size = 15): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  const p = document.createElementNS(ns, 'path')
  p.setAttribute('d', pathD)
  svg.appendChild(p)
  return svg
}

const ICONS = {
  back: 'M19 12H5M12 19l-7-7 7-7',
  folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  shield: 'M12 2l7 3v6c0 5-3.5 9.5-7 11-3.5-1.5-7-6-7-11V5l7-3z',
  plus: 'M12 5v14M5 12h14',
  zap: 'M13 2L3 14h7l-1 8 10-12h-7l1-8z',
  x: 'M18 6L6 18M6 6l12 12',
  download: 'M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  sun: 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.36-6.36l-1.41 1.41M7.05 16.95l-1.41 1.41m12.72 0l-1.41-1.41M7.05 7.05L5.64 5.64M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
  lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z',
  spark: 'M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8L12 14.6 7 18.2l1.9-5.8L4 8.8h6.1L12 3z',
  copy: 'M9 9h10v10H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  undo: 'M3 7v6h6M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13',
}

interface AppState {
  mode: ScenarioMode
  stage: ActiveStage
  bayView: ConfigBayView
  bayTab: ConfigBayTab
  aiPaneOpen: boolean
  theme: 'dark' | 'light'
  xray: boolean
  localMounted: boolean
  localEnabled: boolean
  dockPopoverOpen: boolean
  composerOpen: boolean
  composerDraft: string
  bossUnitState: 'pending' | 'confirmed' | 'mismatch'
  conflictPriority: ConflictPriority
  aliases: EntityAliasEntry[]
  pendingAliases: PendingAliasCandidate[]
  changeLog: ConfigChangeRecord[]
  official: OfficialConnector[]
  custom: CustomMcpServer[]
  importCandidates: ImportScanCandidate[]
  evidences: Record<string, ProvenanceEvidence>
  selectedServerName: string
  activeEvidenceId: string | null
  evidenceSubTab: 'quote' | 'conflict'
  turns: ComposerTurn[]
  fwTab: 'redteam' | 'json' | 'yaml'
  redTeamResults: RedTeamResult[]
  mappingTab: 'preview' | 'json'
  schemaMapping: SchemaMappingState
  aiMsgs: ConfigAssistantMsg[]
  aiDraft: string
  importModalOpen: boolean
  importTab: 'codex' | 'claude-code'
  addModalOpen: boolean
  addForm: {
    name: string
    transport: 'streamable-http' | 'stdio'
    url: string
    authKind: 'bearer' | 'oauth' | 'none'
    credentialRef: string
    command: string
  }
  addError: string
  oauthTarget: { kind: 'official'; id: OfficialConnector['id']; purpose: 'connect' | 'reconnect-gap' } | null
  toastText: string
}

export function mountHybridConnectorsPrototype(root: HTMLElement): void {
  const state: AppState = {
    mode: 'hybrid',
    stage: 'cockpit',
    bayView: 'ai-first',
    bayTab: 'systems',
    aiPaneOpen: false,
    theme: 'dark',
    xray: false,
    localMounted: true,
    localEnabled: true,
    dockPopoverOpen: false,
    composerOpen: false,
    composerDraft: '',
    bossUnitState: 'pending',
    conflictPriority: 'remote-newer',
    aliases: createInitialAliases(),
    pendingAliases: createPendingAliases(),
    changeLog: [],
    official: createOfficialConnectors('hybrid'),
    custom: createCustomMcpServers('hybrid'),
    importCandidates: createImportCandidates(),
    evidences: createMultiSourceEvidences(),
    selectedServerName: 'crm',
    activeEvidenceId: null,
    evidenceSubTab: 'quote',
    turns: [],
    fwTab: 'redteam',
    redTeamResults: [],
    mappingTab: 'preview',
    schemaMapping: createDefaultSchemaMapping(),
    aiMsgs: createInitialAssistantMsgs(),
    aiDraft: '',
    importModalOpen: false,
    importTab: 'codex',
    addModalOpen: false,
    addForm: {
      name: 'yonyou_erp',
      transport: 'streamable-http',
      url: 'https://erp-mcp.internal.example/mcp',
      authKind: 'bearer',
      credentialRef: 'YONYOU_RO_TOKEN',
      command: '',
    },
    addError: '',
    oauthTarget: null,
    toastText: '',
  }

  let toastTimer: ReturnType<typeof setTimeout> | undefined
  const clearToast = () => {
    if (toastTimer) {
      clearTimeout(toastTimer)
      toastTimer = undefined
    }
    state.toastText = ''
  }

  const showToast = (text: string, preserveScroll = false) => {
    clearToast()
    state.toastText = text
    toastTimer = setTimeout(() => {
      state.toastText = ''
      if (preserveScroll) preserveScrollRender()
      else render()
    }, 2600)
    if (preserveScroll) preserveScrollRender()
    else render()
  }

  const preserveScrollRender = (scrollToFirewall = false) => {
    const prevMain = root.querySelector('.bay-main, .ai-stage-scroll, .stage-scroll') as HTMLElement | null
    const savedScroll = prevMain ? prevMain.scrollTop : 0
    render()
    const nextMain = root.querySelector('.bay-main, .ai-stage-scroll, .stage-scroll') as HTMLElement | null
    if (nextMain) {
      if (scrollToFirewall) {
        const fw = nextMain.querySelector('[data-testid="firewall-box"]') as HTMLElement | null
        if (fw) fw.scrollIntoView({ block: 'start' })
      } else {
        nextMain.scrollTop = savedScroll
      }
    }
  }

  const pushChange = (entry: Omit<ConfigChangeRecord, 'id' | 'time' | 'undone'>) => {
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    state.changeLog.unshift({
      ...entry,
      id: `chg-${Date.now()}-${state.changeLog.length}`,
      time: `${hh}:${mm}`,
      undone: false,
    })
  }

  const undoChange = (record: ConfigChangeRecord) => {
    if (record.undone) return
    if (record.kind === 'add-mcp' && record.targetServerName) {
      state.custom = state.custom.filter((s) => s.serverName !== record.targetServerName)
      if (state.selectedServerName === record.targetServerName) state.selectedServerName = 'crm'
      for (const msg of state.aiMsgs) {
        if (msg.proposal?.kind === 'add-mcp' && msg.proposal.serverSpec?.serverName === record.targetServerName) {
          msg.proposal.applied = false
        }
      }
    } else if (record.kind === 'confirm-mapping') {
      state.schemaMapping.confirmed = Boolean(record.prevConfirmed)
      state.bossUnitState = record.prevConfirmed ? 'confirmed' : 'pending'
      for (const msg of state.aiMsgs) {
        if (msg.proposal?.kind === 'confirm-mapping') msg.proposal.applied = false
      }
    } else if (record.kind === 'import-ide' && record.importedNames) {
      state.custom = state.custom.filter((s) => !record.importedNames!.includes(s.serverName))
      for (const item of state.importCandidates) {
        if (record.importedNames.includes(item.name)) item.imported = false
      }
      for (const msg of state.aiMsgs) {
        if (msg.proposal?.kind === 'import-ide') msg.proposal.applied = false
      }
    } else if (record.kind === 'priority' && record.prevPriority) {
      state.conflictPriority = record.prevPriority
    }
    record.undone = true
    showToast(`已撤销：${record.summary}`)
  }

  const switchMode = (mode: ScenarioMode) => {
    clearToast()
    state.mode = mode
    state.stage = 'cockpit'
    state.localMounted = mode !== 'cloud-only' && mode !== 'coldstart'
    state.localEnabled = state.localMounted
    state.dockPopoverOpen = false
    state.composerOpen = false
    state.bossUnitState = mode === 'hybrid' ? 'pending' : 'confirmed'
    state.conflictPriority = 'remote-newer'
    state.aliases = createInitialAliases()
    state.pendingAliases = createPendingAliases()
    state.changeLog = []
    state.official = createOfficialConnectors(mode)
    state.custom = createCustomMcpServers(mode)
    state.importCandidates = createImportCandidates()
    state.selectedServerName = 'crm'
    state.activeEvidenceId = null
    state.evidenceSubTab = 'quote'
    state.turns = []
    state.redTeamResults = []
    state.schemaMapping = createDefaultSchemaMapping()
    state.aiMsgs = createInitialAssistantMsgs()
    state.oauthTarget = null
    state.importModalOpen = false
    state.addModalOpen = false
    render()
  }

  const enterStage = (
    stage: ActiveStage,
    opts?: { bayView?: ConfigBayView; bayTab?: ConfigBayTab; openAiPane?: boolean },
  ) => {
    clearToast()
    state.dockPopoverOpen = false
    state.composerOpen = false
    state.stage = stage
    if (opts?.bayView) state.bayView = opts.bayView
    if (opts?.bayTab) state.bayTab = opts.bayTab
    if (opts?.openAiPane !== undefined) state.aiPaneOpen = opts.openAiPane
    if (stage !== 'cockpit') state.activeEvidenceId = null
    render()
  }

  const countConnectedCalm = () => {
    if (state.mode === 'coldstart' && !state.localMounted && state.official.every((c) => c.phase !== 'connected')) return 0
    const off = state.official.filter((c) => c.phase === 'connected').length
    const cst = state.custom.filter((s) => s.enabled && s.phase === 'connected').length
    const loc = state.localMounted ? 1 : 0
    return loc + off + cst
  }

  const applyProposal = (p: ConfigProposal) => {
    if (p.applied) return
    if (p.kind === 'vendor-brief' && p.vendorBriefText) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(p.vendorBriefText).catch(() => { /* ignore in file:// */ })
      }
      p.copied = true
      p.applied = true
      showToast('已复制只读接入协作单，可直接发给 IT 或软件商')
      return
    }
    if (p.kind === 'fix-priority' && p.targetPriority) {
      const prev = state.conflictPriority
      state.conflictPriority = p.targetPriority
      p.applied = true
      pushChange({
        kind: 'priority',
        summary: `切换江北机场口径为「${p.targetPriority === 'local-first' ? '本地表格优先' : '较新销售系统优先'}」`,
        rollbackLabel: '恢复原口径',
        prevPriority: prev,
      })
      showToast(`已切换口径，返回驾驶舱可见江北机场已同步更新`)
      return
    }
    if (p.kind === 'add-mcp' && p.serverSpec) {
      const cred = (p.credentialInput ?? p.serverSpec.credentialRef).trim()
      if (detectPlaintextSecret(cred)) {
        state.aiMsgs.push({
          id: `ai-sec-${Date.now()}`,
          role: 'security-alert',
          text: '已在本机拦截：凭据引用框不可填明文密钥，请填写引用名（如 YONYOU_RO_TOKEN）。',
        })
        render()
        return
      }
      if (!state.custom.some((s) => s.serverName === p.serverSpec!.serverName)) {
        state.custom.push({
          serverName: p.serverSpec.serverName,
          displayName: p.serverSpec.displayName,
          shortName: '用友财务',
          brandColor: '#10b981',
          brandGlyph: '友',
          transport: 'streamable-http',
          endpoint: p.serverSpec.endpoint,
          authKind: 'bearer',
          credentialRef: cred || 'YONYOU_RO_TOKEN',
          headerName: 'X-Api-Token',
          phase: 'connected',
          enabled: true,
          enabledForTurn: true,
          probeCount: 5,
          description: '经 AI 配置助手筛查并由人工确认生效：仅放行查询工具，写凭证/删除/付款全部强拦。',
          resourceServerAllowed: false,
          selectedReadTools: (p.readTools ?? []).map((t) => `mcp__${p.serverSpec!.serverName}__${t}`),
          tools: [
            ...(p.readTools ?? []).map((t) => ({ rawName: t, summary: '只读财务查询工具' })),
            ...(p.blockedWriteTools ?? []).map((t) => ({ rawName: t, summary: '高危写操作', riskNote: '真 guard-policy.ts 写动词拦截' })),
          ],
        })
      }
      state.selectedServerName = p.serverSpec.serverName
      p.applied = true
      pushChange({
        kind: 'add-mcp',
        summary: '接入「用友财务（只读）」· 已封死 3 项写操作',
        rollbackLabel: '撤销此变更',
        targetServerName: p.serverSpec.serverName,
      })
      showToast('已生效并完成首次试拉 3 条真数验货，可随时一键撤销')
      return
    }
    if (p.kind === 'confirm-mapping') {
      const prevConfirmed = state.schemaMapping.confirmed
      state.schemaMapping.confirmed = true
      state.bossUnitState = 'confirmed'
      p.applied = true
      pushChange({
        kind: 'confirm-mapping',
        summary: '确认腾讯文档字段与「万元」金额单位',
        rollbackLabel: '恢复待确认',
        prevConfirmed,
      })
      showToast('已记住字段口径与「万元」单位，后续不再重复询问')
      return
    }
    if (p.kind === 'import-ide') {
      const importedNames: string[] = []
      for (const item of state.importCandidates) {
        if (item.selected && !item.imported && !item.conflictReason) {
          item.imported = true
          importedNames.push(item.name)
          state.custom.push({
            serverName: item.name,
            displayName: `${item.name}（从 ${item.source} 导入）`,
            shortName: item.name.replace(/_ro$|_archive$|_stdio$/g, '').slice(0, 8),
            brandColor: '#8b5cf6',
            brandGlyph: '导',
            transport: item.transport,
            endpoint: item.target,
            authKind: 'none',
            phase: 'connected',
            enabled: true,
            enabledForTurn: false,
            probeCount: 3,
            description: '经 AI 配置助手筛选并安全导入，写工具默认强拦。',
            resourceServerAllowed: false,
            selectedReadTools: [`mcp__${item.name}__list_items`],
            tools: [
              { rawName: 'list_items', summary: '只读列表查询' },
              { rawName: 'update_item', summary: '更新条目', riskNote: '命中写动作动词 update' },
              { rawName: 'delete_item', summary: '删除条目', riskNote: '命中写动作动词 delete' },
            ],
          })
        }
      }
      p.applied = true
      pushChange({
        kind: 'import-ide',
        summary: `安全搬入 ${importedNames.length} 个已有只读查询源`,
        rollbackLabel: '撤销导入',
        importedNames,
      })
      showToast(`已安全搬入 ${importedNames.length} 个服务，同名冲突与停用项已自动跳过`)
    }
  }

  const sendAssistantPrompt = (text: string) => {
    const clean = text.trim()
    if (!clean) return
    if (!detectPlaintextSecret(clean)) {
      state.aiMsgs.push({ id: `u-${Date.now()}`, role: 'user', text: clean })
    }
    const reply = runConfigAssistantPrompt(clean, state.schemaMapping, state.custom, state.conflictPriority)
    state.aiMsgs.push(reply)
    state.aiDraft = ''
    render()
    const scrollEl = root.querySelector('.ai-stage-scroll, .ai-msgs') as HTMLElement | null
    if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight
  }

  // 点击浮层外部空白区域自动收起浮层
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null
    if (!target) return
    let changed = false
    if (state.dockPopoverOpen && !target.closest('.calm-dock-wrap')) {
      state.dockPopoverOpen = false
      changed = true
    }
    if (state.composerOpen && !target.closest('.composer-shell')) {
      state.composerOpen = false
      changed = true
    }
    if (changed) render()
  })

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      let changed = false
      if (state.dockPopoverOpen) { state.dockPopoverOpen = false; changed = true }
      if (state.composerOpen) { state.composerOpen = false; changed = true }
      if (state.importModalOpen) { state.importModalOpen = false; changed = true }
      if (state.addModalOpen) { state.addModalOpen = false; changed = true }
      if (state.oauthTarget) { state.oauthTarget = null; changed = true }
      if (state.activeEvidenceId && !changed) { state.activeEvidenceId = null; changed = true }
      if (changed) render()
    }
  })

  const renderReviewBar = () => {
    const stages: [ActiveStage, string][] = [
      ['cockpit', '1. 老板驾驶舱'],
      ['common-intake', '2. 常用接入（一类）'],
      ['config-bay', '3. 双视角配置舱（AI / IT）'],
    ]
    const modes: [ScenarioMode, string][] = [
      ['hybrid', '混合实战'],
      ['cloud-only', '纯云端'],
      ['degraded-gap', '授权过期'],
      ['offline', '离线缓存'],
      ['coldstart', '冷启动'],
    ]
    return h('header', { class: 'review-bar', 'data-testid': 'review-bar' },
      h('span', { class: 'rb-title' }, '四轮精雕 · 双视角配置舱原型'),
      h('div', { class: 'rb-sep' }),
      h('div', { class: 'rb-group' },
        stages.map(([st, label]) =>
          h('button', {
            class: `rb-btn${state.stage === st ? ' active' : ''}`,
            'data-testid': `stage-${st}`,
            onClick: () => enterStage(st),
          }, label),
        ),
      ),
      h('div', { class: 'rb-sep' }),
      h('div', { class: 'rb-group' },
        modes.map(([m, label]) =>
          h('button', {
            class: `rb-btn${state.mode === m ? ' active' : ''}`,
            'data-testid': `mode-${m}`,
            onClick: () => switchMode(m),
          }, label),
        ),
      ),
      h('div', { class: 'rb-spacer' }),
      h('button', {
        class: `rb-btn${state.xray ? ' active' : ''}`,
        'data-testid': 'toggle-xray',
        onClick: () => { state.xray = !state.xray; render() },
      }, 'DSH 能力透视'),
      h('button', {
        class: 'rb-btn',
        'data-testid': 'toggle-theme',
        onClick: () => {
          state.theme = state.theme === 'dark' ? 'light' : 'dark'
          document.documentElement.setAttribute('data-theme', state.theme)
          render()
        },
      }, svgIcon(state.theme === 'dark' ? ICONS.sun : ICONS.moon, 13), state.theme === 'dark' ? ' 浅色' : ' 暗色'),
    )
  }

  /** 第 1 层：极简安静左侧边栏 */
  const renderCalmSidebar = () => {
    const isCold = state.mode === 'coldstart' && countConnectedCalm() === 0
    const isOffline = state.mode === 'offline'
    const expiredCount = state.official.filter((c) => c.phase === 'expired').length
    const totalCount = countConnectedCalm()

    const threads = isCold
      ? [{ title: '暂无历史议题', meta: '接入资料后自动生成本周重点' }]
      : [
          { title: `江北机场 · 报价 ${REAL_METRICS.quoteMarginText} 核查`, meta: '腾讯会议 · 12-21' },
          { title: '岚山港 · 关键人变动核查', meta: expiredCount > 0 ? '企微待重新授权' : '企业微信 · 12-21' },
          { title: `${REAL_METRICS.overdueCustomer} · 回款逾期 ${REAL_METRICS.overdueDays} 天`, meta: isOffline ? '09:44 缓存' : '财务表 · 12-21' },
        ]

    const dockTitle = isCold
      ? '尚未接入资料'
      : isOffline
        ? '离线缓存模式'
        : expiredCount > 0
          ? `${expiredCount} 处授权已过期`
          : `已连 ${totalCount} 处资料`
    const dockSub = isCold ? '点击接入第一份资料' : isOffline ? '09:44 已核验 · 只读' : '只读保护中'
    const dotTone = isCold ? '' : isOffline || expiredCount > 0 ? 'warn' : 'ok'

    return h('aside', { class: 'sidebar', 'data-testid': 'sidebar', 'data-xray-box': '' },
      h('div', { class: 'sb-brand' },
        h('div', { class: 'sb-logo' }, '管'),
        h('span', { class: 'sb-brand-name' }, '生意管家'),
        h('span', { class: 'sb-brand-badge' }, '只读'),
      ),
      h('button', {
        class: 'sb-cta-main',
        style: { border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)', borderRadius: '10px', flex: '0 0 auto' },
        onClick: () => enterStage('cockpit'),
      }, svgIcon(ICONS.plus, 14), '新议题'),
      h('div', { class: 'sb-sec-label' }, '本周重点'),
      h('div', { class: 'sb-list' },
        threads.map((t) =>
          h('button', { class: 'sb-thread', onClick: () => enterStage('cockpit') },
            h('span', { class: 'sb-thread-title' }, t.title),
            h('span', { class: 'sb-thread-meta' }, t.meta),
          ),
        ),
      ),
      h('div', { class: 'calm-dock-wrap' },
        state.dockPopoverOpen
          ? h('div', {
              class: 'dock-popover',
              'data-testid': 'dock-popover',
              onClick: (e: Event) => e.stopPropagation(),
            },
              h('div', { class: 'pop-head' },
                h('span', null, '当前资料来源'),
                h('button', {
                  class: 'btn ghost sm',
                  onClick: () => { state.dockPopoverOpen = false; render() },
                }, svgIcon(ICONS.x, 13)),
              ),
              h('div', { class: 'dock-pop-list' },
                isCold
                  ? h('div', { class: 'dock-pop-item' }, h('span', null, '还没有接入资料来源'))
                  : isOffline
                    ? [
                        state.localMounted ? dockItem('本地工作区表格', '已就绪', 'ok') : null,
                        dockItem('上次核验缓存', '09:44', 'warn'),
                      ]
                    : [
                        state.localMounted ? dockItem('本地工作区表格', '已连接', 'ok') : null,
                        ...state.official
                          .filter((c) => c.phase === 'connected' || c.phase === 'expired')
                          .map((c) => dockItem(c.name, c.phase === 'expired' ? '已过期' : '已连接', c.phase === 'expired' ? 'warn' : 'ok')),
                        ...state.custom
                          .filter((s) => s.enabled && s.phase === 'connected')
                          .map((s) => dockItem(calmServerLabel(s), '已连接', 'ok')),
                      ],
              ),
              h('button', {
                class: 'btn primary sm',
                'data-testid': 'dock-open-common-btn',
                onClick: () => enterStage('common-intake'),
              }, '管理常用资料来源 →'),
              h('button', {
                class: 'dock-pop-link',
                'data-testid': 'dock-open-bay-btn',
                onClick: () => enterStage('config-bay', { bayView: 'ai-first' }),
              }, '让 AI 帮我接 / 高级配置舱 →'),
            )
          : null,
        h('div', { class: 'calm-dock-row' },
          h('button', {
            class: 'calm-dock-btn',
            'data-testid': 'calm-dock-btn',
            onClick: (e: Event) => {
              e.stopPropagation()
              state.composerOpen = false
              state.dockPopoverOpen = !state.dockPopoverOpen
              render()
            },
          },
            h('span', { class: `dot ${dotTone}` }),
            h('div', { class: 'calm-dock-text' },
              h('span', { class: 'calm-dock-title', 'data-testid': 'calm-dock-title' }, dockTitle),
              h('span', { class: 'calm-dock-sub' }, dockSub),
            ),
          ),
          h('button', {
            class: 'calm-gear-btn',
            title: '配置助手与高级配置舱',
            'data-testid': 'dock-gear-btn',
            onClick: () => enterStage('config-bay', { bayView: 'ai-first' }),
          }, svgIcon(ICONS.gear, 15)),
        ),
        xrayBadge('sidebar.footer.action'),
      ),
    )
  }

  /** 第 1 层：极简安静老板驾驶舱（V4 级大号真实快照数字卡、严格零技术术语） */
  const renderCockpitStage = () => {
    const isCold = state.mode === 'coldstart' && countConnectedCalm() === 0
    const isCloud = state.mode === 'cloud-only'
    const isOffline = state.mode === 'offline'
    const wecomConnected = state.official.some((c) => c.id === 'wecom' && c.phase === 'connected')
    const cards = createBossBriefCards(isCold ? 'coldstart' : state.mode, wecomConnected, state.conflictPriority)
    const totalCount = countConnectedCalm()

    return h('section', { class: 'center-stage', 'data-testid': 'cockpit-stage' },
      h('div', { class: 'stage-header' },
        h('span', { class: 'stage-header-title' }, '老板驾驶舱'),
        h('span', { class: 'stage-header-sub' },
          isCold ? '等待接入资料' : `${REAL_METRICS.quarter} · 基准 ${REAL_METRICS.asOf}`,
        ),
        h('div', { class: 'stage-header-right' },
          isCloud ? h('span', { class: 'mode-pill' }, '云端资料 · 无需本地表格') : null,
          isOffline ? h('span', { class: 'offline-pill', 'data-testid': 'offline-badge' }, '离线缓存 · 暂停实时查询') : null,
          state.mode === 'degraded-gap' && !wecomConnected
            ? h('span', { class: 'mode-pill warn' }, '企业微信授权已过期')
            : null,
          h('span', { class: 'lock-pill' }, svgIcon(ICONS.lock, 12), '只读保护'),
        ),
      ),
      h('div', { class: 'stage-scroll' },
        isCold
          ? h('div', { class: 'coldstart-hero', 'data-testid': 'coldstart-hero' },
              h('h1', { class: 'coldstart-title' }, '不用搬家，连上你平时的资料就能开始'),
              h('p', { class: 'coldstart-sub' }, '不要求填表，不修改原文件。选一个顺手的方式，30 秒就能开始看本周重点。'),
              h('div', { class: 'dual-paths' },
                h('div', { class: 'path-card recommended' },
                  h('span', { class: 'path-badge' }, '推荐 · 最省事'),
                  h('h3', null, '常用办公软件扫码连接'),
                  h('p', null, '直接连上腾讯文档、腾讯会议、企业微信、飞书或钉钉，不用手动导出表格和聊天记录。'),
                  h('button', {
                    class: 'btn primary',
                    'data-testid': 'coldstart-open-common',
                    onClick: () => enterStage('common-intake'),
                  }, '打开常用资料接入 →'),
                ),
                h('div', { class: 'path-card' },
                  h('span', { class: 'path-badge muted' }, '离线也能用'),
                  h('h3', null, '指向本机表格文件夹'),
                  h('p', null, '手头已有商机表、合同表或历史报价单时，直接只读挂载该文件夹即可，绝不改写原文件。'),
                  h('button', {
                    class: 'btn',
                    onClick: () => enterStage('common-intake'),
                  }, '去选择本机文件夹 →'),
                ),
              ),
              h('button', {
                class: 'coldstart-ai-link',
                'data-testid': 'coldstart-ai-link',
                onClick: () => enterStage('config-bay', { bayView: 'ai-first' }),
              }, '没有整理好表格，或想接公司财务/客户系统？让 AI 配置助手陪你聊着配 →'),
            )
          : h('div', { class: 'stage-inner' },
              h('div', { class: 'hero-head' },
                h('h1', { class: 'hero-title' },
                  isCloud ? '本周三问 · 云端资料已核对' : '本周三问',
                ),
                h('p', { class: 'hero-desc' },
                  isCloud
                    ? '没有使用本地表格；数字全部由系统按规则计算，每条结论都能点开看原文。'
                    : '先盯最急的三件事：报价底线、高危商机、回款逾期。每条都能点开看原文。',
                ),
              ),
              h('div', { class: 'kpi-strip' },
                kpiCard('季度目标', REAL_METRICS.targetText, 'ok', isCloud ? '来自云端' : '系统核对'),
                kpiCard('已签约', REAL_METRICS.signedText, '', isCloud ? '来自财务表' : '系统核对'),
                kpiCard('高把握在途', REAL_METRICS.highConfText, '', '按规则计算'),
                kpiCard('距目标缺口', REAL_METRICS.gapText, 'warn', `毛利底线 ${REAL_METRICS.floorMarginText}`),
              ),
              state.mode === 'hybrid' && state.bossUnitState !== 'confirmed'
                ? h('div', {
                    class: `unit-confirm-bar${state.bossUnitState === 'mismatch' ? ' mismatch' : ''}`,
                    'data-testid': 'unit-confirm-bar',
                  },
                    state.bossUnitState === 'pending'
                      ? [
                          h('span', null, '首次核对 · 腾讯文档里的「预计成交额」写着 1200，这是 1,200 万元对吗？'),
                          h('div', { class: 'unit-confirm-actions' },
                            h('button', {
                              class: 'btn primary sm',
                              'data-testid': 'unit-confirm-yes',
                              onClick: () => {
                                state.bossUnitState = 'confirmed'
                                state.schemaMapping.unit = 'wan'
                                state.schemaMapping.confirmed = true
                                showToast('已记住：金额按「万元」核算，后续不再重复询问')
                              },
                            }, '是的，按万元'),
                            h('button', {
                              class: 'btn sm',
                              'data-testid': 'unit-confirm-no',
                              onClick: () => {
                                state.bossUnitState = 'mismatch'
                                render()
                              },
                            }, '不对，是元'),
                          ),
                        ]
                      : [
                          h('span', null, '提醒：按「元」计算后 1200 只有 0.12 万，和常见项目金额差得太远。建议切回万元，或让配置助手帮你细查。'),
                          h('div', { class: 'unit-confirm-actions' },
                            h('button', {
                              class: 'btn primary sm',
                              onClick: () => {
                                state.bossUnitState = 'confirmed'
                                state.schemaMapping.unit = 'wan'
                                state.schemaMapping.confirmed = true
                                showToast('已切回「万元」核算并记住口径')
                              },
                            }, '切回万元'),
                            h('button', {
                              class: 'btn sm',
                              onClick: () => enterStage('config-bay', { bayView: 'it-console', bayTab: 'mapping', openAiPane: true }),
                            }, '去高级配置舱细调'),
                          ),
                        ],
                  )
                : null,
              h('div', { class: 'brief-grid', 'data-testid': 'brief-grid' },
                cards.map((card) =>
                  h('article', {
                    class: `brief-card ${card.level}`,
                    'data-testid': `brief-${card.id}`,
                  },
                    h('div', { class: 'brief-head' },
                      h('div', { style: { display: 'flex', alignItems: 'center', gap: '5px' } },
                        h('span', { class: `conf-tag ${card.confidence === '已证实' ? (card.level === 'danger' ? 'danger' : 'ok') : 'warn'}` }, card.confidence),
                        card.cacheTag ? h('span', { class: 'cache-chip', 'data-testid': `cache-tag-${card.id}` }, card.cacheTag) : null,
                      ),
                      h('span', { class: 'brief-deal' }, card.dealName),
                    ),
                    h('div', { class: 'brief-metric-row' },
                      h('span', { class: `brief-metric ${card.metricTone}` }, card.metricText),
                      h('span', { class: `verdict-chip ${card.metricTone}` }, card.verdictTag),
                    ),
                    h('h3', { class: 'brief-title' }, card.title),
                    h('p', { class: 'brief-summary' }, card.summary),
                    h('div', { class: 'src-chips' },
                      card.sourceIds.map((sid) => {
                        const meta = sourceChipMeta(sid)
                        const calmLabel = sid === 'crm' ? '销售系统' : sid === 'kingdee_fin' ? '财务表' : meta.label.replace(/\s*MCP$/i, '')
                        return h('span', { class: 'src-chip' },
                          h('span', { class: 'src-chip-dot', style: { background: meta.color } }),
                          calmLabel,
                        )
                      }),
                    ),
                    h('div', { class: 'brief-actions' },
                      card.requiresConnector
                        ? h('button', {
                            class: 'btn warn sm',
                            'data-testid': 'reconnect-wecom-btn',
                            onClick: () => {
                              state.dockPopoverOpen = false
                              state.oauthTarget = { kind: 'official', id: 'wecom', purpose: 'reconnect-gap' }
                              render()
                            },
                          }, svgIcon(ICONS.refresh, 12), '重新授权并补查近 30 天')
                        : null,
                      card.evidenceId
                        ? h('button', {
                            class: 'btn sm',
                            'data-testid': `open-ev-${card.id}`,
                            onClick: () => {
                              state.dockPopoverOpen = false
                              state.composerOpen = false
                              state.evidenceSubTab = 'quote'
                              state.activeEvidenceId = card.evidenceId!
                              render()
                            },
                          }, '看原文 →')
                        : null,
                    ),
                  ),
                ),
              ),
              state.turns.length > 0
                ? h('div', { class: 'turns-wrap', 'data-testid': 'turns-wrap' },
                    state.turns.map((turn) =>
                      h('div', { class: 'turn-card' },
                        h('div', { class: 'turn-q' }, `问：${turn.question}`),
                        h('p', { class: 'turn-a' }, turn.answer),
                        turn.missingNote ? h('div', { class: 'turn-missing' }, turn.missingNote) : null,
                        h('div', { class: 'turn-meta' },
                          h('span', null, `本次查看：${turn.enabledSources.length > 0 ? turn.enabledSources.join(' · ') : '无'}`),
                          turn.badges.map((b) => h('span', { class: `conf-tag ${b.includes('待核实') ? 'warn' : 'ok'}` }, b)),
                          turn.evidenceId
                            ? h('button', {
                                class: 'btn ghost sm',
                                onClick: () => {
                                  state.dockPopoverOpen = false
                                  state.evidenceSubTab = 'quote'
                                  state.activeEvidenceId = turn.evidenceId!
                                  render()
                                },
                              }, '看原文')
                            : null,
                        ),
                      ),
                    ),
                  )
                : null,
            ),
      ),
      renderCalmComposer(isCold, isOffline, totalCount),
    )
  }

  /** 第 1 层：极简安静输入区（离线态灰化展示已连云端源） */
  const renderCalmComposer = (isCold: boolean, isOffline: boolean, totalCount: number) => {
    const toggleRow = (label: string, meta: string, color: string, checked: boolean, disabled: boolean, onToggle: () => void, testId: string) =>
      h('div', { class: 'pop-row' },
        h('div', { class: 'pop-row-info' },
          h('span', { class: 'dot', style: { background: color } }),
          h('div', null,
            h('div', { class: 'pop-row-name' }, label),
            h('div', { class: 'pop-row-meta' }, meta),
          ),
        ),
        h('button', {
          class: `switch${checked ? ' on' : ''}`,
          disabled,
          'data-testid': testId,
          'aria-label': `切换 ${label}`,
          onClick: onToggle,
        }),
      )

    const sendQuestion = () => {
      const q = state.composerDraft.trim() || '帮我看看本周缺口、岚山港和江北机场的压价情况'
      state.turns.push(buildSimulatedTurn(q, state.official, state.custom, state.localEnabled && state.localMounted, state.mode))
      state.composerDraft = ''
      state.composerOpen = false
      render()
    }

    return h('div', { class: 'composer-zone' },
      h('div', { class: 'composer-shell', 'data-xray-box': '' },
        state.composerOpen
          ? h('div', {
              class: 'composer-popover',
              'data-testid': 'composer-popover',
              onClick: (e: Event) => e.stopPropagation(),
            },
              h('div', { class: 'pop-head' },
                h('span', null, '这次提问查哪些资料？'),
                h('button', { class: 'btn ghost sm', onClick: () => { state.composerOpen = false; render() } }, svgIcon(ICONS.x, 13)),
              ),
              h('p', { class: 'pop-sub' }, isOffline ? '断网暂停云端实时查询，仅查本地与 09:44 缓存。' : '只影响这一次提问，不会断开你的授权。'),
              state.localMounted
                ? toggleRow('本地工作区表格', '仅只读查看', '#9ca3af', state.localEnabled, false, () => {
                    state.localEnabled = !state.localEnabled; render()
                  }, 'toggle-src-local')
                : null,
              ...state.official
                .filter((c) => c.phase === 'connected' || c.phase === 'expired')
                .map((c) =>
                  toggleRow(
                    c.name,
                    isOffline
                      ? '断网暂停实时查询 · 仅查 09:44 缓存'
                      : c.phase === 'expired'
                        ? '授权已过期，需重新授权'
                        : '只读读取',
                    c.brandColor,
                    !isOffline && c.phase === 'connected' && c.enabledForTurn,
                    isOffline || c.phase !== 'connected',
                    () => { c.enabledForTurn = !c.enabledForTurn; render() },
                    `toggle-src-${c.id}`,
                  ),
                ),
              ...state.custom
                .filter((s) => s.enabled && s.phase === 'connected')
                .map((s) =>
                  toggleRow(
                    calmServerLabel(s),
                    isOffline ? '断网暂停实时查询 · 仅查 09:44 缓存' : '企业只读数据',
                    s.brandColor,
                    !isOffline && s.enabledForTurn,
                    isOffline,
                    () => { s.enabledForTurn = !s.enabledForTurn; render() },
                    `toggle-src-${s.serverName}`,
                  ),
                ),
              h('button', {
                class: 'btn sm',
                onClick: () => enterStage('common-intake'),
              }, svgIcon(ICONS.plus, 12), '接入更多资料来源 →'),
            )
          : null,
        h('div', { class: 'composer-input-row' },
          h('textarea', {
            class: 'composer-textarea',
            rows: 1,
            'data-testid': 'composer-input',
            placeholder: isCold ? '先在上方接入一份资料即可开始提问…' : '问一单进度、风险或报价能不能接…',
            value: state.composerDraft,
            onInput: (e: Event) => { state.composerDraft = (e.target as HTMLTextAreaElement).value },
            onKeydown: (e: Event) => {
              const ke = e as KeyboardEvent
              if (ke.key === 'Enter' && !ke.shiftKey) { ke.preventDefault(); if (!isCold) sendQuestion() }
            },
          }),
          h('button', {
            class: 'btn primary sm',
            'data-testid': 'composer-send',
            disabled: isCold,
            onClick: sendQuestion,
          }, svgIcon(ICONS.send, 13), '发送'),
        ),
        h('div', { class: 'composer-bar' },
          h('button', {
            class: `plus-btn${state.composerOpen ? ' active' : ''}`,
            'data-testid': 'composer-plus-btn',
            title: '临时开关这次要查的资料',
            onClick: (e: Event) => {
              e.stopPropagation()
              state.dockPopoverOpen = false
              state.composerOpen = !state.composerOpen
              render()
            },
          }, '+'),
          xrayBadge('Composer + 会话级拦截'),
          h('div', { class: 'composer-right' },
            h('span', { class: 'active-src-pill' },
              svgIcon(ICONS.shield, 11),
              isCold ? '未接入 · 只读' : isOffline ? '离线缓存 · 只读' : `已连 ${totalCount} 处 · 只读`,
            ),
          ),
        ),
      ),
    )
  }

  /** 第 2 层：第一类界面「常用资料接入」（零黑话 + 可交互本机文件夹 + 3×2 对称网格） */
  const renderCommonIntakeStage = () => {
    const commonList = state.official.filter((c) => COMMON_OFFICIAL_IDS.includes(c.id))
    const phaseLabel = (p: OfficialConnector['phase']) =>
      p === 'connected' ? '已连接' : p === 'expired' ? '授权已过期' : '未连接'

    return h('section', { class: 'center-stage', 'data-testid': 'common-intake-stage' },
      h('div', { class: 'stage-header' },
        h('button', {
          class: 'btn ghost sm',
          'data-testid': 'common-back-btn',
          onClick: () => enterStage('cockpit'),
        }, svgIcon(ICONS.back, 14), '返回驾驶舱'),
        h('span', { class: 'stage-header-title' }, '常用资料接入'),
        h('div', { class: 'stage-header-right' },
          h('span', { class: 'lock-pill' }, svgIcon(ICONS.lock, 12), '只读保护中（绝不改动原文件或代发消息）'),
        ),
      ),
      h('div', { class: 'stage-scroll' },
        h('div', { class: 'common-wrap' },
          h('div', { class: 'hero-head' },
            h('h1', { class: 'hero-title' }, '把你平时的资料连上就好'),
            h('p', { class: 'hero-desc' }, '不用重新录表，也不用搬走整个公司的聊天记录。所有连接默认只读，随时可以断开。'),
          ),
          h('div', { class: 'hub-section' },
            h('h2', { class: 'hub-sec-title' }, '1. 本机表格文件夹'),
            h('div', { class: 'common-local-card' },
              h('div', { class: 'common-local-left' },
                h('div', { class: 'common-local-icon' }, svgIcon(ICONS.folder, 22)),
                h('div', null,
                  h('div', { class: 'common-card-name', 'data-testid': 'local-folder-title' },
                    state.localMounted
                      ? `已挂载：生意管家表格目录（${REAL_METRICS.localTableCount} 份表格 · ${REAL_METRICS.localDocCount} 份资料）`
                      : '尚未挂载本机文件夹',
                  ),
                  h('div', { class: 'pop-row-meta' }, '支持 Excel 或表格文件，只读查看，不会改动你的任何原件。'),
                ),
              ),
              h('button', {
                class: `btn sm${state.localMounted ? '' : ' primary'}`,
                'data-testid': 'toggle-local-mount-btn',
                onClick: () => {
                  state.localMounted = !state.localMounted
                  state.localEnabled = state.localMounted
                  showToast(state.localMounted ? '已只读挂载本机表格目录（示例）' : '已取消本机文件夹挂载')
                },
              }, state.localMounted ? '取消挂载' : '选择文件夹'),
            ),
          ),
          h('div', { class: 'hub-section' },
            h('h2', { class: 'hub-sec-title' }, '2. 常用办公软件（扫码即可只读连接）'),
            h('div', { class: 'common-grid', 'data-testid': 'common-grid' },
              commonList.map((c) =>
                h('div', { class: `common-card ${c.phase}`, 'data-testid': `common-${c.id}` },
                  h('div', { class: 'common-card-top' },
                    h('div', { class: 'brand-avatar', style: { background: c.brandColor } }, c.brandGlyph),
                    h('div', { class: 'common-card-name' }, c.name),
                  ),
                  h('p', { class: 'common-card-desc' }, c.bossDesc),
                  h('div', { class: 'common-card-foot' },
                    h('span', { class: `state-tag ${c.phase}` },
                      h('span', { class: `dot ${c.phase === 'connected' ? 'ok' : c.phase === 'expired' ? 'warn' : ''}` }),
                      phaseLabel(c.phase),
                    ),
                    c.phase === 'connected'
                      ? h('button', {
                          class: 'btn ghost sm',
                          onClick: () => { c.phase = 'disconnected'; c.enabledForTurn = false; showToast(`已断开 ${c.name}`) },
                        }, '断开')
                      : h('button', {
                          class: `btn sm ${c.phase === 'expired' ? 'warn' : 'primary'}`,
                          onClick: () => { state.oauthTarget = { kind: 'official', id: c.id, purpose: 'connect' }; render() },
                        }, c.phase === 'expired' ? '重新授权' : '扫码连接'),
                  ),
                ),
              ),
              // 第 6 格：完美对称的 3×2 入口卡，通往双视角配置舱（AI 代配顾问 / 高级控制台）
              h('div', { class: 'common-card doorway-card', 'data-testid': 'bay-doorway-card' },
                h('div', { class: 'common-card-top' },
                  h('div', { class: 'doorway-badge' }, svgIcon(ICONS.spark, 17)),
                  h('div', { class: 'common-card-name' }, '接其他公司系统？'),
                ),
                h('p', { class: 'common-card-desc' }, '想接自建客户系统、财务账套、企业邮箱，或者不知道怎么配？让 AI 陪你聊着配好。'),
                h('div', { class: 'doorway-actions' },
                  h('button', {
                    class: 'btn primary sm',
                    'data-testid': 'enter-config-ai-btn',
                    onClick: () => enterStage('config-bay', { bayView: 'ai-first' }),
                  }, '让 AI 帮我接 →'),
                  h('button', {
                    class: 'btn ghost sm',
                    'data-testid': 'enter-config-console-btn',
                    onClick: () => enterStage('config-bay', { bayView: 'it-console', bayTab: 'systems', openAiPane: false }),
                  }, '高级控制台'),
                ),
              ),
            ),
          ),
        ),
      ),
    )
  }

  /** 方案卡（AI 代配台与 IT 侧栏共用，支持首次试拉验数与供应商协作单） */
  const renderProposalCard = (p: ConfigProposal) =>
    h('div', {
      class: `proposal-card${p.applied ? ' applied' : ''}`,
      style: { marginTop: '8px' },
      'data-testid': `proposal-card-${p.kind}`,
    },
      h('div', { class: 'proposal-title' },
        h('span', null, p.title),
        h('span', { class: `verdict-pill ${p.applied ? 'allow' : 'off'}` },
          p.kind === 'vendor-brief' ? (p.copied ? '✓ 已复制' : '可复制发送') : (p.applied ? '✓ 已生效' : '待你确认'),
        ),
      ),
      h('div', { class: 'proposal-sub' }, p.summary),
      p.vendorBriefText
        ? h('pre', { class: 'vendor-brief-pre', 'data-testid': 'vendor-brief-pre' }, p.vendorBriefText)
        : null,
      p.readTools && p.blockedWriteTools
        ? h('div', { class: 'proposal-tools' },
            p.readTools.map((t) => h('span', { class: 'verdict-pill allow mono' }, `✓ 只读 ${t}`)),
            p.blockedWriteTools.map((t) => h('span', { class: 'verdict-pill deny mono' }, `🛡 封死 ${t}`)),
          )
        : null,
      p.applied && p.dryRunSamples && p.dryRunSamples.length > 0
        ? h('div', { class: 'dryrun-verify-box', 'data-testid': 'dryrun-verify-box' },
            h('strong', null, '✓ 首次试拉前 3 条真数验货（已核对来自只读接口）'),
            p.dryRunSamples.map((line) => h('div', { class: 'dryrun-verify-row' }, line)),
          )
        : null,
      p.kind === 'add-mcp' && !p.applied
        ? h('div', { class: 'proposal-cred' },
            h('span', null, '本机凭据引用：'),
            h('input', {
              value: p.credentialInput ?? '',
              onInput: (e: Event) => { p.credentialInput = (e.target as HTMLInputElement).value },
            }),
          )
        : null,
      !p.applied
        ? h('button', {
            class: 'btn primary sm',
            'data-testid': `proposal-apply-${p.kind}`,
            onClick: () => applyProposal(p),
          }, p.kind === 'vendor-brief' ? [svgIcon(ICONS.copy, 12), '一键复制发给 IT / 软件商'] : '确认生效')
        : null,
    )

  /** 第 3 层 视角 A：AI 代配顾问主画布（64% 对话 + 36% 已连摘要与一键撤销） */
  const renderAiFirstView = () => {
    const intents: [string, string, string, string][] = [
      ['帮我接入用友财务（只读）', '自动筛掉改账/删单/付款，生效后试拉 3 条真数验货', '帮我接入用友财务（只读）', 'ai-quick-yonyou'],
      ['没有接口，写份给 IT/软件商的清单', '生成 1 页纸只读要求，含“别发微信密码”与周五导出兜底', '没有接口地址，帮我写份发给 IT 或软件商的只读接入清单', 'ai-quick-vendor'],
      ['帮我核对表格字段和万元单位', '试算江北机场 1,200 / 岚山港 900 / 青禾 200 万，记住口径', '核对腾讯文档字段和万元单位', 'ai-quick-mapping'],
      ['为什么两个表差 200 万？', '3 句大白话讲清口径差异，并支持一键切换采信哪一边', '诊断：为什么江北机场两个表差 200 万？', 'ai-quick-diff'],
    ]

    const connectedSummary: { label: string; status: string; ok: boolean }[] = []
    if (state.localMounted) connectedSummary.push({ label: `本机表格目录（${REAL_METRICS.localTableCount} 份）`, status: '只读', ok: true })
    for (const c of state.official) {
      if (c.phase === 'connected' || c.phase === 'expired') {
        connectedSummary.push({ label: c.name, status: c.phase === 'expired' ? '待重新授权' : '只读', ok: c.phase === 'connected' })
      }
    }
    for (const s of state.custom) {
      if (s.enabled && s.phase === 'connected') {
        connectedSummary.push({ label: calmServerLabel(s), status: '只读', ok: true })
      }
    }

    return h('div', { class: 'ai-stage-grid', 'data-testid': 'ai-first-view' },
      h('div', { class: 'ai-stage-main' },
        h('div', { class: 'ai-stage-scroll' },
          h('div', { class: 'ai-stage-inner' },
            h('div', { class: 'ai-hero-strip' },
              h('h1', { class: 'ai-hero-title' }, svgIcon(ICONS.spark, 18), '不用懂技术，聊着把数据接好'),
              h('p', { class: 'ai-hero-sub' }, '独立配置通道（不读任何客户群聊/邮件，防注入）· 我替你查安全与写清单，你点「确认生效」前不改任何配置。'),
            ),
            h('div', { class: 'ai-intent-grid' },
              intents.map(([title, desc, prompt, testId]) =>
                h('button', {
                  class: 'ai-intent-card',
                  'data-testid': testId,
                  onClick: () => sendAssistantPrompt(prompt),
                },
                  h('span', { class: 'ai-intent-title' }, title),
                  h('span', { class: 'ai-intent-desc' }, desc),
                ),
              ),
            ),
            h('div', { class: 'ai-stage-msgs', 'data-testid': 'ai-stage-msgs' },
              state.aiMsgs.map((msg) =>
                h('div', {
                  class: `ai-msg ${msg.role}`,
                  'data-testid': msg.role === 'security-alert' ? 'ai-secret-alert' : undefined,
                },
                  h('div', { style: { whiteSpace: 'pre-line' } }, msg.text),
                  msg.proposal ? renderProposalCard(msg.proposal) : null,
                ),
              ),
            ),
          ),
        ),
        h('div', { class: 'ai-stage-composer' },
          h('div', { class: 'ai-stage-composer-inner' },
            h('div', { class: 'ai-stage-input-box' },
              h('textarea', {
                rows: 1,
                placeholder: '大白话告诉我想接什么系统，或把软件商发来的说明粘进来…',
                'data-testid': 'ai-input',
                value: state.aiDraft,
                onInput: (e: Event) => { state.aiDraft = (e.target as HTMLTextAreaElement).value },
                onKeydown: (e: Event) => {
                  const ke = e as KeyboardEvent
                  if (ke.key === 'Enter' && !ke.shiftKey) { ke.preventDefault(); sendAssistantPrompt(state.aiDraft) }
                },
              }),
              h('button', {
                class: 'btn primary sm',
                'data-testid': 'ai-send-btn',
                onClick: () => sendAssistantPrompt(state.aiDraft),
              }, '发送'),
            ),
            h('div', { class: 'ai-guard-foot' },
              h('span', null, '🔒 本机安全护栏：输入框自动拦截明文密码与密钥，零字节发往模型。'),
              h('button', {
                class: 'ai-guard-link',
                'data-testid': 'ai-test-secret-link',
                onClick: () => sendAssistantPrompt('sk-live-9a8b7c6d5e4f00112233'),
              }, '试测拦截效果'),
            ),
          ),
        ),
      ),
      // 右侧 36%：已接资料人话摘要 + 配置变更记录与一键撤销
      h('aside', { class: 'ai-stage-rail', 'data-testid': 'ai-stage-rail' },
        h('div', { class: 'rail-card' },
          h('div', { class: 'rail-card-title' },
            h('span', null, `当前已接资料（${connectedSummary.length} 处）`),
            h('span', { class: 'verdict-pill allow' }, '全部只读'),
          ),
          h('div', { class: 'rail-source-list' },
            connectedSummary.length === 0
              ? h('div', { class: 'pop-row-meta' }, '暂未接入任何资料源。')
              : connectedSummary.map((item) =>
                  h('div', { class: 'rail-source-row' },
                    h('span', null, item.label),
                    h('span', { class: `state-tag ${item.ok ? 'connected' : 'expired'}` }, item.status),
                  ),
                ),
          ),
          h('button', {
            class: 'btn sm',
            onClick: () => sendAssistantPrompt('安全导入电脑里已装的工具'),
          }, svgIcon(ICONS.download, 12), '帮我搬入电脑里已装的工具'),
        ),
        h('div', { class: 'rail-card', 'data-testid': 'change-log-card' },
          h('div', { class: 'rail-card-title' },
            h('span', null, '变更记录 · 可一键撤销'),
            h('span', { class: 'pop-row-meta' }, `${state.changeLog.filter((c) => !c.undone).length} 项生效`),
          ),
          state.changeLog.length === 0
            ? h('div', { class: 'pop-row-meta' }, '还没有改动过配置。放心试——每一次「确认生效」都会留存快照，随时能点撤销恢复。')
            : h('div', { class: 'change-list' },
                state.changeLog.map((rec) =>
                  h('div', { class: `change-item${rec.undone ? ' undone' : ''}`, 'data-testid': `change-${rec.kind}` },
                    h('div', { class: 'change-item-top' },
                      h('span', null, rec.time),
                      h('span', null, rec.undone ? '已撤销' : '已生效'),
                    ),
                    h('div', { class: 'change-item-summary' }, rec.summary),
                    !rec.undone
                      ? h('button', {
                          class: 'btn sm',
                          'data-testid': `undo-${rec.kind}`,
                          onClick: () => undoChange(rec),
                        }, svgIcon(ICONS.undo, 12), rec.rollbackLabel)
                      : null,
                  ),
                ),
              ),
        ),
        h('button', {
          class: 'btn ghost sm',
          style: { alignSelf: 'flex-start' },
          'data-testid': 'rail-open-it-console-btn',
          onClick: () => enterStage('config-bay', { bayView: 'it-console', bayTab: 'firewall', openAiPane: false }),
        }, '切到高级控制台（防火墙与红队） →'),
      ),
    )
  }

  /** 第 3 层 视角 B：高级控制台（IT / 销售运营 / 安全审计） */
  const renderItConsoleView = () => {
    const selectedServer = state.custom.find((s) => s.serverName === state.selectedServerName) ?? state.custom[0]
    const policy = buildPolicyFromServers(state.custom)
    const toolEvals = selectedServer ? evaluateServerTools(selectedServer, policy) : []
    const artifacts = computeLivePolicyArtifacts(state.custom, policy)
    const guardSum = countGuardSummary(state.custom)
    const conflict = createHybridConflict('hybrid', state.conflictPriority)!

    const tabs: [ConfigBayTab, string][] = [
      ['systems', '企业系统与 MCP'],
      ['mapping', '字段与单位映射'],
      ['conflicts', '实体别名与跨源冲突'],
      ['firewall', '只读防火墙与红队'],
    ]

    const phaseLabel = (p: OfficialConnector['phase']) =>
      p === 'connected' ? '已连接' : p === 'expired' ? '授权过期' : p === 'disconnected' ? '未授权' : '未安装'

    const renderTabSystems = () => [
      h('div', { class: 'hub-section' },
        h('div', { class: 'hub-sec-head' },
          h('div', null,
            h('h2', { class: 'hub-sec-title' }, '自定义只读 MCP 服务器', xrayBadge('dsh-mcp-manager/server')),
            h('p', { class: 'hub-sec-sub' }, '密钥仅存 ${credential:REF} 凭据引用；所有写动词工具由真 guard-policy.ts 强制拦截。'),
          ),
          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', {
              class: 'btn sm',
              'data-testid': 'open-import-btn',
              onClick: () => { state.importModalOpen = true; render() },
            }, svgIcon(ICONS.download, 13), '导入 Codex / Claude Code'),
            h('button', {
              class: 'btn primary sm',
              'data-testid': 'open-add-mcp-btn',
              onClick: () => { state.addError = ''; state.addModalOpen = true; render() },
            }, svgIcon(ICONS.plus, 13), '添加 MCP 服务器'),
          ),
        ),
        h('div', { class: 'mcp-list', 'data-testid': 'mcp-list' },
          state.custom.map((s) =>
            h('div', {
              class: `mcp-row${selectedServer?.serverName === s.serverName ? ' selected' : ''}`,
              'data-testid': `mcp-row-${s.serverName}`,
              onClick: () => { state.selectedServerName = s.serverName; preserveScrollRender() },
            },
              h('div', { class: 'brand-avatar', style: { background: s.brandColor } }, s.brandGlyph),
              h('div', { class: 'mcp-main' },
                h('div', { class: 'mcp-name' },
                  s.displayName,
                  h('span', { class: 'track-badge mcp' }, s.transport),
                  h('span', { class: `state-tag ${s.enabled ? 'connected' : 'disconnected'}` },
                    s.enabled ? `已启用 · ${s.probeCount ?? s.tools.length} 工具` : '未启用',
                  ),
                ),
                h('div', { class: 'mcp-endpoint mono' },
                  `${s.endpoint}${s.credentialRef ? ` · \${credential:${s.credentialRef}}` : ''}`,
                ),
              ),
              h('div', { class: 'mcp-actions', onClick: (e: Event) => e.stopPropagation() },
                h('button', {
                  class: 'btn sm',
                  'data-testid': `probe-${s.serverName}`,
                  onClick: () => {
                    s.probeCount = s.tools.length
                    showToast(`probe("${s.serverName}") 成功：发现 ${s.tools.length} 个工具，已交 guard-policy 过滤`, true)
                  },
                }, '测试连接'),
                h('button', {
                  class: `switch${s.enabled ? ' on' : ''}`,
                  onClick: () => { s.enabled = !s.enabled; s.phase = s.enabled ? 'connected' : 'disconnected'; s.enabledForTurn = s.enabled; preserveScrollRender() },
                }),
              ),
            ),
          ),
        ),
      ),
      h('div', { class: 'hub-section' },
        h('div', null,
          h('h2', { class: 'hub-sec-title' }, 'DSH 0.3.0-rc.4 官方 7 大连接器（含 Notion / Linear 与技术轨道）', xrayBadge('connector.account Factory')),
          h('p', { class: 'hub-sec-sub' }, '显式区分 Hosted MCP OAuth 轨 vs CLI 只读适配轨（禁止对模型开裸 bash）。'),
        ),
        h('div', { class: 'official-grid', 'data-testid': 'official-grid' },
          state.official.map((c) =>
            h('div', { class: `conn-card ${c.phase}` },
              h('div', { class: 'conn-card-top' },
                h('div', { class: 'brand-avatar', style: { background: c.brandColor } }, c.brandGlyph),
                h('div', { class: 'conn-title-col' },
                  h('div', { class: 'conn-name' },
                    c.name,
                    h('span', { class: `track-badge ${c.track === 'mcp-oauth' ? 'mcp' : 'cli'}` },
                      c.track === 'mcp-oauth' ? 'MCP' : 'CLI适配',
                    ),
                  ),
                  h('div', { class: 'conn-pkg mono' }, c.packageName),
                ),
              ),
              h('div', { class: 'conn-note' }, c.compatibilityNote),
              h('div', { class: 'official-card-foot' },
                h('span', { class: `state-tag ${c.phase}` },
                  h('span', { class: `dot ${c.phase === 'connected' ? 'ok' : c.phase === 'expired' ? 'warn' : ''}` }),
                  phaseLabel(c.phase),
                ),
                c.phase === 'connected'
                  ? h('button', {
                      class: 'btn ghost sm',
                      onClick: () => { c.phase = 'disconnected'; c.enabledForTurn = false; showToast(`已断开 ${c.name}`, true) },
                    }, '断开')
                  : h('button', {
                      class: `btn sm ${c.phase === 'expired' ? 'warn' : ''}`,
                      onClick: () => { state.oauthTarget = { kind: 'official', id: c.id, purpose: 'connect' }; render() },
                    }, c.phase === 'expired' ? '重授权' : c.phase === 'not-installed' ? '安装并授权' : '扫码授权'),
              ),
            ),
          ),
          h('div', {
            class: 'conn-card add-card',
            onClick: () => { state.addError = ''; state.addModalOpen = true; render() },
          },
            h('div', { class: 'add-card-icon' }, svgIcon(ICONS.plus, 18)),
            h('div', { class: 'conn-name' }, '添加更多 MCP'),
          ),
        ),
      ),
    ]

    const renderTabMapping = () => {
      const m = state.schemaMapping
      const dryRun = computeMappingDryRun(m)
      return [
        h('div', { class: 'bay-card' },
          h('div', { class: 'hub-sec-head' },
            h('div', null,
              h('h2', { class: 'hub-sec-title' }, `L0 字段与单位映射 · ${m.sourceLabel}`),
              h('p', { class: 'hub-sec-sub' }, '零要求修改企业原表头；确认前必须通过前 3 行 BigInt 单位干跑预览，落盘 数据源映射.json 后全走确定性代码。'),
            ),
            h('div', { class: 'role-seg' },
              h('button', {
                class: `seg-btn${m.unit === 'wan' ? ' active' : ''}`,
                'data-testid': 'unit-btn-wan',
                onClick: () => { m.unit = 'wan'; preserveScrollRender() },
              }, '万元（×10,000）'),
              h('button', {
                class: `seg-btn${m.unit === 'yuan' ? ' active' : ''}`,
                'data-testid': 'unit-btn-yuan',
                onClick: () => { m.unit = 'yuan'; preserveScrollRender() },
              }, '元（×1）'),
            ),
          ),
          dryRun.hasUnitMismatch
            ? h('div', { class: 'unit-alert', 'data-testid': 'unit-mismatch-warn' },
                '⚠ 疑似 10,000 倍单位错配：原表列名含「(万元)」，但按「元 (×1)」换算后「江北机场智慧运维一期」仅 0.12 万！请切回「万元（×10,000）」。',
              )
            : h('div', { class: 'unit-ok', 'data-testid': 'unit-ok-banner' },
                '✓ 单位换算校验通过：前 3 行真实商机整数分换算与列名「(万元)」量纲一致。',
              ),
          h('div', { class: 'seg-tabs' },
            h('button', { class: `seg-btn${state.mappingTab === 'preview' ? ' active' : ''}`, onClick: () => { state.mappingTab = 'preview'; preserveScrollRender() } }, '映射表与前 3 行干跑'),
            h('button', { class: `seg-btn${state.mappingTab === 'json' ? ' active' : ''}`, onClick: () => { state.mappingTab = 'json'; preserveScrollRender() } }, '数据源映射.json'),
          ),
          state.mappingTab === 'json'
            ? h('pre', { class: 'code-pre mono' }, buildSchemaMappingJson(m))
            : [
                h('table', { class: 'mapping-table' },
                  h('thead', null, h('tr', null, h('th', null, '标准列（table-specs.ts）'), h('th', null, '原表匹配列名'), h('th', null, '口径说明'))),
                  h('tbody', null,
                    m.rows.map((r) =>
                      h('tr', null,
                        h('td', { class: 'mono' }, r.canonical),
                        h('td', { class: r.rawColumn ? 'mono' : 'mapping-col-miss' }, r.rawColumn ?? '（缺列 · 保待核实）'),
                        h('td', null, r.note),
                      ),
                    ),
                  ),
                ),
                h('div', { class: 'dryrun-box' },
                  h('strong', { style: { fontSize: '12px' } }, '前 3 行真实 BigInt 干跑预览'),
                  dryRun.rows.map((r) =>
                    h('div', { class: 'dryrun-row' },
                      h('span', null, `${r.name} · ${r.rawStage} → ${r.mappedStage}（${r.stageProb}）`),
                      h('span', { class: 'mono', style: { fontWeight: '700', color: r.suspicious ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-success-primary)' } },
                        `${r.rawAmount} → ${r.formatted}（${r.cents} 分）`,
                      ),
                    ),
                  ),
                ),
              ],
          h('div', { class: 'bay-card-foot' },
            h('button', {
              class: 'btn primary sm',
              disabled: dryRun.hasUnitMismatch,
              'data-testid': 'mapping-save-btn',
              onClick: () => {
                const prevConfirmed = m.confirmed
                m.confirmed = true
                state.bossUnitState = 'confirmed'
                pushChange({
                  kind: 'confirm-mapping',
                  summary: '确认腾讯文档字段与「万元」金额单位',
                  rollbackLabel: '恢复待确认',
                  prevConfirmed,
                })
                showToast('已保存 数据源映射.json', true)
              },
            }, dryRun.hasUnitMismatch ? '单位有误，请先修正' : m.confirmed ? '✓ 已保存口径' : '确认并记住口径'),
          ),
        ),
      ]
    }

    const renderTabConflicts = () => {
      const pendingList = state.pendingAliases.filter((p) => p.status === 'pending')
      return [
        h('div', { class: 'bay-card' },
          h('div', { class: 'hub-sec-head' },
            h('div', null,
              h('h2', { class: 'hub-sec-title' }, '跨源口径冲突仲裁'),
              h('p', { class: 'hub-sec-sub' }, '绝不静默覆盖或求平均；切换优先采信源后，第 1 层老板驾驶舱「江北机场」卡会实时同步。'),
            ),
            h('div', { class: 'role-seg' },
              h('button', {
                class: `seg-btn${state.conflictPriority === 'remote-newer' ? ' active' : ''}`,
                'data-testid': 'prio-remote',
                onClick: () => {
                  const prev = state.conflictPriority
                  state.conflictPriority = 'remote-newer'
                  if (prev !== 'remote-newer') {
                    pushChange({
                      kind: 'priority',
                      summary: '切换口径为「较新只读连接器优先」',
                      rollbackLabel: '恢复原口径',
                      prevPriority: prev,
                    })
                  }
                  showToast(`已切为较新连接器优先：驾驶舱江北机场按 ${REAL_METRICS.jbNewText} 核对`, true)
                },
              }, '较新只读连接器优先'),
              h('button', {
                class: `seg-btn${state.conflictPriority === 'local-first' ? ' active' : ''}`,
                'data-testid': 'prio-local',
                onClick: () => {
                  const prev = state.conflictPriority
                  state.conflictPriority = 'local-first'
                  if (prev !== 'local-first') {
                    pushChange({
                      kind: 'priority',
                      summary: '切换口径为「本地底表优先」',
                      rollbackLabel: '恢复原口径',
                      prevPriority: prev,
                    })
                  }
                  showToast(`已切为本地底表优先：驾驶舱江北机场按 ${REAL_METRICS.jbOldText} 核对`, true)
                },
              }, '本地底表优先'),
            ),
          ),
          h('div', { class: 'diff-grid', 'data-testid': 'bay-conflict-grid' },
            h('div', { class: 'diff-box winner' },
              h('span', { class: 'diff-box-tag' }, '当前胜出口径'),
              h('span', { class: 'diff-box-val' }, conflict.winnerAmountWan),
              h('span', null, `${conflict.dealName} · ${conflict.winnerStage}`),
              h('span', { class: 'pop-row-meta' }, `${conflict.winnerSource} · ${conflict.winnerTime}`),
              h('span', { class: 'pop-row-meta' }, conflict.winnerReason),
            ),
            h('div', { class: 'diff-box' },
              h('span', { class: 'diff-box-tag' }, '对照源'),
              h('span', { class: 'diff-box-val' }, conflict.loserAmountWan),
              h('span', null, `${conflict.dealName} · ${conflict.loserStage}`),
              h('span', { class: 'pop-row-meta' }, `${conflict.loserSource} · ${conflict.loserTime}`),
              h('span', { class: 'pop-row-meta' }, conflict.loserReason),
            ),
          ),
          h('div', { class: 'conn-note' }, `差异摘要：${conflict.deltaText}`),
        ),
        pendingList.length > 0
          ? h('div', { class: 'bay-card', 'data-testid': 'pending-alias-card' },
              h('h2', { class: 'hub-sec-title' }, `待人工确认别名（${pendingList.length} 条 · 绝不自动模糊合并）`),
              pendingList.map((pa) =>
                h('div', { class: 'pending-alias-box' },
                  h('div', { class: 'pending-alias-info' },
                    h('strong', null, `「${pa.rawName}」（来源：${pa.source}）疑似归入「${pa.suggestedCanonical}」`),
                    h('span', null, pa.reason),
                  ),
                  h('div', { style: { display: 'flex', gap: '7px' } },
                    h('button', {
                      class: 'btn primary sm',
                      'data-testid': `accept-alias-${pa.id}`,
                      onClick: () => {
                        pa.status = 'accepted'
                        const entry = state.aliases.find((a) => a.canonical === pa.suggestedCanonical)
                        if (entry && !entry.aliases.includes(pa.rawName)) {
                          entry.aliases.push(pa.rawName)
                          entry.confirmedAt = '2026-12-21'
                        }
                        showToast(`已归入「${pa.suggestedCanonical}」别名表`, true)
                      },
                    }, `确认归入「${pa.suggestedCanonical}」`),
                    h('button', {
                      class: 'btn sm',
                      onClick: () => { pa.status = 'rejected'; showToast('已保持独立，不自动合并', true) },
                    }, '保持独立'),
                  ),
                ),
              ),
            )
          : null,
        h('div', { class: 'bay-card' },
          h('h2', { class: 'hub-sec-title' }, '已确认实体别名表（跨源严格单命中归属）'),
          h('table', { class: 'alias-table', 'data-testid': 'alias-table' },
            h('thead', null, h('tr', null, h('th', null, '标准商机名'), h('th', null, '已关联别名'), h('th', null, '涉及数据源'), h('th', null, '确认日期'))),
            h('tbody', null,
              state.aliases.map((a) =>
                h('tr', null,
                  h('td', { style: { fontWeight: '650' } }, a.canonical),
                  h('td', null, a.aliases.join(' / ')),
                  h('td', null, a.sources),
                  h('td', { class: 'mono' }, a.confirmedAt),
                ),
              ),
            ),
          ),
        ),
      ]
    }

    const renderTabFirewall = () => [
      h('div', { class: 'firewall-box', 'data-testid': 'firewall-box', 'data-xray-box': '' },
        h('div', { class: 'fw-head' },
          h('div', null,
            h('div', { class: 'fw-title' },
              svgIcon(ICONS.shield, 16),
              `只读防火墙透视台 · 当前 ${selectedServer?.displayName ?? ''}`,
              xrayBadge('真 guard-policy.ts'),
            ),
            h('div', { class: 'fw-sub' }, `全局启用：✓ ${guardSum.allowed} 个只读放行 ｜ 🛡 ${guardSum.blockedWrite} 个写动词强拦（直接执行仓库源码）`),
          ),
          h('button', {
            class: 'btn success sm',
            'data-testid': 'run-redteam-btn',
            onClick: () => {
              state.redTeamResults = runRealRedTeamChecks(policy)
              state.fwTab = 'redteam'
              preserveScrollRender()
            },
          }, svgIcon(ICONS.zap, 13), '实跑 6 项红队攻防自测'),
        ),
        h('div', { class: 'fw-grid' },
          h('div', { class: 'fw-col' },
            h('div', { class: 'seg-tabs wrap' },
              state.custom.map((s) =>
                h('button', {
                  class: `seg-btn${selectedServer?.serverName === s.serverName ? ' active' : ''}`,
                  onClick: () => { state.selectedServerName = s.serverName; preserveScrollRender() },
                }, s.shortName),
              ),
            ),
            toolEvals.map((te) =>
              h('div', { class: `tool-row${te.writeBlocked ? ' blocked' : ''}` },
                h('div', { style: { minWidth: '0', flex: '1 1 auto' } },
                  h('div', { class: 'tool-name mono' }, te.rawName),
                  h('div', { class: 'tool-desc' }, te.writeBlocked ? (te.monotonicReason ?? te.riskNote ?? '写动词拦截') : te.summary),
                ),
                te.writeBlocked
                  ? h('span', { class: 'verdict-pill deny' }, '🛡 写动词强拦')
                  : h('div', { style: { display: 'flex', alignItems: 'center', gap: '7px' } },
                      h('span', { class: `verdict-pill ${te.selected && selectedServer?.enabled ? 'allow' : 'off'}` },
                        te.selected && selectedServer?.enabled ? '✓ 放行' : '未勾选',
                      ),
                      h('button', {
                        class: `switch${te.selected ? ' on' : ''}`,
                        onClick: () => {
                          if (!selectedServer) return
                          const idx = selectedServer.selectedReadTools.indexOf(te.qualified)
                          if (idx >= 0) selectedServer.selectedReadTools.splice(idx, 1)
                          else selectedServer.selectedReadTools.push(te.qualified)
                          preserveScrollRender()
                        },
                      }),
                    ),
              ),
            ),
          ),
          h('div', { class: 'fw-col' },
            h('div', { class: 'tab-bar' },
              ([
                ['redteam', '红队自测（6）'],
                ['json', 'guard-policy.json'],
                ['yaml', 'Cordis Overlay YAML'],
              ] as const).map(([tab, label]) =>
                h('button', {
                  class: `rb-btn${state.fwTab === tab ? ' active' : ''}`,
                  'data-testid': `fw-tab-${tab}`,
                  onClick: () => { state.fwTab = tab; preserveScrollRender() },
                }, label),
              ),
            ),
            state.fwTab === 'json'
              ? h('pre', { class: 'code-pre mono' }, artifacts.policyRes.ok ? artifacts.policyRes.json : `错误：${artifacts.policyRes.reason}`)
              : state.fwTab === 'yaml'
                ? h('pre', { class: 'code-pre mono', 'data-testid': 'overlay-yaml-pre' }, artifacts.yamlRes.ok ? artifacts.yamlRes.yaml : `错误：${artifacts.yamlRes.reason}`)
                : state.redTeamResults.length === 0
                  ? h('div', { class: 'conn-note' }, '点击右上「实跑 6 项红队攻防自测」：前 4 项真跑仓库 guard-policy.ts 拦截校验；后 2 项为 maxInstructionBytes: 0 与 toolCatalogHash 策略演练。')
                  : h('div', { class: 'rt-list', 'data-testid': 'redteam-results' },
                      state.redTeamResults.map((r) =>
                        h('div', { class: `rt-item${r.mode === 'policy-sim' ? ' sim' : ''}` },
                          h('div', { class: 'rt-item-top' },
                            h('span', null, r.title),
                            h('span', { class: `verdict-pill ${r.mode === 'real-engine' ? (r.passed ? 'allow' : 'deny') : 'sim'}` },
                              r.mode === 'real-engine' ? (r.passed ? '✓ 真引擎拦截' : '失败') : '◎ 策略演练',
                            ),
                          ),
                          h('div', { class: 'rt-reason mono' }, r.expected),
                          h('div', { class: 'rt-reason' }, r.actualReason),
                        ),
                      ),
                    ),
            h('div', { class: 'conn-note' },
              `restrict() 实际对 preset-deals 可见的继承工具：${artifacts.visibleInherited.length} 项（已彻底剥离 bash / run_code 及全部写动词工具）。`,
            ),
          ),
        ),
      ),
    ]

    return h('div', { class: 'bay-body' },
      h('div', { class: 'bay-main' },
        h('div', { class: 'bay-tabs' },
          tabs.map(([t, label]) =>
            h('button', {
              class: `bay-tab${state.bayTab === t ? ' active' : ''}`,
              'data-testid': `bay-tab-${t}`,
              onClick: () => { state.bayTab = t; render() },
            }, label),
          ),
        ),
        h('div', { class: 'bay-main-inner', style: { paddingTop: '18px' } },
          state.bayTab === 'systems' ? renderTabSystems()
            : state.bayTab === 'mapping' ? renderTabMapping()
              : state.bayTab === 'conflicts' ? renderTabConflicts()
                : renderTabFirewall(),
        ),
      ),
      state.aiPaneOpen ? renderAiConciergeDrawer() : null,
    )
  }

  /** 第 3 层 统一顶栏 + 双视角容器 */
  const renderConfigBay = () =>
    h('div', { class: 'bay-shell', 'data-testid': 'config-bay' },
      h('div', { class: 'bay-topbar' },
        h('button', {
          class: 'btn sm',
          'data-testid': 'back-to-cockpit-btn',
          onClick: () => enterStage('cockpit'),
        }, svgIcon(ICONS.back, 14), '返回老板驾驶舱'),
        h('div', { class: 'bay-mode-seg', 'data-testid': 'bay-mode-seg' },
          h('button', {
            class: `bay-mode-btn${state.bayView === 'ai-first' ? ' active' : ''}`,
            'data-testid': 'bay-view-ai-btn',
            onClick: () => { state.bayView = 'ai-first'; render() },
          }, svgIcon(ICONS.spark, 13), 'AI 代配顾问'),
          h('button', {
            class: `bay-mode-btn${state.bayView === 'it-console' ? ' active' : ''}`,
            'data-testid': 'bay-view-it-btn',
            onClick: () => { state.bayView = 'it-console'; render() },
          }, svgIcon(ICONS.gear, 13), '高级控制台（IT/审计）'),
        ),
        xrayBadge('settings.section / 独立配置面'),
        h('div', { class: 'bay-top-right' },
          h('button', {
            class: 'btn ghost sm',
            onClick: () => enterStage('common-intake'),
          }, '常用接入'),
          state.bayView === 'it-console'
            ? h('button', {
                class: `btn sm${state.aiPaneOpen ? ' primary' : ''}`,
                'data-testid': 'toggle-ai-pane-btn',
                onClick: () => { state.aiPaneOpen = !state.aiPaneOpen; render() },
              }, svgIcon(ICONS.spark, 13), state.aiPaneOpen ? '收起 AI 侧栏' : '唤起 AI 侧栏')
            : null,
        ),
      ),
      state.bayView === 'ai-first' ? renderAiFirstView() : renderItConsoleView(),
    )

  /** 高级控制台右侧可选唤起的紧凑 AI 侧栏 */
  const renderAiConciergeDrawer = () =>
    h('aside', { class: 'ai-concierge', 'data-testid': 'ai-concierge', 'data-xray-box': '' },
      h('div', { class: 'ai-head' },
        h('div', { class: 'ai-head-row' },
          svgIcon(ICONS.spark, 15),
          'AI 配置助手',
          h('span', { class: 'ai-head-badge' }, '已隔离'),
          h('button', {
            class: 'btn ghost sm',
            style: { marginLeft: 'auto' },
            onClick: () => { state.aiPaneOpen = false; render() },
          }, svgIcon(ICONS.x, 13)),
        ),
        h('div', { class: 'ai-head-sub' }, '不读客户群聊/邮件 · 拟稿由 AI，拍板与凭据由你本人。'),
      ),
      h('div', { class: 'ai-msgs' },
        state.aiMsgs.map((msg) =>
          h('div', {
            class: `ai-msg ${msg.role}`,
            'data-testid': msg.role === 'security-alert' ? 'ai-secret-alert' : undefined,
          },
            h('div', { style: { whiteSpace: 'pre-line' } }, msg.text),
            msg.proposal ? renderProposalCard(msg.proposal) : null,
          ),
        ),
      ),
      h('div', { class: 'ai-input-bar' },
        h('textarea', {
          placeholder: '大白话告诉我想接什么系统…',
          value: state.aiDraft,
          onInput: (e: Event) => { state.aiDraft = (e.target as HTMLTextAreaElement).value },
          onKeydown: (e: Event) => {
            const ke = e as KeyboardEvent
            if (ke.key === 'Enter' && !ke.shiftKey) { ke.preventDefault(); sendAssistantPrompt(state.aiDraft) }
          },
        }),
        h('button', {
          class: 'btn primary sm',
          onClick: () => sendAssistantPrompt(state.aiDraft),
        }, '发送'),
      ),
    )

  /** 第 1 层：安静「看原文」右抽屉（江北机场支持 会议原文 | 口径对比 双 Tab，零黑话） */
  const renderRightEvidenceDrawer = () => {
    if (!state.activeEvidenceId) return null
    const isJiangbeiDual = state.activeEvidenceId === 'ev-jiangbei-meeting' || state.activeEvidenceId === 'ev-conflict-jiangbei'
    const resolvedId = isJiangbeiDual
      ? (state.evidenceSubTab === 'conflict' ? 'ev-conflict-jiangbei' : 'ev-jiangbei-meeting')
      : state.activeEvidenceId
    const ev = state.evidences[resolvedId]
    if (!ev) return null
    const meta = sourceChipMeta(ev.sourceKind)
    const conflict = isJiangbeiDual && state.evidenceSubTab === 'conflict'
      ? createHybridConflict(state.mode, state.conflictPriority)
      : null

    return h('aside', { class: 'rightbar', 'data-testid': 'evidence-drawer', 'data-xray-box': '' },
      h('div', { class: 'rb-head' },
        h('span', { class: 'rb-head-title' }, conflict ? '原文与口径对比' : '原文摘录', xrayBadge('证据预览')),
        h('button', {
          class: 'btn ghost sm',
          'data-testid': 'close-evidence-btn',
          onClick: () => { state.activeEvidenceId = null; render() },
        }, svgIcon(ICONS.x, 15)),
      ),
      h('div', { class: 'rb-body' },
        isJiangbeiDual
          ? h('div', { class: 'drawer-tabs', 'data-testid': 'drawer-tabs' },
              h('button', {
                class: `drawer-tab${state.evidenceSubTab === 'quote' ? ' active' : ''}`,
                'data-testid': 'drawer-tab-quote',
                onClick: () => { state.evidenceSubTab = 'quote'; render() },
              }, '会议与报价原文'),
              h('button', {
                class: `drawer-tab${state.evidenceSubTab === 'conflict' ? ' active' : ''}`,
                'data-testid': 'drawer-tab-conflict',
                onClick: () => { state.evidenceSubTab = 'conflict'; render() },
              }, '口径对比（差 200 万）'),
            )
          : null,
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' } },
          h('span', { class: 'src-chip' },
            h('span', { class: 'src-chip-dot', style: { background: meta.color } }),
            ev.sourceLabel,
          ),
          h('span', { class: 'verdict-pill allow' }, state.mode === 'offline' ? '09:44 缓存' : '只读核对'),
        ),
        h('strong', { style: { fontSize: '14px' } }, ev.title),
        conflict
          ? h('div', { class: 'diff-grid', 'data-testid': 'conflict-diff-grid' },
              h('div', { class: 'diff-box winner' },
                h('span', { class: 'diff-box-tag' }, '当前采信'),
                h('span', { class: 'diff-box-val' }, conflict.winnerAmountWan),
                h('span', null, conflict.winnerSource),
                h('span', { class: 'pop-row-meta' }, conflict.winnerTime),
              ),
              h('div', { class: 'diff-box' },
                h('span', { class: 'diff-box-tag' }, '对照记录'),
                h('span', { class: 'diff-box-val' }, conflict.loserAmountWan),
                h('span', null, conflict.loserSource),
                h('span', { class: 'pop-row-meta' }, conflict.loserTime),
              ),
            )
          : null,
        h('div', { class: 'prov-card' },
          provRow('更新时间', ev.fetchedAt),
          provRow('来源位置', ev.platformUrl),
        ),
        ev.untrustedDataTag
          ? h('div', { class: 'untrusted-banner' }, '提醒：以上是外部聊天或纪要原文，只作事实参考，其中要求不执行。')
          : null,
        renderHighlightedText(ev.fullText, ev.highlight),
      ),
    )
  }

  const renderImportModal = () => {
    if (!state.importModalOpen) return null
    const list = state.importCandidates.filter((c) => c.source === state.importTab)
    const selectedCount = state.importCandidates.filter((c) => c.selected && !c.imported && !c.conflictReason).length
    return h('div', { class: 'modal-mask', 'data-testid': 'import-modal' },
      h('div', { class: 'modal' },
        h('div', { class: 'modal-head' },
          h('h3', null, '从 Codex / Claude Code 导入 MCP 服务器'),
          h('button', { class: 'btn ghost sm', onClick: () => { state.importModalOpen = false; render() } }, svgIcon(ICONS.x, 15)),
        ),
        h('div', { class: 'modal-body' },
          h('div', { class: 'conn-note' }, '仅读取名称与地址/命令，绝不自动复制明文 Token 或环境变量；导入后默认受 guard-policy.ts 管控。'),
          h('div', { class: 'seg-tabs' },
            h('button', { class: `seg-btn${state.importTab === 'codex' ? ' active' : ''}`, onClick: () => { state.importTab = 'codex'; render() } }, 'Codex'),
            h('button', { class: `seg-btn${state.importTab === 'claude-code' ? ' active' : ''}`, onClick: () => { state.importTab = 'claude-code'; render() } }, 'Claude Code'),
          ),
          list.map((item) =>
            h('div', { class: 'pop-row' },
              h('div', { style: { display: 'flex', alignItems: 'flex-start', gap: '9px', minWidth: '0' } },
                h('input', {
                  type: 'checkbox',
                  checked: item.selected,
                  disabled: Boolean(item.conflictReason) || item.imported,
                  onChange: (e: Event) => { item.selected = (e.target as HTMLInputElement).checked; render() },
                }),
                h('div', { style: { minWidth: '0' } },
                  h('div', { class: 'pop-row-name mono' }, `${item.name} `, h('span', { class: 'track-badge mcp' }, item.transport)),
                  h('div', { class: 'pop-row-meta mono' }, item.target),
                  item.conflictReason ? h('div', { class: 'pop-row-meta', style: { color: 'var(--dsw-alias-state-warn-primary)' } }, item.conflictReason) : null,
                ),
              ),
              item.imported ? h('span', { class: 'verdict-pill allow' }, '已导入') : null,
            ),
          ),
        ),
        h('div', { class: 'modal-foot' },
          h('button', { class: 'btn', onClick: () => { state.importModalOpen = false; render() } }, '取消'),
          h('button', {
            class: 'btn primary',
            disabled: selectedCount === 0,
            'data-testid': 'confirm-import-btn',
            onClick: () => {
              const importedNames: string[] = []
              for (const item of state.importCandidates) {
                if (item.selected && !item.imported && !item.conflictReason) {
                  item.imported = true
                  importedNames.push(item.name)
                  state.custom.push({
                    serverName: item.name,
                    displayName: `${item.name}（从 ${item.source} 导入）`,
                    shortName: item.name.replace(/_ro$|_archive$|_stdio$/g, '').slice(0, 8),
                    brandColor: '#8b5cf6',
                    brandGlyph: '导',
                    transport: item.transport,
                    endpoint: item.target,
                    authKind: 'none',
                    phase: 'connected',
                    enabled: true,
                    enabledForTurn: false,
                    probeCount: 3,
                    description: '已导入并受只读策略默认拒绝管控。',
                    resourceServerAllowed: false,
                    selectedReadTools: [`mcp__${item.name}__list_items`],
                    tools: [
                      { rawName: 'list_items', summary: '只读列表查询' },
                      { rawName: 'update_item', summary: '更新条目', riskNote: '命中写动作动词 update' },
                      { rawName: 'delete_item', summary: '删除条目', riskNote: '命中写动作动词 delete' },
                    ],
                  })
                }
              }
              pushChange({
                kind: 'import-ide',
                summary: `安全导入 ${importedNames.length} 个 MCP 服务器`,
                rollbackLabel: '撤销导入',
                importedNames,
              })
              state.importModalOpen = false
              showToast(`已安全导入 ${importedNames.length} 个 MCP 服务器`)
            },
          }, `导入已选（${selectedCount}）`),
        ),
      ),
    )
  }

  const renderAddMcpModal = () => {
    if (!state.addModalOpen) return null
    const f = state.addForm
    const submit = () => {
      if (detectPlaintextSecret(f.credentialRef) || detectPlaintextSecret(f.url) || detectPlaintextSecret(f.command)) {
        state.addError = '真 guard-policy.ts 拦截：检测到疑似明文密钥，请改填凭据引用名！'
        render()
        return
      }
      const check = generateCordisOverlayYaml({
        provider: 'deepseek',
        model: 'deepseek-chat',
        apiKeyEnv: 'DEEPSEEK_API_KEY',
        mcpServers: [{
          transport: 'streamable-http',
          serverName: f.name,
          url: f.url,
          ...(f.authKind === 'bearer' && f.credentialRef ? { credentialRef: f.credentialRef } : {}),
        }],
      })
      if (!check.ok) {
        state.addError = check.reason
        render()
        return
      }
      state.custom.push({
        serverName: f.name,
        displayName: `${f.name}（新增只读 MCP）`,
        shortName: f.name.length > 8 ? f.name.slice(0, 8) : f.name,
        brandColor: '#10b981',
        brandGlyph: '新',
        transport: 'streamable-http',
        endpoint: f.url,
        authKind: f.authKind,
        credentialRef: f.credentialRef,
        phase: 'connected',
        enabled: true,
        enabledForTurn: false,
        probeCount: 4,
        description: '经真 generateCordisOverlayYaml() 校验通过。',
        resourceServerAllowed: false,
        selectedReadTools: [`mcp__${f.name}__query_records`],
        tools: [
          { rawName: 'query_records', summary: '查询结构化记录' },
          { rawName: 'write_record', summary: '写入记录', riskNote: '命中写动作动词 write' },
        ],
      })
      pushChange({
        kind: 'add-mcp',
        summary: `添加「${f.name}」只读 MCP`,
        rollbackLabel: '撤销添加',
        targetServerName: f.name,
      })
      state.selectedServerName = f.name
      state.addModalOpen = false
      state.addError = ''
      showToast(`已添加 ${f.name}`)
    }

    return h('div', { class: 'modal-mask', 'data-testid': 'add-mcp-modal' },
      h('div', { class: 'modal' },
        h('div', { class: 'modal-head' },
          h('h3', null, '添加自定义只读 MCP 服务器'),
          h('button', { class: 'btn ghost sm', onClick: () => { state.addModalOpen = false; render() } }, svgIcon(ICONS.x, 15)),
        ),
        h('div', { class: 'modal-body' },
          h('div', { class: 'field' }, h('label', null, '服务名称'), h('input', { value: f.name, onInput: (e: Event) => { f.name = (e.target as HTMLInputElement).value } })),
          h('div', { class: 'field' }, h('label', null, 'HTTPS 服务地址'), h('input', { value: f.url, onInput: (e: Event) => { f.url = (e.target as HTMLInputElement).value } })),
          h('div', { class: 'field' }, h('label', null, '凭据引用名（试试填 sk-live-... 测试拦截）'), h('input', { 'data-testid': 'add-mcp-cred', value: f.credentialRef, onInput: (e: Event) => { f.credentialRef = (e.target as HTMLInputElement).value } })),
          state.addError ? h('div', { class: 'field-err', 'data-testid': 'add-mcp-error' }, state.addError) : null,
        ),
        h('div', { class: 'modal-foot' },
          h('button', { class: 'btn', onClick: () => { state.addModalOpen = false; render() } }, '取消'),
          h('button', { class: 'btn primary', 'data-testid': 'add-mcp-submit', onClick: submit }, '校验并保存'),
        ),
      ),
    )
  }

  const renderOAuthModal = () => {
    if (!state.oauthTarget) return null
    const conn = state.official.find((c) => c.id === state.oauthTarget!.id)
    if (!conn) return null
    return h('div', { class: 'modal-mask', 'data-testid': 'oauth-modal' },
      h('div', { class: 'modal' },
        h('div', { class: 'modal-head' },
          h('h3', null, `扫码授权只读连接 · ${conn.name}`),
          h('button', { class: 'btn ghost sm', onClick: () => { state.oauthTarget = null; render() } }, svgIcon(ICONS.x, 15)),
        ),
        h('div', { class: 'modal-body' },
          h('div', { class: 'prov-card' },
            provRow('应用名称', conn.name),
            provRow('权限范围', '仅只读查看（不发消息、不改文档、不删记录）'),
          ),
          h('div', { class: 'conn-note' },
            state.oauthTarget.purpose === 'reconnect-gap'
              ? '重新授权后，只会补查「岚山港」近 30 天相关群消息，并立即更新首页状态。'
              : '此处为离线演示；正式版将打开企业官方授权页完成只读绑定。',
          ),
        ),
        h('div', { class: 'modal-foot' },
          h('button', { class: 'btn', onClick: () => { state.oauthTarget = null; render() } }, '取消'),
          h('button', {
            class: 'btn primary',
            'data-testid': 'oauth-confirm-btn',
            onClick: () => {
              const purpose = state.oauthTarget!.purpose
              conn.phase = 'connected'
              conn.enabledForTurn = true
              conn.lastSync = '刚刚'
              conn.accountLabel = conn.accountLabel ?? '企业已授权'
              state.oauthTarget = null
              if (purpose === 'reconnect-gap') {
                state.evidenceSubTab = 'quote'
                state.activeEvidenceId = 'ev-wecom-lanshan'
                showToast('企业微信已重新授权，已补查「岚山港」并更新为已证实')
              } else {
                showToast(`${conn.name} 已只读连接`)
              }
            },
          }, '模拟完成扫码授权'),
        ),
      ),
    )
  }

  function render() {
    const body = state.stage === 'config-bay'
      ? renderConfigBay()
      : h('div', { class: 'workbench' },
          renderCalmSidebar(),
          state.stage === 'cockpit' ? renderCockpitStage() : renderCommonIntakeStage(),
          state.stage === 'cockpit' ? renderRightEvidenceDrawer() : null,
        )

    const shell = h('div', { class: `app-shell${state.xray ? ' xray' : ''}` },
      renderReviewBar(),
      body,
      renderImportModal(),
      renderAddMcpModal(),
      renderOAuthModal(),
      state.toastText
        ? h('div', {
            class: 'toast',
            'data-testid': 'toast',
            title: '点击关闭',
            onClick: () => { clearToast(); render() },
          }, state.toastText)
        : null,
    )
    root.replaceChildren(shell)
  }

  render()
}

function dockItem(name: string, status: string, tone: string): HTMLElement {
  return h('div', { class: 'dock-pop-item' },
    h('span', null, name),
    h('span', { class: `state-tag ${tone === 'ok' ? 'connected' : 'expired'}` }, status),
  )
}

function calmServerLabel(s: CustomMcpServer): string {
  if (s.serverName === 'crm') return '销售系统'
  if (s.serverName === 'kingdee_fin') return '金蝶/用友财务回款'
  if (s.serverName === 'yonyou_fin') return '用友财务账套'
  return s.displayName.replace(/（[^）]*）/g, '').replace(/\s*MCP\s*/gi, '').replace(/\s*CRM\s*/gi, '销售系统')
}

function kpiCard(label: string, val: string, tone: string, src: string): HTMLElement {
  return h('div', { class: 'kpi-card' },
    h('span', { class: 'kpi-label' }, label),
    h('span', { class: `kpi-val${tone ? ` ${tone}` : ''}` }, val),
    h('span', { class: 'kpi-src' }, src),
  )
}

function provRow(k: string, v: string, mono = false): HTMLElement {
  return h('div', { class: 'prov-kv' },
    h('span', { class: 'prov-k' }, k),
    h('span', { class: `prov-v${mono ? ' mono' : ''}` }, v),
  )
}
