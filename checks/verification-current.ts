/**
 * Freshness gate for the current verification record.
 *
 * The dated VERIFICATION.md log is historical; the machine-readable
 * `current-verification.json` is the only "current" state. Its sourceDigest
 * covers code, tests, tools, checks, probes, benchmarks, config, docs, notes,
 * agent instructions, backlog text and .gitignore (everything except the record
 * itself), so a later
 * change cannot silently keep an old green record. The record also carries the
 * cheap counts that `verify` can rederive; tests/pass/fail/gateNegative remain
 * self-reported and are treated as an asserted run summary.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyAgentNotes } from './agent-notes.ts'
import { verifyBacklog } from './backlog.ts'
import { verifyContractTestMap } from './contract-map.ts'
import { isGeneratedLibPath, verifyTestArchitecture } from './test-architecture.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIGEST_DIRS = ['packages', 'tests', 'tools', 'checks', 'probes', 'benchmarks', 'deals-workspace', '.github', 'docs', 'notes', '.agents', '_backlog']
const DIGEST_FILES = ['package.json', 'tsconfig.json', 'pnpm-lock.yaml', 'AGENTS.md', 'README.md', 'CHARTER.md', '.gitignore']
const SKIPPED_DIRS = new Set(['.git', 'node_modules', '.pnpm-store', 'runtime', '_dist', 'dist', 'coverage', '.cache', '.vite'])
const EXCLUDED_DIGEST_FILES = new Set(['docs/verification/current-verification.json'])
const BACKLOG_TEXT_RE = /\.(?:md|json|ya?ml|ts|txt)$/i

function collectFiles(root: string, dir: string, out: string[]): void {
  const absolute = join(root, dir)
  if (!existsSync(absolute)) return
  let entries
  try {
    entries = readdirSync(absolute, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (SKIPPED_DIRS.has(entry.name)) continue
    const relativePath = join(dir, entry.name).replaceAll('\\', '/')
    if (entry.isDirectory() && isGeneratedLibPath(relativePath)) continue
    if (EXCLUDED_DIGEST_FILES.has(relativePath)) continue
    if (entry.isDirectory()) collectFiles(root, relativePath, out)
    else if (entry.isFile()) {
      if (relativePath.startsWith('_backlog/') && !BACKLOG_TEXT_RE.test(entry.name)) continue
      out.push(relativePath)
    }
  }
}

export function computeVerificationSourceDigest(root: string = REPO_ROOT): string {
  const files: string[] = []
  for (const dir of DIGEST_DIRS) collectFiles(root, dir, files)
  for (const file of DIGEST_FILES) {
    if (existsSync(join(root, file))) files.push(file)
  }
  const unique = [...new Set(files)].sort()
  const hash = createHash('sha256')
  for (const file of unique) {
    const absolute = join(root, file)
    let stat
    try {
      stat = statSync(absolute)
    } catch {
      continue
    }
    if (!stat.isFile()) continue
    hash.update(file)
    hash.update('\0')
    hash.update(readFileSync(absolute))
    hash.update('\0')
  }
  return hash.digest('hex')
}

export interface VerificationCounts {
  readonly bugs: number
  readonly notes: number
  readonly issues: number
  readonly methods: number
  readonly contractRows: number
  readonly xfail: number
}

export function collectVerificationCounts(root: string = REPO_ROOT): VerificationCounts {
  const backlog = verifyBacklog({ root })
  const notes = verifyAgentNotes(root)
  const trace = verifyContractTestMap(root)
  const testArch = verifyTestArchitecture(root)
  return {
    bugs: backlog.summary.bugs,
    notes: notes.notes.length,
    issues: backlog.summary.issues,
    methods: backlog.summary.methods,
    contractRows: trace.rows,
    xfail: testArch.xfailCount,
  }
}

function countActiveBugs(root: string): number {
  const dir = join(root, '_backlog', 'bugs')
  if (!existsSync(dir)) return 0
  return readdirSync(dir).filter((name) => /^BUG-\d{3,5}-.+\.md$/.test(name)).length
}

function countTestFiles(root: string): number {
  const base = join(root, 'tests')
  if (!existsSync(base)) return 0
  let count = 0
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const full = join(dir, entry.name)
      const rel = relative(root, full).replaceAll('\\', '/')
      if (entry.isDirectory() && isGeneratedLibPath(rel)) continue
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile() && entry.name.endsWith('.test.ts')) count += 1
    }
  }
  walk(base)
  return count
}

export interface CurrentVerificationReport {
  readonly problems: string[]
  readonly record: Record<string, unknown> | null
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function verifyCurrentVerification(root: string = REPO_ROOT, counts?: VerificationCounts): CurrentVerificationReport {
  const problems: string[] = []
  const file = join(root, 'docs', 'verification', 'current-verification.json')
  if (!existsSync(file)) {
    return { problems: ['缺少 docs/verification/current-verification.json；复跑 pnpm check:full 后更新当前验证状态'], record: null }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    return { problems: [`current-verification.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`], record: null }
  }
  if (!isPlainObject(parsed)) return { problems: ['current-verification.json 顶层必须是对象'], record: null }
  const record = parsed
  if (record.schema !== 2) problems.push('current-verification.json 的 schema 必须是 2')
  if (record.command !== 'pnpm check:full') problems.push('current-verification.json 的 command 必须是 pnpm check:full')
  if (record.exit !== 0) problems.push('current-verification.json 的 exit 必须是 0')
  if (typeof record.verifiedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.verifiedAt)) {
    problems.push('current-verification.json 缺少 YYYY-MM-DD verifiedAt')
  }
  if (typeof record.sourceDigest !== 'string' || !/^[0-9a-f]{64}$/.test(record.sourceDigest)) {
    problems.push('current-verification.json 缺少 64 位 sourceDigest')
  } else {
    const actual = computeVerificationSourceDigest(root)
    if (record.sourceDigest !== actual) {
      problems.push(`current-verification.json 的 sourceDigest 与当前源码不一致（记录 ${record.sourceDigest}，实际 ${actual}）；复跑 pnpm check:full 后用 pnpm verification:digest 更新`)
    }
  }

  const recordCounts = isPlainObject(record.counts) ? record.counts : null
  if (recordCounts === null) {
    problems.push('current-verification.json 缺少 counts 对象')
    return { problems, record }
  }
  const requiredCounts = ['tests', 'pass', 'fail', 'xfail', 'bugs', 'activeBugs', 'notes', 'issues', 'methods', 'contractRows', 'gateNegative', 'testFiles']
  for (const field of requiredCounts) {
    if (!Number.isInteger(recordCounts[field]) || (recordCounts[field] as number) < 0) {
      problems.push(`current-verification.json 的 counts.${field} 必须是非负整数`)
    }
  }
  const asNumber = (field: string) => Number.isInteger(recordCounts[field]) ? recordCounts[field] as number : -1
  const tests = asNumber('tests')
  const pass = asNumber('pass')
  const fail = asNumber('fail')
  if (tests >= 0 && pass >= 0 && fail >= 0 && tests !== pass + fail) {
    problems.push(`current-verification.json 的 counts.tests=${tests} 不等于 pass+fail=${pass + fail}`)
  }
  if (record.exit === 0 && fail > 0) problems.push('current-verification.json 的 exit=0 却记录 fail>0')
  const testFiles = countTestFiles(root)
  if (tests >= 0 && tests < testFiles) problems.push(`current-verification.json 的 counts.tests=${tests} 小于当前 tests/*.test.ts 文件数 ${testFiles}`)
  if (asNumber('testFiles') !== testFiles) {
    problems.push(`current-verification.json 的 counts.testFiles=${asNumber('testFiles')} 与当前 tests/*.test.ts 文件数 ${testFiles} 不一致`)
  }
  const activeBugs = countActiveBugs(root)
  if (asNumber('activeBugs') !== activeBugs) {
    problems.push(`current-verification.json 的 counts.activeBugs=${asNumber('activeBugs')} 与当前活跃 bug 卡 ${activeBugs} 不一致`)
  }
  if (asNumber('gateNegative') < 0) problems.push('current-verification.json 缺少有效的 counts.gateNegative')

  const actualCounts = counts ?? collectVerificationCounts(root)
  for (const field of ['bugs', 'notes', 'issues', 'methods', 'contractRows', 'xfail'] as const) {
    const recorded = asNumber(field)
    const actual = actualCounts[field]
    if (recorded !== actual) {
      problems.push(`current-verification.json 的 counts.${field}=${recorded} 与当前 ${actual} 不一致；复跑 pnpm check:full 后更新`)
    }
  }
  return { problems, record }
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  if (process.argv.includes('--print')) {
    console.log(computeVerificationSourceDigest())
  } else {
    const report = verifyCurrentVerification()
    if (report.problems.length > 0) {
      for (const problem of report.problems) console.error(`✗ ${problem}`)
      process.exitCode = 1
    } else {
      console.log('verification-current: ok')
    }
  }
}
