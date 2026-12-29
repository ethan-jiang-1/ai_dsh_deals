/**
 * Node-only workspace file enumeration, symlink-safe evidence scope
 * containment, evidence pre-verification, and history-policy helpers.
 */
import { lstatSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { isPlainRecord, type DealUnknown } from '../../deal-economics-core.ts'
import { createEvidenceChecker, evidenceIdOf } from '../../ledger/evidence.ts'
import { normalizeCanonicalDealInput } from '../../policy/values.ts'
import { inspectHistoryBaseline, type HistoryBaseline, type QuoteRules } from '../../quote-core.ts'
import { loadRules } from '../../rules.ts'
import { confineRootDirSync, isPathInside, realpathInsideSync } from '../../safe-path.ts'
import { rememberSessionEvidence } from '../../session-evidence.ts'
import type { EvidenceRefCandidate, EvidenceVerifyOutcome } from './gates.ts'

export const MAX_META_CHIPS = 12
export const MAX_META_EXCERPT = 160

export interface VerifiedChip {
  readonly evidenceId: string
  readonly kind: string
  readonly file: string
  readonly locator: string
  readonly excerpt: string
  readonly verified: boolean
}

export function listWorkspaceSourceFiles(dataDir: string): string[] {
  let realRoot: string
  try {
    realRoot = confineRootDirSync(dataDir)
  } catch {
    return []
  }
  const out: string[] = []
  const walk = (absDir: string) => {
    if (!isPathInside(realRoot, absDir)) return
    let entries: string[]
    try {
      entries = readdirSync(absDir).sort()
    } catch {
      return
    }
    for (const name of entries) {
      if (name.startsWith('.') || name === '定制叠加' || name === '快照') continue
      const absPath = join(absDir, name)
      if (!isPathInside(realRoot, absPath)) continue
      let lst
      try {
        lst = lstatSync(absPath)
      } catch {
        continue
      }
      if (lst.isSymbolicLink()) continue
      let realEntry: string
      try {
        realEntry = realpathInsideSync(realRoot, absPath)
      } catch {
        continue
      }
      if (lst.isDirectory()) {
        walk(realEntry)
      } else if (lst.isFile()) {
        const rel = relative(realRoot, realEntry).split(sep).join('/')
        if (rel) out.push(rel)
      }
    }
  }
  walk(realRoot)
  return out
}

function collectEvidenceRefCandidates(value: unknown, out: EvidenceRefCandidate[] = [], seen = new Set<object>()): EvidenceRefCandidate[] {
  if (Array.isArray(value)) {
    for (const item of value) collectEvidenceRefCandidates(item, out, seen)
    return out
  }
  if (!isPlainRecord(value) || seen.has(value)) return out
  seen.add(value)
  if (typeof value.file === 'string' && typeof value.excerpt === 'string') {
    out.push({
      file: value.file.trim(),
      excerpt: value.excerpt.trim(),
      ...(typeof value.locator === 'string' ? { locator: value.locator.trim() } : {}),
    })
  }
  for (const child of Object.values(value)) {
    collectEvidenceRefCandidates(child, out, seen)
  }
  return out
}

function refKey(ref: EvidenceRefCandidate): string {
  return `${String(ref.file ?? '').trim()}\u0000${String(ref.excerpt ?? '').trim()}`
}

export async function preVerifyStepEvidence(
  dataDir: string,
  stepOutput: unknown,
  chipsOut: VerifiedChip[],
  chipIds: Set<string>,
): Promise<(ref: EvidenceRefCandidate) => EvidenceVerifyOutcome> {
  const checker = createEvidenceChecker(dataDir)
  const candidates = collectEvidenceRefCandidates(stepOutput)
  const cache = new Map<string, EvidenceVerifyOutcome>()
  for (const cand of candidates) {
    const key = refKey(cand)
    if (cache.has(key)) continue
    const checked = await checker.check({ file: cand.file, excerpt: cand.excerpt })
    const outcome: EvidenceVerifyOutcome = {
      verified: checked.verified,
      ...(checked.reason ? { reason: checked.reason } : {}),
    }
    cache.set(key, outcome)
    const evObj = {
      kind: 'document' as const,
      file: cand.file,
      locator: cand.locator ?? '',
      excerpt: cand.excerpt,
      verified: checked.verified,
    }
    const evidenceId = evidenceIdOf(evObj)
    rememberSessionEvidence(dataDir, { ...evObj, evidenceId })

    if (!chipIds.has(evidenceId) && chipsOut.length < MAX_META_CHIPS) {
      chipIds.add(evidenceId)
      const clipped = cand.excerpt.replace(/\s+/g, ' ').trim()
      chipsOut.push({
        evidenceId,
        kind: 'document',
        file: cand.file,
        locator: cand.locator ?? '',
        excerpt: clipped.length <= MAX_META_EXCERPT ? clipped : `${clipped.slice(0, MAX_META_EXCERPT - 1)}…`,
        verified: checked.verified,
      })
    }
  }
  return (ref) => cache.get(refKey(ref)) ?? { verified: false, reason: '未在当前步骤预检原文缓存中命中' }
}

/**
 * Make a workflow `dealInput` satisfy the same optional-field contract as
 * `deals_analyze_deal` (customer/asOf/unknowns/evidence optional) and resolve
 * canonical archetype aliases top-level + in composite subPackages.
 */
export function normalizeWorkflowDealInput(raw: unknown, fallbackAsOf: string): unknown {
  return normalizeCanonicalDealInput(raw, fallbackAsOf)
}

function injectHistoryPolicyIntoFixedDelivery(
  fd: unknown,
  policy: { readonly minHistoricalSamples: number; readonly historyDeviationThresholdBps: number },
): unknown {
  if (!isPlainRecord(fd)) return fd
  const rules = isPlainRecord(fd.rules) ? { ...fd.rules } : {}
  rules.minHistoricalSamples = policy.minHistoricalSamples
  rules.historyDeviationThresholdBps = policy.historyDeviationThresholdBps
  return { ...fd, rules }
}

export async function loadWorkspaceHistoryPolicy(dataDir: string): Promise<{
  readonly minHistoricalSamples: number
  readonly historyDeviationThresholdBps: number
} | undefined> {
  const loaded = await loadRules(dataDir)
  const quote = loaded.rules?.quote
  if (!quote) return undefined
  return {
    minHistoricalSamples: quote.minHistoricalSamples,
    historyDeviationThresholdBps: quote.historyDeviationThresholdBps,
  }
}

export function applyWorkspaceHistoryPolicy(
  dealInput: unknown,
  policy: { readonly minHistoricalSamples: number; readonly historyDeviationThresholdBps: number } | undefined,
): unknown {
  if (!policy || !isPlainRecord(dealInput)) return dealInput
  const next: Record<string, unknown> = { ...dealInput }
  if (isPlainRecord(next.fixedDelivery)) {
    next.fixedDelivery = injectHistoryPolicyIntoFixedDelivery(next.fixedDelivery, policy)
  }
  if (isPlainRecord(next.composite) && Array.isArray(next.composite.subPackages)) {
    next.composite = {
      ...next.composite,
      subPackages: next.composite.subPackages.map((rawSp) => {
        if (!isPlainRecord(rawSp) || !isPlainRecord(rawSp.fixedDelivery)) return rawSp
        return { ...rawSp, fixedDelivery: injectHistoryPolicyIntoFixedDelivery(rawSp.fixedDelivery, policy) }
      }),
    }
  }
  return next
}

export function pushHistoryBaselineUnknowns(dealInput: unknown, unknowns: DealUnknown[]): void {
  if (!isPlainRecord(dealInput)) return
  const seen = new Set(unknowns.map((item) => `${item.item}\u0000${item.reason}`))
  const push = (unknown: DealUnknown | null) => {
    if (!unknown) return
    const key = `${unknown.item}\u0000${unknown.reason}`
    if (seen.has(key)) return
    seen.add(key)
    unknowns.push(unknown)
  }
  if (isPlainRecord(dealInput.fixedDelivery)) {
    const inspection = inspectHistoryBaseline(
      (dealInput.fixedDelivery.historyBaseline ?? null) as HistoryBaseline | null,
      isPlainRecord(dealInput.fixedDelivery.rules) ? dealInput.fixedDelivery.rules as Pick<QuoteRules, 'minHistoricalSamples' | 'historyDeviationThresholdBps'> : null,
    )
    push(inspection.unknown)
  }
  if (isPlainRecord(dealInput.composite) && Array.isArray(dealInput.composite.subPackages)) {
    for (const rawSp of dealInput.composite.subPackages) {
      if (!isPlainRecord(rawSp) || !isPlainRecord(rawSp.fixedDelivery)) continue
      const inspection = inspectHistoryBaseline(
        (rawSp.fixedDelivery.historyBaseline ?? null) as HistoryBaseline | null,
        isPlainRecord(rawSp.fixedDelivery.rules) ? rawSp.fixedDelivery.rules as Pick<QuoteRules, 'minHistoricalSamples' | 'historyDeviationThresholdBps'> : null,
      )
      push(inspection.unknown)
    }
  }
}

function resolveNearestRealPath(absPath: string): string {
  const full = resolve(absPath)
  let current = full
  const missing: string[] = []
  while (true) {
    try {
      const real = realpathSync(current)
      return missing.length === 0 ? real : join(real, ...missing.reverse())
    } catch {
      const parent = dirname(current)
      if (parent === current) return full
      missing.push(relative(parent, current))
      current = parent
    }
  }
}

export function isEvidencePathAllowedByScopes(
  targetAbsPath: string,
  dataDir: string,
  allowedScopes: readonly string[],
): boolean {
  if (allowedScopes.length === 0) return false
  const realTarget = resolveNearestRealPath(targetAbsPath)
  const realDataDir = resolveNearestRealPath(dataDir)
  if (!isPathInside(realDataDir, realTarget)) return false
  for (const rawScope of allowedScopes) {
    const scopeNorm = rawScope.replace(/\\/g, '/').replace(/\/+$/g, '')
    if (!scopeNorm || scopeNorm === '.' || scopeNorm.split('/').some((seg) => seg === '..' || seg === '.')) continue
    const scopeAbs = resolve(realDataDir, scopeNorm)
    if (scopeAbs === realDataDir) continue
    if (isPathInside(scopeAbs, realTarget)) return true
  }
  return false
}
