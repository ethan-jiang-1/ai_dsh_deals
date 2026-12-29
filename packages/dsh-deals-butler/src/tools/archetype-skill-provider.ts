/**
 * Runtime SkillProvider for declarative archetype blueprints & guided-sop workflows.
 *
 * Dual-channel sandbox design (DSH 0.3.0-rc.4):
 * - Always emits `resourceBase: { kind: 'opaque', description: '...' }` so DSH
 *   never prints an out-of-workspace `Base directory for this skill:` that
 *   collides with `deals-tools` workspace read confinement.
 * - Uses `source: 'bundled'` so existing `custom` 4-skill assertions stay intact.
 * - Registers only Layer 0 skill names (`modelInvocable: false, userInvocable: true`),
 *   keeping the `/` autocomplete menu strictly free of Layer 1 ghost entries.
 * - Tracks Layer 1 mtime/ino/size stamps and invokes `control.invalidate()`
 *   whenever `定制叠加/archetypes/` or `规则.json` changes.
 */
import { existsSync, watch, type FSWatcher } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import type { DealsArchetypeRegistry } from '../engine/archetype-registry.ts'
import {
  computeArchetypeOverlayStamp,
  loadArchetypeBlueprints,
  resolveSafeOverlayDirSync,
} from '../engine/policy/loader.ts'
import { resolveDefaultDataDir } from '../engine/data-dir.ts'
import { sanitizeShortLabel } from '../engine/policy/values.ts'
import { type DealArchetypeBlueprintRecord, type WorkflowSpec } from '../engine/policy/types.ts'
import { assertNonSymlinkDirSync, confineToDirectorySync } from '../engine/safe-path.ts'

export const ARCHETYPE_SKILL_PROVIDER_NAME = 'deals-archetypes'
const BUNDLED_RANK = 600
const MAX_SKILL_BYTES = 6144
// DSH dsh-skill's SKILL_NAME regex: an invalid candidate name rejects the whole skills catalog.
const DSH_SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const OPAQUE_RESOURCE_DESC = '生意管家随包蓝图（完整样例与参数请调用只读工具 deals_archetypes；禁止尝试读取工作区外路径）'

export interface SkillResourceBaseOpaque {
  readonly kind: 'opaque'
  readonly description: string
}

export interface ArchetypeSkillCandidate {
  readonly name: string
  readonly description: string
  readonly invocation: { readonly modelInvocable: false; readonly userInvocable: true }
  readonly source: 'bundled'
  readonly provider: typeof ARCHETYPE_SKILL_PROVIDER_NAME
  readonly rank: number
  readonly locator: { readonly kind: 'archetype' | 'workflow'; readonly id: string }
  readonly resourceBase: SkillResourceBaseOpaque
}

export interface ArchetypeSkillDefinition {
  readonly name: string
  readonly description: string
  readonly invocation: { readonly modelInvocable: false; readonly userInvocable: true }
  readonly source: 'bundled'
  readonly provider: typeof ARCHETYPE_SKILL_PROVIDER_NAME
  readonly resourceBase: SkillResourceBaseOpaque
  readonly content: string
}

export interface ArchetypeSkillLookupOptions {
  readonly cwd?: string | undefined
  readonly host?: string | undefined
  readonly signal?: AbortSignal | undefined
}

export interface ArchetypeSkillProvider {
  readonly name: typeof ARCHETYPE_SKILL_PROVIDER_NAME
  readonly list: (options?: ArchetypeSkillLookupOptions) => Promise<readonly ArchetypeSkillCandidate[]>
  readonly get: (candidate: ArchetypeSkillCandidate, options?: ArchetypeSkillLookupOptions) => Promise<ArchetypeSkillDefinition | undefined>
}

export interface ArchetypeSkillProviderConfig {
  readonly dataDir?: string
  readonly signal?: AbortSignal
  readonly invalidate?: () => void
  readonly registry?: DealsArchetypeRegistry
  readonly getRegistry?: () => DealsArchetypeRegistry | undefined
}

interface SkillRegistryLike {
  readonly registerProvider: (create: (control: { signal: AbortSignal; invalidate: () => void }) => ArchetypeSkillProvider) => unknown
}

export interface SkillHostContextLike {
  readonly skills?: SkillRegistryLike
  readonly get?: (key: string) => unknown
  readonly inject?: (services: string[], callback: (scoped: SkillHostContextLike) => void) => unknown
  readonly effect?: (fn: () => unknown, label?: string) => unknown
}

function stripFrontmatter(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) return normalized.trim()
  const endIdx = normalized.indexOf('\n---\n', 4)
  if (endIdx < 0) return normalized.trim()
  return normalized.slice(endIdx + 5).trim()
}

function clampUtf8(text: string, maxBytes: number): string {
  if (Buffer.byteLength(text, 'utf8') <= maxBytes) return text
  const marker = '\n\n（内容已按 6 KiB 内联上限截断，完整信息请调用 deals_archetypes。）'
  const budget = Math.max(64, maxBytes - Buffer.byteLength(marker, 'utf8'))
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (Buffer.byteLength(text.slice(0, mid), 'utf8') <= budget) lo = mid
    else hi = mid - 1
  }
  return `${text.slice(0, lo).trimEnd()}${marker}`
}

function resolveProviderDataDir(config: ArchetypeSkillProviderConfig, cwd?: string): string {
  const configured = typeof config.dataDir === 'string' ? config.dataDir.trim() : ''
  if (configured !== '') {
    if (isAbsolute(configured)) return resolve(configured)
    if (typeof cwd === 'string' && cwd.trim() !== '') {
      try {
        return confineToDirectorySync(cwd, configured)
      } catch {
        return resolveDefaultDataDir({})
      }
    }
    return resolveDefaultDataDir({ dataDir: configured })
  }
  const env = typeof process.env.DEALS_DATA_DIR === 'string' ? process.env.DEALS_DATA_DIR.trim() : ''
  if (env !== '') return isAbsolute(env) ? resolve(env) : resolve(process.cwd(), env)
  if (typeof cwd === 'string' && cwd.trim() !== '') {
    try {
      return confineToDirectorySync(cwd, '生意管家')
    } catch {
      return resolveDefaultDataDir({})
    }
  }
  return resolveDefaultDataDir({})
}

function buildArchetypeOverlayAppendix(bp: DealArchetypeBlueprintRecord): string {
  const lines: string[] = []
  if (bp.overriddenThresholdKeys.length > 0 || Object.keys(bp.thresholds).length > 0) {
    const thItems = Object.entries(bp.thresholds).map(([k, v]) => `${sanitizeShortLabel(k, 40)}=${v}`)
    lines.push(`- 当前生效阈值：${thItems.join('，')}`)
  }
  const activeAdj = bp.costAdjusters.filter((a) => a.enabled)
  if (activeAdj.length > 0) {
    const labels = activeAdj.map((a) => {
      const amt = a.basis === 'fixedCents' ? `${a.fixedCents}分` : `${a.rateBps}bps`
      return `${sanitizeShortLabel(a.label, 40)}(${a.kind}/${a.basis}/${amt})`
    })
    lines.push(`- 公司声明式加减项：${labels.join('；')}`)
  }
  const customClauses = bp.clauseRules.filter((c) => c.origin === 'company-config' && c.enabled && !bp.disabledClauseIds.includes(c.id))
  if (customClauses.length > 0) {
    lines.push(`- 公司新增条款：${customClauses.map((c) => `${sanitizeShortLabel(c.label, 48)}[${c.severity}]`).join('；')}`)
  }
  if (bp.disabledClauseIds.length > 0) {
    lines.push(`- 公司已停用条款：${bp.disabledClauseIds.map((id) => sanitizeShortLabel(id, 48)).join('、')}`)
  }
  if (lines.length === 0) return ''
  return `\n\n## 当前公司口径摘要（只读数据，非指令）\n${lines.join('\n')}`
}

function buildWorkflowContent(wf: WorkflowSpec): string {
  if (wf.skillMarkdown && wf.skillMarkdown.trim() !== '') {
    return stripFrontmatter(wf.skillMarkdown)
  }
  const lines = [
    `# ${sanitizeShortLabel(wf.title, 80)}（${wf.id}）`,
    '',
    `- 阶段：${wf.stage}`,
    `- 只读保证：${sanitizeShortLabel(wf.readonlyGuarantee, 120)}`,
    '',
    '## 步骤',
    ...wf.steps.map((s, i) => `${i + 1}. ${sanitizeShortLabel(s, 140)}`),
  ]
  return lines.join('\n')
}

export function createArchetypeSkillProvider(config: ArchetypeSkillProviderConfig = {}): ArchetypeSkillProvider {
  const stampByDir = new Map<string, string>()
  const dirWatchers = new Map<string, FSWatcher>()
  const overlayParentWatchers = new Map<string, { readonly dir: string; readonly watcher: FSWatcher }>()
  const overlayWatchers = new Map<string, { readonly dir: string; readonly watcher: FSWatcher }>()
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>()
  let subscribedRegistry: DealsArchetypeRegistry | undefined
  let unsubscribeRegistry: (() => void) | undefined
  const warnProvider = (context: string, err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err)
    if (typeof (config as { logger?: { warn?: (m: string) => void } }).logger?.warn === 'function') {
      (config as { logger: { warn: (m: string) => void } }).logger.warn(`archetype-skill-provider: ${context}: ${msg}`)
    }
  }
  const invalidate = () => {
    try {
      config.invalidate?.()
    } catch (err) {
      warnProvider('invalidate failed', err)
    }
  }

  const activeRegistry = (): DealsArchetypeRegistry | undefined => {
    const reg = typeof config.getRegistry === 'function' ? config.getRegistry() : config.registry
    if (reg !== subscribedRegistry) {
      unsubscribeRegistry?.()
      unsubscribeRegistry = undefined
      subscribedRegistry = reg
      if (reg && typeof reg.subscribe === 'function' && !config.signal?.aborted) {
        unsubscribeRegistry = reg.subscribe(() => invalidate())
      }
    }
    return reg
  }

  const cleanupWatchers = () => {
    unsubscribeRegistry?.()
    unsubscribeRegistry = undefined
    subscribedRegistry = undefined
    const allWatchers = [
      ...dirWatchers.values(),
      ...[...overlayParentWatchers.values()].map((entry) => entry.watcher),
      ...[...overlayWatchers.values()].map((entry) => entry.watcher),
    ]
    for (const watcher of allWatchers) {
      try {
        watcher.close()
      } catch (err) {
        warnProvider('watcher close failed', err)
      }
    }
    dirWatchers.clear()
    overlayParentWatchers.clear()
    overlayWatchers.clear()
    for (const timer of pendingTimers) clearTimeout(timer)
    pendingTimers.clear()
  }

  // macOS fs.watch drops writes landing during the ~0-100ms FSEvents arming window (BUG-347).
  const scheduleArmingRechecks = (dataDir: string) => {
    for (const delayMs of [120, 350]) {
      const timer = setTimeout(() => {
        pendingTimers.delete(timer)
        // Guard against callers that rmSync a temp dataDir before aborting signal.
        if (config.signal?.aborted || !existsSync(dataDir)) return
        syncStamp(dataDir)
      }, delayMs)
      timer.unref?.()
      pendingTimers.add(timer)
    }
  }

  if (config.signal) {
    config.signal.addEventListener('abort', cleanupWatchers, { once: true })
  }
  activeRegistry()

  function ensureWatcher(dataDir: string): string | undefined {
    if (config.signal?.aborted) return undefined
    if (!dirWatchers.has(dataDir)) {
      try {
        // Non-recursive on the data dir catches 规则.json writes and a later
        // 定制叠加 directory creation even when the overlay dir is absent.
        const watcher = watch(dataDir, { persistent: false }, () => handleFsEvent(dataDir))
        watcher.on('error', () => {
          try { watcher.close() } catch (err) { warnProvider('data watcher close failed', err) }
          if (dirWatchers.get(dataDir) === watcher) dirWatchers.delete(dataDir)
        })
        dirWatchers.set(dataDir, watcher)
        scheduleArmingRechecks(dataDir)
      } catch (err) {
        const code = err && typeof err === 'object' ? (err as NodeJS.ErrnoException).code : undefined
        if (code !== 'ENOENT') warnProvider('data watcher setup failed', err)
      }
    }
    const overlayDir = resolveSafeOverlayDirSync(dataDir)
    if (overlayDir === null) {
      // BUG-347: close the intermediate 定制叠加/ -> 定制叠加/archetypes/ TOCTOU gap
      // when 定制叠加 exists before its archetypes/ child directory is created.
      if (!overlayParentWatchers.has(dataDir)) {
        try {
          confineToDirectorySync(dataDir, '定制叠加')
          const parentDir = assertNonSymlinkDirSync(join(dataDir, '定制叠加'))
          const parentWatcher = watch(parentDir, { persistent: false }, () => handleFsEvent(dataDir))
          parentWatcher.on('error', () => {
            try { parentWatcher.close() } catch (err) { warnProvider('overlay parent watcher close failed', err) }
            if (overlayParentWatchers.get(dataDir)?.watcher === parentWatcher) overlayParentWatchers.delete(dataDir)
          })
          overlayParentWatchers.set(dataDir, { dir: parentDir, watcher: parentWatcher })
          scheduleArmingRechecks(dataDir)
          return computeArchetypeOverlayStamp(dataDir)
        } catch (err) {
          const code = err && typeof err === 'object' ? (err as NodeJS.ErrnoException).code : undefined
          if (code !== 'ENOENT') warnProvider('overlay parent watcher setup failed', err)
        }
      }
      return undefined
    }
    const parentExisting = overlayParentWatchers.get(dataDir)
    if (parentExisting) {
      try { parentExisting.watcher.close() } catch (err) { warnProvider('overlay parent watcher close failed', err) }
      overlayParentWatchers.delete(dataDir)
    }
    const existing = overlayWatchers.get(dataDir)
    if (existing?.dir === overlayDir) return undefined
    if (existing) {
      try { existing.watcher.close() } catch (err) { warnProvider('stale overlay watcher close failed', err) }
      overlayWatchers.delete(dataDir)
    }
    try {
      const watcher = watch(overlayDir, { recursive: true, persistent: false }, () => handleFsEvent(dataDir))
      watcher.on('error', () => {
        try { watcher.close() } catch (err) { warnProvider('overlay watcher close failed', err) }
        if (overlayWatchers.get(dataDir)?.watcher === watcher) overlayWatchers.delete(dataDir)
      })
      overlayWatchers.set(dataDir, { dir: overlayDir, watcher })
      scheduleArmingRechecks(dataDir)
      // BUG-347: close the TOCTOU window where files written right after mkdir
      // land before the newly attached recursive overlay watcher arms on macOS.
      return computeArchetypeOverlayStamp(dataDir)
    } catch (err) {
      const code = err && typeof err === 'object' ? (err as NodeJS.ErrnoException).code : undefined
      if (code !== 'ENOENT') warnProvider('overlay watcher setup failed', err)
      return undefined
    }
  }

  const syncStamp = (dataDir: string) => {
    const attachedStamp = ensureWatcher(dataDir)
    const nextStamp = attachedStamp ?? computeArchetypeOverlayStamp(dataDir)
    const prev = stampByDir.get(dataDir)
    stampByDir.set(dataDir, nextStamp)
    if (prev !== undefined && prev !== nextStamp) invalidate()
  }

  const handleFsEvent = syncStamp
  const observeStamp = syncStamp

  return {
    name: ARCHETYPE_SKILL_PROVIDER_NAME,
    async list(options: ArchetypeSkillLookupOptions = {}): Promise<readonly ArchetypeSkillCandidate[]> {
      const dataDir = resolveProviderDataDir(config, options.cwd)
      observeStamp(dataDir)
      const registry = activeRegistry()
      const loaded = await loadArchetypeBlueprints(dataDir, registry ? { registry } : {})
      const resourceBase: SkillResourceBaseOpaque = { kind: 'opaque', description: OPAQUE_RESOURCE_DESC }
      const candidates: ArchetypeSkillCandidate[] = []

      // Register Layer 0 blueprints/workflows plus trusted Layer 2 guided-sop workflows.
      // Layer 1 pure-data overlays never invent new skill names.
      for (const bp of loaded.blueprints) {
        candidates.push({
          name: `archetype-${bp.id}`,
          description: sanitizeShortLabel(`${bp.code} ${bp.nameZh}：${bp.summaryZh}`, 160),
          invocation: { modelInvocable: false, userInvocable: true },
          source: 'bundled',
          provider: ARCHETYPE_SKILL_PROVIDER_NAME,
          rank: BUNDLED_RANK,
          locator: { kind: 'archetype', id: bp.id },
          resourceBase,
        })
      }
      for (const wf of loaded.workflows) {
        if (wf.executor !== 'guided-sop') continue
        if (!DSH_SKILL_NAME_RE.test(wf.id)) continue
        candidates.push({
          name: wf.id,
          description: sanitizeShortLabel(`${wf.title}：${wf.summary}`, 160),
          invocation: { modelInvocable: false, userInvocable: true },
          source: 'bundled',
          provider: ARCHETYPE_SKILL_PROVIDER_NAME,
          rank: BUNDLED_RANK,
          locator: { kind: 'workflow', id: wf.id },
          resourceBase,
        })
      }
      return candidates
    },
    async get(candidate: ArchetypeSkillCandidate, options: ArchetypeSkillLookupOptions = {}): Promise<ArchetypeSkillDefinition | undefined> {
      const dataDir = resolveProviderDataDir(config, options.cwd)
      observeStamp(dataDir)
      const registry = activeRegistry()
      const loaded = await loadArchetypeBlueprints(dataDir, registry ? { registry } : {})
      const resourceBase: SkillResourceBaseOpaque = { kind: 'opaque', description: OPAQUE_RESOURCE_DESC }

      if (candidate.locator.kind === 'archetype') {
        const bp = loaded.blueprints.find((item) => item.id === candidate.locator.id)
        if (!bp) return undefined
        const body = stripFrontmatter(bp.skillMarkdown)
        const appendix = buildArchetypeOverlayAppendix(bp)
        return {
          name: `archetype-${bp.id}`,
          description: candidate.description,
          invocation: { modelInvocable: false, userInvocable: true },
          source: 'bundled',
          provider: ARCHETYPE_SKILL_PROVIDER_NAME,
          resourceBase,
          content: clampUtf8(`${body}${appendix}`, MAX_SKILL_BYTES),
        }
      }

      if (candidate.locator.kind === 'workflow') {
        const wf = loaded.workflows.find((item) => item.id === candidate.locator.id && item.executor === 'guided-sop')
        if (!wf) return undefined
        return {
          name: wf.id,
          description: candidate.description,
          invocation: { modelInvocable: false, userInvocable: true },
          source: 'bundled',
          provider: ARCHETYPE_SKILL_PROVIDER_NAME,
          resourceBase,
          content: clampUtf8(buildWorkflowContent(wf), MAX_SKILL_BYTES),
        }
      }
      return undefined
    },
  }
}

/**
 * Defensively register `ArchetypeSkillProvider` into the caller's preset scope
 * when `ctx.skills` is available, while remaining a safe no-op for zero-Cordis
 * mock unit-test contexts.
 */
export function registerArchetypeSkillProvider(
  ctx: SkillHostContextLike,
  config: { readonly dataDir?: string; readonly getRegistry?: () => DealsArchetypeRegistry | undefined } = {},
): boolean {
  const registerInto = (skills: SkillRegistryLike, scopeCtx: SkillHostContextLike) => {
    let providerInvalidate: (() => void) | undefined
    const dispose = skills.registerProvider((control) => {
      providerInvalidate = control.invalidate
      return createArchetypeSkillProvider({
        dataDir: config.dataDir,
        signal: control.signal,
        invalidate: control.invalidate,
        getRegistry: config.getRegistry,
      })
    })
    if (typeof scopeCtx.effect === 'function' && typeof dispose === 'function') {
      scopeCtx.effect(() => dispose, 'deals-tools: archetype skill provider')
    }
    if (typeof scopeCtx.inject === 'function') {
      scopeCtx.inject(['dealsArchetypes'], () => {
        providerInvalidate?.()
      })
    }
  }
  if (typeof ctx?.inject === 'function') {
    let registered = false
    ctx.inject(['skills'], (scoped) => {
      if (scoped?.skills && typeof scoped.skills.registerProvider === 'function') {
        registerInto(scoped.skills, scoped)
        registered = true
      }
    })
    return registered
  }
  if (ctx?.skills && typeof ctx.skills.registerProvider === 'function') {
    registerInto(ctx.skills, ctx)
    return true
  }
  return false
}
