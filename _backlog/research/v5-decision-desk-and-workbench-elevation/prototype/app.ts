/**
 * V5 Decision Desk & Workbench Elevation — single-file offline interactive HTML baseline.
 * Driven strictly by real `generated-data.ts` (extracted via `buildHomeSnapshot`) and
 * real zero-dep `quote-core.ts` (zero hardcoded business arithmetic).
 */
import { REAL_ORIGINALS, REAL_SNAPSHOT, REAL_SOURCES } from './generated-data.ts'
import {
  evaluateQuoteSandbox,
  formatBpsBig,
  formatCentsBig,
  formatSignedBpsBig,
  formatWanFromCents,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'

type Surface = 'desk' | 'session' | 'home' | 'coldstart'
type DeskViewTab = 'chat' | 'desk'
type HomeTab = 'brief' | 'lineage' | 'rhythm'
type RightTab = 'guide' | 'dossier' | 'sandbox'

interface State {
  surface: Surface
  deskViewTab: DeskViewTab
  deskFocus: string
  homeTab: HomeTab
  rightTab: RightTab
  dossierFocus: string
  withRight: boolean
  theme: 'light' | 'dark'
  modelInherited: boolean
  passportOpen: boolean
  activeEvidenceId: string | null
  chatDraft: string
  sandboxQuoteWan: number
  sandboxPersonDays: number
  sandboxWarrantyYears: number
  sandboxFundingDays: number
}

const snap = REAL_SNAPSHOT as any
const sources = REAL_SOURCES as any
const originals = REAL_ORIGINALS as Record<string, any>
const quotes: any[] = snap.quotes?.quotes ?? []
const attention: any[] = snap.health?.attention ?? []
const overdueCols: any[] = (snap.overview?.collections?.items ?? []).filter((c: any) => c?.overdue)
const candidates: any[] = snap.overview?.gapCoverage?.deals ?? []
const primaryQuote = quotes[0]
const baseInputs = primaryQuote?.inputs ?? {}

const state: State = {
  surface: 'desk',
  deskViewTab: 'desk',
  deskFocus: 'overview',
  homeTab: 'brief',
  rightTab: 'guide',
  dossierFocus: 'overview',
  withRight: true,
  theme: 'light',
  modelInherited: true,
  passportOpen: false,
  activeEvidenceId: null,
  chatDraft: '',
  sandboxQuoteWan: Math.round(Number(baseInputs.quoteAmountCents ?? 880000000) / 1000000),
  sandboxPersonDays: Math.round(Number(baseInputs.personDaysHundredths ?? 120000) / 100),
  sandboxWarrantyYears: Number(baseInputs.warrantyYears ?? 3),
  sandboxFundingDays: Number(baseInputs.fundingDays ?? 180),
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function fmtMoney(cents: number | bigint | undefined | null): string {
  return formatCentsBig(BigInt(Math.round(Number(cents ?? 0))), false)
}

function fmtPct(bps: number | bigint | undefined | null): string {
  return bps === null || bps === undefined ? '—' : formatBpsBig(BigInt(Math.round(Number(bps))))
}

function fmtWan(cents: number | bigint | undefined | null): string {
  return formatWanFromCents(BigInt(Math.round(Number(cents ?? 0))))
}

function computeSandbox() {
  const quoteRules = {
    vatRateBps: Number(baseInputs.vatRateBps ?? 900),
    dayRateCents: Number(baseInputs.dayRateCents ?? 180000),
    warrantyRateBps: Number(baseInputs.warrantyRateBps ?? 150),
    annualCapitalRateBps: Number(baseInputs.annualCapitalRateBps ?? 600),
    surchargeRateBps: Number(baseInputs.surchargeRateBps ?? 1200),
    floorMarginBps: Number(primaryQuote?.floorMarginBps ?? 1200),
    targetMarginBps: Number(primaryQuote?.targetMarginBps ?? 1800),
    minAdvanceRatioBps: Number(sources.effectiveRules?.quote?.minAdvanceRatioBps ?? 3000),
    maxWarrantyYears: Number(sources.effectiveRules?.quote?.maxWarrantyYears ?? 2),
    maxFundingDays: Number(sources.effectiveRules?.quote?.maxFundingDays ?? 90),
    personDayDeviationBps: Number(sources.effectiveRules?.quote?.personDayDeviationBps ?? 1500),
  }
  const baseInput = {
    quoteAmountCents: Number(baseInputs.quoteAmountCents ?? 880000000),
    vatRateBps: Number(baseInputs.vatRateBps ?? 900),
    directCostCents: Number(baseInputs.directCostCents ?? 460000000),
    personDaysHundredths: Number(baseInputs.personDaysHundredths ?? 120000),
    dayRateCents: Number(baseInputs.dayRateCents ?? 180000),
    warrantyYears: Number(baseInputs.warrantyYears ?? 3),
    warrantyRateBps: Number(baseInputs.warrantyRateBps ?? 150),
    avgFundedCents: Number(baseInputs.avgFundedCents ?? 500000000),
    annualCapitalRateBps: Number(baseInputs.annualCapitalRateBps ?? 600),
    fundingDays: Number(baseInputs.fundingDays ?? 180),
    surchargeRateBps: Number(baseInputs.surchargeRateBps ?? 1200),
    advanceRatioBps: Number(baseInputs.advanceRatioBps ?? 2000),
    scopeDefined: Boolean(baseInputs.scopeDefined),
    plannedDurationDays: Number(baseInputs.plannedDurationDays ?? 150),
  }
  const patch = {
    quoteAmountCents: Math.round(state.sandboxQuoteWan * 1000000),
    personDaysHundredths: Math.round(state.sandboxPersonDays * 100),
    warrantyYears: Math.round(state.sandboxWarrantyYears),
    fundingDays: Math.round(state.sandboxFundingDays),
  }
  return evaluateQuoteSandbox(baseInput, patch, quoteRules as any, null)
}

function marginPos(bps: number): number {
  const pct = bps / 100
  const clamped = Math.max(-10, Math.min(30, pct))
  return ((clamped + 10) / 40) * 100
}

function renderSandboxHtml(compact: boolean): string {
  const ev = computeSandbox()
  const baseBps = Number(ev.base.costs.grossMarginBps ?? 0)
  const simBps = Number(ev.sim.costs.grossMarginBps ?? 0)
  const floorBps = Number(primaryQuote?.floorMarginBps ?? 1200)
  const targetBps = Number(primaryQuote?.targetMarginBps ?? 1800)
  const must = ev.sim.mustNegotiate ?? []
  const simDanger = ev.sim.verdict === '不能接'
  const basePos = marginPos(baseBps)
  const simPos = marginPos(simBps)
  const zeroPos = marginPos(0)
  const floorPos = marginPos(floorBps)
  const targetPos = marginPos(targetBps)

  return `
    <div class="dbt-sandbox" data-testid="${compact ? 'v5-sidebar-sandbox' : 'v5-desk-sandbox'}">
      <div class="dbt-sandbox-head">
        <div>
          <strong style="font-size:13px">报价谈判沙盒</strong>
          <div class="dbt-muted" style="font-size:11px">真实 quote-core.ts 即时试算 · 原报价未改动</div>
        </div>
        <button type="button" class="dbt-btn" data-action="reset-sandbox">重置为原报价</button>
      </div>
      <div class="dbt-ruler-wrap">
        <div class="dbt-ruler-labels-top">
          <span class="dbt-ruler-tag" style="left:${basePos.toFixed(1)}%;transform:translateX(-50%)">基准 ${esc(fmtPct(baseBps))}</span>
          <span class="dbt-ruler-tag" style="left:${simPos.toFixed(1)}%;transform:translateX(-50%);top:-2px;color:var(--dbt-brand);border-color:color-mix(in srgb, var(--dbt-brand) 45%, transparent);display:${Math.abs(simPos - basePos) < 12 ? 'none' : 'inline-block'}">推演 ${esc(fmtPct(simBps))}</span>
        </div>
        <div class="dbt-ruler-track">
          <span class="dbt-ruler-seg-neg" style="width:${zeroPos}%"></span>
          <span class="dbt-ruler-seg-low" style="width:${Math.max(0, floorPos - zeroPos)}%"></span>
          <span class="dbt-ruler-seg-cond" style="width:${Math.max(0, targetPos - floorPos)}%"></span>
          <span class="dbt-ruler-seg-good" style="width:${Math.max(0, 100 - targetPos)}%"></span>
          <span class="dbt-ruler-marker" style="left:${zeroPos}%;opacity:0.45"></span>
          <span class="dbt-ruler-marker" style="left:${floorPos}%;opacity:0.65"></span>
          <span class="dbt-ruler-marker" style="left:${targetPos}%;opacity:0.65"></span>
          <span class="dbt-ruler-marker" style="left:${basePos}%"></span>
          <span class="dbt-ruler-marker dbt-ruler-marker-sim" style="left:${simPos}%"></span>
        </div>
        <div class="dbt-ruler-labels-bottom">
          <span>0% 盈亏线</span>
          <span>底线 ${esc(fmtPct(floorBps))}</span>
          <span>目标 ${esc(fmtPct(targetBps))}</span>
        </div>
        <div class="dbt-ruler-ticks"><span>-10%</span><span>0%</span><span>10%</span><span>20%</span><span>30%</span></div>
      </div>
      <div class="dbt-sandbox-grid">
        <div class="dbt-field">
          <label>含税报价（万元）</label>
          <input class="dbt-input" type="number" data-sb-field="quoteWan" value="${esc(state.sandboxQuoteWan)}" />
          <div class="dbt-chip-row">
            ${[836, 880, 924].map((v) => `<button type="button" class="dbt-chip-btn${state.sandboxQuoteWan === v ? ' is-active' : ''}" data-quote-chip="${v}">${v}</button>`).join('')}
          </div>
        </div>
        <div class="dbt-field">
          <label>实施人天（天）</label>
          <input class="dbt-input" type="number" data-sb-field="personDays" value="${esc(state.sandboxPersonDays)}" />
          <div class="dbt-chip-row">
            ${[1200, 1440, 1600].map((v) => `<button type="button" class="dbt-chip-btn${state.sandboxPersonDays === v ? ' is-active' : ''}" data-pd-chip="${v}">${v}</button>`).join('')}
          </div>
        </div>
        <div class="dbt-field">
          <label>质保年限（年）</label>
          <input class="dbt-input" type="number" data-sb-field="warrantyYears" value="${esc(state.sandboxWarrantyYears)}" />
          <div class="dbt-chip-row">
            ${[1, 2, 3, 5].map((v) => `<button type="button" class="dbt-chip-btn${state.sandboxWarrantyYears === v ? ' is-active' : ''}" data-warranty-chip="${v}">${v}</button>`).join('')}
          </div>
        </div>
        <div class="dbt-field">
          <label>垫资账期（天）</label>
          <input class="dbt-input" type="number" data-sb-field="fundingDays" value="${esc(state.sandboxFundingDays)}" />
          <div class="dbt-chip-row">
            ${[60, 120, 180].map((v) => `<button type="button" class="dbt-chip-btn${state.sandboxFundingDays === v ? ' is-active' : ''}" data-fund-chip="${v}">${v}</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="dbt-sandbox-compare dbt-tabular">
        <div>
          <div class="dbt-cov-label">基准毛利</div>
          <strong style="font-size:16px">${esc(formatBpsBig(ev.base.costs.grossMarginBps))}</strong>
        </div>
        <div>
          <div class="dbt-cov-label">推演毛利</div>
          <strong style="font-size:16px" class="${simDanger ? 'dbt-danger-text' : ''}">${esc(formatBpsBig(ev.sim.costs.grossMarginBps))}</strong>
        </div>
        <div>
          <div class="dbt-cov-label">变动</div>
          <strong style="font-size:16px">${esc(formatSignedBpsBig(ev.marginDeltaBps))}</strong>
        </div>
      </div>
      ${must.length > 0 ? `
        <div class="dbt-must-list">
          <div style="font-weight:650;font-size:12px">必须谈的条款</div>
          <ul>
            ${must.map((m: any) => `<li><strong>${esc(m.label)}：</strong>${esc(m.demand)}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
      <button type="button" class="dbt-btn dbt-btn-primary" data-action="send-draft-chat">填入对话并切回</button>
    </div>
  `
}

function renderEvidencePane(): string {
  if (!state.activeEvidenceId) return ''
  const orig = originals[state.activeEvidenceId]
  if (!orig) return ''
  return `
    <aside class="dbt-desk-evidence-card">
      <div class="dbt-desk-card-head">
        <div>
          <div class="dbt-cov-label">只读原文核验</div>
          <strong style="font-size:12.5px">${esc(orig.file ?? state.activeEvidenceId)}</strong>
        </div>
        <button type="button" class="dbt-btn" data-action="close-evidence">关闭</button>
      </div>
      <pre class="dbt-ev-quote">${esc(orig.content ?? orig.excerpt ?? JSON.stringify(orig, null, 2).slice(0, 1200))}</pre>
    </aside>
  `
}

function renderDeskContent(): string {
  if (state.deskViewTab === 'chat') {
    return `
      <div style="padding:20px clamp(14px,3vw,28px);max-width:860px;margin:0 auto;display:grid;gap:14px">
        <div class="dbt-chat-msg is-user">江北机场（BJ-2026-1201）试算结果：含税报价 ¥8,800,000，真实毛利 8.86%（不能接），请给出谈判底线与原文依据。</div>
        <div class="dbt-chat-msg">
          <strong>结论：当前报价不能接（推断）。</strong>
          <div class="dbt-muted" style="margin-top:4px">真实毛利率低于 12.00% 底线；建议切到上方「决策研判」标签页直接调整报价/人天/质保/账期并查看原文证据。</div>
        </div>
        <div class="v5-composer">
          <textarea placeholder="问钱够不够、某单卡在哪，或直接粘贴客户压价微信 / 会议纪要…">${esc(state.chatDraft)}</textarea>
          <div class="v5-composer-bar">
            <div class="v5-composer-left">
              <span class="v5-pill-btn">🔒 只读保护</span>
              <span class="v5-pill-btn">快捷</span>
            </div>
            <div class="v5-composer-right">
              <span class="v5-model-badge${state.modelInherited ? '' : ' is-missing'}">${state.modelInherited ? 'Orchestrator (Neon)' : '请选择模型'}</span>
              <button type="button" class="dbt-btn dbt-btn-primary">发送</button>
            </div>
          </div>
        </div>
      </div>
    `
  }

  const gapCents = Number(snap.overview?.figures?.gapCents ?? 0)
  const targetCents = Number(snap.overview?.figures?.targetCents ?? 0)
  const signedCents = Number(snap.overview?.figures?.signedCents ?? 0)
  const highConfCents = Number(snap.overview?.figures?.highConfidenceCents ?? 0)
  const overdueCents = Number(snap.overview?.collections?.overdueCents ?? 0)
  const activeQuote = quotes.find((q) => q.quoteId === state.deskFocus)
  const activeDeal = attention.find((d) => d.opportunityId === state.deskFocus)
  const activeCol = overdueCols.find((c) => c.contractId === state.deskFocus)

  const pills = [
    { id: 'overview', label: '本季总览' },
    ...quotes.slice(0, 2).map((q) => ({ id: String(q.quoteId), label: `${q.customer || q.project} · ${q.quoteId}` })),
    ...attention.slice(0, 3).map((d) => ({ id: String(d.opportunityId), label: String(d.customer || d.name) })),
    ...overdueCols.slice(0, 2).map((c) => ({ id: String(c.contractId), label: `${c.customer} · 逾期` })),
  ]

  let bodyHtml = ''
  if (activeQuote) {
    const evs: any[] = Array.isArray(activeQuote.evidence) ? activeQuote.evidence : []
    bodyHtml = `
      <div class="dbt-desk-card">
        <div class="dbt-desk-card-head">
          <div>
            <div class="dbt-cov-label">报价 · ${esc(activeQuote.quoteId)} · ${esc(activeQuote.projectType ?? '')}</div>
            <h3 style="font-size:17px;margin-top:2px">${esc(activeQuote.project)}</h3>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="dbt-tag is-danger">${esc(activeQuote.verdict)}</span>
            <span class="dbt-tag">${esc(activeQuote.confidence)}</span>
            <button type="button" class="dbt-btn dbt-btn-primary" data-action="send-draft-chat">填入对话并切回</button>
          </div>
        </div>
        <div class="dbt-muted" style="font-size:12.5px">${esc(activeQuote.verdictReason)}</div>
        <div class="dbt-desk-kpi-grid dbt-tabular">
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">真实毛利率</span><strong class="dbt-desk-kpi-val is-danger">${esc(fmtPct(activeQuote.trueMarginBps))}</strong></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">底线毛利率</span><strong class="dbt-desk-kpi-val">${esc(fmtPct(activeQuote.floorMarginBps))}</strong><span class="dbt-desk-kpi-meta">${esc(fmtMoney(activeQuote.floorPriceCents))}</span></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">目标毛利率</span><strong class="dbt-desk-kpi-val">${esc(fmtPct(activeQuote.targetMarginBps))}</strong><span class="dbt-desk-kpi-meta">${esc(fmtMoney(activeQuote.targetPriceCents))}</span></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">当前含税报价</span><strong class="dbt-desk-kpi-val">${esc(fmtMoney(activeQuote.inputs?.quoteAmountCents))}</strong></div>
        </div>
        ${evs[0]?.evidenceId ? `<div><button type="button" class="dbt-btn" data-evidence-open="${esc(evs[0].evidenceId)}">查看原文证据 · ${esc(evs[0].file)}</button></div>` : ''}
      </div>
      ${renderSandboxHtml(false)}
    `
  } else if (activeDeal) {
    const risks: any[] = activeDeal.risks ?? []
    const flagged = risks.filter((r) => r.state === '已发现' || r.state === '待核实')
    const clean = risks.filter((r) => r.state !== '已发现' && r.state !== '待核实')
    bodyHtml = `
      <div class="dbt-desk-card">
        <div class="dbt-desk-card-head">
          <div>
            <div class="dbt-cov-label">商机 · ${esc(activeDeal.opportunityId)} · ${esc(activeDeal.stage)}</div>
            <h3 style="font-size:17px;margin-top:2px">${esc(activeDeal.name)}</h3>
          </div>
          <button type="button" class="dbt-btn dbt-btn-primary" data-action="send-draft-chat">填入对话并切回</button>
        </div>
        <div class="dbt-desk-risk-list">
          ${flagged.map((r) => `
            <div class="dbt-desk-risk-card" data-state="${esc(r.state)}">
              <div class="dbt-desk-card-head"><strong>${esc(r.label)}</strong><span class="dbt-tag ${r.state === '已发现' ? 'is-danger' : 'is-warn'}">${esc(r.state)}</span></div>
              <div class="dbt-muted" style="font-size:12px">${esc(r.reason ?? '')}</div>
              ${r.evidence?.[0]?.evidenceId ? `<button type="button" class="dbt-btn" style="justify-self:start" data-evidence-open="${esc(r.evidence[0].evidenceId)}">打开原文 · ${esc(r.evidence[0].file)}</button>` : ''}
            </div>
          `).join('')}
        </div>
        ${clean.length > 0 ? `<details><summary class="dbt-muted" style="cursor:pointer;font-size:12px">未见异常 (${clean.length})</summary><div class="dbt-muted" style="font-size:11.5px;padding-top:6px">${clean.map((r) => esc(r.label)).join(' · ')}</div></details>` : ''}
      </div>
    `
  } else if (activeCol) {
    const due = Number(activeCol.dueCents ?? 0)
    const received = Number(activeCol.receivedCents ?? 0)
    const pct = due > 0 ? Math.max(0, Math.min(100, Math.round((received * 100) / due))) : 0
    bodyHtml = `
      <div class="dbt-desk-card">
        <div class="dbt-desk-card-head">
          <div>
            <div class="dbt-cov-label">回款 · ${esc(activeCol.contractId)}</div>
            <h3 style="font-size:17px;margin-top:2px">${esc(activeCol.customer)}</h3>
          </div>
          <button type="button" class="dbt-btn dbt-btn-primary" data-action="send-draft-chat">填入对话并切回</button>
        </div>
        <div class="dbt-desk-kpi-grid dbt-tabular">
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">未回</span><strong class="dbt-desk-kpi-val is-danger">${esc(fmtMoney(activeCol.outstandingCents))}</strong></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">本季应回</span><strong class="dbt-desk-kpi-val">${esc(fmtMoney(due))}</strong></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">已回</span><strong class="dbt-desk-kpi-val">${esc(fmtMoney(received))}</strong><span class="dbt-desk-kpi-meta">${pct}%</span></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">逾期</span><strong class="dbt-desk-kpi-val is-danger">${esc(activeCol.overdueDays)} 天</strong></div>
        </div>
        <div class="dbt-desk-progress"><span class="dbt-desk-progress-fill" style="width:${pct}%"></span></div>
      </div>
    `
  } else {
    const firstEv = overdueCols[0]?.evidence?.[0]?.evidenceId ?? quotes[0]?.evidence?.[0]?.evidenceId
    bodyHtml = `
      <div class="dbt-desk-kpi-grid dbt-tabular">
        <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">缺口</span><strong class="dbt-desk-kpi-val ${gapCents > 0 ? 'is-danger' : ''}">${esc(fmtWan(gapCents))}</strong><span class="dbt-desk-kpi-meta">本季目标 ${esc(fmtWan(targetCents))}</span></div>
        <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">已签</span><strong class="dbt-desk-kpi-val">${esc(fmtWan(signedCents))}</strong><span class="dbt-desk-kpi-meta">高置信在途 ${esc(fmtWan(highConfCents))}</span></div>
        <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">危险商机</span><strong class="dbt-desk-kpi-val is-warn">${attention.length}</strong><span class="dbt-desk-kpi-meta">含待核实</span></div>
        <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">逾期</span><strong class="dbt-desk-kpi-val is-danger">${esc(fmtWan(overdueCents))}</strong><span class="dbt-desk-kpi-meta">${overdueCols.length} 条</span></div>
      </div>
      <div class="dbt-desk-section">
        <h3>今天先拍板这几件事</h3>
        <div class="dbt-desk-priority-grid">
          <button type="button" class="dbt-desk-priority-card" data-severity="critical" data-desk-pill="${esc(primaryQuote?.quoteId ?? '')}">
            <span class="dbt-starter-eyebrow is-danger">低于底线 · ${esc(primaryQuote?.quoteId)}</span>
            <strong class="dbt-tabular" style="font-size:18px">${esc(fmtPct(primaryQuote?.trueMarginBps))}</strong>
            <span style="font-weight:600">${esc(primaryQuote?.customer)} · 报价核查</span>
          </button>
          <button type="button" class="dbt-desk-priority-card" data-desk-pill="${esc(attention[0]?.opportunityId ?? '')}">
            <span class="dbt-starter-eyebrow">高危商机 · ${esc(attention[0]?.opportunityId)}</span>
            <strong class="dbt-tabular" style="font-size:18px">${esc(fmtWan(attention[0]?.amountCents))}</strong>
            <span style="font-weight:600">${esc(attention[0]?.name)}</span>
          </button>
          <button type="button" class="dbt-desk-priority-card" data-desk-pill="${esc(overdueCols[0]?.contractId ?? '')}">
            <span class="dbt-starter-eyebrow">回款逾期 · ${esc(overdueCols[0]?.contractId)}</span>
            <strong class="dbt-tabular" style="font-size:18px">${esc(fmtWan(overdueCols[0]?.outstandingCents))}</strong>
            <span style="font-weight:600">${esc(overdueCols[0]?.customer)} · 逾期 ${esc(overdueCols[0]?.overdueDays)} 天</span>
          </button>
        </div>
      </div>
      <div class="dbt-desk-two-col">
        <div class="dbt-desk-card">
          <h3>缺口候选（按金额）</h3>
          <div class="dbt-desk-list">
            ${candidates.slice(0, 3).map((d) => `<button type="button" class="dbt-desk-list-row" data-desk-pill="${esc(d.opportunityId)}"><span class="dbt-desk-row-name">${esc(d.name)}</span><span class="dbt-tabular dbt-muted">${esc(fmtMoney(d.amountCents))}</span></button>`).join('')}
          </div>
        </div>
        <div class="dbt-desk-card">
          <div class="dbt-desk-card-head"><h3>逾期明细</h3>${firstEv ? `<button type="button" class="dbt-btn" data-evidence-open="${esc(firstEv)}">看原件</button>` : ''}</div>
          <div class="dbt-desk-list">
            ${overdueCols.map((c) => `<button type="button" class="dbt-desk-list-row" data-desk-pill="${esc(c.contractId)}"><span class="dbt-desk-row-name">${esc(c.customer)} · ${esc(c.contractId)}</span><span class="dbt-danger-text dbt-tabular">${esc(fmtMoney(c.outstandingCents))} · ${esc(c.overdueDays)}天</span></button>`).join('')}
          </div>
        </div>
      </div>
    `
  }

  return `
    <div class="dbt-desk-root">
      <div class="dbt-desk-inner">
        <div class="dbt-desk-header">
          <div>
            <h1 class="dbt-desk-title">决策研判</h1>
            <p class="dbt-desk-sub">${esc(snap.quarter)} · ${esc(snap.asOf)} · 取代开发者「轨迹」标签页</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="dbt-tag">只读</span>
            <span class="dbt-tag is-warn">演示数据</span>
          </div>
        </div>
        <div class="dbt-desk-switcher">
          ${pills.map((p) => `<button type="button" class="dbt-desk-pill${state.deskFocus === p.id ? ' is-active' : ''}" data-desk-pill="${esc(p.id)}">${esc(p.label)}</button>`).join('')}
        </div>
        <div class="dbt-desk-body${state.activeEvidenceId ? ' has-evidence' : ''}">
          <div class="dbt-desk-main">${bodyHtml}</div>
          ${renderEvidencePane()}
        </div>
      </div>
    </div>
  `
}

function renderSessionHero(): string {
  return `
    <div class="v5-hero-wrap">
      <h1 class="v5-hero-title">探索未至之境 <span class="dbt-tag is-brand" style="vertical-align:middle">预览版</span></h1>
      <div class="v5-pulse-strip">
        <span>${esc(snap.quarter)} 缺口 <strong>${esc(fmtWan(snap.overview?.figures?.gapCents))}</strong></span>
        <span>· 危险商机 <strong>${attention.length}</strong></span>
        <span>· 破底线报价 <strong>${quotes.filter((q) => q.verdict === '不能接').length}</strong></span>
        <button type="button" class="dbt-btn" data-surface="home">看本周三问 →</button>
      </div>
      <div class="v5-starter-grid">
        <button type="button" class="v5-starter-card" data-rtab="sandbox">
          <span class="dbt-starter-eyebrow is-danger">低于底线 · ${esc(primaryQuote?.quoteId)}</span>
          <strong class="dbt-tabular" style="font-size:20px">${esc(fmtPct(primaryQuote?.trueMarginBps))}</strong>
          <span style="font-weight:600">${esc(primaryQuote?.customer)} · 报价核查</span>
          <span class="dbt-muted" style="font-size:11.5px">点此核算底线与必谈条款</span>
        </button>
        <button type="button" class="v5-starter-card" data-rtab="dossier">
          <span class="dbt-starter-eyebrow">高危商机 · ${esc(attention[0]?.opportunityId)}</span>
          <strong class="dbt-tabular" style="font-size:20px">${esc(fmtWan(attention[0]?.amountCents))}</strong>
          <span style="font-weight:600">${esc(attention[0]?.name)}</span>
          <span class="dbt-muted" style="font-size:11.5px">核查关键证据与推进卡点</span>
        </button>
        <button type="button" class="v5-starter-card" data-dossier-jump="HT-2026-047">
          <span class="dbt-starter-eyebrow">回款逾期 · ${esc(overdueCols[0]?.contractId)}</span>
          <strong class="dbt-tabular" style="font-size:20px">${esc(fmtWan(overdueCols[0]?.outstandingCents))}</strong>
          <span style="font-weight:600">${esc(overdueCols[0]?.customer)} · 回款跟进</span>
          <span class="dbt-muted" style="font-size:11.5px">逾期 ${esc(overdueCols[0]?.overdueDays)} 天待核实</span>
        </button>
      </div>
      <div class="v5-composer">
        <textarea placeholder="问钱够不够、某单卡在哪，或直接粘贴客户压价微信 / 会议纪要…"></textarea>
        <div class="v5-composer-bar">
          <div class="v5-composer-left">
            <span class="v5-pill-btn">+</span>
            <span class="v5-pill-btn">🔒 只读保护</span>
            <span class="v5-pill-btn" data-testid="v5-quick-pill">快捷</span>
          </div>
          <div class="v5-composer-right">
            <span class="v5-pill-btn">伴读台</span>
            <span class="v5-model-badge${state.modelInherited ? '' : ' is-missing'}">${state.modelInherited ? 'Orchestrator (Neon)' : '请选择模型'}</span>
            <button type="button" class="dbt-btn dbt-btn-primary">↑</button>
          </div>
        </div>
      </div>
    </div>
  `
}

function renderHomeSurface(): string {
  const tables: string[] = sources.tables ?? []
  const docs: string[] = sources.docs ?? []
  const snaps: string[] = sources.snapshots ?? []
  if (state.homeTab === 'lineage') {
    return `
      <div class="dbt-desk-inner">
        <div class="dbt-desk-kpi-grid dbt-tabular">
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">经营账表</span><strong class="dbt-desk-kpi-val">${tables.length}</strong><span class="dbt-desk-kpi-meta">${esc(snap.asOf)}</span></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">沟通纪要与原件</span><strong class="dbt-desk-kpi-val">${docs.length}</strong><span class="dbt-desk-kpi-meta">${esc(snap.quarter)}</span></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">周快照与口径规则</span><strong class="dbt-desk-kpi-val">${snaps.length + 1}</strong><span class="dbt-desk-kpi-meta">已生效</span></div>
          <div class="dbt-desk-kpi"><span class="dbt-desk-kpi-label">跳过或未读项</span><strong class="dbt-desk-kpi-val">${(sources.skipped ?? []).length}</strong><span class="dbt-desk-kpi-meta">演示数据</span></div>
        </div>
        <div class="dbt-lineage-grid">
          <div class="dbt-lineage-card">
            <div class="dbt-desk-card-head"><h3>经营账表</h3><span class="dbt-tag is-ok">${tables.length}</span></div>
            ${tables.map((f) => `<div class="dbt-lineage-item"><span class="dbt-lineage-file">${esc(f)}</span><span class="dbt-muted">已验</span></div>`).join('')}
          </div>
          <div class="dbt-lineage-card">
            <div class="dbt-desk-card-head"><h3>沟通纪要与原件</h3><span class="dbt-tag">${docs.length}</span></div>
            ${docs.map((f) => `<div class="dbt-lineage-item"><span class="dbt-lineage-file">${esc(f)}</span><span class="dbt-muted">文档</span></div>`).join('')}
          </div>
          <div class="dbt-lineage-card">
            <div class="dbt-desk-card-head"><h3>周快照与口径规则</h3><span class="dbt-tag">${snaps.length + 1}</span></div>
            <div class="dbt-lineage-item"><span class="dbt-lineage-file">规则.json</span><span class="dbt-tag is-ok">已生效</span></div>
            ${snaps.map((f) => `<div class="dbt-lineage-item"><span class="dbt-lineage-file">${esc(f)}</span><span class="dbt-muted">快照</span></div>`).join('')}
          </div>
        </div>
        <details><summary class="dbt-muted" style="cursor:pointer;font-size:12px">查看数据目录路径</summary><div class="dbt-muted" style="padding-top:6px;font-size:12px">deals-workspace/生意管家</div></details>
      </div>
    `
  }
  if (state.homeTab === 'rhythm') {
    const cards = [
      { when: '周一 08:30', title: '周一晨检', checks: ['缺口与覆盖率', '红灯高危商机', '破底线报价'] },
      { when: '周三 08:30', title: '周中跟进', checks: ['停滞商机', '关键人失联', '最新原文证据'] },
      { when: '周五 16:30', title: '周五快照与复盘', checks: ['周环比变化', '待核实项清点', '确认后存周快照'] },
    ]
    return `
      <div class="dbt-desk-inner">
        <div class="dbt-desk-card">
          <div class="dbt-desk-card-head">
            <div><h3>周报检查节奏（只预填草稿，不自动创建任务）</h3><div class="dbt-muted" style="font-size:12px">定时任务须在会话中由你明确确认后才创建。</div></div>
            <span class="dbt-tag">当前账本 · ${esc(snap.quarter)} · ${esc(snap.asOf)}</span>
          </div>
        </div>
        <div class="dbt-rhythm-grid">
          ${cards.map((c) => `
            <div class="dbt-rhythm-card">
              <span class="dbt-tag is-brand" style="justify-self:start">${c.when}</span>
              <strong>${c.title}</strong>
              <ul class="dbt-rhythm-checks">${c.checks.map((x) => `<li>${x}</li>`).join('')}</ul>
              <button type="button" class="dbt-btn dbt-btn-primary">预填巡检草稿</button>
            </div>
          `).join('')}
        </div>
      </div>
    `
  }
  return `
    <div class="dbt-desk-inner">
      <div class="dbt-desk-card">
        <div class="dbt-cov-label">01 钱够不够</div>
        <strong class="dbt-tabular" style="font-size:28px">还差 ${esc(fmtMoney(snap.overview?.figures?.gapCents))}</strong>
        <div class="dbt-muted">已签 ${esc(fmtMoney(snap.overview?.figures?.signedCents))} · 高置信在途 ${esc(fmtMoney(snap.overview?.figures?.highConfidenceCents))} · 本季目标 ${esc(fmtMoney(snap.overview?.figures?.targetCents))}</div>
      </div>
      <div class="dbt-desk-card">
        <div class="dbt-cov-label">02 哪单要出事</div>
        <strong style="font-size:24px">${attention.length} 单有已发现风险</strong>
        <div class="dbt-muted">${attention.map((d) => esc(d.name)).join(' · ')}</div>
      </div>
      <div class="dbt-desk-card">
        <div class="dbt-cov-label">03 这笔报价能不能接</div>
        <strong class="dbt-danger-text" style="font-size:24px">${esc(primaryQuote?.verdict)}</strong>
        <div class="dbt-muted">${esc(primaryQuote?.project)} · 真实毛利率 ${esc(fmtPct(primaryQuote?.trueMarginBps))} · 底线 ${esc(fmtPct(primaryQuote?.floorMarginBps))}</div>
      </div>
    </div>
  `
}

function renderRightSidebar(): string {
  if (!state.withRight) return ''
  if (state.surface === 'coldstart') {
    return `
      <aside class="v5-right">
        <div class="v5-right-tabs">
          <span class="v5-rtab is-active">伴读工作台</span>
        </div>
        <div class="v5-right-body">
          <div class="dbt-desk-empty" style="padding:28px 16px">
            <strong style="color:var(--dbt-ink)">等待接入本地数据</strong>
            <div style="font-size:12px">放入经营账表后自动显示风险红灯、报价试算与原始资料。</div>
          </div>
        </div>
      </aside>
    `
  }
  let body = ''
  if (state.rightTab === 'sandbox') {
    body = renderSandboxHtml(true)
  } else if (state.rightTab === 'dossier') {
    const col = overdueCols.find((c) => c.contractId === state.dossierFocus)
    const pills = [
      { id: 'overview', label: '总览' },
      { id: String(primaryQuote?.quoteId), label: String(primaryQuote?.quoteId) },
      ...overdueCols.map((c) => ({ id: String(c.contractId), label: String(c.contractId) })),
    ]
    const due = Number(col?.dueCents ?? 0)
    const received = Number(col?.receivedCents ?? 0)
    const pct = due > 0 ? Math.max(0, Math.min(100, Math.round((received * 100) / due))) : 0
    body = `
      <div class="dbt-dossier">
        <div class="dbt-desk-card-head"><strong>${col ? `${esc(col.customer)} · ${esc(col.contractId)}` : '本周三问速览'}</strong><span class="dbt-tag">${esc(snap.quarter)}</span></div>
        <div class="dbt-chip-row">
          ${pills.map((p) => `<button type="button" class="dbt-chip-btn${state.dossierFocus === p.id ? ' is-active' : ''}" data-dossier-pill="${esc(p.id)}">${esc(p.label)}</button>`).join('')}
        </div>
        ${col ? `
          <div class="dbt-dossier-kpi-pair dbt-tabular">
            <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">未回</span><strong class="dbt-danger-text">${esc(fmtMoney(col.outstandingCents))}</strong></div>
            <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">本季应回</span><strong>${esc(fmtMoney(due))}</strong></div>
          </div>
          <div class="dbt-desk-progress"><span class="dbt-desk-progress-fill" style="width:${pct}%"></span></div>
          <div class="dbt-muted" style="font-size:12px">已回 ${esc(fmtMoney(received))} (${pct}%) · <span class="dbt-danger-text">${esc(col.overdueDays)} 天逾期</span></div>
        ` : `
          <div class="dbt-dossier-kpi-pair dbt-tabular">
            <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">缺口</span><strong class="dbt-danger-text">${esc(fmtWan(snap.overview?.figures?.gapCents))}</strong></div>
            <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">危险商机</span><strong>${attention.length}</strong></div>
            <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">破底线报价</span><strong class="dbt-danger-text">${quotes.filter((q) => q.verdict === '不能接').length}</strong></div>
            <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">逾期</span><strong class="dbt-danger-text">${esc(fmtWan(snap.overview?.collections?.overdueCents))}</strong></div>
          </div>
        `}
      </div>
    `
  } else {
    body = `
      <div class="dbt-companion-guide">
        <div class="dbt-desk-card-head"><strong>伴读工作台</strong><span class="dbt-tag">${esc(snap.quarter)}</span></div>
        <div class="dbt-guide-kpis dbt-tabular">
          <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">缺口</span><strong class="dbt-danger-text">${esc(fmtWan(snap.overview?.figures?.gapCents))}</strong></div>
          <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">危险商机</span><strong>${attention.length}</strong></div>
          <div class="dbt-dossier-kv-card"><span class="dbt-cov-label">破底线报价</span><strong class="dbt-danger-text">${quotes.filter((q) => q.verdict === '不能接').length}</strong></div>
        </div>
        <button type="button" class="dbt-guide-card" data-rtab="dossier"><div class="dbt-guide-card-top"><strong>本单台账</strong><span class="dbt-tag">${attention.length} 单风险</span></div><span class="dbt-muted" style="font-size:11.5px">边聊边核本单金额、风险红灯与原文证据。</span></button>
        <button type="button" class="dbt-guide-card" data-rtab="sandbox"><div class="dbt-guide-card-top"><strong>报价谈判沙盒</strong><span class="dbt-tag">${quotes.length} 笔报价</span></div><span class="dbt-muted" style="font-size:11.5px">实时试算压价、质保与账期的真实毛利底线。</span></button>
        <button type="button" class="dbt-guide-card" data-surface="home"><div class="dbt-guide-card-top"><strong>原始资料库</strong><span class="dbt-tag">${(sources.tables?.length ?? 0) + (sources.docs?.length ?? 0)} 份资料</span></div><span class="dbt-muted" style="font-size:11.5px">只读翻查原表与会议纪要。</span></button>
      </div>
    `
  }
  return `
    <aside class="v5-right">
      <div class="v5-right-tabs">
        <button type="button" class="v5-rtab${state.rightTab === 'guide' ? ' is-active' : ''}" data-rtab="guide">伴读工作台</button>
        <button type="button" class="v5-rtab${state.rightTab === 'dossier' ? ' is-active' : ''}" data-rtab="dossier">本单台账</button>
        <button type="button" class="v5-rtab${state.rightTab === 'sandbox' ? ' is-active' : ''}" data-rtab="sandbox">报价谈判沙盒</button>
      </div>
      <div class="v5-right-body">${body}</div>
    </aside>
  `
}

function renderColdStart(): string {
  return `
    <div class="dbt-desk-inner">
      <div class="dbt-desk-empty">
        <strong style="font-size:16px;color:var(--dbt-ink)">还没有读到经营数据</strong>
        <div>生意管家只看本地的 生意管家/ 文件夹，不会让你填表，也不会写回任何业务系统。</div>
        <div style="font-size:12px">放入目标、商机、合同、回款、报价与原始资料后，点击「重新读取」即可生成本周三问。</div>
      </div>
    </div>
  `
}

function renderPassport(): string {
  if (!state.passportOpen) return ''
  return `
    <div class="dbt-popover" data-testid="v5-passport">
      <div class="dbt-popover-head">
        <div><strong>信任与数据源护照</strong><div class="dbt-muted" style="font-size:11px">数据日期 ${esc(snap.asOf)}</div></div>
        <button type="button" class="dbt-btn" data-action="toggle-passport">×</button>
      </div>
      <div class="dbt-cov-grid dbt-tabular">
        <div class="dbt-cov-cell"><span class="dbt-cov-label">经营账表</span><strong>${(sources.tables ?? []).length}</strong></div>
        <div class="dbt-cov-cell"><span class="dbt-cov-label">沟通纪要</span><strong>${(sources.docs ?? []).length}</strong></div>
        <div class="dbt-cov-cell"><span class="dbt-cov-label">周快照</span><strong>${(sources.snapshots ?? []).length}</strong></div>
        <div class="dbt-cov-cell"><span class="dbt-cov-label">口径规则</span><strong>已生效</strong></div>
      </div>
      <div class="dbt-muted" style="font-size:11.5px">V0.1 只读边界：不写回任何 CRM / 财务 / 邮箱系统。</div>
    </div>
  `
}

export function mountDecisionDeskV5(root: HTMLElement): void {
  const render = () => {
    document.documentElement.dataset.theme = state.theme
    const showTabs = state.surface === 'desk'
    const showHomeTabs = state.surface === 'home'
    const centerHeader = showTabs
      ? `<div class="v5-center-head">
          <div class="v5-head-top"><div class="v5-head-title">江北机场（BJ-2026-1201）试算结果</div><span class="dbt-tag">只读</span></div>
          <div class="v5-tab-strip">
            <button type="button" class="v5-tab-btn${state.deskViewTab === 'chat' ? ' is-active' : ''}" data-desk-tab="chat">对话</button>
            <button type="button" class="v5-tab-btn${state.deskViewTab === 'desk' ? ' is-active' : ''}" data-desk-tab="desk">决策研判</button>
          </div>
        </div>`
      : showHomeTabs
      ? `<div class="v5-center-head">
          <div class="v5-head-top"><div class="v5-head-title">生意管家 · ${esc(snap.asOf)} · ${esc(snap.quarter)}</div><span class="dbt-tag is-warn">演示数据</span></div>
          <div class="v5-tab-strip">
            <button type="button" class="v5-tab-btn${state.homeTab === 'brief' ? ' is-active' : ''}" data-home-tab="brief">本周晨报</button>
            <button type="button" class="v5-tab-btn${state.homeTab === 'lineage' ? ' is-active' : ''}" data-home-tab="lineage">规则与血缘</button>
            <button type="button" class="v5-tab-btn${state.homeTab === 'rhythm' ? ' is-active' : ''}" data-home-tab="rhythm">周报节奏</button>
          </div>
        </div>`
      : ''

    const centerBody = state.surface === 'desk'
      ? renderDeskContent()
      : state.surface === 'session'
      ? renderSessionHero()
      : state.surface === 'home'
      ? renderHomeSurface()
      : renderColdStart()

    const isCold = state.surface === 'coldstart'
    root.innerHTML = `
      <div class="v5-app">
        <div class="v5-review-bar">
          <span class="v5-review-brand">V5 HTML 底站</span>
          <button type="button" class="v5-rbtn${state.surface === 'desk' ? ' is-active' : ''}" data-surface="desk">决策研判（取代轨迹）</button>
          <button type="button" class="v5-rbtn${state.surface === 'session' ? ' is-active' : ''}" data-surface="session">新会话与伴读台</button>
          <button type="button" class="v5-rbtn${state.surface === 'home' ? ' is-active' : ''}" data-surface="home">首页三问/血缘/节奏</button>
          <button type="button" class="v5-rbtn${state.surface === 'coldstart' ? ' is-active' : ''}" data-surface="coldstart">空目录冷启动</button>
          <span class="v5-review-sep"></span>
          <button type="button" class="v5-rbtn${state.withRight ? ' is-active' : ''}" data-action="toggle-width">${state.withRight ? '双侧栏（窄中栏）' : '宽画布（收起右栏）'}</button>
          <button type="button" class="v5-rbtn" data-action="toggle-theme">${state.theme === 'light' ? '暗色' : '浅色'}</button>
          <button type="button" class="v5-rbtn${state.modelInherited ? ' is-active' : ''}" data-action="toggle-model">${state.modelInherited ? '默认继承 Orchestrator (Neon)' : '未配置模型'}</button>
          <button type="button" class="v5-rbtn${state.passportOpen ? ' is-active' : ''}" data-action="toggle-passport">左下账本护照</button>
        </div>
        <div class="v5-shell${state.withRight ? ' with-right' : ''}">
          <aside class="v5-sidebar">
            <div class="v5-brand-row"><span>生意管家</span><span class="dbt-muted" style="font-size:11px">V5</span></div>
            <div class="v5-split-cta">
              <button type="button" class="v5-cta-main" data-surface="session">＋ 新会话</button>
              <button type="button" class="v5-cta-bolt" data-surface="home" title="本周三问">⚡</button>
            </div>
            <button type="button" class="v5-nav-btn${state.surface === 'home' ? ' is-active' : ''}" data-surface="home">本周三问</button>
            <div class="v5-sec-label">工作区</div>
            <div class="v5-ws-list">
              <button type="button" class="v5-ws-row">deals-workspace</button>
              ${isCold ? '' : `<button type="button" class="v5-ws-row${state.surface === 'desk' ? ' is-active' : ''}" data-surface="desk">江北机场 (BJ-2026-1201)</button>`}
            </div>
            <div class="v5-sidebar-spacer"></div>
            ${renderPassport()}
            <div class="v5-dock">
              <button type="button" class="v5-dock-pill" data-action="toggle-passport">
                <div class="v5-dock-top"><span><i class="v5-dock-dot"></i>${isCold ? '未接入数据' : '演示账本 · 12-21'}</span><span class="dbt-tag">只读</span></div>
                <div class="v5-dock-sub">${isCold ? '等待放入本地文件' : `${(sources.tables ?? []).length} 表已验 · ${(sources.docs ?? []).length} 纪要`}</div>
              </button>
              <button type="button" class="v5-dock-icon-btn" title="重新读取">↻</button>
            </div>
          </aside>
          <main class="v5-center">${centerHeader}<div class="v5-center-scroll">${centerBody}</div></main>
          ${renderRightSidebar()}
        </div>
      </div>
    `
  }

  root.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement | null)?.closest('button')
    if (!el) return
    const surface = el.getAttribute('data-surface') as Surface | null
    if (surface) {
      state.surface = surface
      state.activeEvidenceId = null
      render()
      return
    }
    const deskTab = el.getAttribute('data-desk-tab') as DeskViewTab | null
    if (deskTab) { state.deskViewTab = deskTab; render(); return }
    const homeTab = el.getAttribute('data-home-tab') as HomeTab | null
    if (homeTab) { state.homeTab = homeTab; render(); return }
    const rtab = el.getAttribute('data-rtab') as RightTab | null
    if (rtab) { state.rightTab = rtab; state.withRight = true; render(); return }
    const dp = el.getAttribute('data-desk-pill')
    if (dp) { state.deskFocus = dp; state.activeEvidenceId = null; render(); return }
    const dosP = el.getAttribute('data-dossier-pill')
    if (dosP) { state.dossierFocus = dosP; render(); return }
    const jump = el.getAttribute('data-dossier-jump')
    if (jump) { state.rightTab = 'dossier'; state.dossierFocus = jump; state.withRight = true; render(); return }
    const evOpen = el.getAttribute('data-evidence-open')
    if (evOpen) { state.activeEvidenceId = evOpen; render(); return }
    const qChip = el.getAttribute('data-quote-chip')
    if (qChip) { state.sandboxQuoteWan = Number(qChip); render(); return }
    const pdChip = el.getAttribute('data-pd-chip')
    if (pdChip) { state.sandboxPersonDays = Number(pdChip); render(); return }
    const wChip = el.getAttribute('data-warranty-chip')
    if (wChip) { state.sandboxWarrantyYears = Number(wChip); render(); return }
    const fChip = el.getAttribute('data-fund-chip')
    if (fChip) { state.sandboxFundingDays = Number(fChip); render(); return }
    const action = el.getAttribute('data-action')
    if (action === 'toggle-width') { state.withRight = !state.withRight; render(); return }
    if (action === 'toggle-theme') { state.theme = state.theme === 'light' ? 'dark' : 'light'; render(); return }
    if (action === 'toggle-model') { state.modelInherited = !state.modelInherited; render(); return }
    if (action === 'toggle-passport') { state.passportOpen = !state.passportOpen; render(); return }
    if (action === 'close-evidence') { state.activeEvidenceId = null; render(); return }
    if (action === 'reset-sandbox') {
      state.sandboxQuoteWan = Math.round(Number(baseInputs.quoteAmountCents ?? 880000000) / 1000000)
      state.sandboxPersonDays = Math.round(Number(baseInputs.personDaysHundredths ?? 120000) / 100)
      state.sandboxWarrantyYears = Number(baseInputs.warrantyYears ?? 3)
      state.sandboxFundingDays = Number(baseInputs.fundingDays ?? 180)
      render()
      return
    }
    if (action === 'send-draft-chat') {
      const ev = computeSandbox()
      state.chatDraft = `江北机场（BJ-2026-1201）试算：含税报价 ${state.sandboxQuoteWan} 万，毛利率 ${formatBpsBig(ev.sim.costs.grossMarginBps)}（${ev.sim.verdict}），请给出谈判建议。`
      state.surface = 'desk'
      state.deskViewTab = 'chat'
      render()
    }
  })

  root.addEventListener('change', (ev) => {
    const input = ev.target as HTMLInputElement | null
    const field = input?.getAttribute('data-sb-field')
    if (!field || !input) return
    const val = Number(input.value)
    if (!Number.isFinite(val)) return
    if (field === 'quoteWan') state.sandboxQuoteWan = Math.max(100, Math.min(10000, Math.round(val)))
    if (field === 'personDays') state.sandboxPersonDays = Math.max(10, Math.min(10000, Math.round(val)))
    if (field === 'warrantyYears') state.sandboxWarrantyYears = Math.max(0, Math.min(20, Math.round(val)))
    if (field === 'fundingDays') state.sandboxFundingDays = Math.max(0, Math.min(720, Math.round(val)))
    render()
  })

  render()
}
