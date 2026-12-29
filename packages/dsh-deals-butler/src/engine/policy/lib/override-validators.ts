/**
 * Canonical Layer 1 override payload validators & surgical mergers shared by
 * HTTP studio save and undo rollback. Zero duplicate prototype-pollution filters
 * or threshold-ordering tables.
 */
import type { DealArchetypeId } from '../../deal-economics-core.ts'
import { createNullProtoDict, redactErrorText } from '../../schema-boundary.ts'
import { applyWorkflowOverride } from '../../workflow/override.ts'
import type { WorkflowOverrideEntry } from '../../workflow/contract.ts'
import type { LoadedArchetypesBundle } from './blueprint-merge.ts'
import {
  ARCHETYPE_THRESHOLD_LIMITS,
  FORBIDDEN_DICT_KEYS,
  MAX_OVERRIDE_BYTES,
  SAFE_POLICY_ID_RE,
  isCoreAnalyzeWorkflow,
  isPlainRecord,
  validateClauseRule,
  validateCostAdjuster,
  validateThresholdOrdering,
  workflowAppliesToArchetype,
  type DealArchetypeBlueprintRecord,
} from './types-and-aliases.ts'

export const OVERRIDE_SCHEMA_VERSION = 1 as const
export const OVERRIDE_FILENAMES = [
  'economics.override.json',
  'experience.override.json',
  'workflows.override.json',
] as const

const ALLOWED_WF_OVERRIDE_KEYS = new Set([
  'enabled',
  'humanApprovalBeforeStart',
  'humanApprovalBeforeEscalation',
  'stepOverrides',
])
const ALLOWED_STEP_OVERRIDE_KEYS = new Set([
  'enabled',
  'maxRetries',
  'extraEntryChecks',
  'extraExitChecks',
  'disabledCheckIds',
  'checkOverrides',
])
const ALLOWED_CHECK_OVERRIDE_KEYS = new Set(['enabled', 'onFail', 'severity', 'params'])

export function nonEmptyOverrideJsonOrNull(json: string): string | null {
  const parsed = JSON.parse(json) as Record<string, unknown>
  const payloadKeys = Object.keys(parsed).filter((k) => k !== 'archetypeId' && k !== 'schemaVersion')
  return payloadKeys.length > 0 ? json : null
}

function validateOptionalSchemaVersion(raw: Record<string, unknown>, label: string): string | null {
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== OVERRIDE_SCHEMA_VERSION) {
    return `${label} 的 schemaVersion 不受支持（仅支持 ${OVERRIDE_SCHEMA_VERSION}）`
  }
  return null
}

export function validateEconomicsPayload(
  archId: DealArchetypeId,
  raw: unknown,
  prior: Record<string, unknown> | null,
  pruneBaseline: Readonly<Record<string, number>>,
): { readonly ok: true; readonly json: string } | { readonly ok: false; readonly message: string } {
  if (!isPlainRecord(raw)) return { ok: false, message: 'economics 配置必须是对象' }
  const verErr = validateOptionalSchemaVersion(raw, 'economics')
  if (verErr) return { ok: false, message: verErr }
  const allowedKeys = new Set(['schemaVersion', 'archetypeId', 'thresholds', 'costAdjusters'])
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) return { ok: false, message: 'economics 包含未允许的字段' }
  }
  const limits = ARCHETYPE_THRESHOLD_LIMITS[archId]
  const out: Record<string, unknown> = { schemaVersion: OVERRIDE_SCHEMA_VERSION, archetypeId: archId }

  const mergedTh: Record<string, number> = createNullProtoDict()
  if (prior && isPlainRecord(prior.thresholds)) {
    for (const [k, v] of Object.entries(prior.thresholds)) {
      const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
      if (lim && typeof v === 'number' && Number.isSafeInteger(v) && v >= lim.min && v <= lim.max) {
        mergedTh[k] = v
      }
    }
  }
  if (raw.thresholds !== undefined) {
    if (!isPlainRecord(raw.thresholds)) return { ok: false, message: 'thresholds 必须是对象' }
    for (const [k, v] of Object.entries(raw.thresholds)) {
      const lim = Object.hasOwn(limits, k) ? limits[k] : undefined
      if (!lim) return { ok: false, message: '包含未知阈值键' }
      if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lim.min || v > lim.max) {
        return { ok: false, message: '阈值超出允许的整数区间' }
      }
      if (v === pruneBaseline[k]) delete mergedTh[k]
      else mergedTh[k] = v
    }
  }
  const orderingErr = validateThresholdOrdering({ ...pruneBaseline, ...mergedTh })
  if (orderingErr) return { ok: false, message: orderingErr }
  if (Object.keys(mergedTh).length > 0) out.thresholds = mergedTh

  if (raw.costAdjusters !== undefined) {
    if (!Array.isArray(raw.costAdjusters)) return { ok: false, message: 'costAdjusters 必须是数组' }
    const cleanAdj = []
    for (const item of raw.costAdjusters) {
      const res = validateCostAdjuster(item, 'studio-save')
      if (res.warning || !res.value) return { ok: false, message: res.warning ?? 'costAdjuster 校验未通过' }
      cleanAdj.push(res.value)
    }
    if (cleanAdj.length > 0) out.costAdjusters = cleanAdj
  } else if (prior && Array.isArray(prior.costAdjusters) && prior.costAdjusters.length > 0) {
    const cleanAdj = []
    for (const item of prior.costAdjusters) {
      const res = validateCostAdjuster(item, 'studio-preserve')
      if (!res.warning && res.value) cleanAdj.push(res.value)
    }
    if (cleanAdj.length > 0) out.costAdjusters = cleanAdj
  }

  const json = `${JSON.stringify(out, null, 2)}\n`
  if (Buffer.byteLength(json, 'utf8') > MAX_OVERRIDE_BYTES) {
    return { ok: false, message: 'economics 配置文件超过 5 MiB 安全上限' }
  }
  return { ok: true, json }
}

export function validateExperiencePayload(
  archId: DealArchetypeId,
  raw: unknown,
  validClauseIds: ReadonlySet<string>,
  prior: Record<string, unknown> | null,
): { readonly ok: true; readonly json: string } | { readonly ok: false; readonly message: string } {
  if (!isPlainRecord(raw)) return { ok: false, message: 'experience 配置必须是对象' }
  const verErr = validateOptionalSchemaVersion(raw, 'experience')
  if (verErr) return { ok: false, message: verErr }
  const allowedKeys = new Set(['schemaVersion', 'archetypeId', 'disabledClauses', 'customClauses'])
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) return { ok: false, message: 'experience 包含未允许的字段' }
  }
  const out: Record<string, unknown> = { schemaVersion: OVERRIDE_SCHEMA_VERSION, archetypeId: archId }

  if (raw.disabledClauses !== undefined) {
    if (!Array.isArray(raw.disabledClauses)) return { ok: false, message: 'disabledClauses 必须是数组' }
    const cleanDisabled: string[] = []
    for (const item of raw.disabledClauses) {
      if (typeof item !== 'string' || !SAFE_POLICY_ID_RE.test(item.trim())) {
        return { ok: false, message: 'disabledClauses 含非法条款 ID' }
      }
      const id = item.trim()
      if (!validClauseIds.has(id)) return { ok: false, message: 'disabledClauses 引用了不存在的条款' }
      if (!cleanDisabled.includes(id)) cleanDisabled.push(id)
    }
    if (cleanDisabled.length > 0) out.disabledClauses = cleanDisabled
  } else if (prior && Array.isArray(prior.disabledClauses)) {
    const preserved = prior.disabledClauses
      .filter((x): x is string => typeof x === 'string' && validClauseIds.has(x.trim()))
      .map((x) => x.trim())
    if (preserved.length > 0) out.disabledClauses = [...new Set(preserved)]
  }

  if (raw.customClauses !== undefined) {
    if (!Array.isArray(raw.customClauses)) return { ok: false, message: 'customClauses 必须是数组' }
    const cleanClauses = []
    for (const item of raw.customClauses) {
      const res = validateClauseRule(item, 'studio-save', 'company-config')
      if (res.warning || !res.value) return { ok: false, message: res.warning ?? 'customClause 校验未通过' }
      cleanClauses.push(res.value)
    }
    if (cleanClauses.length > 0) out.customClauses = cleanClauses
  } else if (prior && Array.isArray(prior.customClauses) && prior.customClauses.length > 0) {
    const cleanClauses = []
    for (const item of prior.customClauses) {
      const res = validateClauseRule(item, 'studio-preserve', 'company-config')
      if (!res.warning && res.value) cleanClauses.push(res.value)
    }
    if (cleanClauses.length > 0) out.customClauses = cleanClauses
  }

  const json = `${JSON.stringify(out, null, 2)}\n`
  if (Buffer.byteLength(json, 'utf8') > MAX_OVERRIDE_BYTES) {
    return { ok: false, message: 'experience 配置文件超过 5 MiB 安全上限' }
  }
  return { ok: true, json }
}

function validateAndMergeWorkflowEntry(
  wfSpec: NonNullable<LoadedArchetypesBundle['workflows'][number]['v2']>,
  rawEntry: Record<string, unknown>,
  priorEntry: Record<string, unknown> | null,
): { readonly ok: true; readonly entry: WorkflowOverrideEntry | null } | { readonly ok: false; readonly message: string } {
  for (const k of Object.keys(rawEntry)) {
    if (!ALLOWED_WF_OVERRIDE_KEYS.has(k)) {
      return { ok: false, message: `workflowOverrides 包含未允许的字段：${redactErrorText(k)}` }
    }
  }
  if (rawEntry.enabled === false) {
    return { ok: false, message: '不允许停用核心多角色核查流程' }
  }
  const merged: Record<string, unknown> = createNullProtoDict()
  if (priorEntry) {
    for (const [k, v] of Object.entries(priorEntry)) {
      if (ALLOWED_WF_OVERRIDE_KEYS.has(k) && k !== 'stepOverrides') merged[k] = v
    }
  }
  if (merged.enabled === false) {
    return { ok: false, message: '已有的 workflowOverrides 不允许停用核心多角色核查流程，请先撤销该手写覆盖' }
  }
  if (rawEntry.enabled !== undefined) {
    if (typeof rawEntry.enabled !== 'boolean') return { ok: false, message: 'enabled 必须是布尔值' }
    if (rawEntry.enabled === false) return { ok: false, message: '不允许停用核心多角色核查流程' }
    merged.enabled = rawEntry.enabled
  }
  if (rawEntry.humanApprovalBeforeStart !== undefined) {
    if (typeof rawEntry.humanApprovalBeforeStart !== 'boolean') return { ok: false, message: 'humanApprovalBeforeStart 必须是布尔值' }
    merged.humanApprovalBeforeStart = rawEntry.humanApprovalBeforeStart
  }
  if (rawEntry.humanApprovalBeforeEscalation !== undefined) {
    if (typeof rawEntry.humanApprovalBeforeEscalation !== 'boolean') return { ok: false, message: 'humanApprovalBeforeEscalation 必须是布尔值' }
    merged.humanApprovalBeforeEscalation = rawEntry.humanApprovalBeforeEscalation
  }

  const stepMap = new Map(wfSpec.steps.map((s) => [s.stepId, s]))
  const mergedStepOverrides: Record<string, Record<string, unknown>> = createNullProtoDict()
  if (priorEntry && isPlainRecord(priorEntry.stepOverrides)) {
    for (const [sid, sVal] of Object.entries(priorEntry.stepOverrides)) {
      if (stepMap.has(sid) && isPlainRecord(sVal)) {
        const clone = createNullProtoDict<unknown>()
        for (const [pk, pv] of Object.entries(sVal)) {
          if (!FORBIDDEN_DICT_KEYS.has(pk)) clone[pk] = pv
        }
        if (isPlainRecord(sVal.checkOverrides)) {
          const chkClone = createNullProtoDict<unknown>()
          for (const [ck, cv] of Object.entries(sVal.checkOverrides)) {
            if (!FORBIDDEN_DICT_KEYS.has(ck)) chkClone[ck] = cv
          }
          clone.checkOverrides = chkClone
        }
        mergedStepOverrides[sid] = clone
      }
    }
  }

  if (rawEntry.stepOverrides !== undefined) {
    if (!isPlainRecord(rawEntry.stepOverrides)) return { ok: false, message: 'stepOverrides 必须是对象' }
    for (const [stepId, rawStepOv] of Object.entries(rawEntry.stepOverrides)) {
      const stepSpec = stepMap.get(stepId)
      if (!stepSpec || !isPlainRecord(rawStepOv)) {
        return { ok: false, message: `stepOverrides 引用了不存在的步骤：${redactErrorText(stepId)}` }
      }
      for (const sk of Object.keys(rawStepOv)) {
        if (!ALLOWED_STEP_OVERRIDE_KEYS.has(sk)) {
          return { ok: false, message: `stepOverrides 包含未允许的字段：${redactErrorText(sk)}` }
        }
      }
      const nextStepOv = createNullProtoDict<unknown>()
      const priorStepOv = mergedStepOverrides[stepId]
      if (priorStepOv) {
        for (const [pk, pv] of Object.entries(priorStepOv)) {
          if (!FORBIDDEN_DICT_KEYS.has(pk)) nextStepOv[pk] = pv
        }
      }
      if (rawStepOv.enabled !== undefined) {
        if (typeof rawStepOv.enabled !== 'boolean') return { ok: false, message: 'step enabled 必须是布尔值' }
        nextStepOv.enabled = rawStepOv.enabled
      }
      if (rawStepOv.maxRetries !== undefined) {
        if (typeof rawStepOv.maxRetries !== 'number' || !Number.isSafeInteger(rawStepOv.maxRetries) || rawStepOv.maxRetries < 0 || rawStepOv.maxRetries > 1) {
          return { ok: false, message: 'step maxRetries 必须是 0..1 的整数' }
        }
        nextStepOv.maxRetries = rawStepOv.maxRetries
      }
      for (const extraKey of ['extraEntryChecks', 'extraExitChecks'] as const) {
        if (rawStepOv[extraKey] !== undefined) {
          if (!Array.isArray(rawStepOv[extraKey])) return { ok: false, message: `${extraKey} 必须是数组` }
          nextStepOv[extraKey] = rawStepOv[extraKey]
        }
      }
      if (rawStepOv.disabledCheckIds !== undefined) {
        if (!Array.isArray(rawStepOv.disabledCheckIds) || !rawStepOv.disabledCheckIds.every((v) => typeof v === 'string')) {
          return { ok: false, message: 'disabledCheckIds 必须是字符串数组' }
        }
        nextStepOv.disabledCheckIds = rawStepOv.disabledCheckIds
      }
      const baseChecks = new Map<string, { readonly onFail: string; readonly severity: string }>()
      for (const chk of [...stepSpec.entryGate.checks, ...stepSpec.exitGate.checks]) {
        baseChecks.set(chk.id, { onFail: chk.onFail, severity: chk.severity })
      }
      const nextCheckOvs = createNullProtoDict<unknown>()
      if (isPlainRecord(nextStepOv.checkOverrides)) {
        for (const [ck, cv] of Object.entries(nextStepOv.checkOverrides)) {
          if (!FORBIDDEN_DICT_KEYS.has(ck)) nextCheckOvs[ck] = cv
        }
      }

      if (rawStepOv.checkOverrides !== undefined) {
        if (!isPlainRecord(rawStepOv.checkOverrides)) return { ok: false, message: 'checkOverrides 必须是对象' }
        for (const [checkId, rawChkOv] of Object.entries(rawStepOv.checkOverrides)) {
          const baseChk = baseChecks.get(checkId)
          if (!baseChk || !isPlainRecord(rawChkOv)) {
            return { ok: false, message: `checkOverrides 引用了不存在的核查项：${redactErrorText(checkId)}` }
          }
          for (const ck of Object.keys(rawChkOv)) {
            if (!ALLOWED_CHECK_OVERRIDE_KEYS.has(ck)) {
              return { ok: false, message: `checkOverrides 包含未允许的字段：${redactErrorText(ck)}` }
            }
          }
          const priorChk = isPlainRecord(nextCheckOvs[checkId]) ? nextCheckOvs[checkId] as Record<string, unknown> : createNullProtoDict<unknown>()
          const mergedChk = createNullProtoDict<unknown>()
          for (const [pk, pv] of Object.entries(priorChk)) {
            if (!FORBIDDEN_DICT_KEYS.has(pk)) mergedChk[pk] = pv
          }
          if (rawChkOv.enabled !== undefined) {
            if (typeof rawChkOv.enabled !== 'boolean') return { ok: false, message: 'checkOverrides.enabled 必须是布尔值' }
            mergedChk.enabled = rawChkOv.enabled
          }
          if (rawChkOv.onFail !== undefined) mergedChk.onFail = rawChkOv.onFail
          if (rawChkOv.severity !== undefined) {
            if (rawChkOv.severity !== 'blocker' && rawChkOv.severity !== 'warn') {
              return { ok: false, message: 'checkOverrides.severity 必须是 blocker 或 warn' }
            }
            mergedChk.severity = rawChkOv.severity
          }
          if (rawChkOv.params !== undefined) {
            if (!isPlainRecord(rawChkOv.params)) return { ok: false, message: 'checkOverrides.params 必须是对象' }
            mergedChk.params = rawChkOv.params
          }
          const probe = applyWorkflowOverride(wfSpec, {
            stepOverrides: { [stepId]: { checkOverrides: { [checkId]: mergedChk } } },
          })
          if (probe.warnings.length > 0) {
            return { ok: false, message: `硬底线保护拦截：${probe.warnings[0]}` }
          }
          const pruned: Record<string, unknown> = { ...mergedChk }
          if (pruned.enabled === true) delete pruned.enabled
          if (pruned.onFail === baseChk.onFail) delete pruned.onFail
          if (pruned.severity === baseChk.severity) delete pruned.severity
          if (Object.keys(pruned).length === 0) delete nextCheckOvs[checkId]
          else nextCheckOvs[checkId] = pruned
        }
      }

      if (Object.keys(nextCheckOvs).length > 0) nextStepOv.checkOverrides = nextCheckOvs
      else delete nextStepOv.checkOverrides

      if (Object.keys(nextStepOv).length > 0) mergedStepOverrides[stepId] = nextStepOv
      else delete mergedStepOverrides[stepId]
    }
  }

  if (Object.keys(mergedStepOverrides).length > 0) merged.stepOverrides = mergedStepOverrides
  if (Object.keys(merged).length === 0) return { ok: true, entry: null }
  const applied = applyWorkflowOverride(wfSpec, merged as WorkflowOverrideEntry)
  if (applied.warnings.length > 0) {
    return { ok: false, message: `硬底线保护拦截：${applied.warnings[0]}` }
  }
  return { ok: true, entry: merged as WorkflowOverrideEntry }
}

export function validateWorkflowsPayload(
  archId: DealArchetypeId,
  raw: unknown,
  baseBp: DealArchetypeBlueprintRecord | undefined,
  baseLoaded: LoadedArchetypesBundle,
  prior: Record<string, unknown> | null,
): { readonly ok: true; readonly json: string } | { readonly ok: false; readonly message: string } {
  if (!isPlainRecord(raw)) return { ok: false, message: 'workflows 配置必须是对象' }
  const verErr = validateOptionalSchemaVersion(raw, 'workflows')
  if (verErr) return { ok: false, message: verErr }
  const allowedKeys = new Set(['schemaVersion', 'archetypeId', 'attach', 'detach', 'workflowOverrides'])
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) return { ok: false, message: 'workflows 包含未允许的字段' }
  }
  const wfById = new Map(baseLoaded.workflows.map((w) => [w.id, w]))
  const defaultWfSet = new Set(baseBp?.defaultWorkflowIds ?? [])
  const out: Record<string, unknown> = { schemaVersion: OVERRIDE_SCHEMA_VERSION, archetypeId: archId }

  const rawDetach = raw.detach !== undefined ? raw.detach : prior?.detach
  if (rawDetach !== undefined) {
    if (!Array.isArray(rawDetach)) return { ok: false, message: 'detach 必须是数组' }
    const detach: string[] = []
    for (const item of rawDetach) {
      if (typeof item !== 'string' || !SAFE_POLICY_ID_RE.test(item.trim())) return { ok: false, message: 'detach 含非法工作流 ID' }
      const id = item.trim()
      const wf = wfById.get(id)
      if (!workflowAppliesToArchetype(archId, wf, defaultWfSet)) {
        return { ok: false, message: `detach 引用了不属于本生意的流程：${redactErrorText(id)}` }
      }
      if (isCoreAnalyzeWorkflow(wf, defaultWfSet)) {
        return { ok: false, message: '不允许解绑本生意的核心多角色核查流程' }
      }
      if (!detach.includes(id)) detach.push(id)
    }
    if (detach.length > 0) out.detach = detach
  }

  const rawAttach = raw.attach !== undefined ? raw.attach : prior?.attach
  if (rawAttach !== undefined) {
    if (!Array.isArray(rawAttach)) return { ok: false, message: 'attach 必须是数组' }
    const attach: string[] = []
    for (const item of rawAttach) {
      if (typeof item !== 'string' || !SAFE_POLICY_ID_RE.test(item.trim()) || !wfById.has(item.trim())) {
        return { ok: false, message: 'attach 引用了未注册的工作流' }
      }
      const id = item.trim()
      if (!workflowAppliesToArchetype(archId, wfById.get(id), defaultWfSet)) {
        return { ok: false, message: `attach 引用了不适用于本生意的流程：${redactErrorText(id)}` }
      }
      if (!attach.includes(id)) attach.push(id)
    }
    if (attach.length > 0) out.attach = attach
  }

  const cleanOverrides: Record<string, WorkflowOverrideEntry> = createNullProtoDict()
  const priorWfOvs = prior && isPlainRecord(prior.workflowOverrides) ? prior.workflowOverrides : null
  if (priorWfOvs) {
    for (const [rawWfId, rawEntry] of Object.entries(priorWfOvs)) {
      const wfId = rawWfId.trim()
      const targetWf = wfById.get(wfId)
      if (targetWf?.v2 && workflowAppliesToArchetype(archId, targetWf, defaultWfSet) && isPlainRecord(rawEntry)) {
        const priorCheck = validateAndMergeWorkflowEntry(targetWf.v2, rawEntry, null)
        if (!priorCheck.ok) return priorCheck
        if (priorCheck.entry !== null) cleanOverrides[wfId] = priorCheck.entry
      }
    }
  }
  if (raw.workflowOverrides !== undefined) {
    if (!isPlainRecord(raw.workflowOverrides)) return { ok: false, message: 'workflowOverrides 必须是对象' }
    for (const [rawWfId, rawEntry] of Object.entries(raw.workflowOverrides)) {
      const wfId = rawWfId.trim()
      if (!SAFE_POLICY_ID_RE.test(wfId) || FORBIDDEN_DICT_KEYS.has(wfId) || !isPlainRecord(rawEntry)) {
        return { ok: false, message: 'workflowOverrides 包含非法条目' }
      }
      const targetWf = wfById.get(wfId)
      if (!targetWf || !targetWf.v2) {
        return { ok: false, message: 'workflowOverrides 引用了不存在或非 v2 的工作流' }
      }
      if (!workflowAppliesToArchetype(archId, targetWf, defaultWfSet)) {
        return { ok: false, message: `不允许跨生意修改其他流派的工作流：${redactErrorText(wfId)}` }
      }
      const priorEntry = priorWfOvs && isPlainRecord(priorWfOvs[wfId]) ? priorWfOvs[wfId] : null
      const mergedRes = validateAndMergeWorkflowEntry(targetWf.v2, rawEntry, priorEntry)
      if (!mergedRes.ok) return mergedRes
      if (mergedRes.entry === null) delete cleanOverrides[wfId]
      else cleanOverrides[wfId] = mergedRes.entry
    }
  }
  if (Object.keys(cleanOverrides).length > 0) out.workflowOverrides = cleanOverrides

  const json = `${JSON.stringify(out, null, 2)}\n`
  if (Buffer.byteLength(json, 'utf8') > MAX_OVERRIDE_BYTES) {
    return { ok: false, message: 'workflows 配置文件超过 5 MiB 安全上限' }
  }
  return { ok: true, json }
}
