/**
 * V7 Executive Workflow Rigor & Audit Desk Interactive Prototype
 *
 * 3 Executive Surfaces:
 * 1. Chat Audit Sign-Off Card (live step-by-step replay + clickable checkpoint proof + jump to Desk)
 * 2. V7 Decision Desk (Anti-Self-Deception Audit Delta x Wave Ledger x Live Formula Negotiation Canvas)
 * 3. Review Process Charter Hub (6+1 models, plain-language multi-stage checkpoints, hard vs company rules,
 *    locality-first isolation badge + collapsed Consultant technical drawer with real override export)
 *
 * Strict invariants:
 * - Zero AI/developer jargon in default Boss view (both 21-term repo list + V7 workflow jargon list)
 * - Zero CJK characters in EN mode
 * - 100% real `deal-economics-core.ts`, `quote-core.ts`, and `workflow-gate-core.ts` BigInt math
 */
import {
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealEvaluationResult,
  type DealVerdict,
} from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  formatBpsBig,
  formatWanFromCents,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import {
  computeWorkflowWaves,
  type MultiRoleWorkflowSpec,
} from '../../../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts'
import {
  BLUEPRINTS,
  WORKFLOW_COMPOSITE,
  WORKFLOW_TRADE_EPC,
} from './generated-data.ts'
import {
  buildAllV7Scenarios,
  buildPolicyOverridePreview,
  getEvidenceDocument,
  type V7AuditStep,
  type V7CheckItem,
  type V7EvidenceItem,
  type V7Scenario,
} from './scenarios.ts'

type SurfaceTab = 'chat' | 'desk' | 'charter'
type Lang = 'zh' | 'en'
type Theme = 'light' | 'dark'

interface AppState {
  surface: SurfaceTab
  scenarioId: string
  selectedStepId: string
  activeEvidenceId: string | null
  showRight: boolean
  narrowSim: boolean
  lang: Lang
  theme: Theme
  /** Live replay step index: null = settled final state; 0..steps.length = replaying */
  replayTick: number | null
  /** Interactive negotiation overrides on View 2 (live BigInt recalc) */
  liveQuoteAdjPct: number
  livePayDays: number
  liveLockVerified: boolean
  /** View 2 read-only executive action feedback */
  draftActionMsg: string | null
  /** View 3 charter selection & company policy preview controls */
  selectedBlueprintId: string
  policyStrictAuth: boolean
  policyMaxPayGapDays: number
  consultantOpen: boolean
}

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatMoney(cents: bigint, lang: Lang): string {
  if (lang === 'en') {
    const neg = cents < 0n
    const abs = neg ? -cents : cents
    const wan = Number(abs) / 1_000_000
    if (wan >= 100) return `${neg ? '-' : ''}¥${(wan / 100).toFixed(2)}M`
    return `${neg ? '-' : ''}¥${Math.round(Number(abs) / 100).toLocaleString('en-US')}`
  }
  return formatWanFromCents(cents)
}

function verdictText(v: DealVerdict, lang: Lang): string {
  if (lang === 'zh') return v
  if (v === '能接') return 'Accept'
  if (v === '有条件接') return 'Conditional'
  if (v === '不能接') return 'Reject'
  return 'Needs Verification'
}

function verdictTone(v: DealVerdict): string {
  if (v === '能接') return 'is-success'
  if (v === '不能接') return 'is-danger'
  return 'is-warn'
}

function runStatusStamp(status: V7Scenario['runStatus'], lang: Lang): { label: string; tone: string } {
  if (status === 'completed') {
    return { label: lang === 'zh' ? '✓ 核验签收' : '✓ Verified & Signed', tone: 'is-success' }
  }
  if (status === 'degraded') {
    return { label: lang === 'zh' ? '⚠ 未见原件 · 翻回保守底线' : '⚠ Unverified · Conservative Floor', tone: 'is-warn' }
  }
  if (status === 'escalated') {
    return { label: lang === 'zh' ? '⚑ 触发红线 · 待老板拍板' : '⚑ Red-Line · Executive Sign-Off', tone: 'is-danger' }
  }
  return { label: lang === 'zh' ? '⏸ 缺关键材料 · 入口已拦停' : '⏸ Paused · Missing Key Inputs', tone: 'is-warn' }
}

function stepStamp(step: V7AuditStep, lang: Lang, replayPhase?: 'waiting' | 'running' | 'retrying' | 'done'): { label: string; tone: string } {
  if (replayPhase === 'waiting') {
    return { label: lang === 'zh' ? '待上一轮交接' : 'Awaiting Handoff', tone: 'is-muted' }
  }
  if (replayPhase === 'running') {
    return { label: lang === 'zh' ? '● 正在逐字核对原件…' : '● Auditing Originals…', tone: 'is-brand' }
  }
  if (replayPhase === 'retrying') {
    return { label: lang === 'zh' ? '↻ 发现疏漏 · 当场打回重查中' : '↻ Slip Caught · Rechecking', tone: 'is-warn' }
  }
  switch (step.status) {
    case 'completed':
      return { label: lang === 'zh' ? '✓ 一次签收' : '✓ Signed Off', tone: 'is-success' }
    case 'retried-passed':
      return { label: lang === 'zh' ? '↻ 打回重查 1 次 · 已纠偏' : '↻ Rechecked Once · Fixed', tone: 'is-brand' }
    case 'degraded':
      return { label: lang === 'zh' ? '⚠ 无原件 · 已翻回保守底线' : '⚠ Unverified · Conservative', tone: 'is-warn' }
    case 'escalated':
      return { label: lang === 'zh' ? '⚑ 触发红线 · 待老板拍板' : '⚑ Red-Line Sign-Off', tone: 'is-danger' }
    case 'clarified':
      return { label: lang === 'zh' ? '⏸ 缺关键参数 · 入口拦停' : '⏸ Paused at Intake', tone: 'is-warn' }
    case 'skipped':
      return { label: lang === 'zh' ? '⊘ 按单型结构自动跳过' : '⊘ Auto-Skipped', tone: 'is-muted' }
  }
}

function checkActionBadge(action: V7CheckItem['action'], lang: Lang): { label: string; tone: string } {
  switch (action) {
    case 'pass':
      return { label: lang === 'zh' ? '✓ 通过' : '✓ Passed', tone: 'is-success' }
    case 'retry':
      return { label: lang === 'zh' ? '↻ 打回重查后通过' : '↻ Fixed on Recheck', tone: 'is-brand' }
    case 'downgrade-unverified':
      return { label: lang === 'zh' ? '⚠ 翻回保守底线' : '⚠ Conservative Floor', tone: 'is-warn' }
    case 'escalate-boss':
      return { label: lang === 'zh' ? '⚑ 上报老板拍板' : '⚑ Boss Sign-Off', tone: 'is-danger' }
    case 'clarify':
      return { label: lang === 'zh' ? '⏸ 拦停补料' : '⏸ Clarify Inputs', tone: 'is-warn' }
    case 'block':
      return { label: lang === 'zh' ? '✕ 拦截' : '✕ Blocked', tone: 'is-danger' }
  }
}

function bossScopeLabel(raw: string, lang: Lang): string {
  if (raw.includes('原始资料')) return lang === 'zh' ? '原始资料' : 'Source Docs'
  if (raw.includes('报价')) return lang === 'zh' ? '报价资料' : 'Quote Files'
  if (raw.includes('规则')) return lang === 'zh' ? '公司财务口径' : 'Finance Policy'
  if (raw.includes('纯公式')) return lang === 'zh' ? '纯公式核算' : 'Formula Engine'
  return lang === 'zh' ? '只读业务资料' : 'Read-Only Files'
}

function bossDocLabel(file: string, lang: Lang): string {
  const clean = file.replace(/\.(md|csv|json)$/i, '').replace(/^原始资料\//, '')
  if (lang === 'zh') return clean
  if (clean.includes('滨海港务')) return 'Binhai Port Contract Supplement Draft'
  if (clean.includes('华东医院')) return 'East China Hospital CT Tender Memo'
  if (clean.includes('苏南智造')) return 'Sunan Mfg Stamped Authorization & Rebate Letter'
  if (clean.includes('岚山港')) return 'Lanshan Port Commitment Email (Workspace Original)'
  if (clean.includes('北岸医院')) return 'North Shore Hospital Legal Memo (Workspace Original)'
  if (clean.includes('江北机场')) return 'Jiangbei Airport Pre-Bid Memo (Workspace Original)'
  return 'Verified Source Record'
}

export function mountWorkflowAuditDeskV7(root: HTMLElement): void {
  const scenarios = buildAllV7Scenarios()
  const first = scenarios[0]

  const state: AppState = {
    surface: 'chat',
    scenarioId: first.id,
    selectedStepId: first.steps[0].stepId,
    activeEvidenceId: first.evidence[0]?.id ?? null,
    showRight: true,
    narrowSim: false,
    lang: 'zh',
    theme: 'light',
    replayTick: null,
    liveQuoteAdjPct: 0,
    livePayDays: 180,
    liveLockVerified: false,
    draftActionMsg: null,
    selectedBlueprintId: 'composite',
    policyStrictAuth: true,
    policyMaxPayGapDays: 150,
    consultantOpen: false,
  }

  let replayTimer: number | null = null

  const currentScenario = (): V7Scenario =>
    scenarios.find((s) => s.id === state.scenarioId) ?? scenarios[0]

  const syncScenarioDefaults = (sc: V7Scenario) => {
    state.selectedStepId = sc.steps[0]?.stepId ?? ''
    state.activeEvidenceId = sc.evidence[0]?.id ?? null
    state.replayTick = null
    state.liveQuoteAdjPct = 0
    state.livePayDays = sc.dealInput?.tradeEpc?.customerPayDays ?? 90
    state.liveLockVerified = false
    state.draftActionMsg = null
    if (replayTimer !== null) {
      window.clearInterval(replayTimer)
      replayTimer = null
    }
  }

  const computeLiveEvaluation = (sc: V7Scenario): { evalRes: DealEvaluationResult; modified: boolean } | null => {
    if (!sc.dealInput || !sc.evaluated) return null
    const modified = state.liveQuoteAdjPct !== 0
      || state.liveLockVerified
      || (sc.archetypeId === 'trade-epc' && sc.dealInput.tradeEpc && state.livePayDays !== sc.dealInput.tradeEpc.customerPayDays)
    if (!modified) return { evalRes: sc.evaluated, modified: false }

    const copy = JSON.parse(JSON.stringify(sc.dealInput)) as DealAnalyzeInput
    const factorNum = 100 + state.liveQuoteAdjPct
    if (copy.tradeEpc) {
      copy.tradeEpc = {
        ...copy.tradeEpc,
        quoteAmountCents: Math.round((copy.tradeEpc.quoteAmountCents * factorNum) / 100),
        customerPayDays: state.livePayDays,
        rebateLocked: state.liveLockVerified ? true : copy.tradeEpc.rebateLocked,
      }
    } else if (copy.composite) {
      copy.composite = {
        ...copy.composite,
        subPackages: copy.composite.subPackages.map((sp) => {
          const nextSp = { ...sp, lockedByContract: state.liveLockVerified ? true : sp.lockedByContract }
          if (nextSp.tradeEpc) {
            nextSp.tradeEpc = {
              ...nextSp.tradeEpc,
              quoteAmountCents: Math.round((nextSp.tradeEpc.quoteAmountCents * factorNum) / 100),
              rebateLocked: state.liveLockVerified ? true : nextSp.tradeEpc.rebateLocked,
            }
          }
          if (nextSp.fixedDelivery) {
            nextSp.fixedDelivery = {
              ...nextSp.fixedDelivery,
              quoteAmountCents: Math.round((nextSp.fixedDelivery.quoteAmountCents * factorNum) / 100),
            }
          }
          if (nextSp.recurringSaas) {
            nextSp.recurringSaas = {
              ...nextSp.recurringSaas,
              renewalLocked: state.liveLockVerified ? true : nextSp.recurringSaas.renewalLocked,
            }
          }
          return nextSp
        }),
      }
    }
    return { evalRes: evaluateDealEconomics(copy), modified: true }
  }

  const startLiveReplay = () => {
    const sc = currentScenario()
    if (replayTimer !== null) {
      window.clearInterval(replayTimer)
      replayTimer = null
    }
    state.replayTick = 0
    render()
    const totalTicks = sc.steps.length + 2
    replayTimer = window.setInterval(() => {
      if (state.replayTick === null) {
        if (replayTimer !== null) window.clearInterval(replayTimer)
        replayTimer = null
        return
      }
      state.replayTick += 1
      if (state.replayTick >= totalTicks) {
        state.replayTick = null
        if (replayTimer !== null) window.clearInterval(replayTimer)
        replayTimer = null
      }
      render()
    }, 950)
  }

  const replayPhaseForStep = (step: V7AuditStep, idx: number): 'waiting' | 'running' | 'retrying' | 'done' | undefined => {
    if (state.replayTick === null) return undefined
    if (state.replayTick === 0) return 'waiting'
    const stepPos = idx + 1
    if (state.replayTick < stepPos) return 'waiting'
    if (state.replayTick === stepPos) {
      return step.retryStory ? 'retrying' : 'running'
    }
    return 'done'
  }

  const renderDeltaStrip = (sc: V7Scenario): string => {
    if (!sc.auditDelta) return ''
    const d = sc.auditDelta
    const zh = state.lang === 'zh'
    return `
      <div class="v7-delta-strip" data-testid="v7-audit-delta">
        <div class="v7-delta-col is-pre">
          <span class="v7-delta-label">${esc(zh ? d.preLabelZh : d.preLabelEn)}</span>
          <div class="v7-delta-num v7-tabular">${esc(formatMoney(d.preNetProfitCents, state.lang))}</div>
          <div class="v7-delta-meta">
            <span>${zh ? '账面毛利率' : 'Claimed Margin'} ${d.prePrimaryBps !== null ? esc(formatBpsBig(d.prePrimaryBps)) : '—'}</span>
            <span class="v7-badge ${verdictTone(d.preVerdict)}">${esc(verdictText(d.preVerdict, state.lang))}</span>
          </div>
        </div>
        <div class="v7-delta-bridge">
          <strong>${zh ? `原件核验纠偏 · 立避虚高 ${formatMoney(d.preventedCents, 'zh')}` : `Audit Correction · Avoided ${formatMoney(d.preventedCents, 'en')}`}</strong>
          <span>${esc(zh ? d.summaryZh : d.summaryEn)}</span>
        </div>
        <div class="v7-delta-col is-post">
          <span class="v7-delta-label">${zh ? '联审实锁底线（纯公式核算）' : 'Verified Conservative Floor (Formula)'}</span>
          <div class="v7-delta-num v7-tabular" style="color:var(--dbt-danger)">${esc(formatMoney(d.postNetProfitCents, state.lang))}</div>
          <div class="v7-delta-meta">
            <span>${zh ? '实锁毛利率' : 'Verified Margin'} ${d.postPrimaryBps !== null ? esc(formatBpsBig(d.postPrimaryBps)) : '—'}</span>
            <span class="v7-stamp ${verdictTone(d.postVerdict)}">${esc(verdictText(d.postVerdict, state.lang))}</span>
          </div>
        </div>
      </div>
    `
  }

  const renderApprovalBanner = (sc: V7Scenario, withButtons: boolean): string => {
    if (!sc.humanApprovalNeeded) return ''
    const zh = state.lang === 'zh'
    return `
      <div class="v7-approval-banner" data-testid="v7-approval-banner">
        <div class="v7-approval-top">
          <div class="v7-approval-text">⚑ ${esc(zh ? sc.approvalBannerZh : sc.approvalBannerEn)}</div>
          ${withButtons ? `
            <div class="v7-approval-actions">
              <button type="button" class="v7-btn v7-btn-primary" data-action="draft-return">${zh ? '生成退回补料话术（只读）' : 'Draft Return Note (Read-Only)'}</button>
              <button type="button" class="v7-btn" data-action="draft-hold">${zh ? '按实锁底线出拒绝纪要' : 'Draft Reject Summary'}</button>
            </div>
          ` : ''}
        </div>
        ${state.draftActionMsg ? `<div class="v7-draft-feedback" data-testid="v7-draft-feedback">${esc(state.draftActionMsg)}</div>` : ''}
      </div>
    `
  }

  const renderClarifyBox = (sc: V7Scenario): string => {
    if (!sc.clarifyQuestions || sc.clarifyQuestions.length === 0) return ''
    const zh = state.lang === 'zh'
    return `
      <div class="v7-clarify-box" data-testid="v7-clarify-box">
        <div style="font-weight:700;font-size:12.5px">⏸ ${zh ? '入口核验已主动拦停：以下 2 项关键参数未齐，系统严守底线绝不瞎猜' : 'Paused at Intake Gate: 2 critical terms missing — zero guesswork allowed'}</div>
        <div class="v7-clarify-list">
          ${sc.clarifyQuestions.map((q) => `
            <div class="v7-clarify-card">
              <div class="v7-clarify-field">${esc(zh ? q.field : 'Missing Term')}</div>
              <div class="v7-clarify-q">${esc(zh ? q.questionZh : q.questionEn)}</div>
              <div class="v7-clarify-impact">${esc(zh ? q.impactZh : q.impactEn)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `
  }

  const renderWaveStepperAndProof = (sc: V7Scenario): string => {
    const zh = state.lang === 'zh'
    const maxWave = sc.steps.reduce((acc, s) => Math.max(acc, s.wave), 0)
    const waveIndices = Array.from({ length: maxWave + 1 }, (_, i) => i)
    const selectedStep = sc.steps.find((s) => s.stepId === state.selectedStepId) ?? sc.steps[0]

    const wavesHtml = waveIndices.map((wIdx) => {
      const stepsInWave = sc.steps
        .map((step, globalIdx) => ({ step, globalIdx }))
        .filter((x) => x.step.wave === wIdx)
      const isParallel = stepsInWave.length > 1
      const isFinalFormula = stepsInWave.every((x) => x.step.kind === 'host-deterministic')
      const headLabel = zh
        ? `第 ${wIdx + 1} 轮${isParallel ? ` · ${stepsInWave.length} 岗并行分审` : isFinalFormula ? ' · 财务纯公式终审' : wIdx === 0 ? ' · 前置采证核验' : ' · 专项风险复核'}`
        : `Round ${wIdx + 1}${isParallel ? ` · ${stepsInWave.length} Parallel Lanes` : isFinalFormula ? ' · Formula Judge' : wIdx === 0 ? ' · Intake Evidence' : ' · Specialist Review'}`

      return `
        <div class="v7-wave-col ${isParallel ? 'is-parallel' : ''}" data-wave="${wIdx}">
          <div class="v7-wave-head">
            <span>${esc(headLabel)}</span>
            ${isParallel ? `<span class="v7-badge is-brand">${zh ? '并行' : 'Parallel'}</span>` : ''}
          </div>
          ${stepsInWave.map(({ step, globalIdx }) => {
            const rp = replayPhaseForStep(step, globalIdx)
            const st = stepStamp(step, state.lang, rp)
            const isSel = selectedStep?.stepId === step.stepId
            const extraCls = [
              isSel ? 'is-selected' : '',
              rp === 'running' || rp === 'retrying' ? 'is-active-replay' : '',
              rp === 'waiting' ? 'is-waiting' : '',
              step.status === 'skipped' && !rp ? 'is-skipped' : '',
            ].filter(Boolean).join(' ')
            const checkCount = step.checks.length
            const retryTag = step.attempts > 1 && rp !== 'waiting'
              ? (zh ? `核查 ${step.attempts} 轮` : `${step.attempts} passes`)
              : (step.status === 'skipped' ? (zh ? '已跳过' : 'Skipped') : (zh ? '1 轮签收' : '1 pass'))

            return `
              <button type="button" class="v7-step-card ${extraCls}" data-step-id="${esc(step.stepId)}">
                <div class="v7-step-top">
                  <span class="v7-step-title">${esc(zh ? step.titleZh : step.titleEn)}</span>
                  <span class="v7-badge ${st.tone}">${esc(st.label)}</span>
                </div>
                <div class="v7-step-summary">${esc(
                  rp === 'waiting'
                    ? (zh ? '等待前序关口签收交接…' : 'Waiting for upstream checkpoint handoff…')
                    : rp === 'running'
                      ? (zh ? '正在按只读资料范围逐字检索原件并核验口径…' : 'Scanning read-only source files and verifying terms verbatim…')
                      : rp === 'retrying'
                        ? (zh ? '初稿未通过出口核验，已退回本岗定向重查 1 次…' : 'Attempt 1 failed exit check; returned for targeted recheck…')
                        : (step.status === 'skipped'
                          ? (zh ? (step.skipReasonZh ?? step.outputSummaryZh) : (step.skipReasonEn ?? step.outputSummaryEn))
                          : (zh ? step.outputSummaryZh : step.outputSummaryEn)),
                )}</div>
                <div class="v7-step-foot">
                  <span>${esc(step.evidenceScopes.map((s) => bossScopeLabel(s, state.lang)).join(' · '))}</span>
                  <span>${checkCount > 0 ? (zh ? `${checkCount} 项核验 · ` : `${checkCount} checks · `) : ''}${esc(retryTag)}</span>
                </div>
              </button>
            `
          }).join('')}
        </div>
      `
    }).join('')

    const proofEvItems = selectedStep
      ? sc.evidence.filter((e) => selectedStep.evidenceIds.includes(e.id))
      : []

    const proofHtml = selectedStep ? `
      <div class="v7-proof-panel" data-testid="v7-proof-panel">
        <div class="v7-proof-head">
          <div>
            <strong>${zh ? '单关核验回执' : 'Checkpoint Verification Receipt'} · ${esc(zh ? selectedStep.titleZh : selectedStep.titleEn)}</strong>
            <span class="v7-badge is-muted" style="margin-left:6px">${zh ? '只读边界：' : 'Read-Only Scope: '}${esc(selectedStep.evidenceScopes.map((s) => bossScopeLabel(s, state.lang)).join(' / '))}</span>
          </div>
          <span class="v7-stamp ${stepStamp(selectedStep, state.lang).tone}">${esc(stepStamp(selectedStep, state.lang).label)}</span>
        </div>

        ${selectedStep.retryStory ? `
          <div class="v7-retry-story" data-testid="v7-retry-story">
            <div class="v7-retry-col">
              <strong>① ${zh ? '初审拦截原因' : '1. Initial Catch'}</strong>
              <div>${esc(zh ? selectedStep.retryStory.firstFailZh : selectedStep.retryStory.firstFailEn)}</div>
            </div>
            <div class="v7-retry-col">
              <strong>② ${zh ? '系统打回复核动作' : '2. Automated Recheck'}</strong>
              <div>${esc(zh ? selectedStep.retryStory.retryActionZh : selectedStep.retryStory.retryActionEn)}</div>
            </div>
            <div class="v7-retry-col">
              <strong>③ ${zh ? '终裁落盘处理' : '3. Final Resolution'}</strong>
              <div>${esc(zh ? selectedStep.retryStory.finalOutcomeZh : selectedStep.retryStory.finalOutcomeEn)}</div>
            </div>
          </div>
        ` : ''}

        ${selectedStep.status === 'skipped' ? `
          <div class="v7-check-row">
            <div class="v7-check-main">
              <div class="v7-check-title">${zh ? '条件分支说明' : 'Conditional Routing Note'}</div>
              <div class="v7-check-detail">${esc(zh ? (selectedStep.skipReasonZh ?? '') : (selectedStep.skipReasonEn ?? ''))}</div>
            </div>
            <span class="v7-badge is-muted">${zh ? '免核跳过' : 'Auto-Skipped'}</span>
          </div>
        ` : `
          <div class="v7-check-list">
            ${selectedStep.checks.map((ck) => {
              const ab = checkActionBadge(ck.action, state.lang)
              const lockTag = ck.lockLevel === 'invariant'
                ? `<span class="v7-lock-pill is-hard">🔒 ${zh ? '公司硬底线' : 'Hard Floor'}</span>`
                : `<span class="v7-lock-pill is-policy">⚖️ ${zh ? '企业可调规则' : 'Company Policy'}</span>`
              const phaseTag = ck.phase === 'entry'
                ? `<span class="v7-badge is-muted">${zh ? '进门检录' : 'Intake'}</span>`
                : `<span class="v7-badge is-muted">${zh ? '出门签收' : 'Exit Check'}</span>`
              return `
                <div class="v7-check-row">
                  <div class="v7-check-main">
                    <div class="v7-check-title">
                      ${phaseTag}
                      <span>${esc(zh ? ck.labelZh : ck.labelEn)}</span>
                      ${lockTag}
                    </div>
                    <div class="v7-check-detail">${esc(zh ? ck.detailZh : ck.detailEn)}</div>
                  </div>
                  <span class="v7-badge ${ab.tone}">${esc(ab.label)}</span>
                </div>
              `
            }).join('')}
          </div>
        `}

        ${proofEvItems.length > 0 ? `
          <div class="v7-ev-row">
            <span style="font-size:11.5px;color:var(--dbt-muted);font-weight:600">${zh ? '本关关联原件：' : 'Linked Originals:'}</span>
            ${proofEvItems.map((ev) => `
              <button type="button" class="v7-ev-btn ${state.activeEvidenceId === ev.id ? 'is-active' : ''}" data-evidence-id="${esc(ev.id)}">
                📄 ${esc(bossDocLabel(ev.file, state.lang))} · ${esc(zh ? ev.locator : 'Verified Proof')}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    ` : ''

    return `
      <div class="v7-wave-rail" data-testid="v7-wave-rail">${wavesHtml}</div>
      ${proofHtml}
    `
  }

  const renderTallyBar = (sc: V7Scenario): string => {
    const zh = state.lang === 'zh'
    const g = sc.gateSummary
    return `
      <div class="v7-tally-bar" data-testid="v7-tally-bar">
        <div class="v7-tally-group">
          <strong>${zh ? `共 ${g.total} 项严格核验` : `${g.total} Strict Checks`}</strong>
          <span class="v7-badge is-muted">🔒 ${zh ? `公司硬底线 ${g.invariantTotal}` : `Hard Floor ${g.invariantTotal}`}</span>
          ${g.policyTotal > 0 ? `<span class="v7-badge is-brand">⚖️ ${zh ? `企业策略 ${g.policyTotal}` : `Policy ${g.policyTotal}`}</span>` : ''}
        </div>
        <div class="v7-tally-group">
          <span class="v7-badge is-success">${zh ? `通过 ${g.passed}` : `Passed ${g.passed}`}</span>
          ${g.retried > 0 ? `<span class="v7-badge is-brand">${zh ? `打回纠偏 ${g.retried}` : `Rechecked ${g.retried}`}</span>` : ''}
          ${g.downgraded > 0 ? `<span class="v7-badge is-warn">${zh ? `翻回保守 ${g.downgraded}` : `Conservative ${g.downgraded}`}</span>` : ''}
          ${g.escalated > 0 ? `<span class="v7-badge is-danger">${zh ? `红线拍板 ${g.escalated}` : `Red-Line ${g.escalated}`}</span>` : ''}
          ${g.blocked > 0 ? `<span class="v7-badge is-warn">${zh ? `缺料拦停 ${g.blocked}` : `Paused ${g.blocked}`}</span>` : ''}
        </div>
      </div>
    `
  }

  const renderChatView = (sc: V7Scenario): string => {
    const zh = state.lang === 'zh'
    const stamp = runStatusStamp(sc.runStatus, state.lang)
    const isReplaying = state.replayTick !== null
    return `
      <div class="v7-chat-bubble is-boss">
        <div class="v7-chat-role">
          <span>${zh ? '老板提问' : 'Executive Request'}</span>
          <span>${esc(sc.dealId)} · ${esc(sc.asOf)}</span>
        </div>
        <p class="v7-chat-text">${esc(zh ? sc.bossPromptZh : sc.bossPromptEn)}</p>
      </div>

      <div class="v7-chat-bubble">
        <div class="v7-chat-role">
          <span>${zh ? '生意管家 · 严审会签回执' : 'Business Butler · Rigorous Audit Receipt'}</span>
          <span class="v7-badge is-muted">${zh ? '只读边界 · 零外部写入' : 'Read-Only · Zero External Write'}</span>
        </div>
        <p class="v7-chat-text">${esc(zh ? sc.butlerIntroZh : sc.butlerIntroEn)}</p>
      </div>

      <section class="v7-card" data-testid="v7-audit-toolview-card">
        <div class="v7-card-head">
          <div>
            <div class="v7-card-kicker">
              <span class="v7-badge is-brand">${esc(zh ? sc.archetypeZh : sc.archetypeEn)}</span>
              <span class="v7-stamp ${stamp.tone}">${esc(stamp.label)}</span>
              <span class="v7-stamp ${verdictTone(sc.verdict)}" data-testid="v7-verdict-stamp">${esc(verdictText(sc.verdict, state.lang))}</span>
            </div>
            <h2 class="v7-card-title">${esc(zh ? sc.workflowTitleZh : sc.workflowTitleEn)} · ${esc(zh ? sc.dealTitleZh : sc.dealTitleEn)}</h2>
            <p class="v7-card-sub">${esc(zh ? sc.headlineZh : sc.headlineEn)}</p>
          </div>
          <div class="v7-card-actions">
            <button type="button" class="v7-btn" data-action="replay-audit">
              ${isReplaying ? (zh ? '● 正在回放逐关核查…' : '● Replaying…') : (zh ? '▶ 模拟逐关核查过程' : '▶ Replay Step-by-Step')}
            </button>
            <button type="button" class="v7-btn v7-btn-primary" data-action="open-desk">
              ${zh ? '展开联审卷宗 →' : 'Open Full Dossier →'}
            </button>
          </div>
        </div>

        ${isReplaying ? `
          <div class="v7-replay-bar" data-testid="v7-replay-bar">
            <span><span class="v7-replay-dot"></span>${zh ? '事中实时态预览：先按本类生意规程铺开全部关卡骨架，再随各专员逐关签收/打回实时点亮（绝不空白干等）' : 'Live Execution Preview: Full charter skeleton renders immediately and lights up each specialist checkpoint in real time'}</span>
            <button type="button" class="v7-btn v7-btn-ghost" data-action="stop-replay">${zh ? '直接看终审结果' : 'Skip to Final'}</button>
          </div>
        ` : ''}

        ${renderDeltaStrip(sc)}
        ${renderApprovalBanner(sc, false)}
        ${renderClarifyBox(sc)}
        ${renderTallyBar(sc)}
        ${renderWaveStepperAndProof(sc)}
      </section>
    `
  }

  const renderDeskView = (sc: V7Scenario): string => {
    const zh = state.lang === 'zh'
    const stamp = runStatusStamp(sc.runStatus, state.lang)
    const live = computeLiveEvaluation(sc)
    const ev = live?.evalRes ?? sc.evaluated
    const primaryBps = ev && ev.primaryMetric.unit === 'bps' ? ev.primaryMetric.valueBps : null
    const clauseLabel = (key: string): string => {
      const zhMap: Record<string, string> = {
        'trade.lockRebate': '原厂返点未取得书面盖章锁定，禁止计入保底净利',
        'trade.backToBackTerms': '上下游账期严重错配，须同步绑定背靠背付款或压短客户回款天数',
        'trade.arrivalAcceptance': '存在高比例质保金押款，须明确到货验收节点与释放周期',
        'trade.priceFloor': '当前实锁净利率低于公司目标线，需上调报价或核减通道成本',
        'saas.onboardingFee': '首年实施上线投入较高，须收取独立上线实施费避免未续约亏损',
        'composite.masterSubContract': '含未锁约子包，须签主从交叉违约锁约条款，严禁用未来收益补贴当前亏损',
        'composite.separateMilestones': '硬件、实施与运维须分包独立验收结算，防止尾款互相卡死',
        'composite.slaBoundary': '托管运维须明确服务边界与超额工单计费标准，防范隐性人天溢出',
      }
      if (zh) return zhMap[key] ?? '存在需老板重点把关的商务红线条款'
      const enMap: Record<string, string> = {
        'trade.lockRebate': 'Vendor rebate lacks signed written lock; excluded from conservative profit',
        'trade.backToBackTerms': 'Severe AR/AP term mismatch; enforce back-to-back payment or shorten AR days',
        'trade.arrivalAcceptance': 'High retention holdback; specify delivery acceptance & release milestones',
        'trade.priceFloor': 'Verified net margin is below company target; raise quote or trim pass-through cost',
        'saas.onboardingFee': 'Charge upfront onboarding fee to protect against year-1 non-renewal loss',
        'composite.masterSubContract': 'Bind cross-default master contract so unlocked future packages cannot subsidize losses',
        'composite.separateMilestones': 'Separate delivery & payment milestones per sub-package to prevent cross-blocking',
        'composite.slaBoundary': 'Cap recurring ops SLA boundaries and bill out-of-scope tickets separately',
      }
      return enMap[key] ?? key.replace(/[._]/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
    }

    const financialSection = ev ? `
      <section class="v7-card" data-testid="v7-live-financial-canvas">
        <div class="v7-card-head">
          <div>
            <div class="v7-card-kicker">
              <span class="v7-badge is-brand">${zh ? '核验实锁财务画布 · 实时纯公式' : 'Verified Formula Financial Canvas'}</span>
              ${live?.modified ? `<span class="v7-badge is-warn">${zh ? '已进入老板谈判试算态' : 'Live Negotiation Simulation'}</span>` : `<span class="v7-badge is-muted">${zh ? '当前为原件实锁基线' : 'Verified Audit Baseline'}</span>`}
            </div>
            <h3 class="v7-card-title">${zh ? '如果让销售补齐原件或重谈条件，这单能翻盘吗？' : 'Can renegotiating terms or signing missing proofs turn this deal around?'}</h3>
          </div>
          ${live?.modified ? `<button type="button" class="v7-btn" data-action="reset-levers">${zh ? '恢复联审实锁基线' : 'Reset to Audited Floor'}</button>` : ''}
        </div>

        <div class="v7-kpi-grid">
          <div class="v7-kpi-cell">
            <div class="v7-kpi-label">${zh ? '最终接单结论' : 'Live Verdict'}</div>
            <div class="v7-kpi-val" data-testid="v7-live-verdict" style="color:${ev.verdict === '能接' ? 'var(--dbt-success)' : ev.verdict === '不能接' ? 'var(--dbt-danger)' : 'var(--dbt-warn)'}">${esc(verdictText(ev.verdict, state.lang))}</div>
            <div class="v7-kpi-sub">${zh ? '纯公式实时重算' : 'Exact formula math'}</div>
          </div>
          <div class="v7-kpi-cell">
            <div class="v7-kpi-label">${zh ? '实锁净利润' : 'Verified Net Profit'}</div>
            <div class="v7-kpi-val v7-tabular" data-testid="v7-live-profit">${esc(formatMoney(ev.netProfitCents, state.lang))}</div>
            <div class="v7-kpi-sub">${zh ? '不含税收入 ' : 'Ex-Tax Rev '}${esc(formatMoney(ev.revExVatCents, state.lang))}</div>
          </div>
          <div class="v7-kpi-cell">
            <div class="v7-kpi-label">${zh ? '核心指标（实锁毛利率）' : 'Primary Margin'}</div>
            <div class="v7-kpi-val v7-tabular" data-testid="v7-live-margin">${primaryBps !== null ? esc(formatBpsBig(primaryBps)) : '—'}</div>
            <div class="v7-kpi-sub">${zh ? `底线 ${formatBpsBig(BigInt(ev.primaryMetric.floorVal))} / 目标 ${formatBpsBig(BigInt(ev.primaryMetric.targetVal))}` : `Floor ${formatBpsBig(BigInt(ev.primaryMetric.floorVal))} / Target ${formatBpsBig(BigInt(ev.primaryMetric.targetVal))}`}</div>
          </div>
          <div class="v7-kpi-cell">
            <div class="v7-kpi-label">${zh ? '必谈红线条款' : 'Mandatory Clauses'}</div>
            <div class="v7-kpi-val v7-tabular">${ev.clauses.length} ${zh ? '条' : ''}</div>
            <div class="v7-kpi-sub">${ev.peakCashOutCents > 0n ? `${zh ? '峰值垫资 ' : 'Peak Cash '}${esc(formatMoney(ev.peakCashOutCents, state.lang))}` : (zh ? '无额外峰值垫资' : 'No excess cash peak')}</div>
          </div>
        </div>

        <div class="v7-lever-grid">
          <div class="v7-lever-box">
            <div class="v7-lever-head">
              <span>${zh ? '含税报价谈判调整' : 'Quote Price Adjustment'}</span>
              <span class="v7-tabular" style="color:var(--dbt-brand)">${state.liveQuoteAdjPct >= 0 ? '+' : ''}${state.liveQuoteAdjPct}%</span>
            </div>
            <input type="range" class="v7-slider" min="-5" max="15" step="1" value="${state.liveQuoteAdjPct}" data-lever="quote-pct" />
            <div style="font-size:11px;color:var(--dbt-muted)">${zh ? '拖动模拟涨价/让利，0 毫秒纯公式联动结论' : 'Drag to test price negotiation with instant exact recalculation'}</div>
          </div>

          ${sc.archetypeId === 'trade-epc' ? `
            <div class="v7-lever-box">
              <div class="v7-lever-head">
                <span>${zh ? '客户约定回款天数' : 'Customer Payment Days'}</span>
                <span class="v7-tabular" style="color:var(--dbt-brand)">${state.livePayDays} ${zh ? '天' : 'days'}</span>
              </div>
              <input type="range" class="v7-slider" min="30" max="240" step="15" value="${state.livePayDays}" data-lever="pay-days" />
              <div style="font-size:11px;color:var(--dbt-muted)">${zh ? '压短客户回款天数以降低资金占用与峰值垫资' : 'Shorten AR days to relieve financing cost and cash peak'}</div>
            </div>
          ` : ''}

          <div class="v7-lever-box">
            <div class="v7-lever-head">
              <span>${zh ? '如果销售补签书面锁约/返点函' : 'If Missing Proof Is Signed'}</span>
              <span class="v7-badge ${state.liveLockVerified ? 'is-success' : 'is-warn'}">${state.liveLockVerified ? (zh ? '假设已补齐原件' : 'Signed Proof') : (zh ? '当前无原件' : 'Unverified')}</span>
            </div>
            <button type="button" class="v7-toggle-btn ${state.liveLockVerified ? 'is-on' : ''}" data-action="toggle-lock-sim">
              ${state.liveLockVerified
                ? (zh ? '✓ 已模拟补齐盖章确认函（点击切回无原件底线）' : '✓ Simulating Signed Written Proof (Click to Revert)')
                : (zh ? '点击试算：若补签盖章原件后净利与结论变化' : 'Simulate: Impact if Written Proof Is Obtained')}
            </button>
          </div>
        </div>

        ${ev.clauses.length > 0 ? `
          <div>
            <div style="font-weight:700;font-size:12px;margin-bottom:6px">${zh ? '本单必谈红线条款清单' : 'Mandatory Negotiation Clauses'}</div>
            <ul class="v7-clause-list">
              ${ev.clauses.map((c) => `
                <li class="v7-clause-item">
                  <span class="v7-badge ${c.severity === 'danger' ? 'is-danger' : 'is-warn'}">${c.severity === 'danger' ? (zh ? '红线' : 'Blocker') : (zh ? '必谈' : 'Clause')}</span>
                  <span>${esc(clauseLabel(c.key))}</span>
                </li>
              `).join('')}
            </ul>
          </div>
        ` : ''}
      </section>
    ` : ''

    return `
      <section class="v7-card" data-testid="v7-decision-desk">
        <div class="v7-card-head">
          <div>
            <div class="v7-card-kicker">
              <span class="v7-badge is-brand">${zh ? '决策研判台 · 联审卷宗' : 'Decision Desk · Audit Dossier'}</span>
              <span class="v7-stamp ${stamp.tone}">${esc(stamp.label)}</span>
              <span class="v7-stamp ${verdictTone(sc.verdict)}">${esc(verdictText(sc.verdict, state.lang))}</span>
            </div>
            <h2 class="v7-card-title">${esc(zh ? sc.dealTitleZh : sc.dealTitleEn)}</h2>
            <p class="v7-card-sub">${esc(zh ? sc.customerZh : sc.customerEn)} · ${esc(sc.dealId)} · ${esc(zh ? sc.archetypeZh : sc.archetypeEn)}</p>
          </div>
          <div class="v7-card-actions">
            <button type="button" class="v7-btn" data-action="back-to-chat">← ${zh ? '返回对话会签单' : 'Back to Chat'}</button>
          </div>
        </div>

        ${renderDeltaStrip(sc)}
        ${renderApprovalBanner(sc, true)}
        ${renderClarifyBox(sc)}
        ${renderTallyBar(sc)}
        ${renderWaveStepperAndProof(sc)}
      </section>

      ${financialSection}
    `
  }

  const renderCharterView = (): string => {
    const zh = state.lang === 'zh'
    const bps = BLUEPRINTS as unknown as ReadonlyArray<{
      readonly id: string
      readonly slug: string
      readonly code: string
      readonly nameZh: string
      readonly nameEn: string
      readonly summaryZh: string
      readonly summaryEn: string
      readonly examplesZh: string
      readonly examplesEn: string
    }>
    const selectedBp = bps.find((b) => b.id === state.selectedBlueprintId) ?? bps[0]
    const attachedWf: MultiRoleWorkflowSpec | null = selectedBp.id === 'composite'
      ? (WORKFLOW_COMPOSITE as unknown as MultiRoleWorkflowSpec)
      : selectedBp.id === 'trade-epc'
        ? (WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec)
        : null

    const waves = attachedWf ? computeWorkflowWaves(attachedWf.steps) : null
    const overrideText = buildPolicyOverridePreview(state.policyStrictAuth, state.policyMaxPayGapDays)

    return `
      <section class="v7-card" data-testid="v7-charter-hub">
        <div class="v7-card-head">
          <div>
            <div class="v7-card-kicker">
              <span class="v7-badge is-brand">${zh ? '事前透明 · 审单规程蓝图' : 'Pre-Audit Transparency · Review Charter'}</span>
              <span class="v7-badge is-success">✓ ${zh ? '每类生意独立维护 · 局部调整不牵连全局' : 'Per-Line Isolated · Local Changes Stay Local'}</span>
            </div>
            <h2 class="v7-card-title">${zh ? '不同生意的审单规程与核查红线' : 'Deal Review Charters & Strict Checkpoint Rules'}</h2>
            <p class="v7-card-sub">${zh ? '规矩提前写死、各岗独立分工：老板一眼看清哪些是公司绝不松动的硬底线，哪些可按自家行业灵活收紧。' : 'Rules are explicitly declared beforehand: clearly see unbreakable company floors vs adjustable business policies.'}</p>
          </div>
        </div>

        <div class="v7-arch-grid" role="tablist">
          ${bps.map((bp) => {
            const hasMulti = bp.id === 'composite' || bp.id === 'trade-epc'
            return `
              <button type="button" role="tab" aria-selected="${bp.id === selectedBp.id}" class="v7-arch-tile ${bp.id === selectedBp.id ? 'is-active' : ''}" data-bp-id="${esc(bp.id)}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <span class="v7-tabular" style="font-size:11px;font-weight:700;color:var(--dbt-muted)">${esc(bp.code)}</span>
                  <span class="v7-badge ${hasMulti ? 'is-brand' : 'is-muted'}">${hasMulti ? (zh ? '多岗联审' : 'Multi-Role') : (zh ? '标准核查' : 'Standard')}</span>
                </div>
                <div style="font-weight:700;font-size:12.5px">${esc(zh ? bp.nameZh : bp.nameEn)}</div>
              </button>
            `
          }).join('')}
        </div>

        <div class="v7-proof-panel" data-testid="v7-charter-detail">
          <div class="v7-proof-head">
            <div>
              <strong style="font-size:14px">${esc(selectedBp.code)} · ${esc(zh ? selectedBp.nameZh : selectedBp.nameEn)}</strong>
              <div style="font-size:12px;color:var(--dbt-muted);margin-top:2px">${esc(zh ? selectedBp.summaryZh : selectedBp.summaryEn)}</div>
            </div>
            ${attachedWf ? `<span class="v7-stamp is-brand">${zh ? '已配专属多岗联审流水线' : 'Dedicated Multi-Role Pipeline'}</span>` : `<span class="v7-stamp is-muted">${zh ? '按需可独立增配专属流水线' : 'Ready for Local Pipeline Add-On'}</span>`}
          </div>

          ${attachedWf && waves ? `
            <div class="v7-wave-rail">
              ${waves.waves.map((waveSteps, wIdx) => {
                const isParallel = waveSteps.length > 1
                return `
                  <div class="v7-wave-col ${isParallel ? 'is-parallel' : ''}">
                    <div class="v7-wave-head">
                      <span>${zh ? `第 ${wIdx + 1} 轮${isParallel ? ' · 并行分审' : ''}` : `Round ${wIdx + 1}${isParallel ? ' · Parallel' : ''}`}</span>
                      ${isParallel ? `<span class="v7-badge is-brand">${zh ? '并行' : 'Parallel'}</span>` : ''}
                    </div>
                    ${waveSteps.map((st) => {
                      const hardChecks = [...st.entryGate.checks, ...st.exitGate.checks].filter((c) => c.lockLevel === 'invariant')
                      const polChecks = [...st.entryGate.checks, ...st.exitGate.checks].filter((c) => c.lockLevel === 'policy')
                      const bossStepCopy: Record<string, { zhTitle: string; enTitle: string; zhDesc: string; enDesc: string }> = {
                        'scope-lock-audit': {
                          zhTitle: '合同拆包与锁约核验专员',
                          enTitle: 'Contract Scope & Lock Auditor',
                          zhDesc: '逐字核验每个子包是否签有不可撤销锁约原件，未见原件自动翻回保守底线。',
                          enDesc: 'Verifies written lock clauses per sub-package; unverified claims downgrade automatically.',
                        },
                        'trade-subpkg-audit': {
                          zhTitle: '贸易硬件子包专项专员',
                          enTitle: 'Hardware Trade Specialist',
                          zhDesc: '复核设备采购成本、返点书面确认函与上下游付款错配风险，绝不代算净利。',
                          enDesc: 'Audits hardware BOM, written rebate letters & cash terms without mental math.',
                        },
                        'delivery-ops-audit': {
                          zhTitle: '实施与运维风险专员',
                          enTitle: 'Delivery & Ops Risk Specialist',
                          zhDesc: '复核实施范围边界、人天风险与续约锁定期；不含此类子包时自动跳过。',
                          enDesc: 'Reviews scope boundaries & renewal locks; auto-skips if bundle has no delivery/ops.',
                        },
                        'evidence-collect': {
                          zhTitle: '贸易资质与返点采证专员',
                          enTitle: 'Trade Qualification & Rebate Auditor',
                          zhDesc: '逐字核验原厂返点书面函与项目授权书；无原件绝不计入保底毛利，缺授权可升级老板拍板。',
                          enDesc: 'Verifies stamped vendor rebate & dealer authorization letters; escalates missing auth.',
                        },
                        'cashflow-risk-review': {
                          zhTitle: '账期与垫资风险专员',
                          enTitle: 'Payment Terms & Cash-Trap Auditor',
                          zhDesc: '必查上下游账期天数与质保金押款；缺账期参数直接入口拦停补料，拒绝盲猜。',
                          enDesc: 'Audits AR/AP days & retention holdback; pauses at intake if payment terms are missing.',
                        },
                        'host-economics-judge': {
                          zhTitle: '财务底线终审（纯公式核算）',
                          enTitle: 'Deterministic Formula Financial Judge',
                          zhDesc: '由纯公式引擎逐分核算净利、真实毛利率与峰值垫资，严守收支平衡与底线红线一致。',
                          enDesc: 'Computes exact net profit, margin & peak cash outlay; enforces floor & clause alignment.',
                        },
                      }
                      const copy = bossStepCopy[st.stepId]
                      const titleText = copy
                        ? (zh ? copy.zhTitle : copy.enTitle)
                        : (zh ? st.titleZh : (st.titleEn || st.titleZh))
                      const descText = copy
                        ? (zh ? copy.zhDesc : copy.enDesc)
                        : (zh ? '按既定入口与出口核查清单逐项签收。' : 'Strict entry & exit verification enforced before handoff.')
                      return `
                        <div class="v7-step-card" style="cursor:default">
                          <div class="v7-step-top">
                            <span class="v7-step-title">${esc(titleText)}</span>
                            <span class="v7-badge ${st.kind === 'host-deterministic' ? 'is-success' : 'is-brand'}">${st.kind === 'host-deterministic' ? (zh ? '纯公式终审' : 'Formula Judge') : (zh ? '专项复核岗' : 'Specialist')}</span>
                          </div>
                          <div class="v7-step-summary">${esc(descText)}</div>
                          <div style="display:flex;gap:5px;flex-wrap:wrap">
                            <span class="v7-lock-pill is-hard">🔒 ${zh ? `硬底线 ${hardChecks.length} 项` : `Hard Floor ${hardChecks.length}`}</span>
                            ${polChecks.length > 0 ? `<span class="v7-lock-pill is-policy">⚖️ ${zh ? `可调规则 ${polChecks.length} 项` : `Policy ${polChecks.length}`}</span>` : ''}
                          </div>
                          <div class="v7-step-foot">
                            <span>${zh ? '只读范围：' : 'Scope: '}${esc((st.allowedEvidenceScopes ?? ['纯公式引擎']).map((s) => bossScopeLabel(s, state.lang)).join(' · '))}</span>
                          </div>
                        </div>
                      `
                    }).join('')}
                  </div>
                `
              }).join('')}
            </div>

            ${selectedBp.id === 'trade-epc' ? `
              <div class="v7-charter-policy-bar" data-testid="v7-policy-tuner">
                <div>
                  <strong style="font-size:12.5px">⚖️ ${zh ? '企业策略试调（仅收紧可调项，🔒 公司硬底线永久锁定不可放宽）' : 'Company Policy Preview (Hard Floors Locked Permanently)'}</strong>
                  <div style="font-size:11.5px;color:var(--dbt-muted)">${zh ? '调整下方开关可实时生成本业务线独立增量规则，不影响其他 6 类生意。' : 'Adjusting policies generates an isolated per-line increment without affecting other business lines.'}</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                  <button type="button" class="v7-btn ${state.policyStrictAuth ? 'is-active' : ''}" data-action="toggle-policy-auth">
                    ${state.policyStrictAuth ? (zh ? '✓ 缺授权书：必报老板拍板' : '✓ Missing Auth: Escalate Boss') : (zh ? '缺授权书：仅降级保守底线' : 'Missing Auth: Downgrade Only')}
                  </button>
                  <label style="font-size:11.5px;display:inline-flex;align-items:center;gap:6px">
                    <span>${zh ? '账期差预警上限：' : 'Max AR-AP Gap:'}</span>
                    <input type="range" min="90" max="240" step="30" value="${state.policyMaxPayGapDays}" data-lever="policy-gap" style="width:90px" />
                    <strong class="v7-tabular">${state.policyMaxPayGapDays} ${zh ? '天' : 'd'}</strong>
                  </label>
                </div>
              </div>
            ` : ''}
          ` : `
            <div class="v7-check-row">
              <div class="v7-check-main">
                <div class="v7-check-title">${zh ? '当前挂载标准单岗引导核查 + 财务纯公式终审' : 'Standard Guided Review + Deterministic Formula Judge'}</div>
                <div class="v7-check-detail">${zh ? '由于每类生意采用独立目录管理，后续若本业务线需要增配专属法务/采购/售前联审关口，可直接独立新增，绝不牵连其他业务线。' : 'Each business line is maintained independently; dedicated multi-role checkpoints can be added anytime without side effects.'}</div>
              </div>
              <span class="v7-badge is-success">${zh ? '局部独立' : 'Isolated'}</span>
            </div>
          `}
        </div>

        <details class="v7-consultant-drawer" data-testid="v7-consultant-drawer" ${state.consultantOpen ? 'open' : ''}>
          <summary data-action="toggle-consultant">
            <span>${zh ? '顾问 / 实施工程师技术视角（默认收起 · 局部目录与增量配置）' : 'Consultant / Engineering View (Collapsed by Default)'}</span>
            <span class="v7-badge is-muted">${zh ? '展开查看技术定义' : 'Inspect Tech Spec'}</span>
          </summary>
          <div class="v7-consultant-body">
            <div style="font-size:12px;color:var(--dbt-muted)">
              ${zh ? '目录位置（局部性优先）：' : 'Directory Path (Locality-First): '}
              <code class="v7-mono">packages/dsh-deals-butler/archetypes/${esc(selectedBp.slug)}/workflows/</code>
            </div>
            ${attachedWf && waves ? `
              <table class="v7-tech-table">
                <thead>
                  <tr>
                    <th>Wave</th>
                    <th>stepId / roleId</th>
                    <th>kind / hostOperator</th>
                    <th>invariant / policy</th>
                  </tr>
                </thead>
                <tbody>
                  ${waves.waves.flatMap((waveSteps, wIdx) => waveSteps.map((st) => {
                    const inv = [...st.entryGate.checks, ...st.exitGate.checks].filter((c) => c.lockLevel === 'invariant').length
                    const pol = [...st.entryGate.checks, ...st.exitGate.checks].filter((c) => c.lockLevel === 'policy').length
                    return `
                      <tr>
                        <td class="v7-mono">W${wIdx + 1}</td>
                        <td class="v7-mono">${esc(st.stepId)} (${esc(st.roleId)})</td>
                        <td class="v7-mono">${esc(st.hostOperator ? `${st.kind} (${st.hostOperator})` : st.kind)}</td>
                        <td class="v7-mono">invariant=${inv}, policy=${pol}</td>
                      </tr>
                    `
                  })).join('')}
                </tbody>
              </table>
            ` : ''}
            <div>
              <div style="font-weight:700;font-size:11.5px;margin-bottom:5px">workflows.override.json (Layer 1 Pure-Data Increment)</div>
              <pre class="v7-code-pre">${esc(overrideText)}</pre>
            </div>
          </div>
        </details>
      </section>
    `
  }

  const renderRightDrawer = (sc: V7Scenario): string => {
    const zh = state.lang === 'zh'
    const activeEv: V7EvidenceItem | null =
      sc.evidence.find((e) => e.id === state.activeEvidenceId) ?? sc.evidence[0] ?? null
    const doc = activeEv ? getEvidenceDocument(activeEv.docKey) : null

    const renderDocContent = (): string => {
      if (!activeEv) {
        return `<div class="v7-doc-box">${zh ? '当前场景停在入口补料阶段，尚未进入原件核验（待补齐账期后立即核验原件）。' : 'This deal paused at intake clarification before document verification.'}</div>`
      }
      if (!zh) {
        return `
          <div class="v7-doc-box">
            <strong>${esc(bossDocLabel(activeEv.file, 'en'))}</strong>\n\n<mark class="v7-doc-mark">${esc(activeEv.excerptEn)}</mark>\n\nStatus: Verbatim check completed under read-only workspace confinement.
          </div>
        `
      }
      const formatDocHtml = (raw: string, highlight: string): string => {
        const clean = raw.replace(/\*\*([^*]+)\*\*/g, '$1')
        const formatSegment = (seg: string): string =>
          esc(seg).replace(/^# (.+)$/gm, '<strong style="font-size:13px;display:block;margin-bottom:4px">$1</strong>')
        const idx = highlight ? clean.indexOf(highlight) : -1
        if (idx >= 0) {
          const before = clean.slice(0, idx)
          const match = clean.slice(idx, idx + highlight.length)
          const after = clean.slice(idx + highlight.length)
          return `<div class="v7-doc-box">${formatSegment(before)}<mark class="v7-doc-mark">${esc(match)}</mark>${formatSegment(after)}</div>`
        }
        return `<div class="v7-doc-box">${formatSegment(clean)}</div>`
      }
      const rawContent = doc?.content ?? activeEv.excerpt
      return formatDocHtml(rawContent, activeEv.highlightText)
    }

    return `
      <aside class="v7-right" data-testid="v7-evidence-drawer">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <strong style="font-size:13.5px">📄 ${zh ? '原件核验抽屉' : 'Original Evidence Viewer'}</strong>
          <span class="v7-badge is-success">${zh ? '只读直达' : 'Read-Only'}</span>
        </div>

        ${sc.evidence.length > 0 ? `
          <div class="v7-ev-row">
            ${sc.evidence.map((ev, idx) => `
              <button type="button" class="v7-ev-btn ${activeEv?.id === ev.id ? 'is-active' : ''}" data-evidence-id="${esc(ev.id)}">
                ${esc(bossDocLabel(ev.file, state.lang))}${zh ? ` · ${esc(ev.locator)}` : ` #${idx + 1}`}
              </button>
            `).join('')}
          </div>
        ` : ''}

        ${activeEv ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:11.5px;color:var(--dbt-muted)">
            <span>${esc(bossDocLabel(activeEv.file, state.lang))}</span>
            <span class="v7-badge ${doc?.isRealWorkspace ? 'is-success' : 'is-brand'}">${doc?.isRealWorkspace ? (zh ? '工作区真实原件' : 'Workspace Original') : (zh ? '标杆单据示例原件' : 'Benchmark Sample Doc')}</span>
          </div>
        ` : ''}

        ${renderDocContent()}

        <div class="v7-left-note" style="margin-top:4px">
          <strong>${zh ? '为什么老板敢信这个结论？' : 'Why Executives Trust This Audit'}</strong>
          ${zh
            ? '每一条标明“已核验”的条款都必须能点出右侧逐字原件；凡拿不出书面原件的口头返点或口头锁约，一律当场翻回保守底线，绝不把猜测当事实。'
            : 'Every verified claim links directly to verbatim source proof. Any verbal rebate or lock without signed proof is automatically downgraded to the conservative floor.'}
        </div>
      </aside>
    `
  }

  const render = () => {
    const sc = currentScenario()
    const zh = state.lang === 'zh'
    document.documentElement.setAttribute('data-theme', state.theme)
    document.documentElement.setAttribute('lang', zh ? 'zh-CN' : 'en')

    const shellCls = [
      'v7-shell',
      state.showRight && !state.narrowSim ? 'with-right' : '',
      state.narrowSim ? 'is-narrow-sim' : '',
    ].filter(Boolean).join(' ')

    root.innerHTML = `
      <div class="v7-app" data-lang="${state.lang}" data-surface="${state.surface}">
        <header class="v7-topbar">
          <div class="v7-brand">
            <div class="v7-brand-mark">V7</div>
            <div>
              <div class="v7-brand-title">${zh ? '生意管家 V7 · 联审严密感与会签体验' : 'Business Butler V7 · Rigorous Deal Audit Desk'}</div>
              <div class="v7-brand-sub">${zh ? '规矩提前立死 · 关关原件签收 · 未见原件绝不自欺' : 'Explicit Charters · Verbatim Sign-Off · Zero Guesswork'}</div>
            </div>
          </div>

          <nav class="v7-surface-tabs" role="tablist">
            <button type="button" class="v7-stab ${state.surface === 'chat' ? 'is-active' : ''}" data-surface="chat">${zh ? '对话内会签单' : 'Audit Card'}</button>
            <button type="button" class="v7-stab ${state.surface === 'desk' ? 'is-active' : ''}" data-surface="desk">${zh ? '决策研判台' : 'Decision Desk'}</button>
            <button type="button" class="v7-stab ${state.surface === 'charter' ? 'is-active' : ''}" data-surface="charter">${zh ? '审单规程蓝图' : 'Review Charter'}</button>
          </nav>

          <div class="v7-toolbar">
            <button type="button" class="v7-btn ${state.narrowSim ? 'is-active' : ''}" data-action="toggle-narrow">${state.narrowSim ? (zh ? '恢复宽屏' : 'Wide View') : (zh ? '390 窄屏预览' : '390px Narrow')}</button>
            <button type="button" class="v7-btn" data-action="toggle-right">${state.showRight ? (zh ? '收起原件栏' : 'Hide Evidence') : (zh ? '展开原件栏' : 'Show Evidence')}</button>
            <button type="button" class="v7-btn" data-action="toggle-lang">${zh ? 'English' : '中文'}</button>
            <button type="button" class="v7-btn" data-action="toggle-theme">${state.theme === 'light' ? (zh ? '暗色主题' : 'Dark') : (zh ? '浅色主题' : 'Light')}</button>
          </div>
        </header>

        <div class="${shellCls}">
          <aside class="v7-left">
            <div class="v7-left-head">
              <span>${zh ? '5 类真实联审场景' : '5 REAL AUDIT SCENARIOS'}</span>
              <span>${scenarios.length}</span>
            </div>
            <div class="v7-scenario-list">
              ${scenarios.map((item) => `
                <button type="button" class="v7-scenario-item ${item.id === sc.id ? 'is-active' : ''}" data-scenario-id="${esc(item.id)}">
                  <div class="v7-scenario-top">
                    <span class="v7-scenario-name">${esc(zh ? item.tabTitleZh : item.tabTitleEn)}</span>
                    <span class="v7-badge is-${item.tabTone}">${esc(zh ? item.tabTagZh : item.tabTagEn)}</span>
                  </div>
                  <div class="v7-scenario-sub">${esc(item.dealId)} · ${esc(zh ? item.archetypeZh : item.archetypeEn)}</div>
                </button>
              `).join('')}
            </div>

            <div class="v7-left-note">
              <strong>${zh ? '严格只读 · 绝不自欺' : 'Strict Read-Only Discipline'}</strong>
              ${zh
                ? '全部净利、毛利率与底线判定均由底层纯公式引擎逐分核算；未见原件自动翻回保守底线，绝不替老板拍脑袋。'
                : 'All profit, margin, and verdict figures are calculated deterministically to the cent. Missing proofs force conservative floors.'}
            </div>
          </aside>

          <main class="v7-center">
            <div class="v7-stage-inner">
              ${state.surface === 'chat'
                ? renderChatView(sc)
                : state.surface === 'desk'
                  ? renderDeskView(sc)
                  : renderCharterView()}
            </div>
          </main>

          ${state.showRight && !state.narrowSim ? renderRightDrawer(sc) : ''}
        </div>
      </div>
    `
  }

  // Event delegation
  root.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null
    if (!target) return

    const tabBtn = target.closest<HTMLElement>('button[data-surface]')
    if (tabBtn) {
      const next = tabBtn.dataset.surface as SurfaceTab
      if (next === 'chat' || next === 'desk' || next === 'charter') {
        state.surface = next
        render()
      }
      return
    }

    const scBtn = target.closest<HTMLElement>('[data-scenario-id]')
    if (scBtn?.dataset.scenarioId) {
      state.scenarioId = scBtn.dataset.scenarioId
      syncScenarioDefaults(currentScenario())
      if (state.surface === 'charter') state.surface = 'chat'
      render()
      return
    }

    const stepBtn = target.closest<HTMLElement>('[data-step-id]')
    if (stepBtn?.dataset.stepId) {
      state.selectedStepId = stepBtn.dataset.stepId
      const sc = currentScenario()
      const step = sc.steps.find((s) => s.stepId === state.selectedStepId)
      if (step && step.evidenceIds.length > 0) {
        state.activeEvidenceId = step.evidenceIds[0]
      }
      render()
      return
    }

    const evBtn = target.closest<HTMLElement>('[data-evidence-id]')
    if (evBtn?.dataset.evidenceId) {
      state.activeEvidenceId = evBtn.dataset.evidenceId
      if (!state.narrowSim) state.showRight = true
      render()
      return
    }

    const bpBtn = target.closest<HTMLElement>('[data-bp-id]')
    if (bpBtn?.dataset.bpId) {
      state.selectedBlueprintId = bpBtn.dataset.bpId
      render()
      return
    }

    const actionEl = target.closest<HTMLElement>('[data-action]')
    const action = actionEl?.dataset.action
    if (!action) return

    if (action === 'toggle-lang') {
      state.lang = state.lang === 'zh' ? 'en' : 'zh'
      render()
    } else if (action === 'toggle-theme') {
      state.theme = state.theme === 'light' ? 'dark' : 'light'
      render()
    } else if (action === 'toggle-right') {
      state.showRight = !state.showRight
      render()
    } else if (action === 'toggle-narrow') {
      state.narrowSim = !state.narrowSim
      render()
    } else if (action === 'open-desk') {
      state.surface = 'desk'
      render()
    } else if (action === 'back-to-chat') {
      state.surface = 'chat'
      render()
    } else if (action === 'replay-audit') {
      startLiveReplay()
    } else if (action === 'stop-replay') {
      state.replayTick = null
      if (replayTimer !== null) {
        window.clearInterval(replayTimer)
        replayTimer = null
      }
      render()
    } else if (action === 'toggle-lock-sim') {
      state.liveLockVerified = !state.liveLockVerified
      render()
    } else if (action === 'reset-levers') {
      const sc = currentScenario()
      state.liveQuoteAdjPct = 0
      state.livePayDays = sc.dealInput?.tradeEpc?.customerPayDays ?? 90
      state.liveLockVerified = false
      render()
    } else if (action === 'draft-return') {
      state.draftActionMsg = state.lang === 'zh'
        ? '✓ 已将「退回销售补齐原厂授权书与返点盖章确认函」草稿写入对话输入框（未发送任何外部消息）。'
        : '✓ Drafted return note requesting stamped authorization & rebate confirmation (read-only, nothing sent externally).'
      render()
    } else if (action === 'draft-hold') {
      state.draftActionMsg = state.lang === 'zh'
        ? '✓ 已生成「按实锁保守底线暂缓接单」评审纪要草稿，待您复核后留档。'
        : '✓ Drafted executive hold summary on the verified conservative floor for your review.'
      render()
    } else if (action === 'toggle-policy-auth') {
      state.policyStrictAuth = !state.policyStrictAuth
      render()
    } else if (action === 'toggle-consultant') {
      e.preventDefault()
      state.consultantOpen = !state.consultantOpen
      render()
    }
  })

  root.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement | null
    if (!input) return
    const lever = input.dataset.lever
    if (lever === 'quote-pct') {
      state.liveQuoteAdjPct = Number(input.value)
      render()
    } else if (lever === 'pay-days') {
      state.livePayDays = Number(input.value)
      render()
    } else if (lever === 'policy-gap') {
      state.policyMaxPayGapDays = Number(input.value)
      render()
    }
  })

  render()
}
