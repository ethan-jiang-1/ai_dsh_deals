/**
 * Browser-safe Kahn DAG wave planner, workflow v2 spec validator, gate-check
 * validator, and applicableArchetypes guard. Zero `node:*` imports, zero `any`.
 */
import { DEAL_ARCHETYPE_IDS } from '../../deal-economics-core.ts'
import { SUBAGENT_FORBIDDEN_TOOLS } from '../../guard-policy.ts'
import { isPlainRecord } from '../../deal-economics-core.ts'
import { resolveArchetypeIdAlias, validatePredicate } from '../../policy/values.ts'
import {
  ENTRY_FAIL_ACTIONS,
  ENTRY_GATE_CHECK_KINDS,
  EXIT_FAIL_ACTIONS,
  EXIT_GATE_CHECK_KINDS,
  HOST_OPERATORS,
  type MultiRoleWorkflowSpec,
  type WorkflowStepSpec,
} from '../contract.ts'
import { assertDshSubsetObjectSchema, isSafeRelativePath, type ValidationIssue } from './dsh-schema.ts'

export const WORKFLOW_V2_SCHEMA_VERSION = '2.0.0'
export const MAX_WORKFLOW_AGENTS = 6
export const MAX_WORKFLOW_CONCURRENT = 3
export const MAX_WORKFLOW_RETRIES = 1
export const MAX_ROLE_MD_BYTES = 4096
export const MAX_WORKFLOW_MD_BYTES = 4096

export const SUBAGENT_PERMITTED_TOOLS: readonly string[] = Object.freeze([
  'read',
  'glob',
  'grep',
  'deals_scan',
  'deals_health',
  'deals_archetypes',
  'structured_output',
])
export { SUBAGENT_FORBIDDEN_TOOLS }

export const SUBAGENT_PERMITTED_SET: ReadonlySet<string> = new Set(SUBAGENT_PERMITTED_TOOLS)
export const SUBAGENT_FORBIDDEN_SET: ReadonlySet<string> = new Set(SUBAGENT_FORBIDDEN_TOOLS)
export const ENTRY_FAIL_SET: ReadonlySet<string> = new Set(ENTRY_FAIL_ACTIONS)
export const EXIT_FAIL_SET: ReadonlySet<string> = new Set(EXIT_FAIL_ACTIONS)
export const DEAL_ARCHETYPE_ID_SET: ReadonlySet<string> = new Set(DEAL_ARCHETYPE_IDS)

const HOST_OPERATOR_SET: ReadonlySet<string> = new Set(HOST_OPERATORS)
const ENTRY_CHECK_KIND_SET: ReadonlySet<string> = new Set(ENTRY_GATE_CHECK_KINDS)
const EXIT_CHECK_KIND_SET: ReadonlySet<string> = new Set(EXIT_GATE_CHECK_KINDS)
const VALID_STAGES: ReadonlySet<string> = new Set([
  'intake-clarify',
  'pre-analyze',
  'analyze-review',
  'post-verdict',
  'cadence-followup',
])
const VALID_EXECUTORS: ReadonlySet<string> = new Set([
  'guided-sop',
  'host-pipeline',
  'dsh-workflow',
  'schedule-template',
])
const VALID_LOCK_LEVELS: ReadonlySet<string> = new Set(['invariant', 'policy'])
const VALID_SEVERITIES: ReadonlySet<string> = new Set(['blocker', 'warn'])
const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

function isWorkflowStepRecord(raw: unknown): raw is WorkflowStepSpec {
  if (!isPlainRecord(raw)) return false
  return typeof raw.stepId === 'string'
    && raw.stepId.trim() !== ''
    && Array.isArray(raw.dependsOn)
    && raw.dependsOn.every((dep: unknown) => typeof dep === 'string')
}

export function isMultiRoleWorkflowSpec(raw: unknown): raw is MultiRoleWorkflowSpec {
  return validateMultiRoleWorkflowSpec(raw).ok
}

/** Deterministic Kahn topological layering derived solely from `steps[].dependsOn[]`. */
export function computeWorkflowWaves(
  steps: readonly WorkflowStepSpec[],
): { readonly ok: boolean; readonly waves: readonly (readonly WorkflowStepSpec[])[]; readonly issues: readonly ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  if (!Array.isArray(steps) || steps.length === 0) {
    issues.push({ jsonPath: 'steps', message: 'steps must be a non-empty array', fixHint: 'Provide at least one step with dependsOn[].' })
    return { ok: false, waves: [], issues }
  }
  const validSteps: WorkflowStepSpec[] = []
  for (let idx = 0; idx < steps.length; idx += 1) {
    const rawStep: unknown = steps[idx]
    if (!isPlainRecord(rawStep)) {
      issues.push({ jsonPath: `steps[${idx}]`, message: 'step must be an object', fixHint: 'Provide a step declaration object with stepId and dependsOn[].' })
      continue
    }
    if (typeof rawStep.stepId !== 'string' || rawStep.stepId.trim() === '') {
      issues.push({ jsonPath: `steps[${idx}].stepId`, message: 'stepId must be a non-empty string', fixHint: 'Add a kebab-case stepId.' })
      continue
    }
    if (!Array.isArray(rawStep.dependsOn) || !rawStep.dependsOn.every((dep: unknown) => typeof dep === 'string')) {
      issues.push({ jsonPath: `steps[${idx}].dependsOn`, message: 'dependsOn must be an array of stepId strings', fixHint: 'Set dependsOn: [] for root steps.' })
      continue
    }
    if (isWorkflowStepRecord(rawStep)) validSteps.push(rawStep)
  }
  if (issues.length > 0) return { ok: false, waves: [], issues }
  const seenStepIds = new Set<string>()
  for (let idx = 0; idx < validSteps.length; idx += 1) {
    const stepId = validSteps[idx].stepId
    if (seenStepIds.has(stepId)) {
      issues.push({
        jsonPath: `steps[${idx}].stepId`,
        message: `duplicate stepId "${stepId}"`,
        fixHint: 'Make every stepId unique within a workflow.',
      })
    } else {
      seenStepIds.add(stepId)
    }
  }
  if (issues.length > 0) return { ok: false, waves: [], issues }
  const byId = new Map<string, WorkflowStepSpec>()
  const inDegree = new Map<string, number>()
  const dependents = new Map<string, string[]>()

  for (const step of validSteps) {
    byId.set(step.stepId, step)
    inDegree.set(step.stepId, 0)
    dependents.set(step.stepId, [])
  }
  for (const step of validSteps) {
    const seenDep = new Set<string>()
    for (const depId of step.dependsOn) {
      if (depId === step.stepId) {
        issues.push({
          jsonPath: `steps[${step.stepId}].dependsOn`,
          message: `cycle detected: step "${step.stepId}" depends on itself`,
          fixHint: `Remove "${step.stepId}" from its own dependsOn array.`,
        })
        continue
      }
      if (!byId.has(depId)) {
        issues.push({
          jsonPath: `steps[${step.stepId}].dependsOn`,
          message: `dangling dependsOn target "${depId}"`,
          allowed: [...byId.keys()].join(', '),
          fixHint: `Fix "${depId}" to an existing stepId or remove it from dependsOn.`,
        })
        continue
      }
      if (seenDep.has(depId)) continue
      seenDep.add(depId)
      inDegree.set(step.stepId, (inDegree.get(step.stepId) ?? 0) + 1)
      dependents.get(depId)?.push(step.stepId)
    }
  }
  if (issues.length > 0) return { ok: false, waves: [], issues }

  const waves: WorkflowStepSpec[][] = []
  let processed = 0
  const remaining = new Map(inDegree)

  while (processed < validSteps.length) {
    const ready: WorkflowStepSpec[] = []
    for (const step of validSteps) {
      if ((remaining.get(step.stepId) ?? -1) === 0) ready.push(step)
    }
    if (ready.length === 0) {
      const stuck = validSteps.filter((s) => (remaining.get(s.stepId) ?? 0) > 0).map((s) => s.stepId)
      issues.push({
        jsonPath: 'steps[].dependsOn',
        message: `cycle detected among steps: ${stuck.join(', ')}`,
        fixHint: 'Remove the circular dependency edge so steps form an acyclic DAG.',
      })
      return { ok: false, waves: [], issues }
    }
    waves.push(ready)
    for (const node of ready) {
      remaining.set(node.stepId, -1)
      processed += 1
      for (const nextId of dependents.get(node.stepId) ?? []) {
        remaining.set(nextId, (remaining.get(nextId) ?? 1) - 1)
      }
    }
  }
  return { ok: true, waves, issues: [] }
}

export function validateGateChecks(
  rawChecks: unknown,
  path: string,
  phase: 'entry' | 'exit',
  issues: ValidationIssue[],
): void {
  if (!Array.isArray(rawChecks) || rawChecks.length === 0) {
    issues.push({
      jsonPath: path,
      message: `${phase}Gate.checks must be a non-empty array`,
      fixHint: 'Declare at least one deterministic check inside checks[].',
    })
    return
  }
  const allowedActions = phase === 'entry' ? ENTRY_FAIL_SET : EXIT_FAIL_SET
  const allowedKinds = phase === 'entry' ? ENTRY_CHECK_KIND_SET : EXIT_CHECK_KIND_SET
  const allowedKindsList = phase === 'entry' ? ENTRY_GATE_CHECK_KINDS : EXIT_GATE_CHECK_KINDS
  const seenIds = new Set<string>()
  for (let i = 0; i < rawChecks.length; i += 1) {
    if (!(i in rawChecks)) {
      issues.push({ jsonPath: `${path}[${i}]`, message: 'gate check must be an object', fixHint: 'Provide a check object with id/kind/severity/lockLevel/onFail.' })
    }
  }
  rawChecks.forEach((raw, idx) => {
    const cp = `${path}[${idx}]`
    if (!isPlainRecord(raw)) {
      issues.push({ jsonPath: cp, message: 'gate check must be an object', fixHint: 'Provide a check object with id/kind/severity/lockLevel/onFail.' })
      return
    }
    const id = typeof raw.id === 'string' ? raw.id.trim() : ''
    if (!SAFE_ID_RE.test(id)) {
      issues.push({ jsonPath: `${cp}.id`, message: `invalid check id "${id}"`, fixHint: 'Use alphanumeric/._- id starting with letter or digit.' })
    } else if (seenIds.has(id)) {
      issues.push({ jsonPath: `${cp}.id`, message: `duplicate check id "${id}"`, fixHint: 'Give every check inside a gate a unique id.' })
    } else {
      seenIds.add(id)
    }
    if (typeof raw.labelZh !== 'string' || raw.labelZh.trim() === '') {
      issues.push({ jsonPath: `${cp}.labelZh`, message: 'labelZh must be a non-empty string', fixHint: 'Add a concise Chinese label for the gate check.' })
    }
    if (typeof raw.labelEn !== 'string' || raw.labelEn.trim() === '') {
      issues.push({ jsonPath: `${cp}.labelEn`, message: 'labelEn must be a non-empty string', fixHint: 'Add a concise English label for the gate check.' })
    }
    if (typeof raw.kind !== 'string' || !allowedKinds.has(raw.kind)) {
      issues.push({
        jsonPath: `${cp}.kind`,
        message: `unsupported ${phase}Gate check kind "${String(raw.kind)}"`,
        allowed: allowedKindsList.join(', '),
        fixHint: `Pick one ${phase}Gate check kind: ${allowedKindsList.join(', ')}.`,
      })
    }
    if (typeof raw.severity !== 'string' || !VALID_SEVERITIES.has(raw.severity)) {
      issues.push({ jsonPath: `${cp}.severity`, message: `invalid severity "${String(raw.severity)}"`, allowed: 'blocker, warn', fixHint: 'Set severity to "blocker" or "warn".' })
    }
    if (typeof raw.lockLevel !== 'string' || !VALID_LOCK_LEVELS.has(raw.lockLevel)) {
      issues.push({ jsonPath: `${cp}.lockLevel`, message: `invalid lockLevel "${String(raw.lockLevel)}"`, allowed: 'invariant, policy', fixHint: 'Use "invariant" for un-weakenable guardrails or "policy" for customizable rules.' })
    }
    if (typeof raw.onFail !== 'string' || !allowedActions.has(raw.onFail)) {
      issues.push({
        jsonPath: `${cp}.onFail`,
        message: `invalid ${phase}Gate onFail "${String(raw.onFail)}"`,
        allowed: [...allowedActions].join(', '),
        fixHint: `Use one of: ${[...allowedActions].join(', ')}.`,
      })
    }
    if (raw.kind === 'predicate') {
      if (!isPlainRecord(raw.params) || !validatePredicate(raw.params.when)) {
        issues.push({ jsonPath: `${cp}.params.when`, message: 'predicate check requires a valid params.when AST', fixHint: 'Provide params: { when: { op, metric, value } } using closed-set predicate nodes.' })
      }
    } else if (raw.kind === 'required-fields') {
      const paths = isPlainRecord(raw.params) ? raw.params.paths : undefined
      if (!Array.isArray(paths) || paths.length === 0 || !paths.every((p) => typeof p === 'string' && p.trim() !== '')) {
        issues.push({ jsonPath: `${cp}.params.paths`, message: 'required-fields check requires a non-empty params.paths string array', fixHint: 'Provide params: { paths: ["dealId", ...] }.' })
      }
      if (isPlainRecord(raw.params) && raw.params.analyzeRequired !== undefined && typeof raw.params.analyzeRequired !== 'boolean') {
        issues.push({ jsonPath: `${cp}.params.analyzeRequired`, message: 'analyzeRequired must be a boolean', fixHint: 'Set params.analyzeRequired: true.' })
      }
    }
  })
}

export function validateMultiRoleWorkflowSpec(
  raw: unknown,
): { readonly ok: boolean; readonly issues: readonly ValidationIssue[]; readonly waves: readonly (readonly WorkflowStepSpec[])[] } {
  const issues: ValidationIssue[] = []
  if (!isPlainRecord(raw)) {
    return {
      ok: false,
      waves: [],
      issues: [{ jsonPath: '$', message: 'workflow spec must be a JSON object', fixHint: 'Provide a valid v2 workflow.json object.' }],
    }
  }
  if (raw.schemaVersion !== WORKFLOW_V2_SCHEMA_VERSION) {
    issues.push({ jsonPath: 'schemaVersion', message: `schemaVersion must be "${WORKFLOW_V2_SCHEMA_VERSION}"`, allowed: WORKFLOW_V2_SCHEMA_VERSION, fixHint: 'Set "schemaVersion": "2.0.0".' })
  }
  if (typeof raw.id !== 'string' || !SAFE_ID_RE.test(raw.id.trim())) {
    issues.push({ jsonPath: 'id', message: `invalid workflow id "${String(raw.id)}"`, fixHint: 'Use a kebab-case id such as "wf-my-audit".' })
  }
  if (typeof raw.title !== 'string' || raw.title.trim() === '') {
    issues.push({ jsonPath: 'title', message: 'title must be a non-empty string', fixHint: 'Add a concise Chinese display title.' })
  }
  if (typeof raw.stage !== 'string' || !VALID_STAGES.has(raw.stage)) {
    issues.push({ jsonPath: 'stage', message: `invalid stage "${String(raw.stage)}"`, allowed: [...VALID_STAGES].join(', '), fixHint: 'Select one of S1–S5 stage ids.' })
  }
  if (typeof raw.executor !== 'string' || !VALID_EXECUTORS.has(raw.executor)) {
    issues.push({ jsonPath: 'executor', message: `invalid executor "${String(raw.executor)}"`, allowed: [...VALID_EXECUTORS].join(', '), fixHint: 'Use "dsh-workflow" for multi-role DAG workflows.' })
  }
  if (!Array.isArray(raw.applicableArchetypes) || raw.applicableArchetypes.length === 0) {
    issues.push({
      jsonPath: 'applicableArchetypes',
      message: 'applicableArchetypes must be a non-empty array of archetype ids',
      allowed: DEAL_ARCHETYPE_IDS.join(', '),
      fixHint: 'Declare at least one closed-set archetype id such as "trade-epc".',
    })
  } else {
    raw.applicableArchetypes.forEach((rawId, idx) => {
      const canonical = typeof rawId === 'string' ? (resolveArchetypeIdAlias(rawId) ?? rawId.trim()) : ''
      if (canonical === '' || !DEAL_ARCHETYPE_ID_SET.has(canonical)) {
        issues.push({
          jsonPath: `applicableArchetypes[${idx}]`,
          message: `invalid applicableArchetypes id "${String(rawId)}"`,
          allowed: DEAL_ARCHETYPE_IDS.join(', '),
          fixHint: 'Use a closed-set archetype id or a documented alias.',
        })
      }
    })
  }
  if (!isPlainRecord(raw.limits)) {
    issues.push({ jsonPath: 'limits', message: 'limits object is required', fixHint: 'Add limits: { maxTotalAgents, maxConcurrentAgents, maxRetriesPerStep }.' })
  } else {
    const mta = raw.limits.maxTotalAgents
    const mca = raw.limits.maxConcurrentAgents
    const mrs = raw.limits.maxRetriesPerStep
    if (typeof mta !== 'number' || !Number.isSafeInteger(mta) || mta < 1 || mta > MAX_WORKFLOW_AGENTS) {
      issues.push({ jsonPath: 'limits.maxTotalAgents', message: `maxTotalAgents must be 1..${MAX_WORKFLOW_AGENTS}`, fixHint: `Clamp maxTotalAgents to <= ${MAX_WORKFLOW_AGENTS}.` })
    }
    if (typeof mca !== 'number' || !Number.isSafeInteger(mca) || mca < 1 || mca > MAX_WORKFLOW_CONCURRENT) {
      issues.push({ jsonPath: 'limits.maxConcurrentAgents', message: `maxConcurrentAgents must be 1..${MAX_WORKFLOW_CONCURRENT}`, fixHint: `Clamp maxConcurrentAgents to <= ${MAX_WORKFLOW_CONCURRENT}.` })
    }
    if (typeof mrs !== 'number' || !Number.isSafeInteger(mrs) || mrs < 0 || mrs > MAX_WORKFLOW_RETRIES) {
      issues.push({ jsonPath: 'limits.maxRetriesPerStep', message: `maxRetriesPerStep must be 0..${MAX_WORKFLOW_RETRIES}`, fixHint: `Set maxRetriesPerStep to 0 or ${MAX_WORKFLOW_RETRIES}.` })
    }
  }
  if (!isPlainRecord(raw.inputContract) || !Array.isArray(raw.inputContract.requiredKeys)) {
    issues.push({ jsonPath: 'inputContract', message: 'inputContract.requiredKeys array is required', fixHint: 'Declare requiredKeys[] and qualityNotes.' })
  }
  if (!isPlainRecord(raw.outputContract) || !Array.isArray(raw.outputContract.requiredKeys)) {
    issues.push({ jsonPath: 'outputContract', message: 'outputContract.requiredKeys array is required', fixHint: 'Declare requiredKeys[] and qualityNotes.' })
  }
  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    issues.push({ jsonPath: 'steps', message: 'steps must be a non-empty array', fixHint: 'Add at least one step with entryGate and exitGate.' })
    return { ok: false, waves: [], issues }
  }

  const seenStepIds = new Set<string>()
  let llmStepCount = 0
  let derivedLlmActivations = 0
  const maxAgents = isPlainRecord(raw.limits) && typeof raw.limits.maxTotalAgents === 'number'
    ? raw.limits.maxTotalAgents
    : MAX_WORKFLOW_AGENTS
  const declaredMaxRetriesPerStep = isPlainRecord(raw.limits) && typeof raw.limits.maxRetriesPerStep === 'number'
    ? Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, Math.trunc(raw.limits.maxRetriesPerStep)))
    : MAX_WORKFLOW_RETRIES

  raw.steps.forEach((rawStep, idx) => {
    const sp = `steps[${idx}]`
    if (!isPlainRecord(rawStep)) {
      issues.push({ jsonPath: sp, message: 'step must be an object', fixHint: 'Provide a step declaration object.' })
      return
    }
    const stepId = typeof rawStep.stepId === 'string' ? rawStep.stepId.trim() : ''
    if (!SAFE_ID_RE.test(stepId)) {
      issues.push({ jsonPath: `${sp}.stepId`, message: `invalid stepId "${stepId}"`, fixHint: 'Use kebab-case stepId.' })
    } else if (seenStepIds.has(stepId)) {
      issues.push({ jsonPath: `${sp}.stepId`, message: `duplicate stepId "${stepId}"`, fixHint: 'Make every stepId unique within a workflow.' })
    } else {
      seenStepIds.add(stepId)
    }
    const roleId = typeof rawStep.roleId === 'string' ? rawStep.roleId.trim() : ''
    if (!SAFE_ID_RE.test(roleId)) {
      issues.push({ jsonPath: `${sp}.roleId`, message: `invalid roleId "${roleId}"`, fixHint: 'Use kebab-case roleId.' })
    }
    if (typeof rawStep.titleZh !== 'string' || rawStep.titleZh.trim() === '') {
      issues.push({ jsonPath: `${sp}.titleZh`, message: 'titleZh must be a non-empty string', fixHint: 'Add a concise Chinese step title.' })
    }
    if (typeof rawStep.titleEn !== 'string' || rawStep.titleEn.trim() === '') {
      issues.push({ jsonPath: `${sp}.titleEn`, message: 'titleEn must be a non-empty string', fixHint: 'Add a concise English step title.' })
    }
    if (typeof rawStep.mission !== 'string' || rawStep.mission.trim() === '') {
      issues.push({ jsonPath: `${sp}.mission`, message: 'mission must be a non-empty string', fixHint: 'Describe this step mission concisely.' })
    }
    const depsValid = Array.isArray(rawStep.dependsOn) && rawStep.dependsOn.every((d) => typeof d === 'string')
    if (!depsValid) {
      issues.push({ jsonPath: `${sp}.dependsOn`, message: 'dependsOn must be an array of stepId strings', fixHint: 'Set dependsOn: [] for root steps.' })
    }
    const depSet = new Set<string>(depsValid ? (rawStep.dependsOn as string[]) : [])
    if (rawStep.runWhen !== undefined && !validatePredicate(rawStep.runWhen)) {
      issues.push({ jsonPath: `${sp}.runWhen`, message: 'invalid runWhen predicate AST', fixHint: 'Use closed-set gt/gte/lt/lte/eq/and/or predicate.' })
    }
    if (!Array.isArray(rawStep.inputs)) {
      issues.push({ jsonPath: `${sp}.inputs`, message: 'inputs must be an array of bindings', fixHint: 'Bind each input from "$input" or a prior stepId.' })
    } else {
      rawStep.inputs.forEach((rawBinding, bIdx) => {
        const bp = `${sp}.inputs[${bIdx}]`
        if (!isPlainRecord(rawBinding)) {
          issues.push({ jsonPath: bp, message: 'input binding must be an object', fixHint: 'Provide { from, select, required }.' })
          return
        }
        const fromVal = typeof rawBinding.from === 'string' ? rawBinding.from.trim() : ''
        if (fromVal === '' || (fromVal !== '$input' && !depSet.has(fromVal))) {
          issues.push({
            jsonPath: `${bp}.from`,
            message: `input binding from "${fromVal}" must be "$input" or a stepId listed in dependsOn`,
            allowed: ['$input', ...depSet].join(', '),
            fixHint: `Use "$input" or add "${fromVal}" to dependsOn (note: use stepId, not roleId).`,
          })
        }
        if (!Array.isArray(rawBinding.select) || rawBinding.select.length === 0 || !rawBinding.select.every((s) => typeof s === 'string' && s.trim() !== '')) {
          issues.push({ jsonPath: `${bp}.select`, message: 'input binding select must be a non-empty string array', fixHint: 'List field paths to pass into this step.' })
        }
      })
    }
    if (rawStep.kind === 'llm-subagent') {
      llmStepCount += 1
      const declaredStepRetries = isPlainRecord(rawStep.exitGate) && typeof rawStep.exitGate.maxRetries === 'number'
        ? Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, Math.trunc(rawStep.exitGate.maxRetries)))
        : 0
      derivedLlmActivations += 1 + Math.min(declaredStepRetries, declaredMaxRetriesPerStep)
      const hasPromptRef = typeof rawStep.promptRef === 'string' && rawStep.promptRef.trim() !== ''
      const hasRoleRef = typeof rawStep.roleRef === 'string' && rawStep.roleRef.trim() !== ''
      if (!hasPromptRef && !hasRoleRef) {
        issues.push({ jsonPath: sp, message: 'llm-subagent requires promptRef or roleRef', fixHint: 'Point promptRef to roles/<role>.md or roleRef to _shared/roles/<role>.md.' })
      }
      if (hasPromptRef && (!isSafeRelativePath(rawStep.promptRef as string) || !(rawStep.promptRef as string).trim().endsWith('.md'))) {
        issues.push({ jsonPath: `${sp}.promptRef`, message: `unsafe promptRef "${String(rawStep.promptRef)}"`, fixHint: 'Use a relative .md path without ".." or leading slash.' })
      }
      if (hasRoleRef && (!isSafeRelativePath(rawStep.roleRef as string) || !(rawStep.roleRef as string).trim().startsWith('_shared/roles/') || !(rawStep.roleRef as string).trim().endsWith('.md'))) {
        issues.push({ jsonPath: `${sp}.roleRef`, message: `unsafe roleRef "${String(rawStep.roleRef)}"`, fixHint: 'Use a relative path like "_shared/roles/evidence-collector.md".' })
      }
      const schemaRes = assertDshSubsetObjectSchema(rawStep.outputSchema, `${sp}.outputSchema`)
      if (!schemaRes.ok) issues.push(...schemaRes.issues)
      if (rawStep.allowedTools !== undefined && !Array.isArray(rawStep.allowedTools)) {
        issues.push({ jsonPath: `${sp}.allowedTools`, message: 'allowedTools must be an array of strings', fixHint: 'Declare an array of read-only tool names.' })
      } else if (Array.isArray(rawStep.allowedTools)) {
        for (const t of rawStep.allowedTools) {
          if (typeof t !== 'string' || SUBAGENT_FORBIDDEN_SET.has(t) || !SUBAGENT_PERMITTED_SET.has(t)) {
            issues.push({
              jsonPath: `${sp}.allowedTools`,
              message: `disallowed subagent tool "${String(t)}"`,
              allowed: SUBAGENT_PERMITTED_TOOLS.join(', '),
              fixHint: `Remove "${String(t)}"; subagents may only use read-only permitted tools plus structured_output.`,
            })
          }
        }
      }
      if (rawStep.allowedEvidenceScopes !== undefined && !Array.isArray(rawStep.allowedEvidenceScopes)) {
        issues.push({ jsonPath: `${sp}.allowedEvidenceScopes`, message: 'allowedEvidenceScopes must be an array of relative directory prefixes', fixHint: 'Provide e.g. ["原始资料/", "报价/"].' })
      } else if (Array.isArray(rawStep.allowedEvidenceScopes)) {
        if (rawStep.allowedEvidenceScopes.length === 0) {
          issues.push({
            jsonPath: `${sp}.allowedEvidenceScopes`,
            message: 'allowedEvidenceScopes must be a non-empty array of relative directory prefixes',
            fixHint: 'List at least one relative prefix such as "原始资料/"; an empty allowlist is not treated as unrestricted.',
          })
        } else {
          for (const sc of rawStep.allowedEvidenceScopes) {
            if (typeof sc !== 'string' || !isSafeRelativePath(sc)) {
              issues.push({ jsonPath: `${sp}.allowedEvidenceScopes`, message: `unsafe evidence scope "${String(sc)}"`, fixHint: 'Use workspace-relative directory prefixes like "原始资料/".' })
            }
          }
        }
      }
    } else if (rawStep.kind === 'host-deterministic') {
      if (typeof rawStep.hostOperator !== 'string' || !HOST_OPERATOR_SET.has(rawStep.hostOperator)) {
        issues.push({
          jsonPath: `${sp}.hostOperator`,
          message: `unsupported hostOperator "${String(rawStep.hostOperator)}"`,
          allowed: HOST_OPERATORS.join(', '),
          fixHint: `Pick one closed-set operator: ${HOST_OPERATORS.join(', ')}.`,
        })
      }
      for (const forbiddenHostField of ['promptRef', 'roleRef', 'allowedTools', 'allowedEvidenceScopes'] as const) {
        if (rawStep[forbiddenHostField] !== undefined) {
          issues.push({
            jsonPath: `${sp}.${forbiddenHostField}`,
            message: `host-deterministic step must not declare "${forbiddenHostField}"`,
            fixHint: `Remove "${forbiddenHostField}" from host-deterministic step "${stepId}".`,
          })
        }
      }
    } else {
      issues.push({ jsonPath: `${sp}.kind`, message: `invalid step kind "${String(rawStep.kind)}"`, allowed: 'llm-subagent, host-deterministic', fixHint: 'Set kind to "llm-subagent" or "host-deterministic".' })
    }

    if (!isPlainRecord(rawStep.entryGate)) {
      issues.push({ jsonPath: `${sp}.entryGate`, message: 'entryGate object is required', fixHint: 'Add entryGate with description and checks[].' })
    } else {
      validateGateChecks(rawStep.entryGate.checks, `${sp}.entryGate.checks`, 'entry', issues)
    }
    if (!isPlainRecord(rawStep.exitGate)) {
      issues.push({ jsonPath: `${sp}.exitGate`, message: 'exitGate object is required', fixHint: 'Add exitGate with description and checks[].' })
    } else {
      if (rawStep.exitGate.maxRetries !== undefined) {
        const mr = rawStep.exitGate.maxRetries
        if (typeof mr !== 'number' || !Number.isSafeInteger(mr) || mr < 0 || mr > MAX_WORKFLOW_RETRIES) {
          issues.push({
            jsonPath: `${sp}.exitGate.maxRetries`,
            message: `maxRetries must be 0..${MAX_WORKFLOW_RETRIES}`,
            fixHint: `Lower maxRetries to at most ${MAX_WORKFLOW_RETRIES}.`,
          })
        }
      }
      validateGateChecks(rawStep.exitGate.checks, `${sp}.exitGate.checks`, 'exit', issues)
    }
  })

  if (derivedLlmActivations > maxAgents) {
    issues.push({
      jsonPath: 'steps',
      message: `derived llm-subagent activations (${derivedLlmActivations}, including retries; ${llmStepCount} steps) exceed limits.maxTotalAgents (${maxAgents})`,
      fixHint: `Reduce llm-subagent steps/retries or raise limits.maxTotalAgents (cap ${MAX_WORKFLOW_AGENTS}).`,
    })
  }

  const waveCheck = computeWorkflowWaves(raw.steps as readonly WorkflowStepSpec[])
  if (!waveCheck.ok) {
    const seenIssueKeys = new Set(issues.map((issue) => `${issue.jsonPath}\u0000${issue.message}`))
    for (const issue of waveCheck.issues) {
      const key = `${issue.jsonPath}\u0000${issue.message}`
      if (seenIssueKeys.has(key)) continue
      seenIssueKeys.add(key)
      issues.push(issue)
    }
  }
  return { ok: issues.length === 0, issues, waves: waveCheck.waves }
}

/**
 * Runtime applicableArchetypes check. Missing or blank deal archetypeId is a
 * mismatch: a restricted workflow must not run until the deal names a type.
 */
export function workflowDealArchetypeMismatch(
  workflow: Pick<MultiRoleWorkflowSpec, 'id' | 'applicableArchetypes'>,
  dealInput: unknown,
): string | undefined {
  const allowed = Array.isArray(workflow.applicableArchetypes) ? workflow.applicableArchetypes : []
  const canonicalAllowed = allowed
    .map((id) => (typeof id === 'string' ? (resolveArchetypeIdAlias(id) ?? id.trim()) : ''))
    .filter((id) => id !== '')
  if (canonicalAllowed.length === 0) {
    return `工作流 ${workflow.id} 未声明适用单型`
  }
  if (!isPlainRecord(dealInput) || typeof dealInput.archetypeId !== 'string' || dealInput.archetypeId.trim() === '') {
    return `工作流 ${workflow.id} 仅适用于 ${canonicalAllowed.join('、')}，当前单据缺少 archetypeId`
  }
  const dealArch = resolveArchetypeIdAlias(dealInput.archetypeId) ?? dealInput.archetypeId.trim()
  if (!canonicalAllowed.includes(dealArch)) {
    return `工作流 ${workflow.id} 仅适用于 ${canonicalAllowed.join('、')}，当前单据是 ${dealArch}`
  }
  return undefined
}
