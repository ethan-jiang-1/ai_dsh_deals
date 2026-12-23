/**
 * Single source of truth for Test & Performance Architecture 3.0 gates:
 * - Zero retired temporary repro directories (`tests/repro`, `_backlog/repro`, `_backlog/bugs/_repro`).
 * - Every `knownBug('BUG-NNN', ...)` call must correspond to an active bug card in `_backlog/bugs/`.
 * - No new batch-named test files (`bugfix`, `hunt`, `repro`, `vN`); grandfathered legacy files stay intact.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** Only top-level `lib/` or package/probe generated `lib/` directories are skipped. */
export const GENERATED_LIB_RE = /^(?:packages\/[^/]+\/lib|probes\/[^/]+\/lib|lib)$/

export function isGeneratedLibPath(relPath: string): boolean {
  return GENERATED_LIB_RE.test(relPath.replaceAll('\\', '/'))
}

export const FORBIDDEN_REPRO_DIRS = Object.freeze([
  'tests/repro',
  '_backlog/repro',
  '_backlog/bugs/_repro',
] as const)

export const LEGACY_BATCH_NAMED_TEST_FILES: ReadonlySet<string> = new Set([
  'tests/checks/bugfix.contract.test.ts',
  'tests/checks/hunt-doc-fixes.contract.test.ts',
  'tests/client/bugfix.client.test.ts',
  'tests/client/hunt-client-fixes.client.test.ts',
  'tests/client/v2-brief-sandbox.client.test.ts',
  'tests/client/v2-session-toolview.client.test.ts',
  'tests/client/v2-seven-gaps-ui.client.test.ts',
  'tests/engine/bugfix.contract.test.ts',
  'tests/engine/hunt-fixes.contract.test.ts',
  'tests/engine/hunt-parser-fixes.contract.test.ts',
  'tests/host/bugfix.host.test.ts',
  'tests/host/hunt-host-fixes.host.test.ts',
  'tests/tools/bugfix.tooling.test.ts',
  'tests/tools/hunt-guard-fixes.tooling.test.ts',
  'tests/tools/hunt-tool-fixes.tooling.test.ts',
])

export const BATCH_TEST_NAME_RE = /^(?:bugfix|hunt|repro|v\d+)(?:-|\.)/

const ACTIVE_BUG_FILE_RE = /^BUG-(\d{3,5})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/

export interface KnownBugRef {
  readonly bugId: string
  readonly file: string
  readonly line: number
}

export interface TestArchitectureReport {
  readonly problems: string[]
  readonly xfailCount: number
  readonly xfailBugIds: string[]
  readonly staleXfailBugIds: string[]
  readonly forbiddenReproDirs: string[]
}

function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function walkTsFiles(dir: string, out: string[] = [], root: string = dir): string[] {
  if (!isDir(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const full = join(dir, entry.name)
    const rel = relative(root, full).replaceAll('\\', '/')
    if (entry.isDirectory() && isGeneratedLibPath(rel)) continue
    if (entry.isDirectory()) walkTsFiles(full, out, root)
    else if (entry.isFile() && /\.[cm]?tsx?$/.test(entry.name)) out.push(full)
  }
  return out
}

/**
 * Strip JS/TS single-line and block comments while keeping newlines intact so
 * reported line numbers remain accurate. String literals are preserved so URLs
 * like `https://...` are not truncated.
 */
export function stripComments(source: string): string {
  let out = ''
  let i = 0
  while (i < source.length) {
    const ch = source[i]
    const next = source[i + 1]
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch
      out += ch
      i += 1
      while (i < source.length) {
        const cur = source[i]
        out += cur
        i += 1
        if (cur === '\\' && i < source.length) {
          out += source[i]
          i += 1
          continue
        }
        if (cur === quote) break
      }
      continue
    }
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i += 1
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n'
        i += 1
      }
      if (i < source.length) i += 2
      continue
    }
    out += ch
    i += 1
  }
  return out
}

function readActiveBugIds(root: string): Set<string> {
  const dir = join(root, '_backlog', 'bugs')
  const ids = new Set<string>()
  if (!isDir(dir)) return ids
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    const match = ACTIVE_BUG_FILE_RE.exec(entry.name)
    if (match !== null) ids.add(`BUG-${match[1]}`)
  }
  return ids
}

interface KnownBugCall {
  readonly bugId: string | null
  readonly file: string
  readonly line: number
}

function skipStringLiteral(source: string, start: number): number {
  const quote = source[start]
  let index = start + 1
  while (index < source.length) {
    const ch = source[index]
    if (ch === '\\') {
      index += 2
      continue
    }
    index += 1
    if (ch === quote) break
  }
  return index
}

/**
 * Blank out string/template literal bodies while keeping offsets and newlines,
 * so a knownBug call quoted inside a fixture string is not a live binding.
 */
function maskStringLiterals(source: string): string {
  const out = source.split('')
  let index = 0
  while (index < source.length) {
    const ch = source[index]
    if (ch === "'" || ch === '"' || ch === '`') {
      const end = skipStringLiteral(source, index)
      for (let cursor = index + 1; cursor < end - 1; cursor += 1) {
        if (out[cursor] !== '\n') out[cursor] = ' '
      }
      index = end
      continue
    }
    index += 1
  }
  return out.join('')
}

function firstArgumentOf(source: string, openParen: number): string {
  let index = openParen + 1
  let depth = 0
  let start = -1
  while (index < source.length) {
    const ch = source[index]
    if (ch === "'" || ch === '"' || ch === '`') {
      if (start === -1) start = index
      index = skipStringLiteral(source, index)
      continue
    }
    if (ch === '(' || ch === '[' || ch === '{') depth += 1
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0 && ch === ')') break
      depth -= 1
    } else if (ch === ',' && depth === 0) break
    if (start === -1 && !/\s/.test(ch)) start = index
    index += 1
  }
  return start === -1 ? '' : source.slice(start, index).trim()
}

function resolveKnownBugId(source: string, expression: string): string | null {
  const literal = /^(['"\x60])(BUG-\d{3,5})\1$/.exec(expression)
  if (literal !== null) return literal[2]
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(expression)) return null
  const name = expression.replaceAll('$', '\\$')
  const declaration = new RegExp(
    `\\b(?:const|let|var)\\s+${name}\\b[^=\\n]*=\\s*([\\x22\\x27\\x60])(BUG-\\d{3,5})\\1`,
  ).exec(source)
  return declaration === null ? null : declaration[2]
}

const KNOWN_BUG_CORE_EXPORTS = new Set(['knownBug', 'evaluateKnownBug'])
const XFAIL_REL_PATH = 'tests/helpers/xfail.ts'
const XFAIL_SPECIFIER_RE = /xfail(?:\.[cm]?[jt]s)?$/

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function resolveRelativeModule(fromFile: string, spec: string, root: string): string | null {
  if (!spec.startsWith('.')) return null
  const base = resolve(dirname(fromFile), spec)
  const candidates = [base, `${base}.ts`, `${base}.mts`, `${base}.cts`, `${base}.tsx`, join(base, 'index.ts')]
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return relative(root, candidate).replaceAll('\\', '/')
    }
  }
  return relative(root, base).replaceAll('\\', '/')
}

function parseImportClause(clause: string): Array<{ imported: string; local: string }> {
  const bindings: Array<{ imported: string; local: string }> = []
  for (const part of clause.split(',')) {
    const cleaned = part.trim().replace(/^type\s+/, '')
    if (!cleaned) continue
    const alias = /^([A-Za-z_$][A-Za-z0-9_$]*)\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/.exec(cleaned)
    if (alias) {
      bindings.push({ imported: alias[1], local: alias[2] })
    } else if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(cleaned)) {
      bindings.push({ imported: cleaned, local: cleaned })
    }
  }
  return bindings
}

function parseDestructureClause(clause: string): Array<{ prop: string; local: string }> {
  const bindings: Array<{ prop: string; local: string }> = []
  for (const part of clause.split(',')) {
    const cleaned = part.trim()
    if (!cleaned) continue
    const computed = /^\[(['"\x60])([^'"\x60]+)\1\]\s*:\s*([A-Za-z_$][A-Za-z0-9_$]*)/.exec(cleaned)
    if (computed) {
      bindings.push({ prop: computed[2], local: computed[3] })
      continue
    }
    const quoted = /^(['"])([^'"]+)\1\s*:\s*([A-Za-z_$][A-Za-z0-9_$]*)/.exec(cleaned)
    if (quoted) {
      bindings.push({ prop: quoted[2], local: quoted[3] })
      continue
    }
    const renamed = /^([A-Za-z_$][A-Za-z0-9_$]*)\s*:\s*([A-Za-z_$][A-Za-z0-9_$]*)/.exec(cleaned)
    if (renamed) {
      bindings.push({ prop: renamed[1], local: renamed[2] })
      continue
    }
    const simple = /^([A-Za-z_$][A-Za-z0-9_$]*)(?:\s*=.*)?$/.exec(cleaned)
    if (simple) {
      bindings.push({ prop: simple[1], local: simple[1] })
    }
  }
  return bindings
}

interface XfailFileInfo {
  readonly file: string
  readonly rel: string
  readonly text: string
  readonly masked: string
}

function buildXfailExportGraph(files: XfailFileInfo[], root: string): Map<string, Set<string>> {
  const exportsByRel = new Map<string, Set<string>>([
    [XFAIL_REL_PATH, new Set(KNOWN_BUG_CORE_EXPORTS)],
  ])
  const addExport = (rel: string, name: string): boolean => {
    let set = exportsByRel.get(rel)
    if (!set) {
      set = new Set<string>()
      exportsByRel.set(rel, set)
    }
    if (set.has(name)) return false
    set.add(name)
    return true
  }
  const sourceExports = (fromFile: string, spec: string): Set<string> | null => {
    const resolved = resolveRelativeModule(fromFile, spec, root)
    if (resolved !== null && exportsByRel.has(resolved)) return exportsByRel.get(resolved)!
    if (XFAIL_SPECIFIER_RE.test(spec)) return KNOWN_BUG_CORE_EXPORTS
    return null
  }

  for (let pass = 0; pass < 16; pass += 1) {
    let changed = false
    for (const info of files) {
      if (info.rel === XFAIL_REL_PATH) continue
      // export * from '...'
      for (const match of info.text.matchAll(/\bexport\s*\*\s*from\s*(['"])([^'"]+)\1/g)) {
        const src = sourceExports(info.file, match[2])
        if (!src) continue
        for (const name of src) {
          if (addExport(info.rel, name)) changed = true
        }
      }
      // export { a, b as c } from '...'
      for (const match of info.text.matchAll(/\bexport\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g)) {
        const src = sourceExports(info.file, match[3])
        if (!src) continue
        for (const binding of parseImportClause(match[1])) {
          if (src.has(binding.imported) && addExport(info.rel, binding.local)) changed = true
        }
      }
      // local imports re-exported via `export { local as alias }`, `export const x = local`, or `export default local`
      const localKnown = new Set<string>()
      for (const match of info.text.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g)) {
        const src = sourceExports(info.file, match[3])
        if (!src) continue
        for (const binding of parseImportClause(match[1])) {
          if (src.has(binding.imported)) localKnown.add(binding.local)
        }
      }
      if (localKnown.size > 0) {
        for (const match of info.text.matchAll(/\bexport\s*\{([^}]*)\}(?!\s*from\b)/g)) {
          for (const binding of parseImportClause(match[1])) {
            if (localKnown.has(binding.imported) && addExport(info.rel, binding.local)) changed = true
          }
        }
        for (const local of localKnown) {
          const esc = escapeRegExp(local)
          for (const match of info.text.matchAll(new RegExp(`\\bexport\\s+(?:const|let|var)\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*=\\s*${esc}\\b`, 'g'))) {
            if (addExport(info.rel, match[1])) changed = true
          }
          if (new RegExp(`\\bexport\\s+default\\s+${esc}\\b`).test(info.text)) {
            if (addExport(info.rel, 'default')) changed = true
          }
        }
      }
    }
    if (!changed) break
  }
  return exportsByRel
}

interface KnownBugBindings {
  readonly directNames: Set<string>
  readonly namespaces: Map<string, Set<string>>
}

function collectKnownBugBindings(
  info: XfailFileInfo,
  root: string,
  exportsByRel: Map<string, Set<string>>,
): KnownBugBindings {
  const directNames = new Set<string>(KNOWN_BUG_CORE_EXPORTS)
  const namespaces = new Map<string, Set<string>>()

  const resolveExports = (spec: string): Set<string> | null => {
    const resolved = resolveRelativeModule(info.file, spec, root)
    if (resolved !== null && exportsByRel.has(resolved)) return exportsByRel.get(resolved)!
    if (XFAIL_SPECIFIER_RE.test(spec)) return KNOWN_BUG_CORE_EXPORTS
    return null
  }

  for (const match of info.text.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g)) {
    const src = resolveExports(match[3])
    if (!src) continue
    for (const binding of parseImportClause(match[1])) {
      if (src.has(binding.imported)) directNames.add(binding.local)
    }
  }
  for (const match of info.text.matchAll(/\bimport\s*\*\s*as\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s*(['"])([^'"]+)\2/g)) {
    const src = resolveExports(match[3])
    if (!src) continue
    namespaces.set(match[1], new Set(src))
  }
  for (const match of info.text.matchAll(/\bimport\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s*(['"])([^'"]+)\2/g)) {
    const src = resolveExports(match[3])
    if (src?.has('default')) directNames.add(match[1])
  }
  // Dynamic import destructuring: `const { knownBug: kb } = await import('../helpers/xfail.ts')`
  for (const match of info.text.matchAll(/\b(?:const|let|var)\s*\{([^}]*)\}\s*=\s*(?:await\s+)?import\s*\(\s*(['"\x60])([^'"\x60]+)\2\s*\)/g)) {
    const src = resolveExports(match[3])
    if (!src) continue
    for (const binding of parseDestructureClause(match[1])) {
      if (src.has(binding.prop)) directNames.add(binding.local)
    }
  }

  // Propagate local destructuring, property access, and simple variable aliases.
  for (let pass = 0; pass < 8; pass += 1) {
    let changed = false
    for (const [ns, props] of namespaces) {
      const nsEsc = escapeRegExp(ns)
      // Destructuring from namespace: `const { knownBug: kb, ['evaluateKnownBug']: ekb } = xfh`
      const destructRe = new RegExp(`\\b(?:const|let|var)\\s*\\{([^}]*)\\}\\s*=\\s*${nsEsc}\\b`, 'g')
      for (const match of info.text.matchAll(destructRe)) {
        if (!/^(?:const|let|var)\b/.test(info.masked.slice(match.index))) continue
        for (const binding of parseDestructureClause(match[1])) {
          if (props.has(binding.prop) && !directNames.has(binding.local)) {
            directNames.add(binding.local)
            changed = true
          }
        }
      }
      // Property assignment: `const kb = xfh.knownBug` or `const kb = xfh['knownBug']`
      const propsUnion = [...props].map(escapeRegExp).join('|')
      if (propsUnion) {
        const propAliasRe = new RegExp(`\\b(?:const|let|var)\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*=\\s*${nsEsc}(?:\\s*\\.\\s*(?:${propsUnion})\\b|\\s*\\[\\s*(['"\x60])(?:${propsUnion})\\2\\s*\\])`, 'g')
        for (const match of info.text.matchAll(propAliasRe)) {
          if (!/^(?:const|let|var)\b/.test(info.masked.slice(match.index))) continue
          if (!directNames.has(match[1])) {
            directNames.add(match[1])
            changed = true
          }
        }
      }
    }
    // Direct alias: `const kb = knownBug`
    for (const name of [...directNames]) {
      const copyRe = new RegExp(`\\b(?:const|let|var)\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*=\\s*${escapeRegExp(name)}\\b`, 'g')
      for (const match of info.masked.matchAll(copyRe)) {
        if (!directNames.has(match[1])) {
          directNames.add(match[1])
          changed = true
        }
      }
    }
    if (!changed) break
  }

  return { directNames, namespaces }
}

function scanKnownBugCalls(root: string = REPO_ROOT): KnownBugCall[] {
  const files: XfailFileInfo[] = []
  for (const sub of ['tests', 'probes']) {
    const base = join(root, sub)
    for (const file of walkTsFiles(base, [], root)) {
      const rel = relative(root, file).replaceAll('\\', '/')
      const text = stripComments(readFileSync(file, 'utf8'))
      const masked = maskStringLiterals(text)
      files.push({ file, rel, text, masked })
    }
  }
  const exportsByRel = buildXfailExportGraph(files, root)
  const refs: KnownBugCall[] = []
  const seen = new Set<string>()

  const record = (info: XfailFileInfo, matchIndex: number, openParen: number) => {
    const key = `${info.rel}:${openParen}`
    if (seen.has(key)) return
    seen.add(key)
    const argument = firstArgumentOf(info.text, openParen)
    const line = info.text.slice(0, matchIndex).split('\n').length
    refs.push({ bugId: resolveKnownBugId(info.text, argument), file: info.rel, line })
  }

  for (const info of files) {
    if (info.rel === XFAIL_REL_PATH) continue
    const bindings = collectKnownBugBindings(info, root, exportsByRel)
    const directUnion = [...bindings.directNames].map(escapeRegExp).join('|')
    if (directUnion) {
      const callPattern = new RegExp(`\\b(?:${directUnion})\\s*\\(`, 'g')
      let match: RegExpExecArray | null
      while ((match = callPattern.exec(info.masked)) !== null) {
        const openParen = info.masked.indexOf('(', match.index)
        record(info, match.index, openParen)
      }
    }
    for (const [ns, props] of bindings.namespaces) {
      const propsUnion = [...props].map(escapeRegExp).join('|')
      if (!propsUnion) continue
      const nsEsc = escapeRegExp(ns)
      // Dot access: `xfh.knownBug(...)`, `xfh.evaluateKnownBug(...)`
      const dotPattern = new RegExp(`\\b${nsEsc}\\s*\\.\\s*(?:${propsUnion})\\s*\\(`, 'g')
      let match: RegExpExecArray | null
      while ((match = dotPattern.exec(info.masked)) !== null) {
        const openParen = info.masked.indexOf('(', match.index)
        record(info, match.index, openParen)
      }
      // Computed access: `xfh['knownBug'](...)`, `xfh["evaluateKnownBug"](...)`, `` xfh[`knownBug`](...) ``
      const computedPattern = new RegExp(`\\b${nsEsc}\\s*\\[\\s*(['"\x60])(?:${propsUnion})\\1\\s*\\]\\s*\\(`, 'g')
      while ((match = computedPattern.exec(info.text)) !== null) {
        if (info.masked.slice(match.index, match.index + ns.length) !== ns) continue
        const openParen = info.text.indexOf('(', match.index)
        record(info, match.index, openParen)
      }
    }
  }
  return refs
}

export function scanKnownBugs(root: string = REPO_ROOT): KnownBugRef[] {
  return scanKnownBugCalls(root)
    .filter((call): call is KnownBugRef => call.bugId !== null)
}

export function verifyTestArchitecture(root: string = REPO_ROOT): TestArchitectureReport {
  const problems: string[] = []
  const forbiddenReproDirs: string[] = []

  for (const dir of FORBIDDEN_REPRO_DIRS) {
    if (existsSync(join(root, dir))) {
      forbiddenReproDirs.push(dir)
      problems.push(`禁止保留临时复现目录：${dir}（改用所属测试层的 knownBug() 或参数化探针）`)
    }
  }

  const activeIds = readActiveBugIds(root)
  const refs = scanKnownBugCalls(root)
  const xfailBugIdSet = new Set<string>()
  const staleBugIdSet = new Set<string>()

  for (const ref of refs) {
    if (ref.bugId === null) {
      problems.push(`${ref.file}:${ref.line}: knownBug() 的缺陷 ID 无法静态解析（需写成字面量或同文件 const 字面量）`)
      continue
    }
    xfailBugIdSet.add(ref.bugId)
    if (!activeIds.has(ref.bugId)) {
      staleBugIdSet.add(ref.bugId)
      problems.push(`${ref.file}:${ref.line}: knownBug('${ref.bugId}') 对应的缺陷卡不在活跃区（_backlog/bugs/），请转正为普通 test() 或删除`)
    }
  }

  for (const file of walkTsFiles(join(root, 'tests'), [], root)) {
    const rel = relative(root, file).replaceAll('\\', '/')
    if (!rel.endsWith('.test.ts')) continue
    if (LEGACY_BATCH_NAMED_TEST_FILES.has(rel)) continue
    const name = basename(rel)
    if (BATCH_TEST_NAME_RE.test(name)) {
      problems.push(`新测试文件禁止按历史批次命名（bugfix/hunt/repro/vN），请归入被测模块或不变量族：${rel}`)
    }
  }

  return {
    problems,
    xfailCount: refs.length,
    xfailBugIds: [...xfailBugIdSet].sort(),
    staleXfailBugIds: [...staleBugIdSet].sort(),
    forbiddenReproDirs,
  }
}
