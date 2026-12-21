/**
 * V4「四区协同老板指挥舱」可交互离线原型视图（零外部依赖、零影子算术、strict CSP）。
 * 重点覆盖：
 * - 绿框 1（左上意图速启舱 sidebar.session.action）
 * - 绿框 2（左下账本护盾与状态舱 sidebar.footer.action + settings.section）
 * - 红框彻底清除与右栏升级（本单台账 / 报价试算台 / 原始资料库 / 原文高亮 / 2-pane 分屏）
 * - 现状对照（1:1 复刻截图红框与两处绿框 + 工作区内修改信任裂缝）
 * - 严格焦点保持（打字 / 试算 / 改规则时不掉焦）与 Escape 分层关闭归还焦点
 */
import {
  ORIGINALS,
  SAMPLE_PASTE_WECHAT,
  SNAPSHOT,
  WORKSPACE_FILES,
  buildAnchorOptions,
  buildComposerTriggers,
  buildCostBreakdown,
  buildHeroCards,
  buildLedgerSummary,
  buildPastePreflight,
  buildSandboxFromQuote,
  buildSandboxHandoffPrompt,
  buildSandboxPresets,
  buildSimulatedReply,
  buildSourceCoverageGroups,
  collectEvidenceChipsForAnchor,
  computeRulesPreview,
  computeSandboxEvaluation,
  createInitialState,
  detectAnchorFromText,
  getEffectiveRules,
  getOpportunityList,
  getOverdueCollections,
  getQuoteList,
  isEmptyScenario,
  parseCsvTable,
  type ComposerTriggerItem,
  type PrototypeState,
  type RightTabKind,
} from './cockpit-model.ts'
import {
  formatBpsBig,
  formatCentsBig,
  formatPersonDays,
  formatSignedBpsBig,
  formatSignedCentsBig,
  formatWanFromCents,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'

const SVG_NS = 'http://www.w3.org/2000/svg'

const ICONS: Record<string, string> = {
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5V5.5M8 7h8M8 11h6"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  panelR: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  shield: '<path d="M12 3 5 6v6c0 4.2 3 7.9 7 9 4-1.1 7-4.8 7-9V6l-7-3z"/><path d="m9 12 2 2 4-4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  dots: '<circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1-2 2-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2h-2.8v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1-2-2 .1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H4.9v-2.8h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1 2-2 .1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V4.8h2.8V5a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1 2 2-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.2v2.8h-.2a1.6 1.6 0 0 0-1.5 1z"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8v3H8zM8 14h2M12 14h2M16 14h0M8 17h2M12 17h4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  terminal: '<path d="m5 8 4 4-4 4M11 16h8"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5z"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  split: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  expand: '<path d="M9 3H5a2 2 0 0 0-2 2v4M15 3h4a2 2 0 0 1 2 2v4M9 21H5a2 2 0 0 1-2-2v-4M15 21h4a2 2 0 0 0 2-2v-4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0 2 5.3"/><path d="M20 4v7h-7"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  clip: '<path d="M21 11.5 12.2 20.3a5 5 0 0 1-7.1-7.1l9.2-9.2a3.3 3.3 0 1 1 4.7 4.7l-9.2 9.2a1.7 1.7 0 0 1-2.4-2.4l8.5-8.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
}

function icon(name: string, size = 15): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.8')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = ICONS[name] ?? ICONS.doc
  return svg
}

type DomChild = Node | string | number | null | undefined | false | DomChild[]

function appendChildSafe(parent: Node, child: DomChild): void {
  if (child === undefined || child === null || child === false) return
  if (Array.isArray(child)) {
    for (const item of child) appendChildSafe(parent, item)
    return
  }
  parent.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child)
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> | null,
  ...children: DomChild[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue
      if (k === 'class') node.className = String(v)
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v)
      else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v as EventListener)
      } else if (v === true) {
        node.setAttribute(k, '')
      } else {
        node.setAttribute(k, String(v))
      }
    }
  }
  for (const child of children) appendChildSafe(node, child)
  return node
}

function renderBoldLines(text: string): DocumentFragment {
  const frag = document.createDocumentFragment()
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  for (const p of parts) {
    if (p.startsWith('**') && p.endsWith('**')) {
      frag.appendChild(h('strong', null, p.slice(2, -2)))
    } else if (p.startsWith('`') && p.endsWith('`')) {
      frag.appendChild(h('code', {
        style: {
          padding: '1px 4px',
          borderRadius: '4px',
          background: 'var(--dsw-alias-bg-layer-2)',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: '0.9em',
        },
      }, p.slice(1, -1)))
    } else if (p) {
      frag.appendChild(document.createTextNode(p))
    }
  }
  return frag
}

function buildHighlightedOriginal(raw: string, excerpt: string): DocumentFragment {
  const frag = document.createDocumentFragment()
  const needle = excerpt.trim()
  if (!needle) {
    frag.appendChild(document.createTextNode(raw))
    return frag
  }
  const idx = raw.indexOf(needle)
  if (idx === -1) {
    frag.appendChild(document.createTextNode(raw))
    return frag
  }
  frag.appendChild(document.createTextNode(raw.slice(0, idx)))
  frag.appendChild(h('mark', null, raw.slice(idx, idx + needle.length)))
  frag.appendChild(document.createTextNode(raw.slice(idx + needle.length)))
  return frag
}

export function mountExecutiveCockpitPrototype(root: HTMLElement | null): void {
  if (!root) return
  const state: PrototypeState = createInitialState()
  let lastTriggerEl: HTMLElement | null = null
  let mobileSidebarOpen = false
  let toastTimer: number | null = null
  let anchorMenuOpen = false

  function showToast(msg: string) {
    state.toast = msg
    if (toastTimer !== null) window.clearTimeout(toastTimer)
    renderToastOnly()
    toastTimer = window.setTimeout(() => {
      state.toast = null
      renderToastOnly()
    }, 2200)
  }

  function renderToastOnly() {
    document.querySelectorAll('.toast').forEach((n) => n.remove())
    if (state.toast) {
      document.body.appendChild(h('div', { class: 'toast', role: 'status' }, state.toast))
    }
  }

  function closePopovers(restoreFocus = false) {
    const hadAny = state.quickLaunchOpen || state.ledgerPopoverOpen || state.accountMenuOpen || anchorMenuOpen || !!state.composerTrigger || !!state.sessionContextMenu
    state.quickLaunchOpen = false
    state.ledgerPopoverOpen = false
    state.accountMenuOpen = false
    anchorMenuOpen = false
    state.composerTrigger = null
    state.sessionContextMenu = null
    if (hadAny) {
      render()
      if (restoreFocus && lastTriggerEl) {
        lastTriggerEl.focus()
        lastTriggerEl = null
      }
    }
  }

  function getActiveSession() {
    if (!state.activeSessionId) return null
    return state.sessions.find((s) => s.id === state.activeSessionId) ?? null
  }

  function getEffectiveAnchor() {
    if (isEmptyScenario(state.scenario)) return null
    const active = getActiveSession()
    if (active && active.anchorId) {
      const opt = buildAnchorOptions(state.scenario).find((a) => a.id === active.anchorId)
      if (opt) return opt
    }
    const opts = buildAnchorOptions(state.scenario)
    if (state.manualAnchorId) return opts.find((o) => o.id === state.manualAnchorId) ?? null
    if (state.dismissedAutoAnchor) return null
    return detectAnchorFromText(state.composerDraft, state.scenario)
  }

  function openRightTab(kind: RightTabKind, opts?: { evidenceId?: string; split?: boolean }) {
    state.rightExpanded = true
    if (opts?.split !== undefined) state.rightSplit = opts.split
    if (kind === 'evidence' && opts?.evidenceId) {
      state.activeEvidenceId = opts.evidenceId
      const existing = state.rightPaneTabs.find((t) => t.kind === 'evidence')
      const title = '原文高亮'
      if (existing) {
        existing.evidenceId = opts.evidenceId
        state.activeRightTabId = existing.id
      } else {
        const id = 'tab-evidence'
        state.rightPaneTabs.push({ id, kind: 'evidence', title, evidenceId: opts.evidenceId })
        state.activeRightTabId = id
      }
    } else {
      const existing = state.rightPaneTabs.find((t) => t.kind === kind)
      if (existing) state.activeRightTabId = existing.id
      else {
        const map: Record<RightTabKind, string> = {
          guide: '开始', dossier: '本单台账', sandbox: '报价试算', files: '原始资料', evidence: '原文高亮',
        }
        const id = `tab-${kind}`
        state.rightPaneTabs.push({ id, kind, title: map[kind] })
        state.activeRightTabId = id
      }
    }
    render()
  }

  function openFreshChat(prefill?: string, anchorId?: string) {
    state.mainView = 'chat'
    state.activeSessionId = null
    if (prefill !== undefined) state.composerDraft = prefill
    state.manualAnchorId = anchorId ?? ''
    state.dismissedAutoAnchor = false
    state.quickLaunchOpen = false
    state.ledgerPopoverOpen = false
    mobileSidebarOpen = false
    render()
    const ta = root?.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')
    ta?.focus()
  }

  function handleSend() {
    const text = state.composerDraft.trim()
    if (!text) return
    if (state.scenario === 'no-model' && !state.selectedModel) {
      showToast('请先选择模型后再发送')
      return
    }
    const anchor = getEffectiveAnchor()
    let session = getActiveSession()
    const now = new Date().toTimeString().slice(0, 5)
    if (!session) {
      const title = anchor ? `${anchor.shortLabel} · ${text.slice(0, 12)}` : text.slice(0, 16)
      session = {
        id: `sess-${Date.now()}`,
        kind: anchor?.type === 'quote' ? 'quote' : anchor?.type === 'opportunity' ? 'deal' : 'general',
        title,
        glyph: anchor?.type === 'quote' ? 'Q' : anchor?.type === 'opportunity' ? 'D' : 'O',
        anchorType: anchor?.type ?? 'none',
        anchorId: anchor?.id ?? '',
        anchorLabel: anchor?.label ?? '',
        asOf: String(SNAPSHOT.asOf ?? '2026-12-18'),
        relativeTime: '刚刚',
        digest1: text.slice(0, 26),
        digest2: '已按本地只读引擎核查',
        messages: [],
      }
      state.sessions.unshift(session)
      state.activeSessionId = session.id
      state.mainView = 'chat'
    }
    session.messages.push({ id: `u-${Date.now()}`, role: 'user', text, timeLabel: now })
    session.messages.push(buildSimulatedReply(text, state, anchor))
    session.relativeTime = '刚刚'
    state.composerDraft = ''
    render()
  }

  function renderReviewBar(): HTMLElement {
    const themeBtn = h('button', {
      class: 'rb-chip',
      'data-testid': 'toggle-theme',
      onClick: () => {
        state.theme = state.theme === 'dark' ? 'light' : 'dark'
        document.documentElement.setAttribute('data-theme', state.theme)
        render()
      },
    }, icon(state.theme === 'dark' ? 'sun' : 'moon', 12), state.theme === 'dark' ? '浅色' : '暗色')

    return h('div', { class: 'review-bar', 'data-testid': 'review-bar' },
      h('span', { class: 'rb-tag' }, 'V4 原型评审'),
      h('div', { class: 'rb-group' },
        h('button', {
          class: `rb-btn${state.shellView === 'v4' ? ' active' : ''}`,
          'data-testid': 'view-v4',
          onClick: () => { state.shellView = 'v4'; state.rightExpanded = false; render() },
        }, 'V4 指挥舱'),
        h('button', {
          class: `rb-btn${state.shellView === 'contrast' ? ' active' : ''}`,
          'data-testid': 'view-contrast',
          onClick: () => { state.shellView = 'contrast'; state.rightExpanded = true; state.mainView = 'chat'; state.activeSessionId = null; render() },
        }, '现状对照（红绿框）'),
      ),
      h('div', { class: 'rb-sep' }),
      h('div', { class: 'rb-group' },
        (['demo', 'live-lag', 'empty-coldstart', 'no-model'] as const).map((sc) => {
          const labels = { demo: '演示账本', 'live-lag': '实时+L1滞后', 'empty-coldstart': '空目录冷启动', 'no-model': '未配置模型' }
          return h('button', {
            class: `rb-btn${state.scenario === sc ? ' active' : ''}`,
            'data-testid': `scenario-${sc}`,
            onClick: () => {
              state.scenario = sc
              state.manualAnchorId = ''
              state.dismissedAutoAnchor = false
              state.selectedModel = sc === 'no-model' ? '' : 'DeepSeek-V3'
              if (sc === 'empty-coldstart') {
                state.activeSessionId = null
                state.composerDraft = ''
              }
              render()
            },
          }, labels[sc])
        }),
      ),
      h('div', { class: 'rb-sep' }),
      h('button', {
        class: `rb-chip${state.railCollapsed ? ' active' : ''}`,
        'data-testid': 'toggle-rail',
        onClick: () => { state.railCollapsed = !state.railCollapsed; closePopovers(); render() },
      }, '56px 窄轨'),
      h('button', {
        class: `rb-chip${state.footerAccountMode === 'pure-settings' ? ' active' : ''}`,
        'data-testid': 'toggle-footer-mode',
        onClick: () => {
          state.footerAccountMode = state.footerAccountMode === 'keep-more' ? 'pure-settings' : 'keep-more'
          render()
        },
      }, state.footerAccountMode === 'keep-more' ? '底栏: 留...更多' : '底栏: 纯⚙设置'),
      h('button', {
        class: `rb-chip${state.permissionUiMode === 'native-dropdown' ? ' active' : ''}`,
        'data-testid': 'toggle-perm-mode',
        onClick: () => {
          state.permissionUiMode = state.permissionUiMode === 'locked-badge' ? 'native-dropdown' : 'locked-badge'
          render()
        },
      }, state.permissionUiMode === 'locked-badge' ? '权限: 只读锁' : '权限: 原生下拉'),
      h('button', {
        class: `rb-chip${state.slotXray ? ' active' : ''}`,
        'data-testid': 'toggle-xray',
        onClick: () => { state.slotXray = !state.slotXray; render() },
      }, 'Slot 透视'),
      h('button', {
        class: 'rb-chip',
        'data-testid': 'demo-paste-btn',
        title: '评审演练：模拟把客户压价微信贴进输入框',
        onClick: () => {
          state.shellView = 'v4'
          state.scenario = 'demo'
          state.mainView = 'chat'
          state.activeSessionId = null
          state.composerDraft = SAMPLE_PASTE_WECHAT
          state.manualAnchorId = ''
          state.dismissedAutoAnchor = false
          state.composerTrigger = null
          render()
          root?.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')?.focus()
        },
      }, '▶ 演练：粘贴压价'),
      themeBtn,
    )
  }

  function getVisibleDrafts() {
    return isEmptyScenario(state.scenario)
      ? state.drafts.filter((d) => !d.id.startsWith('draft-seed-'))
      : state.drafts
  }

  function renderSidebar(): HTMLElement {
    const ledger = buildLedgerSummary(state)
    const isContrast = state.shellView === 'contrast'
    const wide = !state.railCollapsed
    const visibleDrafts = getVisibleDrafts()
    const visibleSessions = isEmptyScenario(state.scenario)
      ? []
      : state.sessions.filter((s) => {
        const q = state.sidebarSearch.trim().toLowerCase()
        if (!q) return true
        return s.title.toLowerCase().includes(q) || s.anchorId.toLowerCase().includes(q) || s.digest1.toLowerCase().includes(q)
      })
    const urgentCount = isEmptyScenario(state.scenario) ? 0 : getQuoteList(state.scenario).filter((q: any) => q.verdict === '不能接').length

    const ctaEl = isContrast
      ? h('div', { class: 'sb-cta-wrap mark-green', 'data-slot-badge': 'sidebar.session.action (透明拦截)' },
        h('span', { class: 'mark-tag green' }, '绿框 1 · 浪费黄金位'),
        h('button', { class: 'legacy-new-session', onClick: () => openFreshChat('') }, icon('plus', 14), wide ? '新会话' : null),
      )
      : wide
        ? h('div', { class: 'sb-cta-wrap', 'data-slot-badge': 'sidebar.session.action (分体速启舱)' },
          h('div', { class: 'split-cta' },
            h('button', {
              class: 'split-cta-main',
              'data-testid': 'new-matter-btn',
              onClick: () => openFreshChat(''),
            }, icon('plus', 14), h('span', null, '新议题'), h('span', { class: 'kbd-hint' }, '⌘N')),
            h('div', { class: 'split-cta-div' }),
            h('button', {
              class: 'split-cta-bolt',
              'data-testid': 'quick-launch-btn',
              'aria-label': '快捷动作菜单',
              'aria-haspopup': 'menu',
              'aria-expanded': String(state.quickLaunchOpen),
              title: '快捷动作：压价速算 / 周检 / 便签召回',
              onClick: (e: Event) => {
                e.stopPropagation()
                lastTriggerEl = e.currentTarget as HTMLElement
                state.ledgerPopoverOpen = false
                state.accountMenuOpen = false
                state.sessionContextMenu = null
                state.quickLaunchOpen = !state.quickLaunchOpen
                render()
              },
            }, icon('bolt', 15), visibleDrafts.length > 0 ? h('span', { class: 'bolt-dot', 'data-testid': 'bolt-dot', title: `${visibleDrafts.length} 条待发便签` }) : null),
          ),
        )
        : h('div', { class: 'sb-cta-wrap', 'data-slot-badge': 'sidebar.session.action (rail)' },
          h('button', {
            class: 'rail-cta-btn',
            'aria-label': '新议题',
            title: '新议题 (⌘N)',
            onClick: () => openFreshChat(''),
          }, icon('plus', 16)),
          h('button', {
            class: 'rail-cta-btn bolt',
            'data-testid': 'quick-launch-btn',
            'aria-label': '快捷动作菜单',
            title: '快捷动作',
            onClick: (e: Event) => {
              e.stopPropagation()
              lastTriggerEl = e.currentTarget as HTMLElement
              state.ledgerPopoverOpen = false
              state.sessionContextMenu = null
              state.quickLaunchOpen = !state.quickLaunchOpen
              render()
            },
          }, icon('bolt', 15), visibleDrafts.length > 0 ? h('span', { class: 'bolt-dot', 'data-testid': 'bolt-dot' }) : null),
        )

    const footDockEl = isContrast
      ? h('div', { class: 'sb-foot mark-green', 'data-slot-badge': 'settings.launcher (AccountMenu 未登录)' },
        h('span', { class: 'mark-tag green' }, '绿框 2 · 无常驻状态'),
        h('button', {
          class: 'sb-account-btn',
          onClick: (e: Event) => {
            lastTriggerEl = e.currentTarget as HTMLElement
            state.settingsOpen = true
            render()
          },
        }, icon('dots', 15), wide ? '更多' : null),
      )
      : h('div', { class: 'sb-foot' },
        wide
          ? h('div', { class: 'ledger-dock-wrap' },
            h('button', {
              class: 'ledger-dock-btn',
              'data-testid': 'ledger-dock-btn',
              'data-slot-badge': 'sidebar.footer.action (ledger)',
              'aria-haspopup': 'dialog',
              'aria-expanded': String(state.ledgerPopoverOpen),
              onClick: (e: Event) => {
                e.stopPropagation()
                lastTriggerEl = e.currentTarget as HTMLElement
                state.quickLaunchOpen = false
                state.accountMenuOpen = false
                state.sessionContextMenu = null
                state.ledgerPopoverOpen = !state.ledgerPopoverOpen
                render()
              },
            },
            h('div', { class: 'ledger-dock-row1' },
              h('span', { class: `status-dot ${ledger.tone}` }),
              h('span', { class: 'tnum' }, ledger.line1),
              h('span', { class: 'ro-pill' }, icon('lock', 10), '只读'),
            ),
            h('div', { class: 'ledger-dock-row2 tnum' }, ledger.line2),
            ),
            h('button', {
              class: 'ledger-quick-refresh',
              'data-testid': 'ledger-quick-refresh-btn',
              'aria-label': '快速重读账本',
              title: '快速重读账本（只读核验，零写回）',
              onClick: (e: Event) => {
                e.stopPropagation()
                state.ledgerRefreshCount += 1
                state.lastReadAt = new Date().toTimeString().slice(0, 5)
                showToast(`已重读账本（${ledger.readCount} 份核验通过，零写回）`)
                render()
              },
            }, icon('refresh', 12)),
          )
          : h('button', {
            class: 'rail-ledger-btn',
            'data-testid': 'ledger-dock-btn',
            'data-slot-badge': 'sidebar.footer.action (rail)',
            'aria-label': `${ledger.line1} · 只读`,
            title: `${ledger.line1}（只读）\n${ledger.line2}`,
            onClick: (e: Event) => {
              e.stopPropagation()
              lastTriggerEl = e.currentTarget as HTMLElement
              state.quickLaunchOpen = false
              state.sessionContextMenu = null
              state.ledgerPopoverOpen = !state.ledgerPopoverOpen
              render()
            },
          },
          icon('shield', 16),
          h('span', { class: `dot-corner status-dot ${ledger.tone}` }),
          ),
        h('button', {
          class: 'sb-account-btn',
          'data-testid': 'footer-settings-btn',
          'data-slot-badge': state.footerAccountMode === 'keep-more' ? 'settings.launcher (AccountMenu)' : 'settings.launcher (回退原生设置)',
          title: state.footerAccountMode === 'keep-more' ? '更多' : '设置',
          onClick: (e: Event) => {
            e.stopPropagation()
            lastTriggerEl = e.currentTarget as HTMLElement
            if (state.footerAccountMode === 'keep-more') {
              state.quickLaunchOpen = false
              state.ledgerPopoverOpen = false
              state.sessionContextMenu = null
              state.accountMenuOpen = !state.accountMenuOpen
              render()
            } else {
              state.settingsOpen = true
              state.settingsSection = 'deals-butler'
              render()
            }
          },
        },
        icon(state.footerAccountMode === 'keep-more' ? 'dots' : 'gear', 15),
        wide ? h('span', null, state.footerAccountMode === 'keep-more' ? '更多' : '设置') : null,
        ),
      )

    return h('aside', {
      class: `sidebar${wide ? '' : ' rail'}${mobileSidebarOpen ? '' : ' mobile-hidden'}`,
      'data-testid': 'sidebar',
    },
    h('div', { class: 'sb-top' },
      wide ? h('button', {
        class: 'sb-brand',
        onClick: () => { state.mainView = 'brief'; render() },
      }, icon('book', 18), h('span', null, '生意管家')) : null,
      h('button', {
        class: 'sb-icon-btn',
        'aria-label': wide ? '收起侧栏' : '展开侧栏',
        onClick: () => {
          if (window.innerWidth <= 760) mobileSidebarOpen = false
          else state.railCollapsed = !state.railCollapsed
          closePopovers()
          render()
        },
      }, icon('panel', 16)),
    ),
    ctaEl,
    h('nav', { class: 'sb-nav', 'aria-label': '全局导航' },
      h('button', {
        class: `sb-nav-row${state.mainView === 'brief' ? ' active' : ''}`,
        'data-testid': 'nav-brief',
        'data-slot-badge': 'sidebar.panellist + trailing',
        title: '本周三问',
        onClick: () => { state.mainView = 'brief'; mobileSidebarOpen = false; render() },
      },
      icon('home', 16),
      wide ? h('span', null, '本周三问') : null,
      urgentCount > 0 ? h('span', { class: 'sb-nav-badge tnum' }, String(urgentCount)) : null,
      ),
    ),
    wide ? (
      isContrast
        ? h('div', { class: 'sb-list' },
          h('div', { class: 'sb-section-head' }, h('span', null, '工作区')),
          h('div', { class: 'sb-legacy-ws' }, icon('folder', 13), h('span', null, 'deals-workspace')),
          h('div', { class: 'sb-legacy-ws', style: { paddingLeft: '24px', color: 'var(--dsw-alias-label-primary)' } }, '新会话'),
          h('div', { class: 'sb-legacy-ws' }, icon('folder', 13), h('span', null, '默认工作区（空）')),
        )
        : h('div', { class: 'sb-list', style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
          h('div', { class: 'sb-section-head' },
            h('span', null, '事项会话'),
            h('span', { class: 'tnum' }, String(visibleSessions.length)),
          ),
          visibleSessions.length > 0 || state.sidebarSearch
            ? h('input', {
              class: 'sb-search',
              type: 'search',
              placeholder: '检索商机、单号或正文…',
              value: state.sidebarSearch,
              'data-testid': 'sidebar-search',
              onInput: (e: Event) => {
                state.sidebarSearch = (e.target as HTMLInputElement).value
                renderSidebarListOnly()
              },
            })
            : null,
          h('div', { id: 'sb-sessions-container', style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
            ...renderSessionRows(visibleSessions),
          ),
        )
    ) : h('div', { style: { flex: '1 1 auto' } }),
    footDockEl,
    )
  }

  function renderSessionRows(list: typeof state.sessions): HTMLElement[] {
    if (isEmptyScenario(state.scenario)) {
      return [h('div', { class: 'dim', style: { padding: '8px 10px', fontSize: '12px' } }, '挂载「生意管家/」后自动关联事项会话。')]
    }
    if (list.length === 0) {
      return [h('div', { class: 'dim', style: { padding: '8px 10px', fontSize: '12px' } }, '无匹配会话')]
    }
    return list.map((s) => h('button', {
      class: `sb-session-row${state.mainView === 'chat' && state.activeSessionId === s.id ? ' active' : ''}`,
      'data-testid': `sess-row-${s.id}`,
      'data-slot-badge': 'sidebar.session.row.leading + ui-context-menu',
      title: `${s.digest1}\n${s.digest2}\n（右键直达伴读工作台）`,
      onClick: () => {
        state.mainView = 'chat'
        state.activeSessionId = s.id
        mobileSidebarOpen = false
        render()
      },
      onContextmenu: (e: MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
        state.quickLaunchOpen = false
        state.ledgerPopoverOpen = false
        state.accountMenuOpen = false
        state.sessionContextMenu = { sessionId: s.id, x: e.clientX, y: e.clientY }
        render()
      },
    },
    h('span', { class: `matter-glyph ${s.kind}` }, s.glyph),
    h('span', { class: 'sb-session-title' }, s.title),
    s.badge ? h('span', { class: `sb-mini-badge ${s.badgeTone ?? 'warn'}` }, s.badge) : null,
    ))
  }

  function renderSidebarListOnly() {
    const box = document.getElementById('sb-sessions-container')
    if (!box) return
    const q = state.sidebarSearch.trim().toLowerCase()
    const list = state.sessions.filter((s) => !q || s.title.toLowerCase().includes(q) || s.anchorId.toLowerCase().includes(q) || s.digest1.toLowerCase().includes(q))
    box.replaceChildren(...renderSessionRows(list))
  }

  function renderMainColumn(): HTMLElement {
    const isContrast = state.shellView === 'contrast'
    const active = getActiveSession()
    const isHero = state.mainView === 'chat' && !active

    const header = h('header', { class: `main-header${isHero && !isContrast ? ' minimal' : ''}` },
      window.innerWidth <= 760
        ? h('button', {
          class: 'sb-icon-btn',
          'aria-label': '打开侧栏',
          onClick: () => { mobileSidebarOpen = true; render() },
        }, icon('panel', 16))
        : null,
      state.mainView === 'brief'
        ? h('span', { class: 'mh-title' }, '本周三问 · 经营简报')
        : active
          ? h('span', { class: 'mh-title' }, active.title)
          : h('span', { class: 'mh-title dim', style: { fontWeight: '500' } }, ''),
      active && active.anchorId && active.anchorType !== 'week'
        ? h('button', {
          class: 'mh-pill anchor',
          'data-slot-badge': 'conversation.session.header.actions',
          onClick: () => { state.mainView = 'brief'; render() },
        }, `${active.anchorLabel} ↗ 回首页`)
        : null,
      h('div', { class: 'mh-spacer' }),
      h('button', {
        class: `mh-pill${state.rightExpanded ? ' active' : ''}`,
        'data-testid': 'toggle-rightbar-btn',
        'data-slot-badge': 'conversation.session.header.corner',
        'data-slot-badge-align': 'right',
        onClick: () => {
          state.rightExpanded = !state.rightExpanded
          render()
        },
      }, icon('panelR', 14), h('span', null, state.rightExpanded ? '收起伴读台' : '伴读台')),
    )

    const body = state.mainView === 'brief'
      ? renderBriefView()
      : active
        ? renderActiveChatView(active)
        : renderHeroView()

    return h('main', { class: `main-col${isHero ? ' hero-mode' : ''}` }, header, body)
  }

  function renderHeroView(): HTMLElement {
    const isContrast = state.shellView === 'contrast'
    const isEmpty = isEmptyScenario(state.scenario)
    const cards = buildHeroCards(state.scenario)
    const effectiveAnchor = getEffectiveAnchor()
    const preflight = buildPastePreflight(state.composerDraft, state.scenario, effectiveAnchor)

    const pulseRow = isEmpty
      ? h('div', { class: 'hero-pulse-row', 'data-testid': 'hero-coldstart-pulse' },
        h('span', null, '尚未检测到经营账本目录 · 放入「生意管家/」后自动启用三问与报价算账'),
      )
      : h('div', { class: 'hero-pulse-row', 'data-testid': 'hero-pulse-row' },
        h('span', { class: 'tnum' }, `${SNAPSHOT.quarter} 缺口 ${formatWanFromCents(SNAPSHOT.overview.figures.gapCents)}`),
        h('span', { class: 'dim' }, '·'),
        h('span', { class: 'tnum' }, `高危商机 ${SNAPSHOT.health.attention.length}`),
        h('span', { class: 'dim' }, '·'),
        h('span', { class: 'tnum danger', style: { fontWeight: '600' } }, '破底线报价 1'),
        h('span', { class: 'dim' }, '·'),
        h('button', {
          class: 'hero-pulse-link',
          onClick: () => { state.mainView = 'brief'; render() },
        }, '看本周三问 →'),
        h('button', {
          class: 'hero-anchor-btn',
          'data-testid': 'hero-anchor-btn',
          onClick: (e: Event) => {
            e.stopPropagation()
            anchorMenuOpen = !anchorMenuOpen
            lastTriggerEl = e.currentTarget as HTMLElement
            render()
          },
        }, icon('clip', 11), effectiveAnchor ? effectiveAnchor.shortLabel : '锚定对象'),
      )

    const cardsBlock = isEmpty
      ? h('div', { class: 'coldstart-banner', 'data-testid': 'coldstart-empty-box' },
        h('div', null,
          h('h3', null, '先连接你的经营文件夹（只读，不上传外部 CRM）'),
          h('p', null, '支持 CSV、受限 Excel 与 Markdown 会议纪要；未接入前绝不编造任何金额、商机或报价。'),
        ),
        h('button', {
          class: 'btn primary',
          onClick: () => { state.settingsOpen = true; state.settingsSection = 'deals-butler'; render() },
        }, '查看目录说明'),
      )
      : h('div', { class: 'hero-cards', 'data-testid': 'hero-cards' },
        cards.map((c) => h('div', {
          class: 'hero-card',
          role: 'button',
          tabindex: '0',
          'data-testid': `hero-card-${c.id}`,
          onClick: () => {
            state.composerDraft = c.prompt
            state.manualAnchorId = c.anchorId
            state.dismissedAutoAnchor = false
            state.composerTrigger = null
            render()
            root?.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')?.focus()
          },
          onKeydown: (e: KeyboardEvent) => {
            if (e.target !== e.currentTarget) return
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              state.composerDraft = c.prompt
              state.manualAnchorId = c.anchorId
              state.dismissedAutoAnchor = false
              render()
              root?.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')?.focus()
            }
          },
        },
        h('div', { class: 'hero-card-top' },
          h('span', { class: `hero-big-num tnum ${c.severity}` }, c.bigMetric),
          h('span', { class: `hero-verdict ${c.severity}` }, c.verdictBadge),
        ),
        h('div', { class: `hero-card-title${isContrast ? ' legacy-truncate' : ''}` }, c.title),
        h('div', { class: `hero-card-sub${isContrast ? ' legacy-truncate' : ''}` }, c.subtitle),
        isContrast
          ? null
          : h('div', { class: 'hero-card-foot' },
            h('span', null, '点击问助理'),
            h('button', {
              class: 'hero-side-btn',
              'data-testid': `hero-side-${c.id}`,
              onClick: (e: Event) => {
                e.stopPropagation()
                state.manualAnchorId = c.anchorId
                state.dismissedAutoAnchor = false
                if (c.sideActionTab === 'evidence') {
                  const evChip = collectEvidenceChipsForAnchor(c.anchorId, state.scenario)[0]
                  if (evChip) {
                    openRightTab('evidence', { evidenceId: evChip.evidenceId })
                    return
                  }
                }
                openRightTab(c.sideActionTab)
              },
            }, c.sideActionLabel),
          ),
        )),
      )

    const preflightEl = !isEmpty && preflight
      ? h('div', { class: `preflight-strip${preflight.isBad ? ' bad' : ''}`, 'data-testid': 'paste-preflight' },
        h('strong', null, 'BigInt 即时预演：'),
        h('span', { class: 'tnum' }, `${preflight.baseMargin}(${preflight.baseVerdict}) → ${preflight.simLabel}：`),
        h('strong', { class: `tnum ${preflight.isBad ? 'danger' : 'warn'}` }, `${preflight.simMargin}(${preflight.simVerdict})`),
        preflight.stressNote ? h('span', { class: 'muted tnum' }, `· ${preflight.stressNote}`) : null,
        h('button', {
          'data-testid': 'preflight-open-sandbox',
          onClick: () => {
            const q = getQuoteList(state.scenario).find((item: any) => item.quoteId === preflight.quoteId) ?? getQuoteList(state.scenario)[0]
            if (q) state.sandbox = { ...buildSandboxFromQuote(q), ...preflight.patch }
            state.manualAnchorId = preflight.quoteId
            openRightTab('sandbox')
            showToast(`已将 ${preflight.simLabel} 带入右侧试算台`)
          },
        }, '带参数展开试算台 →'),
      )
      : null

    const noModelEl = state.scenario === 'no-model' && !state.selectedModel
      ? h('div', { class: 'no-model-hint', 'data-testid': 'no-model-hint' },
        h('span', null, '尚未配置对话模型（左侧护盾与右侧「报价试算 / 本单台账」仍可 100% 离线使用）。'),
        h('button', {
          onClick: () => { state.settingsOpen = true; state.settingsSection = 'models'; render() },
        }, '去配置模型'),
      )
      : null

    const composer = h('div', { class: 'composer-wrap' },
      renderTriggerMenuElement(),
      h('div', { class: 'composer-card', 'data-slot-badge': 'conversation.composer.bar' },
        h('textarea', {
          class: 'composer-input',
          'data-testid': 'composer-input',
          placeholder: isEmpty
            ? '先挂载「生意管家/」数据目录，或直接问系统怎么接入…'
            : '问钱够不够、键入 / 或 @ 调用命令与对象，或直接粘贴客户压价微信…',
          onInput: (e: Event) => {
            state.composerDraft = (e.target as HTMLTextAreaElement).value
            syncTriggerFromDraft()
            updateHeroDynamicOnly()
          },
          onKeydown: (e: KeyboardEvent) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSend()
            }
          },
        }, state.composerDraft),
        renderComposerToolbar({ isContrast }),
      ),
    )

    return h('div', { class: 'main-scroll centered' },
      h('div', { class: 'hero-stack' },
        h('div', { class: 'hero-head-block' },
          h('div', {
            class: 'hero-title-row',
            'data-slot-badge': '上游缺口 #2: EmptyHero 标题无公开 slot',
            'data-slot-gap': 'true',
          },
          icon('book', 26),
          h('span', null, isContrast ? '探索未至之境' : '今天先盯哪件事'),
          isContrast ? h('span', { class: 'hero-preview-pill' }, '预览版') : null,
          ),
          isContrast
            ? h('div', { class: 'contrast-bar' },
              h('span', null, '2026Q4 缺口 850 万 · 危险商机 4 · 破底线报价 1 · 看本周三问 →'),
            )
            : pulseRow,
        ),
        cardsBlock,
        h('div', { id: 'hero-dynamic-slot', style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          preflightEl,
          noModelEl,
        ),
        isContrast
          ? h('div', { class: 'contrast-legacy-foot' }, '只读不写回 · 账本 2026-12-20 · 演示数据（与下方「工作区内修改」冲突！）')
          : null,
        composer,
      ),
    )
  }

  function syncTriggerFromDraft() {
    const val = state.composerDraft
    const match = val.match(/(?:^|\s)([/@])([^\s]*)$/)
    if (match) {
      state.composerTrigger = { mode: match[1] as '/' | '@', query: match[2] ?? '' }
    } else {
      state.composerTrigger = null
    }
    updateTriggerMenuOnly()
  }

  function applyTriggerItem(item: ComposerTriggerItem) {
    state.composerTrigger = null
    if (item.kind === 'command') {
      if (item.value === '/sandbox') {
        state.composerDraft = state.composerDraft.replace(/(?:^|\s)\/[^\s]*$/, '').trim()
        openRightTab('sandbox')
        return
      }
      if (item.value === '/dossier') {
        state.composerDraft = state.composerDraft.replace(/(?:^|\s)\/[^\s]*$/, '').trim()
        openRightTab('dossier')
        return
      }
      if (item.value === '/ledger') {
        state.composerDraft = state.composerDraft.replace(/(?:^|\s)\/[^\s]*$/, '').trim()
        state.ledgerPopoverOpen = true
        render()
        return
      }
    }
    if (item.anchorId) {
      state.manualAnchorId = item.anchorId
      state.dismissedAutoAnchor = false
    }
    const re = /(?:^|\s)[/@][^\s]*$/
    if (re.test(state.composerDraft)) {
      state.composerDraft = state.composerDraft.replace(re, (m) => (m.startsWith(' ') ? ` ${item.value}` : item.value))
    } else {
      state.composerDraft = `${state.composerDraft}${state.composerDraft && !state.composerDraft.endsWith(' ') ? ' ' : ''}${item.value}`
    }
    render()
    root?.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')?.focus()
  }

  function renderTriggerMenuElement(): HTMLElement {
    const box = h('div', { id: 'composer-trigger-slot' })
    const trig = state.composerTrigger
    if (!trig) return box
    const items = buildComposerTriggers(trig.query, trig.mode, state.scenario, state.sessions)
    const groups = [...new Set(items.map((i) => i.group))]
    box.appendChild(h('div', {
      class: 'trigger-menu',
      role: 'listbox',
      'data-testid': 'composer-trigger-menu',
      'data-slot-badge': trig.mode === '/' ? 'ui-input-trigger (/ commands)' : 'ui-input-trigger (@ references)',
    },
    items.length === 0
      ? h('div', { class: 'dim', style: { padding: '10px 12px', fontSize: '12px' } }, '无匹配命令或业务对象')
      : groups.map((g) => h('div', null,
        h('div', { class: 'trigger-group-head' }, g),
        items.filter((i) => i.group === g).map((it) => h('button', {
          class: 'trigger-row',
          'data-testid': `trig-${it.id}`,
          onClick: () => applyTriggerItem(it),
        },
        icon(it.icon, 14),
        h('span', { class: 'trigger-row-title' }, it.title),
        it.alias ? h('span', { class: 'trigger-row-alias' }, it.alias) : null,
        h('span', { class: 'trigger-row-desc' }, it.description),
        )),
      )),
    ))
    return box
  }

  function updateTriggerMenuOnly() {
    const old = document.getElementById('composer-trigger-slot')
    if (old) old.replaceWith(renderTriggerMenuElement())
  }

  function renderComposerToolbar(opts: { isContrast?: boolean }): HTMLElement {
    const isContrast = Boolean(opts.isContrast)
    const permControl = isContrast || state.permissionUiMode === 'native-dropdown'
      ? h('button', {
        class: `perm-native-btn${isContrast ? ' conflict' : ''}`,
        'data-testid': 'perm-control',
        'data-slot-badge': 'conversation.input.permission',
        title: isContrast ? '致命矛盾：上方写只读不写回，这里却显示工作区内修改' : '切换为 read-only 并用锁定徽标可消除疑虑',
        onClick: () => showToast(isContrast ? '现状痛点：默认 workspace-write 与只读心智冲突' : '独立壳推荐锁死 read-only 静态徽标'),
      }, icon('lock', 12), isContrast ? '工作区内修改 ⌄' : '仅可查看 ⌄')
      : h('span', {
        class: 'perm-lock-pill',
        'data-testid': 'perm-lock-badge',
        'data-slot-badge': 'conversation.input.permission (locked)',
        title: '双层只读守卫已生效：仅读工作区、禁写工具，唯一写入为本地「快照/」。',
      }, icon('lock', 12), '只读保护')

    return h('div', { class: 'composer-toolbar' },
      h('button', {
        class: 'ct-icon-btn',
        'data-testid': 'composer-plus-btn',
        'aria-label': '打开命令与业务对象菜单',
        title: '打开命令与 @ 引用菜单（复用 DSH ui-input-trigger / ui-commands）',
        onClick: (e: Event) => {
          e.stopPropagation()
          state.composerTrigger = state.composerTrigger?.mode === '/' ? null : { mode: '/', query: '' }
          render()
          root?.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')?.focus()
        },
      }, icon('plus', 14)),
      permControl,
      h('div', { style: { flex: '1 1 auto' } }),
      h('button', {
        class: 'ct-text-btn',
        'data-testid': 'park-draft-btn',
        onClick: () => {
          const t = state.composerDraft.trim()
          if (!t) { showToast('输入框为空，无可暂存便签'); return }
          const a = getEffectiveAnchor()
          state.drafts.unshift({
            id: `d-${Date.now()}`,
            anchorId: a?.id ?? '',
            anchorLabel: a?.shortLabel ?? '',
            text: t,
            savedAt: new Date().toTimeString().slice(0, 5),
          })
          state.composerDraft = ''
          state.composerTrigger = null
          showToast('已存入左上 ⚡ 待发便签')
          render()
        },
      }, '暂存'),
      h('button', {
        class: `ct-model-btn${!state.selectedModel ? ' missing' : ''}`,
        onClick: () => {
          if (!state.selectedModel) {
            state.settingsOpen = true
            state.settingsSection = 'models'
          } else {
            showToast(`当前模型：${state.selectedModel}（可在设置切换）`)
          }
          render()
        },
      }, state.selectedModel || '请选择模型', icon('chev', 12)),
      h('button', {
        class: 'send-btn',
        'data-testid': 'send-btn',
        'aria-label': '发送',
        disabled: !state.composerDraft.trim() || !state.selectedModel,
        onClick: handleSend,
      }, icon('send', 15)),
    )
  }

  function updateHeroDynamicOnly() {
    const slot = document.getElementById('hero-dynamic-slot')
    const sendBtn = root?.querySelector<HTMLButtonElement>('[data-testid="send-btn"]')
    if (sendBtn) sendBtn.disabled = !state.composerDraft.trim() || !state.selectedModel
    if (!slot) return
    const isEmpty = isEmptyScenario(state.scenario)
    const effectiveAnchor = getEffectiveAnchor()
    const preflight = buildPastePreflight(state.composerDraft, state.scenario, effectiveAnchor)
    const preflightEl = !isEmpty && preflight
      ? h('div', { class: `preflight-strip${preflight.isBad ? ' bad' : ''}`, 'data-testid': 'paste-preflight' },
        h('strong', null, 'BigInt 即时预演：'),
        h('span', { class: 'tnum' }, `${preflight.baseMargin}(${preflight.baseVerdict}) → ${preflight.simLabel}：`),
        h('strong', { class: `tnum ${preflight.isBad ? 'danger' : 'warn'}` }, `${preflight.simMargin}(${preflight.simVerdict})`),
        preflight.stressNote ? h('span', { class: 'muted tnum' }, `· ${preflight.stressNote}`) : null,
        h('button', {
          'data-testid': 'preflight-open-sandbox',
          onClick: () => {
            const q = getQuoteList(state.scenario).find((item: any) => item.quoteId === preflight.quoteId) ?? getQuoteList(state.scenario)[0]
            if (q) state.sandbox = { ...buildSandboxFromQuote(q), ...preflight.patch }
            state.manualAnchorId = preflight.quoteId
            openRightTab('sandbox')
            showToast(`已将 ${preflight.simLabel} 带入右侧试算台`)
          },
        }, '带参数展开试算台 →'),
      )
      : null
    const noModelEl = state.scenario === 'no-model' && !state.selectedModel
      ? h('div', { class: 'no-model-hint' },
        h('span', null, '尚未配置对话模型（左侧护盾与右侧「报价试算 / 本单台账」仍可 100% 离线使用）。'),
        h('button', { onClick: () => { state.settingsOpen = true; state.settingsSection = 'models'; render() } }, '去配置模型'),
      )
      : null
    slot.replaceChildren(...[preflightEl, noModelEl].filter(Boolean) as Node[])
  }

  function renderActiveChatView(session: NonNullable<ReturnType<typeof getActiveSession>>): HTMLElement {
    return h('div', { style: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: '0' } },
      h('div', { class: 'main-scroll' },
        h('div', { class: 'chat-stream' },
          session.messages.map((m) => h('div', { class: `msg ${m.role}` },
            h('div', { class: 'msg-bubble' }, renderBoldLines(m.text)),
            m.toolCard
              ? h('div', { class: 'tool-card', 'data-slot-badge': `tool.call.toolview (${m.toolCard.toolName})` },
                h('div', { class: 'tc-head' },
                  h('strong', null, m.toolCard.title),
                  h('span', { class: 'hero-verdict warn' }, m.toolCard.confidence),
                  h('span', { class: 'dim tnum', style: { marginLeft: 'auto', fontSize: '11px' } }, m.toolCard.asOf),
                ),
                h('div', { class: 'tc-kv' },
            m.toolCard.rows.map((r) => h('div', { class: 'tc-cell' },
              h('div', { class: 'tc-label' }, r.label),
              h('div', { class: `tc-val tnum ${r.tone ?? ''}` }, r.value),
            )),
                ),
                m.toolCard.chips.length > 0
                  ? h('div', { class: 'chip-row' },
                    m.toolCard.chips.map((ch) => h('button', {
                      class: 'ev-chip',
                      'data-testid': `ev-chip-${ch.evidenceId}`,
                      onClick: () => openRightTab('evidence', { evidenceId: ch.evidenceId }),
                    }, icon('doc', 12), `${ch.file}${ch.locator ? ` · ${ch.locator}` : ''}`)),
                  )
                  : null,
              )
              : null,
          )),
        ),
      ),
      h('div', { style: { padding: '0 24px 16px' } },
        h('div', { class: 'composer-wrap' },
          renderTriggerMenuElement(),
          h('div', { class: 'composer-card' },
            h('textarea', {
              class: 'composer-input',
              style: { minHeight: '42px' },
              'data-testid': 'composer-input',
              placeholder: '继续追问此议题，键入 / 或 @ 调用命令与对象，或粘贴新条件…',
              onInput: (e: Event) => {
                state.composerDraft = (e.target as HTMLTextAreaElement).value
                syncTriggerFromDraft()
                const sendBtn = root?.querySelector<HTMLButtonElement>('[data-testid="send-btn"]')
                if (sendBtn) sendBtn.disabled = !state.composerDraft.trim() || !state.selectedModel
              },
              onKeydown: (e: KeyboardEvent) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              },
            }, state.composerDraft),
            renderComposerToolbar({}),
          ),
        ),
      ),
    )
  }

  function renderBriefView(): HTMLElement {
    if (isEmptyScenario(state.scenario)) {
      return h('div', { class: 'main-scroll centered' },
        h('div', { class: 'coldstart-banner', style: { maxWidth: '640px', width: '100%' } },
          h('div', null,
            h('h3', null, '本周三问暂不可用：未连接经营账本'),
            h('p', null, '放入「生意管家/」数据目录后自动生成，绝不显示演示数据或示例单号。'),
          ),
          h('button', { class: 'btn primary', onClick: () => { state.settingsOpen = true; state.settingsSection = 'deals-butler'; render() } }, '打开设置'),
        ),
      )
    }
    const fig = SNAPSHOT.overview.figures
    const deals = getOpportunityList(state.scenario).filter((o: any) => (o.health?.flaggedCount ?? 0) > 0)
    const q = getQuoteList(state.scenario)[0]
    return h('div', { class: 'main-scroll' },
      h('div', { class: 'brief-wrap' },
        h('div', { class: 'brief-q', style: { borderTop: '0', paddingTop: '4px' } },
          h('span', { class: 'brief-q-num' }, '01 · 钱够不够'),
          h('h2', { class: 'brief-q-ans tnum' }, `距 ${SNAPSHOT.quarter} 目标差 ${formatWanFromCents(fig.gapCents)}`),
          h('div', { class: 'coverage-bar' },
            h('span', { class: 'cov-signed', style: { flexGrow: String(fig.signedCents) } }),
            h('span', { class: 'cov-likely', style: { flexGrow: String(fig.highConfidenceCents) } }),
            h('span', { class: 'cov-gap', style: { flexGrow: String(fig.gapCents) } }),
          ),
          h('div', { class: 'muted tnum', style: { fontSize: '12.5px' } },
            `已签 ${formatWanFromCents(fig.signedCents)} · 高置信 ${formatWanFromCents(fig.highConfidenceCents)} · 目标 ${formatWanFromCents(fig.targetCents)}`,
          ),
        ),
        h('div', { class: 'brief-q' },
          h('span', { class: 'brief-q-num' }, '02 · 哪单要出事'),
          h('div', { class: 'deal-list' },
            deals.map((d: any) => h('div', { class: 'deal-row' },
              h('div', null,
                h('strong', null, d.name),
                h('div', { class: 'muted', style: { fontSize: '12px' } }, `${d.opportunityId} · ${d.stage} · ${formatWanFromCents(d.amountCents)}`),
              ),
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                h('span', { class: 'hero-verdict danger tnum' }, `${d.health.flaggedCount} 红灯`),
                h('button', {
                  class: 'btn',
                  onClick: () => {
                    const hit = state.sessions.find((s) => s.anchorId === d.opportunityId)
                    if (hit) { state.mainView = 'chat'; state.activeSessionId = hit.id; render() }
                    else openFreshChat(`请核查 ${d.opportunityId}（${d.name}）的风险证据`, d.opportunityId)
                  },
                }, '追问'),
              ),
            )),
          ),
        ),
        q
          ? h('div', { class: 'brief-q' },
            h('span', { class: 'brief-q-num' }, '03 · 这笔报价能不能接'),
            h('div', { class: 'deal-row' },
              h('div', null,
                h('strong', null, `江北机场 · ${q.quoteId}`),
                h('div', { class: 'muted tnum', style: { fontSize: '12px' } },
                  `报价 ${formatWanFromCents(q.inputs.quoteAmountCents)} · 真实毛利 ${formatBpsBig(BigInt(q.trueMarginBps))} · ${q.verdict}`,
                ),
              ),
              h('button', {
                class: 'btn primary',
                onClick: () => openRightTab('sandbox'),
              }, '打开试算台'),
            ),
          )
          : null,
      ),
    )
  }

  function renderRightbar(): HTMLElement | null {
    if (!state.rightExpanded) return null
    const isContrast = state.shellView === 'contrast'
    const currentTab = state.rightPaneTabs.find((t) => t.id === state.activeRightTabId) ?? state.rightPaneTabs[0]

    const renderPaneContent = (kind: RightTabKind) => {
      if (kind === 'guide') {
        if (isContrast) {
          return h('div', { class: 'guide-wrap' },
            h('div', { style: { textAlign: 'center', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '12px' } }, icon('compass', 38)),
            h('button', { class: 'guide-card', onClick: () => openRightTab('files') },
              h('span', { class: 'guide-icon amber' }, icon('folder', 18)),
              h('div', null,
                h('div', { class: 'guide-title' }, '工作区文件'),
                h('div', { class: 'guide-desc' }, '浏览会话工作区的文件'),
              ),
            ),
            h('button', {
              class: 'guide-card mark-red',
              'data-testid': 'contrast-terminal-card',
              'data-slot-badge': '待移除: ui-sidebar-terminal',
              onClick: () => showToast('红框病灶：对老板毫无意义且违背只读心智'),
            },
            h('span', { class: 'mark-tag red' }, '红框 · 零意义噪音'),
            h('span', { class: 'guide-icon blue' }, icon('terminal', 18)),
            h('div', null,
              h('div', { class: 'guide-title' }, '新建终端 ⌄'),
              h('div', { class: 'guide-desc' }, '在会话工作区运行命令 ^`'),
            ),
            ),
          )
        }
        const active = getActiveSession()
        return h('div', { class: 'guide-wrap', 'data-testid': 'rightbar-custom-guide', 'data-slot-badge': 'sidebar.right.tab.guide (standalone)' },
          h('div', { class: 'guide-kicker' }, active ? `伴读议题：${active.title}` : '伴读工作台 · 边问边算、边看边核'),
          h('button', { class: 'guide-card', 'data-testid': 'guide-open-dossier', onClick: () => openRightTab('dossier') },
            h('span', { class: 'guide-icon blue' }, icon('doc', 18)),
            h('div', null,
              h('div', { class: 'guide-title' }, '本单台账'),
              h('div', { class: 'guide-desc' }, '金额、健康度、红灯与全部可点原文证据，随左侧会话自动切换。'),
            ),
          ),
          h('button', { class: 'guide-card', 'data-testid': 'guide-open-sandbox', onClick: () => openRightTab('sandbox') },
            h('span', { class: 'guide-icon amber' }, icon('calc', 18)),
            h('div', null,
              h('div', { class: 'guide-title' }, '报价底线试算台'),
              h('div', { class: 'guide-desc' }, '左侧粘贴压价微信，右侧实时调价/质保/账期，一键把结论填回对话。'),
            ),
          ),
          h('button', { class: 'guide-card', 'data-testid': 'guide-open-files', onClick: () => openRightTab('files') },
            h('span', { class: 'guide-icon green' }, icon('folder', 18)),
            h('div', null,
              h('div', { class: 'guide-title' }, '原始资料库'),
              h('div', { class: 'guide-desc' }, `只读浏览 ${WORKSPACE_FILES.length} 份经营表、合同纪要与规则文件。`),
            ),
          ),
          h('div', { class: 'guide-foot' }, '已彻底移除终端入口与 Ctrl+` 快捷键 · 可点右上「分屏」双栏对照'),
        )
      }

      if (kind === 'dossier') {
        if (isEmptyScenario(state.scenario)) {
          return h('div', { class: 'coldstart-banner' }, h('div', null, h('h3', null, '尚无本单台账'), h('p', null, '连接数据目录后自动随会话同步。')))
        }
        const active = getActiveSession()
        const anchorId = active?.anchorId || state.manualAnchorId || ''
        const q = getQuoteList(state.scenario).find((item: any) => item.quoteId === anchorId)
        const o = getOpportunityList(state.scenario).find((item: any) => item.opportunityId === anchorId)
        const chips = collectEvidenceChipsForAnchor(anchorId, state.scenario)

        return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' }, 'data-testid': 'rightbar-dossier' },
          h('div', { class: 'sm-card' },
            h('div', { class: 'dim', style: { fontSize: '11px' } }, anchorId ? `当前锚定 · ${anchorId}` : '当前未锚定 · 本周三问速览'),
            h('strong', { style: { fontSize: '15px' } }, q ? `江北机场 · ${q.quoteId}` : o ? o.name : `${SNAPSHOT.quarter} 缺口 850 万`),
            h('div', { class: 'tc-kv' },
              q
                ? [
                  h('div', { class: 'tc-cell' }, h('div', { class: 'tc-label' }, '报价'), h('div', { class: 'tc-val tnum' }, formatWanFromCents(q.inputs.quoteAmountCents))),
                  h('div', { class: 'tc-cell' }, h('div', { class: 'tc-label' }, '真实毛利'), h('div', { class: 'tc-val tnum danger' }, formatBpsBig(BigInt(q.trueMarginBps)))),
                ]
                : o
                  ? [
                    h('div', { class: 'tc-cell' }, h('div', { class: 'tc-label' }, '金额'), h('div', { class: 'tc-val tnum' }, formatWanFromCents(o.amountCents))),
                    h('div', { class: 'tc-cell' }, h('div', { class: 'tc-label' }, '红灯'), h('div', { class: 'tc-val tnum warn' }, `${o.health.flaggedCount} 项`)),
                  ]
                  : [
                    h('div', { class: 'tc-cell' }, h('div', { class: 'tc-label' }, '已签'), h('div', { class: 'tc-val tnum' }, formatWanFromCents(SNAPSHOT.overview.figures.signedCents))),
                    h('div', { class: 'tc-cell' }, h('div', { class: 'tc-label' }, '缺口'), h('div', { class: 'tc-val tnum warn' }, formatWanFromCents(SNAPSHOT.overview.figures.gapCents))),
                  ],
            ),
            q ? h('button', { class: 'btn primary', onClick: () => openRightTab('sandbox') }, '在报价试算台调价') : null,
          ),
          o && Array.isArray(o.risks) && o.risks.length > 0
            ? h('div', { class: 'sm-card' },
              h('strong', { style: { fontSize: '12.5px' } }, `风险核查明细（${o.health.flaggedCount} 已发现 / ${o.health.unknownCount} 待核实）`),
              h('div', { class: 'risk-list', 'data-testid': 'dossier-risk-list' },
                o.risks.map((r: any) => h('div', { class: 'risk-item' },
                  h('div', { class: 'risk-item-head' },
                    h('span', { class: `risk-badge ${r.state === '已发现' ? 'found' : 'unknown'}` }, String(r.state ?? '待核实')),
                    h('strong', { style: { fontSize: '12px' } }, String(r.label ?? r.code ?? '')),
                    h('button', {
                      class: 'hero-side-btn',
                      style: { marginLeft: 'auto', opacity: '1' },
                      onClick: () => {
                        state.composerDraft = `请核查 ${o.opportunityId}（${o.name}）的「${r.label}」风险证据并给下一步补救建议。`
                        state.mainView = 'chat'
                        render()
                        root?.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')?.focus()
                      },
                    }, '追问'),
                  ),
                  r.reason ? h('div', { class: 'muted', style: { fontSize: '11.5px', lineHeight: '1.4' } }, String(r.reason)) : null,
                )),
              ),
            )
            : null,
          (() => {
            const sibs = anchorId ? state.sessions.filter((s) => s.anchorId === anchorId && s.id !== active?.id) : []
            if (sibs.length === 0) return null
            return h('div', { class: 'sm-card' },
              h('strong', { style: { fontSize: '12.5px' } }, `关联议题会话（${sibs.length}）`),
              sibs.map((sib) => h('button', {
                class: 'file-row',
                onClick: () => { state.mainView = 'chat'; state.activeSessionId = sib.id; render() },
              }, h('span', null, sib.title), h('span', { class: 'dim tnum', style: { fontSize: '10.5px' } }, sib.relativeTime))),
            )
          })(),
          h('div', { class: 'sm-card' },
            h('strong', { style: { fontSize: '12.5px' } }, `已验证原文证据（${chips.length} · 主表优先）`),
            h('div', { class: 'chip-row' },
              chips.map((ch) => h('button', {
                class: 'ev-chip',
                onClick: () => openRightTab('evidence', { evidenceId: ch.evidenceId }),
              }, icon('doc', 12), `${ch.file}${ch.locator ? ` · ${ch.locator}` : ''}`)),
            ),
          ),
        )
      }

      if (kind === 'sandbox') {
        if (isEmptyScenario(state.scenario)) {
          return h('div', { class: 'coldstart-banner' }, h('div', null, h('h3', null, '报价试算台待命'), h('p', null, '放入报价单数据后启用确定性 BigInt 试算。')))
        }
        return h('div', { id: 'sandbox-root', style: { display: 'flex', flexDirection: 'column', gap: '10px' }, 'data-testid': 'rightbar-sandbox' },
          renderSandboxInner(),
        )
      }

      if (kind === 'evidence') {
        const orig = state.activeEvidenceId ? ORIGINALS[state.activeEvidenceId] : null
        if (!orig) {
          return h('div', { class: 'coldstart-banner' }, h('div', null, h('h3', null, '未选择证据'), h('p', null, '点击对话工具卡或「本单台账」中的证据芯片查看原文高亮。')))
        }
        const excerpt = String(orig.excerpt ?? '')
        const bodyEl = typeof orig.content === 'string'
          ? h('pre', { class: 'pre-view' }, buildHighlightedOriginal(orig.content, excerpt))
          : orig.row && Array.isArray(orig.row.headers) && Array.isArray(orig.row.values)
            ? h('div', { class: 'sm-card', style: { gap: '6px' } },
              h('div', { class: 'dim', style: { fontSize: '11px' } }, '命中原表行'),
              h('div', { class: 'tc-kv', style: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } },
                orig.row.headers.map((col: string, i: number) => h('div', {
                  class: 'tc-cell',
                  style: { borderColor: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent)' },
                },
                h('div', { class: 'tc-label' }, String(col)),
                h('div', { class: 'tc-val tnum' }, String(orig.row.values[i] ?? '—')),
                )),
              ),
              excerpt ? h('div', { class: 'pop-boundary', style: { marginTop: '4px' } }, h('strong', null, '摘录校验：'), excerpt) : null,
            )
            : h('pre', { class: 'pre-view' }, buildHighlightedOriginal(JSON.stringify(orig, null, 2), excerpt))
        return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' }, 'data-testid': 'rightbar-evidence' },
          h('div', { class: 'sm-card' },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
              h('strong', null, String(orig.file ?? state.activeEvidenceId)),
              orig.file
                ? h('button', {
                  class: 'rb-chip',
                  'data-testid': 'evidence-split-source',
                  onClick: () => {
                    state.selectedFilePath = String(orig.file)
                    state.fileSearch = ''
                    state.fileViewMode = 'formatted'
                    state.rightSplit = true
                    state.secondaryRightTabKind = 'files'
                    render()
                  },
                }, '分屏对照原表')
                : null,
            ),
            h('div', { class: 'dim', style: { fontSize: '11.5px' } }, `${orig.locator ?? ''}${excerpt ? ' · 已核验原文摘录' : ''}`),
          ),
          bodyEl,
        )
      }

      // files: 真实 deals-workspace/生意管家 目录树 + 表格化/排版预览
      const q = state.fileSearch.trim().toLowerCase()
      const filtered = WORKSPACE_FILES.filter((f) => !q || f.path.toLowerCase().includes(q))
      const curFile = WORKSPACE_FILES.find((f) => f.path === state.selectedFilePath) ?? filtered[0] ?? WORKSPACE_FILES[0]
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' }, 'data-testid': 'rightbar-files' },
        h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
          h('input', {
            class: 'sb-search',
            style: { margin: '0', flex: '1 1 auto' },
            placeholder: `筛选 ${WORKSPACE_FILES.length} 份只读原件…`,
            value: state.fileSearch,
            onInput: (e: Event) => {
              state.fileSearch = (e.target as HTMLInputElement).value
              renderFilesListOnly()
            },
          }),
          h('button', {
            class: `rb-chip${state.fileViewMode === 'formatted' ? ' active' : ''}`,
            'data-testid': 'files-toggle-view',
            title: '正式插件复用 DSH ui-sidebar-documentpreview (Excel/CSV/Markdown/PDF)',
            onClick: () => {
              state.fileViewMode = state.fileViewMode === 'formatted' ? 'raw' : 'formatted'
              render()
            },
          }, state.fileViewMode === 'formatted' ? '排版视图' : '原始文本'),
        ),
        h('div', { id: 'files-list-box', style: { maxHeight: '150px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1px' } },
          ...renderFileRows(filtered),
        ),
        curFile
          ? h('div', { id: 'files-preview-box', style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
            renderFilePreviewInner(curFile),
          )
          : null,
      )
    }

    const tabsStrip = h('div', { class: 'rb-strip' },
      h('div', { class: 'rb-tabs', id: 'rb-tabs-strip' },
        state.rightPaneTabs.map((t) => h('button', {
          class: `rtab${currentTab?.id === t.id ? ' active' : ''}`,
          'data-testid': `rtab-${t.kind}`,
          onClick: () => { state.activeRightTabId = t.id; render() },
        },
        icon(t.kind === 'guide' ? 'compass' : t.kind === 'dossier' ? 'doc' : t.kind === 'sandbox' ? 'calc' : t.kind === 'files' ? 'folder' : 'doc', 12),
        t.title,
        t.kind === 'evidence'
          ? h('span', {
            class: 'rtab-close',
            role: 'button',
            'aria-label': '关闭原文高亮页签',
            onClick: (e: Event) => {
              e.stopPropagation()
              state.rightPaneTabs = state.rightPaneTabs.filter((x) => x.id !== t.id)
              if (state.activeRightTabId === t.id) {
                state.activeRightTabId = state.rightPaneTabs[0]?.id ?? 'tab-guide'
              }
              render()
            },
          }, icon('close', 10))
          : null,
        )),
      ),
      h('button', {
        class: 'sb-icon-btn',
        title: '开始导览页',
        onClick: () => openRightTab('guide'),
      }, icon('plus', 14)),
      h('button', {
        class: `sb-icon-btn${state.rightSplit ? ' active' : ''}`,
        'data-testid': 'rightbar-split-btn',
        title: state.rightSplit ? '退出双栏分屏' : '开启双栏分屏（例如试算台 + 原表）',
        onClick: () => {
          state.rightSplit = !state.rightSplit
          const cur = state.rightPaneTabs.find((t) => t.id === state.activeRightTabId)
          if (state.rightSplit && (!cur || cur.kind === 'guide')) {
            state.activeRightTabId = 'tab-sandbox'
            state.secondaryRightTabKind = 'files'
          }
          render()
        },
      }, icon('split', 14)),
      h('button', {
        class: 'sb-icon-btn',
        title: state.rightFullscreen ? '退出全屏' : '全屏展开',
        onClick: () => { state.rightFullscreen = !state.rightFullscreen; render() },
      }, icon('expand', 14)),
      h('button', {
        class: 'sb-icon-btn',
        'aria-label': '收起伴读台',
        onClick: () => { state.rightExpanded = false; state.rightFullscreen = false; render() },
      }, icon('close', 14)),
    )

    return h('aside', {
      class: `rightbar${state.rightSplit ? ' split' : ''}${state.rightFullscreen ? ' fullscreen' : ''}`,
      'data-testid': 'rightbar',
    },
    tabsStrip,
    h('div', { class: 'rb-body' },
      h('div', { class: 'rb-pane', 'data-slot-badge': `sidebar.right.pane.tab (${currentTab?.kind ?? 'guide'})` },
        renderPaneContent(currentTab?.kind ?? 'guide'),
      ),
      state.rightSplit
        ? h('div', { class: 'rb-pane', 'data-testid': 'rightbar-pane-secondary' },
          h('div', { class: 'rb-pane-head' },
            h('span', null, state.secondaryRightTabKind === 'files' ? '对照窗：原始资料库' : '对照窗：原文高亮'),
            h('button', {
              class: 'rb-chip',
              onClick: () => {
                state.secondaryRightTabKind = state.secondaryRightTabKind === 'files' ? 'evidence' : 'files'
                render()
              },
            }, '切到' + (state.secondaryRightTabKind === 'files' ? '原文' : '原件')),
          ),
          renderPaneContent(state.secondaryRightTabKind),
        )
        : null,
    ),
    )
  }

  function renderFilePreviewInner(f: any): DocumentFragment {
    const frag = document.createDocumentFragment()
    frag.appendChild(h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' } },
      h('span', { class: 'muted tnum', style: { fontSize: '11.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, `${f.path} · ${f.lines} 行 · 只读`),
      h('span', { class: 'dim', style: { fontSize: '10px', whiteSpace: 'nowrap' } }, f.ext === '.csv' ? '横滑看全列' : '原生：documentpreview'),
    ))
    if (state.fileViewMode === 'formatted' && f.ext === '.csv') {
      const tbl = parseCsvTable(String(f.preview ?? ''))
      if (tbl) {
        frag.appendChild(h('div', { class: 'csv-table-wrap', 'data-testid': 'csv-preview-table' },
          h('table', { class: 'csv-table' },
            h('thead', null, h('tr', null, tbl.headers.map((col) => h('th', null, col)))),
            h('tbody', null, tbl.rows.map((r) => h('tr', null, tbl.headers.map((_, i) => h('td', null, r[i] ?? ''))))),
          ),
        ))
        return frag
      }
    }
    if (state.fileViewMode === 'formatted' && f.ext === '.md') {
      const lines = String(f.preview ?? '').split(/\r?\n/)
      frag.appendChild(h('div', { class: 'md-view', 'data-testid': 'md-preview-view' },
        lines.map((line) => {
          const t = line.trim()
          if (!t) return null
          if (t.startsWith('#')) return h('h4', null, t.replace(/^#+\s*/, ''))
          if (t.startsWith('>')) return h('blockquote', null, renderBoldLines(t.replace(/^>\s*/, '')))
          if (/^[-*]\s+/.test(t)) return h('p', { style: { paddingLeft: '10px' } }, '• ', renderBoldLines(t.replace(/^[-*]\s+/, '')))
          return h('p', null, renderBoldLines(t))
        }),
      ))
      return frag
    }
    frag.appendChild(h('pre', { class: 'pre-view' }, String(f.preview ?? '')))
    return frag
  }

  function renderFileRows(files: readonly any[]): HTMLElement[] {
    return files.map((f) => h('button', {
      class: `file-row${state.selectedFilePath === f.path ? ' active' : ''}`,
      onClick: () => {
        state.selectedFilePath = f.path
        renderFilesListOnly()
        const box = document.getElementById('files-preview-box')
        if (box) box.replaceChildren(renderFilePreviewInner(f))
      },
    },
    h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, f.path),
    h('span', { class: 'dim tnum', style: { fontSize: '10.5px', flex: '0 0 auto' } }, `${f.lines}行`),
    ))
  }

  function renderFilesListOnly() {
    const box = document.getElementById('files-list-box')
    if (!box) return
    const q = state.fileSearch.trim().toLowerCase()
    const filtered = WORKSPACE_FILES.filter((f) => !q || f.path.toLowerCase().includes(q))
    box.replaceChildren(...renderFileRows(filtered))
  }

  function renderSandboxInner(): DocumentFragment {
    const frag = document.createDocumentFragment()
    const quotes = getQuoteList(state.scenario)
    const evalRes = computeSandboxEvaluation(state.sandbox, state.scenario)

    const fields = h('div', { class: 'sbx-field-grid' },
      ([
        ['quoteWan', '报价（万元）', '例 935'],
        ['personDays', '实施人天', '例 1200'],
        ['warrantyYears', '质保年限（年）', '0–10'],
        ['fundingDays', '垫资天数（天）', '0–730'],
        ['advancePct', '预付比例（%）', '0–100'],
      ] as const).map(([key, label, ph]) => h('label', { class: 'sbx-field' },
        h('span', null, label),
        h('input', {
          type: 'text',
          value: state.sandbox[key],
          placeholder: ph,
          'data-testid': `sbx-${key}`,
          onInput: (e: Event) => {
            state.sandbox[key] = (e.target as HTMLInputElement).value
            updateSandboxResultOnly()
          },
        }),
      )),
    )

    frag.appendChild(h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
      h('strong', { style: { fontSize: '13px' } }, `实时 BigInt 试算 · ${state.sandbox.quoteId || quotes[0]?.quoteId || ''}`),
      h('button', {
        class: 'rb-chip',
        onClick: () => {
          state.sandbox = buildSandboxFromQuote(quotes[0])
          render()
        },
      }, '重置原价'),
    ))
    const presets = buildSandboxPresets(evalRes)
    if (presets.length > 0) {
      frag.appendChild(h('div', { class: 'preset-row', 'data-testid': 'sbx-presets' },
        presets.map((p) => h('button', {
          class: 'preset-pill',
          'data-testid': `sbx-preset-${p.id}`,
          onClick: () => {
            state.sandbox = { ...state.sandbox, ...p.patch }
            render()
          },
        }, h('strong', null, p.label), h('span', { class: 'tnum' }, p.sublabel))),
      ))
    }
    frag.appendChild(fields)
    frag.appendChild(h('div', { id: 'sbx-result-zone', style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
      renderSandboxResultElement(evalRes),
    ))
    return frag
  }

  function renderSandboxResultElement(evalRes: ReturnType<typeof computeSandboxEvaluation>): HTMLElement {
    if (!evalRes.ok) {
      return h('div', { class: 'stress-box' }, `输入待修正：${evalRes.error}`)
    }
    const { result, rules } = evalRes
    const marginBps = Number(result.sim.costs.grossMarginBps ?? 0n)
    const pctPos = (bps: number) => Math.max(0, Math.min(100, ((bps + 1000) / 4000) * 100))
    const dotPos = pctPos(marginBps)
    const floorPos = pctPos(rules.floorMarginBps)
    const targetPos = pctPos(rules.targetMarginBps)
    const verdictTone = result.sim.verdict === '不能接' ? 'danger' : result.sim.verdict === '有条件接' ? 'warn' : 'success'
    const breakdown = buildCostBreakdown(evalRes)
    const mustList = result.sim.mustNegotiate ?? []

    return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '9px' } },
      h('div', { class: 'ruler-box' },
        h('div', { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' } },
          h('span', { class: `hero-big-num tnum ${verdictTone}`, 'data-testid': 'sbx-margin' }, formatBpsBig(result.sim.costs.grossMarginBps)),
          h('span', { class: `hero-verdict ${verdictTone}`, 'data-testid': 'sbx-verdict' }, `${result.sim.verdict} · 较原价 ${formatSignedBpsBig(result.marginDeltaBps)}`),
        ),
        h('div', { class: 'ruler-track' },
          h('span', { class: 'ruler-zone-bad', style: { width: `${floorPos}%` } }),
          h('span', { class: 'ruler-zone-warn', style: { left: `${floorPos}%`, width: `${Math.max(0, targetPos - floorPos)}%` } }),
          h('span', { class: 'ruler-zone-good', style: { left: `${targetPos}%`, right: '0' } }),
          h('span', { class: 'ruler-tick', style: { left: `${floorPos}%` } }),
          h('span', { class: 'ruler-tick-lbl floor tnum', style: { left: `${floorPos}%` } }, `底线${formatBpsBig(BigInt(rules.floorMarginBps))}`),
          h('span', { class: 'ruler-tick', style: { left: `${targetPos}%` } }),
          h('span', { class: 'ruler-tick-lbl target tnum', style: { left: `${targetPos}%` } }, `目标${formatBpsBig(BigInt(rules.targetMarginBps))}`),
          h('span', {
            class: `ruler-dot ${result.sim.verdict === '不能接' ? 'bad' : result.sim.verdict === '能接' ? 'good' : ''}`,
            style: { left: `${dotPos}%` },
          }),
          h('span', { class: 'ruler-dot-lbl tnum', style: { left: `${dotPos}%` } }, formatBpsBig(result.sim.costs.grossMarginBps)),
        ),
        h('div', { class: 'muted tnum', style: { fontSize: '11.5px' } },
          `利润变化：${formatSignedCentsBig(result.profitDeltaCents)} · 总成本 ${formatCentsBig(result.sim.costs.totalCostCents)}`,
        ),
      ),
      breakdown
        ? h('div', { class: 'cost-bar-wrap', 'data-testid': 'sbx-cost-breakdown' },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '11px' } },
            h('strong', null, '四维成本拆解（不含税收入）'),
            h('span', { class: 'muted tnum' }, formatCentsBig(breakdown.revenueExVatCents)),
          ),
          h('div', { class: 'cost-bar' },
            breakdown.segments.filter((seg) => seg.pct > 0).map((seg) => h('span', {
              class: `cost-seg ${seg.tone}`,
              style: { width: `${seg.pct}%` },
              title: `${seg.label}：${formatCentsBig(seg.cents)} (${seg.pct}%)`,
            })),
          ),
          h('div', { class: 'cost-legend' },
            breakdown.segments.map((seg) => h('div', { class: 'cost-leg-item' },
              h('span', { class: `cost-swatch ${seg.tone}` }),
              h('span', { class: 'muted' }, seg.label),
              h('span', { class: 'cost-leg-val tnum' }, formatWanFromCents(Number(seg.cents))),
            )),
          ),
        )
        : null,
      result.historyStress?.triggered
        ? h('div', { class: 'stress-box tnum' },
          `⚠ 防自欺提示：历史同类 ${formatPersonDays(result.historyStress.baselinePersonDays)} 人天，若按历史工时重算毛利仅 `,
          h('strong', { class: 'danger' }, `${formatBpsBig(result.historyStress.stressMarginBps)}（${result.historyStress.stressVerdict}）`),
          '。',
        )
        : null,
      mustList.length > 0
        ? h('div', { class: 'must-list', 'data-testid': 'sbx-must-negotiate' },
          h('strong', { style: { fontSize: '11.5px' } }, `必谈条款（${mustList.length} 项）`),
          mustList.map((item) => h('div', { class: 'must-item' },
            h('span', { class: 'must-tag' }, item.label),
            h('span', { class: 'muted' }, item.demand),
          )),
        )
        : null,
      h('button', {
        class: 'btn primary',
        'data-testid': 'sbx-handoff-btn',
        onClick: () => {
          const prompt = buildSandboxHandoffPrompt(evalRes)
          state.mainView = 'chat'
          state.composerDraft = prompt
          state.manualAnchorId = evalRes.quote.quoteId
          showToast('已预填至左侧对话草稿（不会自动发送）')
          render()
          root?.querySelector<HTMLTextAreaElement>('[data-testid="composer-input"]')?.focus()
        },
      }, '← 把试算结论填入左侧对话草稿'),
    )
  }

  function updateSandboxResultOnly() {
    const zone = document.getElementById('sbx-result-zone')
    if (!zone) return
    zone.replaceChildren(renderSandboxResultElement(computeSandboxEvaluation(state.sandbox, state.scenario)))
  }

  function renderPopovers(): HTMLElement[] {
    const out: HTMLElement[] = []

    if (state.quickLaunchOpen) {
      const isNarrow = window.innerWidth <= 760
      const top = isNarrow ? 100 : 58
      const left = isNarrow ? 12 : state.railCollapsed ? 64 : 256
      const quote = getQuoteList(state.scenario)[0]
      out.push(h('div', {
        class: 'popover',
        'data-testid': 'quick-launch-popover',
        role: 'menu',
        style: { top: `${top}px`, left: `${left}px` },
      },
      h('div', { class: 'pop-head' },
        h('strong', { style: { fontSize: '12.5px' } }, '快捷动作'),
        h('span', { class: 'dim', style: { fontSize: '11px' } }, '输入框键入 / 同样直达以下动作'),
      ),
      !isEmptyScenario(state.scenario) && quote
        ? h('button', {
          class: 'pop-item',
          'data-testid': 'ql-quote',
          onClick: () => {
            openFreshChat(`请调用 deals_quote 核查 ${quote.quoteId} 压价方案并列必谈条款。`, quote.quoteId)
            openRightTab('sandbox')
          },
        },
        icon('calc', 15),
        h('div', { class: 'pop-item-body' },
          h('div', { class: 'pop-item-title' }, `报价压价速算 · ${quote.quoteId}`),
          h('div', { class: 'pop-item-sub tnum' }, `江北机场 ${formatBpsBig(BigInt(quote.trueMarginBps))} 破底线，联动右栏试算`),
        ),
        h('span', { class: 'pop-kbd' }, '/sandbox'),
        )
        : null,
      h('button', {
        class: 'pop-item',
        'data-testid': 'ql-weekly',
        onClick: () => {
          const hit = state.sessions.find((s) => s.kind === 'overview')
          if (hit && !isEmptyScenario(state.scenario)) {
            state.mainView = 'chat'
            state.activeSessionId = hit.id
            state.quickLaunchOpen = false
            showToast('已命中本周未归档周检会话，避免重复新建')
            render()
          } else {
            openFreshChat('/deals-weekly 请按本周只读巡检口径，先调用 deals_scan，再给三问摘要。')
          }
        },
      },
      icon('doc', 15),
      h('div', { class: 'pop-item-body' },
        h('div', { class: 'pop-item-title' }, '本周三问周检'),
        h('div', { class: 'pop-item-sub' }, '优先复用本周未归档周检会话'),
      ),
      h('span', { class: 'pop-kbd' }, '/weekly'),
      ),
      h('button', {
        class: 'pop-item',
        onClick: () => {
          openFreshChat(isEmptyScenario(state.scenario) ? '' : SAMPLE_PASTE_WECHAT)
        },
      },
      icon('clip', 15),
      h('div', { class: 'pop-item-body' },
        h('div', { class: 'pop-item-title' }, '粘贴微信 / 会议纪要即查'),
        h('div', { class: 'pop-item-sub' }, '本地即时识别单号并预演毛利'),
      ),
      ),
      getVisibleDrafts().length > 0
        ? h('div', { style: { borderTop: '1px solid var(--dsw-alias-border-l1)', marginTop: '4px', paddingTop: '6px' } },
          h('div', { class: 'dim', style: { fontSize: '10.5px', padding: '0 8px 4px' } }, `待发便签（${getVisibleDrafts().length}）`),
          getVisibleDrafts().slice(0, 3).map((d) => h('button', {
            class: 'pop-item',
            onClick: () => {
              state.drafts = state.drafts.filter((x) => x.id !== d.id)
              openFreshChat(d.text, d.anchorId)
              showToast('已召回便签至草稿')
            },
          },
          icon('doc', 14),
          h('div', { class: 'pop-item-body' },
            h('div', { class: 'pop-item-title' }, d.anchorLabel || '未锚定草稿'),
            h('div', { class: 'pop-item-sub' }, d.text),
          ),
          )),
        )
        : null,
      ))
    }

    if (state.ledgerPopoverOpen) {
      const ledger = buildLedgerSummary(state)
      const rules = getEffectiveRules(state.scenario)
      const groups = buildSourceCoverageGroups(state.scenario)
      const isNarrow = window.innerWidth <= 760
      const bottom = isNarrow ? 96 : 14
      const left = isNarrow ? 12 : state.railCollapsed ? 64 : 256
      out.push(h('div', {
        class: 'popover',
        'data-testid': 'ledger-popover',
        role: 'dialog',
        'aria-label': '账本健康与信任护照',
        style: { bottom: `${bottom}px`, left: `${left}px` },
      },
      h('div', { class: 'pop-head' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
          h('span', { class: `status-dot ${ledger.tone}` }),
          h('strong', { style: { fontSize: '13px' } }, ledger.line1),
          h('span', { class: 'ro-pill' }, icon('lock', 10), '只读'),
        ),
        h('span', { class: 'dim', title: ledger.dirFull, style: { fontSize: '11px' } },
          `目录：${ledger.dirBase} · 最近核验 ${state.lastReadAt}${state.ledgerRefreshCount > 0 ? `（第 ${state.ledgerRefreshCount + 1} 次）` : ''}`,
        ),
      ),
      h('div', { class: 'passport-grid', 'data-testid': 'ledger-passport-grid' },
        groups.map((g) => h('button', {
          class: 'passport-cell',
          'data-testid': `passport-${g.id}`,
          onClick: () => {
            state.ledgerPopoverOpen = false
            state.fileSearch = g.filterQuery
            if (g.targetFile) state.selectedFilePath = g.targetFile
            state.fileViewMode = 'formatted'
            openRightTab('files')
          },
        },
        h('div', { class: 'passport-cell-top' }, h('span', null, g.label), h('strong', { class: 'tnum' }, String(g.count))),
        h('div', { class: 'passport-cell-sub' }, g.detail),
        )),
      ),
      h('div', { class: 'pop-kv' },
        ([
          ['毛利底线', formatBpsBig(BigInt(rules.quote.floorMarginBps))],
          ['目标毛利', formatBpsBig(BigInt(rules.quote.targetMarginBps))],
          ['高置信门槛', formatBpsBig(BigInt(rules.highConfidenceMinBps))],
        ] as const).map(([lbl, val]) => h('button', {
          class: 'pop-kv-cell',
          title: '点击在原生设置中调整口径预览',
          onClick: () => {
            state.ledgerPopoverOpen = false
            state.settingsOpen = true
            state.settingsSection = 'deals-butler'
            render()
          },
        }, h('div', { class: 'pop-kv-lbl' }, lbl), h('div', { class: 'pop-kv-val tnum' }, val))),
      ),
      h('div', { class: 'pop-foot-actions' },
        h('button', {
          class: 'btn primary',
          'data-testid': 'ledger-refresh-btn',
          onClick: () => {
            state.ledgerRefreshCount += 1
            state.lastReadAt = new Date().toTimeString().slice(0, 5)
            showToast(`已重读账本（${ledger.readCount} 份核验通过，零写回）`)
            render()
          },
        }, icon('refresh', 12), '重读账本'),
        h('button', {
          class: 'btn',
          'data-testid': 'open-deals-settings-btn',
          onClick: () => {
            state.ledgerPopoverOpen = false
            state.settingsOpen = true
            state.settingsSection = 'deals-butler'
            render()
          },
        }, '生意管家设置'),
        h('button', {
          class: 'btn',
          onClick: () => { state.ledgerPopoverOpen = false; state.mainView = 'brief'; render() },
        }, '本周三问'),
      ),
      h('button', {
        class: 'pop-item',
        style: { padding: '5px 6px', fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)' },
        onClick: () => { state.ledgerBoundaryExpanded = !state.ledgerBoundaryExpanded; render() },
      }, icon('shield', 13), h('span', null, state.ledgerBoundaryExpanded ? '收起 V0.1 只读边界承诺 ▴' : '查看 V0.1 只读边界承诺 ▾')),
      state.ledgerBoundaryExpanded
        ? h('div', { class: 'pop-boundary' },
          '• 只读：CRM / 财务 / 邮箱 / 报价表与会议纪要均零写回。',
          h('br'),
          '• 唯一本地写入：受控周快照「快照/」。',
          h('br'),
          '• 不生成对外文件，不自动创建 schedule，不自动归档会话。',
        )
        : null,
      ))
    }

    if (state.sessionContextMenu) {
      const ctxSess = state.sessions.find((s) => s.id === state.sessionContextMenu?.sessionId)
      if (ctxSess) {
        const left = Math.min(state.sessionContextMenu.x, window.innerWidth - 216)
        const top = Math.min(state.sessionContextMenu.y, window.innerHeight - 160)
        out.push(h('div', {
          class: 'ctx-menu',
          role: 'menu',
          'data-testid': 'session-context-menu',
          style: { left: `${left}px`, top: `${top}px` },
        },
        h('button', {
          class: 'ctx-item',
          onClick: () => {
            state.mainView = 'chat'
            state.activeSessionId = ctxSess.id
            state.sessionContextMenu = null
            openRightTab('dossier')
          },
        }, icon('doc', 13), '打开本单台账'),
        h('button', {
          class: 'ctx-item',
          onClick: () => {
            state.mainView = 'chat'
            state.activeSessionId = ctxSess.id
            state.sessionContextMenu = null
            openRightTab('sandbox')
          },
        }, icon('calc', 13), '打开报价试算台'),
        h('button', {
          class: 'ctx-item',
          onClick: () => {
            state.sessionContextMenu = null
            openRightTab('files')
          },
        }, icon('folder', 13), '查看原文资料'),
        h('button', {
          class: 'ctx-item',
          onClick: () => {
            if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(ctxSess.title)
            state.sessionContextMenu = null
            showToast(`已复制议题：${ctxSess.title}`)
            render()
          },
        }, icon('clip', 13), '复制议题名称'),
        ))
      }
    }

    if (state.accountMenuOpen) {
      out.push(h('div', {
        class: 'popover',
        style: { bottom: '50px', left: state.railCollapsed ? '62px' : '12px', width: '220px' },
      },
      h('button', {
        class: 'pop-item',
        onClick: () => { state.accountMenuOpen = false; state.settingsOpen = true; state.settingsSection = 'deals-butler'; render() },
      }, icon('gear', 14), h('span', { class: 'pop-item-title' }, '设置（含生意管家）')),
      h('button', {
        class: 'pop-item',
        onClick: () => { state.accountMenuOpen = false; showToast('已保留 DeepSeek 账号 OAuth 登录通道') },
      }, icon('book', 14), h('span', { class: 'pop-item-title' }, '登录 DeepSeek 账号')),
      ))
    }

    if (anchorMenuOpen) {
      const opts = buildAnchorOptions(state.scenario)
      out.push(h('div', {
        class: 'popover',
        style: { top: '180px', left: '50%', transform: 'translateX(-50%)', width: '320px' },
      },
      h('div', { class: 'pop-head' }, h('strong', { style: { fontSize: '12px' } }, '选择锚定对象（可选）')),
      h('button', {
        class: 'pop-item',
        onClick: () => { state.manualAnchorId = ''; anchorMenuOpen = false; render() },
      }, h('span', { class: 'pop-item-title' }, '自动识别（推荐）')),
      opts.map((o) => h('button', {
        class: 'pop-item',
        onClick: () => { state.manualAnchorId = o.id; state.dismissedAutoAnchor = false; anchorMenuOpen = false; render() },
      },
      h('div', null,
        h('div', { class: 'pop-item-title' }, o.label),
        h('div', { class: 'pop-item-sub' }, o.meta),
      ),
      )),
      ))
    }

    return out
  }

  function renderSettingsModal(): HTMLElement | null {
    if (!state.settingsOpen) return null
    const navItems: { id: PrototypeState['settingsSection']; label: string; icon: string }[] = [
      { id: 'deals-butler', label: '生意管家', icon: 'shield' },
      { id: 'general', label: '通用', icon: 'gear' },
      { id: 'models', label: '模型', icon: 'bolt' },
      { id: 'archived', label: '已归档会话', icon: 'folder' },
    ]
    const renderBody = () => {
      if (state.settingsSection === 'deals-butler') {
        const preview = computeRulesPreview(state.rulesDraft)
        return [
          h('div', { class: 'sm-card' },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
              h('strong', { style: { fontSize: '13px' } }, '数据目录与只读护盾状态'),
              h('button', {
                class: 'btn',
                onClick: () => showToast('正式插件接入 DSH 原生 directory.browser Factory（本机弹系统选择器）'),
              }, icon('folder', 13), '选择目录…'),
            ),
            h('div', { class: 'muted', style: { fontSize: '12.5px' } },
              isEmptyScenario(state.scenario)
                ? '当前未挂载目录：请将公司「生意管家/」文件夹设为工作区并重启或点击重读。'
                : '当前目录：deals-workspace/生意管家（双层只读守卫已生效：仅读工作区、禁写工具）。',
            ),
            h('div', { class: 'dim', style: { fontSize: '11px' } }, '技术支撑：dsh-resource://deals-ledger（共享订阅） · @deepseek-ai/dsh-host-directory-picker-auto'),
          ),
          h('div', { class: 'sm-card' },
            h('strong', { style: { fontSize: '13px' } }, '经营底线规则预览（复用真实 rules-core.ts · 仅导出增量 JSON）'),
            h('div', { class: 'sbx-field-grid', style: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' } },
              ([
                ['highConfPct', '高置信门槛（%）'],
                ['floorPct', '毛利底线（%）'],
                ['targetPct', '目标毛利（%）'],
              ] as const).map(([key, label]) => h('label', { class: 'sbx-field' },
                h('span', null, label),
                h('input', {
                  type: 'text',
                  value: state.rulesDraft[key],
                  'data-testid': `rules-${key}`,
                  onInput: (e: Event) => {
                    state.rulesDraft[key] = (e.target as HTMLInputElement).value
                    updateRulesPreviewOnly()
                  },
                }),
              )),
            ),
            h('div', { id: 'rules-preview-zone', style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
              renderRulesPreviewElement(preview),
            ),
          ),
        ]
      }
      if (state.settingsSection === 'models') {
        return [
          h('div', { class: 'sm-card' },
            h('strong', { style: { fontSize: '13px' } }, '对话模型接入'),
            h('div', { class: 'muted', style: { fontSize: '12.5px' } }, '支持 API Key 直连或 DeepSeek 账号登录（若选择底栏「纯 ⚙ 设置」模式，则仅保留 API Key 接入）。'),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
              h('button', {
                class: `btn${state.selectedModel === 'DeepSeek-V3' ? ' primary' : ''}`,
                onClick: () => { state.selectedModel = 'DeepSeek-V3'; showToast('已选中 DeepSeek-V3'); render() },
              }, '使用 DeepSeek-V3'),
              h('button', {
                class: `btn${!state.selectedModel ? ' primary' : ''}`,
                onClick: () => { state.selectedModel = ''; showToast('已模拟未配置模型态'); render() },
              }, '模拟未配置'),
            ),
          ),
        ]
      }
      return [
        h('div', { class: 'sm-card' },
          h('strong', { style: { fontSize: '13px' } }, navItems.find((n) => n.id === state.settingsSection)?.label ?? ''),
          h('div', { class: 'muted', style: { fontSize: '12.5px' } }, '沿用 DSH 原生 Settings 824×800 弹窗壳；仅新增左侧一级「生意管家」页签。'),
        ),
      ]
    }

    return h('div', {
      class: 'modal-backdrop',
      'data-testid': 'settings-modal',
      onClick: (e: Event) => {
        if (e.target === e.currentTarget) {
          state.settingsOpen = false
          render()
          lastTriggerEl?.focus()
        }
      },
    },
    h('div', { class: 'settings-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '设置' },
      h('nav', { class: 'sm-nav' },
        h('div', { class: 'sm-nav-title' }, '设置'),
        navItems.map((n) => h('button', {
          class: `sm-nav-btn${state.settingsSection === n.id ? ' active' : ''}`,
          'data-testid': `sm-nav-${n.id}`,
          onClick: () => { state.settingsSection = n.id; render() },
        }, icon(n.icon, 15), h('span', null, n.label))),
      ),
      h('div', { class: 'sm-body' },
        h('div', { class: 'sm-head' },
          h('h2', null, navItems.find((n) => n.id === state.settingsSection)?.label ?? '设置'),
          h('button', {
            class: 'sb-icon-btn',
            'aria-label': '关闭设置',
            onClick: () => { state.settingsOpen = false; render(); lastTriggerEl?.focus() },
          }, icon('close', 16)),
        ),
        ...renderBody(),
      ),
    ),
    )
  }

  function renderRulesPreviewElement(preview: ReturnType<typeof computeRulesPreview>): HTMLElement {
    return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
      preview.errors.length > 0 ? h('div', { class: 'stress-box' }, preview.errors.join('；')) : null,
      preview.targetBelowFloor ? h('div', { class: 'stress-box' }, '⚠ 校验提醒：目标毛利低于毛利底线，请核对口径后再保存。') : null,
      h('pre', { class: 'pre-view', 'data-testid': 'rules-json-out', style: { maxHeight: '280px', minHeight: '220px' } }, preview.json),
      h('div', { style: { display: 'flex', gap: '8px' } },
        h('button', {
          class: 'btn primary',
          onClick: () => {
            if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(preview.json)
            showToast('已复制增量 规则.json（V0.1 只读，不自动覆盖硬盘）')
          },
        }, '复制增量 规则.json'),
      ),
    )
  }

  function updateRulesPreviewOnly() {
    const zone = document.getElementById('rules-preview-zone')
    if (!zone) return
    zone.replaceChildren(renderRulesPreviewElement(computeRulesPreview(state.rulesDraft)))
  }

  function render() {
    document.documentElement.setAttribute('data-theme', state.theme)
    const shell = h('div', { class: `app-shell${state.slotXray ? ' xray' : ''}` },
      renderReviewBar(),
      h('div', { class: 'workspace-frame' },
        renderSidebar(),
        renderMainColumn(),
        renderRightbar(),
      ),
      ...renderPopovers(),
      renderSettingsModal(),
    )
    root!.replaceChildren(shell)
    const activeRtab = root!.querySelector<HTMLElement>('.rtab.active')
    activeRtab?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
    renderToastOnly()
  }

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null
    if (!target) return
    if (target.closest('.popover, .ctx-menu, .trigger-menu, [data-testid="quick-launch-btn"], [data-testid="ledger-dock-btn"], [data-testid="footer-settings-btn"], [data-testid="hero-anchor-btn"], [data-testid="composer-plus-btn"]')) return
    if (state.quickLaunchOpen || state.ledgerPopoverOpen || state.accountMenuOpen || anchorMenuOpen || state.composerTrigger || state.sessionContextMenu) {
      closePopovers()
    }
  })

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    if (state.settingsOpen) {
      state.settingsOpen = false
      render()
      lastTriggerEl?.focus()
    } else if (state.quickLaunchOpen || state.ledgerPopoverOpen || state.accountMenuOpen || anchorMenuOpen || state.composerTrigger || state.sessionContextMenu) {
      closePopovers(true)
    } else if (state.rightFullscreen) {
      state.rightFullscreen = false
      render()
    } else if (state.rightExpanded) {
      state.rightExpanded = false
      render()
    }
  })

  window.addEventListener('resize', () => {
    if (window.innerWidth > 760 && mobileSidebarOpen) {
      mobileSidebarOpen = false
      render()
    }
  })

  render()
}
