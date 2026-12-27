/**
 * Zero-dependency, browser-safe v2 Multi-Role Workflow contract, DSH 0.3.0-rc.4
 * JSON Schema subset validator, Kahn DAG wave planner, Entry/Exit Gate state
 * machine, Layer 1 monotonic override merger, 4 closed-set host deterministic
 * operators, and zero-LLM dry-run simulator.
 *
 * Strictly zero `node:*` imports, zero external packages, zero explicit `any`,
 * zero `JSON.stringify` semantic equality, zero nullable money coercion.
 */
import {
  DEAL_ARCHETYPE_IDS,
  evaluateDealEconomics,
  evaluatePredicate,
  isDealAnalyzeInput,
  type ClausePredicate,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealCustomKernelFn,
  type DealEvaluationResult,
  type DealUnknown,
  type DealVerdict,
} from './deal-economics-core.ts'
import { ANALYZE_PAYLOAD_SCHEMAS } from './analyze-payload-schemas.ts'
import {
  ENTRY_FAIL_ACTIONS,
  ENTRY_GATE_CHECK_KINDS,
  EXIT_FAIL_ACTIONS,
  EXIT_GATE_CHECK_KINDS,
  GATE_CHECK_KINDS,
  HOST_OPERATORS,
  buildWorkflowOverrideJson,
  type CheckOverrideEntry,
  type EntryGateFailAction,
  type ExitGateFailAction,
  type GateCheckKind,
  type HostOperatorId,
  type HumanApprovalGateSpec,
  type MultiRoleWorkflowLimits,
  type MultiRoleWorkflowSpec,
  type StepOverrideEntry,
  type WorkflowGateCheckSpec,
  type WorkflowGateSpec,
  type WorkflowOverrideEntry,
  type WorkflowStepInputBinding,
  type WorkflowStepSpec,
  type WorkflowStepSummaryProjection,
  type WorkflowSummaryProjection,
} from './workflow-contract.ts'
export {
  ENTRY_FAIL_ACTIONS,
  ENTRY_GATE_CHECK_KINDS,
  EXIT_FAIL_ACTIONS,
  EXIT_GATE_CHECK_KINDS,
  GATE_CHECK_KINDS,
  HOST_OPERATORS,
  buildWorkflowOverrideJson,
  type CheckOverrideEntry,
  type EntryGateFailAction,
  type ExitGateFailAction,
  type GateCheckKind,
  type HostOperatorId,
  type HumanApprovalGateSpec,
  type MultiRoleWorkflowLimits,
  type MultiRoleWorkflowSpec,
  type StepOverrideEntry,
  type WorkflowGateCheckSpec,
  type WorkflowGateSpec,
  type WorkflowOverrideEntry,
  type WorkflowStepInputBinding,
  type WorkflowStepSpec,
  type WorkflowStepSummaryProjection,
  type WorkflowSummaryProjection,
}
import {
  assertValidEvaluationResult,
  evaluateDealWithBlueprint,
  isPlainRecord,
  resolveArchetypeIdAlias,
  runMoqStressSweep,
  sanitizeShortLabel,
  validatePredicate,
  type DealArchetypeBlueprintRecord,
  type MoqStressScenario,
} from './declarative-eval.ts'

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
export const SUBAGENT_FORBIDDEN_TOOLS: readonly string[] = Object.freeze([
  'schedule_create',
  'schedule_edit',
  'deals_snapshot',
  'ask_user_question',
  'deals_audit_workflow',
])
const SUBAGENT_PERMITTED_SET: ReadonlySet<string> = new Set(SUBAGENT_PERMITTED_TOOLS)
const SUBAGENT_FORBIDDEN_SET: ReadonlySet<string> = new Set(SUBAGENT_FORBIDDEN_TOOLS)

const HOST_OPERATOR_SET: ReadonlySet<string> = new Set(HOST_OPERATORS)

const ENTRY_CHECK_KIND_SET: ReadonlySet<string> = new Set(ENTRY_GATE_CHECK_KINDS)
const EXIT_CHECK_KIND_SET: ReadonlySet<string> = new Set(EXIT_GATE_CHECK_KINDS)

const ENTRY_FAIL_SET: ReadonlySet<string> = new Set(ENTRY_FAIL_ACTIONS)

const EXIT_FAIL_SET: ReadonlySet<string> = new Set(EXIT_FAIL_ACTIONS)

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
const RETRYABLE_EXIT_KINDS: ReadonlySet<GateCheckKind> = new Set([
  'output-schema',
  'evidence-verified',
  'no-mental-math',
])

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
const DSH_SCHEMA_CONSTRAINTS = new Set(['type', 'oneOf', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const'])
const DSH_SCHEMA_ANNOTATIONS = new Set(['description', 'title', 'default', 'examples'])
const DSH_SCHEMA_TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'])
const DSH_ONE_OF_SIBLINGS = ['properties', 'required', 'additionalProperties', 'items', 'enum', 'const'] as const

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

const EXIT_STRICTNESS_RANK: Readonly<Record<ExitGateFailAction, number>> = Object.freeze({
  retry: 1,
  'downgrade-unverified': 2,
  'escalate-boss': 3,
  block: 4,
})

const ENTRY_STRICTNESS_RANK: Readonly<Record<EntryGateFailAction, number>> = Object.freeze({
  degrade: 1,
  clarify: 2,
  block: 3,
})

export interface ValidationIssue {
  readonly jsonPath: string
  readonly message: string
  readonly allowed?: string
  readonly fixHint: string
}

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

export interface HostOperatorResult {
  readonly verdict: DealVerdict
  readonly escalated: boolean
  readonly evaluation?: DealEvaluationResult
  readonly reconciledDealInput?: DealAnalyzeInput
  readonly moqScenarios?: readonly MoqStressScenario[]
  readonly flippedLocks?: readonly string[]
  readonly injectedUnknowns: readonly DealUnknown[]
  readonly notes: readonly string[]
}

export interface DryRunStepPlan {
  readonly stepId: string
  readonly roleId: string
  readonly titleZh: string
  readonly kind: 'llm-subagent' | 'host-deterministic'
  readonly wave: number
  readonly willRun: boolean
  readonly skipReason?: string
  readonly entryAction: 'pass' | EntryGateFailAction
  readonly entryReceipt: GateReceipt
  readonly exitCheckCount: number
  readonly hostOperator?: HostOperatorId
}

export interface DryRunResult {
  readonly workflowId: string
  readonly title: string
  readonly valid: boolean
  readonly issues: readonly ValidationIssue[]
  readonly waves: readonly (readonly DryRunStepPlan[])[]
  readonly estimatedLlmCalls: number
  readonly humanApprovalBeforeStart: boolean
  readonly predictedAction: 'ready' | 'clarify' | 'block' | 'degrade' | 'approval-required'
  readonly clarifyQuestions: readonly ClarifyQuestionSpec[]
}

function isSafeRelativePath(raw: string): boolean {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed === '.' || trimmed === './' || trimmed.startsWith('/') || trimmed.startsWith('\\') || /^[A-Za-z]:/.test(trimmed)) return false
  if (trimmed.includes('\u0000')) return false
  const segs = trimmed.replace(/\\/g, '/').split('/').filter((s) => s !== '' && s !== '.')
  if (segs.length === 0) return false
  return !trimmed.replace(/\\/g, '/').split('/').some((seg) => seg === '..')
}

const DEAL_ARCHETYPE_ID_SET: ReadonlySet<string> = new Set(DEAL_ARCHETYPE_IDS)

/** Lossless JSON value check matching DSH's isJsonValue (no undefined/NaN/-0/Date/sparse arrays). */
function isLosslessJsonValue(value: unknown, seen: Set<object> = new Set()): boolean {
  if (value === null) return true
  const kind = typeof value
  if (kind === 'string' || kind === 'boolean') return true
  if (kind === 'number') return Number.isFinite(value) && !Object.is(value, -0)
  if (kind !== 'object') return false
  const obj = value as object
  if (seen.has(obj)) return false
  seen.add(obj)
  try {
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i += 1) {
        if (!(i in obj) || !isLosslessJsonValue((obj as unknown[])[i], seen)) return false
      }
      return true
    }
    const proto: unknown = Object.getPrototypeOf(obj)
    if (proto !== Object.prototype && proto !== null) return false
    for (const [, v] of Object.entries(obj)) {
      if (v === undefined || !isLosslessJsonValue(v, seen)) return false
    }
    return true
  } finally {
    seen.delete(obj)
  }
}

function scalarMatchesDshType(type: string, value: unknown): boolean {
  switch (type) {
    case 'string': return typeof value === 'string'
    case 'number': return typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0)
    case 'integer': return typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0) && Number.isInteger(value)
    case 'boolean': return typeof value === 'boolean'
    case 'null': return value === null
    default: return false
  }
}

function checkDshSchemaNode(
  node: unknown,
  path: string,
  issues: ValidationIssue[],
  seen: Set<object>,
  depth = 0,
): void {
  if (depth > 8) {
    issues.push({
      jsonPath: path,
      message: 'schema nesting exceeds depth 8',
      fixHint: 'Flatten nested objects to keep DSH outputSchema shallow.',
    })
    return
  }
  if (!isPlainRecord(node)) {
    issues.push({
      jsonPath: path,
      message: 'schema node must be a plain object',
      fixHint: 'Provide a JSON Schema object such as { "type": "object", "properties": {} }.',
    })
    return
  }
  if (seen.has(node)) {
    issues.push({
      jsonPath: path,
      message: 'schema is circular',
      fixHint: 'Inline acyclic object definitions without circular references.',
    })
    return
  }
  seen.add(node)
  try {
    for (const key of Object.keys(node)) {
      if (DSH_SCHEMA_CONSTRAINTS.has(key) || DSH_SCHEMA_ANNOTATIONS.has(key)) continue
      issues.push({
        jsonPath: `${path}.${key}`,
        message: `unsupported DSH JSON Schema keyword "${key}"`,
        allowed: 'type, oneOf, properties, required, additionalProperties, items, enum, const, description, title, default, examples',
        fixHint: `Remove "${key}" from outputSchema; DSH 0.3.0-rc.4 rejects keywords outside its strict subset (e.g. minLength/minimum/pattern/anyOf/$ref).`,
      })
    }
    for (const key of DSH_SCHEMA_ANNOTATIONS) {
      if (!Object.hasOwn(node, key)) continue
      if ((key === 'description' || key === 'title') && typeof node[key] !== 'string') {
        issues.push({
          jsonPath: `${path}.${key}`,
          message: `${key} must be a string`,
          fixHint: `Set ${key} to a plain string.`,
        })
        continue
      }
      if (!isLosslessJsonValue(node[key])) {
        issues.push({
          jsonPath: `${path}.${key}`,
          message: `${key} annotation must be lossless JSON data`,
          fixHint: 'Use lossless JSON data (no NaN, -0, undefined, Date or sparse arrays).',
        })
      }
    }
    const hasType = Object.hasOwn(node, 'type')
    const hasOneOf = Object.hasOwn(node, 'oneOf')
    if (hasType && hasOneOf) {
      issues.push({
        jsonPath: path,
        message: 'schema node cannot declare both type and oneOf',
        fixHint: 'Use either "type" or "oneOf", never both on the same node.',
      })
      return
    }
    if (hasOneOf) {
      for (const sib of DSH_ONE_OF_SIBLINGS) {
        if (Object.hasOwn(node, sib)) {
          issues.push({
            jsonPath: `${path}.${sib}`,
            message: `keyword "${sib}" is not allowed beside oneOf`,
            fixHint: `Move "${sib}" inside each branch of oneOf.`,
          })
        }
      }
      if (!Array.isArray(node.oneOf) || node.oneOf.length < 2) {
        issues.push({
          jsonPath: `${path}.oneOf`,
          message: 'oneOf must be an array of at least 2 schemas',
          fixHint: 'Provide at least two schema branches in oneOf.',
        })
      } else {
        node.oneOf.forEach((branch, idx) => checkDshSchemaNode(branch, `${path}.oneOf[${idx}]`, issues, seen, depth + 1))
      }
      return
    }
    if (!hasType) {
      for (const sib of DSH_ONE_OF_SIBLINGS) {
        if (Object.hasOwn(node, sib)) {
          issues.push({
            jsonPath: `${path}.${sib}`,
            message: `keyword "${sib}" requires "type" or "oneOf"`,
            fixHint: `Add "type" (e.g. "object" or "array") beside "${sib}".`,
          })
        }
      }
      return
    }
    const t = node.type
    if (typeof t !== 'string' || !DSH_SCHEMA_TYPES.has(t)) {
      issues.push({
        jsonPath: `${path}.type`,
        message: `invalid schema type "${String(t)}"`,
        allowed: [...DSH_SCHEMA_TYPES].join(', '),
        fixHint: 'Use a single scalar type string (no type arrays).',
      })
      return
    }
    const allowedFor: Readonly<Record<string, readonly string[]>> = {
      properties: ['object'],
      required: ['object'],
      additionalProperties: ['object'],
      items: ['array'],
      enum: ['string', 'number', 'integer', 'boolean', 'null'],
      const: ['string', 'number', 'integer', 'boolean', 'null'],
    }
    for (const [key, types] of Object.entries(allowedFor)) {
      if (Object.hasOwn(node, key) && !types.includes(t)) {
        issues.push({
          jsonPath: `${path}.${key}`,
          message: `${key} is not supported on type "${t}"`,
          fixHint: `Move "${key}" onto a schema of type ${types.join('/')}.`,
        })
      }
    }
    if (t === 'object') {
      if (Object.hasOwn(node, 'additionalProperties') && typeof node.additionalProperties !== 'boolean') {
        issues.push({
          jsonPath: `${path}.additionalProperties`,
          message: 'additionalProperties must be boolean',
          fixHint: 'Set additionalProperties to false or true.',
        })
      }
      const props = Object.hasOwn(node, 'properties') ? node.properties : undefined
      if (props !== undefined) {
        if (!isPlainRecord(props)) {
          issues.push({
            jsonPath: `${path}.properties`,
            message: 'properties must be an object of schemas',
            fixHint: 'Map each property name to a schema object.',
          })
        } else {
          for (const [k, v] of Object.entries(props)) {
            checkDshSchemaNode(v, `${path}.properties.${k}`, issues, seen, depth + 1)
          }
        }
      }
      if (Object.hasOwn(node, 'required')) {
        if (!Array.isArray(node.required) || !node.required.every((r) => typeof r === 'string')) {
          issues.push({
            jsonPath: `${path}.required`,
            message: 'required must be an array of strings',
            fixHint: 'Provide property names as strings inside required[].',
          })
        } else {
          const propRecord = isPlainRecord(props) ? props : undefined
          for (const reqKey of node.required) {
            if (!propRecord || !Object.hasOwn(propRecord, reqKey)) {
              issues.push({
                jsonPath: `${path}.required`,
                message: `required names "${reqKey}" which is missing from properties`,
                fixHint: `Declare "${reqKey}" in properties or remove it from required.`,
              })
            }
          }
        }
      }
    } else if (t === 'array') {
      if (Object.hasOwn(node, 'items')) {
        checkDshSchemaNode(node.items, `${path}.items`, issues, seen, depth + 1)
      }
    } else {
      const enumValue = node.enum
      const enumValid = Array.isArray(enumValue) && enumValue.length > 0
        && enumValue.every((entry) => scalarMatchesDshType(t, entry))
      if (Object.hasOwn(node, 'enum') && !enumValid) {
        issues.push({
          jsonPath: `${path}.enum`,
          message: `enum must be a non-empty array of ${t} values`,
          fixHint: `Use a non-empty enum of ${t} literals matching the declared type.`,
        })
      }
      if (Object.hasOwn(node, 'const')) {
        if (!scalarMatchesDshType(t, node.const)) {
          issues.push({
            jsonPath: `${path}.const`,
            message: `const must be a ${t} value`,
            fixHint: `Use a ${t} literal for const.`,
          })
        } else if (enumValid && !(enumValue as unknown[]).includes(node.const)) {
          issues.push({
            jsonPath: `${path}.const`,
            message: 'const must be one of enum values when both are declared',
            fixHint: 'Add the const value to enum or remove one of them.',
          })
        }
      }
    }
  } finally {
    seen.delete(node)
  }
}

/**
 * Browser-safe validator mirroring `@deepseek-ai/dsh-tools` `assertObjectJsonSchema`.
 */
export function assertDshSubsetObjectSchema(
  schema: unknown,
  rootPath = 'outputSchema',
): { readonly ok: boolean; readonly issues: readonly ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  checkDshSchemaNode(schema, rootPath, issues, new Set())
  if (issues.length === 0 && (!isPlainRecord(schema) || schema.type !== 'object')) {
    issues.push({
      jsonPath: `${rootPath}.type`,
      message: 'root outputSchema must have type "object"',
      allowed: 'object',
      fixHint: 'Wrap the output schema in { "type": "object", "properties": { ... } }.',
    })
  }
  return { ok: issues.length === 0, issues }
}

/**
 * Lightweight browser-safe validator against a DSH-subset JSON Schema node.
 */
export function validateDshSubsetValue(
  schema: Readonly<Record<string, unknown>>,
  value: unknown,
  path = 'value',
): string[] {
  const errs: string[] = []
  if (Array.isArray(schema.oneOf)) {
    let matches = 0
    for (const branch of schema.oneOf) {
      if (isPlainRecord(branch) && validateDshSubsetValue(branch, value, path).length === 0) matches += 1
    }
    if (matches !== 1) errs.push(`${path} must match exactly one oneOf branch (matched ${matches})`)
    return errs
  }
  const t = schema.type
  if (t === undefined) return errs
  if (t === 'object') {
    if (!isPlainRecord(value)) return [`${path} must be an object`]
    const props = isPlainRecord(schema.properties) ? schema.properties : null
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (typeof reqKey === 'string' && (!Object.hasOwn(value, reqKey) || value[reqKey] === undefined)) {
          errs.push(`missing required property "${path}.${reqKey}"`)
        }
      }
    }
    if (props) {
      for (const [k, childSchema] of Object.entries(props)) {
        if (Object.hasOwn(value, k) && value[k] !== undefined && isPlainRecord(childSchema)) {
          errs.push(...validateDshSubsetValue(childSchema, value[k], `${path}.${k}`))
        }
      }
    }
    if (schema.additionalProperties === false) {
      for (const k of Object.keys(value)) {
        if (!props || !Object.hasOwn(props, k)) {
          errs.push(`unexpected property "${path}.${k}" (additionalProperties: false)`)
        }
      }
    }
    return errs
  }
  if (t === 'array') {
    if (!Array.isArray(value)) return [`${path} must be an array`]
    if (isPlainRecord(schema.items)) {
      for (let i = 0; i < value.length; i += 1) {
        errs.push(...validateDshSubsetValue(schema.items, value[i], `${path}[${i}]`))
      }
    }
    return errs
  }
  if (t === 'string' && typeof value !== 'string') errs.push(`${path} must be a string`)
  else if (t === 'boolean' && typeof value !== 'boolean') errs.push(`${path} must be a boolean`)
  else if (t === 'null' && value !== null) errs.push(`${path} must be null`)
  else if (t === 'number' && (typeof value !== 'number' || !Number.isFinite(value) || Object.is(value, -0))) errs.push(`${path} must be a finite number`)
  else if (t === 'integer' && (typeof value !== 'number' || !Number.isFinite(value) || Object.is(value, -0) || !Number.isInteger(value))) errs.push(`${path} must be an integer`)
  if (errs.length === 0 && Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    errs.push(`${path} must be one of enum values`)
  }
  if (errs.length === 0 && Object.hasOwn(schema, 'const') && value !== schema.const) {
    errs.push(`${path} must equal const value`)
  }
  return errs
}

/**
 * Deterministic Kahn topological layering derived solely from `steps[].dependsOn[]`.
 */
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

function validateGateChecks(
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

const ANALYZE_ARCHETYPE_PAYLOAD_KEY: Readonly<Record<string, string>> = {
  'fixed-delivery': 'fixedDelivery',
  'trade-epc': 'tradeEpc',
  'recurring-saas': 'recurringSaas',
  'time-material': 'timeMaterial',
  'milestone-mfg': 'milestoneMfg',
  'composite': 'composite',
  'general-fallback': 'generalFallback',
}

const OPTIONAL_THRESHOLD_DEFAULTS: Readonly<Record<string, number>> = {
  floorMarginBps: 0,
  targetMarginBps: 0,
  maxStandardWarrantyYears: 0,
  minAdvanceRatioBps: 0,
  fundingDaysAlert: 0,
  floorNetMarginBps: 0,
  targetNetMarginBps: 0,
  peakCashCapCents: 0,
  logisticsVatRateBps: 0,
  retentionExtraDays: 0,
  maxPaybackMonthsTenths: 120,
  targetPaybackMonthsTenths: 120,
}

const FIXED_DELIVERY_THRESHOLD_KEYS = ['floorMarginBps', 'targetMarginBps', 'maxStandardWarrantyYears', 'minAdvanceRatioBps', 'fundingDaysAlert'] as const
const TRADE_EPC_THRESHOLD_KEYS = ['floorNetMarginBps', 'targetNetMarginBps', 'peakCashCapCents', 'logisticsVatRateBps', 'retentionExtraDays'] as const
const SAAS_THRESHOLD_KEYS = ['maxPaybackMonthsTenths', 'targetPaybackMonthsTenths', 'floorMarginBps', 'targetMarginBps'] as const
const MARGIN_THRESHOLD_KEYS = ['floorMarginBps', 'targetMarginBps'] as const

/** Layer 0 company-threshold defaults. Sample deals carry these values; they are not caller overrides. */
const LAYER0_THRESHOLD_DEFAULTS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  'fixed-delivery': {
    floorMarginBps: 1200,
    targetMarginBps: 1800,
    maxStandardWarrantyYears: 2,
    minAdvanceRatioBps: 3000,
    fundingDaysAlert: 120,
  },
  'trade-epc': {
    floorNetMarginBps: 600,
    targetNetMarginBps: 1200,
    peakCashCapCents: 500_000_000,
    logisticsVatRateBps: 600,
    retentionExtraDays: 60,
  },
  'recurring-saas': {
    maxPaybackMonthsTenths: 120,
    targetPaybackMonthsTenths: 80,
    floorMarginBps: 2500,
    targetMarginBps: 4500,
  },
  'time-material': {
    floorMarginBps: 2000,
    targetMarginBps: 3000,
  },
  'milestone-mfg': {
    floorMarginBps: 1500,
    targetMarginBps: 2400,
  },
  composite: {
    floorMarginBps: 1200,
    targetMarginBps: 1800,
  },
  'general-fallback': {
    floorMarginBps: 1500,
    targetMarginBps: 2500,
  },
}

function clonePlainValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => clonePlainValue(item))
  if (!isPlainRecord(value)) return value
  const out: Record<string, unknown> = Object.create(null)
  for (const [key, child] of Object.entries(value)) out[key] = clonePlainValue(child)
  return out
}

/**
 * Collect caller overrides: a present key counts only when its value differs from
 * the Layer 0 default. Hydrated sample defaults must not bypass Layer 1.
 */
function collectOverrideKeysFromObject(
  obj: unknown,
  fields: readonly string[],
  layer0: Readonly<Record<string, number>> | undefined,
): Set<string> {
  const keys = new Set<string>()
  if (!isPlainRecord(obj)) return keys
  for (const field of fields) {
    if (!Object.hasOwn(obj, field) || obj[field] === undefined) continue
    if (layer0 !== undefined && Object.hasOwn(layer0, field) && obj[field] === layer0[field]) continue
    keys.add(field)
  }
  return keys
}

function fillMissingThresholds(target: Record<string, unknown>, keys: readonly string[]): void {
  for (const key of keys) {
    if (target[key] === undefined || target[key] === null) {
      target[key] = OPTIONAL_THRESHOLD_DEFAULTS[key] ?? 0
    }
  }
}

function fillPayloadThresholds(archetypeId: string, payload: unknown): void {
  if (!isPlainRecord(payload)) return
  if (archetypeId === 'fixed-delivery') {
    if (isPlainRecord(payload.rules)) fillMissingThresholds(payload.rules, FIXED_DELIVERY_THRESHOLD_KEYS)
    return
  }
  if (archetypeId === 'trade-epc') {
    fillMissingThresholds(payload, TRADE_EPC_THRESHOLD_KEYS)
    return
  }
  if (archetypeId === 'recurring-saas') {
    fillMissingThresholds(payload, SAAS_THRESHOLD_KEYS)
    return
  }
  if (archetypeId === 'time-material' || archetypeId === 'milestone-mfg' || archetypeId === 'general-fallback') {
    fillMissingThresholds(payload, MARGIN_THRESHOLD_KEYS)
  }
}

/**
 * Collect caller threshold overrides from a deal payload.
 * Present Layer 0 defaults are treated as undeclared so Layer 1 overlays still apply;
 * values that differ from Layer 0 win key-by-key, matching deals_analyze_deal explicit overrides.
 */
export function collectExplicitThresholdKeysFromDeal(dealInput: unknown): Set<string> {
  const keys = new Set<string>()
  if (!isPlainRecord(dealInput)) return keys
  const merge = (next: ReadonlySet<string>) => { for (const key of next) keys.add(key) }
  const fd = isPlainRecord(dealInput.fixedDelivery) ? dealInput.fixedDelivery : undefined
  merge(collectOverrideKeysFromObject(fd?.rules, FIXED_DELIVERY_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['fixed-delivery']))
  merge(collectOverrideKeysFromObject(dealInput.tradeEpc, TRADE_EPC_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['trade-epc']))
  merge(collectOverrideKeysFromObject(dealInput.recurringSaas, SAAS_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['recurring-saas']))
  merge(collectOverrideKeysFromObject(dealInput.timeMaterial, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['time-material']))
  merge(collectOverrideKeysFromObject(dealInput.milestoneMfg, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['milestone-mfg']))
  merge(collectOverrideKeysFromObject(dealInput.composite, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS.composite))
  merge(collectOverrideKeysFromObject(dealInput.generalFallback, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['general-fallback']))
  return keys
}

export function collectExplicitCompositeSubKeysFromDeal(dealInput: unknown): Map<number, Set<string>> {
  const out = new Map<number, Set<string>>()
  if (!isPlainRecord(dealInput) || !isPlainRecord(dealInput.composite) || !Array.isArray(dealInput.composite.subPackages)) {
    return out
  }
  dealInput.composite.subPackages.forEach((rawSp, idx) => {
    if (!isPlainRecord(rawSp)) return
    const keys = new Set<string>()
    const merge = (next: ReadonlySet<string>) => { for (const key of next) keys.add(key) }
    const fd = isPlainRecord(rawSp.fixedDelivery) ? rawSp.fixedDelivery : undefined
    merge(collectOverrideKeysFromObject(fd?.rules, FIXED_DELIVERY_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['fixed-delivery']))
    merge(collectOverrideKeysFromObject(rawSp.tradeEpc, TRADE_EPC_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['trade-epc']))
    merge(collectOverrideKeysFromObject(rawSp.recurringSaas, SAAS_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['recurring-saas']))
    merge(collectOverrideKeysFromObject(rawSp.timeMaterial, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['time-material']))
    merge(collectOverrideKeysFromObject(rawSp.milestoneMfg, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['milestone-mfg']))
    merge(collectOverrideKeysFromObject(rawSp.generalFallback, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['general-fallback']))
    if (keys.size > 0) out.set(idx, keys)
  })
  return out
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

function hydrateDealInputForKernelProbe(dealInput: unknown): unknown {
  if (!isPlainRecord(dealInput)) return dealInput
  const probe = clonePlainValue(dealInput) as Record<string, unknown>
  if (typeof probe.archetypeId === 'string') {
    probe.archetypeId = resolveArchetypeIdAlias(probe.archetypeId) ?? probe.archetypeId
  }
  if (typeof probe.title !== 'string' || probe.title.trim() === '') {
    probe.title = typeof probe.dealId === 'string' && probe.dealId.trim() !== '' ? probe.dealId : '未命名单据'
  }
  if (typeof probe.customer !== 'string') probe.customer = ''
  if (typeof probe.asOf !== 'string' || probe.asOf.trim() === '') probe.asOf = '1970-01-01'
  if (!Array.isArray(probe.unknowns)) probe.unknowns = []
  if (!Array.isArray(probe.evidence)) probe.evidence = []
  const archetypeId = typeof probe.archetypeId === 'string' ? probe.archetypeId : ''
  if (archetypeId === 'composite' && isPlainRecord(probe.composite)) {
    fillMissingThresholds(probe.composite, MARGIN_THRESHOLD_KEYS)
    const subs = Array.isArray(probe.composite.subPackages) ? probe.composite.subPackages : []
    for (const rawSp of subs) {
      if (!isPlainRecord(rawSp) || typeof rawSp.archetypeId !== 'string') continue
      const subId = resolveArchetypeIdAlias(rawSp.archetypeId) ?? rawSp.archetypeId
      rawSp.archetypeId = subId
      const payloadKey = ANALYZE_ARCHETYPE_PAYLOAD_KEY[subId]
      if (payloadKey) fillPayloadThresholds(subId, rawSp[payloadKey])
    }
  } else {
    const payloadKey = ANALYZE_ARCHETYPE_PAYLOAD_KEY[archetypeId]
    if (payloadKey) fillPayloadThresholds(archetypeId, probe[payloadKey])
  }
  return probe
}

function analyzeKernelSemanticErrors(dealInput: unknown): string[] {
  const probe = hydrateDealInputForKernelProbe(dealInput)
  if (!isDealAnalyzeInput(probe)) return ['analyze semantic: 单据未满足核算输入合同']
  try {
    evaluateDealEconomics(probe)
    return []
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return [`analyze semantic: ${message}`]
  }
}

/** Array-cardinality rules declared in the analyze schema descriptions (BUG-378). */
function analyzeArrayCardinalityErrors(archetypeId: string, payload: unknown, prefix: string): string[] {
  const out: string[] = []
  if (archetypeId === 'time-material' && isPlainRecord(payload)) {
    if (!Array.isArray(payload.roles) || payload.roles.length < 1) out.push(`${prefix}.roles must contain at least 1 role`)
  }
  if (archetypeId === 'composite' && isPlainRecord(payload)) {
    const subs = Array.isArray(payload.subPackages) ? payload.subPackages : []
    if (subs.length < 2 || subs.length > 6) out.push(`${prefix}.subPackages must contain 2..6 subpackages (actual ${subs.length})`)
  }
  return out
}

/**
 * BUG-378: entry `required-fields` checks must cover the same fields that
 * `deals_analyze_deal`'s payload schema declares required (including nested
 * object/array-item required fields and composite subpackage payloads) so
 * invalid inputs are blocked/clarified before any subagent / host operator runs.
 */
function analyzeRequiredMissingPaths(dealInput: unknown): string[] {
  if (!isPlainRecord(dealInput)) return []
  const rawArchetypeId = typeof dealInput.archetypeId === 'string' ? dealInput.archetypeId.trim() : ''
  if (rawArchetypeId === '') return ['archetypeId']
  const archetypeId = resolveArchetypeIdAlias(rawArchetypeId) ?? rawArchetypeId
  const out: string[] = []
  const schemaMap: Readonly<Record<string, unknown>> = ANALYZE_PAYLOAD_SCHEMAS
  const validateOne = (key: string, schema: unknown, value: unknown, prefix: string): void => {
    out.push(...validateDshSubsetValue(schema as Readonly<Record<string, unknown>>, value, prefix))
    out.push(...analyzeArrayCardinalityErrors(key, value, prefix))
  }
  if (archetypeId === 'composite') {
    const composite = dealInput.composite
    if (!isPlainRecord(composite)) return ['composite']
    validateOne('composite', schemaMap['composite'], composite, 'composite')
    const subs = Array.isArray(composite.subPackages) ? composite.subPackages : []
    for (let i = 0; i < subs.length; i += 1) {
      const sub = subs[i]
      if (!isPlainRecord(sub)) continue
      const rawSubId = typeof sub.archetypeId === 'string' ? sub.archetypeId.trim() : ''
      const subId = resolveArchetypeIdAlias(rawSubId) ?? rawSubId
      const payloadKey = subId !== '' ? ANALYZE_ARCHETYPE_PAYLOAD_KEY[subId] : undefined
      if (!payloadKey) continue
      const payload = sub[payloadKey]
      if (!isPlainRecord(payload)) {
        out.push(`missing required property "composite.subPackages[${i}].${payloadKey}"`)
        continue
      }
      validateOne(subId, schemaMap[payloadKey], payload, `composite.subPackages[${i}].${payloadKey}`)
    }
    const compositeStructural = [...new Set(out)]
    if (compositeStructural.length > 0) return compositeStructural
    return analyzeKernelSemanticErrors(dealInput)
  }
  const payloadKey = ANALYZE_ARCHETYPE_PAYLOAD_KEY[archetypeId]
  if (!payloadKey) return [`archetypeId must be one of the supported archetypes (got ${archetypeId})`]
  const payload = dealInput[payloadKey]
  if (!isPlainRecord(payload)) return [`${payloadKey}`]
  validateOne(archetypeId, schemaMap[payloadKey], payload, payloadKey)
  const structural = [...new Set(out)]
  if (structural.length > 0) return structural
  return analyzeKernelSemanticErrors(dealInput)
}

function getByPath(root: unknown, path: string): unknown {
  if (!path) return root
  const parts = path.split('.')
  let cur: unknown = root
  for (const part of parts) {
    if (!isPlainRecord(cur) || !Object.hasOwn(cur, part)) return undefined
    cur = cur[part]
  }
  return cur
}

export function deriveDealMetrics(input: unknown): ReadonlyMap<string, number | boolean | string> {
  const map = new Map<string, number | boolean | string>()
  map.set('always', true)
  if (!isPlainRecord(input)) return map
  if (typeof input.archetypeId === 'string') map.set('deal.archetypeId', input.archetypeId)
  if (isPlainRecord(input.composite) && Array.isArray(input.composite.subPackages)) {
    let hasTrade = false
    let hasDeliveryOrOps = false
    for (const rawSp of input.composite.subPackages) {
      if (!isPlainRecord(rawSp) || typeof rawSp.archetypeId !== 'string') continue
      if (rawSp.archetypeId === 'trade-epc') hasTrade = true
      if (['fixed-delivery', 'recurring-saas', 'time-material', 'milestone-mfg'].includes(rawSp.archetypeId)) {
        hasDeliveryOrOps = true
      }
      map.set(`hasSubPackage.${rawSp.archetypeId}`, true)
    }
    map.set('hasSubPackage.trade-epc', hasTrade)
    map.set('hasDeliveryOrOpsSubPackage', hasDeliveryOrOps)
  } else {
    map.set('hasSubPackage.trade-epc', false)
    map.set('hasDeliveryOrOpsSubPackage', false)
  }
  if (isPlainRecord(input.tradeEpc)) {
    const custDays = input.tradeEpc.customerPayDays
    const supDays = input.tradeEpc.supplierPayDays
    if (typeof custDays === 'number' && typeof supDays === 'number' && Number.isFinite(custDays) && Number.isFinite(supDays)) {
      map.set('deal.cashGapDays', Math.max(0, custDays - supDays))
    }
  }
  return map
}

function buildStepMetrics(
  stepOutput: unknown,
  dealMetrics: ReadonlyMap<string, number | boolean | string>,
): ReadonlyMap<string, number | boolean | string> {
  const map = new Map<string, number | boolean | string>(dealMetrics)
  if (isPlainRecord(stepOutput)) {
    for (const [k, v] of Object.entries(stepOutput)) {
      if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') {
        map.set(`step.${k}`, v)
      }
    }
  }
  return map
}

function pickSelectedFields(source: unknown, select: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = Object.create(null)
  for (const fieldPath of select) {
    const val = getByPath(source, fieldPath)
    if (val !== undefined) out[fieldPath] = val
  }
  return out
}

export function buildStepInputSlice(
  step: WorkflowStepSpec,
  dealInput: unknown,
  stepOutputs: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const slice: Record<string, unknown> = Object.create(null)
  for (const binding of step.inputs) {
    const src = binding.from === '$input'
      ? dealInput
      : (Object.hasOwn(stepOutputs, binding.from) ? stepOutputs[binding.from] : undefined)
    if (src === undefined) continue
    slice[binding.from] = pickSelectedFields(src, binding.select)
  }
  return slice
}

export interface EntryGateReceipt extends Omit<GateReceipt, 'action'> {
  readonly phase: 'entry'
  readonly action: 'pass' | EntryGateFailAction
  readonly clarifyQuestions: readonly ClarifyQuestionSpec[]
}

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

export interface EvidenceRefCandidate {
  readonly file: string
  readonly excerpt: string
  readonly locator?: string
}

export interface EvidenceVerifyOutcome {
  readonly verified: boolean
  readonly reason?: string
}

export function hasBlockingEconomicUnknowns(
  dealInput: unknown,
  evaluation: unknown,
  injectedUnknowns: readonly unknown[] = [],
): boolean {
  if (injectedUnknowns.length > 0) return true
  const hasEconomicUnknown = (list: unknown): boolean => (
    Array.isArray(list)
    && list.some((u) => isPlainRecord(u) && u.impactsEconomics !== false)
  )
  if (isPlainRecord(evaluation) && hasEconomicUnknown(evaluation.unknowns)) return true
  if (isPlainRecord(dealInput) && hasEconomicUnknown(dealInput.unknowns)) return true
  return false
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

/**
 * Strip unverified boolean claims listed in `downgradedPaths` from a step output
 * before storing it into `stepOutputs`, ensuring unverified `true` flags never
 * leak downstream after `downgrade-unverified`.
 */
export function stripDowngradedStepOutput(
  stepOutput: unknown,
  downgradedPaths: readonly string[],
): unknown {
  if (!isPlainRecord(stepOutput) || downgradedPaths.length === 0) return stepOutput
  const cloned: Record<string, unknown> = { ...stepOutput }
  for (const path of downgradedPaths) {
    const indexed = /^([A-Za-z0-9_]+)\[(\d+)\]\.([A-Za-z0-9_]+)$/.exec(path)
    if (indexed) {
      const [, listKey, rawIdx, fieldKey] = indexed
      const idx = Number(rawIdx)
      const list = cloned[listKey]
      if (Array.isArray(list) && idx >= 0 && idx < list.length && isPlainRecord(list[idx])) {
        const nextList = list.slice()
        nextList[idx] = { ...(list[idx] as Record<string, unknown>), [fieldKey]: false }
        cloned[listKey] = nextList
      }
      continue
    }
    if (/^[A-Za-z0-9_]+$/.test(path) && Object.hasOwn(cloned, path)) {
      cloned[path] = false
    }
  }
  return cloned
}

interface SecondaryFlagRule {
  readonly stepId: string
  readonly flagKey: string
  readonly item: string
  readonly reason: string
  readonly needed: string
}

const SECONDARY_REVIEW_RULES: Readonly<Record<string, readonly SecondaryFlagRule[]>> = {
  'fixed-delivery': [
    {
      stepId: 'delivery-payment-review',
      flagKey: 'milestonePaymentClear',
      item: '交付付款节点与验收挂钩不清晰',
      reason: '付款节点复核员未确认清晰的首付/阶段验收回款节点',
      needed: '补充书面付款节点表与验收触发条件摘录',
    },
    {
      stepId: 'delivery-payment-review',
      flagKey: 'warrantyBoundaryClear',
      item: '质保边界与免费运维期不清晰',
      reason: '付款节点复核员指出质保边界或免费运维范围未书面界定',
      needed: '补充质保年限、免费运维范围与驻场边界条款',
    },
  ],
  'trade-epc': [
    {
      stepId: 'cashflow-risk-review',
      flagKey: 'backToBackAligned',
      item: '上下游账期未背靠背对齐',
      reason: '现金流复核员确认收付款节点未形成背靠背资金闭环',
      needed: '补充上下游背靠背付款条款或压低峰值垫资方案',
    },
    {
      stepId: 'cashflow-risk-review',
      flagKey: 'arrivalAcceptanceOnly',
      item: '存在终验挂钩回款风险',
      reason: '现金流复核员指出合同未锁定到货验收即回款，存在整站终验拖款风险',
      needed: '争取改签为到货/初验分阶段回款条款',
    },
  ],
  'recurring-saas': [
    {
      stepId: 'sla-onboarding-review',
      flagKey: 'onboardingBoundaryClear',
      item: '上线实施边界未封顶',
      reason: 'SLA/实施复核员指出实施与定制范围边界不清晰，存在隐性人天溢出风险',
      needed: '补充书面标准上线交付范围与超额二开计费条款',
    },
    {
      stepId: 'sla-onboarding-review',
      flagKey: 'annualPrepayConfirmed',
      item: '首年预付回款条款未确认',
      reason: 'SLA/实施复核员未核实到首年全额预付回款依据',
      needed: '补充首年预付账期条款原文摘录',
    },
  ],
  'time-material': [
    {
      stepId: 'bench-payroll-review',
      flagKey: 'timesheetCutoffClear',
      item: '工时签字与结算截点不清晰',
      reason: '人力/工时复核员指出月度工时确认与开票截点未书面锁定',
      needed: '补充月度工时签字截点与逾期默认确认条款',
    },
    {
      stepId: 'bench-payroll-review',
      flagKey: 'handoverBufferDocumented',
      item: '退场交接缓冲期未约定',
      reason: '人力/工时复核员指出提前清退或交接通知期未书面约定，存在闲置工资垫付风险',
      needed: '补充提前退场书面通知期（如 ≥30 天）条款',
    },
  ],
  'milestone-mfg': [
    {
      stepId: 'yield-credit-review',
      flagKey: 'yieldStandardDocumented',
      item: '良率判定标准未书面锁定',
      reason: '良率与供应链复核员指出样品/量产验收良率标准未书面封口',
      needed: '补充量产验收良率基线与报废责任归属条款',
    },
    {
      stepId: 'yield-credit-review',
      flagKey: 'bomPriceLocked',
      item: 'BOM 核心料价未锁价或无调价联动',
      reason: '良率与供应链复核员指出关键 BOM 料价未锁定且缺少调价机制',
      needed: '补充上游锁价单或与客户的料价波动调价条款',
    },
  ],
  composite: [
    {
      stepId: 'delivery-ops-audit',
      flagKey: 'scopeExclusionsDocumented',
      item: '子包交付排除清单未书面落字',
      reason: '交付运维复核员未核实到书面子包排除清单',
      needed: '补充拆包子包间的书面交付边界与排除项摘录',
    },
    {
      stepId: 'delivery-ops-audit',
      flagKey: 'slaBoundaryClear',
      item: '运维 SLA 与赔付封顶边界不清晰',
      reason: '交付运维复核员指出运维 SLA 考核与违约赔付封顶边界不明确',
      needed: '补充 SLA 指标上限与赔付封顶条款',
    },
  ],
}

export function applyWorkflowOverride(
  base: MultiRoleWorkflowSpec,
  override: WorkflowOverrideEntry | undefined,
): { readonly workflow: MultiRoleWorkflowSpec; readonly warnings: readonly string[]; readonly enabled: boolean } {
  const warnings: string[] = []
  if (!override) return { workflow: base, warnings, enabled: true }
  const enabled = override.enabled !== false
  if (override.humanApprovalBeforeStart === false && base.humanApprovalGate?.requiredBeforeStart === true) {
    warnings.push(`workflowOverride(${base.id}): 禁止关闭已锁定的启动前人工确认`)
  }
  if (override.humanApprovalBeforeEscalation === false && (base.humanApprovalGate?.requiredBeforeEscalation ?? true) === true) {
    warnings.push(`workflowOverride(${base.id}): 禁止关闭已锁定的升级人工确认`)
  }
  const humanApprovalGate: HumanApprovalGateSpec | undefined = (
    base.humanApprovalGate !== undefined
    || override.humanApprovalBeforeStart !== undefined
    || override.humanApprovalBeforeEscalation !== undefined
  )
    ? {
      promptZh: base.humanApprovalGate?.promptZh ?? '请老板确认是否继续执行该多角色核查流程。',
      requiredBeforeStart: (base.humanApprovalGate?.requiredBeforeStart === true) || (override.humanApprovalBeforeStart === true),
      requiredBeforeEscalation: (base.humanApprovalGate?.requiredBeforeEscalation ?? true) || (override.humanApprovalBeforeEscalation === true),
    }
    : undefined

  const stepOverrides = override.stepOverrides ?? null
  const nextSteps: WorkflowStepSpec[] = base.steps.map((step) => {
    const so = stepOverrides && Object.hasOwn(stepOverrides, step.stepId) ? stepOverrides[step.stepId] : undefined
    if (!so) return step
    const disabledSet = new Set(Array.isArray(so.disabledCheckIds) ? so.disabledCheckIds : [])
    const checkOverrides = so.checkOverrides ?? null

    const mergeGate = <TFail extends EntryGateFailAction | ExitGateFailAction>(
      gate: WorkflowGateSpec<TFail>,
      phase: 'entry' | 'exit',
      extraChecks: readonly WorkflowGateCheckSpec<TFail>[] | undefined,
    ): WorkflowGateSpec<TFail> => {
      const strictness = (phase === 'entry' ? ENTRY_STRICTNESS_RANK : EXIT_STRICTNESS_RANK) as Readonly<Record<string, number>>
      const mergedChecks: WorkflowGateCheckSpec<TFail>[] = gate.checks.map((check) => {
        const isInvariant = check.lockLevel === 'invariant'
        if (disabledSet.has(check.id)) {
          if (isInvariant) {
            warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止禁用 invariant 门禁 "${check.id}"`)
            return check
          }
          return { ...check, enabled: false }
        }
        const co = checkOverrides && Object.hasOwn(checkOverrides, check.id) ? checkOverrides[check.id] : undefined
        if (!co) return check
        let nextEnabled = check.enabled ?? true
        if (co.enabled === false) {
          if (isInvariant) warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止禁用 invariant 门禁 "${check.id}"`)
          else nextEnabled = false
        }
        let nextSeverity = check.severity
        if (co.severity === 'warn' && check.severity === 'blocker' && isInvariant) {
          warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止降级 invariant 门禁 "${check.id}" 严重级`)
        } else if (co.severity === 'blocker' || co.severity === 'warn') {
          nextSeverity = co.severity
        }
        let nextOnFail = check.onFail
        if (co.onFail !== undefined) {
          const validSet = phase === 'entry' ? ENTRY_FAIL_SET : EXIT_FAIL_SET
          if (!validSet.has(co.onFail)) {
            warnings.push(`workflowOverride(${base.id}/${step.stepId}): 非法 onFail "${co.onFail}"`)
          } else if (isInvariant && (strictness[co.onFail] ?? 0) < (strictness[check.onFail] ?? 0)) {
            warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止弱化 invariant 门禁 "${check.id}" 失败动作`)
          } else {
            nextOnFail = co.onFail as TFail
          }
        }
        let nextParams = check.params
        if (co.params !== undefined) {
          if (isInvariant) {
            warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止修改 invariant 门禁 "${check.id}" 的 params`)
          } else if (isPlainRecord(co.params)) {
            const safeParams: Record<string, unknown> = Object.create(null)
            if (check.params) {
              for (const [pk, pv] of Object.entries(check.params)) safeParams[pk] = pv
            }
            for (const [pk, pv] of Object.entries(co.params)) {
              if (pk === '__proto__' || pk === 'constructor' || pk === 'prototype') continue
              safeParams[pk] = pv
            }
            nextParams = safeParams
          }
        }
        return {
          ...check,
          enabled: nextEnabled,
          severity: nextSeverity,
          onFail: nextOnFail,
          ...(nextParams ? { params: nextParams } : {}),
        }
      })

      if (Array.isArray(extraChecks)) {
        const extraIssues: ValidationIssue[] = []
        validateGateChecks(extraChecks, `${base.id}/${step.stepId}.${phase}Extra`, phase, extraIssues)
        if (extraIssues.length > 0) {
          for (const iss of extraIssues) warnings.push(`workflowOverride(${base.id}/${step.stepId}): 忽略非法追加门禁 (${iss.message})`)
        } else {
          for (const extra of extraChecks) {
            const idx = mergedChecks.findIndex((c) => c.id === extra.id)
            if (idx >= 0) {
              if (mergedChecks[idx].lockLevel === 'invariant') {
                warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止覆盖 invariant 门禁 "${extra.id}"`)
                continue
              }
              mergedChecks[idx] = extra
            } else {
              mergedChecks.push(extra)
            }
          }
        }
      }

      const nextMaxRetries = phase === 'exit' && typeof so.maxRetries === 'number' && Number.isSafeInteger(so.maxRetries)
        ? Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, so.maxRetries))
        : gate.maxRetries
      return {
        ...gate,
        checks: mergedChecks,
        ...(nextMaxRetries !== undefined ? { maxRetries: nextMaxRetries } : {}),
      }
    }

    const hasInvariantChecks = step.kind === 'host-deterministic'
      || step.entryGate.checks.some((c) => c.lockLevel === 'invariant')
      || step.exitGate.checks.some((c) => c.lockLevel === 'invariant')
    if (so.enabled === false && hasInvariantChecks) {
      warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止停用含 invariant 门禁或宿主裁判的步骤`)
    }
    return {
      ...step,
      ...(so.enabled === false && !hasInvariantChecks ? { enabled: false } : {}),
      entryGate: mergeGate(step.entryGate, 'entry', so.extraEntryChecks),
      exitGate: mergeGate(step.exitGate, 'exit', so.extraExitChecks),
    }
  })

  return {
    enabled,
    warnings,
    workflow: {
      ...base,
      ...(humanApprovalGate ? { humanApprovalGate } : {}),
      steps: nextSteps,
    },
  }
}

function latestGateReceipts(receipts: readonly GateReceipt[]): Map<string, GateReceipt> {
  const byKey = new Map<string, GateReceipt>()
  for (const r of receipts) {
    const key = `${r.stepId}\u0000${r.phase}`
    const prev = byKey.get(key)
    if (!prev || r.attempt >= prev.attempt) byKey.set(key, r)
  }
  return byKey
}

export function runHostDeterministicOperator(
  operator: HostOperatorId,
  ctx: {
    readonly dealInput?: DealAnalyzeInput
    readonly blueprint?: DealArchetypeBlueprintRecord
    readonly blueprintById?: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>
    readonly customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>
    readonly explicitThresholdKeys?: ReadonlySet<string>
    readonly explicitSubKeys?: ReadonlyMap<number, ReadonlySet<string>>
    readonly stepOutputs: Readonly<Record<string, unknown>>
    readonly gateReceipts: readonly GateReceipt[]
    readonly stepStatuses?: Readonly<Record<string, string>>
  },
): HostOperatorResult {
  const explicitThresholdKeys = ctx.explicitThresholdKeys
    ?? (ctx.dealInput ? collectExplicitThresholdKeysFromDeal(ctx.dealInput) : undefined)
  const explicitSubKeys = ctx.explicitSubKeys
    ?? (ctx.dealInput ? collectExplicitCompositeSubKeysFromDeal(ctx.dealInput) : undefined)
  const injectedUnknowns: DealUnknown[] = []
  const notes: string[] = []
  const flippedLocks: string[] = []
  const latestMap = latestGateReceipts(ctx.gateReceipts)
  const latestList = [...latestMap.values()]
  const hasEscalation = latestList.some((r) => r.action === 'escalate-boss')
  const hasBlock = latestList.some((r) => r.action === 'block')
  const badUpstreamSteps = ctx.stepStatuses
    ? Object.entries(ctx.stepStatuses).filter(([, st]) => st !== 'completed')
    : []
  const isVerifiedStepFlag = (stepId: string, flagKey: string): { readonly missing: boolean; readonly verified: boolean } => {
    const out = isPlainRecord(ctx.stepOutputs[stepId]) ? ctx.stepOutputs[stepId] : null
    const receipt = latestMap.get(`${stepId}\u0000exit`)
    const missing = receipt === undefined || out === null || badUpstreamSteps.some(([sid]) => sid === stepId)
    const verified = !missing
      && out[flagKey] === true
      && receipt.action === 'pass'
      && !receipt.downgradedPaths.includes(flagKey)
    return { missing, verified }
  }

  if (operator === 'aggregate-audit-verdict') {
    for (const r of latestList) {
      if (r.action !== 'pass') {
        injectedUnknowns.push({
          item: `${r.stepId} 门禁未通过`,
          reason: r.failureDiffs.join('；') || r.action,
          needed: r.action === 'escalate-boss' ? '请老板审阅并拍板' : '请补齐经核验的原始依据',
          impactsEconomics: true,
        })
      }
    }
    if (latestList.length === 0) {
      injectedUnknowns.push({
        item: '没有任何门禁回执',
        reason: 'aggregate-audit-verdict 未收到任何 entry/exit gate receipt',
        needed: '先运行上游步骤并取得门禁回执',
        impactsEconomics: true,
      })
    }
    for (const [sid, st] of badUpstreamSteps) {
      injectedUnknowns.push({
        item: `${sid} 未正常完成`,
        reason: `上游步骤状态为 ${st}`,
        needed: '请排查重试后再做放行判断',
        impactsEconomics: true,
      })
    }
    const verdict: DealVerdict = hasBlock
      ? '不能接'
      : (hasEscalation || hasBlockingEconomicUnknowns(ctx.dealInput, undefined, injectedUnknowns) ? '待核实' : '能接')
    return {
      verdict,
      escalated: hasEscalation,
      injectedUnknowns,
      notes: [verdict === '能接' ? '全部审查角色与门禁均通过。' : `共记录 ${injectedUnknowns.length} 项待核实或升级项。`],
    }
  }

  if (operator === 'moq-stress-sweep') {
    if (!ctx.dealInput?.milestoneMfg) {
      return {
        verdict: '待核实',
        escalated: false,
        injectedUnknowns: [{ item: 'OEM 载荷缺失', reason: '缺少 milestoneMfg', needed: '提供起订量与单价参数' }],
        notes: ['缺少 milestoneMfg 参数，无法扫盘 MOQ。'],
      }
    }
    const sweep = runMoqStressSweep(ctx.dealInput.milestoneMfg, ctx.blueprint, ctx.customKernels?.get('milestone-mfg'), {
      respectInputThresholds: explicitThresholdKeys !== undefined,
      ...(explicitThresholdKeys ? { explicitThresholdKeys } : {}),
    })
    const baseScenario = sweep.scenarios.find((s) => s.ratioBps === 10000) ?? sweep.scenarios[0]
    const verdict: DealVerdict = hasBlock
      ? '不能接'
      : (baseScenario.verdict === '能接' && hasBlockingEconomicUnknowns(ctx.dealInput, undefined, injectedUnknowns) ? '待核实' : baseScenario.verdict)
    return {
      verdict,
      escalated: hasEscalation,
      moqScenarios: sweep.scenarios,
      injectedUnknowns,
      notes: [`MOQ 压力扫盘完成（保本台数 ${sweep.breakEvenQty === null ? '不可达' : sweep.breakEvenQty.toString()}）。`],
    }
  }

  if (!ctx.dealInput) {
    return {
      verdict: '待核实',
      escalated: hasEscalation,
      injectedUnknowns: [{ item: '单据输入缺失', reason: '未传入 dealInput', needed: '提供结构化单据参数' }],
      notes: ['未提供 dealInput，无法执行确定性核算。'],
    }
  }

  let reconciled: DealAnalyzeInput = ctx.dealInput
  if (operator === 'reconcile-composite-locks-and-evaluate' && reconciled.composite) {
    const scopeReceipt = latestMap.get('scope-lock-audit\u0000exit')
    const scopeOut = isPlainRecord(ctx.stepOutputs['scope-lock-audit']) ? ctx.stepOutputs['scope-lock-audit'] : null
    const scopeStatus = ctx.stepStatuses?.['scope-lock-audit']
    const scopeFailed = scopeReceipt === undefined
      || scopeReceipt.action !== 'pass'
      || scopeOut === null
      || scopeStatus === 'error'
      || scopeStatus === 'aborted'
      || scopeStatus === 'blocked'
      || scopeStatus === 'degraded'
    const verifiedLockedIds = new Set<string>()
    const downgradedSubIds = new Set<string>()

    if (scopeReceipt && scopeOut && Array.isArray(scopeOut.subPackageLocks)) {
      const locks = scopeOut.subPackageLocks as unknown[]
      locks.forEach((entry, idx) => {
        if (!isPlainRecord(entry) || typeof entry.subPackageId !== 'string') return
        const pathKey = `subPackageLocks[${idx}].claimedLocked`
        if (scopeReceipt.downgradedPaths.includes(pathKey)) {
          downgradedSubIds.add(entry.subPackageId)
        } else if (entry.claimedLocked === true && !scopeFailed) {
          verifiedLockedIds.add(entry.subPackageId)
        }
      })
    }

    const tradeOut = isPlainRecord(ctx.stepOutputs['trade-subpkg-audit']) ? ctx.stepOutputs['trade-subpkg-audit'] : null
    const tradeReceipt = latestMap.get('trade-subpkg-audit\u0000exit')
    const tradeStatus = ctx.stepStatuses?.['trade-subpkg-audit']
    const tradeWasSkipped = tradeStatus === 'skipped'
    const tradeRebateVerified = !tradeWasSkipped
      && tradeOut?.rebateLockEvidenceFound === true
      && tradeReceipt !== undefined
      && tradeReceipt.action === 'pass'
      && !tradeReceipt.downgradedPaths.includes('rebateLockEvidenceFound')
      && tradeStatus !== 'error'
      && tradeStatus !== 'aborted'
      && tradeStatus !== 'blocked'
      && tradeStatus !== 'degraded'

    const forcedUnlockedIds: string[] = []
    const forcedUnverifiedRebateIds: string[] = []
    reconciled = {
      ...reconciled,
      composite: {
        ...reconciled.composite,
        subPackages: reconciled.composite.subPackages.map((sp) => {
          let nextSp = sp
          if (sp.lockedByContract && !verifiedLockedIds.has(sp.id)) {
            forcedUnlockedIds.push(sp.id)
            flippedLocks.push(`composite.subPackages.${sp.id}.lockedByContract`)
            nextSp = {
              ...nextSp,
              lockedByContract: false,
              lockNote: downgradedSubIds.has(sp.id)
                ? '未找到逐字 verified 锁约原文，已自动降级为未锁'
                : '未经拆包审校明确核验确认锁约，按未锁处理',
            }
          }
          if (nextSp.tradeEpc?.rebateLocked && !tradeRebateVerified) {
            forcedUnverifiedRebateIds.push(sp.id)
            flippedLocks.push(`composite.subPackages.${sp.id}.tradeEpc.rebateLocked`)
            nextSp = { ...nextSp, tradeEpc: { ...nextSp.tradeEpc, rebateLocked: false } }
          }
          return nextSp
        }),
      },
    }
    if (forcedUnlockedIds.length > 0 || scopeFailed || badUpstreamSteps.length > 0) {
      injectedUnknowns.push({
        item: '子包合同锁约原文待核实',
        reason: scopeFailed
          ? '拆包审校未正常通过核验，已按未锁保守核算'
          : `以下子包未获逐字核验锁约确认（已翻为未锁）：${forcedUnlockedIds.join('、') || '上游步骤异常'}`,
        needed: '补充带签章的主从合同锁约摘录',
        impactsEconomics: true,
      })
      notes.push(`已将未验子包自动翻为未锁：${forcedUnlockedIds.join('、') || '待核实'}`)
    }
    if (forcedUnverifiedRebateIds.length > 0) {
      injectedUnknowns.push({
        item: '贸易子包原厂返点锁约待核实',
        reason: `贸易子包（${forcedUnverifiedRebateIds.join('、')}）未通过逐字原文核验，已强翻 rebateLocked=false`,
        needed: '补充原厂书面返点函原文摘录',
        impactsEconomics: true,
      })
      notes.push(`贸易子包返点未核验，已翻为未锁：${forcedUnverifiedRebateIds.join('、')}`)
    }
    const compSecondaryRules = SECONDARY_REVIEW_RULES.composite ?? []
    for (const rule of compSecondaryRules) {
      const secStatus = ctx.stepStatuses?.[rule.stepId]
      const secOut: Record<string, unknown> | null = isPlainRecord(ctx.stepOutputs[rule.stepId]) ? (ctx.stepOutputs[rule.stepId] as Record<string, unknown>) : null
      if (secStatus === 'skipped' || (secStatus === undefined && secOut === null)) continue
      const secReceipt = latestMap.get(`${rule.stepId}\u0000exit`)
      const downgraded = secReceipt?.downgradedPaths.includes(rule.flagKey) === true
      const passedFlag = secOut?.[rule.flagKey] === true && !downgraded
      if (!passedFlag) {
        injectedUnknowns.push({
          item: rule.item,
          reason: rule.reason,
          needed: rule.needed,
          impactsEconomics: true,
        })
        notes.push(`${rule.stepId}: ${rule.item}`)
      }
    }
    if (hasEscalation) {
      injectedUnknowns.push({
        item: '策略红线触发升级',
        reason: latestList.filter((r) => r.action === 'escalate-boss').flatMap((r) => r.failureDiffs).join('；'),
        needed: '请老板拍板是否特批',
        impactsEconomics: true,
      })
    }
    if (injectedUnknowns.length > 0) {
      reconciled = {
        ...reconciled,
        unknowns: [...(reconciled.unknowns ?? []), ...injectedUnknowns],
      }
    }
  } else if (operator === 'evaluate-deal-with-audit') {
    if (reconciled.tradeEpc) {
      const check = isVerifiedStepFlag('evidence-collect', 'rebateLockEvidenceFound')
      if (!check.verified && reconciled.tradeEpc.rebateLocked) {
        reconciled = {
          ...reconciled,
          tradeEpc: { ...reconciled.tradeEpc, rebateLocked: false },
        }
        flippedLocks.push('tradeEpc.rebateLocked')
        injectedUnknowns.push({
          item: '原厂返点书面锁约待核实',
          reason: check.missing ? '采证步骤未正常完成，已按未锁返点保守核算' : '采证专员未核验到书面返点函原文，已按未锁返点核算底线利润',
          needed: '补充原厂书面返点协议摘录',
          impactsEconomics: true,
        })
        notes.push('未见逐字 verified 返点函原文，已强制将 rebateLocked 翻为 false。')
      }
    }
    if (reconciled.fixedDelivery?.quoteInput.scopeDefined === true) {
      const check = isVerifiedStepFlag('sow-scope-audit', 'scopeLockEvidenceFound')
      if (!check.verified) {
        reconciled = {
          ...reconciled,
          fixedDelivery: {
            ...reconciled.fixedDelivery,
            quoteInput: { ...reconciled.fixedDelivery.quoteInput, scopeDefined: false },
          },
        }
        flippedLocks.push('fixedDelivery.quoteInput.scopeDefined')
        injectedUnknowns.push({
          item: '交付范围书面锁约待核实',
          reason: check.missing ? '范围边界审校未正常完成，已按未锁范围保守核算' : '范围边界审校未核验到书面范围与排除项原文，已强制翻为未锁范围',
          needed: '补充带签章的范围边界附件与二开排除条款摘录',
          impactsEconomics: true,
        })
        notes.push('未见逐字核验范围锁约原文，已强制将 scopeDefined 翻为 false。')
      }
    }
    if (reconciled.recurringSaas?.renewalLocked === true) {
      const check = isVerifiedStepFlag('term-lock-audit', 'renewalLockEvidenceFound')
      if (!check.verified) {
        reconciled = {
          ...reconciled,
          recurringSaas: { ...reconciled.recurringSaas, renewalLocked: false },
        }
        flippedLocks.push('recurringSaas.renewalLocked')
        injectedUnknowns.push({
          item: '多年不可撤销续约锁约待核实',
          reason: check.missing ? '续约锁定期审校未正常完成，已按 1 年期保守核算' : '未核验到不可撤销多年条款原文，已强制按 1 年保守口径核算',
          needed: '补充不可无责解约与违约金条款页原文摘录',
          impactsEconomics: true,
        })
        notes.push('未见逐字核验多年锁约原文，已强制将 renewalLocked 翻为 false。')
      }
    }
    if (reconciled.timeMaterial && reconciled.timeMaterial.overtimeCappedFree === false) {
      const rateOut = isPlainRecord(ctx.stepOutputs['rate-settlement-audit']) ? ctx.stepOutputs['rate-settlement-audit'] : null
      const freeCapFound = rateOut?.freeCapTrapFound === true
      const check = isVerifiedStepFlag('rate-settlement-audit', 'rateSettlementVerified')
      if (freeCapFound || !check.verified) {
        reconciled = {
          ...reconciled,
          timeMaterial: { ...reconciled.timeMaterial, overtimeCappedFree: true },
        }
        flippedLocks.push('timeMaterial.overtimeCappedFree')
        injectedUnknowns.push({
          item: freeCapFound ? '发现免费封顶或无偿加班条款' : '按实工时结算条款待核实',
          reason: freeCapFound
            ? '费率结算审校查出合同存在封顶或含免费加班风险，已强制触发去除封顶必谈条款'
            : (check.missing ? '费率结算审校未正常完成，已按保守封顶风险处理' : '未核验到按实工时结算原文，已按保守封顶风险处理'),
          needed: '补充明确按实工时结算、无总价封顶及无偿加班的合同条款摘录',
          impactsEconomics: true,
        })
        notes.push(freeCapFound ? '查出免费封顶陷阱，已强制将 overtimeCappedFree 翻为 true。' : '未见逐字核验按实结算原文，已保守将 overtimeCappedFree 翻为 true。')
      }
    }
    if (reconciled.milestoneMfg?.moqBindingClause === true) {
      const check = isVerifiedStepFlag('moq-tooling-audit', 'moqLockEvidenceFound')
      if (!check.verified) {
        reconciled = {
          ...reconciled,
          milestoneMfg: { ...reconciled.milestoneMfg, moqBindingClause: false },
        }
        flippedLocks.push('milestoneMfg.moqBindingClause')
        injectedUnknowns.push({
          item: 'MOQ 最低起订量保底锁约待核实',
          reason: check.missing ? 'MOQ 保底审校未正常完成，已按未锁起订量保守核算' : '未核验到书面 MOQ 保底或 NRE 补差原文，已强制翻为未锁起订量',
          needed: '补充书面 MOQ 保底提货与砍单补差 NRE 条款摘录',
          impactsEconomics: true,
        })
        notes.push('未见逐字核验 MOQ 保底原文，已强制将 moqBindingClause 翻为 false。')
      }
    }
    const secRules = SECONDARY_REVIEW_RULES[reconciled.archetypeId] ?? []
    for (const rule of secRules) {
      const secStatus = ctx.stepStatuses?.[rule.stepId]
      const secOut: Record<string, unknown> | null = isPlainRecord(ctx.stepOutputs[rule.stepId]) ? (ctx.stepOutputs[rule.stepId] as Record<string, unknown>) : null
      if (secStatus === 'skipped' || (secStatus === undefined && secOut === null)) continue
      const secReceipt = latestMap.get(`${rule.stepId}\u0000exit`)
      const downgraded = secReceipt?.downgradedPaths.includes(rule.flagKey) === true
      const passedFlag = secOut?.[rule.flagKey] === true && !downgraded
      if (!passedFlag) {
        injectedUnknowns.push({
          item: rule.item,
          reason: rule.reason,
          needed: rule.needed,
          impactsEconomics: true,
        })
        notes.push(`${rule.stepId}: ${rule.item}`)
      }
    }
    if (hasEscalation) {
      injectedUnknowns.push({
        item: '策略红线触发升级',
        reason: latestList.filter((r) => r.action === 'escalate-boss').flatMap((r) => r.failureDiffs).join('；'),
        needed: '请老板拍板是否特批',
        impactsEconomics: true,
      })
    }
    if (badUpstreamSteps.length > 0) {
      injectedUnknowns.push({
        item: '上游核查步骤未正常完成',
        reason: badUpstreamSteps.map(([sid, st]) => `${sid}=${st}`).join('、'),
        needed: '请排查异常步骤并重新核查',
        impactsEconomics: true,
      })
    }
    if (injectedUnknowns.length > 0) {
      reconciled = {
        ...reconciled,
        unknowns: [...(reconciled.unknowns ?? []), ...injectedUnknowns],
      }
    }
  }

  const evaluation = ctx.blueprint
    ? evaluateDealWithBlueprint(reconciled, ctx.blueprint, {}, {
      respectInputThresholds: explicitThresholdKeys !== undefined,
      ...(explicitThresholdKeys ? { explicitThresholdKeys } : {}),
      ...(explicitSubKeys ? { explicitSubKeys } : {}),
      blueprintById: ctx.blueprintById,
      ...(ctx.customKernels ? { customKernels: ctx.customKernels } : {}),
    }).result
    : evaluateDealEconomics(reconciled, {}, undefined, ctx.customKernels)

  const verdict: DealVerdict = hasBlock
    ? '不能接'
    : (evaluation.verdict === '能接' && hasBlockingEconomicUnknowns(reconciled, evaluation, injectedUnknowns) ? '待核实' : evaluation.verdict)

  return {
    verdict,
    escalated: hasEscalation,
    evaluation,
    reconciledDealInput: reconciled,
    ...(flippedLocks.length > 0 ? { flippedLocks } : {}),
    injectedUnknowns,
    notes,
  }
}

export function dryRunMultiRoleWorkflow(
  workflow: MultiRoleWorkflowSpec,
  dealInput: unknown,
  context: { readonly sourceFiles: readonly string[]; readonly humanApproved?: boolean } = { sourceFiles: [] },
): DryRunResult {
  if (!isPlainRecord(workflow)) {
    return {
      workflowId: '',
      title: '',
      valid: false,
      issues: [{ jsonPath: '$', message: 'workflow spec must be a JSON object', fixHint: 'Provide a valid v2 workflow.json object.' }],
      waves: [],
      estimatedLlmCalls: 0,
      humanApprovalBeforeStart: false,
      predictedAction: 'block',
      clarifyQuestions: [],
    }
  }
  const validation = validateMultiRoleWorkflowSpec(workflow)
  if (!validation.ok) {
    return {
      workflowId: workflow.id,
      title: workflow.title,
      valid: false,
      issues: validation.issues,
      waves: [],
      estimatedLlmCalls: 0,
      humanApprovalBeforeStart: workflow.humanApprovalGate?.requiredBeforeStart === true,
      predictedAction: 'block',
      clarifyQuestions: [],
    }
  }

  const dealMetrics = deriveDealMetrics(dealInput)
  const waves: DryRunStepPlan[][] = []
  const clarifyQuestions: ClarifyQuestionSpec[] = []
  let estimatedLlmCalls = 0
  const approvalRequired = workflow.humanApprovalGate?.requiredBeforeStart === true && !context.humanApproved
  let predictedAction: DryRunResult['predictedAction'] = approvalRequired ? 'approval-required' : 'ready'

  let dryRunStopped = false
  validation.waves.forEach((waveSteps, waveIndex) => {
    if (dryRunStopped) return
    const wavePlans: DryRunStepPlan[] = []
    let waveLlmCalls = 0
    let waveBlocked = false
    let waveClarified = false
    for (const step of waveSteps) {
      if (waveBlocked) break
      if (step.enabled === false) {
        wavePlans.push({
          stepId: step.stepId,
          roleId: step.roleId,
          titleZh: step.titleZh,
          kind: step.kind,
          wave: waveIndex,
          willRun: false,
          skipReason: 'disabled-by-override',
          entryAction: 'pass',
          entryReceipt: {
            stepId: step.stepId,
            roleId: step.roleId,
            phase: 'entry',
            action: 'pass',
            attempt: 0,
            checks: [],
            downgradedPaths: [],
            failureDiffs: [],
          },
          exitCheckCount: 0,
          ...(step.hostOperator ? { hostOperator: step.hostOperator } : {}),
        })
        continue
      }
      const willRun = step.runWhen ? evaluatePredicate(step.runWhen, dealMetrics) : true
      const entryReceipt = willRun
        ? evaluateEntryGate(step, dealInput, { sourceFiles: context.sourceFiles })
        : {
          stepId: step.stepId,
          roleId: step.roleId,
          phase: 'entry' as const,
          action: 'pass' as const,
          attempt: 0,
          checks: [],
          downgradedPaths: [],
          failureDiffs: [],
          clarifyQuestions: [],
        }
      if (willRun && step.kind === 'llm-subagent' && entryReceipt.action !== 'block' && entryReceipt.action !== 'clarify') {
        waveLlmCalls += 1
      }
      if (willRun && entryReceipt.action === 'block') waveBlocked = true
      if (willRun && entryReceipt.action === 'clarify') waveClarified = true
      if (willRun && entryReceipt.action !== 'pass') {
        if (entryReceipt.clarifyQuestions) clarifyQuestions.push(...entryReceipt.clarifyQuestions)
        if (predictedAction === 'ready' || predictedAction === 'degrade') {
          predictedAction = entryReceipt.action
        } else if (predictedAction === 'clarify' && entryReceipt.action === 'block') {
          predictedAction = 'block'
        }
      }
      wavePlans.push({
        stepId: step.stepId,
        roleId: step.roleId,
        titleZh: step.titleZh,
        kind: step.kind,
        wave: waveIndex,
        willRun,
        ...(willRun ? {} : { skipReason: 'runWhen-false' }),
        entryAction: entryReceipt.action,
        entryReceipt,
        exitCheckCount: step.exitGate.checks.filter((c) => c.enabled !== false).length,
        ...(step.hostOperator ? { hostOperator: step.hostOperator } : {}),
      })
    }
    // Runner evaluates entry gates for the whole wave before dispatching: a block/clarify
    // in any step of the wave means zero llm calls for that wave (and for later waves).
    if (!approvalRequired && !waveBlocked && !waveClarified) estimatedLlmCalls += waveLlmCalls
    waves.push(wavePlans)
    if (!approvalRequired && (waveBlocked || waveClarified)) dryRunStopped = true
  })

  const archetypeMismatch = workflowDealArchetypeMismatch(workflow, dealInput)
  if (archetypeMismatch) {
    predictedAction = 'clarify'
    estimatedLlmCalls = 0
    clarifyQuestions.unshift({
      id: 'workflow_archetype_mismatch',
      header: '适用单型',
      question: archetypeMismatch,
      fieldPath: 'archetypeId',
    })
  }

  return {
    workflowId: workflow.id,
    title: workflow.title,
    valid: true,
    issues: [],
    waves,
    estimatedLlmCalls,
    humanApprovalBeforeStart: workflow.humanApprovalGate?.requiredBeforeStart === true,
    predictedAction,
    clarifyQuestions,
  }
}

export function buildWorkflowSummaryProjection(workflow: MultiRoleWorkflowSpec): WorkflowSummaryProjection {
  const waveRes = computeWorkflowWaves(workflow.steps)
  const waveByStep = new Map<string, number>()
  waveRes.waves.forEach((steps, wIdx) => {
    for (const s of steps) waveByStep.set(s.stepId, wIdx)
  })
  const roleSet = new Set<string>()
  let gateCheckCount = 0
  let invariantCheckCount = 0
  let policyCheckCount = 0

  const stepSummaries: WorkflowStepSummaryProjection[] = workflow.steps.map((step) => {
    roleSet.add(step.roleId)
    const entryChecks = step.entryGate.checks.filter((c) => c.enabled !== false).map((c) => ({
      id: c.id,
      kind: c.kind,
      labelZh: c.labelZh,
      labelEn: c.labelEn,
      lockLevel: c.lockLevel,
      severity: c.severity,
      onFail: c.onFail,
    }))
    const exitChecks = step.exitGate.checks.filter((c) => c.enabled !== false).map((c) => ({
      id: c.id,
      kind: c.kind,
      labelZh: c.labelZh,
      labelEn: c.labelEn,
      lockLevel: c.lockLevel,
      severity: c.severity,
      onFail: c.onFail,
    }))
    const allChecks = [...entryChecks, ...exitChecks]
    const invCount = allChecks.filter((c) => c.lockLevel === 'invariant').length
    const polCount = allChecks.filter((c) => c.lockLevel === 'policy').length
    gateCheckCount += allChecks.length
    invariantCheckCount += invCount
    policyCheckCount += polCount

    return {
      stepId: step.stepId,
      roleId: step.roleId,
      titleZh: step.titleZh,
      titleEn: step.titleEn,
      kind: step.kind,
      wave: waveByStep.get(step.stepId) ?? 0,
      dependsOn: [...step.dependsOn],
      ...(step.hostOperator ? { hostOperator: step.hostOperator } : {}),
      ...(step.promptRef ? { promptRef: step.promptRef } : {}),
      ...(step.roleRef ? { roleRef: step.roleRef } : {}),
      entryCheckCount: entryChecks.length,
      exitCheckCount: exitChecks.length,
      invariantCheckCount: invCount,
      policyCheckCount: polCount,
      entryChecks,
      exitChecks,
      allowedTools: [...(step.allowedTools ?? [])],
      allowedEvidenceScopes: [...(step.allowedEvidenceScopes ?? [])],
      enabled: step.enabled !== false,
    }
  })

  return {
    id: workflow.id,
    schemaVersion: '2.0.0',
    title: workflow.title,
    roleCount: roleSet.size,
    stepCount: workflow.steps.length,
    waveCount: waveRes.waves.length,
    gateCheckCount,
    invariantCheckCount,
    policyCheckCount,
    maxTotalAgents: workflow.limits.maxTotalAgents,
    requiresApprovalBeforeStart: workflow.humanApprovalGate?.requiredBeforeStart === true,
    requiresApprovalBeforeEscalation: workflow.humanApprovalGate?.requiredBeforeEscalation ?? true,
    steps: stepSummaries,
  }
}
