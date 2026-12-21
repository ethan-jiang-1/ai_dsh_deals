/**
 * V6 Universal 8-Widget Declarative Canvas Renderer (Zero External Dependencies):
 * - Strictly consumes `PresentationSpecV2` (zero deal-specific hardcoded forms!)
 * - Renders identically across 3 DSH hosting densities:
 *     - 'full'     → conversation.view (决策研判全屏画布)
 *     - 'toolview' → tool.call.toolview (对话流内摘要卡 + 一键跳画布)
 *     - 'sidebar'  → sidebar.right.pane.tab (右栏分屏对照)
 */
import {
  ARCHETYPE_CATALOG,
  type ArchetypeId,
  type CashflowTimelineWidget,
  type ClauseGuardWidget,
  type EvidenceLedgerWidget,
  type LeverSandboxWidget,
  type PresentationSpecV2,
  type PresentationWidget,
  type SensitivityMatrixWidget,
  type StructureWaterfallWidget,
  type ThresholdRulerWidget,
  type Tone,
  type VerdictHeroWidget,
} from './economics-core.ts'

export type CanvasDensity = 'full' | 'toolview' | 'sidebar'

export function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function toneClass(tone?: Tone): string {
  if (tone === 'danger') return 'is-danger'
  if (tone === 'warn') return 'is-warn'
  if (tone === 'success') return 'is-success'
  if (tone === 'brand') return 'is-brand'
  return 'is-neutral'
}

function matchStageBadge(spec: PresentationSpecV2): { label: string; cls: string } {
  const stage = spec.routing.matchStage
  if (stage === 'explicit') return { label: '路由·显式命中', cls: 'is-brand' }
  if (stage === 'signature') return { label: `路由·特征命中 ${spec.routing.matchScore}%`, cls: 'is-success' }
  return { label: '路由·第6类保底命中 (100% Match)', cls: 'is-warn' }
}

function renderVerdictHero(w: VerdictHeroWidget, spec: PresentationSpecV2, density: CanvasDensity): string {
  const stage = matchStageBadge(spec)
  const kpis = density === 'toolview' ? w.kpis.slice(0, 3) : w.kpis
  const lensPills = density === 'full'
    ? `<div class="v6-lens-switcher" data-testid="v6-lens-switcher">
        <span class="v6-lens-label">切换镜头：</span>
        <button type="button" class="v6-lens-chip ${spec.routing.matchStage !== 'explicit' || spec.routing.matchedSignals[0]?.startsWith('账表') ? 'is-active' : ''}" data-action="lens-auto">自动路由</button>
        ${ARCHETYPE_CATALOG.map((a) => `
          <button type="button" class="v6-lens-chip ${spec.routing.archetypeId === a.id && spec.routing.matchedSignals[0]?.startsWith('老板手动') ? 'is-active' : ''}" data-action="lens-set" data-lens="${esc(a.id)}">${esc(a.shortLabel)}</button>
        `).join('')}
      </div>`
    : ''

  return `
    <section class="v6-card v6-hero ${toneClass(w.verdict === '能接' ? 'success' : w.verdict === '不能接' ? 'danger' : w.verdict === '有条件接' ? 'warn' : 'neutral')}" data-widget="verdict-hero">
      <div class="v6-hero-top">
        <div class="v6-hero-title-group">
          <div class="v6-badge-row">
            <span class="v6-verdict-pill ${toneClass(w.verdict === '能接' ? 'success' : w.verdict === '不能接' ? 'danger' : w.verdict === '有条件接' ? 'warn' : 'neutral')}" data-testid="v6-verdict">${esc(w.verdict)}</span>
            <span class="v6-tag is-brand" data-testid="v6-archetype-tag">${esc(spec.routing.archetypeLabel)}</span>
            <span class="v6-tag ${stage.cls}" data-testid="v6-match-stage">${esc(stage.label)}</span>
            <span class="v6-tag is-neutral">置信度：${esc(spec.confidence)}</span>
          </div>
          <h2 class="v6-deal-title">${esc(spec.title)}</h2>
          <div class="v6-deal-sub">${esc(spec.customer)} · 编号 <span class="v6-tabular">${esc(spec.dealId)}</span> · 视角：${esc(spec.lensSummary)}</div>
        </div>
        ${density === 'toolview'
          ? `<button type="button" class="v6-btn v6-btn-primary" data-action="jump-to-desk" data-deal-id="${esc(spec.dealId)}">在「决策研判」展开完整沙盒 →</button>`
          : ''}
      </div>
      <p class="v6-verdict-reason">${esc(w.verdictReason)}</p>
      ${spec.routing.fallbackReason ? `<div class="v6-fallback-note" data-testid="v6-fallback-note"><strong>保底说明：</strong>${esc(spec.routing.fallbackReason)}</div>` : ''}
      ${w.deltaBanner ? `<div class="v6-delta-banner" data-testid="v6-delta-banner">${esc(w.deltaBanner)}</div>` : ''}
      <div class="v6-kpi-grid">
        ${kpis.map((k) => `
          <div class="v6-kpi-cell">
            <span class="v6-kpi-label">${esc(k.label)}</span>
            <strong class="v6-kpi-val v6-tabular ${toneClass(k.tone)}">${esc(k.value)}</strong>
            ${k.delta ? `<span class="v6-kpi-delta v6-tabular">${esc(k.delta)}</span>` : ''}
            ${k.sub ? `<span class="v6-kpi-sub">${esc(k.sub)}</span>` : ''}
          </div>
        `).join('')}
      </div>
      ${lensPills}
    </section>
  `
}

function clampPercent(val: number, min: number, max: number): number {
  if (max <= min) return 50
  const pct = ((val - min) / (max - min)) * 100
  return Math.max(2, Math.min(98, Math.round(pct)))
}

function renderThresholdRuler(w: ThresholdRulerWidget): string {
  const curPct = clampPercent(w.currentVal, w.minVal, w.maxVal)
  const floorPct = clampPercent(w.floorVal, w.minVal, w.maxVal)
  const targetPct = clampPercent(w.targetVal, w.minVal, w.maxVal)
  const stressPct = typeof w.stressVal === 'number' ? clampPercent(w.stressVal, w.minVal, w.maxVal) : null

  const zonesHtml = w.direction === 'higher-better'
    ? `
      <div class="v6-ruler-zone is-danger" style="left:0;width:${floorPct}%"></div>
      <div class="v6-ruler-zone is-warn" style="left:${floorPct}%;width:${Math.max(0, targetPct - floorPct)}%"></div>
      <div class="v6-ruler-zone is-success" style="left:${targetPct}%;width:${Math.max(0, 100 - targetPct)}%"></div>
    `
    : `
      <div class="v6-ruler-zone is-success" style="left:0;width:${targetPct}%"></div>
      <div class="v6-ruler-zone is-warn" style="left:${targetPct}%;width:${Math.max(0, floorPct - targetPct)}%"></div>
      <div class="v6-ruler-zone is-danger" style="left:${floorPct}%;width:${Math.max(0, 100 - floorPct)}%"></div>
    `

  return `
    <section class="v6-card" data-widget="threshold-ruler">
      <div class="v6-card-head">
        <h3 class="v6-card-title">${esc(w.title)}</h3>
        <strong class="v6-tabular ${toneClass(w.tone)}">当前 ${esc(w.currentText)}</strong>
      </div>
      <div class="v6-ruler-track">
        ${zonesHtml}
        <div class="v6-ruler-tick is-floor" style="left:${floorPct}%"></div>
        <div class="v6-ruler-tick is-target" style="left:${targetPct}%"></div>
        ${stressPct !== null ? `<div class="v6-ruler-marker is-stress" style="left:${stressPct}%" title="${esc(w.stressLabel ?? '')}"></div>` : ''}
        <div class="v6-ruler-marker is-current ${toneClass(w.tone)}" style="left:${curPct}%" title="当前 ${esc(w.currentText)}"></div>
      </div>
      <div class="v6-ruler-legend">
        <span><i class="v6-dot is-floor"></i>${esc(w.floorLabel)}</span>
        <span><i class="v6-dot is-target"></i>${esc(w.targetLabel)}</span>
        ${w.stressLabel ? `<span><i class="v6-dot is-stress"></i>${esc(w.stressLabel)}</span>` : ''}
      </div>
      <div class="v6-card-note">${esc(w.gapSummary)}</div>
    </section>
  `
}

function renderLeverSandbox(w: LeverSandboxWidget): string {
  return `
    <section class="v6-card" data-widget="lever-sandbox">
      <div class="v6-card-head">
        <div>
          <h3 class="v6-card-title">${esc(w.title)}</h3>
          <div class="v6-card-sub">${esc(w.subtitle)}</div>
        </div>
        ${w.isModified ? `<button type="button" class="v6-btn v6-btn-ghost" data-action="lever-reset">重置为原单</button>` : `<span class="v6-tag is-neutral">当前为原单基线</span>`}
      </div>
      ${w.presets.length > 0 ? `
        <div class="v6-preset-row">
          ${w.presets.map((p) => `
            <button type="button" class="v6-preset-btn" data-action="lever-preset" data-preset-id="${esc(p.id)}">
              <strong>${esc(p.label)}</strong>
              <span>${esc(p.tag)}</span>
            </button>
          `).join('')}
        </div>
      ` : ''}
      <div class="v6-levers-grid">
        ${w.controls.map((c) => {
          if (c.kind === 'toggle') {
            const isHealthy = c.dangerWhenOn ? c.current === 0 : c.current === 1
            return `
              <div class="v6-lever-item is-toggle">
                <div class="v6-lever-head">
                  <label class="v6-lever-label">${esc(c.label)}</label>
                  <span class="v6-lever-base">${esc(c.baseText)}</span>
                </div>
                <button type="button" class="v6-toggle-btn ${isHealthy ? 'is-on' : 'is-off'}" data-action="lever-toggle" data-lever-id="${esc(c.id)}" data-next="${c.current === 1 ? '0' : '1'}" aria-pressed="${c.current === 1 ? 'true' : 'false'}">
                  <span class="v6-toggle-dot"></span>
                  <span>${esc(c.valueText)}</span>
                </button>
              </div>
            `
          }
          return `
            <div class="v6-lever-item">
              <div class="v6-lever-head">
                <label class="v6-lever-label" for="lever-${esc(c.id)}">${esc(c.label)}</label>
                <div class="v6-lever-vals">
                  <strong class="v6-tabular">${esc(c.valueText)}</strong>
                  <span class="v6-lever-base">${esc(c.baseText)}</span>
                </div>
              </div>
              <input
                id="lever-${esc(c.id)}"
                type="range"
                class="v6-range"
                data-action="lever-range"
                data-lever-id="${esc(c.id)}"
                min="${c.min ?? 0}"
                max="${c.max ?? 100}"
                step="${c.step ?? 1}"
                value="${c.current}"
              />
              ${c.chips && c.chips.length > 0 ? `
                <div class="v6-chip-row">
                  ${c.chips.map((ch) => `
                    <button type="button" class="v6-mini-chip ${c.current === ch.value ? 'is-active' : ''}" data-action="lever-chip" data-lever-id="${esc(c.id)}" data-value="${ch.value}">${esc(ch.label)}</button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          `
        }).join('')}
      </div>
    </section>
  `
}

function renderStructureWaterfall(w: StructureWaterfallWidget): string {
  return `
    <section class="v6-card" data-widget="structure-waterfall">
      <div class="v6-card-head">
        <div>
          <h3 class="v6-card-title">${esc(w.title)}</h3>
          <div class="v6-card-sub">${esc(w.subtitle)}</div>
        </div>
      </div>
      <div class="v6-wf-list">
        ${w.items.map((item) => `
          <div class="v6-wf-row ${item.unlockedWarning ? 'is-unlocked' : ''}">
            <div class="v6-wf-meta">
              <span class="v6-wf-label">${esc(item.label)}</span>
              <span class="v6-wf-right v6-tabular">
                <strong class="${toneClass(item.tone)}">${esc(item.amountText)}</strong>
                <span class="v6-wf-share">${esc(item.shareText)}</span>
              </span>
            </div>
            <div class="v6-wf-bar-bg">
              <div class="v6-wf-bar-fill ${toneClass(item.tone)}" style="width:${Math.max(4, item.sharePct)}%"></div>
            </div>
            ${item.note ? `<div class="v6-wf-note ${item.unlockedWarning ? 'is-danger' : ''}">${esc(item.note)}</div>` : ''}
          </div>
        `).join('')}
      </div>
      ${w.footerNote ? `<div class="v6-card-note">${esc(w.footerNote)}</div>` : ''}
    </section>
  `
}

function renderCashflowTimeline(w: CashflowTimelineWidget): string {
  const maxAbs = Math.max(1, ...w.milestones.map((m) => Math.abs(m.cumulativeCents)))
  return `
    <section class="v6-card" data-widget="cashflow-timeline">
      <div class="v6-card-head">
        <h3 class="v6-card-title">${esc(w.title)}</h3>
        <span class="v6-tag is-danger">峰值净垫资 ${esc(w.peakOutflowText)}</span>
      </div>
      <div class="v6-cf-grid">
        ${w.milestones.map((m) => {
          const pct = Math.max(10, Math.min(100, Math.round((Math.abs(m.cumulativeCents) / maxAbs) * 100)))
          const isNeg = m.cumulativeCents < 0
          return `
            <div class="v6-cf-node">
              <div class="v6-cf-day v6-tabular">${esc(m.dayLabel)}</div>
              <div class="v6-cf-bar-area">
                <div class="v6-cf-bar ${toneClass(m.tone)} ${isNeg ? 'is-neg' : 'is-pos'}" style="height:${pct}%"></div>
              </div>
              <strong class="v6-cf-cum v6-tabular ${toneClass(m.tone)}">${esc(m.cumulativeText)}</strong>
              <span class="v6-cf-delta v6-tabular">${esc(m.deltaText)}</span>
              <span class="v6-cf-label">${esc(m.label)}</span>
            </div>
          `
        }).join('')}
      </div>
      <div class="v6-card-note">${esc(w.cashTrapNote)}</div>
    </section>
  `
}

function renderSensitivityMatrix(w: SensitivityMatrixWidget): string {
  return `
    <section class="v6-card" data-widget="sensitivity-matrix">
      <div class="v6-card-head">
        <h3 class="v6-card-title">${esc(w.title)}</h3>
        <span class="v6-card-sub">${esc(w.rowAxisLabel)} × ${esc(w.colAxisLabel)}</span>
      </div>
      <div class="v6-matrix-wrap">
        <table class="v6-matrix">
          <thead>
            <tr>
              <th>${esc(w.rowAxisLabel)} \\ ${esc(w.colAxisLabel)}</th>
              ${w.colHeaders.map((h) => `<th>${esc(h)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${w.rows.map((r) => `
              <tr>
                <th>${esc(r.rowHeader)}</th>
                ${r.cells.map((cell) => `
                  <td class="v6-mcell ${toneClass(cell.tone)} ${cell.isCurrent ? 'is-current' : ''}">
                    <span class="v6-tabular">${esc(cell.text)}</span>
                  </td>
                `).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="v6-card-note">${esc(w.footnote)}</div>
    </section>
  `
}

function renderClauseGuard(w: ClauseGuardWidget): string {
  return `
    <section class="v6-card" data-widget="clause-guard">
      <div class="v6-card-head">
        <h3 class="v6-card-title">${esc(w.title)}</h3>
        <span class="v6-tag is-neutral">${w.clauses.length} 条硬条款</span>
      </div>
      ${w.stressAlert ? `
        <div class="v6-stress-alert ${toneClass(w.stressAlert.tone)}" data-testid="v6-stress-alert">
          <strong>${esc(w.stressAlert.title)}</strong>
          <p>${esc(w.stressAlert.detail)}</p>
        </div>
      ` : ''}
      <ol class="v6-clause-list">
        ${w.clauses.map((c) => `
          <li class="v6-clause-item">
            <span class="v6-clause-tag ${toneClass(c.severity === 'danger' ? 'danger' : c.severity === 'warn' ? 'warn' : 'brand')}">${esc(c.tag)}</span>
            <span class="v6-clause-text">${esc(c.demand)}</span>
          </li>
        `).join('')}
      </ol>
    </section>
  `
}

function renderEvidenceLedger(w: EvidenceLedgerWidget): string {
  return `
    <section class="v6-card" data-widget="evidence-ledger">
      <div class="v6-card-head">
        <h3 class="v6-card-title">${esc(w.title)}</h3>
        <span class="v6-card-sub">已核验 ${w.evidence.length} 份 · 待核实 ${w.unknowns.length} 项</span>
      </div>
      ${w.evidence.length > 0 ? `
        <div class="v6-ev-list">
          ${w.evidence.map((ev) => `
            <button type="button" class="v6-ev-row" data-action="open-evidence" data-evidence-id="${esc(ev.evidenceId)}">
              <div class="v6-ev-top">
                <span class="v6-ev-file">${esc(ev.file)} · ${esc(ev.locator)}</span>
                <span class="v6-tag ${ev.verified ? 'is-success' : 'is-warn'}">${ev.verified ? '原文已核验' : '待核验'}</span>
              </div>
              <div class="v6-ev-excerpt">${esc(ev.excerpt)}</div>
            </button>
          `).join('')}
        </div>
      ` : ''}
      ${w.unknowns.length > 0 ? `
        <div class="v6-unknowns-box" data-testid="v6-unknowns-box">
          <div class="v6-unknowns-title">待核实缺口（铁律：绝不填假 0）</div>
          ${w.unknowns.map((u, idx) => `
            <div class="v6-unknown-row">
              <div class="v6-unknown-main">
                <strong>${esc(u.field)}</strong>
                <span class="v6-unknown-src">缺：${esc(u.missingSource)}</span>
                <p>${esc(u.impact)}</p>
              </div>
              ${u.askPrompt ? `<button type="button" class="v6-btn v6-btn-outline" data-action="open-ask-user" data-unknown-idx="${idx}">模拟原生 ask_user 澄清</button>` : ''}
            </div>
          `).join('')}
        </div>
      ` : ''}
    </section>
  `
}

function renderSingleWidget(w: PresentationWidget, spec: PresentationSpecV2, density: CanvasDensity): string {
  switch (w.kind) {
    case 'verdict-hero':
      return renderVerdictHero(w, spec, density)
    case 'threshold-ruler':
      return renderThresholdRuler(w)
    case 'lever-sandbox':
      return renderLeverSandbox(w)
    case 'structure-waterfall':
      return renderStructureWaterfall(w)
    case 'cashflow-timeline':
      return renderCashflowTimeline(w)
    case 'sensitivity-matrix':
      return renderSensitivityMatrix(w)
    case 'clause-guard':
      return renderClauseGuard(w)
    case 'evidence-ledger':
      return renderEvidenceLedger(w)
  }
}

/**
 * Pure universal declarative renderer: renders ANY PresentationSpecV2 through the
 * exact same 8 widgets across full canvas, Chat ToolView, and Right Sidebar densities.
 */
export function renderPresentationCanvas(spec: PresentationSpecV2, density: CanvasDensity): string {
  const widgetsToShow = density === 'toolview'
    ? spec.widgets.filter((w) => w.kind === 'verdict-hero' || w.kind === 'threshold-ruler')
    : density === 'sidebar'
      ? spec.widgets.filter((w) => w.kind !== 'sensitivity-matrix')
      : spec.widgets

  const evChips = density === 'toolview' && spec.evidenceIds.length > 0
    ? `<div class="v6-tv-chips">
        ${spec.widgets
          .filter((w): w is EvidenceLedgerWidget => w.kind === 'evidence-ledger')
          .flatMap((w) => w.evidence)
          .slice(0, 3)
          .map((e) => `<button type="button" class="v6-mini-chip" data-action="open-evidence" data-evidence-id="${esc(e.evidenceId)}">📄 ${esc(e.file)}</button>`)
          .join('')}
      </div>`
    : ''

  return `
    <div class="v6-canvas-root is-density-${density}" data-deal-id="${esc(spec.dealId)}" data-archetype="${esc(spec.routing.archetypeId)}">
      <div class="v6-canvas-stack">
        ${widgetsToShow.map((w) => renderSingleWidget(w, spec, density)).join('')}
        ${evChips}
      </div>
    </div>
  `
}
