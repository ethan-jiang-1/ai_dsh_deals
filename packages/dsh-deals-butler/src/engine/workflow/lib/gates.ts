/**
 * Browser-safe Entry/Exit Gate state machine for v2 Multi-Role Workflows.
 * Strictly zero `node:*` imports, zero external packages, zero explicit `any`.
 */
import { evaluatePredicate, type DealArchetypeId } from '../../deal-economics-core.ts'
import {
  assertValidEvaluationResult,
  isPlainRecord,
  sanitizeShortLabel,
  validatePredicate,
} from '../../policy/index.ts'
import type {
  EntryGateFailAction,
  ExitGateFailAction,
  GateCheckKind,
  WorkflowStepSpec,
} from '../contract.ts'
import {
  analyzeRequiredMissingPaths,
  buildStepMetrics,
  deriveDealMetrics,
  getByPath,
  hasBlockingEconomicUnknowns,
} from './deal-slice.ts'
import { validateDshSubsetValue } from './dsh-schema.ts'
import { DEAL_ARCHETYPE_ID_SET, MAX_WORKFLOW_RETRIES } from './waves-and-validate.ts'

export interface GateCheckResult {
  readonly checkId: string
  readonly kind: GateCheckKind
  readonly labelZh: string
  readonly labelEn: string
  readonly lockLevel: 'invariant' | 'policy'
  readonly severity: 'blocker' | 'warn'
  readonly passed: boolean
  readonly onFail: EntryGateFailAction | ExitGateFailAction
  readonly detail: string
}

export interface ClarifyQuestionSpec {
  readonly id: string
  readonly header: string
  readonly question: string
  readonly fieldPath: string
}

export interface GateReceipt {
  readonly stepId: string
  readonly roleId: string
  readonly phase: 'entry' | 'exit'
  readonly action: 'pass' | EntryGateFailAction | ExitGateFailAction
  readonly attempt: number
  readonly checks: readonly GateCheckResult[]
  readonly downgradedPaths: readonly string[]
  readonly failureDiffs: readonly string[]
  readonly clarifyQuestions?: readonly ClarifyQuestionSpec[]
}

export interface EntryGateReceipt extends Omit<GateReceipt, 'action'> {
  readonly phase: 'entry'
  readonly action: 'pass' | EntryGateFailAction
  readonly clarifyQuestions: readonly ClarifyQuestionSpec[]
}

export interface EvidenceRefCandidate {
  readonly file: string
  readonly excerpt: string
  readonly locator?: string
}

export interface EvidenceVerifyOutcome {
  readonly verified: boolean
  readonly reason?: string
}

const ENTRY_ACTION_RANK: Readonly<Record<EntryGateFailAction | 'pass', number>> = Object.freeze({
  pass: 0,
  degrade: 1,
  clarify: 2,
  block: 3,
})

const EXIT_ACTION_RANK: Readonly<Record<ExitGateFailAction | 'pass', number>> = Object.freeze({
  pass: 0,
  'downgrade-unverified': 1,
  'escalate-boss': 2,
  retry: 2,
  block: 3,
})

const RETRYABLE_EXIT_KINDS: ReadonlySet<GateCheckKind> = new Set([
  'output-schema',
  'evidence-verified',
  'no-mental-math',
])

export function evaluateEntryGate(
  step: WorkflowStepSpec,
  dealInput: unknown,
  context: { readonly sourceFiles: readonly string[]; readonly stepOutputs?: Readonly<Record<string, unknown>> },
): EntryGateReceipt {
  const results: GateCheckResult[] = []
  const clarifyQuestions: ClarifyQuestionSpec[] = []
  const failureDiffs: string[] = []
  let winningAction: 'pass' | EntryGateFailAction = 'pass'
  const dealMetrics = deriveDealMetrics(dealInput)

  for (const check of step.entryGate.checks) {
    if (check.enabled === false) continue
    const params = isPlainRecord(check.params) ? check.params : Object.create(null)
    let passed = true
    let detail = '通过'

    if (check.kind === 'required-fields') {
      const paths = Array.isArray(params.paths) ? params.paths.filter((p: unknown): p is string => typeof p === 'string') : []
      const minArrayLength = typeof params.minArrayLength === 'number' && Number.isSafeInteger(params.minArrayLength)
        ? params.minArrayLength
        : 0
      const missing: string[] = []
      for (const p of paths) {
        const val = getByPath(dealInput, p)
        if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
          missing.push(p)
        } else if (Array.isArray(val) && minArrayLength > 0 && val.length < minArrayLength) {
          missing.push(`${p}(长度<${minArrayLength})`)
        }
      }
      if (params.analyzeRequired === true) {
        for (const extra of analyzeRequiredMissingPaths(dealInput)) {
          const missingMatch = /^missing required property "(.+)"$/.exec(extra)
          if (missingMatch && missing.includes(missingMatch[1])) continue
          if (!missing.includes(extra)) missing.push(extra)
        }
      }
      if (missing.length > 0) {
        passed = false
        detail = `缺少必填字段：${missing.join('、')}`
        if (check.onFail === 'clarify') {
          for (let missingIdx = 0; missingIdx < missing.length; missingIdx += 1) {
            const fieldPath = missing[missingIdx]
            clarifyQuestions.push({
              id: `entry_${step.stepId}_${missingIdx}_${fieldPath.replace(/[^a-zA-Z0-9_]/g, '_')}`,
              header: sanitizeShortLabel(check.labelZh, 24),
              question: `请补充「${fieldPath}」，否则无法完成「${step.titleZh}」。`,
              fieldPath,
            })
          }
        }
      }
    } else if (check.kind === 'required-sources') {
      const prefixes: string[] = Array.isArray(params.filePrefixes)
        ? params.filePrefixes.filter((p: unknown): p is string => typeof p === 'string')
        : []
      const minCount = typeof params.minCount === 'number' && Number.isSafeInteger(params.minCount) ? params.minCount : 1
      const matched = context.sourceFiles.filter((file) => (
        prefixes.length === 0 || prefixes.some((pref) => file.startsWith(pref))
      ))
      if (matched.length < minCount) {
        passed = false
        detail = `未找到满足前缀 ${prefixes.join('/') || '*'} 的源文档（需 ≥${minCount}，实际 ${matched.length}）`
      }
    } else if (check.kind === 'unknowns-budget') {
      const maxBlocking = typeof params.maxBlockingUnknowns === 'number' ? params.maxBlockingUnknowns : 0
      const unks = isPlainRecord(dealInput) && Array.isArray(dealInput.unknowns) ? dealInput.unknowns : []
      const blocking = unks.filter((u) => isPlainRecord(u) && u.impactsEconomics !== false).length
      if (blocking > maxBlocking) {
        passed = false
        detail = `阻塞性未知项 ${blocking} 项超过上限 ${maxBlocking}`
      }
    } else if (check.kind === 'predicate') {
      const when = validatePredicate(params.when)
      if (!when || !evaluatePredicate(when, dealMetrics)) {
        passed = false
        detail = `未满足策略条件：${check.labelZh}`
      }
    }

    if (!passed) {
      failureDiffs.push(`${check.id}: ${detail}`)
      if (ENTRY_ACTION_RANK[check.onFail] > ENTRY_ACTION_RANK[winningAction]) {
        winningAction = check.onFail
      }
    }
    results.push({
      checkId: check.id,
      kind: check.kind,
      labelZh: check.labelZh,
      labelEn: check.labelEn,
      lockLevel: check.lockLevel,
      severity: check.severity,
      passed,
      onFail: check.onFail,
      detail,
    })
  }

  if (winningAction === 'clarify' && clarifyQuestions.length === 0) {
    for (let i = 0; i < results.length; i += 1) {
      const result = results[i]
      if (result.passed || result.onFail !== 'clarify') continue
      clarifyQuestions.push({
        id: `entry_${step.stepId}_${i}_${result.checkId.replace(/[^a-zA-Z0-9_]/g, '_')}`,
        header: sanitizeShortLabel(result.labelZh, 24),
        question: `请先确认「${result.labelZh}」所需信息，再继续「${step.titleZh}」。`,
        fieldPath: result.checkId,
      })
    }
  }

  return {
    stepId: step.stepId,
    roleId: step.roleId,
    phase: 'entry',
    action: winningAction,
    attempt: 0,
    checks: results,
    downgradedPaths: [],
    failureDiffs,
    clarifyQuestions,
  }
}

function collectForbiddenKeys(obj: unknown, forbiddenLowerSet: ReadonlySet<string>, path = '', out: string[] = []): string[] {
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => collectForbiddenKeys(item, forbiddenLowerSet, `${path}[${idx}]`, out))
    return out
  }
  if (!isPlainRecord(obj)) return out
  for (const [k, v] of Object.entries(obj)) {
    const nextPath = path ? `${path}.${k}` : k
    if (forbiddenLowerSet.has(k.toLowerCase())) out.push(nextPath)
    collectForbiddenKeys(v, forbiddenLowerSet, nextPath, out)
  }
  return out
}

export function evaluateExitGate(
  step: WorkflowStepSpec,
  stepOutput: unknown,
  context: {
    readonly attempt: number
    readonly dealInput?: unknown
    readonly evidenceVerifier: (ref: EvidenceRefCandidate) => EvidenceVerifyOutcome
  },
): GateReceipt {
  const results: GateCheckResult[] = []
  const downgradedPaths: string[] = []
  const failureDiffs: string[] = []
  const dealMetrics = deriveDealMetrics(context.dealInput)
  const stepMetrics = buildStepMetrics(stepOutput, dealMetrics)
  const maxRetries = Math.min(
    MAX_WORKFLOW_RETRIES,
    Math.max(0, step.exitGate.maxRetries ?? 0),
  )
  let shouldRetry = false
  let nonRetryAction: 'pass' | ExitGateFailAction = 'pass'

  const verifyEvidenceList = (rawRefs: unknown, minVerifiedRatioBps: number, requireNonEmpty: boolean): { ok: boolean; reason: string } => {
    if (!Array.isArray(rawRefs) || rawRefs.length === 0) {
      return requireNonEmpty ? { ok: false, reason: '缺少原文摘录引用' } : { ok: true, reason: '无摘录' }
    }
    let verifiedCount = 0
    const badReasons: string[] = []
    for (const rawRef of rawRefs) {
      if (!isPlainRecord(rawRef) || typeof rawRef.file !== 'string' || typeof rawRef.excerpt !== 'string') {
        badReasons.push('摘录缺少 file/excerpt')
        continue
      }
      const trimmedFile = rawRef.file.trim()
      const trimmedExcerpt = rawRef.excerpt.trim()
      if (trimmedFile === '' || trimmedExcerpt === '') {
        badReasons.push('摘录 file 或 excerpt 为空字符串')
        continue
      }
      const checked = context.evidenceVerifier({
        file: trimmedFile,
        excerpt: trimmedExcerpt,
        ...(typeof rawRef.locator === 'string' ? { locator: rawRef.locator.trim() } : {}),
      })
      if (checked.verified) verifiedCount += 1
      else badReasons.push(checked.reason ?? '原文校验未通过')
    }
    const ratioBps = Math.floor((verifiedCount * 10000) / rawRefs.length)
    if (ratioBps < minVerifiedRatioBps) {
      return { ok: false, reason: badReasons[0] ?? `已核验原文比例 ${ratioBps}bps 低于要求 ${minVerifiedRatioBps}bps` }
    }
    return { ok: true, reason: `已核验 ${verifiedCount}/${rawRefs.length} 条原文` }
  }

  for (const check of step.exitGate.checks) {
    if (check.enabled === false) continue
    const params = isPlainRecord(check.params) ? check.params : Object.create(null)
    let passed = true
    let detail = '通过'

    if (check.kind === 'output-schema') {
      if (step.outputSchema) {
        const errs = validateDshSubsetValue(step.outputSchema, stepOutput, 'output')
        if (isPlainRecord(stepOutput)) {
          for (const listKey of ['missingDocs', 'filesInspected'] as const) {
            const arr = stepOutput[listKey]
            if (Array.isArray(arr) && arr.some((item) => typeof item === 'string' && item.trim() === '')) {
              errs.push(`output.${listKey} 不得包含空字符串项`)
            }
          }
          if (stepOutput.claimStatus !== undefined
            && stepOutput.claimStatus !== 'verified'
            && stepOutput.claimStatus !== 'not-found'
            && stepOutput.claimStatus !== 'blocked') {
            errs.push('output.claimStatus 必须是 verified | not-found | blocked')
          }
        }
        if (errs.length > 0) {
          passed = false
          detail = `结构校验失败：${errs.slice(0, 3).join('；')}`
        }
      }
    } else if (check.kind === 'no-mental-math') {
      const baselineForbidden = ['netprofitcents', 'marginbps', 'truemarginbps', 'netmarginbps', 'grossmarginbps', 'peakcashoutcents', 'financingcents', 'net_profit_cents', 'margin_bps']
      const forbidden = new Set<string>(baselineForbidden)
      if (Array.isArray(params.forbiddenKeys)) {
        for (const k of params.forbiddenKeys) {
          if (typeof k === 'string') forbidden.add(k.toLowerCase())
        }
      }
      if (params.forbidVerdictClaim !== false) forbidden.add('verdict')
      const hits = collectForbiddenKeys(stepOutput, forbidden)
      if (hits.length > 0) {
        passed = false
        detail = `检测到禁填计算/判定字段：${hits.join('、')}`
      }
    } else if (check.kind === 'evidence-verified') {
      const minRatio = typeof params.minVerifiedRatioBps === 'number' ? params.minVerifiedRatioBps : 10000
      const requireWhenTrue = params.requireEvidenceWhenTrue === true
      const flagKey = typeof params.flagKey === 'string' ? params.flagKey : undefined
      const evPath = typeof params.evidencePath === 'string' ? params.evidencePath : 'evidenceRefs'
      const collectionPath = typeof params.collectionPath === 'string' ? params.collectionPath : undefined

      if (collectionPath) {
        if (!isPlainRecord(stepOutput) || !Array.isArray(stepOutput[collectionPath])) {
          passed = false
          detail = `缺少必需数组字段 ${collectionPath}，无法核验原文`
        } else {
          const items = stepOutput[collectionPath] as unknown[]
          const badItems: string[] = []
          items.forEach((rawItem, idx) => {
            if (!isPlainRecord(rawItem)) return
            const isClaimedTrue = flagKey ? rawItem[flagKey] === true : true
            if (!isClaimedTrue) return
            const outcome = verifyEvidenceList(rawItem[evPath], minRatio, requireWhenTrue)
            if (!outcome.ok) {
              badItems.push(`${collectionPath}[${idx}] ${outcome.reason}`)
              if (flagKey) downgradedPaths.push(`${collectionPath}[${idx}].${flagKey}`)
            }
          })
          if (badItems.length > 0) {
            passed = false
            detail = badItems.join('；')
          }
        }
      } else if (isPlainRecord(stepOutput)) {
        const isClaimedTrue = flagKey ? stepOutput[flagKey] === true : true
        if (isClaimedTrue) {
          const outcome = verifyEvidenceList(getByPath(stepOutput, evPath), minRatio, requireWhenTrue)
          if (!outcome.ok) {
            passed = false
            detail = outcome.reason
            if (flagKey) downgradedPaths.push(flagKey)
          }
        }
      } else if (requireWhenTrue) {
        passed = false
        detail = '输出不是对象，无法核验原文'
      }
    } else if (check.kind === 'predicate') {
      const when = validatePredicate(params.when)
      if (!when || !evaluatePredicate(when, stepMetrics)) {
        passed = false
        detail = `未满足策略条件：${check.labelZh}`
      }
    } else if (check.kind === 'accounting-conserved') {
      if (!isPlainRecord(stepOutput) || !isPlainRecord(stepOutput.evaluation)) {
        passed = false
        detail = '会计守恒校验失败：缺少 evaluation 核算结果'
      } else {
        const evaluation = stepOutput.evaluation
        const evalArchetype = typeof evaluation.archetypeId === 'string' ? evaluation.archetypeId : null
        const dealArchetype = isPlainRecord(context.dealInput) && typeof context.dealInput.archetypeId === 'string'
          ? context.dealInput.archetypeId
          : null
        if (evalArchetype === null || !DEAL_ARCHETYPE_ID_SET.has(evalArchetype)) {
          passed = false
          detail = '会计守恒校验失败：evaluation.archetypeId 缺失或不是合法单型'
        } else if (dealArchetype !== null && evalArchetype !== dealArchetype) {
          passed = false
          detail = `会计守恒校验失败：evaluation archetypeId ${evalArchetype} 与 dealInput archetypeId ${dealArchetype} 不一致`
        } else {
          try {
            assertValidEvaluationResult(evalArchetype as DealArchetypeId, evaluation, step.stepId)
          } catch (err) {
            passed = false
            detail = `会计守恒未通过：${err instanceof Error ? err.message : String(err)}`
          }
        }
      }
    } else if (check.kind === 'verdict-matches-clauses') {
      if (isPlainRecord(stepOutput)) {
        const verdict = stepOutput.verdict
        const clauses = Array.isArray(stepOutput.clauses) ? stepOutput.clauses : []
        const injectedUnknowns = Array.isArray(stepOutput.injectedUnknowns) ? stepOutput.injectedUnknowns : []
        if (verdict === '能接' && (clauses.length > 0 || hasBlockingEconomicUnknowns(context.dealInput, stepOutput.evaluation, injectedUnknowns))) {
          passed = false
          detail = '违反不变式：存在必谈条款或阻塞缺口时禁止标为「能接」'
        }
      }
    }

    if (!passed) {
      failureDiffs.push(`${check.id}: ${detail}`)
      if (check.onFail === 'retry' && RETRYABLE_EXIT_KINDS.has(check.kind) && context.attempt < maxRetries) {
        shouldRetry = true
      } else {
        const terminal: ExitGateFailAction = check.onFail === 'retry' ? 'downgrade-unverified' : check.onFail
        if (EXIT_ACTION_RANK[terminal] > EXIT_ACTION_RANK[nonRetryAction]) {
          nonRetryAction = terminal
        }
      }
    }
    results.push({
      checkId: check.id,
      kind: check.kind,
      labelZh: check.labelZh,
      labelEn: check.labelEn,
      lockLevel: check.lockLevel,
      severity: check.severity,
      passed,
      onFail: check.onFail,
      detail,
    })
  }

  let finalAction: 'pass' | ExitGateFailAction = 'pass'
  if (failureDiffs.length > 0) {
    if (shouldRetry && nonRetryAction !== 'block' && nonRetryAction !== 'escalate-boss') {
      finalAction = 'retry'
    } else if (nonRetryAction !== 'pass') {
      finalAction = nonRetryAction
    } else {
      finalAction = 'downgrade-unverified'
    }
  }

  return {
    stepId: step.stepId,
    roleId: step.roleId,
    phase: 'exit',
    action: finalAction,
    attempt: context.attempt,
    checks: results,
    downgradedPaths,
    failureDiffs,
  }
}
