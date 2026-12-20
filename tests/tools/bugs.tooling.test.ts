import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bugStats, createBug, refreshBugIndex, slugifyTitle, titleSimilarity } from '../../tools/bugs.ts'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
const README = readFileSync(join(REPO_ROOT, '_backlog', 'bugs', 'README.md'), 'utf8')

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), 'deals-bugs-tool-'))
  for (const dir of ['_backlog/bugs', '_backlog/_archived/fixed_bugs', '_backlog/_archived/suspended_bugs']) {
    mkdirSync(join(root, dir), { recursive: true })
  }
  writeFileSync(join(root, '_backlog', 'bugs', 'README.md'), README)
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

test('bug tool stores repro files durably with relative links in the card', () => {
  const root = fixtureRoot()
  try {
    const script = join(root, 'repro-one.ts')
    writeFileSync(script, 'console.log("red loop")\n')
    const result = createBug({
      title: 'Repro file bug',
      severity: 'P2',
      source: 'contract',
      how: '合同边界脚本',
      symptom: '错误结果',
      slug: 'repro-file-bug',
      'repro-file': script,
    }, root)
    const copied = join(root, 'tests', 'repro', 'BUG-001', 'repro-one.ts')
    assert.equal(readFileSync(copied, 'utf8'), 'console.log("red loop")\n')
    assert.match(readFileSync(result.file, 'utf8'), /## 复现文件\n\n- \[repro-one\.ts\]\(\.\.\/\.\.\/tests\/repro\/BUG-001\/repro-one\.ts\)/)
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
