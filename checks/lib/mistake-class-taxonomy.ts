/**
 * Shared closed `mistakeClass` taxonomy loader used by both `checks/rules/backlog.ts`
 * and `tools/governance/bugs.ts` so alias normalization and canonical validation
 * share a single source of truth.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const MISTAKE_CLASSES_REL = 'checks/rules/mistake-classes.json'

export interface MistakeClassTaxonomy {
  readonly effectiveFrom: string
  readonly canonical: ReadonlySet<string>
  readonly legacyAliases: Readonly<Record<string, string>>
}

export function loadMistakeClassTaxonomy(root: string): MistakeClassTaxonomy | null {
  const abs = join(root, MISTAKE_CLASSES_REL)
  if (!existsSync(abs)) return null
  const raw = JSON.parse(readFileSync(abs, 'utf8')) as {
    readonly effectiveFrom?: unknown
    readonly canonical?: unknown
    readonly legacyAliases?: unknown
  }
  const canonical = new Set<string>(
    Array.isArray(raw.canonical) ? raw.canonical.filter((s): s is string => typeof s === 'string' && s.trim() !== '') : [],
  )
  const legacyAliases: Record<string, string> = Object.create(null)
  if (raw.legacyAliases && typeof raw.legacyAliases === 'object' && !Array.isArray(raw.legacyAliases)) {
    for (const [alias, target] of Object.entries(raw.legacyAliases as Record<string, unknown>)) {
      if (typeof target === 'string' && canonical.has(target)) legacyAliases[alias] = target
    }
  }
  return {
    effectiveFrom: typeof raw.effectiveFrom === 'string' ? raw.effectiveFrom : '2026-12-26',
    canonical,
    legacyAliases,
  }
}

export function normalizeMistakeClass(raw: string, taxonomy: MistakeClassTaxonomy | null): string {
  if (!taxonomy) return raw
  if (taxonomy.canonical.has(raw)) return raw
  return Object.hasOwn(taxonomy.legacyAliases, raw) ? taxonomy.legacyAliases[raw] : raw
}
