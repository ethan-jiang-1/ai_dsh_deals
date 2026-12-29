/**
 * Read-only inheritance of the user's default DSH model, provider config, and
 * credentials from `~/.dsh` into an isolated harness home (e.g.
 * `runtime/harness-home/`).
 *
 * Guardrails:
 * - Strictly read-only against `sourceDshHome` (never writes or mutates it).
 * - Never logs or returns secret values in summaries or errors.
 * - Preserves `targetHome`'s own browser/host authentication records.
 * - External provider plugins (e.g. `dsh-agy-link`) are staged as a host-only
 *   plain-file copy inside `<targetHome>/profiles/<targetProfile>/.inherited-providers/<entryId>/`
 *   with `peerDependencies` kept (so DSH's profile resolver maps `@deepseek-ai/*`
 *   peers to DSH's own installation) and `dsh` omitted (so third-party client UI
 *   never leaks into the standalone 生意管家 shell), with tool flags locked safe.
 */
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'

const BUILTIN_PROVIDERS = new Set(['deepseek-official', 'deepseek-account'])
const DEFAULT_BUILTIN_DEEPSEEK_MODEL = 'deepseek-flash'
const MODEL_ENTRY_IDS = new Set([
  'agent-default-model',
  'llm-pi-ai',
  'llm-deepseek',
  'llm-deepseek-account',
])
const SKIPPED_RECORD_PREFIXES = [
  'host-authentication-token/',
  'client-connection/',
  'client-remote-connection/',
]
const AGY_CACHE_FILES = [
  'model-catalog.json',
  'runtime-overrides.json',
  'context-windows.json',
  'effort-unsupported.json',
  'agy-version-cache.json',
]
const SAFE_JS_TAG = {
  tag: 'tag:yaml.org,2002:js',
  resolve: (str: string) => ({ __dshJsExpr: str }),
}
const SAFE_JS_SHORT_TAG = {
  tag: '!js',
  resolve: (str: string) => ({ __dshJsExpr: str }),
}

export interface InheritedModelSummary {
  provider?: string
  model?: string
  reasoningEffort?: string
  providerPlugin?: string
  externalCliAuth?: boolean
  syncedRefCount: number
  syncedRecordCount: number
}

export interface InheritedModelResult {
  enabled: boolean
  overlayPath: string | null
  summary: InheritedModelSummary
  warnings: string[]
}

interface PatchEntry {
  id?: string
  name?: string
  disabled?: boolean
  config?: Record<string, unknown>
  insert?: PatchEntry[]
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isJsExprPlaceholder(value: unknown): boolean {
  return isPlainObject(value) && typeof value.__dshJsExpr === 'string'
}

/** Strip non-serializable `!!js` placeholders recursively. */
function stripJsPlaceholders(value: unknown): unknown {
  if (isJsExprPlaceholder(value)) return undefined
  if (Array.isArray(value)) {
    return value.map((item) => stripJsPlaceholders(item)).filter((item) => item !== undefined)
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      const cleaned = stripJsPlaceholders(v)
      if (cleaned !== undefined) out[k] = cleaned
    }
    return out
  }
  return value
}

function parsePatchFileSafe(filePath: string): PatchEntry[] {
  if (!existsSync(filePath)) return []
  try {
    const raw = readFileSync(filePath, 'utf8')
    const parsed = parseYaml(raw, { customTags: [SAFE_JS_TAG, SAFE_JS_SHORT_TAG] })
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is PatchEntry => isPlainObject(item))
  } catch {
    return []
  }
}

function readJsonSafe(filePath: string): Record<string, unknown> | null {
  if (!existsSync(filePath)) return null
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'))
    return isPlainObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

function writeFileAtomicPrivate(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}`
  writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 })
  chmodSync(tmpPath, 0o600)
  renameSync(tmpPath, filePath)
  chmodSync(filePath, 0o600)
}

function resolveProfileDir(sourceDshHome: string, preferredProfile: string): string | null {
  const candidates = [preferredProfile]
  if (preferredProfile !== 'web') candidates.push('web')
  if (preferredProfile !== 'desktop') candidates.push('desktop')
  for (const name of candidates) {
    const dir = join(sourceDshHome, 'profiles', name)
    if (existsSync(dir)) return dir
  }
  return null
}

function resolveHostEntryFile(pkgDir: string, manifest: Record<string, unknown>): string | null {
  const exportsField = manifest.exports
  let rel: string | undefined
  if (typeof exportsField === 'string') {
    rel = exportsField
  } else if (isPlainObject(exportsField)) {
    const root = exportsField['.']
    if (typeof root === 'string') rel = root
    else if (isPlainObject(root)) {
      if (typeof root.import === 'string') rel = root.import
      else if (typeof root.default === 'string') rel = root.default
      else if (typeof root.node === 'string') rel = root.node
    }
  }
  if (!rel && typeof manifest.main === 'string') rel = manifest.main
  if (!rel) return null
  const candidate = resolve(pkgDir, rel)
  if (!existsSync(candidate)) return null
  return candidate
}

const SKIPPED_HOST_FILENAMES = new Set(['client.js', 'client.js.map'])
const SKIPPED_HOST_SUFFIXES = ['.d.ts', '.d.mts', '.d.cts']
const DEFAULT_TARGET_PROFILE = 'business-butler'

function assertSafeSegment(value: string, label: string): void {
  if (!value || value === '.' || value === '..' || value.includes('/') || value.includes('\\')) {
    throw new Error(`Invalid ${label} segment for staged provider (length ${value.length})`)
  }
}

function shouldSkipHostAsset(filename: string): boolean {
  if (SKIPPED_HOST_FILENAMES.has(filename)) return true
  return SKIPPED_HOST_SUFFIXES.some((suffix) => filename.endsWith(suffix))
}

function copyHostDirPlain(srcDir: string, dstDir: string): void {
  mkdirSync(dstDir, { recursive: true })
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const src = join(srcDir, entry.name)
    const dst = join(dstDir, entry.name)
    const st = lstatSync(src)
    if (st.isSymbolicLink()) continue
    if (st.isDirectory()) {
      copyHostDirPlain(src, dst)
      continue
    }
    if (!st.isFile() || shouldSkipHostAsset(entry.name)) continue
    copyFileSync(src, dst)
    chmodSync(dst, 0o600)
  }
}

function assertSafePackageName(pkgName: string): void {
  if (!pkgName || pkgName.includes('\0') || pkgName.includes('\\') || isAbsolute(pkgName)) {
    throw new Error(`Invalid package name in source profile: ${JSON.stringify(pkgName)}`)
  }
  const parts = pkgName.split('/')
  const isValidUnscoped = parts.length === 1 && !parts[0].startsWith('@')
  const isValidScoped = parts.length === 2 && parts[0].startsWith('@') && parts[0].length > 1
  if ((!isValidUnscoped && !isValidScoped) || parts.some((p) => !p || p === '.' || p === '..')) {
    throw new Error(`Invalid package name in source profile: ${JSON.stringify(pkgName)}`)
  }
}

function stageExternalProviderHostOnly(
  plugin: {
    pkgDir: string
    entryId: string
    hostFile: string
    manifest: Record<string, unknown>
  },
  targetHome: string,
  targetProfile: string,
): string {
  assertSafeSegment(targetProfile, 'targetProfile')
  assertSafeSegment(plugin.entryId, 'entryId')

  const hostRel = relative(plugin.pkgDir, plugin.hostFile)
  if (!hostRel || isAbsolute(hostRel) || hostRel.startsWith('..')) {
    throw new Error(`External provider host entry escapes package root: ${plugin.hostFile}`)
  }

  const stageDir = join(targetHome, 'profiles', targetProfile, '.inherited-providers', plugin.entryId)
  const dstHostFile = join(stageDir, hostRel)
  rmSync(stageDir, { recursive: true, force: true })
  mkdirSync(stageDir, { recursive: true })

  try {
    const srcHostDir = dirname(plugin.hostFile)
    const hostRelDir = dirname(hostRel)
    if (hostRelDir === '.') {
      const st = lstatSync(plugin.hostFile)
      if (!st.isFile() || st.isSymbolicLink()) {
        throw new Error(`External provider host entry must be a regular file: ${plugin.hostFile}`)
      }
      copyFileSync(plugin.hostFile, dstHostFile)
      chmodSync(dstHostFile, 0o600)
    } else {
      copyHostDirPlain(srcHostDir, join(stageDir, hostRelDir))
    }

    let stagedSt
    try {
      stagedSt = lstatSync(dstHostFile)
    } catch {
      throw new Error(`External provider staged host entry is missing (possibly symlinked): ${dstHostFile}`)
    }
    if (!stagedSt.isFile() || stagedSt.isSymbolicLink()) {
      throw new Error(`External provider staged host entry must be a regular non-symlink file: ${dstHostFile}`)
    }

    const sanitized: Record<string, unknown> = {}
    for (const key of ['name', 'version', 'type', 'main', 'dependencies', 'peerDependencies', 'peerDependenciesMeta']) {
      if (plugin.manifest[key] !== undefined) sanitized[key] = plugin.manifest[key]
    }
    const exportsField = plugin.manifest.exports
    if (typeof exportsField === 'string') {
      sanitized.exports = exportsField
    } else if (isPlainObject(exportsField) && exportsField['.'] !== undefined) {
      sanitized.exports = { '.': exportsField['.'] }
    }
    // Explicitly omit `dsh` so DSH never discovers or loads third-party client UI.
    writeFileAtomicPrivate(join(stageDir, 'package.json'), JSON.stringify(sanitized, null, 2) + '\n')
  } catch (err) {
    rmSync(stageDir, { recursive: true, force: true })
    throw err
  }

  return dstHostFile
}

function discoverExternalProviderPlugin(
  profileDir: string | null,
  providerId: string,
): {
  pkgName: string
  pkgDir: string
  entryId: string
  hostFile: string
  manifest: Record<string, unknown>
  isAgyLink: boolean
} | null {
  if (!profileDir || !providerId) return null
  const profileManifest = readJsonSafe(join(profileDir, 'package.json'))
  if (!profileManifest) return null
  const depNames = new Set<string>()
  const dshBundles = (isPlainObject(profileManifest.dsh) && isPlainObject(profileManifest.dsh.profile) && Array.isArray(profileManifest.dsh.profile.bundles))
    ? profileManifest.dsh.profile.bundles
    : []
  for (const b of dshBundles) {
    if (typeof b === 'string' && !b.startsWith('@deepseek-ai/')) depNames.add(b)
  }
  if (isPlainObject(profileManifest.dependencies)) {
    for (const name of Object.keys(profileManifest.dependencies)) {
      if (!name.startsWith('@deepseek-ai/')) depNames.add(name)
    }
  }

  const normalizedProvider = providerId.toLowerCase()
  const needle = normalizedProvider.replace(/[^a-z0-9]/g, '')

  const nodeModulesRoot = resolve(profileDir, 'node_modules')
  for (const pkgName of depNames) {
    assertSafePackageName(pkgName)
    const pkgDir = resolve(nodeModulesRoot, pkgName)
    const relPkg = relative(nodeModulesRoot, pkgDir)
    if (!relPkg || isAbsolute(relPkg) || relPkg === '..' || relPkg.startsWith(`..${sep}`)) {
      throw new Error(`External provider package escapes node_modules: ${JSON.stringify(pkgName)}`)
    }
    const manifest = readJsonSafe(join(pkgDir, 'package.json'))
    if (!manifest) continue
    const deps = isPlainObject(manifest.dependencies) ? manifest.dependencies : {}
    const peers = isPlainObject(manifest.peerDependencies) ? manifest.peerDependencies : {}
    const usesLlm = '@deepseek-ai/dsh-llm' in deps || '@deepseek-ai/dsh-llm' in peers
    if (!usesLlm) continue

    const hostFile = resolveHostEntryFile(pkgDir, manifest)
    if (!hostFile) continue

    const desc = String(manifest.description ?? '').toLowerCase()
    const pkgPatch = parsePatchFileSafe(join(pkgDir, 'cordis.patch.yml'))
    let patchEntryId: string | undefined
    for (const row of pkgPatch) {
      if (Array.isArray(row.insert)) {
        const hit = row.insert.find((ins) => ins?.name === pkgName && typeof ins.id === 'string')
        if (hit?.id) {
          patchEntryId = hit.id
          break
        }
      }
    }

    const hostNameMatch = pkgName.toLowerCase().includes(normalizedProvider)
      || (patchEntryId ?? '').toLowerCase().includes(normalizedProvider)
      || desc.includes(normalizedProvider)
      || (needle.length >= 4 && desc.replace(/[^a-z0-9]/g, '').includes(needle))

    let contentMatch = hostNameMatch
    if (!contentMatch) {
      try {
        const hostSrc = readFileSync(hostFile, 'utf8')
        contentMatch = hostSrc.includes(`"${providerId}"`)
          || hostSrc.includes(`'${providerId}'`)
          || hostSrc.includes(`\`${providerId}\``)
      } catch {
        contentMatch = false
      }
    }
    if (!contentMatch) continue

    const isAgyLink = pkgName === 'dsh-agy-link' || normalizedProvider === 'antigravity'
    return {
      pkgName,
      pkgDir,
      entryId: patchEntryId ?? pkgName.replace(/[^a-zA-Z0-9_-]/g, '-'),
      hostFile,
      manifest,
      isAgyLink,
    }
  }
  return null
}

const AGY_ISOLATED_OVERRIDES: Readonly<Record<string, unknown>> = Object.freeze({
  imageTool: false,
  askTool: false,
  mcpBridge: true,
  mcpConfigScope: 'acp',
  mcpBridgeScope: 'all',
  forwardSystemPrompt: true,
  syncAccountCustomizations: false,
})

function copyAgyCacheFiles(sourceDshHome: string, targetHome: string): void {
  const srcDir = join(sourceDshHome, 'agy-link')
  if (!existsSync(srcDir)) return
  const dstDir = join(targetHome, 'agy-link')
  mkdirSync(dstDir, { recursive: true })
  for (const filename of AGY_CACHE_FILES) {
    const src = join(srcDir, filename)
    if (!existsSync(src)) continue
    try {
      const st = lstatSync(src)
      if (!st.isFile() || st.isSymbolicLink()) continue
      const content = readFileSync(src, 'utf8')
      if (filename === 'runtime-overrides.json') {
        let base: Record<string, unknown> = {}
        try {
          const parsed: unknown = JSON.parse(content)
          if (isPlainObject(parsed)) base = parsed
        } catch {
          base = {}
        }
        writeFileAtomicPrivate(
          join(dstDir, filename),
          JSON.stringify({ ...base, ...AGY_ISOLATED_OVERRIDES }, null, 2) + '\n',
        )
        continue
      }
      writeFileAtomicPrivate(join(dstDir, filename), content)
    } catch {
      // Optional cache file copy failure should not block startup.
    }
  }
}

function shouldSkipRecordKey(key: string): boolean {
  return SKIPPED_RECORD_PREFIXES.some((prefix) => key.startsWith(prefix))
}

interface CredentialSelection {
  readonly refs: ReadonlySet<string>
  readonly recordKeys: ReadonlySet<string>
  readonly recordScopes: ReadonlySet<string>
}

interface CredentialSyncResult {
  syncedRefCount: number
  syncedRecordCount: number
  warnings: string[]
}

function syncCredentialsReadOnly(
  sourceDshHome: string,
  targetHome: string,
  selection: CredentialSelection,
  options?: { optional?: boolean },
): CredentialSyncResult {
  const warnings: string[] = []
  if (selection.refs.size === 0 && selection.recordKeys.size === 0 && selection.recordScopes.size === 0) {
    return { syncedRefCount: 0, syncedRecordCount: 0, warnings }
  }
  const srcPath = join(sourceDshHome, '.credentials.yaml')
  if (!existsSync(srcPath)) {
    if (!options?.optional) {
      warnings.push(`deals-butler: credentials file not found: ${srcPath}; no credentials were copied.`)
    }
    return { syncedRefCount: 0, syncedRecordCount: 0, warnings }
  }

  let srcDoc: Record<string, unknown> | null = null
  try {
    const parsed = parseYaml(readFileSync(srcPath, 'utf8'))
    if (isPlainObject(parsed)) srcDoc = parsed
  } catch {
    warnings.push(`deals-butler: could not parse ${srcPath}; no credentials were copied. Fix or remove that file, or start with --no-inherit-model.`)
    return { syncedRefCount: 0, syncedRecordCount: 0, warnings }
  }
  if (!srcDoc) {
    warnings.push(`deals-butler: ${srcPath} is not a credentials object; no credentials were copied.`)
    return { syncedRefCount: 0, syncedRecordCount: 0, warnings }
  }

  const srcRefs = isPlainObject(srcDoc.refs) ? srcDoc.refs : {}
  const srcRecords = isPlainObject(srcDoc.records) ? srcDoc.records : {}

  const refEntries = Object.entries(srcRefs)
    .filter(([k, v]) => selection.refs.has(k) && typeof v === 'string' && v.length > 0)
  const recordEntries = Object.entries(srcRecords).filter(([k]) => {
    if (shouldSkipRecordKey(k)) return false
    if (selection.recordKeys.has(k)) return true
    for (const scope of selection.recordScopes) {
      if (k.startsWith(`${scope}/`)) return true
    }
    return false
  })
  if (refEntries.length === 0 && recordEntries.length === 0) {
    if (!options?.optional) {
      warnings.push(`deals-butler: no credentials for the selected model provider were found in ${srcPath}; no credentials were copied.`)
    }
    return { syncedRefCount: 0, syncedRecordCount: 0, warnings }
  }

  const dstPath = join(targetHome, '.credentials.yaml')
  let dstDoc: Record<string, unknown> = { version: 1, refs: {}, records: {} }
  let dstStat: ReturnType<typeof lstatSync> | null = null
  try {
    dstStat = lstatSync(dstPath)
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') throw err
  }
  if (dstStat !== null) {
    if (dstStat.isSymbolicLink()) {
      throw new Error(`Refusing symlinked target credentials file: ${dstPath}`)
    }
    if (!dstStat.isFile()) {
      throw new Error(`Refusing non-file target credentials path: ${dstPath}`)
    }
    try {
      const parsed = parseYaml(readFileSync(dstPath, 'utf8'))
      if (isPlainObject(parsed)) dstDoc = parsed
    } catch {
      warnings.push(`deals-butler: could not parse target ${dstPath}; refusing to overwrite it, so no credentials were copied.`)
      return { syncedRefCount: 0, syncedRecordCount: 0, warnings }
    }
  }
  const nextRefs: Record<string, unknown> = isPlainObject(dstDoc.refs) ? { ...dstDoc.refs } : {}
  const nextRecords: Record<string, unknown> = isPlainObject(dstDoc.records) ? { ...dstDoc.records } : {}

  for (const [k, v] of refEntries) {
    nextRefs[k] = v
  }
  for (const [k, v] of recordEntries) {
    if (shouldSkipRecordKey(k)) continue
    nextRecords[k] = v
  }

  const merged: Record<string, unknown> = {
    ...dstDoc,
    version: typeof dstDoc.version === 'number' ? dstDoc.version : 1,
    refs: nextRefs,
    records: nextRecords,
  }
  writeFileAtomicPrivate(dstPath, stringifyYaml(merged))
  return {
    syncedRefCount: refEntries.length,
    syncedRecordCount: recordEntries.length,
    warnings,
  }
}

/** Collect credential reference names named by apiKeyEnv fields in copied config. */
function collectApiKeyEnvRefs(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectApiKeyEnvRefs(item, out)
    return
  }
  if (!isPlainObject(value)) return
  for (const [key, child] of Object.entries(value)) {
    if (key === 'apiKeyEnv' && typeof child === 'string' && child.trim() !== '') {
      out.add(child.trim())
      continue
    }
    collectApiKeyEnvRefs(child, out)
  }
}

function detectSourceBuiltinDeepSeek(
  sourceDshHome: string,
  officialApiKeyEnv: string,
): { hasOfficialKey: boolean; hasAccountRecord: boolean } {
  const srcPath = join(sourceDshHome, '.credentials.yaml')
  if (!existsSync(srcPath)) return { hasOfficialKey: false, hasAccountRecord: false }
  try {
    const parsed = parseYaml(readFileSync(srcPath, 'utf8'))
    if (!isPlainObject(parsed)) return { hasOfficialKey: false, hasAccountRecord: false }
    const refs = isPlainObject(parsed.refs) ? parsed.refs : {}
    const records = isPlainObject(parsed.records) ? parsed.records : {}
    const hasOfficialKey = typeof refs[officialApiKeyEnv] === 'string' && refs[officialApiKeyEnv].length > 0
    const hasAccountRecord = Object.keys(records).some(
      (key) => !shouldSkipRecordKey(key) && key.startsWith('deepseek-account-platform/'),
    )
    return { hasOfficialKey, hasAccountRecord }
  } catch {
    return { hasOfficialKey: false, hasAccountRecord: false }
  }
}

export function prepareInheritedModelOverlay({
  targetHome,
  targetProfile = DEFAULT_TARGET_PROFILE,
  sourceDshHome,
  sourceProfile = 'web',
  overrideProvider,
  overrideModel,
  preferBuiltinDeepSeek = false,
}: {
  targetHome: string
  targetProfile?: string
  sourceDshHome: string
  sourceProfile?: string
  overrideProvider?: string
  overrideModel?: string
  preferBuiltinDeepSeek?: boolean
}): InheritedModelResult {
  const hasOverrideProvider = overrideProvider !== undefined
  const hasOverrideModel = overrideModel !== undefined
  if (hasOverrideProvider !== hasOverrideModel) {
    throw new Error('overrideProvider and overrideModel must be supplied together')
  }
  const cleanOverrideProvider = hasOverrideProvider ? overrideProvider.trim() : ''
  const cleanOverrideModel = hasOverrideModel ? overrideModel.trim() : ''
  if (hasOverrideProvider && (cleanOverrideProvider === '' || cleanOverrideModel === '')) {
    throw new Error('overrideProvider and overrideModel must be non-empty strings')
  }

  const emptySummary: InheritedModelSummary = { syncedRefCount: 0, syncedRecordCount: 0 }
  if (!existsSync(sourceDshHome)) {
    return { enabled: false, overlayPath: null, summary: emptySummary, warnings: [] }
  }

  const profileDir = resolveProfileDir(sourceDshHome, sourceProfile)
  const profilePatches = profileDir ? parsePatchFileSafe(join(profileDir, 'cordis.patch.yml')) : []
  const homePatches = parsePatchFileSafe(join(sourceDshHome, 'cordis.patch.yml'))

  // Later layers (home-level patch) override profile-level patch per DSH boot order.
  const entriesById = new Map<string, PatchEntry>()
  for (const list of [profilePatches, homePatches]) {
    for (const entry of list) {
      if (typeof entry.id === 'string' && MODEL_ENTRY_IDS.has(entry.id)) {
        const cleanedConfig = isPlainObject(entry.config)
          ? (stripJsPlaceholders(entry.config) as Record<string, unknown>)
          : undefined
        entriesById.set(entry.id, {
          id: entry.id,
          ...(typeof entry.name === 'string' ? { name: entry.name } : {}),
          ...(typeof entry.disabled === 'boolean' ? { disabled: entry.disabled } : {}),
          ...(cleanedConfig ? { config: cleanedConfig } : {}),
        })
      }
    }
  }

  const defaultEntry = entriesById.get('agent-default-model')
  const defaultCfg = isPlainObject(defaultEntry?.config) ? defaultEntry.config : undefined
  const configuredProvider = typeof defaultCfg?.provider === 'string' && defaultCfg.provider.trim() !== ''
    ? defaultCfg.provider.trim()
    : undefined
  const configuredModel = typeof defaultCfg?.model === 'string' && defaultCfg.model.trim() !== ''
    ? defaultCfg.model.trim()
    : undefined
  const configuredReasoningEffort = typeof defaultCfg?.reasoningEffort === 'string' && defaultCfg.reasoningEffort.trim() !== ''
    ? defaultCfg.reasoningEffort.trim()
    : undefined

  let provider = configuredProvider
  let model = configuredModel
  let reasoningEffort = configuredReasoningEffort
  let selectedViaBuiltinDeepSeek = false

  if (hasOverrideProvider) {
    provider = cleanOverrideProvider
    model = cleanOverrideModel
    reasoningEffort = undefined
  } else if (preferBuiltinDeepSeek) {
    const rawOfficialApiKeyEnv = entriesById.get('llm-deepseek')?.config?.apiKeyEnv
    const officialApiKeyEnv = typeof rawOfficialApiKeyEnv === 'string' && rawOfficialApiKeyEnv.trim() !== ''
      ? rawOfficialApiKeyEnv.trim()
      : 'DEEPSEEK_API_KEY'
    const detected = detectSourceBuiltinDeepSeek(sourceDshHome, officialApiKeyEnv)
    if (configuredProvider === 'deepseek-account' && detected.hasAccountRecord) {
      provider = 'deepseek-account'
      model = configuredModel ?? DEFAULT_BUILTIN_DEEPSEEK_MODEL
      reasoningEffort = configuredReasoningEffort
      selectedViaBuiltinDeepSeek = true
    } else if (detected.hasOfficialKey) {
      provider = 'deepseek-official'
      model = (configuredProvider === 'deepseek-official' ? configuredModel : undefined) ?? DEFAULT_BUILTIN_DEEPSEEK_MODEL
      reasoningEffort = configuredProvider === 'deepseek-official' ? configuredReasoningEffort : undefined
      selectedViaBuiltinDeepSeek = true
    } else if (detected.hasAccountRecord) {
      provider = 'deepseek-account'
      model = (configuredProvider === 'deepseek-account' ? configuredModel : undefined) ?? DEFAULT_BUILTIN_DEEPSEEK_MODEL
      reasoningEffort = configuredProvider === 'deepseek-account' ? configuredReasoningEffort : undefined
      selectedViaBuiltinDeepSeek = true
    }
  }

  const piConfig = entriesById.get('llm-pi-ai')?.config
  const piProviders = isPlainObject(piConfig?.providers) ? piConfig.providers : undefined
  const selectedPiProvider = provider !== undefined && piProviders !== undefined && isPlainObject(piProviders[provider])

  let externalPlugin: ReturnType<typeof discoverExternalProviderPlugin> = null
  if (provider && !BUILTIN_PROVIDERS.has(provider) && !selectedPiProvider) {
    externalPlugin = discoverExternalProviderPlugin(profileDir, provider)
  }

  if (!externalPlugin) {
    assertSafeSegment(targetProfile, 'targetProfile')
    const staleProvidersDir = join(targetHome, 'profiles', targetProfile, '.inherited-providers')
    if (existsSync(staleProvidersDir)) {
      rmSync(staleProvidersDir, { recursive: true, force: true })
    }
  }

  const overlayEntries: PatchEntry[] = []
  const defaultEntryForOverlay = (hasOverrideProvider || selectedViaBuiltinDeepSeek)
    ? {
      id: 'agent-default-model',
      name: typeof defaultEntry?.name === 'string' ? defaultEntry.name : '@deepseek-ai/dsh-agent-default-model',
      config: {
        provider,
        model,
        ...(reasoningEffort ? { reasoningEffort } : {}),
      },
    }
    : entriesById.get('agent-default-model')
  if (defaultEntryForOverlay) overlayEntries.push(defaultEntryForOverlay)
  if (provider === 'deepseek-official') {
    const entry = entriesById.get('llm-deepseek')
    if (entry) overlayEntries.push(entry)
  } else if (provider === 'deepseek-account') {
    const entry = entriesById.get('llm-deepseek-account')
    if (entry) overlayEntries.push(entry)
  } else if (selectedPiProvider && provider !== undefined) {
    const piEntry = entriesById.get('llm-pi-ai')!
    overlayEntries.push({
      ...(piEntry.id ? { id: piEntry.id } : {}),
      ...(piEntry.name ? { name: piEntry.name } : {}),
      ...(piEntry.disabled !== undefined ? { disabled: piEntry.disabled } : {}),
      config: {
        ...piEntry.config,
        providers: { [provider]: piProviders![provider] },
      },
    })
  }

  if (externalPlugin) {
    // Carry over non-JS config fields if user customized this plugin in source patches.
    let sourcePluginCfg: Record<string, unknown> = {}
    for (const list of [profilePatches, homePatches]) {
      for (const entry of list) {
        if (entry.id === externalPlugin.entryId && isPlainObject(entry.config)) {
          const cleaned = stripJsPlaceholders(entry.config)
          if (isPlainObject(cleaned)) sourcePluginCfg = { ...sourcePluginCfg, ...cleaned }
        }
      }
    }
    const safeCfg: Record<string, unknown> = externalPlugin.isAgyLink
      ? {
        ...sourcePluginCfg,
        enabled: 'true',
        ...AGY_ISOLATED_OVERRIDES,
      }
      : sourcePluginCfg
    const stagedHostFile = stageExternalProviderHostOnly(externalPlugin, targetHome, targetProfile)
    overlayEntries.push({
      insert: [{
        id: externalPlugin.entryId,
        name: pathToFileURL(stagedHostFile).href,
        config: safeCfg,
      }],
    })
    if (externalPlugin.isAgyLink) {
      copyAgyCacheFiles(sourceDshHome, targetHome)
    }
  }

  if (overlayEntries.length === 0) {
    return {
      enabled: false,
      overlayPath: null,
      summary: { syncedRefCount: 0, syncedRecordCount: 0 },
      warnings: [],
    }
  }

  const credentialRefs = new Set<string>()
  collectApiKeyEnvRefs(overlayEntries, credentialRefs)
  if (provider === 'deepseek-official' && credentialRefs.size === 0) {
    credentialRefs.add('DEEPSEEK_API_KEY')
  }
  const recordKeys = new Set<string>()
  const recordScopes = new Set<string>()
  if (provider === 'deepseek-account') recordScopes.add('deepseek-account-platform')
  if (selectedPiProvider && provider !== undefined) recordKeys.add(`llm-pi-ai/${provider}`)
  if (externalPlugin) {
    if (provider !== undefined) {
      recordScopes.add(provider)
      recordKeys.add(`llm-pi-ai/${provider}`)
    }
    recordScopes.add(externalPlugin.entryId)
  }
  const credCounts = syncCredentialsReadOnly(sourceDshHome, targetHome, {
    refs: credentialRefs,
    recordKeys,
    recordScopes,
  }, { optional: externalPlugin?.isAgyLink === true })

  const overlayPath = join(targetHome, 'inherited-model.patch.yml')
  const header = '# Generated read-only from ~/.dsh (default repository home or explicit --inherit-default-model).\n# Copies only the selected provider credential references; do not commit or edit manually.\n'
  writeFileAtomicPrivate(overlayPath, header + stringifyYaml(overlayEntries))

  return {
    enabled: true,
    overlayPath,
    summary: {
      ...(provider ? { provider } : {}),
      ...(model ? { model } : {}),
      ...(reasoningEffort ? { reasoningEffort } : {}),
      ...(externalPlugin ? { providerPlugin: externalPlugin.pkgName } : {}),
      ...(externalPlugin?.isAgyLink ? { externalCliAuth: true } : {}),
      syncedRefCount: credCounts.syncedRefCount,
      syncedRecordCount: credCounts.syncedRecordCount,
    },
    warnings: credCounts.warnings,
  }
}
