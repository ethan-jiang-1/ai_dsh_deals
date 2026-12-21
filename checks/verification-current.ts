/**
 * Freshness gate for the current verification record.
 *
 * The dated VERIFICATION.md log is historical; the machine-readable
 * `current-verification.json` is the only "current" state. Its sourceDigest
 * covers every code/test/tool/check/probe/benchmark/config input, so a later
 * code change cannot silently keep an old green record. Documentation-only
 * edits do not invalidate the record.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIGEST_DIRS = ['packages', 'tests', 'tools', 'checks', 'probes', 'benchmarks', 'deals-workspace', '.github']
const DIGEST_FILES = ['package.json', 'tsconfig.json', 'pnpm-lock.yaml']
const SKIPPED_DIRS = new Set(['.git', 'node_modules', '.pnpm-store', 'runtime', '_dist', 'lib', 'dist', 'coverage', '.cache', '.vite'])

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
    if (entry.isDirectory()) collectFiles(root, relativePath, out)
    else if (entry.isFile()) out.push(relativePath)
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

export interface CurrentVerificationReport {
  readonly problems: string[]
  readonly record: Record<string, unknown> | null
}

export function verifyCurrentVerification(root: string = REPO_ROOT): CurrentVerificationReport {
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
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { problems: ['current-verification.json 顶层必须是对象'], record: null }
  }
  const record = parsed as Record<string, unknown>
  if (record.schema !== 1) problems.push('current-verification.json 的 schema 必须是 1')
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
