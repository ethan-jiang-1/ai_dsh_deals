import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { archiveBug, bugStats, createBug, refreshBugIndex, slugifyTitle, titleSimilarity } from '../../tools/governance/bugs.ts'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const README = readFileSync(join(REPO_ROOT, '_backlog', 'bugs', 'README.md'), 'utf8')
const FIXED_README = '# fixed_bugs\n\n| 卡 | 标题 | 日期 |\n|---|---|---|\n'
const SUSPENDED_README = '# suspended_bugs\n\n| 卡 | 迁入原因 | 日期 |\n|---|---|---|\n| （空） | | |\n'

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), 'deals-bugs-tool-'))
  for (const dir of ['_backlog/bugs', '_backlog/_archived/fixed_bugs', '_backlog/_archived/suspended_bugs', 'tests/engine']) {
    mkdirSync(join(root, dir), { recursive: true })
  }
  writeFileSync(join(root, '_backlog', 'bugs', 'README.md'), README)
  writeFileSync(join(root, '_backlog', '_archived', 'fixed_bugs', 'README.md'), FIXED_README)
  writeFileSync(join(root, '_backlog', '_archived', 'suspended_bugs', 'README.md'), SUSPENDED_README)
  return root
}

test('bug tool creates a 排查中 card with source frontmatter and updates the index', () => {
  const root = fixtureRoot()
  try {
    const result = createBug({
      title: '测试 bug 工具',
      severity: 'P2',
      source: 'e2e',
      how: '真实页面状态测试',
      symptom: '页面显示了错误内容',
      slug: 'test-bug-tool',
    }, root)
    assert.equal(result.id, 'BUG-001')
    const card = readFileSync(result.file, 'utf8')
    assert.match(card, /^---\nstatus: 排查中\nseverity: P2\nopened: \d{4}-\d{2}-\d{2}\nsource: e2e\n---\n/)
    assert.match(card, /# BUG-001：测试 bug 工具/)
    assert.match(card, /## 抓法\n\n真实页面状态测试/)
    assert.match(card, /## 症状\n\n页面显示了错误内容/)

    const readme = readFileSync(join(root, '_backlog', 'bugs', 'README.md'), 'utf8')
    assert.match(readme, /\| \[BUG-001\]\(BUG-001-test-bug-tool\.md\) \| P2 \| e2e \| 测试 bug 工具 \| 排查中 \|/)
    assert.match(readme, /\| e2e \| 端到端测试 \|[^\n]*\| 1 \|/)
    assert.match(readme, /\| contract \| 合同定向探索 \|[^\n]*\| 0 \|/)
    assert.equal(readme.includes('BUG-001-fixture'), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('bug tool refuses a duplicate active title early and leaves the index intact', () => {
  const root = fixtureRoot()
  try {
    createBug({
      title: '重复标题',
      severity: 'P2',
      source: 'contract',
      how: '引擎边界脚本',
      symptom: '第一次',
      slug: 'duplicate-title',
    }, root)
    const before = readFileSync(join(root, '_backlog', 'bugs', 'README.md'), 'utf8')
    assert.throws(() => createBug({
      title: '重复标题',
      severity: 'P2',
      source: 'contract',
      how: '引擎边界脚本',
      symptom: '第二次',
      slug: 'duplicate-title-2',
    }, root), /可能重复/)
    assert.equal(readFileSync(join(root, '_backlog', 'bugs', 'README.md'), 'utf8'), before)
    assert.equal(bugStats(root).total, 1)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('bug tool accepts a full body file and normalizes its slug/title', () => {
  const root = fixtureRoot()
  try {
    const body = join(root, 'body.md')
    writeFileSync(body, '## 症状\n\n完整症状\n\n## 复现\n\n命令\n')
    const result = createBug({
      title: 'Body file bug',
      severity: 'P1',
      source: 'audit',
      how: '对照归档卡',
      'body-file': body,
    }, root)
    assert.equal(result.id, 'BUG-001')
    const card = readFileSync(result.file, 'utf8')
    assert.match(card, /## 抓法\n\n对照归档卡\n\n## 症状\n\n完整症状/)
    assert.match(card, /## 复现\n\n命令/)
    assert.equal(result.file.endsWith('BUG-001-body-file-bug.md'), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('bug tool rejects retired --repro-file option', () => {
  const root = fixtureRoot()
  try {
    const script = join(root, 'repro-one.ts')
    writeFileSync(script, 'console.log("red loop")\n')
    assert.throws(() => createBug({
      title: 'Repro file bug',
      severity: 'P2',
      source: 'contract',
      how: '合同边界脚本',
      symptom: '错误结果',
      slug: 'repro-file-bug',
      'repro-file': script,
    }, root), /--repro-file 已退役/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('archiveBug moves fixed cards, refuses leftover knownBug(), and updates suspended placeholder row', () => {
  const root = fixtureRoot()
  try {
    const created = createBug({
      title: 'Fixable bug',
      severity: 'P2',
      source: 'contract',
      how: 'contract check',
      symptom: 'wrong output',
      slug: 'fixable-bug',
    }, root)
    const testFile = join(root, 'tests', 'engine', 'sample.contract.test.ts')
    writeFileSync(testFile, "knownBug('BUG-001', () => { throw new Error('boom') })\n")
    writeFileSync(
      created.file,
      [
        '---',
        'status: 已修',
        'severity: P2',
        'opened: 2026-12-22',
        'source: contract',
        '---',
        '',
        '# BUG-001：Fixable bug',
        '',
        '> 严重级别：P2｜发现：2026-12-22｜状态：已修',
        '',
        '审查：通过 — test',
        '',
        '```json fix-evidence',
        '{"changes":["a.ts"],"red":{"command":"cmd","exit":1},"green":{"command":"cmd","exit":0},"guard":{"path":"a.ts"}}',
        '```',
        '',
      ].join('\n'),
    )
    assert.equal(bugStats(root).reproHealth.xfailCount, 1)
    assert.throws(() => archiveBug({ id: 'BUG-001', to: 'fixed', date: '2026-12-22' }, root), /仍有未转正的 knownBug/)

    // Promote knownBug() out of the test file and archive cleanly.
    writeFileSync(testFile, "test('fixed', () => {})\n")
    const archived = archiveBug({ id: 'BUG-001', to: 'fixed', date: '2026-12-22' }, root)
    assert.equal(archived.to, '_backlog/_archived/fixed_bugs/BUG-001-fixable-bug.md')
    assert.match(readFileSync(join(root, '_backlog/_archived/fixed_bugs/README.md'), 'utf8'), /\[BUG-001\]\(BUG-001-fixable-bug\.md\)/)
    assert.equal(readFileSync(join(root, '_backlog/bugs/README.md'), 'utf8').includes('BUG-001-fixable-bug.md'), false)

    // Suspended bug replaces placeholder row.
    const susp = createBug({
      title: 'Deferred bug',
      severity: 'P2',
      source: 'audit',
      how: 'audit',
      symptom: 'minor drift',
      slug: 'deferred-bug',
    }, root)
    writeFileSync(
      susp.file,
      readFileSync(susp.file, 'utf8').replace('status: 排查中', 'status: 待修').replace('状态：排查中', '状态：待修'),
    )
    archiveBug({ id: 'BUG-002', to: 'suspended', reason: '等待上游修复', date: '2026-12-22' }, root)
    const suspReadme = readFileSync(join(root, '_backlog/_archived/suspended_bugs/README.md'), 'utf8')
    assert.equal(suspReadme.includes('（空）'), false)
    assert.match(suspReadme, /\[BUG-002\]\(BUG-002-deferred-bug\.md\) \| 等待上游修复 \| 2026-12-22/)
    assert.equal(bugStats(root).reproHealth.xfailCount, 0)
    assert.deepEqual(bugStats(root).reproHealth.forbiddenReproDirs, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('bug tool stats and title helpers are deterministic', () => {
  const root = fixtureRoot()
  try {
    createBug({
      title: 'Stats bug',
      severity: 'P0',
      source: 'runtime',
      how: '用户报障',
      symptom: '运行中报错',
      slug: 'stats-bug',
    }, root)
    const stats = bugStats(root)
    assert.equal(stats.total, 1)
    assert.equal(stats.active, 1)
    assert.deepEqual(stats.bySeverity, { P0: 1, P1: 0, P2: 0 })
    assert.equal(stats.bySource.runtime, 1)
    assert.equal((stats.byStatus as any)['排查中'], 1)
    assert.equal(slugifyTitle('Hello World!'), 'hello-world')
    assert.equal(slugifyTitle('只有中文'), 'bug')
    assert.ok(titleSimilarity('快照重复 ID 最后一行', '快照重复 ID 取最后一行') >= 0.5)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('refreshBugIndex regenerates the active table from card files', () => {
  const root = fixtureRoot()
  try {
    createBug({
      title: 'First',
      severity: 'P2',
      source: 'toolchain',
      how: '工具链自测',
      symptom: 's',
      slug: 'first',
    }, root)
    const readmePath = join(root, '_backlog', 'bugs', 'README.md')
    writeFileSync(readmePath, readFileSync(readmePath, 'utf8').replace('| [BUG-001](BUG-001-first.md) | P2 | toolchain | First | 排查中 |', '| stale |'))
    const result = refreshBugIndex(root)
    assert.equal(result.count, 1)
    assert.match(readFileSync(readmePath, 'utf8'), /\| \[BUG-001\]\(BUG-001-first\.md\) \| P2 \| toolchain \| First \| 排查中 \|/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('refreshBugIndex escapes bug-index end marker comments in titles (BUG-083)', () => {
  const root = fixtureRoot()
  try {
    createBug({
      title: '注入测试 <!-- bug-index:end --> 后缀',
      severity: 'P2',
      source: 'toolchain',
      how: '工具链自测',
      symptom: 'marker injection',
      slug: 'marker-injection',
    }, root)
    const readmePath = join(root, '_backlog', 'bugs', 'README.md')
    const first = readFileSync(readmePath, 'utf8')
    assert.equal(first.includes('注入测试 <!-- bug-index:end -->'), false)
    assert.match(first, /&lt;!-- bug-index:end --&gt;/)
    const second = refreshBugIndex(root)
    assert.equal(second.count, 1)
    assert.equal(readFileSync(readmePath, 'utf8'), first)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
