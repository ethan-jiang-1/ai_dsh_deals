/**
 * Freshness gate for the current verification record.
 *
 * The dated VERIFICATION.md log is historical; the machine-readable
 * `current-verification.json` is the only "current" state. Its sourceDigest
 * covers code (packages/tests/tools/checks/probes/benchmarks/deals-workspace/.github),
 * config (package.json/tsconfig/pnpm-lock/.gitignore), the four contract
 * documents and model-visible skill/workflow markdown inside code dirs. Prose
 * (AGENTS.md/README.md anywhere, CHARTER, notes, .agents, backlog, non-contract
 * docs) is intentionally out: documentation consistency is checked by links and
 * review, and editing prose must not invalidate a verification run. The record
 * also carries cheap counts and a schema-3 provenance receipt. Only
 * `tools/verification/check-full.ts` writes it after all steps exit 0; verify
 * checks the receipt shape and the recomputable counts. This makes the default
 * path produce truthful provenance, not a cryptographic proof against a forged
 * hand edit.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyAgentNotes } from './agent-notes.ts'
import { verifyBacklog } from './backlog.ts'
import { CONTRACTS as CONTRACT_DOCS, verifyContractTestMap } from './contract-map.ts'
import { isGeneratedLibPath, walkRepoFiles } from '../lib/shared-fs.ts'
import { verifyTestArchitecture } from './test-architecture.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const CURRENT_VERIFICATION_SCHEMA = 3
export const CHECK_FULL_RUNNER = 'tools/verification/check-full.ts'
export const CHECK_FULL_STEP_IDS = [
  'typecheck', 'build', 'tests', 'verify', 'gate-negative', 'test-teeth', 'runtime', 'build-dist', 'dist-smoke',
] as const
const DIGEST_DIRS = ['packages', 'tests', 'tools', 'checks', 'probes', 'benchmarks', 'deals-workspace', '.github']
const DIGEST_FILES = ['package.json', 'tsconfig.json', 'pnpm-lock.yaml', '.gitignore']
const DIGEST_CONTRACT_FILES = CONTRACT_DOCS
const SKIPPED_DIRS = new Set(['.git', 'node_modules', '.pnpm-store', 'runtime', '_dist', 'dist', 'coverage', '.cache', '.vite'])

function collectFiles(root: string, dir: string, out: string[]): void {
  const start = join(root, dir)
  if (!existsSync(start)) return
  for (const full of walkRepoFiles(root, start, { skippedDirs: SKIPPED_DIRS })) {
    const relativePath = relative(root, full).replaceAll('\\', '/')
    const basename = relativePath.slice(relativePath.lastIndexOf('/') + 1)
    if (basename === 'AGENTS.md' || basename === 'README.md') continue
    out.push(relativePath)
  }
}

export function computeVerificationSourceDigest(root: string = REPO_ROOT): string {
  const files: string[] = []
  for (const dir of DIGEST_DIRS) collectFiles(root, dir, files)
  for (const file of [...DIGEST_FILES, ...DIGEST_CONTRACT_FILES]) {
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

export function countActiveVerificationBugs(root: string): number {
  const dir = join(root, '_backlog', 'bugs')
  if (!existsSync(dir)) return 0
  return readdirSync(dir).filter((name) => /^BUG-\d{3,5}-.+\.md$/.test(name)).length
}

export function countVerificationTestFiles(root: string = REPO_ROOT): number {
  const base = join(root, 'tests')
  if (!existsSync(base)) return 0
  return walkRepoFiles(root, base, {
    skippedDirs: new Set(['.git', 'node_modules']),
    predicate: (file) => file.endsWith('.test.ts') && !isGeneratedLibPath(relative(root, file)),
  }).length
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
  if (record.schema !== CURRENT_VERIFICATION_SCHEMA) {
    problems.push(`current-verification.json 的 schema 必须是 ${CURRENT_VERIFICATION_SCHEMA}`)
  }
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
      problems.push(`current-verification.json 的 sourceDigest 与当前源码不一致（记录 ${record.sourceDigest}，实际 ${actual}）；复跑 pnpm check:full 生成新的机器回执，不要手填 counts`)
    }
  }
  if (typeof record.dsh !== 'string' || record.dsh.trim() === '') {
    problems.push('current-verification.json 缺少 dsh 版本记录')
  }
  if (typeof record.node !== 'string' || record.node.trim() === '') {
    problems.push('current-verification.json 缺少 node 版本记录')
  }

  const provenance = isPlainObject(record.provenance) ? record.provenance : null
  if (provenance === null) {
    problems.push('current-verification.json 缺少 provenance 机器回执（必须由 pnpm check:full 生成，禁止手填 counts）')
  } else {
    if (provenance.runner !== CHECK_FULL_RUNNER) {
      problems.push(`current-verification.json provenance.runner 必须是 ${CHECK_FULL_RUNNER}`)
    }
    if (typeof provenance.runId !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(provenance.runId)) {
      problems.push('current-verification.json provenance.runId 必须是 8–128 位机器运行标识')
    }
    const startedAt = typeof provenance.startedAt === 'string' ? Date.parse(provenance.startedAt) : Number.NaN
    const completedAt = typeof provenance.completedAt === 'string' ? Date.parse(provenance.completedAt) : Number.NaN
    if (!Number.isFinite(startedAt) || !Number.isFinite(completedAt) || startedAt > completedAt) {
      problems.push('current-verification.json provenance.startedAt/completedAt 必须是递增的 ISO 时间')
    }
    const stepRecords = Array.isArray(provenance.steps) ? provenance.steps : []
    if (stepRecords.length !== CHECK_FULL_STEP_IDS.length) {
      problems.push(`current-verification.json provenance.steps 必须按顺序包含 ${CHECK_FULL_STEP_IDS.join(', ')}`)
    } else {
      for (let i = 0; i < CHECK_FULL_STEP_IDS.length; i += 1) {
        const step = stepRecords[i]
        if (!isPlainObject(step)) {
          problems.push(`current-verification.json provenance.steps[${i}] 必须是对象`)
          continue
        }
        if (step.id !== CHECK_FULL_STEP_IDS[i]) {
          problems.push(`current-verification.json provenance.steps[${i}].id 必须是 ${CHECK_FULL_STEP_IDS[i]}（顺序固定）`)
        }
        if (step.exit !== 0) problems.push(`current-verification.json provenance.steps[${i}].exit 必须为 0`)
        if (!Number.isInteger(step.durationMs) || (step.durationMs as number) < 0) {
          problems.push(`current-verification.json provenance.steps[${i}].durationMs 必须是非负整数`)
        }
      }
    }
  }

  const recordCounts = isPlainObject(record.counts) ? record.counts : null
  if (recordCounts === null) {
    problems.push('current-verification.json 缺少 counts 对象')
    return { problems, record }
  }
  const requiredCounts = ['tests', 'pass', 'fail', 'xfail', 'activeBugs', 'contractRows', 'gateNegative', 'testTeeth', 'testFiles']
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
  const testFiles = countVerificationTestFiles(root)
  if (tests >= 0 && tests < testFiles) problems.push(`current-verification.json 的 counts.tests=${tests} 小于当前 tests/*.test.ts 文件数 ${testFiles}`)
  if (asNumber('testFiles') !== testFiles) {
    problems.push(`current-verification.json 的 counts.testFiles=${asNumber('testFiles')} 与当前 tests/*.test.ts 文件数 ${testFiles} 不一致`)
  }
  const activeBugs = countActiveVerificationBugs(root)
  if (asNumber('activeBugs') !== activeBugs) {
    problems.push(`current-verification.json 的 counts.activeBugs=${asNumber('activeBugs')} 与当前活跃 bug 卡 ${activeBugs} 不一致`)
  }
  if (asNumber('gateNegative') < 1) problems.push('current-verification.json 缺少有效的 counts.gateNegative（至少为 1）')
  if (asNumber('testTeeth') < 1) problems.push('current-verification.json 缺少有效的 counts.testTeeth（至少为 1）')

  const actualCounts = counts ?? collectVerificationCounts(root)
  for (const field of ['contractRows', 'xfail'] as const) {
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
