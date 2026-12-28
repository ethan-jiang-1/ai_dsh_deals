/**
 * Repository layout, TypeScript-only source enforcement, typed test naming,
 * and required docs/demo-data presence checks.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { DEFAULT_SKIPPED_DIRS, walkRepoFiles } from '../lib/shared-fs.ts'

function isDir(file: string): boolean {
  try {
    return statSync(file).isDirectory()
  } catch {
    return false
  }
}

// Legacy tests were written before the repo adopted typed test filenames. Keep
// them addressable for historical cards and evidence; every new test file must
// carry a type segment so `tests/**/*.<type>.test.ts` can select a test asset
// class (mirroring DSH's .client.spec.ts / .host.spec.ts / .e2e.ts split while
// keeping this Node repo's node:test `.test.ts` entrypoint).
const LEGACY_UNTYPED_LOCK = {
  reason: 'pre-v4 untyped test file kept for historical card references',
  expires: '2027-02-28',
  owner: '@deals-owner',
} as const

const LEGACY_UNTYPED_TEST_FILES: Readonly<Record<string, { readonly reason: string; readonly expires: string; readonly owner: string }>> = {
  'tests/checks/agent-notes.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/checks/backlog.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/checks/development-charter.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/checks/hygiene.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/checks/module-specifiers.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/checks/weekly-rhythm.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/client/client-module.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/client/view-render.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/csv.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/hardening.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/health.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/home.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/l1.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/money.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/overview.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/quote.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/rules.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/snapshot.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/engine/xlsx.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/host/host-route.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/tools/harness.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/tools/metrics.test.ts': LEGACY_UNTYPED_LOCK,
  'tests/tools/tooling.test.ts': LEGACY_UNTYPED_LOCK,
}

function todayLocalIso(): string {
  const override = process.env.CODE_INVARIANTS_TODAY
  if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return override
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
const TYPED_TEST_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:unit|contract|client|host|e2e|tooling)\.test\.ts$/

function checkTypeScriptOnly(root: string, fail: (msg: string) => void): void {
  const sourceDirs = ['packages', 'tests', 'checks', 'tools', 'probes', 'benchmarks']
  for (const dir of sourceDirs) {
    const abs = join(root, dir)
    if (!existsSync(abs)) continue
    const jsFiles = walkRepoFiles(root, abs, {
      skippedDirs: DEFAULT_SKIPPED_DIRS,
      predicate: (candidate) => /\.(?:js|mjs|cjs|jsx)$/.test(candidate),
    })
    for (const file of jsFiles) {
      fail(`项目只接受 TypeScript 源文件；发现遗留 JavaScript：${relative(root, file)}`)
    }
  }
  for (const file of ['tsconfig.json', 'packages/dsh-deals-butler/tsconfig.build.json']) {
    if (!existsSync(join(root, file))) fail(`缺少 TypeScript 配置：${file}`)
  }
}

function checkTestNaming(root: string, fail: (msg: string) => void): void {
  const testFiles = walkRepoFiles(root, join(root, 'tests'), {
    skippedDirs: DEFAULT_SKIPPED_DIRS,
    predicate: (candidate) => /\.[cm]?tsx?$/.test(candidate),
  })
  const today = todayLocalIso()
  const testFileSet = new Set(testFiles.map((file) => relative(root, file).replaceAll('\\', '/')))
  for (const [exemptRel, meta] of Object.entries(LEGACY_UNTYPED_TEST_FILES)) {
    if (!meta.reason.trim() || !meta.owner.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(meta.expires)) {
      fail(`LEGACY_UNTYPED_TEST_FILES['${exemptRel}'] 缺少有效三锁（reason/expires/owner）`)
    } else if (meta.expires < today) {
      fail(`LEGACY_UNTYPED_TEST_FILES['${exemptRel}'] 三锁豁免已过期（${meta.expires} < ${today}）`)
    }
    if (existsSync(join(root, 'tests/checks/agent-notes.test.ts')) && !testFileSet.has(exemptRel)) {
      fail(`LEGACY_UNTYPED_TEST_FILES['${exemptRel}'] 文件已不存在，请删除过期豁免`)
    }
  }
  for (const file of testFiles) {
    const relativeFile = relative(root, file).replaceAll('\\', '/')
    if (relativeFile.startsWith('tests/helpers/') && !relativeFile.endsWith('.test.ts') && !/\.(?:spec|test)\.(?:[cm]?ts|tsx)$/.test(relativeFile)) continue
    if (!relativeFile.endsWith('.test.ts')) {
      const name = relativeFile.split('/').at(-1) ?? relativeFile
      const looksLikeTest = /\.(?:spec|test)\.(?:[cm]?ts|tsx)$/.test(name)
        || /\bfrom\s+['"]node:test['"]/.test(readFileSync(file, 'utf8'))
      if (looksLikeTest) {
        fail(`tests 下的测试文件必须使用 <subject>.<type>.test.ts（pnpm test 只执行 **/*.test.ts）：${relativeFile}`)
      }
      continue
    }
    if (Object.hasOwn(LEGACY_UNTYPED_TEST_FILES, relativeFile)) continue
    const name = relativeFile.split('/').at(-1) ?? relativeFile
    if (!TYPED_TEST_FILE.test(name)) {
      fail(`tests 新文件名必须是 <subject>.<type>.test.ts（type=unit/contract/client/host/e2e/tooling）：${relativeFile}`)
    }
  }
}

function checkLayout(root: string, fail: (msg: string) => void): void {
  for (const file of [
    'README.md',
    'AGENTS.md',
    'docs/GLOSSARY.md',
    'package.json',
    'checks/README.md',
    'checks/rules/hygiene.ts',
    'tests/README.md',
    'probes/README.md',
    'probes/dsh/harness-smoke.ts',
    'probes/browser/page-smoke.ts',
    'probes/bundles/harness-preset-probe/package.json',
    'probes/bundles/harness-preset-probe/cordis.patch.yml',
    'probes/bundles/harness-preset-probe/index.ts',
    'tools/README.md',
    'runtime/README.md',
    'docs/README.md',
    'docs/product/README.md',
    'docs/design/README.md',
    'docs/design/AGENTS.md',
    'docs/operations/README.md',
    'docs/verification/README.md',
    '.agents/skills/README.md',
    'CHARTER.md',
    '.agents/skills/deals-tdd-bdd/SKILL.md',
  ]) {
    if (!existsSync(join(root, file))) fail(`布局缺少 ${file}`)
  }
  for (const dir of ['packages', 'deals-workspace', 'docs', 'notes', '_backlog', 'checks', 'tests', 'probes', 'tools', 'runtime', '.agents/skills']) {
    if (!isDir(join(root, dir))) fail(`布局缺少目录 ${dir}/`)
  }
  for (const legacy of ['packages/dsh-deals-butler/index.js', 'packages/dsh-deals-butler/client.js', 'packages/dsh-deals-butler/tools.js', 'packages/dsh-deals-butler/skills', 'examples', 'scripts', 'docs/PRODUCT.md', 'docs/ARCHITECTURE.md', 'docs/DATA-CONTRACT.md', 'docs/EVIDENCE.md', 'docs/OPERATIONS.md', 'docs/ROADMAP.md', 'docs/VERIFICATION.md', 'GLOSSARY.md', 'tests/repro', '_backlog/repro', '_backlog/bugs/_repro']) {
    if (existsSync(join(root, legacy))) fail(`已迁移的旧路径不应保留：${legacy}`)
  }
}

function checkDocsAndData(root: string, fail: (msg: string) => void): void {
  for (const file of [
    'docs/product/PRODUCT.md',
    'docs/AGENTS.md',
    'docs/design/ARCHITECTURE.md',
    'docs/design/DATA-CONTRACT.md',
    'docs/design/EVIDENCE.md',
    'docs/design/AGENTS.md',
    'docs/operations/OPERATIONS.md',
    'docs/operations/AUTHORIZATION.md',
    'docs/product/ROADMAP.md',
    'docs/verification/VERIFICATION.md',
    'docs/GLOSSARY.md',
    'notes/README.md',
    'notes/AGENTS.md',
  ]) {
    if (!existsSync(join(root, file))) fail(`缺少文档：${file}`)
  }
  if (existsSync(join(root, 'docs', 'adr'))) fail('docs/adr 已迁移为 notes；不要保留两套决定记录')
  if (!existsSync(join(root, 'packages/dsh-deals-butler/presets/deals/skills'))) {
    fail('缺少包内 harness 结构：packages/dsh-deals-butler/presets/deals/skills')
  }
  const dataRoot = join(root, 'deals-workspace', '生意管家')
  for (const file of [
    '销售/目标.csv',
    '销售/商机表.csv',
    '销售/合同.csv',
    '销售/回款计划.csv',
    '销售/互动态.csv',
    '销售/信号.csv',
    '报价/报价单.csv',
    '报价/历史项目.csv',
    '快照/2026-12-10.json',
    '规则.json',
  ]) {
    if (!existsSync(join(dataRoot, file))) fail(`演示数据缺少 ${file}`)
  }
}

export const ALLOWED_ROOT_DIRS: ReadonlySet<string> = new Set([
  '.agents',
  '.git',
  '.github',
  '.pi',
  '.pnpm-store',
  '_backlog',
  '_dist',
  'assets',
  'benchmarks',
  'checks',
  'deals-workspace',
  'docs',
  'node_modules',
  'notes',
  'packages',
  'probes',
  'runtime',
  'tests',
  'tools',
])

function checkRootDirs(root: string, fail: (msg: string) => void): void {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const isTopDir = entry.isDirectory() || (entry.isSymbolicLink() && isDir(join(root, entry.name)))
    if (!isTopDir) continue
    if (!ALLOWED_ROOT_DIRS.has(entry.name)) {
      fail(`仓库根目录出现未经人工批准的新增目录：${entry.name}；新建顶层目录必须先获用户明确批准并登记 checks/rules/repo-layout.ts 的 ALLOWED_ROOT_DIRS`)
    }
  }
}

export function verifyRepoLayout(root: string): string[] {
  const problems: string[] = []
  const fail = (msg: string): void => { problems.push(msg) }
  checkRootDirs(root, fail)
  checkTypeScriptOnly(root, fail)
  checkTestNaming(root, fail)
  checkDocsAndData(root, fail)
  checkLayout(root, fail)
  return problems
}
