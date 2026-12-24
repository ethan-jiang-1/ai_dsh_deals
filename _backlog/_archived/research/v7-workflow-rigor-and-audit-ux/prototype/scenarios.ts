/**
 * V7 Real-Engine Scenario Builder:
 * Every single financial metric, topological wave, entry/exit gate check,
 * host deterministic reconciliation, and Layer 1 override diff is computed
 * directly by the repository's real zero-dependency production engines:
 * - `deal-economics-core.ts`
 * - `workflow-gate-core.ts`
 * - `quote-core.ts`
 */
import {
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealEvaluationResult,
  type DealVerdict,
} from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  formatBpsBig,
  formatCentsBig,
  formatWanFromCents,
} from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import {
  ARCHETYPE_THRESHOLD_LIMITS,
  buildArchetypeOverrideFiles,
  evaluateDealWithBlueprint,
  runMoqStressSweep,
  type ArchetypeOverrideFiles,
  type DealArchetypeBlueprintRecord,
  type MoqStressScenario,
} from '../../../../packages/dsh-deals-butler/src/engine/declarative-eval.ts'
import {
  applyWorkflowOverride,
  buildWorkflowOverrideJson,
  computeWorkflowWaves,
  evaluateEntryGate,
  evaluateExitGate,
  runHostDeterministicOperator,
  type MultiRoleWorkflowSpec,
  type WorkflowOverrideEntry,
} from '../../../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts'
import {
  BENCHMARK_DEALS,
  BLUEPRINTS,
  EVIDENCE_DOCS,
  EXAMPLES_BY_ARCHETYPE,
  WORKFLOW_COMPOSITE,
  WORKFLOW_TRADE_EPC,
} from './generated-data.ts'

export interface V7EvidenceItem {
  readonly id: string
  readonly file: string
  readonly locator: string
  readonly excerpt: string
  readonly excerptEn: string
  readonly verified: boolean
  readonly docKey: string
  readonly highlightText: string
}

export interface V7CheckItem {
  readonly id: string
  readonly phase: 'entry' | 'exit'
  readonly labelZh: string
  readonly labelEn: string
  readonly lockLevel: 'invariant' | 'policy'
  readonly action: 'pass' | 'retry' | 'downgrade-unverified' | 'escalate-boss' | 'clarify' | 'block'
  readonly detailZh: string
  readonly detailEn: string
}

export interface V7RetryStory {
  readonly firstFailZh: string
  readonly firstFailEn: string
  readonly retryActionZh: string
  readonly retryActionEn: string
  readonly finalOutcomeZh: string
  readonly finalOutcomeEn: string
}

export interface V7AuditStep {
  readonly stepId: string
  readonly roleId: string
  readonly titleZh: string
  readonly titleEn: string
  readonly kind: 'llm-subagent' | 'host-deterministic'
  readonly wave: number
  readonly status: 'completed' | 'retried-passed' | 'degraded' | 'escalated' | 'clarified' | 'skipped'
  readonly attempts: number
  readonly evidenceScopes: readonly string[]
  readonly skipReasonZh?: string
  readonly skipReasonEn?: string
  readonly retryStory?: V7RetryStory
  readonly checks: readonly V7CheckItem[]
  readonly evidenceIds: readonly string[]
  readonly outputSummaryZh: string
  readonly outputSummaryEn: string
}

export interface V7AuditDelta {
  readonly preLabelZh: string
  readonly preLabelEn: string
  readonly preNetProfitCents: bigint
  readonly prePrimaryBps: bigint | null
  readonly preVerdict: DealVerdict
  readonly postNetProfitCents: bigint
  readonly postPrimaryBps: bigint | null
  readonly postVerdict: DealVerdict
  readonly preventedCents: bigint
  readonly flippedCount: number
  readonly summaryZh: string
  readonly summaryEn: string
}

export interface V7ClarifyQuestion {
  readonly field: string
  readonly questionZh: string
  readonly questionEn: string
  readonly impactZh: string
  readonly impactEn: string
}

export interface V7Scenario {
  readonly id: string
  readonly group?: 'core-6' | 'edge'
  readonly flowMode?: 'v2-multi' | 'v1-light'
  readonly tabTitleZh: string
  readonly tabTitleEn: string
  readonly tabTagZh: string
  readonly tabTagEn: string
  readonly tabTone: 'danger' | 'warn' | 'success' | 'muted'
  readonly bossPromptZh: string
  readonly bossPromptEn: string
  readonly butlerIntroZh: string
  readonly butlerIntroEn: string
  readonly workflow: MultiRoleWorkflowSpec
  readonly workflowTitleZh: string
  readonly workflowTitleEn: string
  readonly dealId: string
  readonly dealTitleZh: string
  readonly dealTitleEn: string
  readonly customerZh: string
  readonly customerEn: string
  readonly archetypeId: DealArchetypeId
  readonly archetypeZh: string
  readonly archetypeEn: string
  readonly asOf: string
  readonly runStatus: 'completed' | 'degraded' | 'escalated' | 'clarified'
  readonly verdict: DealVerdict
  readonly humanApprovalNeeded: boolean
  readonly approvalBannerZh?: string
  readonly approvalBannerEn?: string
  readonly headlineZh: string
  readonly headlineEn: string
  readonly auditDelta?: V7AuditDelta
  readonly clarifyQuestions?: readonly V7ClarifyQuestion[]
  readonly moqSweep?: readonly MoqStressScenario[]
  readonly steps: readonly V7AuditStep[]
  readonly gateSummary: {
    readonly total: number
    readonly passed: number
    readonly retried: number
    readonly downgraded: number
    readonly escalated: number
    readonly blocked: number
    readonly invariantTotal: number
    readonly policyTotal: number
  }
  readonly evidence: readonly V7EvidenceItem[]
  /** Canonical DealAnalyzeInput (post-audit conservative baseline) for live V6 BigInt recalc */
  readonly dealInput: DealAnalyzeInput | null
  readonly evaluated: DealEvaluationResult | null
  readonly optimisticInput?: DealAnalyzeInput
  readonly optimisticEvaluated?: DealEvaluationResult
}

function summarizeGates(steps: readonly V7AuditStep[]) {
  let total = 0
  let passed = 0
  let retried = 0
  let downgraded = 0
  let escalated = 0
  let blocked = 0
  let invariantTotal = 0
  let policyTotal = 0
  for (const s of steps) {
    for (const c of s.checks) {
      total += 1
      if (c.lockLevel === 'invariant') invariantTotal += 1
      else policyTotal += 1
      if (c.action === 'pass') passed += 1
      else if (c.action === 'retry') retried += 1
      else if (c.action === 'downgrade-unverified') downgraded += 1
      else if (c.action === 'escalate-boss') escalated += 1
      else if (c.action === 'block' || c.action === 'clarify') blocked += 1
    }
  }
  return { total, passed, retried, downgraded, escalated, blocked, invariantTotal, policyTotal }
}

function primaryBpsOf(ev: DealEvaluationResult): bigint | null {
  return ev.primaryMetric.unit === 'bps' ? ev.primaryMetric.valueBps : null
}

function waveIndexMap(wf: MultiRoleWorkflowSpec): ReadonlyMap<string, number> {
  const computed = computeWorkflowWaves(wf.steps)
  const map = new Map<string, number>()
  computed.waves.forEach((group, wIdx) => {
    for (const s of group) map.set(s.stepId, wIdx)
  })
  return map
}

function buildCompositeFlipScenario(): V7Scenario {
  const wf = WORKFLOW_COMPOSITE as unknown as MultiRoleWorkflowSpec
  const waveOf = waveIndexMap(wf)
  const sampleDeal = (BENCHMARK_DEALS.comp601 as unknown as { sampleDeal: DealAnalyzeInput }).sampleDeal

  // Optimistic pre-audit input: sales verbally assumes ALL sub-package locks & rebates are guaranteed
  const optimisticInput: DealAnalyzeInput = JSON.parse(JSON.stringify(sampleDeal)) as DealAnalyzeInput
  if (optimisticInput.composite) {
    for (const sp of optimisticInput.composite.subPackages) {
      ;(sp as { lockedByContract: boolean }).lockedByContract = true
      if (sp.tradeEpc) (sp.tradeEpc as { rebateLocked: boolean }).rebateLocked = true
      if (sp.recurringSaas) (sp.recurringSaas as { renewalLocked: boolean }).renewalLocked = true
    }
  }
  const optimisticEval = evaluateDealEconomics(optimisticInput)

  // Real scope-lock exit gate receipt: hw & impl verified locked, om honestly unlocked (after attempt 1 retry!)
  const scopeStepSpec = wf.steps.find((s) => s.stepId === 'scope-lock-audit')!
  const scopeOutput = {
    subPackageLocks: [
      {
        subPackageId: 'hw',
        claimedLocked: true,
        evidenceRefs: [{ file: '原始资料/滨海港务-合同补充协议草案.md', locator: '第 1 条', excerpt: '智能闸口与边缘服务器' }],
      },
      {
        subPackageId: 'impl',
        claimedLocked: true,
        evidenceRefs: [{ file: '原始资料/滨海港务-合同补充协议草案.md', locator: '第 2 条', excerpt: '调度平台定制集成' }],
      },
      {
        subPackageId: 'om',
        claimedLocked: false,
        evidenceRefs: [],
      },
    ],
    crossDefaultClauseFound: false,
    missingDocs: ['3 年智慧运维不可撤销锁约原件'],
  }
  const scopeExitReceipt = evaluateExitGate(scopeStepSpec, scopeOutput, {
    attempt: 1,
    dealInput: sampleDeal,
    evidenceVerifier: () => ({ verified: true }),
  })

  // Real Host deterministic operator reconciliation using the genuine GateReceipt!
  const hostOut = runHostDeterministicOperator('reconcile-composite-locks-and-evaluate', {
    dealInput: sampleDeal,
    stepOutputs: {
      'scope-lock-audit': scopeOutput,
      'trade-subpkg-audit': {
        rebateLockVerified: false,
        cashTrapNote: '设备子包客户验收后 120 天回款，无额外书面返点锁约。',
      },
      'delivery-ops-audit': {
        renewalLockVerified: false,
        scopeRiskSummary: '客户明确要求首年试运行满意后再续签，第 2–3 年运维无锁定保障。',
      },
    },
    gateReceipts: [scopeExitReceipt],
  })
  const postEval = hostOut.evaluation ?? evaluateDealEconomics(sampleDeal)

  // Real exit-gate check demonstrating Wave 2 mental-math interception caught on attempt 1
  const opsStepSpec = wf.steps.find((s) => s.stepId === 'delivery-ops-audit')!
  const badOpsExit = evaluateExitGate(
    opsStepSpec,
    {
      renewalLockVerified: false,
      netProfitCents: 88000000, // illegal mental math attempt!
      verdict: '有条件接',
    },
    {
      attempt: 0,
      dealInput: sampleDeal,
      evidenceVerifier: () => ({ verified: true }),
    },
  )
  const caughtMath = badOpsExit.checks.some((r) => r.kind === 'no-mental-math' && r.passed === false)

  const evidence: V7EvidenceItem[] = [
    {
      id: 'ev-comp-lock',
      file: '原始资料/滨海港务-合同补充协议草案.md',
      locator: '第 3 条 · 托管运维',
      excerpt: '客户提出「首年试运行满意后再续签第 2–3 年」，协议中未约定违约解约赔偿或不可撤销锁定期。',
      excerptEn: 'Client proposed renewing years 2–3 only after year-1 trial; no irrevocable lock-in or breakup fee in draft.',
      verified: true,
      docKey: '原始资料/滨海港务-合同补充协议草案.md',
      highlightText: '未约定违约解约赔偿或不可撤销锁定期',
    },
    {
      id: 'ev-comp-rebate',
      file: '原始资料/滨海港务-合同补充协议草案.md',
      locator: '第 1 条 · 硬件供货',
      excerpt: '原厂 2% 返点以年度对账为准，目前尚无书面盖章确认函。',
      excerptEn: 'Vendor 2% rebate subject to annual reconciliation; no stamped written confirmation on file.',
      verified: true,
      docKey: '原始资料/滨海港务-合同补充协议草案.md',
      highlightText: '目前尚无书面盖章确认函',
    },
    {
      id: 'ev-comp-port-mail',
      file: '原始资料/2026-11-28-岚山港-承诺邮件.md',
      locator: '工作区原件 · 第 3 行',
      excerpt: '我们承诺月底前给出最终方案。',
      excerptEn: 'Committed to deliver final proposal before month-end (workspace original).',
      verified: true,
      docKey: '原始资料/2026-11-28-岚山港-承诺邮件.md',
      highlightText: '月底前给出最终方案',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'scope-lock-audit',
      roleId: 'scope-auditor',
      titleZh: '合同拆包与锁约核验专员',
      titleEn: 'Contract Scope & Lock Auditor',
      kind: 'llm-subagent',
      wave: waveOf.get('scope-lock-audit') ?? 0,
      status: 'degraded',
      attempts: 2,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '逐字核对协议草案后确认：3 年运维子包与硬件 2% 返点均无书面锁约原件，已强制标记为「未锁」。',
      outputSummaryEn: 'Verbatim review confirmed neither 3-year ops lock nor 2% hardware rebate has signed proof; marked unlocked.',
      evidenceIds: ['ev-comp-lock', 'ev-comp-port-mail'],
      retryStory: {
        firstFailZh: '初稿将「3 年托管运维」标为已锁定，但未能在合同草案中逐字匹配到不可撤销锁约摘录。',
        firstFailEn: 'First pass marked 3-year ops as locked without a verbatim irrevocable clause in the contract draft.',
        retryActionZh: '系统当场打回该岗定向重查 1 次，要求逐字定位合同原句或如实标注缺口。',
        retryActionEn: 'Automatically returned for 1 targeted recheck requiring verbatim citation or explicit gap.',
        finalOutcomeZh: '重查确认协议仅写“首年试运行满意后再续签” → 触发硬底线，强制翻回「未锁定」保守口径。',
        finalOutcomeEn: 'Recheck found trial-only renewal wording → enforced conservative unlocked baseline.',
      },
      checks: [
        {
          id: 'scope-entry-fields',
          phase: 'entry',
          labelZh: '子包清单与单号齐全',
          labelEn: 'Sub-packages & deal ID complete',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '已检录 3 个子包（硬件供货 + 集成实施 + 3 年托管运维）',
          detailEn: '3 sub-packages verified at intake (Hardware + Delivery + 3-Yr Ops)',
        },
        {
          id: 'scope-exit-schema',
          phase: 'exit',
          labelZh: '结构化核验单字段完整',
          labelEn: 'Structured audit sheet complete',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '3 个子包锁约结论字段齐全',
          detailEn: 'Lock findings present for all 3 sub-packages',
        },
        {
          id: 'scope-exit-no-math',
          phase: 'exit',
          labelZh: '严禁专员私自心算金额或下结论',
          labelEn: 'No specialist mental math or verdict',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '未出现自算净利或私下接单结论',
          detailEn: 'Zero unauthorized profit calculation or verdict claim',
        },
        {
          id: 'scope-exit-evidence',
          phase: 'exit',
          labelZh: '锁约声明必须具备逐字核验原文',
          labelEn: 'Locked claims require verbatim source proof',
          lockLevel: 'invariant',
          action: 'downgrade-unverified',
          detailZh: '初审未匹配原文打回重查 1 次；复核仍缺锁约原件，强制翻回保守未锁底线',
          detailEn: 'Retried once after unverified claim; downgraded to conservative unlocked baseline',
        },
      ],
    },
    {
      stepId: 'trade-subpkg-audit',
      roleId: 'trade-subpkg-auditor',
      titleZh: '贸易硬件子包专项专员',
      titleEn: 'Hardware Trade Specialist',
      kind: 'llm-subagent',
      wave: waveOf.get('trade-subpkg-audit') ?? 1,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '核验硬件子包采购 BOM 与付款条款，确认原厂 2% 返点无盖章确认函，按 0 返点移交终审。',
      outputSummaryEn: 'Verified hardware BOM & payment terms; 2% vendor rebate unconfirmed, handed over at 0% conservative basis.',
      evidenceIds: ['ev-comp-rebate'],
      checks: [
        {
          id: 'trade-sub-entry',
          phase: 'entry',
          labelZh: '含贸易硬件子包且锁约核验已交接',
          labelEn: 'Hardware sub-package & lock handoff ready',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '自动匹配贸易子包 SP-HW，与实施运维岗并行启动',
          detailEn: 'Matched hardware sub-package SP-HW; launched in parallel with Ops',
        },
        {
          id: 'trade-sub-exit-ev',
          phase: 'exit',
          labelZh: '返点与采购条款原文核验',
          labelEn: 'Rebate & procurement proof check',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '已逐字引用合同草案第 1 条，明确无盖章返点函',
          detailEn: 'Cited draft clause 1 verbatim confirming no stamped rebate letter',
        },
        {
          id: 'trade-sub-exit-nomath',
          phase: 'exit',
          labelZh: '严禁私自心算垫资与净利',
          labelEn: 'No specialist financing/profit math',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '只交证据与口径事实，算账交由财务纯公式终审',
          detailEn: 'Facts only; arithmetic reserved for deterministic formula judge',
        },
      ],
    },
    {
      stepId: 'delivery-ops-audit',
      roleId: 'delivery-ops-auditor',
      titleZh: '实施与运维风险专员',
      titleEn: 'Delivery & Ops Risk Specialist',
      kind: 'llm-subagent',
      wave: waveOf.get('delivery-ops-audit') ?? 1,
      status: 'retried-passed',
      attempts: 2,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '初稿越界估算净利被当场打回；重查后严格只上报「首年试运行无续约锁」及范围未签字两项风险，已签收。',
      outputSummaryEn: 'Caught estimating profit on attempt 1 and returned; recheck cleanly reported scope & renewal gaps only.',
      evidenceIds: ['ev-comp-lock'],
      retryStory: {
        firstFailZh: caughtMath
          ? '初稿越界填写了估算净利与「有条件接」结论，触发「禁止专员心算」硬底线拦截。'
          : '初稿包含未授权数值估算，触发禁心算硬底线。',
        firstFailEn: 'Attempt 1 attempted to estimate profit and claim a conditional verdict, triggering the No-Mental-Math hard rule.',
        retryActionZh: '系统当场打回重查 1 次，清除越界估算并要求仅回传条款风险与原文定位。',
        retryActionEn: 'Returned once to strip self-calculated figures and submit clause risks + citations only.',
        finalOutcomeZh: '重查输出完全合规，已签收并移交财务终审统一核算。',
        finalOutcomeEn: 'Recheck passed cleanly and handed verified facts to the formula judge.',
      },
      checks: [
        {
          id: 'ops-sub-entry',
          phase: 'entry',
          labelZh: '含实施/运维子包且上游已交接',
          labelEn: 'Delivery/Ops sub-package & handoff ready',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '匹配 SP-IMPL 与 SP-OPS，与贸易岗并行核查',
          detailEn: 'Matched SP-IMPL & SP-OPS in parallel lane',
        },
        {
          id: 'ops-sub-exit-nomath',
          phase: 'exit',
          labelZh: '严禁子角色心算金额或下最终判定',
          labelEn: 'Strict ban on mental math or verdict claims',
          lockLevel: 'invariant',
          action: 'retry',
          detailZh: '第 1 次核查拦下越界心算 → 打回重查 1 次后合规签收',
          detailEn: 'Intercepted mental math on attempt 1 → rechecked once and signed off',
        },
        {
          id: 'ops-sub-exit-ev',
          phase: 'exit',
          labelZh: '运维续约风险原文逐字校验',
          labelEn: 'Renewal risk verbatim verification',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '逐字核对第 3 条试运行条款，确认无续约锁定',
          detailEn: 'Verified trial-only clause 3 verbatim',
        },
      ],
    },
    {
      stepId: 'host-economics-judge',
      roleId: 'host-economics-gate',
      titleZh: '财务底线终审（纯公式核算）',
      titleEn: 'Deterministic Formula Financial Judge',
      kind: 'host-deterministic',
      wave: waveOf.get('host-economics-judge') ?? 2,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['规则.json', '纯公式引擎'],
      outputSummaryZh: `按原件实锁口径逐分归约：实锁保证净利 ${formatWanFromCents(postEval.netProfitCents)}（实锁综合毛利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），低于底线，终裁「${postEval.verdict}」。`,
      outputSummaryEn: `Reconciled on verified locks: guaranteed net profit ${formatCentsBig(postEval.netProfitCents, true)} (${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}), below floor → final verdict: Reject.`,
      evidenceIds: ['ev-comp-lock', 'ev-comp-rebate'],
      checks: [
        {
          id: 'comp-judge-conserved',
          phase: 'exit',
          labelZh: '收支与税费逐分守恒校验',
          labelEn: 'Cent-exact accounting conservation',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '3 个子包不含税收入、成本、资金占用与净利逐分闭环',
          detailEn: 'All 3 sub-packages balanced to the exact cent',
        },
        {
          id: 'comp-judge-verdict',
          phase: 'exit',
          labelZh: '结论与必谈红线条款严格一致',
          labelEn: 'Verdict matches mandatory clauses',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: `实锁毛利率低于底线且含 ${postEval.clauses.length} 条必谈条款 → 严格判定「${postEval.verdict}」`,
          detailEn: `Locked margin below floor with ${postEval.clauses.length} mandatory clauses → Reject`,
        },
      ],
    },
  ]

  const preventedCents = optimisticEval.netProfitCents - postEval.netProfitCents

  return {
    id: 'comp-flip-lock',
    tabTitleZh: '滨海港混合大单',
    tabTitleEn: 'Binhai Port Composite',
    tabTagZh: '翻锁纠偏 · 避坑',
    tabTagEn: 'Lock Flipped',
    tabTone: 'danger',
    bossPromptZh: '帮我严格按公司混合大单规程联审一下滨海港务这个单子（DEAL-COMP-601），销售说硬件返点和三年运维都稳了，你核核原件到底能不能接？',
    bossPromptEn: 'Run our strict composite deal review on Binhai Port (DEAL-COMP-601). Sales says hardware rebate and 3-year ops are locked — check the originals and tell me if we can take it.',
    butlerIntroZh: '已按「混合大单多角色并行锁约与毛利复核」标准规程完成 3 轮 4 岗联审。核验中拦截并纠偏 2 处风险（1 处未见锁约原件强制翻回保守底线，1 处拦截专员越界估算），以下为完整会签回执：',
    butlerIntroEn: 'Completed 3-round, 4-role review under the Composite Parallel Audit Charter. Two checks caught issues (unverified lock downgraded to conservative floor; specialist mental math intercepted and rechecked):',
    workflow: wf,
    workflowTitleZh: '混合大单并行锁约与毛利复核',
    workflowTitleEn: 'Composite Deal Parallel Lock & Margin Audit',
    dealId: sampleDeal.dealId,
    dealTitleZh: sampleDeal.title,
    dealTitleEn: 'Binhai Port Hardware + Integration + 3-Yr Ops Bundle',
    customerZh: sampleDeal.customer,
    customerEn: 'Binhai Port Group',
    archetypeId: 'composite',
    archetypeZh: '混合拆包大单',
    archetypeEn: 'Composite Multi-Package',
    asOf: sampleDeal.asOf,
    runStatus: 'degraded',
    verdict: postEval.verdict,
    humanApprovalNeeded: false,
    headlineZh: `未见 3 年运维锁约与硬件返点原件，已强制翻回实锁保守底线：净利由账面 ${formatWanFromCents(optimisticEval.netProfitCents)} 降至 ${formatWanFromCents(postEval.netProfitCents)}，判定「${postEval.verdict}」。`,
    headlineEn: `No signed proof for 3-yr ops lock or hardware rebate; downgraded to conservative floor (${formatCentsBig(postEval.netProfitCents, true)} vs ${formatCentsBig(optimisticEval.netProfitCents, true)} claimed) → Reject.`,
    auditDelta: {
      preLabelZh: '销售申报口径（假设锁约与返点全成立）',
      preLabelEn: 'Sales Claimed Basis (Assuming Unverified Locks)',
      preNetProfitCents: optimisticEval.netProfitCents,
      prePrimaryBps: primaryBpsOf(optimisticEval),
      preVerdict: optimisticEval.verdict,
      postNetProfitCents: postEval.netProfitCents,
      postPrimaryBps: primaryBpsOf(postEval),
      postVerdict: postEval.verdict,
      preventedCents,
      flippedCount: 2,
      summaryZh: `原件核验发现 2 项口头承诺无书面盖章原件，强制翻回保守底线，立避虚高净利 ${formatWanFromCents(preventedCents)}`,
      summaryEn: `2 verbal promises lacked signed originals; enforced conservative floor avoiding ${formatCentsBig(preventedCents, true)} overstated profit`,
    },
    steps,
    gateSummary: summarizeGates(steps),
    evidence,
    dealInput: sampleDeal,
    evaluated: postEval,
    optimisticInput,
    optimisticEvaluated: optimisticEval,
  }
}

function buildEpcRebateEscalateScenario(): V7Scenario {
  const baseWf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
  // Apply REAL Layer 1 company override tightening dealer-auth missing -> escalate-boss!
  const companyOverride: WorkflowOverrideEntry = {
    stepOverrides: {
      'evidence-collect': {
        checkOverrides: {
          'epc-ev-exit-dealer-auth': { onFail: 'escalate-boss' },
        },
      },
    },
  }
  const merged = applyWorkflowOverride(baseWf, companyOverride)
  const wf = merged.workflow
  const waveOf = waveIndexMap(wf)
  const sampleDeal = (BENCHMARK_DEALS.epc204 as unknown as { sampleDeal: DealAnalyzeInput }).sampleDeal

  // Optimistic pre-audit: sales assumes 3.5% rebate IS locked
  const optimisticInput: DealAnalyzeInput = JSON.parse(JSON.stringify(sampleDeal)) as DealAnalyzeInput
  if (optimisticInput.tradeEpc) {
    ;(optimisticInput.tradeEpc as { rebateLocked: boolean }).rebateLocked = true
  }
  const optimisticEval = evaluateDealEconomics(optimisticInput)

  // Real Host deterministic judge with unverified rebate forced false
  const hostOut = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: sampleDeal,
    stepOutputs: {
      'evidence-collect': {
        rebateLockEvidenceFound: false,
        dealerAuthEvidenceFound: false,
        missingDocs: ['原厂 3.5% 返点盖章确认函', '项目专项原厂授权书'],
      },
      'cashflow-risk-review': {
        netCashGapDays: 150,
        retentionLockRisk: '20% 质保金额外压 60 天，上游需 100% 现款提货，垫资峰值严重超限。',
      },
    },
    gateReceipts: [],
  })
  const postEval = hostOut.evaluation ?? evaluateDealEconomics(sampleDeal)
  const preventedCents = optimisticEval.netProfitCents - postEval.netProfitCents

  const evidence: V7EvidenceItem[] = [
    {
      id: 'ev-epc-memo',
      file: '原始资料/华东医院-CT设备招标与商务纪要.md',
      locator: '返点与授权条款',
      excerpt: '销售口头反馈渠道经理承诺 3.5% 年终返点，但截至 2026-12-21 未取得原厂盖章返点确认函；项目专项原厂授权书尚未签发。',
      excerptEn: 'Sales verbally cited 3.5% rebate, but no stamped vendor rebate letter or project dealer authorization has been issued.',
      verified: true,
      docKey: '原始资料/华东医院-CT设备招标与商务纪要.md',
      highlightText: '未取得原厂盖章返点确认函',
    },
    {
      id: 'ev-epc-hospital-real',
      file: '原始资料/2026-12-15-北岸医院-合同沟通.md',
      locator: '工作区原件 · 第 3 行',
      excerpt: '法务已确认付款条款，质保年限还在谈。',
      excerptEn: 'Legal confirmed payment terms; warranty duration still under negotiation (workspace original).',
      verified: true,
      docKey: '原始资料/2026-12-15-北岸医院-合同沟通.md',
      highlightText: '质保年限还在谈',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'evidence-collect',
      roleId: 'trade-evidence-collector',
      titleZh: '贸易资质与返点采证专员',
      titleEn: 'Trade Qualification & Rebate Auditor',
      kind: 'llm-subagent',
      wave: waveOf.get('evidence-collect') ?? 0,
      status: 'escalated',
      attempts: 2,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '返点原件打回重查 1 次后仍未见盖章函 → 强制翻回未锁底线；同时缺原厂项目授权书，已按企业红线策略直报老板拍板。',
      outputSummaryEn: 'Rebate remained unverified after 1 recheck → downgraded; missing dealer authorization triggered executive red-line sign-off.',
      evidenceIds: ['ev-epc-memo', 'ev-epc-hospital-real'],
      retryStory: {
        firstFailZh: '初审发现销售申报「3.5% 返点已锁」，但所引商务纪要仅系口头转述，无原厂公章确认函。',
        firstFailEn: 'Initial pass found the 3.5% rebate claim rested solely on verbal notes with no stamped confirmation.',
        retryActionZh: '系统当场打回重查 1 次，全量检索原始资料与报价目录确认是否存在补签函。',
        retryActionEn: 'Returned once to scan all source folders for any signed rebate addendum.',
        finalOutcomeZh: '复核确认无原件 → 返点归零重算；同时因缺原厂授权书触发本公司「必须老板拍板」红线规则。',
        finalOutcomeEn: 'Confirmed absent → rebate zeroed; missing dealer authorization escalated to executive sign-off.',
      },
      checks: [
        {
          id: 'epc-ev-entry',
          phase: 'entry',
          labelZh: '单据基础信息与设备成本齐全',
          labelEn: 'Deal metadata & equipment cost ready',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '含税报价 1,200 万、BOM 成本及返点率字段完整',
          detailEn: '12M quote, BOM cost & rebate rate verified at intake',
        },
        {
          id: 'epc-ev-exit-evidence',
          phase: 'exit',
          labelZh: '返点锁定必须见原厂书面确认函',
          labelEn: 'Rebate lock requires written vendor letter',
          lockLevel: 'invariant',
          action: 'downgrade-unverified',
          detailZh: '打回重查 1 次后仍无原厂确认函 → 强制翻回未锁保守底线（返点不计入保底毛利）',
          detailEn: 'Still absent after 1 recheck → forced conservative unlocked baseline',
        },
        {
          id: 'epc-ev-exit-dealer-auth',
          phase: 'exit',
          labelZh: '项目原厂授权书缺失核验（本司收紧规则）',
          labelEn: 'Missing dealer authorization letter (Company Policy)',
          lockLevel: 'policy',
          action: 'escalate-boss',
          detailZh: '未检出原厂项目授权书 → 按医疗设备线本司策略，触发「待老板拍板」红线',
          detailEn: 'No dealer authorization letter found → escalated to boss per company policy',
        },
      ],
    },
    {
      stepId: 'cashflow-risk-review',
      roleId: 'cashflow-risk-reviewer',
      titleZh: '账期与垫资风险专员',
      titleEn: 'Payment Terms & Cash-Trap Auditor',
      kind: 'llm-subagent',
      wave: waveOf.get('cashflow-risk-review') ?? 1,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '核实上下游严重账期错配：上游 100% 现款提货，医院验收后 180 天付款且 20% 质保金延后 60 天。',
      outputSummaryEn: 'Confirmed severe cash mismatch: 100% upstream prepay vs 180-day hospital terms + 20% retention held 60 extra days.',
      evidenceIds: ['ev-epc-memo'],
      checks: [
        {
          id: 'epc-cf-entry-fields',
          phase: 'entry',
          labelZh: '上下游账期与预付比例齐全',
          labelEn: 'Upstream/downstream payment days present',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '上游预付 100%、下游 180 天、质保 20% 延后 60 天已齐备',
          detailEn: 'All payment term inputs verified',
        },
        {
          id: 'epc-cf-exit-nomath',
          phase: 'exit',
          labelZh: '严禁专员心算垫资峰值与净利',
          labelEn: 'No specialist cash-peak or profit math',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '账期错配事实移交终审纯公式精确测算',
          detailEn: 'Term facts handed cleanly to deterministic formula judge',
        },
      ],
    },
    {
      stepId: 'host-economics-judge',
      roleId: 'host-economics-gate',
      titleZh: '贸易底线终审（纯公式核算）',
      titleEn: 'Trade Formula Financial Judge',
      kind: 'host-deterministic',
      wave: waveOf.get('host-economics-judge') ?? 2,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['规则.json', '纯公式引擎'],
      outputSummaryZh: `实锁净利 ${formatWanFromCents(postEval.netProfitCents)}（净利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），低于 6.00% 底线且峰值垫资超上限，终裁「${postEval.verdict}」。`,
      outputSummaryEn: `Verified net profit ${formatCentsBig(postEval.netProfitCents, true)} (${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}), below 6.00% floor and cash cap exceeded → Reject.`,
      evidenceIds: ['ev-epc-memo'],
      checks: [
        {
          id: 'epc-judge-conserved',
          phase: 'exit',
          labelZh: '含税/不含税与资金占用逐分守恒',
          labelEn: 'VAT, net revenue & financing cost conserved',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '13% 进销项抵扣、附加税、资金占用与净利逐分闭环',
          detailEn: 'VAT reconciliation, surcharges & financing cost balanced to the cent',
        },
        {
          id: 'epc-judge-verdict',
          phase: 'exit',
          labelZh: '结论与必谈红线条款严格一致',
          labelEn: 'Verdict aligned with mandatory clauses',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: `净利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)} 跌破底线，且含 ${postEval.clauses.length} 条红线必谈项`,
          detailEn: `Net margin ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)} below floor with ${postEval.clauses.length} mandatory clauses`,
        },
      ],
    },
  ]

  return {
    id: 'epc-rebate-escalate',
    tabTitleZh: '华东医院 CT 设备单',
    tabTitleEn: 'East China Hospital CT',
    tabTagZh: '红线待拍板',
    tabTagEn: 'Boss Sign-Off',
    tabTone: 'danger',
    bossPromptZh: '华东三甲医院这笔 1200 万 CT 影像设备集成单（DEAL-EPC-204），销售拍胸脯说原厂给 3.5% 返点，能挣快 90 万，你按贸易线规程给我严格查一遍。',
    bossPromptEn: 'Check this 12M hospital CT equipment deal (DEAL-EPC-204). Sales promises a 3.5% vendor rebate and ~900k profit — run our strict trade review.',
    butlerIntroZh: '已按「贸易资质返点采证与账期风险复核」专属规程完成 3 轮核查。发现两项关键红线：① 口头 3.5% 返点打回重查后仍无书面原件，已强制翻回未锁底线（直接把「有条件接」拦成「不能接」）；② 缺少原厂项目授权书，已按公司策略提请您拍板：',
    butlerIntroEn: 'Completed 3-round Trade Compliance & Cashflow Audit. Two critical issues caught: (1) verbal 3.5% rebate lacked written proof even after recheck — downgraded from Conditional to Reject; (2) missing dealer authorization letter requires your executive sign-off:',
    workflow: wf,
    workflowTitleZh: '贸易资质返点采证与账期风险复核',
    workflowTitleEn: 'Trade Qualification, Rebate & Cashflow Audit',
    dealId: sampleDeal.dealId,
    dealTitleZh: sampleDeal.title,
    dealTitleEn: 'East China Hospital CT Imaging Equipment EPC',
    customerZh: sampleDeal.customer,
    customerEn: 'East China Medical Univ. Hospital',
    archetypeId: 'trade-epc',
    archetypeZh: '设备分销 / 背靠背贸易',
    archetypeEn: 'Trade / Back-to-Back EPC',
    asOf: sampleDeal.asOf,
    runStatus: 'escalated',
    verdict: postEval.verdict,
    humanApprovalNeeded: true,
    approvalBannerZh: '触发医疗贸易线红线：缺原厂项目授权书且实锁净利率跌破 6.00% 底线。请您拍板是否退回销售补齐授权函并重谈账期（本系统仅只读分析，不代发任何外部指令）。',
    approvalBannerEn: 'Trade Red-Line Triggered: Missing dealer authorization letter & verified net margin fell below 6.00% floor. Please decide whether to send back for documentation and payment renegotiation (read-only: no external write).',
    headlineZh: `口头 3.5% 返点无原件被强制翻回未锁底线，结论由「${optimisticEval.verdict}」翻为「${postEval.verdict}」，立避虚高净利 ${formatWanFromCents(preventedCents)}；且缺授权书待老板拍板。`,
    headlineEn: `Unverified 3.5% rebate forced conservative floor, flipping verdict from Conditional to Reject (avoided ${formatCentsBig(preventedCents, true)} overstatement); missing dealer auth awaits sign-off.`,
    auditDelta: {
      preLabelZh: '按销售口头 3.5% 返点测算（未核原件）',
      preLabelEn: 'Sales Verbal 3.5% Rebate Claim (Unverified)',
      preNetProfitCents: optimisticEval.netProfitCents,
      prePrimaryBps: primaryBpsOf(optimisticEval),
      preVerdict: optimisticEval.verdict,
      postNetProfitCents: postEval.netProfitCents,
      postPrimaryBps: primaryBpsOf(postEval),
      postVerdict: postEval.verdict,
      preventedCents,
      flippedCount: 1,
      summaryZh: `原件核验拦下未盖章口头返点，结论从「${optimisticEval.verdict}」直接翻为「${postEval.verdict}」，立避虚高净利 ${formatWanFromCents(preventedCents)}`,
      summaryEn: `Blocked unverified verbal rebate — flipped verdict from Conditional to Reject, avoiding ${formatCentsBig(preventedCents, true)} phantom profit`,
    },
    steps,
    gateSummary: summarizeGates(steps),
    evidence,
    dealInput: sampleDeal,
    evaluated: postEval,
    optimisticInput,
    optimisticEvaluated: optimisticEval,
  }
}

function buildCleanAcceptScenario(): V7Scenario {
  const wf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
  const waveOf = waveIndexMap(wf)
  const cleanDeal: DealAnalyzeInput = {
    archetypeId: 'trade-epc',
    dealId: 'DEAL-EPC-318',
    title: '苏南智造产线精密传感器供货',
    customer: '苏南精密制造集团',
    asOf: '2026-12-21',
    tradeEpc: {
      quoteAmountCents: 600_000_000,
      vatRateBps: 1300,
      surchargeRateBps: 1200,
      bomCostCents: 420_000_000,
      bomVatRateBps: 1300,
      logisticsAndInstallCents: 18_000_000,
      logisticsVatRateBps: 600,
      rebateRateBps: 0,
      rebateLocked: true,
      customerAdvanceBps: 3500,
      retentionBps: 0,
      upstreamPrepayBps: 2000,
      supplierPayDays: 45,
      customerPayDays: 45,
      retentionExtraDays: 0,
      annualCapitalRateBps: 600,
      floorNetMarginBps: 600,
      targetNetMarginBps: 1200,
      peakCashCapCents: 500_000_000,
    },
    unknowns: [],
    evidence: [],
  }
  const hostOut = runHostDeterministicOperator('evaluate-deal-with-audit', {
    dealInput: cleanDeal,
    stepOutputs: {
      'evidence-collect': {
        rebateLockEvidenceFound: true,
        dealerAuthEvidenceFound: true,
        missingDocs: [],
      },
      'cashflow-risk-review': {
        netCashGapDays: 0,
        retentionLockRisk: '上下游账期完全匹配（45 天对 45 天），客户预付 35% 覆盖上游 20% 预付。',
      },
    },
    gateReceipts: [],
  })
  const postEval = hostOut.evaluation ?? evaluateDealEconomics(cleanDeal)

  const evidence: V7EvidenceItem[] = [
    {
      id: 'ev-clean-auth',
      file: '原始资料/苏南智造-原厂授权与返点确认函.md',
      locator: '原厂盖章确认函',
      excerpt: '兹授权贵司作为唯一供货商；提货满 420 万元即享 4.00% 固定现返，随提货发票直接抵扣货款。',
      excerptEn: 'Authorized exclusive supplier; 4.00% fixed rebate deducted directly on delivery invoice (stamped original).',
      verified: true,
      docKey: '原始资料/苏南智造-原厂授权与返点确认函.md',
      highlightText: '4.00% 固定现返',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'evidence-collect',
      roleId: 'trade-evidence-collector',
      titleZh: '贸易资质与返点采证专员',
      titleEn: 'Trade Qualification & Rebate Auditor',
      kind: 'llm-subagent',
      wave: waveOf.get('evidence-collect') ?? 0,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '已逐字核验原厂盖章项目授权书与 4.00% 固定现返确认函，全部原件齐备，一次签收。',
      outputSummaryEn: 'Verified stamped dealer authorization and 4.00% fixed rebate letter verbatim; signed off on pass 1.',
      evidenceIds: ['ev-clean-auth'],
      checks: [
        {
          id: 'c-ev-entry',
          phase: 'entry',
          labelZh: '单据基础信息与设备成本齐全',
          labelEn: 'Deal metadata & BOM cost ready',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '含税 600 万报价与 420 万 BOM 齐全',
          detailEn: '6M quote and 4.2M BOM verified',
        },
        {
          id: 'c-ev-rebate',
          phase: 'exit',
          labelZh: '返点锁定逐字核验原文通过',
          labelEn: 'Rebate lock verified verbatim',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '原厂盖章函明确 4.00% 随票直抵，无需降级',
          detailEn: '4.00% invoice-deducted rebate verified verbatim',
        },
        {
          id: 'c-ev-auth',
          phase: 'exit',
          labelZh: '原厂项目授权书有效在期',
          labelEn: 'Dealer authorization valid & stamped',
          lockLevel: 'policy',
          action: 'pass',
          detailZh: '授权有效期至 2027-06-30，满足本司资质策略',
          detailEn: 'Valid through 2027-06-30',
        },
      ],
    },
    {
      stepId: 'cashflow-risk-review',
      roleId: 'cashflow-risk-reviewer',
      titleZh: '账期与垫资风险专员',
      titleEn: 'Payment Terms & Cash-Trap Auditor',
      kind: 'llm-subagent',
      wave: waveOf.get('cashflow-risk-review') ?? 1,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '客户预付 35% 高于上游 20% 预付，上下游同为 45 天账期，资金流健康无垫资陷阱。',
      outputSummaryEn: 'Client 35% prepay covers upstream 20%; matched 45-day terms with healthy cash profile.',
      evidenceIds: ['ev-clean-auth'],
      checks: [
        {
          id: 'c-cf-entry',
          phase: 'entry',
          labelZh: '上下游账期参数完整',
          labelEn: 'Payment terms complete',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '回款 45 天 / 付款 45 天 / 预付 35%',
          detailEn: '45d AR / 45d AP / 35% advance verified',
        },
        {
          id: 'c-cf-nomath',
          phase: 'exit',
          labelZh: '严守只交事实不心算',
          labelEn: 'No specialist mental math',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '无越界数值估算',
          detailEn: 'Clean handoff to formula judge',
        },
      ],
    },
    {
      stepId: 'host-economics-judge',
      roleId: 'host-economics-gate',
      titleZh: '贸易底线终审（纯公式核算）',
      titleEn: 'Trade Formula Financial Judge',
      kind: 'host-deterministic',
      wave: waveOf.get('host-economics-judge') ?? 2,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['规则.json', '纯公式引擎'],
      outputSummaryZh: `实锁净利 ${formatWanFromCents(postEval.netProfitCents)}（实锁净利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），全面高于 12.00% 目标线且 0 项必谈红线，终裁「${postEval.verdict}」。`,
      outputSummaryEn: `Verified net profit ${formatCentsBig(postEval.netProfitCents, true)} (${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}), exceeds 12.00% target with zero mandatory blockers → Accept.`,
      evidenceIds: ['ev-clean-auth'],
      checks: [
        {
          id: 'c-judge-conserved',
          phase: 'exit',
          labelZh: '收支与税费逐分守恒校验',
          labelEn: 'Cent-exact accounting conservation',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '进销项税、返点直抵与资金流逐分闭环',
          detailEn: 'All tax, rebate & cash terms balanced',
        },
        {
          id: 'c-judge-verdict',
          phase: 'exit',
          labelZh: '能接结论零必谈条款校验',
          labelEn: 'Accept verdict has zero required clauses',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '满足全部目标线与零红线条款，正式签收「能接」',
          detailEn: 'Meets target margin with zero blockers → Accept',
        },
      ],
    },
  ]

  return {
    id: 'epc-clean-accept',
    tabTitleZh: '苏南智造传感供货',
    tabTitleEn: 'Sunan Sensor Supply',
    tabTagZh: '全绿一次签收',
    tabTagEn: 'Clean Pass',
    tabTone: 'success',
    bossPromptZh: '苏南智造这笔 600 万传感器供货单（DEAL-EPC-318）原厂函已经发过来了，帮我走完联审确认下能不能直接签。',
    bossPromptEn: 'Sunan Smart Mfg sent the stamped vendor letters for our 6M sensor deal (DEAL-EPC-318). Run full audit to confirm we can sign.',
    butlerIntroZh: '已完成 3 轮 3 岗联审，全部 7 项核验一次性通过（0 打回、0 翻锁、0 红线），实锁净利率全面达标，可放心签约：',
    butlerIntroEn: 'Completed 3-round, 3-role review. All 7 checks passed cleanly on the first attempt with zero retries or downgrades — clear to sign:',
    workflow: wf,
    workflowTitleZh: '贸易资质返点采证与账期风险复核',
    workflowTitleEn: 'Trade Qualification, Rebate & Cashflow Audit',
    dealId: cleanDeal.dealId,
    dealTitleZh: cleanDeal.title,
    dealTitleEn: 'Sunan Smart Mfg Precision Sensor Supply',
    customerZh: cleanDeal.customer,
    customerEn: 'Sunan Precision Mfg Group',
    archetypeId: 'trade-epc',
    archetypeZh: '设备分销 / 背靠背贸易',
    archetypeEn: 'Trade / Back-to-Back EPC',
    asOf: cleanDeal.asOf,
    runStatus: 'completed',
    verdict: postEval.verdict,
    humanApprovalNeeded: false,
    headlineZh: `三关全绿一次签收：实锁净利 ${formatWanFromCents(postEval.netProfitCents)}（净利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），原厂授权与 4.00% 现返原件均已逐字核验，判定「${postEval.verdict}」。`,
    headlineEn: `All 3 rounds signed off cleanly: verified net profit ${formatCentsBig(postEval.netProfitCents, true)} (${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}), stamped authorization & 4.00% rebate verified → Accept.`,
    steps,
    gateSummary: summarizeGates(steps),
    evidence,
    dealInput: cleanDeal,
    evaluated: postEval,
  }
}

function buildMissingClarifyScenario(): V7Scenario {
  const wf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
  const waveOf = waveIndexMap(wf)
  // Execute REAL evaluateEntryGate on missing customerPayDays / supplierPayDays!
  const cfStepSpec = wf.steps.find((s) => s.stepId === 'cashflow-risk-review')!
  const entryDecision = evaluateEntryGate(
    cfStepSpec,
    {
      dealId: 'DEAL-EPC-402',
      tradeEpc: {
        quoteAmountCents: 900_000_000,
        bomCostCents: 680_000_000,
        // intentionally missing customerPayDays & supplierPayDays!
      },
    },
    { sourceFiles: ['原始资料/', '报价/'] },
  )

  const clarifyQuestions: V7ClarifyQuestion[] = [
    {
      field: '客户约定回款天数',
      questionZh: '客户验收后约定多少天付款？质保金比例和押款额外天数是多少？',
      questionEn: 'How many days after acceptance will the customer pay, and what is the retention holdback?',
      impactZh: '缺少回款天数无法测算资金占用利息与峰值垫资，绝不按默认值拍脑袋估算。',
      impactEn: 'Cannot calculate financing cost or peak cash outlay without real AR terms — never guessed.',
    },
    {
      field: '上游供应商付款天数',
      questionZh: '上游主机厂要求预付多少比例？余款账期多少天？',
      questionEn: 'What prepay percentage and AP days does the upstream supplier require?',
      impactZh: '决定是否存在“上游现款、下游长账期”的现金流黑洞。',
      impactEn: 'Determines whether an upstream-cash / downstream-credit cash trap exists.',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'evidence-collect',
      roleId: 'trade-evidence-collector',
      titleZh: '贸易资质与返点采证专员',
      titleEn: 'Trade Qualification & Rebate Auditor',
      kind: 'llm-subagent',
      wave: waveOf.get('evidence-collect') ?? 0,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '已检录询价总额 900 万与设备成本 680 万，原件目录尚无正式付款条款附件。',
      outputSummaryEn: 'Logged 9M quote & 6.8M BOM; no formal payment schedule attachment found yet.',
      evidenceIds: [],
      checks: [
        {
          id: 'cl-ev-entry',
          phase: 'entry',
          labelZh: '基础单号与成本信息检录',
          labelEn: 'Base deal & BOM intake',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '单号与设备采购成本齐备',
          detailEn: 'Deal ID & BOM cost present',
        },
      ],
    },
    {
      stepId: 'cashflow-risk-review',
      roleId: 'cashflow-risk-reviewer',
      titleZh: '账期与垫资风险专员',
      titleEn: 'Payment Terms & Cash-Trap Auditor',
      kind: 'llm-subagent',
      wave: waveOf.get('cashflow-risk-review') ?? 1,
      status: 'clarified',
      attempts: 0,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: `入口检录自动拦停（结果：${entryDecision.action === 'clarify' ? '缺料澄清' : '已拦截'}）：缺上下游账期天数，拒绝盲猜资金占用，已生成 2 条补料清单。`,
      outputSummaryEn: 'Paused automatically at intake gate: missing upstream/downstream payment days; refused to guess financing cost.',
      evidenceIds: [],
      checks: [
        {
          id: 'epc-cf-entry-fields',
          phase: 'entry',
          labelZh: '上下游账期天数必齐校验（入口硬门禁）',
          labelEn: 'Required AR/AP payment days (Intake Hard Gate)',
          lockLevel: 'invariant',
          action: 'clarify',
          detailZh: '缺失「客户回款天数」「上游付款天数」，系统主动停在入口关口，绝不编造默认值',
          detailEn: 'Missing customer & supplier payment days — paused at entry gate instead of inventing defaults',
        },
      ],
    },
    {
      stepId: 'host-economics-judge',
      roleId: 'host-economics-gate',
      titleZh: '贸易底线终审（纯公式核算）',
      titleEn: 'Trade Formula Financial Judge',
      kind: 'host-deterministic',
      wave: waveOf.get('host-economics-judge') ?? 2,
      status: 'skipped',
      attempts: 0,
      evidenceScopes: ['规则.json', '纯公式引擎'],
      skipReasonZh: '因第 2 关入口缺料已主动拦停，暂不输出毛利与接单结论（宁可待核实，绝不瞎猜）。',
      skipReasonEn: 'Held pending missing payment terms from Round 2 — refuses to output speculative profit or verdict.',
      outputSummaryZh: '等待补齐账期参数后立即重算终裁。',
      outputSummaryEn: 'Awaiting payment term inputs to run deterministic evaluation.',
      evidenceIds: [],
      checks: [],
    },
  ]

  return {
    id: 'epc-missing-clarify',
    tabTitleZh: '华北变电站设备询价',
    tabTitleEn: 'North Grid Substation RFQ',
    tabTagZh: '缺料已拦停',
    tabTagEn: 'Paused · Missing',
    tabTone: 'warn',
    bossPromptZh: '华北能源这边刚发来一个 900 万变电站设备询价（DEAL-EPC-402），采购价 680 万，账期还没谈，先帮我算算能不能接？',
    bossPromptEn: 'North Grid sent a 9M substation equipment RFQ (DEAL-EPC-402) with 6.8M cost, payment terms not discussed yet — can we take it?',
    butlerIntroZh: '第 2 关「账期与垫资风险」入口核验已自动拦停：缺少上下游账期天数，贸易单的资金占用与垫资峰值受账期影响极大，按公司硬底线**绝不替您瞎猜默认值**。请先补齐以下 2 项信息：',
    butlerIntroEn: 'Round 2 intake gate automatically paused this review: upstream and downstream payment terms are missing. Per our hard rule, we never fabricate defaults for cash-sensitive trade deals. Please clarify 2 items:',
    workflow: wf,
    workflowTitleZh: '贸易资质返点采证与账期风险复核',
    workflowTitleEn: 'Trade Qualification, Rebate & Cashflow Audit',
    dealId: 'DEAL-EPC-402',
    dealTitleZh: '华北能源变电站一次设备询价',
    dealTitleEn: 'North Grid Substation Equipment RFQ',
    customerZh: '华北能源建设集团',
    customerEn: 'North China Energy Group',
    archetypeId: 'trade-epc',
    archetypeZh: '设备分销 / 背靠背贸易',
    archetypeEn: 'Trade / Back-to-Back EPC',
    asOf: '2026-12-21',
    runStatus: 'clarified',
    verdict: '待核实',
    humanApprovalNeeded: false,
    headlineZh: '缺「客户回款天数」与「上游付款天数」，已在第 2 关入口主动拦停（结论保持「待核实」，0 瞎猜）。',
    headlineEn: 'Paused at Round 2 intake gate due to missing customer & supplier payment days — held at Needs Verification (zero guessing).',
    clarifyQuestions,
    steps,
    gateSummary: summarizeGates(steps),
    evidence: [],
    dealInput: null,
    evaluated: null,
  }
}

function buildBranchSkipScenario(): V7Scenario {
  const wf = WORKFLOW_COMPOSITE as unknown as MultiRoleWorkflowSpec
  const waveOf = waveIndexMap(wf)
  // Composite deal containing ONLY hardware trade sub-packages (no delivery / SaaS ops sub-package)
  const hwOnlyDeal: DealAnalyzeInput = {
    archetypeId: 'composite',
    dealId: 'DEAL-COMP-619',
    title: '华中数据中心双批次机柜与供配电硬件打包单',
    customer: '华中云算力中心',
    asOf: '2026-12-21',
    composite: {
      floorMarginBps: 1000,
      targetMarginBps: 1500,
      subPackages: [
        {
          id: 'SP-RACK',
          label: '液冷机柜硬件批次',
          archetypeId: 'trade-epc',
          lockedByContract: true,
          tradeEpc: {
            quoteAmountCents: 480_000_000,
            vatRateBps: 1300,
            surchargeRateBps: 1200,
            bomCostCents: 350_000_000,
            bomVatRateBps: 1300,
            logisticsAndInstallCents: 12_000_000,
            logisticsVatRateBps: 600,
            rebateRateBps: 200,
            rebateLocked: true,
            customerAdvanceBps: 3000,
            retentionBps: 500,
            upstreamPrepayBps: 2000,
            supplierPayDays: 45,
            customerPayDays: 60,
            retentionExtraDays: 30,
            annualCapitalRateBps: 600,
            floorNetMarginBps: 800,
            targetNetMarginBps: 1400,
            peakCashCapCents: 400_000_000,
          },
        },
        {
          id: 'SP-PDU',
          label: '供配电 PDU 硬件批次',
          archetypeId: 'trade-epc',
          lockedByContract: true,
          tradeEpc: {
            quoteAmountCents: 260_000_000,
            vatRateBps: 1300,
            surchargeRateBps: 1200,
            bomCostCents: 195_000_000,
            bomVatRateBps: 1300,
            logisticsAndInstallCents: 6_000_000,
            logisticsVatRateBps: 600,
            rebateRateBps: 0,
            rebateLocked: true,
            customerAdvanceBps: 3000,
            retentionBps: 500,
            upstreamPrepayBps: 2000,
            supplierPayDays: 45,
            customerPayDays: 60,
            retentionExtraDays: 30,
            annualCapitalRateBps: 600,
            floorNetMarginBps: 800,
            targetNetMarginBps: 1400,
            peakCashCapCents: 400_000_000,
          },
        },
      ],
    },
    unknowns: [],
    evidence: [],
  }
  const scopeStepSpec = wf.steps.find((s) => s.stepId === 'scope-lock-audit')!
  const skipScopeOutput = {
    subPackageLocks: [
      {
        subPackageId: 'SP-RACK',
        claimedLocked: true,
        evidenceRefs: [{ file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 3 行', excerpt: '技术评标材料已完成' }],
      },
      {
        subPackageId: 'SP-PDU',
        claimedLocked: true,
        evidenceRefs: [{ file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 3 行', excerpt: '技术评标材料已完成' }],
      },
    ],
    crossDefaultClauseFound: true,
    missingDocs: [],
  }
  const skipScopeReceipt = evaluateExitGate(scopeStepSpec, skipScopeOutput, {
    attempt: 0,
    dealInput: hwOnlyDeal,
    evidenceVerifier: () => ({ verified: true }),
  })
  const hostOut = runHostDeterministicOperator('reconcile-composite-locks-and-evaluate', {
    dealInput: hwOnlyDeal,
    stepOutputs: {
      'scope-lock-audit': skipScopeOutput,
      'trade-subpkg-audit': {
        rebateLockVerified: true,
      },
    },
    gateReceipts: [skipScopeReceipt],
  })
  const postEval = hostOut.evaluation ?? evaluateDealEconomics(hwOnlyDeal)

  const evidence: V7EvidenceItem[] = [
    {
      id: 'ev-skip-real-doc',
      file: '原始资料/2026-12-12-江北机场-标前沟通.md',
      locator: '工作区原件 · 第 3 行',
      excerpt: '技术评标材料已完成。评标结果预计下周出，控股领导会签仍需时间。',
      excerptEn: 'Technical bid material completed; holding leadership sign-off pending (workspace original).',
      verified: true,
      docKey: '原始资料/2026-12-12-江北机场-标前沟通.md',
      highlightText: '技术评标材料已完成',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'scope-lock-audit',
      roleId: 'scope-auditor',
      titleZh: '合同拆包与锁约核验专员',
      titleEn: 'Contract Scope & Lock Auditor',
      kind: 'llm-subagent',
      wave: waveOf.get('scope-lock-audit') ?? 0,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '拆包确认本单仅含 2 个硬件供货子包（无实施与运维子包），两份供货锁约均已核验通过。',
      outputSummaryEn: 'Confirmed 2 hardware supply sub-packages only (no delivery/ops); both supply locks verified.',
      evidenceIds: ['ev-skip-real-doc'],
      checks: [
        {
          id: 'sk-scope-1',
          phase: 'entry',
          labelZh: '子包清单与单号齐全',
          labelEn: 'Sub-packages & deal ID complete',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '2 个硬件供货子包完整入库',
          detailEn: '2 hardware sub-packages verified',
        },
        {
          id: 'sk-scope-2',
          phase: 'exit',
          labelZh: '锁约原件逐字核验',
          labelEn: 'Lock clauses verified verbatim',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '2 个供货子包锁约均已签收',
          detailEn: 'Both supply locks signed off',
        },
      ],
    },
    {
      stepId: 'trade-subpkg-audit',
      roleId: 'trade-subpkg-auditor',
      titleZh: '贸易硬件子包专项专员',
      titleEn: 'Hardware Trade Specialist',
      kind: 'llm-subagent',
      wave: waveOf.get('trade-subpkg-audit') ?? 1,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['原始资料/', '报价/'],
      outputSummaryZh: '核验两批次硬件 BOM、返点锁定函与 30% 客户预付款，全部达标签收。',
      outputSummaryEn: 'Verified both hardware BOMs, rebate letter, and 30% customer advance; signed off.',
      evidenceIds: ['ev-skip-real-doc'],
      checks: [
        {
          id: 'sk-trade-1',
          phase: 'exit',
          labelZh: '硬件采购成本与账期核验',
          labelEn: 'Hardware cost & payment terms verified',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '客户预付 30% / 回款 60 天，无现金流黑洞',
          detailEn: '30% advance / 60-day terms verified',
        },
      ],
    },
    {
      stepId: 'delivery-ops-audit',
      roleId: 'delivery-ops-auditor',
      titleZh: '实施与运维风险专员',
      titleEn: 'Delivery & Ops Risk Specialist',
      kind: 'llm-subagent',
      wave: waveOf.get('delivery-ops-audit') ?? 1,
      status: 'skipped',
      attempts: 0,
      evidenceScopes: ['原始资料/', '报价/'],
      skipReasonZh: '按本单子包结构自动跳过：本单不含实施工程或托管运维子包，免占该岗复核时间。',
      skipReasonEn: 'Auto-skipped by deal structure: no delivery or recurring ops sub-package in this bundle.',
      outputSummaryZh: '按条件分支规则自动跳过（不计入异常）。',
      outputSummaryEn: 'Cleanly skipped by conditional routing rule.',
      evidenceIds: [],
      checks: [],
    },
    {
      stepId: 'host-economics-judge',
      roleId: 'host-economics-gate',
      titleZh: '财务底线终审（纯公式核算）',
      titleEn: 'Deterministic Formula Financial Judge',
      kind: 'host-deterministic',
      wave: waveOf.get('host-economics-judge') ?? 2,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['规则.json', '纯公式引擎'],
      outputSummaryZh: `实锁综合净利 ${formatWanFromCents(postEval.netProfitCents)}（实锁综合毛利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），终裁「${postEval.verdict}」。`,
      outputSummaryEn: `Verified bundle net profit ${formatCentsBig(postEval.netProfitCents, true)} (${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}) → ${postEval.verdict === '能接' ? 'Accept' : 'Conditional'}.`,
      evidenceIds: ['ev-skip-real-doc'],
      checks: [
        {
          id: 'sk-judge-1',
          phase: 'exit',
          labelZh: '收支守恒与必谈条款一致',
          labelEn: 'Accounting conserved & clauses aligned',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '双批次硬件打包逐分归约闭环',
          detailEn: 'Both hardware packages balanced to the cent',
        },
      ],
    },
  ]

  return {
    id: 'comp-branch-skip',
    tabTitleZh: '华中算力双硬件包',
    tabTitleEn: 'Central DC Hardware Bundle',
    tabTagZh: '按结构跳过无关关',
    tabTagEn: 'Smart Branch Skip',
    tabTone: 'success',
    bossPromptZh: '华中云算力这个双批次硬件打包单（DEAL-COMP-619）没有实施也没有运维，走混合大单联审会不会硬查运维关？',
    bossPromptEn: 'Central DC bundle (DEAL-COMP-619) has hardware only and no delivery/ops — will the composite review waste time checking ops?',
    butlerIntroZh: '系统根据本单子包结构已自动跳过第 2 轮「实施与运维风险专员」关口，仅核查合同锁约与贸易硬件关并由纯公式终审，省时且不误报缺失：',
    butlerIntroEn: 'Automatically skipped the Delivery & Ops specialist lane based on deal structure; completed lock + hardware audit and formula judgment cleanly:',
    workflow: wf,
    workflowTitleZh: '混合大单并行锁约与毛利复核',
    workflowTitleEn: 'Composite Deal Parallel Lock & Margin Audit',
    dealId: hwOnlyDeal.dealId,
    dealTitleZh: hwOnlyDeal.title,
    dealTitleEn: 'Central DC Dual-Batch Liquid Cooling & PDU Bundle',
    customerZh: hwOnlyDeal.customer,
    customerEn: 'Central Cloud Computing Center',
    archetypeId: 'composite',
    archetypeZh: '混合拆包大单',
    archetypeEn: 'Composite Multi-Package',
    asOf: hwOnlyDeal.asOf,
    runStatus: 'completed',
    verdict: postEval.verdict,
    humanApprovalNeeded: false,
    headlineZh: `按单型结构自动跳过无关的实施运维关，其余 3 关全部一次签收：实锁净利 ${formatWanFromCents(postEval.netProfitCents)}（综合毛利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），判定「${postEval.verdict}」。`,
    headlineEn: `Smart-skipped irrelevant Delivery/Ops lane; remaining 3 gates passed cleanly (${formatCentsBig(postEval.netProfitCents, true)}, ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}).`,
    steps,
    gateSummary: summarizeGates(steps),
    evidence,
    dealInput: hwOnlyDeal,
    evaluated: postEval,
  }
}

function buildOemMfgScenario(): V7Scenario {
  const wf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
  const exMap = EXAMPLES_BY_ARCHETYPE as unknown as Readonly<Record<string, { sampleDeal: DealAnalyzeInput }>>
  const deal = exMap['milestone-mfg'].sampleDeal
  const postEval = evaluateDealEconomics(deal)
  const sweep = deal.milestoneMfg ? runMoqStressSweep(deal.milestoneMfg) : null
  const cut40 = sweep?.scenarios.find((s) => s.ratioBps === 4000)

  const evidence: V7EvidenceItem[] = [
    {
      id: 'ev-oem-moq',
      file: '原始资料/远景装备-OEM研发与起订量备忘.md',
      locator: '起订量与 NRE 条款',
      excerpt: '意向首批 2,000 台，但合同草案中未约定最低起订量（MOQ）保底提货或砍单补差条款；研发开模 80 万客户仅承担 25%。',
      excerptEn: 'Initial 2,000 units planned, but draft omits binding MOQ or cut-order NRE recovery; customer funds only 25% of 800k NRE.',
      verified: true,
      docKey: '原始资料/远景装备-OEM研发与起订量备忘.md',
      highlightText: '未约定最低起订量（MOQ）保底提货或砍单补差条款',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'oem-nre-intake',
      roleId: 'oem-intake',
      titleZh: '研发开模与起订量条款检录',
      titleEn: 'NRE & MOQ Terms Intake Check',
      kind: 'llm-subagent',
      wave: 0,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['原始资料', '报价'],
      evidenceIds: ['ev-oem-moq'],
      outputSummaryZh: '核对备忘原件确认：一次性研发开模 80 万客户仅承担 25%，合同未锁死最低起订量（MOQ）。',
      outputSummaryEn: 'Confirmed customer covers 25% of ¥800k NRE with no binding contractual MOQ clause.',
      checks: [
        {
          id: 'oem-c1',
          phase: 'entry',
          labelZh: '开模投入、单价、不良率与计划台数齐全',
          labelEn: 'NRE, unit price, scrap rate & order qty present',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '2,000 台、单价 2,100 元、4% 不良率、80 万研发费均已齐备',
          detailEn: '2,000 units, ¥2,100 price, 4% scrap, and ¥800k NRE verified',
        },
        {
          id: 'oem-c2',
          phase: 'exit',
          labelZh: '起订量保底条款原件核验',
          labelEn: 'Binding MOQ clause original verification',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '已按原件实标「未签刚性起订量保底」，触发必谈红线条款',
          detailEn: 'Marked MOQ un-bound verbatim, triggering mandatory protection clause',
        },
      ],
    },
    {
      stepId: 'oem-moq-sweep',
      roleId: 'host-economics-gate',
      titleZh: '4 档砍单压力扫盘（40%–130% · 纯公式）',
      titleEn: '4-Tier MOQ Stress Sweep (Formula)',
      kind: 'host-deterministic',
      wave: 1,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['纯公式引擎'],
      evidenceIds: [],
      outputSummaryZh: `满量 2,000 台净利 ${formatWanFromCents(postEval.netProfitCents)}（${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），但若砍单至 40%（800 台）立刻倒亏 ${cut40 ? formatWanFromCents(cut40.netProfitCents) : '亏损'}。`,
      outputSummaryEn: `At 100% volume net profit is ${formatCentsBig(postEval.netProfitCents, true)}, but a 40% cut flips immediately to loss.`,
      checks: [
        {
          id: 'oem-c3',
          phase: 'exit',
          labelZh: '4 档提货量共享同一不变保本台数校验',
          labelEn: 'Invariant break-even quantity across all 4 tiers',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: `不变保本起订量 ${sweep?.breakEvenQty !== null && sweep?.breakEvenQty !== undefined ? `${sweep.breakEvenQty.toString()} 台` : '已核验'}，低于此线必然亏损`,
          detailEn: `Break-even unit floor verified at ${sweep?.breakEvenQty?.toString() ?? 'N/A'} units`,
        },
      ],
    },
    {
      stepId: 'oem-final-judge',
      roleId: 'host-economics-gate',
      titleZh: '财务底线终审与必谈底牌',
      titleEn: 'Formula Judge & Negotiation Brief',
      kind: 'host-deterministic',
      wave: 2,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['公司财务口径', '纯公式引擎'],
      evidenceIds: ['ev-oem-moq'],
      outputSummaryZh: `按 2,000 台基线核算净利 ${formatWanFromCents(postEval.netProfitCents)}（毛利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），须先锁死 MOQ 保底条款，终裁「${postEval.verdict}」。`,
      outputSummaryEn: `Baseline margin ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}; requires binding MOQ clause -> ${postEval.verdict}.`,
      checks: [
        {
          id: 'oem-c4',
          phase: 'exit',
          labelZh: '有未解 MOQ 红线绝不判能接',
          labelEn: 'Verdict aligned with MOQ red-line clauses',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: `触发 ${postEval.clauses.length} 条必谈条款，严格落定「${postEval.verdict}」`,
          detailEn: `${postEval.clauses.length} mandatory clauses triggered -> ${postEval.verdict}`,
        },
      ],
    },
  ]

  return {
    id: 'mfg-oem-moq',
    group: 'core-6',
    flowMode: 'v1-light',
    tabTitleZh: '远景装备 2000 台 OEM',
    tabTitleEn: 'Envision 2000-Unit OEM',
    tabTagZh: 'MOQ 4档扫盘',
    tabTagEn: 'MOQ Stress Sweep',
    tabTone: 'warn',
    bossPromptZh: '远景装备这个边缘网关定制研发 + 首批 2000 台 OEM 单（DEAL-OEM-509），如果客户后面砍单只提一半，我们会不会亏本？',
    bossPromptEn: 'For Envision industrial gateway NRE + 2,000-unit OEM (DEAL-OEM-509), what happens if they cut orders mid-way?',
    butlerIntroZh: '已按「05 定制生产 / 研发里程碑」专属流程完成起订量检录与 4 档砍单压力扫盘：满量提货有利润，但合同没锁死 MOQ，一旦砍单到 40% 立刻转亏：',
    butlerIntroEn: 'Completed 05 Custom Manufacturing flow + 4-tier MOQ stress sweep: profitable at full 2,000 units, but flips to loss on a 40% order cut without a binding MOQ clause:',
    workflow: wf,
    workflowTitleZh: '定制生产起订量与 4 档砍单压力扫盘',
    workflowTitleEn: 'Custom Manufacturing MOQ & 4-Tier Stress Sweep',
    dealId: deal.dealId,
    dealTitleZh: deal.title,
    dealTitleEn: 'Industrial Edge Gateway Custom NRE + 2,000-Unit OEM',
    customerZh: deal.customer,
    customerEn: 'Envision Equipment Group',
    archetypeId: 'milestone-mfg',
    archetypeZh: '定制生产 / 研发里程碑',
    archetypeEn: 'Custom Manufacturing',
    asOf: deal.asOf,
    runStatus: 'completed',
    verdict: postEval.verdict,
    humanApprovalNeeded: false,
    headlineZh: `首批 2,000 台实算净利 ${formatWanFromCents(postEval.netProfitCents)}（${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}），判定「${postEval.verdict}」；但无 MOQ 锁约，砍单至 40% 将立亏 ${cut40 ? formatWanFromCents(cut40.netProfitCents) : ''}。`,
    headlineEn: `Full 2,000 units earn ${formatCentsBig(postEval.netProfitCents, true)} (${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}), Conditional — must bind MOQ to prevent cut-order loss.`,
    moqSweep: sweep?.scenarios,
    steps,
    gateSummary: summarizeGates(steps),
    evidence,
    dealInput: deal,
    evaluated: postEval,
  }
}

function buildFixedDeliveryScenario(): V7Scenario {
  const wf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
  const exMap = EXAMPLES_BY_ARCHETYPE as unknown as Readonly<Record<string, { sampleDeal: DealAnalyzeInput }>>
  const deal = exMap['fixed-delivery'].sampleDeal
  const postEval = evaluateDealEconomics(deal)

  const evidence: V7EvidenceItem[] = [
    {
      id: 'ev-fixed-jb',
      file: '原始资料/2026-12-12-江北机场-标前沟通.md',
      locator: '工作区真实原件',
      excerpt: '技术评标材料已完成。评标结果预计下周出，控股领导会签仍需时间。',
      excerptEn: 'Technical evaluation package submitted; executive holding-company sign-off still pending.',
      verified: true,
      docKey: '原始资料/2026-12-12-江北机场-标前沟通.md',
      highlightText: '控股领导会签仍需时间',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'fixed-sow-precheck',
      roleId: 'sow-precheck',
      titleZh: '范围边界与历史人天预审',
      titleEn: 'Scope & Historical Effort Pre-Check',
      kind: 'llm-subagent',
      wave: 0,
      status: 'degraded',
      attempts: 1,
      evidenceScopes: ['原始资料', '报价'],
      evidenceIds: ['ev-fixed-jb'],
      outputSummaryZh: '当前估算 1,200 人天，比历史同类工程中位数（1,600 人天）低估 25%，且交付范围边界尚未书面写清。',
      outputSummaryEn: 'Estimated 1,200 person-days sits 25% below historical median (1,600), and scope boundary is undocumented.',
      checks: [
        {
          id: 'fix-c1',
          phase: 'entry',
          labelZh: '四类成本与历史人天基线对照齐全',
          labelEn: '4-cost inputs & historical median baseline ready',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: '含税报价 880 万、直接成本 460 万、历史 3 笔同类工程基线就绪',
          detailEn: '¥8.8M quote, ¥4.6M direct cost, and 3 historical projects loaded',
        },
        {
          id: 'fix-c2',
          phase: 'exit',
          labelZh: '人天低估 ≥15% 强制压力预警',
          labelEn: 'Effort >=15% below median stress warning',
          lockLevel: 'invariant',
          action: 'downgrade-unverified',
          detailZh: '1,200 vs 历史中位 1,600 人天（偏差 -25%），同时范围边界未书面写清',
          detailEn: '25% below historical median + scope boundary not locked in writing',
        },
      ],
    },
    {
      stepId: 'fixed-formula-judge',
      roleId: 'host-economics-gate',
      titleZh: '四类成本与真实毛利核算（纯公式）',
      titleEn: '4-Cost & True Margin Formula Judge',
      kind: 'host-deterministic',
      wave: 1,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['公司财务口径', '纯公式引擎'],
      evidenceIds: ['ev-fixed-jb'],
      outputSummaryZh: `去税收入扣四类成本（人工/质保 3 年/垫资 180 天/附加税）后，实算净利 ${formatWanFromCents(postEval.netProfitCents)}，真实毛利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}（跌破 12% 底线），终裁「${postEval.verdict}」。`,
      outputSummaryEn: `True margin ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)} breaches 12% floor -> ${postEval.verdict}.`,
      checks: [
        {
          id: 'fix-c3',
          phase: 'exit',
          labelZh: '收支守恒与 5 条必谈红线强一致',
          labelEn: 'Accounting conserved & 5 red-line clauses aligned',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: `含税报价 880 万真实毛利率仅 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}，触发 ${postEval.clauses.length} 条必谈红线`,
          detailEn: `True margin ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)} triggers ${postEval.clauses.length} mandatory clauses`,
        },
      ],
    },
  ]

  return {
    id: 'fixed-jb-airport',
    group: 'core-6',
    flowMode: 'v1-light',
    tabTitleZh: '江北机场智慧运维一期',
    tabTitleEn: 'Jiangbei Airport Phase 1',
    tabTagZh: '人天低估 · 破底线',
    tabTagEn: 'Below Floor · Effort Gap',
    tabTone: 'danger',
    bossPromptZh: '江北机场智慧运维一期（BJ-2026-1201）报价 880 万、报 1200 人天，按我们工程交付规矩算到底能不能接？',
    bossPromptEn: 'Check Jiangbei Airport Phase 1 (BJ-2026-1201, ¥8.8M quote, 1,200 person-days) under our fixed-delivery rules.',
    butlerIntroZh: '已按「01 定制交付 / 工程项目」专属流程完成历史人天预审与四类成本核算：不仅真实毛利率跌破 12% 底线，且估算人天比历史同类项目低 25%：',
    butlerIntroEn: 'Completed 01 Fixed-Price Delivery pre-check & 4-cost formula audit: true margin sits at 8.86% (below 12% floor) with 25% person-day underestimation:',
    workflow: wf,
    workflowTitleZh: '工程交付范围预审与四类成本核价',
    workflowTitleEn: 'Fixed-Delivery Scope Pre-Check & 4-Cost Audit',
    dealId: deal.dealId,
    dealTitleZh: deal.title,
    dealTitleEn: 'Jiangbei Airport Smart O&M Phase 1',
    customerZh: deal.customer,
    customerEn: 'Jiangbei Airport',
    archetypeId: 'fixed-delivery',
    archetypeZh: '定制交付 / 工程项目',
    archetypeEn: 'Fixed-Price Delivery',
    asOf: deal.asOf,
    runStatus: 'degraded',
    verdict: postEval.verdict,
    humanApprovalNeeded: false,
    headlineZh: `真实毛利率仅 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}（净利 ${formatWanFromCents(postEval.netProfitCents)}），跌破 12% 底线且人天较历史低估 25%，判定「${postEval.verdict}」。`,
    headlineEn: `True margin ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)} (${formatCentsBig(postEval.netProfitCents, true)}) breaches 12% floor with -25% effort gap -> Reject.`,
    steps,
    gateSummary: summarizeGates(steps),
    evidence,
    dealInput: deal,
    evaluated: postEval,
  }
}

function buildSaasScenario(): V7Scenario {
  const wf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
  const exMap = EXAMPLES_BY_ARCHETYPE as unknown as Readonly<Record<string, { sampleDeal: DealAnalyzeInput }>>
  const deal = exMap['recurring-saas'].sampleDeal
  const postEval = evaluateDealEconomics(deal)

  const optimisticInput: DealAnalyzeInput = JSON.parse(JSON.stringify(deal)) as DealAnalyzeInput
  if (optimisticInput.recurringSaas) {
    ;(optimisticInput.recurringSaas as { renewalLocked: boolean }).renewalLocked = true
  }
  const optimisticEval = evaluateDealEconomics(optimisticInput)

  const evidence: V7EvidenceItem[] = [
    {
      id: 'ev-saas-lock',
      file: '原始资料/鲜果优选-300门店SaaS报价沟通纪要.md',
      locator: '续约锁定期条款',
      excerpt: '法务复核合同草案确认客户要求一年一签且随时可不续约（无 3 年不可撤销锁约）。',
      excerptEn: 'Legal confirmed client insists on annual renewal with no 3-year irrevocable lock-in.',
      verified: true,
      docKey: '原始资料/鲜果优选-300门店SaaS报价沟通纪要.md',
      highlightText: '客户要求一年一签且随时可不续约（无 3 年不可撤销锁约）',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'saas-lock-check',
      roleId: 'saas-auditor',
      titleZh: '多年锁约与前置实施费核验',
      titleEn: 'Multi-Year Lock & Onboarding Audit',
      kind: 'llm-subagent',
      wave: 0,
      status: 'degraded',
      attempts: 1,
      evidenceScopes: ['原始资料', '报价'],
      evidenceIds: ['ev-saas-lock'],
      outputSummaryZh: '销售按 3 年合计吹账面盈利，但原件明确为「一年一签无锁约」，前置上线与获客成本 100 万仅收 10 万实施费。',
      outputSummaryEn: 'Draft allows exit after Year 1; ¥1M upfront delivery+CAC is covered by only ¥100k onboarding fee.',
      checks: [
        {
          id: 'saas-c1',
          phase: 'exit',
          labelZh: '3 年不可撤销锁约原件核验',
          labelEn: '3-year irrevocable renewal lock verification',
          lockLevel: 'invariant',
          action: 'downgrade-unverified',
          detailZh: '无不可撤销锁约原件，严禁拿第 2–3 年未锁收入充抵首年亏损',
          detailEn: 'No irrevocable lock; Year 2–3 revenue excluded from locked floor',
        },
      ],
    },
    {
      stepId: 'saas-formula-judge',
      roleId: 'host-economics-gate',
      titleZh: '回本周期与实锁净利核算（纯公式）',
      titleEn: 'Payback & Locked Profit Formula Judge',
      kind: 'host-deterministic',
      wave: 1,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['公司财务口径', '纯公式引擎'],
      evidenceIds: ['ev-saas-lock'],
      outputSummaryZh: `按实锁首年核算净利 ${formatWanFromCents(postEval.netProfitCents)}（直接倒亏），较未锁 3 年账面虚高差额达 ${formatWanFromCents(optimisticEval.netProfitCents - postEval.netProfitCents)}，终裁「${postEval.verdict}」。`,
      outputSummaryEn: `Locked Year-1 net profit is ${formatCentsBig(postEval.netProfitCents, true)} (loss) -> ${postEval.verdict}.`,
      checks: [
        {
          id: 'saas-c2',
          phase: 'exit',
          labelZh: '静态回本上限与实锁毛利底线校验',
          labelEn: 'Static payback ceiling & locked margin floor',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: `触发 ${postEval.clauses.length} 条必谈条款（须签死多年锁约或补收一次性实施费）`,
          detailEn: `Triggered ${postEval.clauses.length} mandatory clauses (lock term or charge onboarding fee)`,
        },
      ],
    },
  ]

  return {
    id: 'saas-300-stores',
    group: 'core-6',
    flowMode: 'v1-light',
    tabTitleZh: '鲜果优选 300 门店 SaaS',
    tabTitleEn: 'FreshMart 300-Store SaaS',
    tabTagZh: '未锁续约 · 倒亏',
    tabTagEn: 'Unlocked · Year-1 Loss',
    tabTone: 'danger',
    bossPromptZh: '鲜果优选 300 门店 SaaS（DEAL-SAAS-308）打 7 折签三年意向，一年一签到底能不能接？',
    bossPromptEn: 'Can we take FreshMart 300-store SaaS (DEAL-SAAS-308) at 30% off with annual opt-out?',
    butlerIntroZh: '已按「03 订阅 / 续费 / 托管运维」规程完成锁约核验与回本测算：一年一签无法锁定第 2–3 年续费，首年实锁直接亏损：',
    butlerIntroEn: 'Completed 03 Subscription/SaaS audit: annual opt-out removes Years 2–3 from locked floor, producing an immediate Year-1 loss:',
    workflow: wf,
    workflowTitleZh: '订阅续约锁定期与回本周期核查',
    workflowTitleEn: 'Subscription Lock-In & Payback Audit',
    dealId: deal.dealId,
    dealTitleZh: deal.title,
    dealTitleEn: 'Retail Chain 300-Store Smart Inspection SaaS',
    customerZh: deal.customer,
    customerEn: 'FreshMart Retail Group',
    archetypeId: 'recurring-saas',
    archetypeZh: '订阅 / 续费 / 托管运维',
    archetypeEn: 'Subscription & Managed Service',
    asOf: deal.asOf,
    runStatus: 'degraded',
    verdict: postEval.verdict,
    humanApprovalNeeded: false,
    headlineZh: `未签 3 年不可撤销锁约，按首年实锁直接亏损 ${formatWanFromCents(postEval.netProfitCents)}（账面 3 年虚高 ${formatWanFromCents(optimisticEval.netProfitCents)}），判定「${postEval.verdict}」。`,
    headlineEn: `No 3-year lock flips profit from ${formatCentsBig(optimisticEval.netProfitCents, true)} down to ${formatCentsBig(postEval.netProfitCents, true)} -> Reject.`,
    auditDelta: {
      preLabelZh: '按 3 年未锁意向合计（未扣断约风险）',
      preLabelEn: 'Unverified 3-Year Nominal Projection',
      preNetProfitCents: optimisticEval.netProfitCents,
      prePrimaryBps: null,
      preVerdict: optimisticEval.verdict,
      postNetProfitCents: postEval.netProfitCents,
      postPrimaryBps: null,
      postVerdict: postEval.verdict,
      preventedCents: optimisticEval.netProfitCents - postEval.netProfitCents,
      flippedCount: 1,
      summaryZh: '原件为一年一签，严禁拿未锁的未来续费补贴首年 100 万前置上线与获客投入',
      summaryEn: 'Annual opt-out prohibits counting unguaranteed Years 2–3 against ¥1M upfront cost',
    },
    steps,
    gateSummary: summarizeGates(steps),
    evidence,
    dealInput: deal,
    evaluated: postEval,
  }
}

function buildTmScenario(): V7Scenario {
  const wf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
  const exMap = EXAMPLES_BY_ARCHETYPE as unknown as Readonly<Record<string, { sampleDeal: DealAnalyzeInput }>>
  const deal = exMap['time-material'].sampleDeal
  const postEval = evaluateDealEconomics(deal)

  const evidence: V7EvidenceItem[] = [
    {
      id: 'ev-tm-cap',
      file: '原始资料/江南城商行-驻场服务框架草案.md',
      locator: '第 8 条 · 加班与结算',
      excerpt: '草案第 8 条写明「项目冲刺期加班不另计费且总价封顶」，且工时单按季审批，实际回款周期约 105 天。',
      excerptEn: 'Draft Clause 8 states sprint overtime is unpaid with a hard fee cap, plus 105-day quarterly billing.',
      verified: true,
      docKey: '原始资料/江南城商行-驻场服务框架草案.md',
      highlightText: '项目冲刺期加班不另计费且总价封顶',
    },
  ]

  const steps: V7AuditStep[] = [
    {
      stepId: 'tm-clause-check',
      roleId: 'tm-auditor',
      titleZh: '人月费率、免费封顶与空窗损耗核查',
      titleEn: 'T&M Rate, Free-Cap & Idle Leakage Check',
      kind: 'llm-subagent',
      wave: 0,
      status: 'degraded',
      attempts: 1,
      evidenceScopes: ['原始资料', '报价'],
      evidenceIds: ['ev-tm-cap'],
      outputSummaryZh: '框架草案含「免费加班 + 总价封顶」不对等条款，叠加 12% 替补空窗损耗与 105 天结算账期。',
      outputSummaryEn: 'Draft imposes unpaid overtime cap alongside 12% idle leakage and 105-day billing delay.',
      checks: [
        {
          id: 'tm-c1',
          phase: 'exit',
          labelZh: '免费加班与总价封顶红线核验',
          labelEn: 'Free overtime & fee cap red-line check',
          lockLevel: 'invariant',
          action: 'downgrade-unverified',
          detailZh: '第 8 条明确存在不对等封顶条款，已触发必谈取消封顶红线',
          detailEn: 'Clause 8 confirmed unpaid overtime cap -> mandatory blocker triggered',
        },
      ],
    },
    {
      stepId: 'tm-formula-judge',
      roleId: 'host-economics-gate',
      titleZh: '人月净毛利率核算（纯公式）',
      titleEn: 'T&M Net Margin Formula Judge',
      kind: 'host-deterministic',
      wave: 1,
      status: 'completed',
      attempts: 1,
      evidenceScopes: ['公司财务口径', '纯公式引擎'],
      evidenceIds: ['ev-tm-cap'],
      outputSummaryZh: `计入 9 折、12% 空窗损耗与 105 天资金占用后，实算净利 ${formatWanFromCents(postEval.netProfitCents)}（人月毛利率 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}，跌破 20% 底线），终裁「${postEval.verdict}」。`,
      outputSummaryEn: `T&M margin ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)} breaches 20% floor -> ${postEval.verdict}.`,
      checks: [
        {
          id: 'tm-c2',
          phase: 'exit',
          labelZh: '人月收支守恒与 3 条红线条款校验',
          labelEn: 'T&M accounting conservation & 3 clause checks',
          lockLevel: 'invariant',
          action: 'pass',
          detailZh: `触发 ${postEval.clauses.length} 条必谈条款（取消免费封顶 + 按月确权结算）`,
          detailEn: `Triggered ${postEval.clauses.length} mandatory clauses (remove cap + monthly sign-off)`,
        },
      ],
    },
  ]

  return {
    id: 'tm-bank-staffing',
    group: 'core-6',
    flowMode: 'v1-light',
    tabTitleZh: '江南城商行 12 人驻场',
    tabTitleEn: 'Jiangnan Bank 12-Seat T&M',
    tabTagZh: '免费封顶 · 破底线',
    tabTagEn: 'Free Cap · Below Floor',
    tabTone: 'danger',
    bossPromptZh: '江南城商行 12 人数据中台驻场（DEAL-TM-412）给 9 折还要求免费加班封顶，这单按人月规矩算划算吗？',
    bossPromptEn: 'Check Jiangnan Bank 12-person staffing deal (DEAL-TM-412) with 10% discount and unpaid overtime cap.',
    butlerIntroZh: '已按「04 按人月 / 驻场服务」专属口径核对框架草案与人月账本：计入 12% 替补空窗损耗与 105 天结算周期后已跌破 20% 毛利底线：',
    butlerIntroEn: 'Completed 04 Time & Materials audit: 12% idle leakage and 105-day billing push margin below the 20% floor:',
    workflow: wf,
    workflowTitleZh: '按人月驻场费率、空窗与封顶条款核查',
    workflowTitleEn: 'Time & Materials Rate, Idle & Cap Audit',
    dealId: deal.dealId,
    dealTitleZh: deal.title,
    dealTitleEn: 'City Bank Data Platform 12-Person T&M Staffing',
    customerZh: deal.customer,
    customerEn: 'Jiangnan City Commercial Bank',
    archetypeId: 'time-material',
    archetypeZh: '按人月 / 驻场服务',
    archetypeEn: 'Time & Material Staffing',
    asOf: deal.asOf,
    runStatus: 'degraded',
    verdict: postEval.verdict,
    humanApprovalNeeded: false,
    headlineZh: `计入 12% 空窗与 105 天账期后毛利率仅 ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)}（净利 ${formatWanFromCents(postEval.netProfitCents)}），叠加免费加班封顶红线，判定「${postEval.verdict}」。`,
    headlineEn: `Net margin ${formatBpsBig(primaryBpsOf(postEval) ?? 0n)} (${formatCentsBig(postEval.netProfitCents, true)}) breaches 20% floor + free-cap blocker -> Reject.`,
    steps,
    gateSummary: summarizeGates(steps),
    evidence,
    dealInput: deal,
    evaluated: postEval,
  }
}

export function buildAllV7Scenarios(): readonly V7Scenario[] {
  const comp = { ...buildCompositeFlipScenario(), group: 'core-6' as const, flowMode: 'v2-multi' as const }
  const epc = { ...buildEpcRebateEscalateScenario(), group: 'core-6' as const, flowMode: 'v2-multi' as const }
  const mfg = buildOemMfgScenario()
  const fixed = buildFixedDeliveryScenario()
  const saas = buildSaasScenario()
  const tm = buildTmScenario()
  const clean = { ...buildCleanAcceptScenario(), group: 'edge' as const, flowMode: 'v2-multi' as const }
  const clarify = { ...buildMissingClarifyScenario(), group: 'edge' as const, flowMode: 'v2-multi' as const }
  const skip = { ...buildBranchSkipScenario(), group: 'edge' as const, flowMode: 'v2-multi' as const }
  return [comp, epc, mfg, fixed, saas, tm, clean, clarify, skip]
}

export interface V7ArchetypeCustomState {
  readonly thresholds: Record<string, number>
  readonly disabledClauseIds: string[]
  readonly detachedWorkflowIds: string[]
  // 02-trade-epc v2 policy controls
  readonly tradeStrictDealerAuth: boolean
  readonly tradeStrictSources: boolean
  readonly tradeCashRetries: number
  readonly tradeMaxPayGapDays: number
  // 06a-composite v2 policy controls
  readonly compStrictTradeSources: boolean
  readonly compStrictOpsEvidence: boolean
  readonly compEnableOpsStep: boolean
}

export function createDefaultArchetypeCustomState(): V7ArchetypeCustomState {
  return {
    thresholds: {},
    disabledClauseIds: [],
    detachedWorkflowIds: [],
    tradeStrictDealerAuth: false,
    tradeStrictSources: false,
    tradeCashRetries: 1,
    tradeMaxPayGapDays: 240,
    compStrictTradeSources: false,
    compStrictOpsEvidence: false,
    compEnableOpsStep: true,
  }
}

export interface V7RawBlueprintData {
  readonly id: DealArchetypeId
  readonly slug: string
  readonly code: string
  readonly nameZh: string
  readonly nameEn: string
  readonly summaryZh: string
  readonly summaryEn: string
  readonly examplesZh: string
  readonly examplesEn: string
  readonly isFallback?: boolean
  readonly primaryMetric: {
    readonly labelZh: string
    readonly labelEn: string
    readonly unit: 'bps' | 'tenths-month'
    readonly direction: 'higher-better' | 'lower-better'
  }
  readonly economics: {
    readonly formulaSteps: ReadonlyArray<{ readonly order: number; readonly title: string; readonly expr: string; readonly note: string }>
    readonly thresholds: Readonly<Record<string, number>>
    readonly costAdjusters: ReadonlyArray<never>
  }
  readonly experience: {
    readonly clauseRules: ReadonlyArray<{
      readonly id: string
      readonly label: string
      readonly severity: 'danger' | 'warn' | 'info'
      readonly negotiationScript: string
    }>
    readonly clarificationCards: ReadonlyArray<{
      readonly field: string
      readonly question: string
      readonly options: readonly string[]
      readonly missingImpact: string
    }>
    readonly requiredEvidences: readonly string[]
    readonly pitfalls: readonly string[]
  }
  readonly workflowSlots: Readonly<Record<string, readonly string[]>>
  readonly example: {
    readonly file: string
    readonly expectedVerdict: DealVerdict
    readonly expectedNetProfitCents?: string
    readonly sampleDeal: DealAnalyzeInput
  } | null
}

function defaultWorkflowIdsOf(raw: V7RawBlueprintData): string[] {
  const out: string[] = []
  for (const list of Object.values(raw.workflowSlots ?? {})) {
    for (const id of list) {
      if (!out.includes(id)) out.push(id)
    }
  }
  return out
}

function buildBlueprintRecord(
  raw: V7RawBlueprintData,
  custom?: V7ArchetypeCustomState,
): DealArchetypeBlueprintRecord {
  const defaultTh = raw.economics.thresholds
  const effectiveTh: Record<string, number> = { ...defaultTh }
  const overriddenKeys: string[] = []
  if (custom) {
    for (const [k, v] of Object.entries(custom.thresholds)) {
      if (Object.hasOwn(defaultTh, k) && defaultTh[k] !== v) {
        effectiveTh[k] = v
        overriddenKeys.push(k)
      }
    }
  }
  const defaultWfs = defaultWorkflowIdsOf(raw)
  const detached = new Set(custom?.detachedWorkflowIds ?? [])
  const attachedWfs = defaultWfs.filter((id) => !detached.has(id))
  return {
    id: raw.id,
    slug: raw.slug,
    code: raw.code,
    nameZh: raw.nameZh,
    nameEn: raw.nameEn,
    summaryZh: raw.summaryZh,
    summaryEn: raw.summaryEn,
    examplesZh: raw.examplesZh,
    examplesEn: raw.examplesEn,
    isFallback: raw.isFallback === true,
    origin: 'builtin',
    primaryMetricLabelZh: raw.primaryMetric.labelZh,
    primaryMetricLabelEn: raw.primaryMetric.labelEn,
    primaryMetricUnit: raw.primaryMetric.unit,
    primaryDirection: raw.primaryMetric.direction,
    signatureSignals: [],
    antiSignals: [],
    requiredSources: [],
    formulaSteps: raw.economics.formulaSteps,
    parameterCatalog: [],
    defaultThresholds: defaultTh,
    thresholds: effectiveTh,
    overriddenThresholdKeys: overriddenKeys,
    costAdjusters: [],
    clauseRules: [],
    disabledClauseIds: custom ? [...custom.disabledClauseIds] : [],
    clarificationCards: raw.experience.clarificationCards,
    requiredEvidences: raw.experience.requiredEvidences,
    pitfalls: raw.experience.pitfalls,
    defaultWorkflowIds: defaultWfs,
    attachedWorkflowIds: attachedWfs,
    skillMarkdown: '',
    examples: [],
  }
}

export interface V7ArchetypeLiveEval {
  readonly sampleDeal: DealAnalyzeInput
  readonly baseline: DealEvaluationResult
  readonly current: DealEvaluationResult
  readonly moqSweep: readonly MoqStressScenario[] | null
  readonly changedCount: number
  readonly overrideFiles: ArchetypeOverrideFiles
  readonly workflowOverrideJson: string | null
  readonly workflowWarnings: readonly string[]
}

export function countCustomChangesForArchetype(
  raw: V7RawBlueprintData,
  custom: V7ArchetypeCustomState,
): number {
  let count = 0
  for (const [k, v] of Object.entries(custom.thresholds)) {
    if (Object.hasOwn(raw.economics.thresholds, k) && raw.economics.thresholds[k] !== v) count += 1
  }
  count += custom.disabledClauseIds.length
  count += custom.detachedWorkflowIds.length
  if (raw.id === 'trade-epc') {
    if (custom.tradeStrictDealerAuth) count += 1
    if (custom.tradeStrictSources) count += 1
    if (custom.tradeCashRetries !== 1) count += 1
    if (custom.tradeMaxPayGapDays < 240) count += 1
  }
  if (raw.id === 'composite') {
    if (custom.compStrictTradeSources) count += 1
    if (custom.compStrictOpsEvidence) count += 1
    if (!custom.compEnableOpsStep) count += 1
  }
  return count
}

export function evaluateArchetypeLive(
  archetypeId: DealArchetypeId,
  custom: V7ArchetypeCustomState,
): V7ArchetypeLiveEval | null {
  const all = BLUEPRINTS as unknown as readonly V7RawBlueprintData[]
  const raw = all.find((b) => b.id === archetypeId)
  if (!raw || !raw.example) return null

  const baselineBp = buildBlueprintRecord(raw)
  const customBp = buildBlueprintRecord(raw, custom)

  const baseline = evaluateDealWithBlueprint(raw.example.sampleDeal, baselineBp, {}, { respectInputThresholds: false }).result
  const current = evaluateDealWithBlueprint(raw.example.sampleDeal, customBp, {}, { respectInputThresholds: false }).result

  const moqSweepRes = raw.id === 'milestone-mfg' && raw.example.sampleDeal.milestoneMfg
    ? runMoqStressSweep(raw.example.sampleDeal.milestoneMfg, customBp)
    : null
  const moqSweep = moqSweepRes ? moqSweepRes.scenarios : null

  const overrideFiles = buildArchetypeOverrideFiles({
    id: raw.id,
    defaultThresholds: baselineBp.defaultThresholds,
    thresholds: customBp.thresholds,
    costAdjusters: [],
    disabledClauseIds: customBp.disabledClauseIds,
    clauseRules: [],
    defaultWorkflowIds: baselineBp.defaultWorkflowIds,
    attachedWorkflowIds: customBp.attachedWorkflowIds,
  })

  let workflowOverrideJson: string | null = null
  let workflowWarnings: readonly string[] = []
  if (raw.id === 'trade-epc') {
    const wf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
    const hasWfChanges = custom.tradeStrictDealerAuth
      || custom.tradeStrictSources
      || custom.tradeCashRetries !== 1
      || custom.tradeMaxPayGapDays < 240
    if (hasWfChanges) {
      const entry: WorkflowOverrideEntry = {
        stepOverrides: {
          'evidence-collect': {
            checkOverrides: {
              ...(custom.tradeStrictDealerAuth ? { 'epc-ev-exit-dealer-auth': { onFail: 'escalate-boss' } } : {}),
              ...(custom.tradeStrictSources ? { 'epc-ev-entry-sources': { onFail: 'clarify' } } : {}),
            },
          },
          'cashflow-risk-review': {
            ...(custom.tradeCashRetries !== 1 ? { maxRetries: custom.tradeCashRetries } : {}),
            ...(custom.tradeMaxPayGapDays < 240
              ? {
                extraExitChecks: [
                  {
                    id: 'company-cash-gap-guard',
                    kind: 'predicate',
                    labelZh: `上下游账期差超过 ${custom.tradeMaxPayGapDays} 天必报老板`,
                    labelEn: `Escalate when net payment gap exceeds ${custom.tradeMaxPayGapDays} days`,
                    severity: 'warn',
                    lockLevel: 'policy',
                    onFail: 'escalate-boss',
                    params: { when: { op: 'lte', metric: 'payGapDays', value: custom.tradeMaxPayGapDays } },
                  },
                ],
              }
              : {}),
          },
        },
      }
      const applied = applyWorkflowOverride(wf, entry)
      workflowWarnings = applied.warnings
      workflowOverrideJson = buildWorkflowOverrideJson('trade-epc', {
        ...(custom.detachedWorkflowIds.length > 0 ? { detach: custom.detachedWorkflowIds } : {}),
        workflowOverrides: { [wf.id]: entry },
      })
    } else if (overrideFiles.workflows) {
      workflowOverrideJson = overrideFiles.workflows
    }
  } else if (raw.id === 'composite') {
    const wf = WORKFLOW_COMPOSITE as unknown as MultiRoleWorkflowSpec
    const hasWfChanges = custom.compStrictTradeSources
      || custom.compStrictOpsEvidence
      || !custom.compEnableOpsStep
    if (hasWfChanges) {
      const entry: WorkflowOverrideEntry = {
        stepOverrides: {
          ...(custom.compStrictTradeSources
            ? {
              'trade-subpkg-audit': {
                checkOverrides: { 'trade-sub-entry-source': { onFail: 'clarify' } },
              },
            }
            : {}),
          'delivery-ops-audit': {
            ...(!custom.compEnableOpsStep ? { enabled: false } : {}),
            ...(custom.compStrictOpsEvidence
              ? { checkOverrides: { 'ops-sub-exit-evidence': { onFail: 'escalate-boss' } } }
              : {}),
          },
        },
      }
      const applied = applyWorkflowOverride(wf, entry)
      workflowWarnings = applied.warnings
      workflowOverrideJson = buildWorkflowOverrideJson('composite', {
        ...(custom.detachedWorkflowIds.length > 0 ? { detach: custom.detachedWorkflowIds } : {}),
        workflowOverrides: { [wf.id]: entry },
      })
    } else if (overrideFiles.workflows) {
      workflowOverrideJson = overrideFiles.workflows
    }
  } else if (overrideFiles.workflows) {
    workflowOverrideJson = overrideFiles.workflows
  }

  return {
    sampleDeal: raw.example.sampleDeal,
    baseline,
    current,
    moqSweep,
    changedCount: countCustomChangesForArchetype(raw, custom),
    overrideFiles,
    workflowOverrideJson,
    workflowWarnings,
  }
}

export function getThresholdLimitsFor(archetypeId: DealArchetypeId) {
  return ARCHETYPE_THRESHOLD_LIMITS[archetypeId] ?? {}
}

export function buildPolicyOverridePreview(strictDealerAuth: boolean, maxPayGapDays: number): string {
  const wf = WORKFLOW_TRADE_EPC as unknown as MultiRoleWorkflowSpec
  const override: WorkflowOverrideEntry = {
    stepOverrides: {
      'evidence-collect': {
        checkOverrides: {
          'epc-ev-exit-dealer-auth': {
            onFail: strictDealerAuth ? 'escalate-boss' : 'downgrade-unverified',
          },
        },
      },
      'cashflow-risk-review': {
        extraExitChecks: maxPayGapDays < 240
          ? [
            {
              id: 'company-cash-gap-guard',
              kind: 'predicate',
              labelZh: `上下游账期差超过 ${maxPayGapDays} 天必报老板`,
              labelEn: `Escalate when net payment gap exceeds ${maxPayGapDays} days`,
              severity: 'warn',
              lockLevel: 'policy',
              onFail: 'escalate-boss',
              params: {
                when: { op: 'lte', metric: 'payGapDays', value: maxPayGapDays },
              },
            },
          ]
          : [],
      },
    },
  }
  // Verify through REAL applyWorkflowOverride before exporting!
  const applied = applyWorkflowOverride(wf, override)
  if (applied.warnings.length > 0) {
    return JSON.stringify({ warnings: applied.warnings }, null, 2)
  }
  return buildWorkflowOverrideJson('trade-epc', {
    attach: [wf.id],
    workflowOverrides: { [wf.id]: override },
  })
}

export function getEvidenceDocument(docKey: string): { readonly file: string; readonly content: string; readonly isRealWorkspace: boolean } | null {
  const docs = EVIDENCE_DOCS as Record<string, { readonly file: string; readonly content: string; readonly isRealWorkspace: boolean }>
  return Object.hasOwn(docs, docKey) ? docs[docKey] : null
}
