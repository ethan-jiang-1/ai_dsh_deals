/**
 * 生意管家 · 新会话自然融合与突破性会话管理 —— 可交互研究原型（离线单文件 HTML）。
 *
 * 评审能力：
 * - 一屏切换三种架构态：Phase 2 活议题工作台 / Phase 1 原生增强 / 现状痛点对照
 * - 一屏切换四种数据态：本周演示(7条) / 3个月压力(44条) / 12-20 底表更新 / 首次空态
 * - 浅/深色双主题、56px 窄栏折叠、DSH 0.3.0-rc.4 Slot 透视开关
 * - 粘贴即识别 (Paste-to-Anchor) + 真实 quote-core.ts BigInt 算账 + 右栏原文高亮
 * - 按事聚合卷宗 + 2 秒决策摘要卡 + 全文正文高亮检索 + 待发便签 Draft Tray + 对象级智能路由
 */
import { REAL_ORIGINALS } from './generated-data.ts'
import {
  BASE_QUOTE,
  BRIEF_SNAPSHOT,
  MATTER_KIND_META,
  SAMPLE_PASTE_TEXT,
  buildDriftComparisonReply,
  buildSimulatedReply,
  createScenarioSessions,
  detectPasteAnchors,
  getAnchorOptions,
  getLiveLedger,
  isSessionDrifted,
  previewPastedQuote,
  searchSessionsFullText,
  type AnchorOption,
  type ArchitectureMode,
  type DraftNote,
  type EvidenceChip,
  type FilterKind,
  type ScenarioKey,
  type SessionRecord,
  type SidebarViewMode,
  type ToolCardPayload,
} from './sessions-model.ts'

const SAMPLE_ATTACHMENT_NAME = '2026-12-19-江北机场二次沟通纪要.md'

const SVG_NS = 'http://www.w3.org/2000/svg'

type Child = Node | string | number | false | null | undefined

function icon(name: string, size = 16): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.8')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  const paths: Record<string, string[]> = {
    book: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'],
    plus: ['M12 5v14', 'M5 12h14'],
    search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'm21 21-4.3-4.3'],
    sidebar: ['M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5Z', 'M9 3v18'],
    home: ['M3 10.5 12 3l9 7.5', 'M5 9.5V20h14V9.5'],
    doc: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5'],
    close: ['M18 6 6 18', 'm6 6 12 12'],
    send: ['m22 2-7 20-4-9-9-4Z', 'M22 2 11 13'],
    archive: ['M21 8v13H3V8', 'M1 3h22v5H1Z', 'M10 12h4'],
    restore: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
    pin: ['M12 17v5', 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1 1 1 0 0 1 1 1Z'],
    spark: ['M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3Z'],
    alert: ['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z', 'M12 9v4', 'M12 17h.01'],
    arrowUpRight: ['M7 17 17 7', 'M7 7h10v10'],
    chevronRight: ['m9 18 6-6-6-6'],
    chevronDown: ['m6 9 6 6 6-6'],
    menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
    panelRight: ['M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5Z', 'M15 3v18'],
    paperclip: ['m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'],
    info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'M12 16v-4', 'M12 8h.01'],
    sun: ['M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z', 'M12 1v2', 'M12 21v2', 'm4.2 4.2 1.4 1.4', 'm18.4 18.4 1.4 1.4', 'M1 12h2', 'M21 12h2', 'm4.2 19.8 1.4-1.4', 'm18.4 5.6 1.4-1.4'],
  }
  for (const d of paths[name] ?? paths.doc) {
    const p = document.createElementNS(SVG_NS, 'path')
    p.setAttribute('d', d)
    svg.appendChild(p)
  }
  return svg
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue
      if (k === 'className') node.className = String(v)
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v)
      else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v as EventListener)
      } else if (k === 'value') {
        ;(node as HTMLInputElement).value = String(v)
      } else if (k === 'checked') {
        ;(node as HTMLInputElement).checked = Boolean(v)
      } else if (k === 'disabled') {
        ;(node as HTMLButtonElement).disabled = Boolean(v)
      } else if (v === true) {
        node.setAttribute(k, '')
      } else {
        node.setAttribute(k, String(v))
      }
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child)
  }
  return node
}

function renderBoldText(text: string): DocumentFragment {
  const frag = document.createDocumentFragment()
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  for (const part of parts) {
    if (part.startsWith('**') && part.endsWith('**')) {
      frag.appendChild(el('strong', null, part.slice(2, -2)))
    } else {
      frag.appendChild(document.createTextNode(part))
    }
  }
  return frag
}

function renderHighlightedSnippet(text: string, query: string): DocumentFragment {
  const frag = document.createDocumentFragment()
  const q = query.trim()
  if (!q) {
    frag.appendChild(document.createTextNode(text))
    return frag
  }
  const lower = text.toLowerCase()
  const ql = q.toLowerCase()
  let pos = 0
  while (true) {
    const idx = lower.indexOf(ql, pos)
    if (idx === -1) {
      frag.appendChild(document.createTextNode(text.slice(pos)))
      break
    }
    if (idx > pos) frag.appendChild(document.createTextNode(text.slice(pos, idx)))
    frag.appendChild(el('mark', null, text.slice(idx, idx + q.length)))
    pos = idx + q.length
  }
  return frag
}

interface RouterPrompt {
  anchor: AnchorOption
  prompt: string
  existing: SessionRecord
}

interface ProtoState {
  mode: ArchitectureMode
  scenario: ScenarioKey
  theme: 'light' | 'dark'
  slotXray: boolean
  sidebarRail: boolean
  mobileNavOpen: boolean
  sidebarView: SidebarViewMode
  filterKind: FilterKind
  phase1ArchiveFilter: 'hide' | 'show' | 'only'
  searchQuery: string
  focusSearchAfterRender: boolean
  expandedDossiers: Record<string, boolean>
  showPastRhythms: boolean
  showArchivedGroup: boolean
  mainView: 'launcher' | 'session' | 'brief'
  activeSessionId: string | null
  highlightedBriefId: string | null
  sessions: SessionRecord[]
  drafts: DraftNote[]
  launcherText: string
  launcherAttachments: string[]
  manualAnchorId: string
  dismissedAutoAnchor: boolean
  chatDraftBySession: Record<string, string>
  briefQuickAsk: string
  draftAutoParkedNote: string
  legacyDraftMode: 'keep' | 'append' | 'replace'
  rightPaneOpen: boolean
  rightTab: 'evidence' | 'ledger'
  activeEvidence: EvidenceChip | null
  lastTriggerId: string | null
  digestTarget: { session: SessionRecord; top: number; left: number } | null
  routerModal: RouterPrompt | null
  toast: { text: string; undoId?: string } | null
}

export function mountSessionFusionPrototype(root: HTMLElement): void {
  const initialSessions = createScenarioSessions('week')
  const state: ProtoState = {
    mode: 'phase2',
    scenario: 'week',
    theme: 'light',
    slotXray: false,
    sidebarRail: false,
    mobileNavOpen: false,
    sidebarView: 'dossier',
    filterKind: 'all',
    phase1ArchiveFilter: 'hide',
    searchQuery: '',
    focusSearchAfterRender: false,
    expandedDossiers: { 'BJ-2026-1201': true, 'OPP-1102': true, 'HT-2026-047': true },
    showPastRhythms: false,
    showArchivedGroup: false,
    mainView: 'launcher',
    activeSessionId: initialSessions[0]?.id ?? null,
    highlightedBriefId: null,
    sessions: initialSessions,
    drafts: [
      {
        id: 'd-init',
        anchorId: 'OPP-1102',
        anchorLabel: '岚山港',
        anchorType: 'opportunity',
        text: '待核实：早会要问岚山港采购立项批复预计哪天下来',
        savedAt: '草稿 · 10分钟前',
      },
    ],
    launcherText: '',
    launcherAttachments: [],
    manualAnchorId: '',
    dismissedAutoAnchor: false,
    chatDraftBySession: {},
    briefQuickAsk: '',
    draftAutoParkedNote: '',
    legacyDraftMode: 'keep',
    rightPaneOpen: false,
    rightTab: 'evidence',
    activeEvidence: null,
    lastTriggerId: null,
    digestTarget: null,
    routerModal: null,
    toast: null,
  }

  let toastTimer: number | null = null
  const showToast = (text: string, undoId?: string) => {
    state.toast = { text, undoId }
    if (toastTimer !== null) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => {
      state.toast = null
      render()
    }, 5500)
    render()
  }

  const getActiveSession = () => state.sessions.find((s) => s.id === state.activeSessionId) ?? null
  const findAnchorOption = (id: string) => getAnchorOptions().find((a) => a.id === id) ?? null

  const resolveEffectiveAnchor = (): { option: AnchorOption | null; auto: boolean } => {
    if (state.manualAnchorId) return { option: findAnchorOption(state.manualAnchorId), auto: false }
    if (state.dismissedAutoAnchor) return { option: null, auto: false }
    const combined = [state.launcherText, ...state.launcherAttachments].join(' ')
    const detected = detectPasteAnchors(combined)
    return { option: detected[0] ?? null, auto: detected.length > 0 }
  }

  const switchScenario = (next: ScenarioKey) => {
    state.scenario = next
    state.sessions = createScenarioSessions(next)
    state.searchQuery = ''
    state.filterKind = 'all'
    state.showPastRhythms = false
    state.showArchivedGroup = false
    state.rightPaneOpen = false
    state.activeEvidence = null
    state.digestTarget = null
    state.routerModal = null
    state.toast = null
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer)
      toastTimer = null
    }
    state.launcherText = ''
    state.launcherAttachments = []
    state.draftAutoParkedNote = ''
    state.manualAnchorId = ''
    state.dismissedAutoAnchor = false
    state.drafts = next === 'week'
      ? [{
        id: 'd-init',
        anchorId: 'OPP-1102',
        anchorLabel: '岚山港',
        anchorType: 'opportunity',
        text: '待核实：早会要问岚山港采购立项批复预计哪天下来',
        savedAt: '草稿 · 10分钟前',
      }]
      : []
    if (next === 'drift') {
      state.mainView = 'session'
      state.activeSessionId = 's-jb-1'
      state.expandedDossiers = { 'BJ-2026-1201': true, 'OPP-1102': true, 'OPP-1105': true }
    } else if (next === 'empty') {
      state.mainView = 'launcher'
      state.activeSessionId = null
      state.expandedDossiers = {}
    } else {
      state.activeSessionId = state.sessions[0]?.id ?? null
      state.expandedDossiers = { 'BJ-2026-1201': true, 'OPP-1102': true, 'HT-2026-047': true }
      if (next === 'scale3m') state.mainView = 'launcher'
    }
    render()
  }

  const createNewSession = (
    prompt: string,
    anchor: AnchorOption | null,
    autoFocusReply = true,
    attachments: string[] = [],
  ): SessionRecord => {
    const live = getLiveLedger(state.scenario)
    const id = `s-new-${Date.now()}`
    const cleanPrompt = prompt.trim()
    const wanMatch = cleanPrompt.match(/(\d+(?:\.\d{1,2})?)\s*万/)
    const warrantyMatch = cleanPrompt.match(/质保\s*(\d+)\s*年/)
    let titleBase: string
    if (cleanPrompt.startsWith('/deals-weekly')) {
      titleBase = `周检巡检 · ${live.asOf}`
    } else if (anchor && wanMatch) {
      titleBase = `${anchor.shortLabel}：压价 ${wanMatch[1]}万${warrantyMatch ? `/质保${warrantyMatch[1]}年` : ''}核查`
    } else if (anchor) {
      titleBase = `${anchor.shortLabel}：${cleanPrompt.replace(/\n/g, ' ').slice(0, 14)}${cleanPrompt.length > 14 ? '…' : ''}`
    } else {
      titleBase = `${cleanPrompt.replace(/\n/g, ' ').slice(0, 18)}${cleanPrompt.length > 18 ? '…' : ''}`
    }
    const record: SessionRecord = {
      id,
      kind: cleanPrompt.startsWith('/deals-weekly') ? 'rhythm' : anchor?.kind ?? 'general',
      title: titleBase,
      legacyTitle: cleanPrompt.slice(0, 22) + (cleanPrompt.length > 22 ? '…' : ''),
      anchorType: anchor?.type ?? 'none',
      anchorId: anchor?.id ?? '',
      anchorLabel: anchor?.label ?? '未绑定对象',
      asOf: live.asOf,
      updatedAt: Date.now(),
      relativeTime: '刚刚',
      archived: false,
      pinned: false,
      running: false,
      digestLine1: `口径 ${live.asOf} · ${anchor ? anchor.shortLabel : '自由经营问答'}`,
      digestLine2: '刚刚发起 · 等待补充更多证据材料',
      messages: [
        {
          id: `u-${Date.now()}`,
          role: 'user',
          timeLabel: '刚刚',
          text: cleanPrompt,
          attachments: attachments.length > 0 ? [...attachments] : undefined,
        },
      ],
    }
    if (autoFocusReply) {
      const reply = buildSimulatedReply(cleanPrompt, anchor, live)
      record.messages.push(reply)
      if (reply.toolCard) {
        record.digestLine1 = `口径 ${reply.toolCard.asOf} · ${reply.toolCard.rows[0]?.value ?? ''}`
        record.digestLine2 = reply.toolCard.headline
      }
    }
    state.sessions.unshift(record)
    if (anchor?.id) state.expandedDossiers[anchor.id] = true
    state.activeSessionId = id
    state.mainView = 'session'
    state.mobileNavOpen = false
    return record
  }

  const sendFromLauncher = () => {
    const prompt = state.launcherText.trim()
    if (!prompt && state.launcherAttachments.length === 0) return
    const finalPrompt = prompt || `请结合附件「${state.launcherAttachments.join('、')}」核查关键条款与底线风险。`
    const { option } = resolveEffectiveAnchor()
    const attachments = [...state.launcherAttachments]
    state.launcherText = ''
    state.launcherAttachments = []
    state.manualAnchorId = ''
    state.dismissedAutoAnchor = false
    createNewSession(finalPrompt, option, true, attachments)
    render()
  }

  const parkLauncherDraft = () => {
    const text = state.launcherText.trim()
    if (!text) return
    const { option } = resolveEffectiveAnchor()
    state.drafts.unshift({
      id: `d-${Date.now()}`,
      anchorId: option?.id ?? '',
      anchorLabel: option?.shortLabel ?? '随记',
      anchorType: option?.type ?? 'none',
      text,
      savedAt: '刚刚保存',
    })
    state.launcherText = ''
    state.manualAnchorId = ''
    state.dismissedAutoAnchor = false
    showToast('已存入「待发便签」，随时可 1 键召回')
  }

  const triggerSmartRoute = (anchor: AnchorOption, prompt: string) => {
    // 若发起台有未发送草稿，先自动泊车进 Draft Tray，绝不静默丢失
    state.draftAutoParkedNote = ''
    if (state.launcherText.trim()) {
      const eff = resolveEffectiveAnchor().option
      const savedText = state.launcherText.trim()
      state.drafts.unshift({
        id: `d-auto-${Date.now()}`,
        anchorId: eff?.id ?? '',
        anchorLabel: eff?.shortLabel ?? '暂存',
        anchorType: eff?.type ?? 'none',
        text: savedText,
        savedAt: '自动保护',
      })
      state.draftAutoParkedNote = `已将发起台未发送草稿「${savedText.slice(0, 18)}${savedText.length > 18 ? '…' : ''}」自动保护至待发便签，可随时 1 键召回。`
      state.launcherText = ''
    }
    const candidates = state.sessions
      .filter((s) => !s.archived && s.anchorId === anchor.id && !s.running)
      .sort((a, b) => b.updatedAt - a.updatedAt)
    if (candidates.length > 0 && state.mode !== 'current') {
      state.routerModal = { anchor, prompt, existing: candidates[0] }
      render()
      return
    }
    createNewSession(prompt, anchor)
    render()
  }

  const openEvidence = (chip: EvidenceChip, triggerId?: string) => {
    state.lastTriggerId = triggerId ?? null
    state.activeEvidence = chip
    state.rightTab = 'evidence'
    state.rightPaneOpen = true
    render()
  }

  const closeRightPane = () => {
    state.rightPaneOpen = false
    render()
    if (state.lastTriggerId) {
      document.getElementById(state.lastTriggerId)?.focus()
    }
  }

  const jumpBackToBrief = (anchorId: string) => {
    state.mainView = 'brief'
    state.highlightedBriefId = anchorId
    state.mobileNavOpen = false
    render()
  }

  const renderDigestPopover = (): HTMLElement | null => {
    const dt = state.digestTarget
    if (!dt || state.mode === 'current') return null
    const live = getLiveLedger(state.scenario)
    const drifted = isSessionDrifted(dt.session, live)
    return el(
      'div',
      {
        className: 'digest-popover',
        style: { top: `${Math.min(window.innerHeight - 160, Math.max(48, dt.top))}px`, left: `${dt.left}px` },
      },
      el('div', { className: 'digest-title' }, dt.session.title),
      dt.session.anchorId ? el('div', { className: 'digest-anchor' }, `关联：${dt.session.anchorLabel}`) : null,
      el('div', { className: 'digest-line' }, dt.session.digestLine1),
      el('div', { className: 'digest-line' }, dt.session.digestLine2),
      dt.session.decisionMemo
        ? el('div', { className: 'digest-drift', style: { background: 'var(--dsw-alias-state-success-soft)', color: 'var(--dsw-alias-state-success-primary)' } }, `已拍板：${dt.session.decisionMemo}`)
        : null,
      drifted ? el('div', { className: 'digest-drift' }, `底表已更新至 ${live.asOf}，打开可按新账本续问`) : null,
      dt.session.anchorClosedLabel && !dt.session.archived
        ? el('div', { className: 'digest-line' }, `提示：该对象底表已为「${dt.session.anchorClosedLabel}」，可归档收纳`)
        : null,
    )
  }

  const showDigestFor = (s: SessionRecord, target: HTMLElement) => {
    if (state.mode === 'current' || state.sidebarRail) return
    const rect = target.getBoundingClientRect()
    state.digestTarget = { session: s, top: rect.top, left: Math.min(window.innerWidth - 296, rect.right + 8) }
    const existing = root.querySelector('.digest-popover')
    existing?.remove()
    const node = renderDigestPopover()
    if (node) root.appendChild(node)
  }
  const hideDigest = () => {
    state.digestTarget = null
    root.querySelector('.digest-popover')?.remove()
  }

  const toggleArchive = (s: SessionRecord) => {
    s.archived = !s.archived
    if (s.archived && state.activeSessionId === s.id) {
      state.mainView = 'launcher'
      state.activeSessionId = null
    }
    showToast(s.archived ? `已归档「${s.title}」` : `已恢复「${s.title}」`, s.id)
  }

  // ===== 局部构建：侧栏列表区 =====
  const buildSidebarListContent = (): HTMLElement => {
    const live = getLiveLedger(state.scenario)
    const wrap = el('div', {
      className: 'sb-list',
      id: 'sb-list-region',
      'data-slot-tag': state.mode === 'phase2' ? 'sidebar.workspaces (Phase 2)' : 'sidebar.workspaces',
      'data-slot-align': 'inside-right',
    })

    if (state.scenario === 'empty') {
      wrap.appendChild(el('div', { className: 'pain-hidden-note', style: { borderColor: 'var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-secondary)' } }, '还没有会话记录。接入生意数据后，每次核查会自动按对象归档到这里。'))
      return wrap
    }

    // 现状痛点对照模式：复现撞脸标题 + 丢失搜索/归档筛选 + 5 条截断
    if (state.mode === 'current') {
      wrap.appendChild(el('div', { className: 'pain-hidden-note' }, '⚠ 现状诊断：SHELL_CSS 隐藏了搜索框与视图菜单，归档会话永久找不到，标题全以套话开头撞脸。'))
      const visible = state.sessions.filter((s) => !s.archived)
      visible.slice(0, 5).forEach((s) => {
        wrap.appendChild(
          el(
            'div',
            {
              className: `session-row${state.activeSessionId === s.id && state.mainView === 'session' ? ' active' : ''}`,
              onClick: () => {
                state.activeSessionId = s.id
                state.mainView = 'session'
                state.mobileNavOpen = false
                render()
              },
            },
            el('span', { className: 'row-dot' }),
            el('span', { className: 'row-text' }, el('span', { className: 'row-title' }, s.legacyTitle)),
            el('span', { className: 'row-right' }, s.relativeTime),
          ),
        )
      })
      if (visible.length > 5) {
        wrap.appendChild(el('div', { style: { padding: '6px 8px', fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)' } }, `展开其余 ${visible.length - 5} 个会话`))
      }
      return wrap
    }

    const renderSessionRow = (s: SessionRecord, opts: { snippet?: string; compact?: boolean; slotTagLeading?: boolean } = {}) => {
      const drifted = isSessionDrifted(s, live)
      const isSelected = state.mainView === 'session' && state.activeSessionId === s.id
      const meta = MATTER_KIND_META[s.kind]
      const showUnreadDot = Boolean(s.unread && !s.pendingQuestion)
      const row = el(
        'div',
        {
          className: `session-row${isSelected ? ' active' : ''}${s.archived ? ' archived' : ''}`,
          'data-testid': `session-row-${s.id}`,
          'data-slot-tag': opts.slotTagLeading && state.mode === 'phase1' ? 'sidebar.session.row.leading' : null,
          tabIndex: '0',
          onMouseEnter: (e: Event) => showDigestFor(s, e.currentTarget as HTMLElement),
          onMouseLeave: hideDigest,
          onClick: () => {
            hideDigest()
            s.unread = false
            state.activeSessionId = s.id
            state.mainView = 'session'
            state.mobileNavOpen = false
            render()
          },
        },
        showUnreadDot
          ? el('span', { className: 'row-dot done', title: '有新结果未读' })
          : el('span', { className: `row-glyph ${s.kind}` }, meta.glyph),
        el(
          'span',
          { className: 'row-text' },
          el('span', { className: 'row-title' }, s.title),
          opts.snippet
            ? el('span', { className: 'row-snippet' }, renderHighlightedSnippet(opts.snippet, state.searchQuery))
            : opts.compact
              ? null
              : el('span', { className: 'row-snippet' }, `${s.asOf}${s.anchorClosedLabel ? ` · ${s.anchorClosedLabel}` : ''}`),
        ),
        el(
          'span',
          { className: 'row-right' },
          s.pendingQuestion ? el('span', { className: 'row-status-chip' }, '待拍板') : null,
          drifted ? el('span', { className: 'drift-chip', title: `底表已更新至 ${live.asOf}` }, '底表变') : null,
          s.pinned ? el('span', { className: 'row-pin-mark', title: '已置顶' }, icon('pin', 11)) : null,
          el(
            'span',
            { className: 'row-acts' },
            el(
              'button',
              {
                type: 'button',
                className: 'row-act',
                'aria-label': '查看摘要',
                title: '查看 2 秒摘要（支持点击/键盘/触屏）',
                onClick: (e: Event) => {
                  e.stopPropagation()
                  const rowEl = (e.currentTarget as HTMLElement).closest('.session-row') as HTMLElement | null
                  if (state.digestTarget?.session.id === s.id) hideDigest()
                  else if (rowEl) showDigestFor(s, rowEl)
                },
              },
              icon('info', 12),
            ),
            el(
              'button',
              {
                type: 'button',
                className: `row-act${s.pinned ? ' pinned' : ''}`,
                'aria-label': s.pinned ? '取消置顶' : '置顶会话',
                title: s.pinned ? '取消置顶' : '置顶会话',
                onClick: (e: Event) => {
                  e.stopPropagation()
                  s.pinned = !s.pinned
                  render()
                },
              },
              icon('pin', 12),
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'row-act',
                'data-testid': `archive-btn-${s.id}`,
                title: s.archived ? '恢复会话' : '归档会话',
                onClick: (e: Event) => {
                  e.stopPropagation()
                  hideDigest()
                  toggleArchive(s)
                },
              },
              icon(s.archived ? 'restore' : 'archive', 12),
            ),
          ),
          !s.pendingQuestion && !drifted ? el('span', { style: { fontSize: '10.5px' } }, s.relativeTime) : null,
        ),
      )
      return row
    }

    // 搜索态（Phase 1 & Phase 2 共用真实全文检索）
    const q = state.searchQuery.trim()
    if (q !== '') {
      const includeArch = state.mode === 'phase1' ? state.phase1ArchiveFilter !== 'hide' : true
      const onlyArch = state.mode === 'phase1' ? state.phase1ArchiveFilter === 'only' : state.filterKind === 'archived'
      const hits = searchSessionsFullText(state.sessions, q, includeArch, onlyArch)
      wrap.appendChild(el('div', { className: 'sb-group-head' }, `全文检索「${q}」· ${hits.length} 条命中`))
      if (hits.length === 0) {
        wrap.appendChild(el('div', { style: { padding: '12px 8px', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, '未命中匹配标题或正文片段。'))
      } else {
        hits.forEach((h) => wrap.appendChild(renderSessionRow(h.session, { snippet: h.snippet || (h.session.archived ? '已归档 · 点击恢复或查看' : '') })))
      }
      return wrap
    }

    // Phase 1 模式：保留原生单列表 + 官方行增强
    if (state.mode === 'phase1') {
      const pool = state.sessions
        .filter((s) => (state.phase1ArchiveFilter === 'only' ? s.archived : state.phase1ArchiveFilter === 'hide' ? !s.archived : true))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
      wrap.appendChild(el('div', { className: 'sb-group-head' }, `单列表（原生增强）· ${pool.length} 条`))
      if (pool.length === 0) {
        wrap.appendChild(el('div', { style: { padding: '12px 8px', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, '当前筛选下无会话。'))
      } else {
        pool.forEach((s, idx) => wrap.appendChild(renderSessionRow(s, { slotTagLeading: idx === 2 })))
      }
      return wrap
    }

    // Phase 2 · 筛选胶囊为「已归档」
    if (state.filterKind === 'archived') {
      const archived = state.sessions.filter((s) => s.archived).sort((a, b) => b.updatedAt - a.updatedAt)
      wrap.appendChild(el('div', { className: 'sb-group-head' }, `已归档 · ${archived.length} 条`))
      if (archived.length === 0) {
        wrap.appendChild(el('div', { style: { padding: '12px 8px', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, '暂无已归档会话。'))
      } else {
        archived.forEach((s) => wrap.appendChild(renderSessionRow(s)))
      }
      return wrap
    }

    // Phase 2 · 筛选胶囊为「待处理」
    if (state.filterKind === 'attention') {
      const att = state.sessions
        .filter((s) => !s.archived && (s.pendingQuestion || s.unread || s.running))
        .sort((a, b) => Number(b.pendingQuestion ?? false) - Number(a.pendingQuestion ?? false) || b.updatedAt - a.updatedAt)
      wrap.appendChild(el('div', { className: 'sb-group-head' }, `待你处理 · ${att.length} 条`))
      if (att.length === 0) {
        wrap.appendChild(el('div', { style: { padding: '12px 8px', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, '当前没有待拍板或未读会话。'))
      } else {
        att.forEach((s) => wrap.appendChild(renderSessionRow(s)))
      }
      return wrap
    }

    // Phase 2 · 时间线视角
    if (state.sidebarView === 'timeline') {
      const pool = state.sessions
        .filter((s) => !s.archived && (state.filterKind === 'all' || s.kind === state.filterKind))
        .sort((a, b) => Number(b.pendingQuestion ?? false) - Number(a.pendingQuestion ?? false) || Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
      wrap.appendChild(el('div', { className: 'sb-group-head' }, `时间线 · ${pool.length} 条`))
      pool.forEach((s) => wrap.appendChild(renderSessionRow(s)))
      return wrap
    }

    // Phase 2 默认：按事聚合（Matter Dossiers，零重复行）
    const activePool = state.sessions.filter(
      (s) => !s.archived && (state.filterKind === 'all' || s.kind === state.filterKind),
    )

    // 活议题卷宗（按对象自动聚拢，有待拍板/未读的卷宗自动排前并在头标上显示状态）
    const dossierMap = new Map<string, SessionRecord[]>()
    const rhythms: SessionRecord[] = []
    const generals: SessionRecord[] = []
    for (const s of activePool) {
      if (s.kind === 'rhythm') rhythms.push(s)
      else if (s.anchorId && s.anchorType !== 'none') {
        const list = dossierMap.get(s.anchorId) ?? []
        list.push(s)
        dossierMap.set(s.anchorId, list)
      } else {
        generals.push(s)
      }
    }

    if (dossierMap.size > 0) {
      wrap.appendChild(el('div', { className: 'sb-group-head' }, `正在跟进的单子 · ${dossierMap.size}`))
      const sortedGroups = [...dossierMap.entries()].sort((a, b) => {
        const aClosed = a[1].every((x) => Boolean(x.anchorClosedLabel))
        const bClosed = b[1].every((x) => Boolean(x.anchorClosedLabel))
        if (aClosed !== bClosed) return Number(aClosed) - Number(bClosed)
        const aAtt = a[1].some((x) => x.pendingQuestion || x.unread || x.running)
        const bAtt = b[1].some((x) => x.pendingQuestion || x.unread || x.running)
        if (aAtt !== bAtt) return Number(bAtt) - Number(aAtt)
        const aPin = a[1].some((x) => x.pinned)
        const bPin = b[1].some((x) => x.pinned)
        if (aPin !== bPin) return Number(bPin) - Number(aPin)
        return Math.max(...b[1].map((x) => x.updatedAt)) - Math.max(...a[1].map((x) => x.updatedAt))
      })
      for (const [anchorId, list] of sortedGroups) {
        const sortedList = [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
        const rep = sortedList[0]
        const expanded = state.expandedDossiers[anchorId] ?? false
        const closedLabel = sortedList.every((x) => Boolean(x.anchorClosedLabel)) ? rep.anchorClosedLabel : undefined
        const hasPending = sortedList.some((x) => x.pendingQuestion)
        const hasUnread = sortedList.some((x) => x.unread)
        const hasDrift = sortedList.some((x) => isSessionDrifted(x, live))
        const meta = MATTER_KIND_META[rep.kind]
        const anchorOpt = findAnchorOption(anchorId)
        wrap.appendChild(
          el(
            'div',
            { className: 'dossier-card' },
            el(
              'button',
              {
                type: 'button',
                className: 'dossier-head',
                onClick: () => {
                  state.expandedDossiers[anchorId] = !expanded
                  render()
                },
              },
              icon(expanded ? 'chevronDown' : 'chevronRight', 13),
              el('span', { className: `row-glyph ${rep.kind}` }, meta.glyph),
              el('span', { className: 'dossier-title' }, rep.anchorLabel.replace(/（[^）]+）/, '')),
              el(
                'span',
                { className: 'sb-dossier-badges' },
                hasPending ? el('span', { className: 'row-status-chip' }, '待拍板') : hasUnread ? el('span', { className: 'row-status-chip unread' }, '未读') : null,
                hasDrift && !hasPending ? el('span', { className: 'drift-chip', title: `底表已更新至 ${live.asOf}` }, '底表变') : null,
                el('span', { className: 'dossier-meta' }, `${sortedList.length}`),
              ),
              anchorOpt
                ? el(
                  'span',
                  {
                    className: 'dossier-add',
                    title: `针对 ${anchorOpt.shortLabel} 新开议题`,
                    onClick: (e: Event) => {
                      e.stopPropagation()
                      state.mainView = 'launcher'
                      state.manualAnchorId = anchorOpt.id
                      state.dismissedAutoAnchor = true
                      render()
                    },
                  },
                  '+',
                )
                : null,
            ),
            closedLabel
              ? el(
                'div',
                { className: 'closed-hint' },
                el('span', null, `${closedLabel} · 建议归档`),
                el(
                  'button',
                  {
                    type: 'button',
                    onClick: () => {
                      sortedList.forEach((item) => { item.archived = true })
                      if (sortedList.some((item) => item.id === state.activeSessionId)) {
                        state.mainView = 'launcher'
                        state.activeSessionId = null
                      }
                      showToast(`已归档「${rep.anchorLabel.replace(/（[^）]+）/, '')}」卷宗 ${sortedList.length} 条`)
                    },
                  },
                  '一键归档',
                ),
              )
              : null,
            expanded ? el('div', { className: 'dossier-body' }, ...sortedList.map((s) => renderSessionRow(s, { compact: true }))) : null,
          ),
        )
      }
    }

    // 3. 周检节奏（往期自动退潮折叠）
    if (rhythms.length > 0) {
      const currentWeek = rhythms.filter((s) => !s.isPastRhythm)
      const pastWeeks = rhythms.filter((s) => s.isPastRhythm)
      wrap.appendChild(
        el(
          'div',
          { className: 'sb-group-head' },
          `周检节奏 · 本周 ${currentWeek.length}`,
          pastWeeks.length > 0
            ? el(
              'button',
              {
                type: 'button',
                onClick: () => {
                  state.showPastRhythms = !state.showPastRhythms
                  render()
                },
              },
              state.showPastRhythms ? '收起往期' : `往期 ${pastWeeks.length} 期`,
            )
            : null,
        ),
      )
      currentWeek.forEach((s) => wrap.appendChild(renderSessionRow(s, { compact: true })))
      if (state.showPastRhythms) {
        pastWeeks.forEach((s) => wrap.appendChild(renderSessionRow(s, { compact: true })))
      }
    }

    // 4. 随口问
    if (generals.length > 0) {
      wrap.appendChild(el('div', { className: 'sb-group-head' }, `自由问答 · ${generals.length}`))
      generals.forEach((s) => wrap.appendChild(renderSessionRow(s, { compact: true })))
    }

    // 5. 底部轻量已归档计数入口
    const archivedCount = state.sessions.filter((s) => s.archived).length
    if (archivedCount > 0 && state.filterKind === 'all') {
      wrap.appendChild(
        el(
          'div',
          { className: 'sb-group-head', style: { marginTop: '8px' } },
          `已办结归档 · ${archivedCount} 条`,
          el(
            'button',
            {
              type: 'button',
              onClick: () => {
                state.filterKind = 'archived'
                render()
              },
            },
            '查看',
          ),
        ),
      )
    }

    return wrap
  }

  // ===== 左侧栏 =====
  const buildSidebar = (): HTMLElement => {
    const rail = state.sidebarRail
    const attentionCount = state.sessions.filter((s) => !s.archived && (s.pendingQuestion || s.unread || s.running)).length
    const urgentCount = state.scenario === 'empty' ? 0 : attentionCount
    const sb = el('aside', {
      className: `sidebar${rail ? ' rail' : ''}${state.mobileNavOpen ? ' mobile-open' : ''}`,
    })

    // 顶栏：品牌 + 折叠
    sb.appendChild(
      el(
        'div',
        { className: 'sb-top' },
        !rail
          ? el(
            'button',
            {
              type: 'button',
              className: 'sb-brand',
              title: state.mode === 'current' ? '现状：DSH 默认把品牌点击硬编码为新建会话' : '回到本周三问',
              onClick: () => {
                if (state.mode === 'current') {
                  state.mainView = 'launcher'
                } else {
                  state.mainView = 'brief'
                }
                state.mobileNavOpen = false
                render()
              },
            },
            el('span', { className: 'sb-brand-icon' }, icon('book', 15)),
            el('span', null, '生意管家'),
          )
          : null,
        el(
          'button',
          {
            type: 'button',
            className: 'icon-btn',
            'data-testid': 'sidebar-collapse-btn',
            'aria-label': rail ? '展开侧栏' : '收起侧栏',
            onClick: () => {
              state.sidebarRail = !state.sidebarRail
              hideDigest()
              render()
            },
          },
          icon('sidebar', 16),
        ),
      ),
    )

    // 主入口：新会话 + 本周三问
    sb.appendChild(
      el(
        'div',
        { className: 'sb-primary-actions' },
        el(
          'button',
          {
            type: 'button',
            className: `sb-new-btn${state.mainView === 'launcher' ? ' active' : ''}`,
            'data-testid': 'new-session-btn',
            'data-slot-tag': 'sidebar.session.action',
            title: state.mode === 'current' ? '新会话（现状：掉回编程助手）' : '新问管家（活议题发起台）',
            onClick: () => {
              state.mainView = 'launcher'
              state.mobileNavOpen = false
              render()
            },
          },
          icon('plus', 15),
          !rail ? el('span', null, state.mode === 'current' ? '新会话' : '新问管家') : null,
          !rail && state.mode !== 'current' ? el('span', { className: 'sb-shortcut' }, '⌘K') : null,
        ),
        el(
          'button',
          {
            type: 'button',
            className: `sb-panel-btn${state.mainView === 'brief' ? ' active' : ''}`,
            'data-testid': 'nav-brief-btn',
            onClick: () => {
              state.mainView = 'brief'
              state.mobileNavOpen = false
              render()
            },
          },
          icon('home', 15),
          !rail ? el('span', null, '本周三问') : null,
          urgentCount > 0 && state.mode !== 'current'
            ? el('span', { className: 'sb-badge-count', 'data-slot-tag': 'sidebar.panellist.trailing', 'data-slot-align': 'right' }, String(urgentCount))
            : null,
        ),
        // 窄栏专属搜索按钮：展开宽栏并立即聚焦输入框（解决死按钮缺陷）
        rail
          ? el(
            'button',
            {
              type: 'button',
              className: 'sb-panel-btn',
              'data-testid': 'rail-search-btn',
              'aria-label': '搜索会话',
              onClick: () => {
                state.sidebarRail = false
                if (state.mode !== 'current') state.focusSearchAfterRender = true
                render()
              },
            },
            icon('search', 16),
          )
          : null,
      ),
    )

    // 宽栏搜索 + 筛选（仅 Phase 1 / Phase 2；现状模式复现被 CSS 隐藏）
    if (!rail && state.mode !== 'current' && state.scenario !== 'empty') {
      const searchInput = el('input', {
        type: 'text',
        className: 'sb-search-input',
        id: 'sb-search-input',
        'data-testid': 'sb-search-input',
        placeholder: '搜客户、商机或正文关键词…',
        value: state.searchQuery,
      }) as HTMLInputElement
      searchInput.addEventListener('input', () => {
        state.searchQuery = searchInput.value
        const old = root.querySelector('#sb-list-region')
        if (old) old.replaceWith(buildSidebarListContent())
      })

      const box = el(
        'div',
        { className: 'sb-search-box' },
        el(
          'div',
          { className: 'sb-search-input-wrap' },
          el('span', { className: 'sb-search-icon' }, icon('search', 13)),
          searchInput,
          state.searchQuery
            ? el(
              'button',
              {
                type: 'button',
                className: 'sb-search-clear',
                'aria-label': '清除搜索',
                onClick: () => {
                  state.searchQuery = ''
                  state.focusSearchAfterRender = true
                  render()
                },
              },
              '×',
            )
            : null,
        ),
      )

      if (state.mode === 'phase2') {
        box.appendChild(
          el(
            'div',
            { className: 'sb-controls-row' },
            el(
              'div',
              { className: 'sb-seg' },
              el(
                'button',
                {
                  type: 'button',
                  className: state.sidebarView === 'dossier' ? 'active' : '',
                  onClick: () => {
                    state.sidebarView = 'dossier'
                    render()
                  },
                },
                '按事聚合',
              ),
              el(
                'button',
                {
                  type: 'button',
                  className: state.sidebarView === 'timeline' ? 'active' : '',
                  onClick: () => {
                    state.sidebarView = 'timeline'
                    render()
                  },
                },
                '时间线',
              ),
            ),
            el('span', { style: { fontSize: '10.5px', color: 'var(--dsw-alias-label-secondary)' } }, `共 ${state.sessions.length} 条`),
          ),
        )
        const pills: [FilterKind, string][] = [
          ['all', '全部'],
          ['attention', `待处理${attentionCount > 0 ? ` (${attentionCount})` : ''}`],
          ['quote', '报价'],
          ['deal', '商机'],
          ['rhythm', '周检'],
          ['archived', '已归档'],
        ]
        box.appendChild(
          el(
            'div',
            { className: 'sb-filter-pills' },
            ...pills.map(([k, label]) =>
              el(
                'button',
                {
                  type: 'button',
                  className: `sb-pill${state.filterKind === k ? ' active' : ''}`,
                  'data-testid': `filter-${k}`,
                  onClick: () => {
                    state.filterKind = k
                    render()
                  },
                },
                label,
              ),
            ),
          ),
        )
      } else {
        const sel = el(
          'select',
          {
            className: 'anchor-select',
            style: { maxWidth: '100%', width: '100%' },
            value: state.phase1ArchiveFilter,
            onChange: (e: Event) => {
              state.phase1ArchiveFilter = (e.target as HTMLSelectElement).value as 'hide' | 'show' | 'only'
              render()
            },
          },
          el('option', { value: 'hide' }, '视图筛选：隐藏已归档（原生已恢复）'),
          el('option', { value: 'show' }, '视图筛选：显示全部含已归档'),
          el('option', { value: 'only' }, '视图筛选：仅看已归档'),
        )
        box.appendChild(sel)
      }
      sb.appendChild(box)
    }

    if (!rail) {
      sb.appendChild(buildSidebarListContent())
    } else {
      sb.appendChild(el('div', { style: { flex: '1 1 auto' } }))
    }

    sb.appendChild(
      el(
        'div',
        { className: 'sb-foot' },
        !rail ? el('span', null, state.scenario === 'empty' ? '未接账本' : `只读 · 账本 ${getLiveLedger(state.scenario).asOf}`) : null,
        el('span', { title: '离线研究原型' }, '演示'),
      ),
    )
    return sb
  }

  // ===== 主列视图：工具卡片 =====
  const buildToolCard = (card: ToolCardPayload): HTMLElement => {
    return el(
      'div',
      { className: 'tv-card', 'data-slot-tag': 'tool.call.toolview' },
      el(
        'div',
        { className: 'tv-head' },
        el('strong', null, card.title),
        el('span', { className: `chip-tag ${card.confidence === '已证实' ? 'success' : 'warn'}` }, card.confidence),
        el('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontSize: '11.5px', marginLeft: 'auto' } }, `口径 ${card.asOf}`),
      ),
      el('div', { className: 'tv-headline' }, card.headline),
      card.compareRows && card.compareRows.length > 0
        ? el(
          'div',
          { className: 'delta-strip', 'data-testid': 'delta-strip' },
          ...card.compareRows.map((cr) =>
            el(
              'div',
              { className: 'delta-cell' },
              el('div', { className: 'delta-label' }, cr.label),
              el('div', { className: 'delta-vals' }, cr.before, ' → ', el('strong', null, cr.after)),
              el('div', { className: `delta-badge ${cr.tone ?? ''}` }, cr.delta),
            ),
          ),
        )
        : null,
      el(
        'div',
        { className: 'tv-grid' },
        ...card.rows.map((r) =>
          el(
            'div',
            { className: 'tv-cell' },
            el('div', { className: 'tv-cell-label' }, r.label),
            el('div', { className: `tv-cell-val tabular ${r.tone ?? ''}` }, r.value),
          ),
        ),
      ),
      card.chips.length > 0
        ? el(
          'div',
          { className: 'ev-row' },
          ...card.chips.map((chip, idx) => {
            const tid = `ev-btn-${card.toolName}-${chip.evidenceId}-${idx}`
            return el(
              'button',
              {
                type: 'button',
                id: tid,
                className: 'ev-chip',
                'data-testid': `evidence-chip-${idx}`,
                onClick: () => openEvidence(chip, tid),
              },
              icon('doc', 12),
              `${chip.file}${chip.locator ? ` · ${chip.locator}` : ''}`,
            )
          }),
        )
        : null,
    )
  }

  // ===== 主列视图 1：活议题发起台 / 现状穿帮 Hero =====
  const buildLauncherView = (): HTMLElement => {
    const live = getLiveLedger(state.scenario)
    const scroll = el('div', { className: 'main-scroll' })

    if (state.mode === 'current') {
      scroll.appendChild(
        el(
          'div',
          { className: 'legacy-hero' },
          el('div', { className: 'legacy-whale' }, '🐋'),
          el('h1', { className: 'launcher-title' }, '探索未至之境 ', el('span', { className: 'chip-tag' }, '预览版')),
          el(
            'div',
            { className: 'legacy-row' },
            el('span', { className: 'legacy-chip bad' }, '📁 default-workspace（默认空目录）'),
            el('span', { className: 'legacy-chip bad' }, '⚙ Standard（编程助手）'),
          ),
          el(
            'div',
            { className: 'composer-card', style: { width: '100%' } },
            el('textarea', { className: 'composer-textarea', placeholder: '描述你想要构建的内容, / 调用指令, @ 文件或对话', disabled: true }),
          ),
          el(
            'div',
            { className: 'diag-list' },
            el('strong', null, '现状诊断：为什么这里一秒穿帮？（7 处根因摘要）'),
            el('div', null, '1. 侧栏「新会话」调用无参 startSession()，掉回 standard 编程预设 + default-workspace。'),
            el('div', null, '2. SHELL_CSS 隐藏了整个搜索框与归档菜单，归档即永久黑洞，窄栏搜索成死按钮。'),
            el('div', null, '3. 唯一空白草稿槽复用，迫使系统在「周报节奏」子页暴露 keep/append/replace 下拉框。'),
            el('div', null, '4. 标题以「请用「生意管家」只读…」开头严重撞脸，且全文检索默认关闭。'),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary',
                style: { justifySelf: 'start', marginTop: '4px' },
                onClick: () => {
                  state.mode = 'phase2'
                  render()
                },
              },
              '切回 Phase 2 活议题发起台对比 →',
            ),
          ),
        ),
      )
      return scroll
    }

    if (state.scenario === 'empty') {
      scroll.appendChild(
        el(
          'div',
          { className: 'empty-box' },
          el('div', { style: { display: 'grid', placeItems: 'center' } }, el('span', { className: 'launcher-mark' }, icon('book', 18))),
          el('h2', null, '首次接入生意管家'),
          el('p', null, '当前未检测到业务表格，零演示数据残留。接入公司本地「生意管家/」文件夹后，三问脉搏与活议题起手式会自动点亮。'),
          el(
            'ol',
            { className: 'empty-steps' },
            el('li', null, '放入销售机会台账与回款计划（CSV 或受限 .xlsx）'),
            el('li', null, '放入报价单与历史参考（或沟通纪要至 原始资料/）'),
            el('li', null, '返回此页直接提问，或先看「本周三问」自动体检结果'),
          ),
          el(
            'div',
            null,
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary',
                onClick: () => switchScenario('week'),
              },
              '载入本周真实演示账本体验',
            ),
          ),
        ),
      )
      return scroll
    }

    const wrap = el('div', { className: 'launcher-wrap' })

    // 品牌 + 标题 + 一行活脉搏
    wrap.appendChild(
      el(
        'div',
        { className: 'launcher-head' },
        el(
          'div',
          { className: 'launcher-title-row' },
          el('span', { className: 'launcher-mark', 'data-slot-tag': 'conversation.hero.brand.mark' }, icon('book', 18)),
          el('h1', { className: 'launcher-title' }, '今天想核哪件事？'),
        ),
        el(
          'div',
          { className: 'pulse-strip', 'data-slot-tag': 'conversation.input.dock' },
          el('span', null, `${live.quarter} 缺口 `, el('strong', { className: 'tabular bad' }, live.gapLabel)),
          el('span', null, '·'),
          el('span', null, '危险商机 ', el('strong', { className: 'tabular bad' }, `${live.dangerCount} 单`)),
          el('span', null, '·'),
          el('span', null, '破底线报价 ', el('strong', { className: 'tabular bad' }, `${live.quoteBreachCount} 笔`)),
          el('span', null, '·'),
          el(
            'button',
            {
              type: 'button',
              className: 'pulse-link',
              onClick: () => {
                state.mainView = 'brief'
                render()
              },
            },
            '看本周三问 →',
          ),
        ),
      ),
    )

    // Paste-to-Anchor 实时检测 + BigInt Pre-Flight 试算预览容器（局部刷新不丢焦点）
    const detectedSlot = el('div', { id: 'detected-anchor-region' })
    const refreshDetectedSlot = () => {
      detectedSlot.replaceChildren()
      const { option, auto } = resolveEffectiveAnchor()
      if (!option) return
      detectedSlot.appendChild(
        el(
          'div',
          { className: 'detected-row', 'data-testid': 'detected-anchor-chip' },
          icon('spark', 13),
          el('strong', null, auto ? '粘贴已自动关联账本：' : '已锚定对象：'),
          el('span', null, `${option.label}（${option.meta}）`),
          el(
            'button',
            {
              type: 'button',
              onClick: () => {
                if (auto) state.dismissedAutoAnchor = true
                else state.manualAnchorId = ''
                refreshDetectedSlot()
              },
            },
            '取消关联 ×',
          ),
        ),
      )
      if (option.type === 'quote') {
        const preview = previewPastedQuote(state.launcherText, live)
        if (preview) {
          const simTone = preview.simVerdict === '不能接' ? 'bad' : preview.simVerdict === '有条件接' ? 'warn' : 'good'
          const stressTone = preview.stressVerdict === '不能接' ? 'bad' : preview.stressVerdict === '有条件接' ? 'warn' : 'good'
          detectedSlot.appendChild(
            el(
              'div',
              { className: 'preflight-pill tabular', 'data-testid': 'preflight-preview' },
              el('span', { className: 'chip-tag brand' }, '即时试算'),
              el('span', null, '原 ', el('strong', { className: 'bad' }, `${preview.baseMargin}(${preview.baseVerdict})`)),
              el('span', null, '→'),
              el('span', null, `${preview.simAmountLabel}/${preview.simWarrantyYears}年/${preview.simFundingDays}天：`, el('strong', { className: simTone }, `${preview.simMargin}(${preview.simVerdict})`)),
              preview.stressLow
                ? el('span', { className: stressTone }, `· ⚠ 历史1,600人天 ${preview.stressMargin}(${preview.stressVerdict})`)
                : null,
            ),
          )
        }
      }
    }
    refreshDetectedSlot()

    const attachSlot = el('div', { className: 'attach-row', id: 'launcher-attach-region' })
    const refreshAttachSlot = () => {
      attachSlot.replaceChildren()
      state.launcherAttachments.forEach((name) => {
        attachSlot.appendChild(
          el(
            'span',
            { className: 'attach-chip', 'data-testid': 'launcher-attach-chip' },
            icon('paperclip', 12),
            el('span', null, name),
            el(
              'button',
              {
                type: 'button',
                'aria-label': `移除附件 ${name}`,
                onClick: () => {
                  state.launcherAttachments = state.launcherAttachments.filter((x) => x !== name)
                  refreshAttachSlot()
                  refreshDetectedSlot()
                },
              },
              '×',
            ),
          ),
        )
      })
    }
    refreshAttachSlot()

    const ta = el('textarea', {
      className: 'composer-textarea',
      id: 'launcher-textarea',
      'data-testid': 'launcher-textarea',
      'data-slot-tag': 'conversation.input.placeholder',
      placeholder: '问钱够不够、某单卡在哪，或直接粘贴客户压价微信 / 会议纪要（自动识别商机与报价）…',
      value: state.launcherText,
    }) as HTMLTextAreaElement
    ta.addEventListener('input', () => {
      state.launcherText = ta.value
      if (state.dismissedAutoAnchor && !state.manualAnchorId && detectPasteAnchors(ta.value).length === 0) {
        state.dismissedAutoAnchor = false
      }
      refreshDetectedSlot()
    })
    ta.addEventListener('keydown', (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        sendFromLauncher()
      }
    })

    const anchorSelect = el(
      'select',
      {
        className: 'anchor-select',
        value: state.manualAnchorId,
        onChange: (e: Event) => {
          state.manualAnchorId = (e.target as HTMLSelectElement).value
          state.dismissedAutoAnchor = false
          refreshDetectedSlot()
        },
      },
      el('option', { value: '' }, '自动识别 / 绑定对象（可选）'),
      ...getAnchorOptions().map((opt) => el('option', { value: opt.id }, `${opt.shortLabel} · ${opt.id}`)),
    )

    const attachedDraftTray = state.drafts.length > 0
      ? el(
        'div',
        { className: 'draft-tray-attached', 'data-testid': 'draft-tray' },
        el('span', { style: { fontWeight: '600', color: 'var(--dsw-alias-label-secondary)' } }, `待发便签 (${state.drafts.length})`),
        el(
          'div',
          { className: 'draft-tray-items' },
          ...state.drafts.map((d) =>
            el(
              'span',
              { className: 'draft-note-chip' },
              el('span', null, `${d.anchorLabel}：${d.text.slice(0, 18)}${d.text.length > 18 ? '…' : ''}`),
              el(
                'button',
                {
                  type: 'button',
                  onClick: () => {
                    state.launcherText = d.text
                    state.manualAnchorId = d.anchorId
                    state.dismissedAutoAnchor = true
                    state.drafts = state.drafts.filter((x) => x.id !== d.id)
                    render()
                  },
                },
                '召回',
              ),
              el(
                'button',
                {
                  type: 'button',
                  className: 'x',
                  title: '丢弃',
                  onClick: () => {
                    state.drafts = state.drafts.filter((x) => x.id !== d.id)
                    render()
                  },
                },
                '×',
              ),
            ),
          ),
        ),
      )
      : null

    wrap.appendChild(
      el(
        'div',
        { className: 'composer-card' },
        detectedSlot,
        ta,
        attachSlot,
        el(
          'div',
          { className: 'composer-tools' },
          el(
            'div',
            { className: 'composer-tools-left' },
            anchorSelect,
            el(
              'button',
              {
                type: 'button',
                className: 'composer-hint-btn',
                'data-testid': 'sample-paste-btn',
                onClick: () => {
                  state.launcherText = SAMPLE_PASTE_TEXT
                  state.manualAnchorId = ''
                  state.dismissedAutoAnchor = false
                  ta.value = SAMPLE_PASTE_TEXT
                  refreshDetectedSlot()
                  ta.focus()
                },
              },
              '试贴一段压价微信',
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'composer-hint-btn',
                'data-testid': 'sample-attach-btn',
                onClick: () => {
                  if (state.launcherAttachments.includes(SAMPLE_ATTACHMENT_NAME)) {
                    state.launcherAttachments = state.launcherAttachments.filter((x) => x !== SAMPLE_ATTACHMENT_NAME)
                  } else {
                    state.launcherAttachments.push(SAMPLE_ATTACHMENT_NAME)
                    state.dismissedAutoAnchor = false
                  }
                  refreshAttachSlot()
                  refreshDetectedSlot()
                },
              },
              '📎 附纪要',
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'composer-hint-btn',
                onClick: () => {
                  state.launcherText = '/deals-weekly 请按周一晨检口径执行本周只读巡检，先调用 deals_scan。'
                  ta.value = state.launcherText
                  refreshDetectedSlot()
                  ta.focus()
                },
              },
              '/deals-weekly 周检',
            ),
          ),
          el(
            'div',
            { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost',
                onClick: parkLauncherDraft,
              },
              '暂存便签',
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary',
                'data-testid': 'launcher-send-btn',
                onClick: sendFromLauncher,
              },
              icon('send', 13),
              '开始核查',
            ),
          ),
        ),
        attachedDraftTray,
      ),
    )

    // 3 枚活急事筹码
    const starters: { anchorId: string; eyebrow: string; title: string; sub: string; prompt: string; tone: string }[] = [
      {
        anchorId: 'BJ-2026-1201',
        eyebrow: '报价破底线 · 8.86%',
        title: '江北机场压价到 880 万怎么谈条件？',
        sub: '底线价 ¥913.52 万 · 质保 3 年踩红线',
        prompt: '江北机场（BJ-2026-1201）报价 880 万、质保 3 年、垫资 180 天，帮我拆谈判优先级与底线条款。',
        tone: 'danger',
      },
      {
        anchorId: 'OPP-1102',
        eyebrow: '头号缺口候选 · 4 红灯',
        title: '岚山港 900 万早会先追销售哪两件事？',
        sub: '停滞 + 等内部立项 · 影响 Q4 缺口',
        prompt: '岚山港设备数字孪生（OPP-1102）已亮 4 项红灯，列出早会最该核实的问题与原文依据。',
        tone: 'danger',
      },
      {
        anchorId: 'HT-2026-047',
        eyebrow: '回款逾期 · 3 天',
        title: '宁海化工逾期 ¥750,000 怎么跟进？',
        sub: '应回 175 万 / 已回 100 万 · 核对凭证',
        prompt: '宁海化工合同 HT-2026-047 逾期 75 万，请汇总回款凭证与内部跟进清单。',
        tone: 'warn',
      },
    ]

    wrap.appendChild(
      el(
        'div',
        { className: 'starter-grid' },
        ...starters.map((st) =>
          el(
            'button',
            {
              type: 'button',
              className: 'starter-card',
              onClick: () => {
                const opt = findAnchorOption(st.anchorId)
                if (opt) triggerSmartRoute(opt, st.prompt)
              },
            },
            el('div', { className: 'starter-top' }, el('span', { className: `chip-tag ${st.tone}` }, st.eyebrow), icon('arrowUpRight', 13)),
            el('div', { className: 'starter-title' }, st.title),
            el('div', { className: 'starter-sub' }, st.sub),
          ),
        ),
      ),
    )

    wrap.appendChild(
      el(
        'div',
        { className: 'composer-dock-note', 'data-slot-tag': 'conversation.composer.dock' },
        `当前账本：${live.asOf}（演示数据 · 受信任目录 deals-workspace/生意管家） · 只读不写回 CRM/财务/邮箱`,
      ),
    )

    scroll.appendChild(wrap)
    return scroll
  }

  // ===== 主列视图 2：活议题会话 =====
  const buildSessionView = (session: SessionRecord): { scroll: HTMLElement; dock: HTMLElement } => {
    const live = getLiveLedger(state.scenario)
    const drifted = isSessionDrifted(session, live)
    const scroll = el('div', { className: 'main-scroll' })
    const wrap = el('div', { className: 'chat-wrap' })

    if (session.anchorClosedLabel && !session.archived) {
      wrap.appendChild(
        el(
          'div',
          { className: 'drift-banner', style: { background: 'var(--dsw-alias-bg-layer-1)', borderColor: 'var(--dsw-alias-border-l2)' } },
          el('span', null, `底表显示该对象已为「${session.anchorClosedLabel}」，历史结论已冻结保留。`),
          el(
            'button',
            {
              type: 'button',
              className: 'btn',
              onClick: () => toggleArchive(session),
            },
            '归档收纳',
          ),
        ),
      )
    }

    for (const msg of session.messages) {
      if (msg.role === 'user') {
        wrap.appendChild(
          el(
            'div',
            { className: 'msg-user' },
            el('div', null, msg.text),
            msg.attachments && msg.attachments.length > 0
              ? el(
                'div',
                { className: 'msg-attach-row', 'data-testid': 'msg-attach-row' },
                ...msg.attachments.map((att) =>
                  el('span', { className: 'msg-attach-chip' }, icon('paperclip', 11), att),
                ),
              )
              : null,
          ),
        )
      } else {
        wrap.appendChild(
          el(
            'div',
            { className: 'msg-assistant' },
            el('div', { className: 'msg-meta' }, el('strong', null, '生意管家'), el('span', null, msg.timeLabel), el('span', null, `· 口径 ${msg.toolCard?.asOf ?? session.asOf}`)),
            msg.toolCard ? buildToolCard(msg.toolCard) : null,
            el('div', { className: 'msg-body' }, renderBoldText(msg.text)),
            msg.note ? el('div', { className: 'msg-note' }, msg.note) : null,
          ),
        )
      }
    }

    if (session.pendingAsk && state.mode !== 'current') {
      const ask = session.pendingAsk
      wrap.appendChild(
        el(
          'div',
          { className: 'ask-card', 'data-testid': 'ask-question-card' },
          el('div', { className: 'ask-card-head' }, el('span', { className: 'row-status-chip' }, '待拍板'), el('span', null, ask.question)),
          el(
            'div',
            { className: 'ask-opt-grid' },
            ...ask.options.map((opt) =>
              el(
                'button',
                {
                  type: 'button',
                  className: 'ask-opt',
                  'data-testid': `ask-opt-${opt.id}`,
                  onClick: () => {
                    session.messages.push({ id: `u-ask-${Date.now()}`, role: 'user', timeLabel: '刚刚', text: `拍板决定：${opt.label}` })
                    session.messages.push({ id: `a-ask-${Date.now()}`, role: 'assistant', timeLabel: '刚刚', text: opt.reply })
                    session.pendingQuestion = false
                    session.pendingAsk = undefined
                    session.decisionMemo = opt.label
                    session.digestLine2 = `已拍板：${opt.label}`
                    session.updatedAt = Date.now()
                    session.relativeTime = '刚刚'
                    showToast(`已记录拍板要点：「${opt.label}」`)
                  },
                },
                el('strong', null, opt.label),
                el('span', null, opt.detail),
              ),
            ),
          ),
        ),
      )
    }
    scroll.appendChild(wrap)

    // 底部输入框 + 非破坏性漂移横条
    const dockInner = el('div', { className: 'chat-dock-inner' })
    if (drifted && state.mode !== 'current') {
      dockInner.appendChild(
        el(
          'div',
          { className: 'drift-banner', 'data-testid': 'drift-banner', 'data-slot-tag': 'conversation.input.dock' },
          el(
            'span',
            null,
            el('strong', null, '底表已更新：'),
            `原对话基于 ${session.asOf}，最新账本已至 ${live.asOf}（历史消息原样保留不篡改）。`,
          ),
          el(
            'div',
            { className: 'drift-actions' },
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary',
                'data-testid': 'drift-continue-btn',
                onClick: () => {
                  const followPrompt = `请按最新 ${live.asOf} 账本重算 ${session.anchorLabel}（最新报价 ¥925万 / 垫资 150 天），与之前 ${session.asOf} 的结论对比有哪些变化？`
                  session.messages.push({ id: `u-${Date.now()}`, role: 'user', timeLabel: '12-20 10:18', text: followPrompt })
                  const reply = buildDriftComparisonReply(session, live)
                  session.messages.push(reply)
                  session.asOf = live.asOf
                  session.updatedAt = Date.now()
                  session.relativeTime = '刚刚'
                  session.pendingQuestion = false
                  session.pendingAsk = undefined
                  if (reply.toolCard) {
                    session.digestLine1 = `口径 ${live.asOf} · ${reply.toolCard.rows[0]?.value ?? ''}`
                    session.digestLine2 = reply.toolCard.headline
                  }
                  render()
                },
              },
              '按新账本续问对比',
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn',
                onClick: () => {
                  const anchor = findAnchorOption(session.anchorId)
                  createNewSession(`延续 ${session.anchorLabel} 上轮谈判红线，按 ${live.asOf} 新账本新开推演。`, anchor)
                  render()
                },
              },
              '新开独立推演',
            ),
          ),
        ),
      )
    }

    const inputVal = state.chatDraftBySession[session.id] ?? ''
    const chatInput = el('input', {
      type: 'text',
      placeholder: '继续追问，或输入“发送催款邮件”测试只读守卫…',
      value: inputVal,
      style: { flex: '1 1 auto', minWidth: '0', border: '0', outline: 'none', background: 'transparent', fontSize: '13.5px' },
    }) as HTMLInputElement
    chatInput.addEventListener('input', () => {
      state.chatDraftBySession[session.id] = chatInput.value
    })
    const sendChat = () => {
      const txt = (state.chatDraftBySession[session.id] ?? '').trim()
      if (!txt) return
      delete state.chatDraftBySession[session.id]
      session.messages.push({ id: `u-${Date.now()}`, role: 'user', timeLabel: '刚刚', text: txt })
      const reply = buildSimulatedReply(txt, findAnchorOption(session.anchorId), live)
      session.messages.push(reply)
      session.pendingQuestion = false
      session.updatedAt = Date.now()
      session.relativeTime = '刚刚'
      render()
    }
    chatInput.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        sendChat()
      }
    })

    dockInner.appendChild(
      el(
        'div',
        { className: 'quick-ask-bar' },
        chatInput,
        el('button', { type: 'button', className: 'btn btn-primary', onClick: sendChat }, icon('send', 13), '追问'),
      ),
    )
    const dock = el('div', { className: 'chat-dock' }, dockInner)
    return { scroll, dock }
  }

  // ===== 主列视图 3：本周三问首页（带关联会话徽标 + 对象级路由 + 顺手开口条） =====
  const buildBriefView = (): HTMLElement => {
    const live = getLiveLedger(state.scenario)
    const scroll = el('div', { className: 'main-scroll' })

    if (state.scenario === 'empty') {
      scroll.appendChild(
        el(
          'div',
          { className: 'empty-box' },
          el('h2', null, '本周三问 · 等待接入数据'),
          el('p', null, '未检测到可读销售表与报价单。请放入「生意管家/」目录后刷新。'),
          el('button', { type: 'button', className: 'btn btn-primary', onClick: () => switchScenario('week') }, '载入演示账本'),
        ),
      )
      return scroll
    }

    const wrap = el('div', { className: 'brief-wrap' })
    const activeAll = state.sessions.filter((s) => !s.archived)
    const pendingCount = activeAll.filter((s) => s.pendingQuestion).length
    const unreadCount = activeAll.filter((s) => s.unread).length
    wrap.appendChild(
      el(
        'div',
        { className: 'brief-hero' },
        el('h1', null, '本周三问'),
        el('p', null, `${live.asOf} · ${live.quarter} · 每张卡片实时联动左侧活议题会话（点击徽标续聊，绝不丢旧上下文）`),
      ),
    )

    if (state.mode !== 'current') {
      wrap.appendChild(
        el(
          'div',
          { className: 'brief-activity-bar', 'data-testid': 'brief-activity-bar' },
          el(
            'span',
            null,
            '活跃 ',
            el('strong', { className: 'tabular' }, `${activeAll.length}`),
            ' 条议题 · ',
            el('strong', { className: 'tabular' }, `${pendingCount}`),
            ' 条待拍板 · ',
            el('strong', { className: 'tabular' }, `${unreadCount}`),
            ' 条未读',
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'pulse-link',
              onClick: () => {
                state.filterKind = 'attention'
                const firstPending = activeAll.find((s) => s.pendingQuestion || s.unread || s.running)
                if (firstPending) {
                  firstPending.unread = false
                  state.activeSessionId = firstPending.id
                  state.mainView = 'session'
                }
                render()
              },
            },
            '直达待拍板 →',
          ),
        ),
      )
    } else {
      const legacySel = el(
        'select',
        {
          className: 'anchor-select',
          value: state.legacyDraftMode,
          onChange: (e: Event) => {
            state.legacyDraftMode = (e.target as HTMLSelectElement).value as 'keep' | 'append' | 'replace'
            render()
          },
        },
        el('option', { value: 'keep' }, 'draftMode: keep（保留旧草稿）'),
        el('option', { value: 'append' }, 'draftMode: append（拼接到草稿）'),
        el('option', { value: 'replace' }, 'draftMode: replace（覆盖旧草稿）'),
      )
      wrap.appendChild(
        el(
          'div',
          { className: 'pain-hidden-note', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', margin: '0' } },
          el('span', null, '⚠ 现状痛点：唯一空白草稿槽迫使子页暴露工程术语下拉框 draftMode（老板看不懂 keep/append/replace）。'),
          legacySel,
        ),
      )
    }

    const countSessionsFor = (anchorId: string) =>
      state.sessions.filter((s) => !s.archived && s.anchorId === anchorId)

    const cards = [
      {
        anchorId: 'HT-2026-047',
        q: '01 钱够不够',
        num: `差 ${live.gapLabel}`,
        danger: true,
        title: '目标 ¥4,000 万 · 宁海化工逾期 ¥750,000',
        sub: '已签 ¥1,150 万 + 高置信 ¥2,000 万',
        prompt: '宁海化工 HT-2026-047 逾期 75 万，请给我本季缺口补位与催款核对优先级。',
      },
      {
        anchorId: 'OPP-1102',
        q: '02 哪单要出事',
        num: `${live.dangerCount} 单危险`,
        danger: true,
        title: '岚山港设备数字孪生（900 万）4 项红灯',
        sub: '补位 Q4 缺口头号候选，仍在等内部立项',
        prompt: '岚山港设备数字孪生（OPP-1102）4 项红灯本周怎么逐项核销？',
      },
      {
        anchorId: 'BJ-2026-1201',
        q: '03 这笔报价能不能接',
        num: live.quoteVerdict,
        danger: live.quoteVerdict === '不能接',
        title: `${BASE_QUOTE.project} · 毛利 ${((live.quoteMarginBps) / 100).toFixed(2)}%`,
        sub: `底线 12.00% · 垫资 ${live.quoteFundingDays} 天`,
        prompt: `江北机场（BJ-2026-1201）最新口径 ${live.asOf}，帮我给出内部谈判底线与必谈条款。`,
      },
    ]

    wrap.appendChild(
      el(
        'div',
        { className: 'brief-cards' },
        ...cards.map((c) => {
          const linked = countSessionsFor(c.anchorId)
          const opt = findAnchorOption(c.anchorId)
          return el(
            'article',
            {
              className: `brief-card${state.highlightedBriefId === c.anchorId ? ' highlight' : ''}`,
              'data-testid': `brief-card-${c.anchorId}`,
            },
            el('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', fontWeight: '600' } }, c.q),
            el('div', { className: `brief-num tabular${c.danger ? ' danger' : ''}` }, c.num),
            el('div', { className: 'brief-card-title' }, c.title),
            el('div', { className: 'brief-card-sub' }, c.sub),
            el(
              'div',
              { className: 'brief-card-foot' },
              linked.length > 0 && state.mode !== 'current'
                ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'matter-badge',
                    'data-testid': `brief-linked-${c.anchorId}`,
                    onClick: () => {
                      if (opt) triggerSmartRoute(opt, c.prompt)
                    },
                  },
                  `${linked.length} 条核查 · ${linked[0].relativeTime}`,
                )
                : el('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, state.mode === 'current' ? '现状：无法反查会话' : '暂无关联会话'),
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn',
                  'data-testid': `brief-ask-${c.anchorId}`,
                  onClick: () => {
                    if (opt) triggerSmartRoute(opt, c.prompt)
                  },
                },
                '在会话中追问',
              ),
            ),
          )
        }),
      ),
    )

    // 首页底部顺手开口 Quick-Ask 条
    if (state.mode !== 'current') {
      const qi = el('input', {
        type: 'text',
        placeholder: '看简报顺手开口：例如“Q4 缺口怎么补？”或贴一段江北机场新报价…',
        value: state.briefQuickAsk,
      }) as HTMLInputElement
      qi.addEventListener('input', () => { state.briefQuickAsk = qi.value })
      const goQuick = () => {
        const txt = state.briefQuickAsk.trim()
        if (!txt) return
        state.briefQuickAsk = ''
        const detected = detectPasteAnchors(txt)[0] ?? null
        createNewSession(txt, detected)
        render()
      }
      qi.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          goQuick()
        }
      })
      wrap.appendChild(
        el(
          'div',
          { className: 'quick-ask-bar' },
          icon('spark', 15),
          qi,
          el('button', { type: 'button', className: 'btn btn-primary', onClick: goQuick }, '问管家'),
        ),
      )
    }

    scroll.appendChild(wrap)
    return scroll
  }

  // ===== 右侧停靠工作台：原文证据 + 本单账本 =====
  const buildRightPane = (): HTMLElement | null => {
    if (!state.rightPaneOpen) return null
    const session = getActiveSession()
    const live = getLiveLedger(state.scenario)
    const pane = el('aside', {
      className: 'right-pane',
      'data-testid': 'right-workbench',
      'data-slot-tag': state.rightTab === 'evidence' ? 'sidebar.right.pane.tab' : 'conversation.session.panel.section',
    })
    pane.appendChild(
      el(
        'div',
        { className: 'rp-head' },
        el(
          'div',
          { className: 'rp-tabs' },
          el(
            'button',
            {
              type: 'button',
              className: `rp-tab${state.rightTab === 'evidence' ? ' active' : ''}`,
              onClick: () => {
                state.rightTab = 'evidence'
                render()
              },
            },
            '原文证据',
          ),
          el(
            'button',
            {
              type: 'button',
              className: `rp-tab${state.rightTab === 'ledger' ? ' active' : ''}`,
              onClick: () => {
                state.rightTab = 'ledger'
                render()
              },
            },
            '本单账本',
          ),
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'icon-btn',
            'data-testid': 'close-right-pane-btn',
            'aria-label': '关闭右侧工作台',
            onClick: closeRightPane,
          },
          icon('close', 15),
        ),
      ),
    )

    const body = el('div', { className: 'rp-body' })
    if (state.rightTab === 'evidence') {
      const chip = state.activeEvidence
      if (!chip) {
        body.appendChild(el('div', { style: { fontSize: '12.5px', color: 'var(--dsw-alias-label-secondary)' } }, '点击会话工具卡中的任意证据芯片，即可在这里核对原文全文高亮或表格原行。'))
      } else {
        const orig = (REAL_ORIGINALS as Record<string, any>)[chip.evidenceId]
        body.appendChild(
          el(
            'div',
            { style: { display: 'grid', gap: '4px' } },
            el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
              el('span', { className: `chip-tag ${chip.verified ? 'success' : 'warn'}` }, chip.verified ? '已证实原文' : '待核实'),
              el('span', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)' } }, chip.locator ?? ''),
            ),
            el('strong', { style: { fontSize: '13px', overflowWrap: 'anywhere' } }, chip.file),
          ),
        )
        if (orig?.kind === 'document' && typeof orig.text === 'string') {
          const pre = el('pre', { className: 'orig-pre' })
          const start = Number(orig.highlight?.start ?? -1)
          const end = Number(orig.highlight?.end ?? -1)
          if (start >= 0 && end > start && end <= orig.text.length) {
            pre.appendChild(document.createTextNode(orig.text.slice(0, start)))
            pre.appendChild(el('mark', null, orig.text.slice(start, end)))
            pre.appendChild(document.createTextNode(orig.text.slice(end)))
          } else {
            pre.textContent = orig.text
          }
          body.appendChild(pre)
        } else if (orig?.kind === 'table' && orig.row) {
          body.appendChild(el('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)' } }, '只读原表行快照（原文件未被沙盒改动）'))
          const tbl = el('table', { className: 'orig-table' })
          const tbody = el('tbody', null)
          const headers: string[] = orig.row.headers ?? []
          const vals: string[] = orig.row.values ?? []
          headers.forEach((hName, i) => {
            tbody.appendChild(el('tr', null, el('th', null, hName), el('td', { className: 'tabular' }, vals[i] ?? '—')))
          })
          tbl.appendChild(tbody)
          body.appendChild(el('div', { className: 'orig-table-wrap' }, tbl))
        } else {
          body.appendChild(el('pre', { className: 'orig-pre' }, chip.excerpt))
        }
        body.appendChild(el('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, `证据 ID：${chip.evidenceId}（只读取自本地演示原件）`))
      }
    } else {
      const anchorOpt = session?.anchorId ? findAnchorOption(session.anchorId) : null
      const drifted = session ? isSessionDrifted(session, live) : false
      let kvs: { label: string; value: string; tone?: string }[] = [
        { label: 'Q4 缺口', value: live.gapLabel, tone: 'danger' },
        { label: '危险商机', value: `${live.dangerCount} 单`, tone: 'danger' },
        { label: '破底线报价', value: `${live.quoteBreachCount} 笔`, tone: 'warn' },
        { label: '逾期应收', value: live.overdueLabel, tone: 'warn' },
      ]
      if (anchorOpt?.id === 'BJ-2026-1201') {
        kvs = [
          { label: '当前报价', value: `${(live.quoteAmountCents / 1_000_000).toFixed(0)} 万` },
          { label: '真实毛利', value: `${(live.quoteMarginBps / 100).toFixed(2)}%`, tone: live.quoteVerdict === '不能接' ? 'danger' : 'warn' },
          { label: '垫资周期', value: `${live.quoteFundingDays} 天`, tone: live.quoteFundingDays > 120 ? 'warn' : 'success' },
          { label: '底线判定', value: live.quoteVerdict, tone: live.quoteVerdict === '不能接' ? 'danger' : 'warn' },
        ]
      } else if (anchorOpt?.id === 'OPP-1102') {
        kvs = [
          { label: '商机金额', value: '¥900 万' },
          { label: '健康评级', value: '危险', tone: 'danger' },
          { label: '已证实风险', value: '4 项', tone: 'danger' },
          { label: '缺口覆盖', value: '105%' },
        ]
      } else if (anchorOpt?.id === 'HT-2026-047') {
        kvs = [
          { label: '应回金额', value: '¥175 万' },
          { label: '已回金额', value: '¥100 万', tone: 'success' },
          { label: '逾期未回', value: '¥75 万', tone: 'danger' },
          { label: '超期天数', value: '3 天', tone: 'warn' },
        ]
      }
      body.appendChild(
        el(
          'div',
          { className: 'tv-card', 'data-testid': 'ledger-pane-card' },
          el('div', { className: 'tv-head' }, el('strong', null, anchorOpt?.label ?? '全局账本脉搏')),
          el(
            'div',
            { className: 'ledger-kv-grid' },
            ...kvs.map((kv) =>
              el(
                'div',
                { className: 'ledger-kv-cell' },
                el('div', { className: 'ledger-kv-label' }, kv.label),
                el('div', { className: `ledger-kv-val ${kv.tone ?? ''}` }, kv.value),
              ),
            ),
          ),
          el(
            'div',
            { style: { fontSize: '11.5px', color: drifted ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-label-secondary)' } },
            drifted ? `⚠ 会话停留在 ${session?.asOf}，底表已更新至 ${live.asOf}` : `最新底表日期：${live.asOf}（只读快照）`,
          ),
          session?.decisionMemo
            ? el(
              'div',
              { className: 'decision-memo-box', 'data-testid': 'ledger-decision-memo' },
              el('strong', null, '已拍板要点'),
              el('span', null, session.decisionMemo),
            )
            : null,
          anchorOpt
            ? el(
              'button',
              {
                type: 'button',
                className: 'btn',
                style: { justifySelf: 'start' },
                onClick: () => jumpBackToBrief(anchorOpt.id),
              },
              '回到本周三问对应卡片 ↗',
            )
            : null,
        ),
      )
      if (session?.anchorId) {
        const siblings = state.sessions.filter((s) => s.anchorId === session.anchorId && s.id !== session.id)
        body.appendChild(el('div', { style: { fontSize: '12px', fontWeight: '600', color: 'var(--dsw-alias-label-secondary)' } }, `同对象关联会话（${siblings.length}）`))
        if (siblings.length === 0) {
          body.appendChild(el('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, '当前是该对象唯一一条核查会话。'))
        } else {
          siblings.forEach((sib) =>
            body.appendChild(
              el(
                'button',
                {
                  type: 'button',
                  className: 'modal-option',
                  onClick: () => {
                    state.activeSessionId = sib.id
                    state.mainView = 'session'
                    render()
                  },
                },
                el('strong', null, sib.title),
                el('span', null, `${sib.asOf} · ${sib.digestLine1}`),
              ),
            ),
          )
        }
      }
    }
    pane.appendChild(body)
    return pane
  }

  // ===== 主渲染 =====
  const render = () => {
    document.documentElement.setAttribute('data-theme', state.theme)
    document.documentElement.setAttribute('data-slot-xray', state.slotXray ? '1' : '0')

    const shell = el('div', { className: 'proto-shell' })

    // 顶部评审切换条
    const modeItems: [ArchitectureMode, string][] = [
      ['phase2', 'Phase 2 · 活议题工作台'],
      ['phase1', 'Phase 1 · 原生增强'],
      ['current', '现状痛点对照'],
    ]
    const scenarioItems: [ScenarioKey, string][] = [
      ['week', '本周演示 (7条)'],
      ['scale3m', '3个月压力 (44条)'],
      ['drift', '12-20 底表更新'],
      ['empty', '首次空态'],
    ]
    shell.appendChild(
      el(
        'div',
        { className: 'review-bar' },
        el(
          'div',
          { className: 'review-group' },
          el('span', { className: 'review-label' }, '对比模式:'),
          ...modeItems.map(([k, label]) =>
            el(
              'button',
              {
                type: 'button',
                className: `review-pill${k === 'current' ? ' warn' : ''}${state.mode === k ? ' active' : ''}`,
                'data-testid': `mode-${k}`,
                onClick: () => {
                  state.mode = k
                  state.digestTarget = null
                  if (k === 'current') state.mainView = 'launcher'
                  render()
                },
              },
              label,
            ),
          ),
        ),
        el(
          'div',
          { className: 'review-group' },
          el('span', { className: 'review-label' }, '场景:'),
          ...scenarioItems.map(([k, label]) =>
            el(
              'button',
              {
                type: 'button',
                className: `review-pill${state.scenario === k ? ' active' : ''}`,
                'data-testid': `scenario-${k}`,
                onClick: () => switchScenario(k),
              },
              label,
            ),
          ),
        ),
        el(
          'div',
          { className: 'review-group' },
          el(
            'button',
            {
              type: 'button',
              className: `review-toggle${state.slotXray ? ' active' : ''}`,
              'data-testid': 'slot-xray-btn',
              onClick: () => {
                state.slotXray = !state.slotXray
                render()
              },
            },
            'DSH Slot 透视',
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'review-toggle',
              'data-testid': 'theme-toggle-btn',
              onClick: () => {
                state.theme = state.theme === 'light' ? 'dark' : 'light'
                render()
              },
            },
            state.theme === 'light' ? '深色' : '浅色',
          ),
        ),
      ),
    )

    const frame = el('div', { className: 'workspace-frame' })
    frame.appendChild(
      el('div', {
        className: `mobile-backdrop${state.mobileNavOpen ? ' open' : ''}`,
        onClick: () => {
          state.mobileNavOpen = false
          render()
        },
      }),
    )
    frame.appendChild(buildSidebar())

    // 主内容列
    const main = el('main', { className: 'main-col' })
    const activeSession = getActiveSession()
    const live = getLiveLedger(state.scenario)
    const headLeft = el(
      'div',
      { className: 'main-header-left' },
      el(
        'button',
        {
          type: 'button',
          className: 'icon-btn mobile-menu-btn',
          'aria-label': '打开侧栏',
          onClick: () => {
            state.mobileNavOpen = true
            render()
          },
        },
        icon('menu', 18),
      ),
    )
    if (state.mainView === 'session' && activeSession) {
      headLeft.appendChild(el('strong', { style: { fontSize: '14px' } }, state.mode === 'current' ? activeSession.legacyTitle : activeSession.title))
      if (state.mode !== 'current' && activeSession.anchorId && activeSession.anchorType !== 'week' && activeSession.anchorType !== 'none') {
        headLeft.appendChild(
          el(
            'button',
            {
              type: 'button',
              className: `anchor-capsule${activeSession.anchorType === 'quote' ? ' danger' : ''}`,
              'data-testid': 'header-anchor-capsule',
              'data-slot-tag': 'conversation.session.header.actions',
              onClick: () => jumpBackToBrief(activeSession.anchorId),
            },
            `${activeSession.anchorLabel.replace(/（[^）]+）/, '')} ↗ 回首页`,
          ),
        )
      }
      if (isSessionDrifted(activeSession, live) && state.mode !== 'current') {
        headLeft.appendChild(el('span', { className: 'chip-tag warn' }, `底表已至 ${live.asOf}`))
      }
    } else if (state.mainView === 'brief') {
      headLeft.appendChild(el('strong', { style: { fontSize: '14px' } }, '本周三问 · 经营雷达'))
    } else {
      headLeft.appendChild(el('span', { style: { fontSize: '13px', color: 'var(--dsw-alias-label-secondary)' } }, state.mode === 'current' ? '新会话（通用编程页 · 穿帮对照）' : '新问管家 · 活议题发起台'))
    }

    const headRight = el('div', { className: 'main-header-right' })
    if (state.mainView === 'session' && activeSession) {
      headRight.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost',
            onClick: () => toggleArchive(activeSession),
          },
          icon(activeSession.archived ? 'restore' : 'archive', 14),
          activeSession.archived ? '恢复' : '归档',
        ),
      )
      headRight.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'btn',
            'data-testid': 'header-ledger-btn',
            onClick: () => {
              const wasLedger = state.rightTab === 'ledger'
              state.rightTab = 'ledger'
              state.rightPaneOpen = !state.rightPaneOpen || !wasLedger
              render()
            },
          },
          icon('panelRight', 14),
          '本单账本',
        ),
      )
    }
    main.appendChild(el('header', { className: 'main-header' }, headLeft, headRight))

    if (state.mainView === 'launcher') {
      main.appendChild(buildLauncherView())
    } else if (state.mainView === 'brief') {
      main.appendChild(buildBriefView())
    } else if (activeSession) {
      const built = buildSessionView(activeSession)
      main.appendChild(built.scroll)
      main.appendChild(built.dock)
    } else {
      main.appendChild(buildLauncherView())
    }

    frame.appendChild(main)
    const rp = buildRightPane()
    if (rp) frame.appendChild(rp)
    shell.appendChild(frame)

    // 对象级智能路由浮层
    if (state.routerModal) {
      const rm = state.routerModal
      shell.appendChild(
        el(
          'div',
          {
            className: 'modal-backdrop',
            'data-testid': 'smart-router-modal',
            onClick: (e: Event) => {
              if (e.target === e.currentTarget) {
                state.routerModal = null
                render()
              }
            },
          },
          el(
            'div',
            { className: 'modal-card', role: 'dialog', 'aria-modal': 'true' },
            el('h3', null, `这单已有核查记录：${rm.anchor.shortLabel}`),
            el('p', null, '无需手动选草稿覆盖模式。请选择续聊上次上下文，或另起一条干净的独立议题：'),
            state.draftAutoParkedNote
              ? el('div', { className: 'decision-memo-box', style: { background: 'var(--dsw-alias-brand-soft)', borderColor: 'var(--dsw-alias-brand-primary)' } }, el('strong', { style: { color: 'var(--dsw-alias-brand-primary)' } }, '草稿已自动保护'), el('span', null, state.draftAutoParkedNote))
              : null,
            el(
              'button',
              {
                type: 'button',
                className: 'modal-option primary',
                'data-testid': 'router-continue-btn',
                onClick: () => {
                  const target = rm.existing
                  state.chatDraftBySession[target.id] = rm.prompt
                  state.activeSessionId = target.id
                  state.mainView = 'session'
                  state.routerModal = null
                  render()
                },
              },
              el('strong', null, `继续上次核查：${rm.existing.title}（推荐）`),
              el('span', null, `${rm.existing.relativeTime} · ${rm.existing.digestLine1}`),
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'modal-option',
                'data-testid': 'router-new-btn',
                onClick: () => {
                  state.routerModal = null
                  createNewSession(rm.prompt, rm.anchor)
                  render()
                },
              },
              el('strong', null, '新开一条独立议题'),
              el('span', null, '不混入历史对话，适合切换谈判阶段或重新推演'),
            ),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn-ghost',
                style: { justifySelf: 'end' },
                onClick: () => {
                  state.routerModal = null
                  render()
                },
              },
              '取消',
            ),
          ),
        ),
      )
    }

    if (state.toast) {
      const tInfo = state.toast
      shell.appendChild(
        el(
          'div',
          { className: 'toast', role: 'status' },
          el('span', null, tInfo.text),
          tInfo.undoId
            ? el(
              'button',
              {
                type: 'button',
                onClick: () => {
                  const target = state.sessions.find((s) => s.id === tInfo.undoId)
                  if (target) {
                    target.archived = !target.archived
                    state.toast = null
                    render()
                  }
                },
              },
              '撤销',
            )
            : null,
        ),
      )
    }

    root.replaceChildren(shell)
    if (state.focusSearchAfterRender) {
      state.focusSearchAfterRender = false
      ;(root.querySelector('#sb-search-input') as HTMLInputElement | null)?.focus()
    }
  }

  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    if (state.routerModal) {
      state.routerModal = null
      render()
    } else if (state.rightPaneOpen) {
      closeRightPane()
    }
  })

  render()
}
