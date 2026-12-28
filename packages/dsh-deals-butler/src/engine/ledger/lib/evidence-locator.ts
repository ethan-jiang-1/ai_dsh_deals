/**
 * Browser-safe discriminated union for structured evidence locators (V0.2-ready)
 * with fail-closed lexical validation and legacy display formatting.
 *
 * Zero `node:*` imports.
 */

export type EvidenceLocator =
  | {
      readonly kind: 'table'
      readonly file: string
      readonly row: number
      readonly tableName?: string
      readonly sheet?: string
      readonly columns?: readonly string[]
      readonly format?: 'csv' | 'xlsx'
    }
  | {
      readonly kind: 'document'
      readonly file: string
      readonly paragraph?: number
      readonly line?: number
      readonly charStart?: number
      readonly charEnd?: number
    }
  | {
      readonly kind: 'pdf-page'
      readonly file: string
      readonly page: number
      readonly bbox?: readonly [number, number, number, number]
      readonly excerptHash?: string
    }
  | {
      readonly kind: 'remote-excerpt'
      readonly file: string
      readonly provider: string
      readonly remoteKind: 'remote-table' | 'remote-document'
      readonly row?: number
      readonly paragraph?: number
      readonly sourceUri?: string
      readonly fetchedAt?: string
    }
  | {
      readonly kind: 'snapshot'
      readonly file: string
      readonly opportunityId: string
    }

export type EvidenceLocatorValidationResult =
  | { readonly ok: true; readonly locator: EvidenceLocator }
  | { readonly ok: false; readonly code: string; readonly reason: string }

function validateRelativeLocatorFile(file: string): EvidenceLocatorValidationResult | null {
  if (typeof file !== 'string' || file.trim() === '') {
    return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'locator file must be non-empty' }
  }
  if (file.includes('\0')) {
    return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'locator file must not contain NUL bytes' }
  }
  const normalized = file.replace(/\\/g, '/')
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized) || normalized.startsWith('//')) {
    return { ok: false, code: 'EVIDENCE_LOCATOR_TRAVERSAL', reason: 'locator file must be a relative path' }
  }
  const segments = normalized.split('/')
  if (segments.some((seg) => seg === '..')) {
    return { ok: false, code: 'EVIDENCE_LOCATOR_TRAVERSAL', reason: 'locator file must not contain .. traversal' }
  }
  return null
}

function isPositiveSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1
}

function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isValidHttpUri(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function validateEvidenceLocator(locator: unknown): EvidenceLocatorValidationResult {
  if (locator === null || typeof locator !== 'object' || Array.isArray(locator)) {
    return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'locator must be an object' }
  }
  const rec = locator as Record<string, unknown>
  if (typeof rec.file !== 'string') {
    return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'locator file must be a string' }
  }
  const fileErr = validateRelativeLocatorFile(rec.file)
  if (fileErr !== null) return fileErr

  switch (rec.kind) {
    case 'table': {
      if (!isPositiveSafeInt(rec.row)) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'table locator row must be integer >= 1' }
      }
      if (rec.format !== undefined && rec.format !== 'csv' && rec.format !== 'xlsx') {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'table locator format must be csv or xlsx' }
      }
      return { ok: true, locator: locator as EvidenceLocator }
    }
    case 'document': {
      if (rec.paragraph !== undefined && !isPositiveSafeInt(rec.paragraph)) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'document locator paragraph must be integer >= 1' }
      }
      if (rec.line !== undefined && !isPositiveSafeInt(rec.line)) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'document locator line must be integer >= 1' }
      }
      if (rec.charStart !== undefined && !isNonNegativeSafeInt(rec.charStart)) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'document locator charStart must be integer >= 0' }
      }
      if (rec.charEnd !== undefined && !isNonNegativeSafeInt(rec.charEnd)) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'document locator charEnd must be integer >= 0' }
      }
      if (
        typeof rec.charStart === 'number'
        && typeof rec.charEnd === 'number'
        && rec.charEnd < rec.charStart
      ) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'document locator charEnd must be >= charStart' }
      }
      return { ok: true, locator: locator as EvidenceLocator }
    }
    case 'pdf-page': {
      if (!isPositiveSafeInt(rec.page)) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'pdf-page locator page must be integer >= 1' }
      }
      if (rec.bbox !== undefined) {
        if (
          !Array.isArray(rec.bbox)
          || rec.bbox.length !== 4
          || !rec.bbox.every((n) => typeof n === 'number' && Number.isFinite(n))
        ) {
          return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'pdf-page bbox must be 4 finite numbers' }
        }
      }
      return { ok: true, locator: locator as EvidenceLocator }
    }
    case 'remote-excerpt': {
      if (typeof rec.provider !== 'string' || rec.provider.trim() === '') {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'remote-excerpt provider must be non-empty' }
      }
      if (rec.remoteKind !== 'remote-table' && rec.remoteKind !== 'remote-document') {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'remote-excerpt remoteKind invalid' }
      }
      if (rec.row !== undefined && !isPositiveSafeInt(rec.row)) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'remote-excerpt row must be integer >= 1' }
      }
      if (rec.paragraph !== undefined && !isPositiveSafeInt(rec.paragraph)) {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'remote-excerpt paragraph must be integer >= 1' }
      }
      if (rec.sourceUri !== undefined) {
        if (typeof rec.sourceUri !== 'string' || !isValidHttpUri(rec.sourceUri)) {
          return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'remote-excerpt sourceUri must use http or https' }
        }
      }
      return { ok: true, locator: locator as EvidenceLocator }
    }
    case 'snapshot': {
      if (typeof rec.opportunityId !== 'string' || rec.opportunityId.trim() === '') {
        return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: 'snapshot opportunityId must be non-empty' }
      }
      return { ok: true, locator: locator as EvidenceLocator }
    }
    default:
      return { ok: false, code: 'EVIDENCE_LOCATOR_INVALID', reason: `unknown locator kind: ${String(rec.kind)}` }
  }
}

export function assertValidEvidenceLocator(locator: unknown): EvidenceLocator {
  const checked = validateEvidenceLocator(locator)
  if (!checked.ok) {
    throw new Error(`${checked.code}: ${checked.reason}`)
  }
  return checked.locator
}

export function parseDocumentLocatorOffsets(locatorText: string | undefined): {
  readonly paragraph?: number
  readonly line?: number
} {
  if (typeof locatorText !== 'string' || locatorText.trim() === '') return {}
  const trimmed = locatorText.trim()
  const paragraphMatch = /^第\s*(\d+)\s*段$/.exec(trimmed)
  if (paragraphMatch) {
    const num = Number(paragraphMatch[1])
    if (Number.isSafeInteger(num) && num >= 1) return { paragraph: num }
  }
  const lineMatch = /^第\s*(\d+)\s*行$/.exec(trimmed)
  if (lineMatch) {
    const num = Number(lineMatch[1])
    if (Number.isSafeInteger(num) && num >= 1) return { line: num }
  }
  return {}
}

export function isEvidenceLocator(value: unknown): value is EvidenceLocator {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && typeof (value as { kind?: unknown }).kind === 'string' && typeof (value as { file?: unknown }).file === 'string'
}

export function formatLegacyEvidenceLocator(loc: EvidenceLocator): string {
  switch (loc.kind) {
    case 'table':
      return loc.format === 'xlsx' && loc.sheet
        ? `工作表「${loc.sheet}」第 ${loc.row} 行`
        : `第 ${loc.row} 行`
    case 'document':
      if (loc.paragraph !== undefined) return `第 ${loc.paragraph} 段`
      if (loc.line !== undefined) return `第 ${loc.line} 行`
      return ''
    case 'pdf-page':
      return `PDF 第 ${loc.page} 页`
    case 'remote-excerpt':
      if (loc.row !== undefined) return `第 ${loc.row} 行`
      if (loc.paragraph !== undefined) return `第 ${loc.paragraph} 段`
      return ''
    case 'snapshot':
      return `opportunities.${loc.opportunityId}`
  }
}
