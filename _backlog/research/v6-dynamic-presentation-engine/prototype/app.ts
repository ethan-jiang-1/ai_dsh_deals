/**
 * V6 Interactive Offline HTML Baseline Shell:
 * Demonstrates the SAME declarative 8-widget renderer across:
 * 1. Full Decision Desk (`conversation.view`) — narrow dual-sidebar vs wide canvas
 * 2. Chat Stream (`tool.call.toolview`) — paste ANY ad-hoc deal text, watch 3-tier Guaranteed Match + BigInt calculation + 1-click jump to Decision Desk
 * 3. Side-by-Side Comparison (`sidebar.right.pane.tab`) — compare any two deals simultaneously
 * Plus: native `ask_user_question` clarification preview, verified original evidence modal, and `PresentationSpecV2` JSON + `规则.json` blueprint inspector!
 */
import {
  compilePresentationSpec,
  parseAdHocDealText,
  validatePresentationSpec,
  type ArchetypeId,
  type DealEvidenceItem,
  type DealRecord,
  type DealUnknownItem,
  type PresentationSpecV2,
} from './economics-core.ts'
import { buildV6DealDeck } from './samples.ts'
import { esc, renderPresentationCanvas } from './widgets.ts'

type SurfaceMode = 'desk' | 'chat' | 'compare'

const PASTE_PRESETS = [
  {
    id: 'paste-trade',
    label: '粘贴·医疗设备贸易单',
    text: '刚谈了一单医疗超声设备分销，含税卖价 600 万，上游 BOM 进货价 515 万，客户要求 150 天回款，厂商只给 30 天账期，渠道经理口头说给 3% 返点。',
  },
  {
    id: 'paste-saas',
    label: '粘贴·连锁 SaaS 订阅单',
    text: '连锁餐饮 220 家门店智慧巡检 SaaS，意向签 2 年，预计合同额 160 万，客户要求折让 35%，一次性上线费只肯给 8 万，要求满 1 年可无责解约。',
  },
  {
    id: 'paste-tail',
    label: '粘贴·全新未知长尾单（测兜底）',
    text: '新业务探索：给消费品品牌做直播间联营分润，预计佣金收入 180 万，我方先垫付 55 万投流费，外加驻场主播成本待核实，还没谈回款周期。',
  },
] as const

export function mountPresentationEngineV6(root: HTMLElement): void {
  const deck = buildV6DealDeck()
  let adHocDeal: DealRecord | null = null
  let activeDealId = deck[0].dealId
  let compareRightId = deck[5].dealId // Default compare #1 Real Delivery vs #6 Composite Mega
  let surface: SurfaceMode = 'desk'
  let theme: 'light' | 'dark' = 'light'
  let showRightRail = true
  let pasteInput = PASTE_PRESETS[2].text

  // Per-deal interactive lever patches & optional manual lens override
  const patchesByDeal: Record<string, Record<string, number>> = {}
  const lensByDeal: Record<string, ArchetypeId | null> = {}
  const askResolvedByDeal: Record<string, string> = {}

  // Modal state
  let modalEvidence: DealEvidenceItem | null = null
  let modalSpecInspector = false
  let modalAskItem: { dealId: string; unknown: DealUnknownItem } | null = null

  function allDeals(): DealRecord[] {
    return adHocDeal ? [adHocDeal, ...deck] : deck
  }

  function getDeal(id: string): DealRecord {
    return allDeals().find((d) => d.dealId === id) ?? deck[0]
  }

  function getSpec(deal: DealRecord): PresentationSpecV2 {
    return compilePresentationSpec(deal, patchesByDeal[deal.dealId] ?? {}, lensByDeal[deal.dealId] ?? null)
  }

  function renderModal(activeSpec: PresentationSpecV2): string {
    if (modalEvidence) {
      return `
        <div class="v6-modal-backdrop" data-action="close-modal">
          <div class="v6-modal" data-stop-prop="1" data-testid="v6-evidence-modal">
            <div class="v6-card-head">
              <div>
                <h3 class="v6-card-title">原文证据核验 · ${esc(modalEvidence.file)}</h3>
                <div class="v6-card-sub">坐标：${esc(modalEvidence.locator)} · ID：${esc(modalEvidence.evidenceId)}</div>
              </div>
              <button type="button" class="v6-btn" data-action="close-modal">关闭</button>
            </div>
            <pre class="v6-code">${esc(modalEvidence.fullText ?? modalEvidence.excerpt)}</pre>
          </div>
        </div>
      `
    }

    if (modalSpecInspector) {
      const validation = validatePresentationSpec(activeSpec)
      const wireSize = JSON.stringify(activeSpec).length
      const specJson = JSON.stringify(activeSpec, null, 2)
      const blueprintJson = JSON.stringify(activeSpec.blueprintSnippet, null, 2)
      return `
        <div class="v6-modal-backdrop" data-action="close-modal">
          <div class="v6-modal" data-stop-prop="1" data-testid="v6-spec-modal">
            <div class="v6-card-head v6-modal-head">
              <div style="min-width:0;flex:1;">
                <h3 class="v6-card-title">DSH 协议透视：PresentationSpecV2 & 只读规则蓝图片段</h3>
                <div class="v6-card-sub">
                  白名单校验：${validation.ok ? '✓ 通过 (8 积木白名单)' : `✗ ${validation.errors.join('; ')}`}
                  · 紧凑载荷体积：<span class="v6-tabular">${wireSize}</span> 字符（远低于 ToolResult.meta 16KB 预算，tool-result-pruner 不裁剪）
                </div>
              </div>
              <button type="button" class="v6-btn" data-action="close-modal">关闭</button>
            </div>
            <div>
              <strong style="font-size:12px;">1. 可复制到 &lt;dataDir&gt;/规则.json 的只读单型蓝图片段（不自动写盘）</strong>
              <pre class="v6-code" style="margin-top:6px;">${esc(blueprintJson)}</pre>
            </div>
            <div>
              <strong style="font-size:12px;">2. 实时生成的 PresentationSpecV2（经 ToolResult.meta / dealsCanvas 投影流转）</strong>
              <pre class="v6-code" style="margin-top:6px;max-height:280px;">${esc(specJson)}</pre>
            </div>
          </div>
        </div>
      `
    }

    if (modalAskItem && modalAskItem.unknown.askPrompt) {
      const p = modalAskItem.unknown.askPrompt
      const prev = askResolvedByDeal[modalAskItem.dealId]
      return `
        <div class="v6-modal-backdrop" data-action="close-modal">
          <div class="v6-modal" data-stop-prop="1" data-testid="v6-ask-modal">
            <div class="v6-card-head">
              <div>
                <span class="v6-tag is-brand">DSH 原生 dsh-tool-ask-user 交互模拟</span>
                <h3 class="v6-card-title" style="margin-top:6px;">${esc(p.header)} · ${esc(modalAskItem.unknown.field)}</h3>
              </div>
              <button type="button" class="v6-btn" data-action="close-modal">取消</button>
            </div>
            <p style="margin:0;font-size:13px;">${esc(p.question)}</p>
            <div style="display:grid;gap:8px;">
              ${p.options.map((opt) => `
                <button type="button" class="v6-ask-option ${prev === opt.label ? 'is-selected' : ''}" data-action="answer-ask" data-answer="${esc(opt.label)}">
                  <strong>${esc(opt.label)}</strong>
                  <span>${esc(opt.description)}</span>
                </button>
              `).join('')}
            </div>
            <div class="v6-card-note">在真实 DSH 会话中，此卡片由 <code>dsh-user-questions</code> 原生渲染并支持计时/延期续答，无需本插件重复造弹窗。</div>
          </div>
        </div>
      `
    }

    return ''
  }

  function renderRightRail(activeSpec: PresentationSpecV2, deal: DealRecord): string {
    const validation = validatePresentationSpec(activeSpec)
    const sizeChars = JSON.stringify(activeSpec).length
    const resolvedAsk = askResolvedByDeal[deal.dealId]
    return `
      <aside class="v6-right" data-testid="v6-right-rail">
        <div class="v6-right-head">
          <strong>V6 引擎遥测与 DSH 原生接线</strong>
          <span class="v6-tag ${validation.ok ? 'is-success' : 'is-danger'}">${validation.ok ? 'IR 合法' : 'IR 异常'}</span>
        </div>

        <div class="v6-card" style="padding:11px 12px;box-shadow:none;">
          <strong style="font-size:12px;">3 段必中路由器命中轨迹</strong>
          <div class="v6-badge-row">
            <span class="v6-tag is-brand">${esc(activeSpec.routing.shortLabel)}</span>
            <span class="v6-tag ${activeSpec.routing.matchStage === 'fallback' ? 'is-warn' : 'is-success'}">阶段：${esc(activeSpec.routing.matchStage)}</span>
          </div>
          <ul style="margin:0;padding-left:16px;font-size:11.5px;color:var(--dbt-muted);display:grid;gap:3px;">
            ${activeSpec.routing.matchedSignals.map((s) => `<li>${esc(s)}</li>`).join('')}
          </ul>
        </div>

        <div class="v6-card" style="padding:11px 12px;box-shadow:none;">
          <strong style="font-size:12px;">本次装配的画布积木（${activeSpec.widgets.length}/8）</strong>
          <div class="v6-badge-row">
            ${activeSpec.widgets.map((w) => `<span class="v6-tag is-neutral">${esc(w.kind)}</span>`).join('')}
          </div>
          <div style="font-size:11px;color:var(--dbt-muted);">
            载荷 <span class="v6-tabular">${sizeChars}</span> chars · 零浮点 BigInt · 零外部请求
          </div>
        </div>

        <div class="v6-card" style="padding:11px 12px;box-shadow:none;">
          <strong style="font-size:12px;">DSH 0.3.0-rc.4 实码落点</strong>
          <div style="font-size:11.5px;color:var(--dbt-muted);display:grid;gap:5px;">
            <div>• <strong>后台枢纽</strong>：<code>tool/result.meta</code> 持久化（pruner 不截断）</div>
            <div>• <strong>实时同步</strong>：<code>ctx.sessionProjections</code>（<code>dealsCanvas</code>, <code>summary:false</code>）</div>
            <div>• <strong>跨视图跳</strong>：<code>uiConversation.views.accepts</code> 接收聚焦直跳</div>
            <div>• <strong>缺参澄清</strong>：<code>dsh-tool-ask-user</code> 原生交互</div>
          </div>
          <button type="button" class="v6-btn v6-btn-outline" data-action="open-spec-modal">查看 IR 协议 & 规则蓝图片段</button>
        </div>

        ${resolvedAsk ? `
          <div class="v6-card" style="padding:10px 12px;box-shadow:none;border-color:var(--dbt-success);">
            <strong style="font-size:12px;color:var(--dbt-success);">✓ 已记录老板澄清回答</strong>
            <div style="font-size:12px;">${esc(resolvedAsk)}</div>
          </div>
        ` : ''}
      </aside>
    `
  }

  function render(): void {
    document.documentElement.setAttribute('data-theme', theme)
    const deals = allDeals()
    const currentDeal = getDeal(activeDealId)
    const activeSpec = getSpec(currentDeal)

    const centerHtml = surface === 'desk'
      ? renderPresentationCanvas(activeSpec, 'full')
      : surface === 'chat'
        ? (() => {
            const chatDeal = adHocDeal ?? currentDeal
            const chatSpec = getSpec(chatDeal)
            return `
              <div class="v6-chat-stream" data-testid="v6-chat-surface">
                <div class="v6-chat-intake">
                  <div class="v6-card-head">
                    <div>
                      <h3 class="v6-card-title">丢一段真实微信/标书/口述单子，现场测试「3 段必中路由 + 零心算工具渲染」</h3>
                      <div class="v6-card-sub">无论输入贸易、SaaS、OEM、驻场还是完全没见过的新业态，100% 保证命中 6 类基底之一</div>
                    </div>
                  </div>
                  <div class="v6-chip-row">
                    ${PASTE_PRESETS.map((p) => `<button type="button" class="v6-mini-chip" data-action="fill-paste" data-paste-id="${esc(p.id)}">${esc(p.label)}</button>`).join('')}
                  </div>
                  <textarea class="v6-textarea" id="v6-paste-input" data-testid="v6-paste-input">${esc(pasteInput)}</textarea>
                  <div style="display:flex;justify-content:flex-end;gap:8px;">
                    <button type="button" class="v6-btn v6-btn-primary" data-action="run-adhoc-paste" data-testid="v6-run-paste-btn">运行 deals_analyze_deal 确定性算账</button>
                  </div>
                </div>

                <div class="v6-bubble-user">
                  ${esc(chatDeal.sourceChannel === 'chat-adhoc' ? (chatDeal.evidence[0]?.fullText ?? chatDeal.title) : `帮我看下「${chatDeal.title}」能不能接，死穴在哪？`)}
                </div>

                <div class="v6-bubble-assistant">
                  <div class="v6-tool-badge">⚙ tool.call.toolview · deals_analyze_deal → meta.presentationSpec (schemaVersion: 2 · ${esc(chatSpec.routing.shortLabel)})</div>
                  ${renderPresentationCanvas(chatSpec, 'toolview')}
                  <p style="margin:0;font-size:13px;">${esc(chatSpec.headline)}</p>
                </div>
              </div>
            `
          })()
        : (() => {
            const leftDeal = currentDeal
            const rightDeal = getDeal(compareRightId)
            const leftSpec = getSpec(leftDeal)
            const rightSpec = getSpec(rightDeal)
            return `
              <div class="v6-compare-grid" data-testid="v6-compare-surface">
                <div class="v6-compare-col">
                  <div class="v6-card-head">
                    <strong>左栏对照（${esc(leftSpec.routing.shortLabel)}）</strong>
                    <select class="v6-select" data-action="compare-left">
                      ${deals.map((d) => `<option value="${esc(d.dealId)}" ${d.dealId === leftDeal.dealId ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}
                    </select>
                  </div>
                  ${renderPresentationCanvas(leftSpec, 'sidebar')}
                </div>
                <div class="v6-compare-col">
                  <div class="v6-card-head">
                    <strong>右栏对照（${esc(rightSpec.routing.shortLabel)}）</strong>
                    <select class="v6-select" data-action="compare-right">
                      ${deals.map((d) => `<option value="${esc(d.dealId)}" ${d.dealId === rightDeal.dealId ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}
                    </select>
                  </div>
                  ${renderPresentationCanvas(rightSpec, 'sidebar')}
                </div>
              </div>
            `
          })()

    root.innerHTML = `
      <div class="v6-app">
        <header class="v6-topbar">
          <div class="v6-brand">
            <div class="v6-brand-mark">V6</div>
            <div>
              <div class="v6-brand-title">生意管家 V6 · 自适应动态呈现引擎 HTML 底站</div>
              <div class="v6-brand-sub">6 类封闭正交基底 · 100% Guaranteed Match · 8 积木声明式画布 · 真 BigInt 零心算</div>
            </div>
          </div>

          <div class="v6-surface-tabs" role="tablist">
            <button type="button" class="v6-stab ${surface === 'desk' ? 'is-active' : ''}" data-action="set-surface" data-surface="desk">决策研判 (conversation.view)</button>
            <button type="button" class="v6-stab ${surface === 'chat' ? 'is-active' : ''}" data-action="set-surface" data-surface="chat">对话流 (tool.call.toolview)</button>
            <button type="button" class="v6-stab ${surface === 'compare' ? 'is-active' : ''}" data-action="set-surface" data-surface="compare">双单分屏 (sidebar.right)</button>
          </div>

          <div class="v6-toolbar">
            <button type="button" class="v6-btn" data-action="toggle-right" title="切换双侧栏窄中栏 / 宽画布">${showRightRail && surface !== 'compare' ? '收起右栏(宽画布)' : '展开右栏(窄中栏)'}</button>
            <button type="button" class="v6-btn" data-action="open-spec-modal">协议 & 蓝图</button>
            <button type="button" class="v6-btn" data-action="toggle-theme">${theme === 'light' ? '暗色主题' : '浅色主题'}</button>
          </div>
        </header>

        <div class="v6-shell ${showRightRail && surface !== 'compare' ? 'with-right' : ''}">
          <aside class="v6-left">
            <div class="v6-left-head">
              <span>跨度试金石单子（${deals.length} 笔）</span>
              <span class="v6-tag is-success">100% Match</span>
            </div>
            <div class="v6-deal-list">
              ${deals.map((d) => {
                const sp = getSpec(d)
                const isAct = d.dealId === activeDealId
                return `
                  <button type="button" class="v6-deal-item ${isAct ? 'is-active' : ''}" data-action="select-deal" data-deal-id="${esc(d.dealId)}">
                    <div class="v6-deal-item-top">
                      <span class="v6-tag is-brand">${esc(sp.routing.shortLabel)}</span>
                      <span class="v6-tag ${sp.verdict === '能接' ? 'is-success' : sp.verdict === '不能接' ? 'is-danger' : sp.verdict === '有条件接' ? 'is-warn' : 'is-neutral'}">${esc(sp.verdict)}</span>
                    </div>
                    <div class="v6-deal-item-name">${esc(d.title)}</div>
                    <div class="v6-deal-item-meta">
                      <span>${esc(d.customer)}</span>
                      <span>${d.sourceChannel === 'real-ledger' ? '真夹具' : d.sourceChannel === 'chat-adhoc' ? '刚粘贴' : '试金石'}</span>
                    </div>
                  </button>
                `
              }).join('')}
            </div>

            <div class="v6-coverage-box">
              <strong>封闭基底收敛承诺</strong>
              <span>5 类专用正交原型 + 1 类混合/通用兜底 = 常数级复杂度（6 算子 + 8 积木），任何新单必有至少 1 个 Match。</span>
            </div>
          </aside>

          <main class="v6-center" data-testid="v6-center-pane">
            ${centerHtml}
          </main>

          ${showRightRail && surface !== 'compare' ? renderRightRail(activeSpec, currentDeal) : ''}
        </div>
      </div>
      ${renderModal(activeSpec)}
    `
  }

  root.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null
    if (!target) return
    const stopEl = target.closest('[data-stop-prop="1"]')
    const actEl = target.closest('[data-action]') as HTMLElement | null
    if (!actEl) return
    const action = actEl.getAttribute('data-action')
    if (action === 'close-modal' && stopEl && actEl !== target) return

    if (action === 'select-deal') {
      const id = actEl.getAttribute('data-deal-id')
      if (id) { activeDealId = id; render() }
      return
    }
    if (action === 'set-surface') {
      const next = actEl.getAttribute('data-surface') as SurfaceMode | null
      if (next) { surface = next; render() }
      return
    }
    if (action === 'toggle-theme') {
      theme = theme === 'light' ? 'dark' : 'light'
      render()
      return
    }
    if (action === 'toggle-right') {
      showRightRail = !showRightRail
      render()
      return
    }
    if (action === 'lens-auto') {
      delete lensByDeal[activeDealId]
      render()
      return
    }
    if (action === 'lens-set') {
      const lens = actEl.getAttribute('data-lens') as ArchetypeId | null
      if (lens) { lensByDeal[activeDealId] = lens; render() }
      return
    }
    if (action === 'lever-reset') {
      const dealId = actEl.closest('.v6-canvas-root')?.getAttribute('data-deal-id') ?? activeDealId
      delete patchesByDeal[dealId]
      render()
      return
    }
    if (action === 'lever-preset') {
      const dealId = actEl.closest('.v6-canvas-root')?.getAttribute('data-deal-id') ?? activeDealId
      const presetId = actEl.getAttribute('data-preset-id')
      const sp = getSpec(getDeal(dealId))
      const sandbox = sp.widgets.find((w) => w.kind === 'lever-sandbox')
      if (sandbox && sandbox.kind === 'lever-sandbox') {
        const pr = sandbox.presets.find((p) => p.id === presetId)
        if (pr) {
          patchesByDeal[dealId] = { ...(patchesByDeal[dealId] ?? {}), ...pr.patch }
          render()
        }
      }
      return
    }
    if (action === 'lever-chip') {
      const dealId = actEl.closest('.v6-canvas-root')?.getAttribute('data-deal-id') ?? activeDealId
      const lid = actEl.getAttribute('data-lever-id')
      const val = Number(actEl.getAttribute('data-value'))
      if (lid && Number.isFinite(val)) {
        patchesByDeal[dealId] = { ...(patchesByDeal[dealId] ?? {}), [lid]: val }
        render()
      }
      return
    }
    if (action === 'lever-toggle') {
      const dealId = actEl.closest('.v6-canvas-root')?.getAttribute('data-deal-id') ?? activeDealId
      const lid = actEl.getAttribute('data-lever-id')
      const next = Number(actEl.getAttribute('data-next'))
      if (lid && Number.isFinite(next)) {
        patchesByDeal[dealId] = { ...(patchesByDeal[dealId] ?? {}), [lid]: next }
        render()
      }
      return
    }
    if (action === 'jump-to-desk') {
      const id = actEl.getAttribute('data-deal-id')
      if (id) activeDealId = id
      surface = 'desk'
      render()
      return
    }
    if (action === 'fill-paste') {
      const pid = actEl.getAttribute('data-paste-id')
      const found = PASTE_PRESETS.find((p) => p.id === pid)
      if (found) { pasteInput = found.text; render() }
      return
    }
    if (action === 'run-adhoc-paste') {
      const ta = root.querySelector('#v6-paste-input') as HTMLTextAreaElement | null
      if (ta) pasteInput = ta.value
      adHocDeal = parseAdHocDealText(pasteInput)
      activeDealId = adHocDeal.dealId
      delete patchesByDeal[adHocDeal.dealId]
      delete lensByDeal[adHocDeal.dealId]
      render()
      return
    }
    if (action === 'open-evidence') {
      const evId = actEl.getAttribute('data-evidence-id')
      const dealId = actEl.closest('.v6-canvas-root')?.getAttribute('data-deal-id') ?? activeDealId
      const found = getDeal(dealId).evidence.find((e) => e.evidenceId === evId) ?? null
      if (found) { modalEvidence = found; render() }
      return
    }
    if (action === 'open-spec-modal') {
      modalSpecInspector = true
      render()
      return
    }
    if (action === 'open-ask-user') {
      const dealId = actEl.closest('.v6-canvas-root')?.getAttribute('data-deal-id') ?? activeDealId
      const idx = Number(actEl.getAttribute('data-unknown-idx'))
      const u = getDeal(dealId).unknowns[idx]
      if (u && u.askPrompt) {
        modalAskItem = { dealId, unknown: u }
        render()
      }
      return
    }
    if (action === 'answer-ask') {
      const ans = actEl.getAttribute('data-answer') ?? ''
      if (modalAskItem && ans) {
        askResolvedByDeal[modalAskItem.dealId] = ans
        modalAskItem = null
        render()
      }
      return
    }
    if (action === 'close-modal') {
      modalEvidence = null
      modalSpecInspector = false
      modalAskItem = null
      render()
      return
    }
  })

  root.addEventListener('input', (ev) => {
    const target = ev.target as HTMLInputElement | HTMLTextAreaElement | null
    if (!target) return
    if (target.id === 'v6-paste-input') {
      pasteInput = target.value
      return
    }
    if (target.getAttribute('data-action') === 'lever-range') {
      const dealId = target.closest('.v6-canvas-root')?.getAttribute('data-deal-id') ?? activeDealId
      const lid = target.getAttribute('data-lever-id')
      const val = Number(target.value)
      if (lid && Number.isFinite(val)) {
        patchesByDeal[dealId] = { ...(patchesByDeal[dealId] ?? {}), [lid]: val }
        render()
      }
    }
  })

  root.addEventListener('change', (ev) => {
    const target = ev.target as HTMLSelectElement | null
    if (!target) return
    const action = target.getAttribute('data-action')
    if (action === 'compare-left') {
      activeDealId = target.value
      render()
    } else if (action === 'compare-right') {
      compareRightId = target.value
      render()
    }
  })

  render()
}
