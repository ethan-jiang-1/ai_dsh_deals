/**
 * Single source of truth for Test & Performance Architecture 3.0 gates:
 * - Zero retired temporary repro directories (`tests/repro`, `_backlog/repro`, `_backlog/bugs/_repro`).
 * - Every `knownBug('BUG-NNN', ...)` call must correspond to an active bug card in `_backlog/bugs/`.
 * - No new batch-named test files (`bugfix`, `hunt`, `repro`, `vN`); grandfathered legacy files stay intact.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(dirnameCompat(fileURLToPath(import.meta.url)), '..')

function dirnameCompat(p: string): string {
  return resolve(p, '..')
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

function walkTsFiles(dir: string, out: string[] = []): string[] {
  if (!isDir(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === 'node_modules' || entry.name === 'lib' || entry.name === '.git') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkTsFiles(full, out)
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

function knownBugLocalNames(text: string): string[] {
  const names = new Set<string>(['knownBug'])
  for (const match of text.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*['"][^'"]*xfail(?:\.[cm]?[jt]s)?['"]/g)) {
    for (const part of match[1].split(',')) {
      const cleaned = part.trim().replace(/^type\s+/, '')
      const alias = /^knownBug\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/.exec(cleaned)
      if (alias) names.add(alias[1])
    }
  }
  for (const match of text.matchAll(/\bimport\s*\*\s*as\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s*['"][^'"]*xfail(?:\.[cm]?[jt]s)?['"]/g)) {
    names.add(`${match[1]}\\.knownBug`)
  }
  return [...names]
}

function scanKnownBugCalls(root: string = REPO_ROOT): KnownBugCall[] {
  const refs: KnownBugCall[] = []
  for (const sub of ['tests', 'probes']) {
    const base = join(root, sub)
    for (const file of walkTsFiles(base)) {
      const rel = relative(root, file).replaceAll('\\', '/')
      if (rel === 'tests/helpers/xfail.ts') continue
      const text = stripComments(readFileSync(file, 'utf8'))
      const masked = maskStringLiterals(text)
      const callNames = knownBugLocalNames(text)
      const callPattern = new RegExp(`\\b(?:${callNames.join('|')})\\s*\\(`, 'g')
      let match: RegExpExecArray | null
      while ((match = callPattern.exec(masked)) !== null) {
        const openParen = masked.indexOf('(', match.index)
        const argument = firstArgumentOf(text, openParen)
        const line = text.slice(0, match.index).split('\n').length
        refs.push({ bugId: resolveKnownBugId(text, argument), file: rel, line })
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

  for (const file of walkTsFiles(join(root, 'tests'))) {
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
