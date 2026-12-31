/**
 * Shared strict validators for connector bindings, entity aliases, and L1 fetch caps.
 * Single source of truth consumed by store.ts, sync.ts, and Host connector routes.
 */
import type { EntityAliasEntry } from '../../connector-mapping.ts'
import { isProvablyReadOnlyToolName, isWriteVerbToolName } from '../../guard-policy.ts'
import type { DomainSyncBinding, SyncDomain } from './types.ts'

const VALID_SYNC_DOMAINS: ReadonlySet<string> = new Set([
  'opportunities',
  'contracts',
  'receivables',
  'quotes',
  'l1',
])

const QUALIFIED_MCP_TOOL_RE = /^mcp__([A-Za-z0-9_-]{1,32})__([A-Za-z0-9_.-]{1,128})$/
const SAFE_DOT_PATH_RE = /^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*$/
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

export function hasForbiddenKeyDeep(value: unknown, depth = 0): boolean {
  if (depth > 16 || value === null || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some((item) => hasForbiddenKeyDeep(item, depth + 1))
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) return true
    if (hasForbiddenKeyDeep((value as Record<string, unknown>)[key], depth + 1)) return true
  }
  return false
}

const hasForbiddenKeys = hasForbiddenKeyDeep

export function validateDomainBindings(
  raw: unknown,
): { readonly ok: true; readonly bindings: readonly DomainSyncBinding[] } | { readonly ok: false; readonly message: string } {
  if (!Array.isArray(raw) || raw.length > 16) {
    return { ok: false, message: '同步绑定必须是最多 16 项的数组' }
  }
  const out: DomainSyncBinding[] = []
  for (const item of raw) {
    if (!isPlainRecord(item) || hasForbiddenKeys(item)) {
      return { ok: false, message: '同步绑定条目格式无效或包含禁止键名' }
    }
    const domain = typeof item.domain === 'string' ? item.domain.trim() : ''
    if (!VALID_SYNC_DOMAINS.has(domain)) {
      return { ok: false, message: `不受支持的同步域：${domain || '空'}` }
    }
    const toolName = typeof item.toolName === 'string' ? item.toolName.trim() : ''
    const toolMatch = QUALIFIED_MCP_TOOL_RE.exec(toolName)
    if (!toolMatch || toolMatch[2] === 'load_tools' || isWriteVerbToolName(toolMatch[2]!) || !isProvablyReadOnlyToolName(toolName)) {
      return { ok: false, message: `同步绑定工具名非法或包含写动词：${toolName || '空'}` }
    }
    let unit: 'wan' | 'yuan' | undefined
    if (item.unit !== undefined) {
      if (item.unit !== 'wan' && item.unit !== 'yuan') {
        return { ok: false, message: '同步绑定金额单位仅允许 wan 或 yuan' }
      }
      unit = item.unit
    }
    let recordsPath: string | undefined
    if (item.recordsPath !== undefined) {
      if (typeof item.recordsPath !== 'string' || !SAFE_DOT_PATH_RE.test(item.recordsPath.trim())) {
        return { ok: false, message: '同步绑定 recordsPath 格式非法' }
      }
      recordsPath = item.recordsPath.trim()
    }
    let nextCursorPath: string | undefined
    if (item.nextCursorPath !== undefined) {
      if (typeof item.nextCursorPath !== 'string' || !SAFE_DOT_PATH_RE.test(item.nextCursorPath.trim())) {
        return { ok: false, message: '同步绑定 nextCursorPath 格式非法' }
      }
      nextCursorPath = item.nextCursorPath.trim()
    }
    let cursorParam: string | undefined
    if (item.cursorParam !== undefined) {
      if (typeof item.cursorParam !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(item.cursorParam.trim())) {
        return { ok: false, message: '同步绑定 cursorParam 格式非法' }
      }
      cursorParam = item.cursorParam.trim()
    }
    let fields: Record<string, string | null> | undefined
    if (item.fields !== undefined) {
      if (!isPlainRecord(item.fields)) {
        return { ok: false, message: '同步绑定 fields 必须是对象' }
      }
      const nextFields: Record<string, string | null> = Object.create(null)
      for (const [k, v] of Object.entries(item.fields)) {
        if (FORBIDDEN_KEYS.has(k)) return { ok: false, message: '同步绑定 fields 包含禁止键名' }
        if (v !== null && typeof v !== 'string') {
          return { ok: false, message: `同步绑定字段 ${k} 必须是字符串或 null` }
        }
        nextFields[k] = v
      }
      fields = nextFields
    }
    let stageMap: Record<string, string> | undefined
    if (item.stageMap !== undefined) {
      if (!isPlainRecord(item.stageMap)) {
        return { ok: false, message: '同步绑定 stageMap 必须是对象' }
      }
      const nextStage: Record<string, string> = Object.create(null)
      for (const [k, v] of Object.entries(item.stageMap)) {
        if (FORBIDDEN_KEYS.has(k) || typeof v !== 'string') {
          return { ok: false, message: '同步绑定 stageMap 格式非法' }
        }
        nextStage[k] = v
      }
      stageMap = nextStage
    }
    out.push({
      domain: domain as SyncDomain,
      toolName,
      ...(unit ? { unit } : {}),
      ...(recordsPath ? { recordsPath } : {}),
      ...(nextCursorPath ? { nextCursorPath } : {}),
      ...(cursorParam ? { cursorParam } : {}),
      ...(fields ? { fields } : {}),
      ...(stageMap ? { stageMap } : {}),
    })
  }
  return { ok: true, bindings: out }
}

export function validateAliases(
  raw: unknown,
): { readonly ok: true; readonly aliases: readonly EntityAliasEntry[] } | { readonly ok: false; readonly message: string } {
  if (!Array.isArray(raw) || raw.length > 500) {
    return { ok: false, message: '实体别名列表必须是最多 500 项的数组' }
  }
  const out: EntityAliasEntry[] = []
  for (const item of raw) {
    if (!isPlainRecord(item) || hasForbiddenKeys(item)) {
      return { ok: false, message: '实体别名条目格式无效' }
    }
    const alias = typeof item.alias === 'string' ? item.alias.trim() : ''
    const entityId = typeof item.entityId === 'string' ? item.entityId.trim() : ''
    if (alias === '' || entityId === '' || alias.length > 128 || entityId.length > 64) {
      return { ok: false, message: '实体别名缺少有效的 alias 或 entityId' }
    }
    out.push({ alias, entityId, confirmed: item.confirmed === true })
  }
  return { ok: true, aliases: out }
}

export function validateL1Caps(
  raw: unknown,
): { readonly ok: true; readonly l1Caps: { readonly maxDays?: number; readonly maxSegmentsPerDeal?: number; readonly maxBytesPerDeal?: number } } | { readonly ok: false; readonly message: string } {
  if (!isPlainRecord(raw) || hasForbiddenKeys(raw)) {
    return { ok: false, message: 'L1 封顶配置格式无效' }
  }
  const pickInt = (val: unknown, min: number, max: number): number | undefined | null => {
    if (val === undefined) return undefined
    if (typeof val !== 'number' || !Number.isSafeInteger(val) || val < min || val > max) return null
    return val
  }
  const maxDays = pickInt(raw.maxDays, 1, 365)
  const maxSegmentsPerDeal = pickInt(raw.maxSegmentsPerDeal, 1, 50)
  const maxBytesPerDeal = pickInt(raw.maxBytesPerDeal, 1024, 10 * 1024 * 1024)
  if (maxDays === null || maxSegmentsPerDeal === null || maxBytesPerDeal === null) {
    return { ok: false, message: 'L1 封顶配置数值超出合法范围' }
  }
  return {
    ok: true,
    l1Caps: {
      ...(maxDays !== undefined ? { maxDays } : {}),
      ...(maxSegmentsPerDeal !== undefined ? { maxSegmentsPerDeal } : {}),
      ...(maxBytesPerDeal !== undefined ? { maxBytesPerDeal } : {}),
    },
  }
}
