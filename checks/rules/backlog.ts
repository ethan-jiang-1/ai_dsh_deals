#!/usr/bin/env node
/**
 * Backlog shape verifier and BUG-id allocator.
 *
 * The state machine and card templates are owned by `_backlog/AGENTS.md` and
 * the category READMEs. This script only checks the mechanical parts: card
 * filenames, frontmatter, mirrored state lines, ready-gate sections, index
 * links, and the presence of the required folders. It does not judge whether
 * a card's reasoning, evidence, or user authorization is good.
 */

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONSOLIDATED_GUARD_REDIRECTS, isAllowedArchivedLegacyPath, stripFencedCode } from '../lib/shared-markdown.ts'
import { MISTAKE_CLASSES_REL, loadMistakeClassTaxonomy, normalizeMistakeClass } from '../lib/mistake-class-taxonomy.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const BACKLOG_DIR = '_backlog'

const ACTIVE_ISSUE_STATES = new Set(['推敲中', '待落地', '等人拍板'])
const ARCHIVED_ISSUE_STATES = new Set(['已结', '叫停'])
const ACTIVE_BUG_STATES = new Set(['排查中', '修复就绪', '修复落地', '等人拍板'])
const ARCHIVED_BUG_STATES = new Set(['已修', '待修'])
const ISSUE_TYPES = new Set(['未定', 'Feature', 'Task'])
const TENDENCIES = new Set(['未定', '现在做', '以后做', '不做', '并入已有'])
const EXIT_TENDENCIES = new Set(['以后做', '不做', '并入已有'])
const DISPOSITIONS = ['none', 'rejected', 'proposed', 'implemented', 'deferred']
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ISSUE_FILE_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
const BUG_FILE_RE = /^BUG-(\d{3,5})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
const MATERIAL_FILE_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
export const BUG_SOURCES = Object.freeze(['runtime', 'e2e', 'contract', 'audit', 'toolchain', 'gate'])

const REQUIRED_PATHS = [
  'README.md',
  'AGENTS.md',
  'triggers.md',
  'issues/README.md',
  'bugs/README.md',
  'research/README.md',
  'methods/README.md',
  '_archived/README.md',
  '_archived/settled_issues/README.md',
  '_archived/suspended_issues/README.md',
  '_archived/fixed_bugs/README.md',
  '_archived/suspended_bugs/README.md',
  '_archived/research/README.md',
]

const REQUIRED_METHODS = [
  'requirements-elicitation',
  'validation-design',
  'escape-surface',
  'issue-to-landing',
  'issue-to-note',
  'bug-to-fix',
  'backlog-sweep',
]

const SHELVES: Record<string, BacklogShelf> = {
  issues: {
    kind: 'issue',
    states: ACTIVE_ISSUE_STATES,
    index: 'issues/README.md',
  },
  bugs: {
    kind: 'bug',
    states: ACTIVE_BUG_STATES,
    index: 'bugs/README.md',
  },
  settled_issues: {
    kind: 'issue',
    states: new Set(['已结']),
    index: '_archived/settled_issues/README.md',
    dir: '_archived/settled_issues',
  },
  suspended_issues: {
    kind: 'issue',
    states: new Set(['叫停']),
    index: '_archived/suspended_issues/README.md',
    dir: '_archived/suspended_issues',
  },
  fixed_bugs: {
    kind: 'bug',
    states: new Set(['已修']),
    index: '_archived/fixed_bugs/README.md',
    dir: '_archived/fixed_bugs',
  },
  suspended_bugs: {
    kind: 'bug',
    states: new Set(['待修']),
    index: '_archived/suspended_bugs/README.md',
    dir: '_archived/suspended_bugs',
  },
}

interface BacklogSummary {
  readonly root: string
  readonly problems: string[]
  issues: number
  bugs: number
  methods: number
  research: number
}

interface BacklogShelf {
  readonly kind: 'issue' | 'bug'
  readonly states: Set<string>
  readonly index: string
  readonly dir?: string
}

function normalizeText(text: string): string {
  return text.replace(/\r\n?/g, '\n')
}

function readText(filePath: string): string | null {
  try {
    return readFileSync(filePath, 'utf8')
  } catch {
    return null
  }
}

function isDirectory(filePath: string): boolean {
  try {
    return statSync(filePath).isDirectory()
  } catch {
    return false
  }
}

function markdownFiles(dirPath: string): string[] {
  if (!isDirectory(dirPath)) return []
  return readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && entry.name !== 'README.md')
    .map((entry) => entry.name)
    .sort()
}

function directoryNames(dirPath: string): string[] {
  if (!isDirectory(dirPath)) return []
  return readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort()
}

function allMarkdownFiles(dirPath: string): string[] {
  const found: string[] = []
  if (!isDirectory(dirPath)) return found
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const child = join(dirPath, entry.name)
    if (entry.isDirectory()) found.push(...allMarkdownFiles(child))
    else if (entry.isFile() && entry.name.endsWith('.md')) found.push(child)
  }
  return found
}

function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function parseFrontmatter(text: string): { error: string; fields?: undefined; keys?: undefined } | { error?: undefined; fields: Map<string, string>; keys: string[] } {
  const normalized = normalizeText(text)
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized)
  if (match === null) return { error: '缺少 frontmatter（文件必须从 --- 开始）' }
  const fields = new Map<string, string>()
  const keys: string[] = []
  for (const line of match[1].split('\n')) {
    if (!line.trim() || /^\s*#/.test(line)) continue
    const field = /^([A-Za-z][A-Za-z0-9_-]*):[ \t]*(.*)$/.exec(line)
    if (field === null) return { error: 'frontmatter 只允许唯一的扁平标量字段' }
    const [, key, rawValue] = field
    if (fields.has(key)) return { error: `frontmatter 字段重复：${key}` }
    let value = rawValue.trim()
    if (/^["']/.test(value)) {
      if (value.length < 2 || value.at(-1) !== value[0]) return { error: `frontmatter 引号未闭合：${key}` }
      value = value.slice(1, -1)
    }
    if (/^[|>{[]/.test(value)) return { error: `frontmatter 不支持块标量：${key}` }
    fields.set(key, value)
    keys.push(key)
  }
  return { fields, keys }
}

function titleOf(text: string): string | null {
  return normalizeText(text).split('\n').find((line) => line.startsWith('# ')) ?? null
}

function headerOf(text: string): { readonly line: string; readonly fields: Map<string, string> } | null {
  const lines = normalizeText(text).split('\n').slice(0, 12)
  const index = lines.findIndex((line) => /^>\s*.*状态[：:]/.test(line))
  if (index === -1) return null
  const line = lines[index].replaceAll('**', '').replace(/^>\s*/, '')
  const fields = new Map<string, string>()
  for (const segment of line.split(/[｜|]/).map((part) => part.trim()).filter(Boolean)) {
    const pair = /^([^：:]+)[：:]\s*(.*)$/.exec(segment)
    if (pair !== null) fields.set(pair[1].trim(), pair[2].trim())
  }
  return { line, fields }
}

function headToken(value: string | undefined): string {
  if (typeof value !== 'string') return ''
  return value.replaceAll('🔒', '').split(/[\s（(]/)[0].trim()
}

function sectionOf(text: string, heading: string): string | null {
  const normalized = normalizeText(text)
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`^##\\s*${escaped}[^\\n]*$`, 'm').exec(normalized)
  if (match === null) return null
  const rest = normalized.slice(match.index + match[0].length)
  const next = rest.search(/^##\s+/m)
  return (next === -1 ? rest : rest.slice(0, next)).trim()
}

function reviewRecorded(text: string): boolean {
  return /^审查[：:]\s*(通过|跳过)(?:\s|—|-|$)/m.test(stripFencedCode(text))
}

function reviewSkipped(text: string): boolean {
  return /^审查[：:]\s*跳过(?:\s|—|-|$)/m.test(stripFencedCode(text))
}

function reviewSkippedHasReason(text: string): boolean {
  const match = /^审查[：:]\s*跳过(.*)$/m.exec(stripFencedCode(text))
  if (match === null) return false
  return match[1].replace(/^[\s—–-]+/, '').trim().length > 0
}

const CODE_CHANGE_DIRS = ['packages', 'checks', 'probes', 'tools'] as const
// Exact frozen allowlist of the 51 pre-existing 2026-12-29 Round 4 archived cards.
const LEGACY_ROUND4_SKIP_FILES: ReadonlySet<string> = new Set([
  '2026-12-29-round-4-final-disposition.md',
  '2026-12-29-what-and-eval-round-4-a1-2-gate-invariants-inprocess.md',
  '2026-12-29-what-and-eval-round-4-a1-3-swallowed-waits.md',
  '2026-12-29-what-and-eval-round-4-a1-4-record-cli-counters.md',
  '2026-12-29-what-and-eval-round-4-a1-verified-counter-fail-open.md',
  '2026-12-29-what-and-eval-round-4-a2-1-contract-map-fingerprints.md',
  '2026-12-29-what-and-eval-round-4-a2-2-digest-prose-scope.md',
  '2026-12-29-what-and-eval-round-4-a2-3-agents-roadmap-locks.md',
  '2026-12-29-what-and-eval-round-4-a2-4-agent-notes-typography.md',
  '2026-12-29-what-and-eval-round-4-a2-5-optional-retro.md',
  '2026-12-29-what-and-eval-round-4-a2-6-index-archive-recap.md',
  '2026-12-29-what-and-eval-round-4-a2-7-operations-condense.md',
  '2026-12-29-what-and-eval-round-4-a2-8-control-plane-35pct.md',
  '2026-12-29-what-and-eval-round-4-b1-1-store-hook.md',
  '2026-12-29-what-and-eval-round-4-b1-2-pending-seed.md',
  '2026-12-29-what-and-eval-round-4-b1-3-evidence-store.md',
  '2026-12-29-what-and-eval-round-4-b1-4-close.md',
  '2026-12-29-what-and-eval-round-4-b2-1-workflow-exports.md',
  '2026-12-29-what-and-eval-round-4-b2-2-policy-exports.md',
  '2026-12-29-what-and-eval-round-4-b2-3-ledger-exports.md',
  '2026-12-29-what-and-eval-round-4-b2-4-ratchet.md',
  '2026-12-29-what-and-eval-round-4-b2-5-veto.md',
  '2026-12-29-what-and-eval-round-4-b2-6-subentries.md',
  '2026-12-29-what-and-eval-round-4-b3-1-veto.md',
  '2026-12-29-what-and-eval-round-4-b3-2-deal-canvas-ssr.md',
  '2026-12-29-what-and-eval-round-4-b4-1-veto.md',
  '2026-12-29-what-and-eval-round-4-b4-2-styles-dead.md',
  '2026-12-29-what-and-eval-round-4-c1-1-audit-quoteid.md',
  '2026-12-29-what-and-eval-round-4-c1-2-schema-budget.md',
  '2026-12-29-what-and-eval-round-4-c1-3-preset-refine.md',
  '2026-12-29-what-and-eval-round-4-c2-1-multiturn.md',
  '2026-12-29-what-and-eval-round-4-c2-10-dirty-data.md',
  '2026-12-29-what-and-eval-round-4-c2-11-multi-quote.md',
  '2026-12-29-what-and-eval-round-4-c2-12-whatif.md',
  '2026-12-29-what-and-eval-round-4-c2-13-analyze-res-text.md',
  '2026-12-29-what-and-eval-round-4-c2-14-remaining-res-text.md',
  '2026-12-29-what-and-eval-round-4-c2-2-res-text.md',
  '2026-12-29-what-and-eval-round-4-c2-3-live-report-compare.md',
  '2026-12-29-what-and-eval-round-4-c2-4-boss-pressure.md',
  '2026-12-29-what-and-eval-round-4-c2-5-conflict.md',
  '2026-12-29-what-and-eval-round-4-c2-6-outline-boundary.md',
  '2026-12-29-what-and-eval-round-4-c2-7-ambiguous.md',
  '2026-12-29-what-and-eval-round-4-c2-8-citation.md',
  '2026-12-29-what-and-eval-round-4-c2-9-subtle-injection.md',
  '2026-12-29-what-and-eval-round-4-c3-1-concurrency.md',
  '2026-12-29-what-and-eval-round-4-c3-2-smoke-blocked.md',
  '2026-12-29-what-and-eval-round-4-c3-3-v02-seam.md',
  '2026-12-29-what-and-eval-round-4-e2-home-single-source.md',
  '2026-12-29-what-and-eval-round-4-e3-s9-falsifiable.md',
  '2026-12-29-what-and-eval-round-4-followup-close.md',
  '2026-12-29-what-and-eval-round-4-r3-residual.md',
])

function hasCodeChanges(changes: readonly string[]): boolean {
  return changes.some((raw) => {
    let normalized = raw.trim().replace(/^[`'"]+|[`'"]+$/g, '').replaceAll('\\', '/')
    while (normalized.startsWith('./')) normalized = normalized.slice(2)
    const lower = normalized.toLowerCase()
    return CODE_CHANGE_DIRS.some((dir) => lower === dir || lower.startsWith(`${dir}/`))
  })
}

function authorizationRecorded(text: string): boolean {
  return /(^|\n)\s*(?:[-*]\s*)?(?:\*\*)?授权[：:]\s*\S/.test(stripFencedCode(text))
}

function dispositionOf(text: string): string | null {
  for (const line of normalizeText(text).split('\n')) {
    const clean = line.replaceAll('**', '')
    const match = /^(?:>\s*)?去向[：:]\s*(.+)$/.exec(clean.trim())
    if (match !== null) return match[1].trim()
  }
  return null
}

function dispositionValue(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  for (const disposition of DISPOSITIONS) {
    if (value === disposition || value.startsWith(`${disposition} `) || value.startsWith(`${disposition}—`)
      || value.startsWith(`${disposition} —`) || value.startsWith(`${disposition}–`)
      || value.startsWith(`${disposition} -`)) return disposition
  }
  return null
}

function markdownLinks(text: string): string[] {
  const withoutFences = stripFencedCode(normalizeText(text))
  const withoutInline = withoutFences.replace(/`[^`\n]*`/g, '')
  const links: string[] = []
  const pattern = /!?\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(withoutInline)) !== null) {
    let destination = match[1]
    if (destination.startsWith('<') && destination.endsWith('>')) destination = destination.slice(1, -1)
    if (destination.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(destination)) continue
    const clean = destination.split(/[?#]/)[0]
    if (!clean) continue
    links.push(clean)
  }
  return links
}

function markdownLinkTargets(text: string, sourceFile: string): string[] {
  return markdownLinks(text).map((destination) => resolve(dirname(sourceFile), destination))
}

function indexProblems(backlogDir: string, shelf: BacklogShelf, summary: BacklogSummary): void {
  const index = join(backlogDir, shelf.index)
  const indexText = readText(index)
  if (indexText === null) return
  const targets = new Set(markdownLinkTargets(indexText, index))
  const dir = join(backlogDir, shelf.dir ?? shelf.index.replace(/\/README\.md$/, ''))
  for (const cardName of cardNames(dir)) {
    const card = join(dir, cardName)
    if (!targets.has(card)) summary.problems.push(`${relative(summary.root, index)}: 索引没有列出卡片 ${relative(summary.root, card)}`)
  }
}

function activeIssueIndexProblems(backlogDir: string, summary: BacklogSummary): void {
  const index = join(backlogDir, 'issues', 'README.md')
  const indexText = readText(index)
  if (indexText === null) return
  const rows = new Map<string, { type: string; status: string; tendency: string }>()
  for (const line of normalizeText(indexText).split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim())
    if (cells.length < 4) continue
    const link = /^\[[^\]]+\]\(([^)]+)\)$/.exec(cells[0].replaceAll('**', '').replaceAll('`', ''))
    if (link === null) continue
    const target = resolve(dirname(index), link[1].split(/[?#]/)[0])
    rows.set(target, {
      type: cells[1].replaceAll('**', '').replaceAll('`', '').trim(),
      status: cells[2].replaceAll('**', '').replaceAll('`', '').trim(),
      tendency: cells[3].replaceAll('**', '').replaceAll('`', '').trim(),
    })
  }
  for (const name of cardNames(join(backlogDir, 'issues'))) {
    const file = join(backlogDir, 'issues', name)
    const row = rows.get(file)
    if (row === undefined) {
      summary.problems.push(`${relative(summary.root, index)}: 活跃 issue 索引表缺少卡片 ${name}`)
      continue
    }
    const text = readText(file) ?? ''
    const fm = parseFrontmatter(text)
    const header = headerOf(text)
    if (fm.error || header === null) continue
    const status = fm.fields!.get('status') ?? ''
    const type = headToken(header.fields.get('类型'))
    const tendency = headToken(header.fields.get('结论倾向'))
    if (row.status !== status) {
      summary.problems.push(`${relative(summary.root, index)}: ${name} 的索引状态「${row.status}」与卡片「${status}」不一致`)
    }
    if (type !== '' && row.type !== type) {
      summary.problems.push(`${relative(summary.root, index)}: ${name} 的索引类型「${row.type}」与卡片「${type}」不一致`)
    }
    if (tendency !== '' && row.tendency !== tendency) {
      summary.problems.push(`${relative(summary.root, index)}: ${name} 的索引结论倾向「${row.tendency}」与卡片「${tendency}」不一致`)
    }
  }
}

function activeBugIndexProblems(backlogDir: string, summary: BacklogSummary): void {
  const index = join(backlogDir, 'bugs', 'README.md')
  const indexText = readText(index)
  if (indexText === null) return
  const startMarker = '<!-- bug-index:start -->'
  const endMarker = '<!-- bug-index:end -->'
  const start = indexText.indexOf(startMarker)
  const end = indexText.indexOf(endMarker)
  if (start === -1 || end === -1 || end < start) {
    summary.problems.push(`${relative(summary.root, index)}: 缺少成对的 <!-- bug-index:start --> / <!-- bug-index:end --> 标记`)
    return
  }
  const block = indexText.slice(start + startMarker.length, end)
  const activeDir = join(backlogDir, 'bugs')
  for (const target of markdownLinkTargets(block, index)) {
    const relativeTarget = relative(activeDir, target)
    if (relativeTarget === '' || relativeTarget.startsWith('..')) {
      summary.problems.push(`${relative(summary.root, index)}: 活跃 bug 索引只能链接活跃卡：${relative(summary.root, target)}`)
    }
  }
}

function cardNames(dirPath: string): string[] {
  if (!isDirectory(dirPath)) return []
  return readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && entry.name !== 'README.md')
    .map((entry) => entry.name)
    .sort()
}

function verifyIssueCard(
  problem: (message: string) => void,
  file: string,
  shelfName: string,
  allowedStates: ReadonlySet<string>,
  backlogDir: string,
): void {
  const text = readText(file)
  if (text === null) {
    problem('无法读取卡片')
    return
  }
  const relativePath = relative(backlogDir, file)
  const fm = parseFrontmatter(text)
  if (fm.error) {
    problem(`frontmatter 无效：${fm.error}`)
    return
  }
  if (fm.keys![0] !== 'status' || fm.keys![1] !== 'opened') {
    problem('issue frontmatter 的字段顺序必须是 status、opened')
  }
  const status = fm.fields!.get('status')
  if (!status || !allowedStates.has(status)) {
    problem(`issue 状态「${status ?? '缺失'}」不允许出现在 ${shelfName}`)
  }
  if (status && ACTIVE_ISSUE_STATES.has(status) && shelfName.startsWith('_archived/')) {
    problem('活跃状态不能留在归档池')
  }
  if (status && ARCHIVED_ISSUE_STATES.has(status) && !shelfName.startsWith('_archived/')) {
    problem('已结/叫停卡必须归档')
  }
  const opened = fm.fields!.get('opened')
  if (!opened || !isValidDate(opened)) problem('opened 必须是 YYYY-MM-DD')
  if (opened) {
    const dated = /^(\d{4}-\d{2}-\d{2})-/.exec(relative(backlogDir, file).split('/').at(-1) ?? '')
    if (dated === null || dated[1] !== opened) problem('文件名日期必须与 opened 一致')
  }
  if (!ISSUE_FILE_RE.test(relative(backlogDir, file).split('/').at(-1) ?? '')) {
    problem('issue 文件名必须是 YYYY-MM-DD-<slug>.md')
  }
  if (titleOf(text) === null) problem('缺少一级标题')

  const header = headerOf(text)
  if (header === null) {
    problem('缺少状态行（卡头 12 行内的 > …状态：…）')
    return
  }
  const mirrored = headToken(header.fields.get('状态'))
  if (mirrored !== status) problem(`状态行镜像「${mirrored || '缺失'}」与 frontmatter「${status ?? '缺失'}」不一致`)
  for (const key of ['立卡', '类型', '结论倾向', '可关闭']) {
    if (!header.fields.has(key)) problem(`状态行缺少字段「${key}」`)
  }
  const type = headToken(header.fields.get('类型'))
  if (type && !ISSUE_TYPES.has(type)) problem(`类型「${type}」不在闭集 未定/Feature/Task 内`)
  const tendency = headToken(header.fields.get('结论倾向'))
  if (tendency && !TENDENCIES.has(tendency)) {
    problem(`结论倾向「${tendency}」不在闭集 未定/现在做/以后做/不做/并入已有 内`)
  }
  if (status && ACTIVE_ISSUE_STATES.has(status) && tendency && EXIT_TENDENCIES.has(tendency)) {
    problem(`活跃 issue 的结论倾向「${tendency}」是出口；应改为 未定/现在做 或按 已结 归档`)
  }
  const canClose = header.fields.get('可关闭')
  if (canClose !== undefined && canClose !== '是' && canClose !== '否') problem('可关闭 必须是 是/否')
  if (shelfName.startsWith('_archived/') === false && canClose === '是') {
    problem('活跃区卡片的 可关闭 必须为 否')
  }
  if (header.fields.has('立卡') && header.fields.get('立卡') !== opened) {
    problem('立卡日期必须与 opened 一致')
  }

  const disposition = dispositionOf(text)
  if (disposition !== null && dispositionValue(disposition) === null) {
    problem(`去向 必须以 none/rejected/proposed/implemented/deferred 开头`)
  }
  if (status === '待落地') {
    if (tendency !== '现在做') problem('待落地 需要 结论倾向：现在做')
    if (!(sectionOf(text, '验收标准') ?? '').trim()) problem('待落地 需要非空的 ## 验收标准')
    if (!(sectionOf(text, '方案与取舍') ?? '').trim()) problem('待落地 需要非空的 ## 方案与取舍')
    if (!(sectionOf(text, '关闭条件') ?? '').trim()) problem('待落地 需要非空的 ## 关闭条件')
    if (!(sectionOf(text, '落地记录') ?? '').trim()) problem('待落地 需要非空的 ## 落地记录（开工/进行中记录）')
    if (disposition === null) problem('待落地 需要一行 去向：')
    else if (!['proposed', 'implemented'].includes(dispositionValue(disposition) ?? '')) {
      problem('待落地的 去向 只能是 proposed 或 implemented')
    }
  }
  if (status === '已结' && disposition === null) problem('已结卡需要记录 去向：')
  if (status === '已结' && canClose !== '是') problem('已结卡必须写 可关闭：是')
  if (status === '已结' && disposition !== null && !/\]\([^)]+\)/.test(disposition)) {
    problem('已结卡的 去向 需要 live Markdown link（载体成立）')
  }
  const landing = sectionOf(text, '落地记录')
  if (opened !== undefined && opened >= '2026-12-25') {
    const realSurface = sectionOf(stripFencedCode(text), '真实面') ?? ''
    if (realSurface.trim() === '') {
      problem('opened ≥ 2026-12-25 的 issue 需要非空的 ## 真实面（写明真实 DSH/页面面由哪条 probe 覆盖，或未验证及原因）')
    }
  }
  if (status === '已结' && opened !== undefined && opened >= '2026-12-19') {
    if (landing === null || landing.trim() === '') {
      problem('已结 issue（opened ≥ 2026-12-19）需要非空的 ## 落地记录')
    }
    const unfenced = stripFencedCode(text)
    const surface = sectionOf(unfenced, '逃逸面清单') ?? ''
    const walkthrough = sectionOf(unfenced, '反例走查') ?? ''
    const notApplicable = (value: unknown) => {
      const trimmed = String(value ?? '').trim()
      if (!trimmed.startsWith('不适用')) return false
      return trimmed.slice(3).replace(/^[\s—–:：-]+/, '').trim().length > 0
    }
    const surfaceLabels = ['合同', '状态', '边界', '多出口', '信任边界', '漂移']
    const walkthroughFields = ['执行者', '命令', '结果', '发现', '未覆盖']
    if (!surface.trim()) {
      problem('已结 issue（opened ≥ 2026-12-19）需要非空的 ## 逃逸面清单')
    } else if (!surfaceLabels.every((label) => surface.includes(label)) && !notApplicable(surface)) {
      problem('已结 issue 的 ## 逃逸面清单需要六格（合同/状态/边界/多出口/信任边界/漂移）或写「不适用 — 理由」')
    }
    if (!walkthrough.trim()) {
      problem('已结 issue（opened ≥ 2026-12-19）需要非空的 ## 反例走查')
    } else if (!walkthroughFields.every((field) => walkthrough.includes(field)) && !notApplicable(walkthrough)) {
      problem('已结 issue 的 ## 反例走查需要执行者/命令/结果/发现/未覆盖，或写「不适用 — 理由」')
    }
  }
  if (status === '已结' && landing !== null && landing.trim() !== '') {
    if (!(sectionOf(text, '验收标准') ?? '').trim()) problem('有 ## 落地记录 的已结 issue 需要非空的 ## 验收标准')
    const evidence = issueEvidence(text)
    if (evidence.error) problem(evidence.error)
    else if (evidence.value.criteria.some((item: { result: string }) => item.result === 'fail' || item.result === 'blocked')) {
      problem('已结 issue 的 issue-evidence 不能有 fail/blocked 判据')
    }
    if (!reviewRecorded(text)) problem('已结 issue 需要 `审查：通过 — …` 或 `审查：跳过 — 理由`')
    else {
      const fileName = relativePath.split('/').at(-1) ?? ''
      const enforceNoCodeSkip = opened !== undefined && opened >= '2026-12-29' && !LEGACY_ROUND4_SKIP_FILES.has(fileName)
      if (enforceNoCodeSkip && reviewSkipped(text)) {
        if (!evidence.error && hasCodeChanges(evidence.value.changes)) {
          problem('已结 issue 改动了 packages/checks/probes/tools，禁止写 `审查：跳过`；必须执行 Fresh-Context Spec ∥ Standards 双轴审查并记为 `审查：通过 — …`')
        } else if (!reviewSkippedHasReason(text)) {
          problem('已结 issue 写 `审查：跳过` 时必须附非空理由（`审查：跳过 — 理由`）')
        }
      }
    }
  }
}

const LEGACY_RETIRED_REPRO_GUARD_BUG_IDS = new Set([
  'BUG-066',
  'BUG-078', 'BUG-079', 'BUG-080', 'BUG-081', 'BUG-082', 'BUG-083', 'BUG-084', 'BUG-085',
  'BUG-087', 'BUG-088', 'BUG-089', 'BUG-090', 'BUG-091',
])

const NEW_EVIDENCE_CUTOFF = '2026-12-23'
const LEGACY_PRE_V4_MAX_BUG_NUM = 311
const MISTAKE_CLASS_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const LEVERAGE_LAYERS = new Set(['L1', 'L2', 'L3', 'L4', 'L5'])
const DOWNGRADE_LAYERS = new Set(['L3', 'L4', 'L5'])

function requiresV4FixEvidence(opened: unknown, bugId: unknown): boolean {
  if (typeof opened !== 'string' || opened < NEW_EVIDENCE_CUTOFF) return false
  if (opened > NEW_EVIDENCE_CUTOFF) return true
  const numMatch = typeof bugId === 'string' ? /^BUG-(\d{3,5})$/.exec(bugId) : null
  if (numMatch !== null && Number(numMatch[1]) <= LEGACY_PRE_V4_MAX_BUG_NUM) return false
  return true
}

function fixEvidence(text: string, options: { root?: string; isArchived?: boolean; bugId?: string; opened?: string } = {}) {
  const root = resolve(options.root ?? REPO_ROOT)
  // Strip outer fenced blocks before locating `json fix-evidence` so a fake block
  // nested inside a 4-backtick/tilde documentation fence cannot shadow the real block.
  const withoutOuterFences = (() => {
    const lines = normalizeText(text).split('\n')
    const out: string[] = []
    let outerFence: { char: string; length: number } | null = null
    let inFixEvidence = false
    for (const line of lines) {
      const trimmed = line.replace(/^ {0,3}/, '')
      if (outerFence !== null) {
        const close = /^(`{3,}|~{3,})[ \t]*$/.exec(trimmed)
        if (close && close[1][0] === outerFence.char && close[1].length >= outerFence.length) {
          outerFence = null
        }
        continue
      }
      if (inFixEvidence) {
        out.push(line)
        if (/^`{3,}[ \t]*$/.test(trimmed)) inFixEvidence = false
        continue
      }
      const open = /^(`{3,}|~{3,})(.*)$/.exec(trimmed)
      if (open) {
        const char = open[1][0]
        const len = open[1].length
        const info = open[2].trim()
        if (char === '`' && len === 3 && /^json\s+fix-evidence\b/.test(info)) {
          inFixEvidence = true
          out.push(line)
          continue
        }
        if (!(char === '`' && trimmed.slice(len).includes('`'))) {
          outerFence = { char, length: len }
        }
        continue
      }
      out.push(line)
    }
    return out.join('\n')
  })()
  const match = /^ {0,3}```json\s+fix-evidence\s*\n([\s\S]*?)\n {0,3}```/m.exec(withoutOuterFences)
  if (match === null) return { error: '缺少 json fix-evidence 代码块' }
  try {
    const value = JSON.parse(match[1])
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { error: 'fix-evidence 必须是 JSON 对象' }
    if (!Array.isArray(value.changes) || value.changes.length === 0 || value.changes.some((item: unknown) => typeof item !== 'string' || item.length === 0)) {
      return { error: 'fix-evidence.changes 必须是非空字符串数组' }
    }
    for (const key of ['red', 'green']) {
      const entry = value[key]
      if (!entry || typeof entry !== 'object' || typeof entry.command !== 'string' || !Number.isInteger(entry.exit)) {
        return { error: `fix-evidence.${key} 需要 command 与整数 exit` }
      }
    }
    if (value.red.exit === 0) return { error: 'fix-evidence.red.exit 必须非 0' }
    if (value.green.exit !== 0) return { error: 'fix-evidence.green.exit 必须为 0' }
    const guard = value.guard
    if (!guard || typeof guard !== 'object') return { error: 'fix-evidence.guard 缺失' }
    if (typeof guard.path === 'string' && guard.path.length > 0) {
      const resolvedGuard = resolve(root, guard.path)
      const relGuard = relative(root, resolvedGuard)
      const escapes = (base: string, target: string) => {
        const rel = relative(base, target)
        return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)
      }
      if (isAbsolute(guard.path) || escapes(root, resolvedGuard)) {
        return { error: `fix-evidence.guard.path 越界（超出仓库根）：${guard.path}` }
      }
      const normalizedRelGuard = relGuard.replaceAll('\\', '/')
      const effectiveRelGuard = (options.isArchived === true && Object.hasOwn(CONSOLIDATED_GUARD_REDIRECTS, normalizedRelGuard))
        ? CONSOLIDATED_GUARD_REDIRECTS[normalizedRelGuard]
        : normalizedRelGuard
      const effectiveGuardPath = resolve(root, effectiveRelGuard)
      if (escapes(root, effectiveGuardPath)) {
        return { error: `fix-evidence.guard.path 越界（超出仓库根）：${guard.path}` }
      }
      const retiredLegacyGuard = options.isArchived === true
        && typeof options.bugId === 'string'
        && LEGACY_RETIRED_REPRO_GUARD_BUG_IDS.has(options.bugId)
        && (normalizedRelGuard === 'tests/repro' || normalizedRelGuard.startsWith('tests/repro/'))
      if (!retiredLegacyGuard) {
        if (!existsSync(effectiveGuardPath)) {
          return { error: `fix-evidence.guard.path 不存在：${guard.path}${effectiveRelGuard !== normalizedRelGuard ? ` -> ${effectiveRelGuard}` : ''}` }
        }
        try {
          if (escapes(realpathSync(root), realpathSync(effectiveGuardPath))) {
            return { error: `fix-evidence.guard.path 符号链接越界（超出仓库根）：${guard.path}` }
          }
        } catch {
          return { error: `fix-evidence.guard.path 无法解析真实路径：${guard.path}` }
        }
      }
    } else if (typeof guard.notMechanizable === 'string' && typeof guard.trigger === 'string'
      && guard.notMechanizable.length > 0 && guard.trigger.length > 0) {
      // A documented non-mechanizable guard is acceptable.
    } else {
      return { error: 'fix-evidence.guard 需要 path，或 notMechanizable + trigger' }
    }
    if (requiresV4FixEvidence(options.opened, options.bugId)) {
      const v4Errors: string[] = []
      if (typeof value.mistakeClass !== 'string' || !MISTAKE_CLASS_RE.test(value.mistakeClass)) {
        v4Errors.push('fix-evidence.mistakeClass（BUG-312 及后续或 opened > 2026-12-23 必填）必须是 kebab-case 字符串（不含前后空白）')
      } else {
        const taxonomy = loadMistakeClassTaxonomy(root)
        if (taxonomy !== null) {
          const isLegacyWindow = options.isArchived === true || (typeof options.opened === 'string' && options.opened < taxonomy.effectiveFrom)
          const inCanonical = taxonomy.canonical.has(value.mistakeClass)
          const inLegacyAliases = Object.hasOwn(taxonomy.legacyAliases, value.mistakeClass)
          if (!inCanonical && !(isLegacyWindow && inLegacyAliases)) {
            v4Errors.push(`fix-evidence.mistakeClass="${value.mistakeClass}" 不在闭集 ${MISTAKE_CLASSES_REL} canonical 列表内（${isLegacyWindow ? '历史归档须登记 legacyAliases' : '新/活跃卡须直接选用 canonical ID'}）`)
          }
        }
      }
      if (typeof value.leverageLayer !== 'string' || !LEVERAGE_LAYERS.has(value.leverageLayer)) {
        v4Errors.push('fix-evidence.leverageLayer（BUG-312 及后续或 opened > 2026-12-23 必填）必须是 L1/L2/L3/L4/L5')
      } else if (DOWNGRADE_LAYERS.has(value.leverageLayer)) {
        const meaningful = typeof value.whyHigherLayerFailed === 'string'
          ? value.whyHigherLayerFailed.replace(/[^\p{L}\p{N}]+/gu, '')
          : ''
        if (meaningful.length < 6) {
          v4Errors.push(`fix-evidence.whyHigherLayerFailed（leverageLayer=${value.leverageLayer} 时必填）需说明为何更高层不可行（≥6 个有效字符，不含标点/零宽字符）`)
        }
      }
      if (v4Errors.length > 0) return { error: v4Errors.join('；') }
    }
    return { value }
  } catch (error) {
    return { error: `fix-evidence 不是合法 JSON：${error instanceof Error ? error.message : String(error)}` }
  }
}

function issueEvidence(text: string) {
  const match = /```json\s+issue-evidence\s*\n([\s\S]*?)\n```/.exec(normalizeText(text))
  if (match === null) return { error: '缺少 json issue-evidence 代码块' }
  try {
    const value = JSON.parse(match[1])
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { error: 'issue-evidence 必须是 JSON 对象' }
    if (!Array.isArray(value.changes) || value.changes.length === 0
      || value.changes.some((item: unknown) => typeof item !== 'string' || item.length === 0)) {
      return { error: 'issue-evidence.changes 必须是非空字符串数组' }
    }
    if (!Array.isArray(value.criteria) || value.criteria.length === 0) {
      return { error: 'issue-evidence.criteria 必须是非空数组' }
    }
    const results = new Set(['pass', 'fail', 'blocked', 'human-pending'])
    for (const item of value.criteria) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return { error: 'issue-evidence.criteria 的每一项必须是对象' }
      if (typeof item.criterion !== 'string' || item.criterion.trim() === '') return { error: 'issue-evidence.criteria 需要非空 criterion' }
      if (!results.has(item.result)) return { error: 'issue-evidence.criteria 的 result 必须是 pass/fail/blocked/human-pending' }
      if (typeof item.evidence !== 'string' || item.evidence.trim() === '') return { error: 'issue-evidence.criteria 需要非空 evidence' }
    }
    if (!Array.isArray(value.gates) || value.gates.length === 0) return { error: 'issue-evidence.gates 必须是非空数组' }
    for (const gate of value.gates) {
      if (!gate || typeof gate !== 'object' || Array.isArray(gate)) return { error: 'issue-evidence.gates 的每一项必须是对象' }
      if (typeof gate.command !== 'string' || gate.command.trim() === '') return { error: 'issue-evidence.gates 需要非空 command' }
      if (!Number.isInteger(gate.exit)) return { error: 'issue-evidence.gates 需要整数 exit' }
    }
    if (!Array.isArray(value.unverified) || value.unverified.some((item: unknown) => typeof item !== 'string')) {
      return { error: 'issue-evidence.unverified 必须是字符串数组' }
    }
    return { value }
  } catch (error) {
    return { error: `issue-evidence 不是合法 JSON：${error instanceof Error ? error.message : String(error)}` }
  }
}

function verifyBugCard(
  problem: (message: string) => void,
  file: string,
  shelfName: string,
  allowedStates: ReadonlySet<string>,
  backlogDir: string,
  seenBugIds: Set<string>,
  root = REPO_ROOT,
): void {
  const text = readText(file)
  if (text === null) {
    problem('无法读取卡片')
    return
  }
  const relativePath = relative(backlogDir, file)
  const fileName = relativePath.split('/').at(-1) ?? ''
  const fm = parseFrontmatter(text)
  if (fm.error) {
    problem(`frontmatter 无效：${fm.error}`)
    return
  }
  if (fm.keys![0] !== 'status' || fm.keys![1] !== 'severity' || fm.keys![2] !== 'opened' || fm.keys![3] !== 'source') {
    problem('bug frontmatter 的字段顺序必须是 status、severity、opened、source')
  }
  const status = fm.fields!.get('status')
  if (!status || !allowedStates.has(status)) problem(`bug 状态「${status ?? '缺失'}」不允许出现在 ${shelfName}`)
  if (status && ACTIVE_BUG_STATES.has(status) && shelfName.startsWith('_archived/')) problem('活跃状态不能留在归档池')
  if (status && ARCHIVED_BUG_STATES.has(status) && !shelfName.startsWith('_archived/')) problem('已修/待修卡必须归档')
  const severity = fm.fields!.get('severity')
  if (!['P0', 'P1', 'P2'].includes(severity ?? '')) problem('severity 必须是 P0/P1/P2')
  const opened = fm.fields!.get('opened')
  if (!opened || !isValidDate(opened)) problem('opened 必须是 YYYY-MM-DD')
  const source = fm.fields!.get('source')
  if (!source || !BUG_SOURCES.includes(source)) problem(`source 必须是 ${BUG_SOURCES.join('/')}`)
  const match = BUG_FILE_RE.exec(fileName)
  if (match === null) {
    problem('bug 文件名必须是 BUG-<NNN>-<slug>.md')
  } else {
    const number = match[1]
    if (seenBugIds.has(number)) problem(`BUG 编号重复：BUG-${number}`)
    seenBugIds.add(number)
    const title = titleOf(text) ?? ''
    if (!title.includes(`BUG-${number}`)) problem(`标题必须包含 BUG-${number}`)
  }
  if (titleOf(text) === null) problem('缺少一级标题')
  const header = headerOf(text)
  if (header === null) {
    problem('缺少状态行（卡头 12 行内的 > …状态：…）')
    return
  }
  const mirrored = headToken(header.fields.get('状态'))
  if (mirrored !== status) problem(`状态行镜像「${mirrored || '缺失'}」与 frontmatter「${status ?? '缺失'}」不一致`)
  if (header.fields.has('严重级别') && headToken(header.fields.get('严重级别')) !== severity) {
    problem('状态行的严重级别与 frontmatter severity 不一致')
  }
  if (header.fields.has('发现') && header.fields.get('发现') !== opened) problem('状态行的发现日期与 opened 不一致')

  if (['修复就绪', '修复落地', '已修'].includes(status ?? '')) {
    for (const heading of ['复现', '根因', '修法', '牵出的失败类', '修复判据']) {
      if (!(sectionOf(text, heading) ?? '').trim()) problem(`${status} 需要非空的 ## ${heading}`)
    }
    if (!authorizationRecorded(text)) problem(`${status} 需要一行 授权：…`)
  }
  if (['修复落地', '已修'].includes(status ?? '')) {
    if (!(sectionOf(text, '修复落地') ?? '').trim()) problem(`${status} 需要非空的 ## 修复落地`)
    const evidence = fixEvidence(text, { root, isArchived: shelfName.startsWith('_archived/'), bugId: match ? `BUG-${match[1]}` : '', opened })
    if (evidence.error) problem(evidence.error)
  }
  if (status === '已修' && !reviewRecorded(text)) {
    problem('已修卡需要 `审查：通过 — …` 或 `审查：跳过 — 理由`')
  }
  const disposition = dispositionOf(text)
  if (disposition !== null) {
    const value = dispositionValue(disposition)
    if (!['none', 'implemented'].includes(value ?? '')) {
      problem('bug 去向 只能是 none 或 implemented — [Agent Note](...)')
    } else if (value === 'implemented' && !/\]\([^)]+\)/.test(disposition)) {
      problem('bug 的 implemented 去向 需要 live Markdown Agent Note 链接')
    }
  }
  if (['修复落地', '已修'].includes(status ?? '') && disposition === null) {
    problem(`${status} 需要一行 去向：none 或 去向：implemented — [Agent Note](...)`)
  }
}

function verifyRecurrence(root: string, backlogDir: string, problem: (message: string) => void) {
  const STRUCTURAL_GUARD_CUTOFF = '2026-12-28'
  const STRUCTURAL_GUARD_PREFIXES = ['packages/', 'checks/', 'tests/', 'tools/', 'probes/']
  const taxonomy = loadMistakeClassTaxonomy(root)
  const byClass = new Map<string, Array<{
    readonly file: string
    readonly bugId: string
    readonly opened: string
    readonly rawMistakeClass: string
    readonly isArchived: boolean
    readonly leverageLayer: unknown
    readonly premiseFalsified: unknown
    readonly structuralGuard: unknown
  }>>()

  for (const [shelfName, shelf] of Object.entries(SHELVES)) {
    if (shelf.kind !== 'bug') continue
    const shelfDir = shelf.dir ?? shelfName
    const isArchived = shelfDir.startsWith('_archived/')
    const dir = join(backlogDir, shelfDir)
    for (const name of cardNames(dir)) {
      const file = join(dir, name)
      const text = readText(file)
      if (text === null) continue
      const fm = parseFrontmatter(text)
      if (fm.error) continue
      const match = BUG_FILE_RE.exec(name)
      const bugId = match ? `BUG-${match[1]}` : ''
      const opened = fm.fields!.get('opened') ?? ''
      const evidence = fixEvidence(text, {
        root,
        isArchived,
        bugId,
        opened,
      })
      if (evidence.error || !evidence.value) continue
      const rawMistakeClass = evidence.value.mistakeClass
      if (typeof rawMistakeClass !== 'string' || rawMistakeClass.trim() === '') continue
      const trimmedRaw = rawMistakeClass.trim()
      const mistakeClass = normalizeMistakeClass(trimmedRaw, taxonomy)
      const entry = {
        file: relative(root, file).replaceAll('\\', '/'),
        bugId,
        opened,
        rawMistakeClass: trimmedRaw,
        isArchived,
        leverageLayer: evidence.value.leverageLayer,
        premiseFalsified: evidence.value.premiseFalsified,
        structuralGuard: evidence.value.structuralGuard,
      }
      const list = byClass.get(mistakeClass) ?? []
      list.push(entry)
      byClass.set(mistakeClass, list)
    }
  }

  for (const [mistakeClass, cards] of byClass) {
    if (cards.length < 2) continue
    cards.sort((a, b) => a.opened.localeCompare(b.opened) || a.bugId.localeCompare(b.bugId))
    const seenRaw = new Set<string>([cards[0].rawMistakeClass])
    for (const card of cards.slice(1)) {
      const isLegacyArchived = taxonomy !== null && card.isArchived && card.opened <= taxonomy.effectiveFrom
      const repeatedRaw = seenRaw.has(card.rawMistakeClass)
      seenRaw.add(card.rawMistakeClass)
      if (isLegacyArchived && !repeatedRaw) continue
      const premise = typeof card.premiseFalsified === 'string'
        ? card.premiseFalsified.replace(/[^\p{L}\p{N}]+/gu, '')
        : ''
      if (card.leverageLayer !== 'L1' && card.leverageLayer !== 'L2') {
        problem(
          `${card.file}: 二次熔断 mistakeClass=${mistakeClass} 已重复；第 2 次起禁止继续只落 L3–L5 局部补丁，必须写明 premiseFalsified（≥12 个有效字符）并升维到 L1/L2 重切`,
        )
        continue
      }
      if (premise.length < 12) {
        problem(
          `${card.file}: 二次熔断 mistakeClass=${mistakeClass} 已重复；必须写明 premiseFalsified（≥12 个有效字符）说明已证伪的旧前提`,
        )
        continue
      }
      if (card.opened >= STRUCTURAL_GUARD_CUTOFF) {
        const sg = typeof card.structuralGuard === 'string' ? card.structuralGuard.trim().replaceAll('\\', '/') : ''
        const allowedPrefix = STRUCTURAL_GUARD_PREFIXES.some((prefix) => sg.startsWith(prefix))
        const escapes = (base: string, target: string) => {
          const rel = relative(base, target)
          return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)
        }
        const resolved = sg ? resolve(root, sg) : ''
        const validPath = sg !== ''
          && !isAbsolute(sg)
          && allowedPrefix
          && !escapes(root, resolved)
          && existsSync(resolved)
          && !escapes(realpathSync(root), realpathSync(resolved))
        if (!validPath) {
          problem(
            `${card.file}: 二次熔断 mistakeClass=${mistakeClass}（opened ≥ ${STRUCTURAL_GUARD_CUTOFF}）必须提供有效的 structuralGuard（指向 packages/|checks/|tests/|tools/|probes/ 下真实存在的守卫文件）`,
          )
        }
      }
    }
  }
}

function verifyResearch(backlogDir: string, summary: BacklogSummary): void {
  for (const [relativeDir, active] of [['research', true], ['_archived/research', false]] as const) {
    const root = join(backlogDir, relativeDir)
    for (const slug of directoryNames(root)) {
      const topicDir = join(root, slug)
      const page = join(topicDir, 'README.md')
      if (!existsSync(page)) {
        summary.problems.push(`${relative(summary.root, topicDir)}: 研究题缺少 README.md 题名页`)
        continue
      }
      const text = readText(page) ?? ''
      const fm = parseFrontmatter(text)
      if (fm.error) {
        summary.problems.push(`${relative(summary.root, page)}: frontmatter 无效：${fm.error}`)
      } else {
        if (fm.keys![0] !== 'status' || fm.keys![1] !== 'opened') {
          summary.problems.push(`${relative(summary.root, page)}: 研究题名页 frontmatter 顺序必须是 status、opened`)
        }
        const status = fm.fields!.get('status')
        const expected = active ? '调研中' : '已定性'
        if (status !== expected) summary.problems.push(`${relative(summary.root, page)}: 研究题状态必须是「${expected}」`)
        const opened = fm.fields!.get('opened')
        if (!opened || !isValidDate(opened)) summary.problems.push(`${relative(summary.root, page)}: opened 必须是 YYYY-MM-DD`)
        const header = headerOf(text)
        if (header === null) summary.problems.push(`${relative(summary.root, page)}: 缺少 > 状态： 题名行`)
        else {
          if (headToken(header.fields.get('状态')) !== status) summary.problems.push(`${relative(summary.root, page)}: 状态行与 frontmatter 不一致`)
          for (const key of ['问题', '消费者', '产出的卡']) {
            if (!header.fields.has(key)) summary.problems.push(`${relative(summary.root, page)}: 题名页缺少「${key}」行`)
          }
          if (status === '已定性' && !(header.fields.get('结论') ?? '').trim()) summary.problems.push(`${relative(summary.root, page)}: 已定性题名页需要「结论」行`)
          if (!active && !header.fields.has('归档')) summary.problems.push(`${relative(summary.root, page)}: 归档研究题名页需要「归档」行`)
        }
      }
      const materialFiles = markdownFiles(topicDir)
      for (const name of materialFiles) {
        const materialPath = join(topicDir, name)
        const material = readText(materialPath) ?? ''
        const materialFm = parseFrontmatter(material)
        if (materialFm.error) {
          summary.problems.push(`${relative(summary.root, materialPath)}: frontmatter 无效：${materialFm.error}`)
        } else {
          if (materialFm.fields!.has('status')) summary.problems.push(`${relative(summary.root, materialPath)}: 研究材料不能带 status`)
          if (!materialFm.fields!.has('topic') || !materialFm.fields!.has('intent')) {
            summary.problems.push(`${relative(summary.root, materialPath)}: 研究材料需要 topic 与 intent`)
          }
        }
        if (!MATERIAL_FILE_RE.test(name)) summary.problems.push(`${relative(summary.root, materialPath)}: 研究材料文件名必须是 YYYY-MM-DD-<slug>.md`)
      }
    }
    const index = join(root, 'README.md')
    const indexText = readText(index)
    if (indexText !== null) {
      const targets = markdownLinkTargets(indexText, index)
      for (const slug of directoryNames(root)) {
        const page = join(root, slug, 'README.md')
        if (!targets.includes(page) && !targets.includes(join(root, slug))) {
          summary.problems.push(`${relative(summary.root, index)}: 研究题索引没有列出 ${slug}`)
        }
      }
    }
  }
}

function verifyMethods(backlogDir: string, summary: BacklogSummary): void {
  const methodsDir = join(backlogDir, 'methods')
  const index = join(methodsDir, 'README.md')
  const indexText = readText(index) ?? ''
  const targets = new Set(markdownLinkTargets(indexText, index))
  for (const name of REQUIRED_METHODS) {
    const file = join(methodsDir, `${name}.md`)
    if (!existsSync(file)) {
      summary.problems.push(`methods: 缺少必需方法 ${name}.md`)
      continue
    }
    if (!targets.has(file)) summary.problems.push(`methods/README.md: 没有链接到 ${name}.md`)
    const text = readText(file) ?? ''
    const fm = parseFrontmatter(text)
    if (fm.error) {
      summary.problems.push(`methods/${name}.md: frontmatter 无效：${fm.error}`)
    } else {
      for (const key of ['name', 'description', 'whenToUse']) {
        if (!fm.fields!.get(key)) summary.problems.push(`methods/${name}.md: 缺少 frontmatter 字段 ${key}`)
      }
      if (fm.fields!.get('name') !== name) summary.problems.push(`methods/${name}.md: name 必须等于文件名`)
      if (fm.fields!.has('status')) summary.problems.push(`methods/${name}.md: 方法不设 status`)
    }
  }
  for (const name of markdownFiles(methodsDir)) {
    if (REQUIRED_METHODS.includes(name.replace(/\.md$/, ''))) continue
    const file = join(methodsDir, name)
    const text = readText(file) ?? ''
    if (parseFrontmatter(text).error) summary.problems.push(`methods/${name}: frontmatter 无效`)
  }
}

function verifyLinks(backlogDir: string, summary: BacklogSummary): void {
  for (const file of allMarkdownFiles(backlogDir)) {
    const text = readText(file) ?? ''
    const relSource = relative(summary.root, file).replaceAll('\\', '/')
    for (const target of markdownLinkTargets(text, file)) {
      const relTarget = relative(summary.root, target).replaceAll('\\', '/')
      if (relTarget.split('/').includes('_dist')) continue
      // Archived cards/retros are immutable history; allow retired tests/repro/
      // references there while rejecting them everywhere in active backlog.
      if (isAllowedArchivedLegacyPath(relSource, relTarget)) continue
      if (!existsSync(target)) {
        summary.problems.push(`${relSource}: 本地链接目标不存在：${relTarget}`)
      }
    }
  }
}

/** Check the backlog's mechanical contracts. */
export function verifyBacklog({ root = REPO_ROOT, backlog = join(root, BACKLOG_DIR) } = {}) {
  const summary: BacklogSummary = {
    root,
    problems: [],
    issues: 0,
    bugs: 0,
    methods: 0,
    research: 0,
  }
  const problem = (message: string) => { summary.problems.push(message) }
  const backlogDir = backlog
  const seenBugIds = new Set<string>()

  for (const required of REQUIRED_PATHS) {
    const file = join(backlogDir, required)
    if (!existsSync(file)) problem(`backlog: 缺少必需文件 ${required}`)
  }
  if (!isDirectory(join(backlogDir, '_archived'))) problem('backlog: 缺少 _archived/')

  for (const [shelfName, shelf] of Object.entries(SHELVES)) {
    const dir = join(backlogDir, shelf.dir ?? shelfName)
    if (!isDirectory(dir)) {
      problem(`backlog: 缺少目录 ${relative(root, dir)}/`)
      continue
    }
    for (const name of cardNames(dir)) {
      const file = join(dir, name)
      const relativePath = relative(root, file)
      const cardProblem = (message: string) => problem(`${relativePath}: ${message}`)
      const canonicalShelf = shelf.dir ?? shelfName
      if (shelf.kind === 'issue') {
        verifyIssueCard(cardProblem, file, canonicalShelf, shelf.states, backlogDir)
        summary.issues += 1
      } else {
        verifyBugCard(cardProblem, file, canonicalShelf, shelf.states, backlogDir, seenBugIds, root)
        summary.bugs += 1
      }
    }
    indexProblems(backlogDir, shelf, summary)
  }

  verifyRecurrence(root, backlogDir, problem)

  activeIssueIndexProblems(backlogDir, summary)
  activeBugIndexProblems(backlogDir, summary)
  verifyResearch(backlogDir, summary)
  verifyMethods(backlogDir, summary)
  verifyLinks(backlogDir, summary)
  for (const dir of directoryNames(join(backlogDir, 'research'))) summary.research += 1
  for (const dir of directoryNames(join(backlogDir, '_archived/research'))) summary.research += 1
  summary.methods = markdownFiles(join(backlogDir, 'methods')).length
  return { problems: summary.problems, summary }
}

/**
 * Allocate the next BUG number from active and archived cards, and from an
 * optional floor field in `_archived/ledger.json` if a later archive program
 * introduces one (returns e.g. `BUG-001`).
 */
export function nextBugId({ root = REPO_ROOT, backlog = join(root, BACKLOG_DIR) } = {}) {
  const numbers = []
  for (const dir of [join(backlog, 'bugs'), join(backlog, '_archived/fixed_bugs'), join(backlog, '_archived/suspended_bugs')]) {
    for (const name of cardNames(dir)) {
      const match = /^BUG-(\d{3,5})-/.exec(name)
      if (match !== null) numbers.push(Number(match[1]))
    }
  }
  const ledger = readText(join(backlog, '_archived/ledger.json'))
  if (ledger !== null) {
    try {
      const value = JSON.parse(ledger)
      const floor = Number(value?.nextBugIdFloor)
      if (Number.isInteger(floor) && floor > 0) numbers.push(floor)
    } catch {
      // The verifier reports structural problems elsewhere; ID allocation stays usable.
    }
  }
  const next = (numbers.length === 0 ? 0 : Math.max(...numbers)) + 1
  return `BUG-${String(next).padStart(3, '0')}`
}

function runCli(argv: readonly string[]): number {
  const command = argv[2] ?? 'verify'
  if (command === 'verify') {
    const { problems, summary } = verifyBacklog()
    if (problems.length > 0) {
      for (const message of problems) console.error(`✗ ${message}`)
      console.error(`backlog: ${problems.length} problem(s)`)
      return 1
    }
    console.log(`backlog: ok — ${summary.issues} issue card(s), ${summary.bugs} bug card(s), ${summary.research} research topic(s), ${summary.methods} method(s)`)
    return 0
  }
  if (command === 'next-bug-id') {
    console.log(nextBugId())
    return 0
  }
  console.error('usage: node checks/rules/backlog.ts <verify|next-bug-id>')
  return 2
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runCli(process.argv)
}
