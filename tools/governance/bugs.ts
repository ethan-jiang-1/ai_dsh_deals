#!/usr/bin/env node
/**
 * Bug-channel helper: create a card, regenerate the active-bug index, and
 * summarize source/severity counts for postmortems.
 *
 *   pnpm bug:new --title "..." --severity P1 --source e2e \
 *     --how "how it was caught" --symptom "what happened" [--slug ...]
 *   pnpm bug:new ... --body-file /tmp/card-body.md
 *   pnpm bug:archive BUG-129 [--to fixed|suspended] [--reason "..."] [--date YYYY-MM-DD]
 *   pnpm bug:index
 *   pnpm bug:stats [--all] [--json]
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { BUG_SOURCES, nextBugId, verifyBacklog } from '../../checks/rules/backlog.ts'
import { MISTAKE_CLASSES_REL, loadMistakeClassTaxonomy, normalizeMistakeClass } from '../../checks/lib/mistake-class-taxonomy.ts'
import { scanKnownBugs, verifyTestArchitecture } from '../../checks/rules/test-architecture.ts'
import { formatLocalDate, parseIsoDate } from '../../packages/dsh-deals-butler/src/engine/dates.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const ACTIVE_DIR = '_backlog/bugs'
const FIXED_ARCHIVE_DIR = '_backlog/_archived/fixed_bugs'
const SUSPENDED_ARCHIVE_DIR = '_backlog/_archived/suspended_bugs'
const ARCHIVED_DIRS = [FIXED_ARCHIVE_DIR, SUSPENDED_ARCHIVE_DIR]
const ACTIVE_STATES = new Set(['排查中', '修复就绪', '修复落地', '等人拍板'])
const SOURCE_LABELS = Object.freeze({
  runtime: '运行态报障',
  e2e: '端到端测试',
  contract: '合同定向探索',
  audit: '验收/流程审计',
  toolchain: '工具链自测',
  gate: '既有门禁',
})

type BugSource = (typeof BUG_SOURCES)[number]
type BugSeverity = 'P0' | 'P1' | 'P2'

interface BugCardRecord {
  readonly file: string
  readonly name: string
  readonly number: string
  readonly id: string
  readonly title: string
  readonly status: string
  readonly severity: BugSeverity
  readonly opened: string
  readonly source: BugSource
  readonly mistakeClass: string | null
  readonly leverageLayer: string | null
}

function fail(message: string): never {
  throw new Error(message)
}

function parseFrontmatter(text: string): Map<string, string> | null {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text.replace(/\r\n?/g, '\n'))
  if (match === null) return null
  const fields = new Map<string, string>()
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':')
    if (colon === -1) continue
    fields.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim())
  }
  return fields
}

function readCard(file: string): BugCardRecord {
  const text = readFileSync(file, 'utf8').replace(/\r\n?/g, '\n')
  const fields = parseFrontmatter(text)
  if (fields === null) fail(`${file}: 缺少 frontmatter`)
  const titleMatch = /^#\s+BUG-(\d{3,5})[：:]\s*(.+)$/m.exec(text)
  if (titleMatch === null) fail(`${file}: 缺少「# BUG-<NNN>：标题」`)
  const status = fields.get('status') ?? ''
  const severity = fields.get('severity') ?? ''
  const opened = fields.get('opened') ?? ''
  const source = fields.get('source') ?? ''
  if (severity !== 'P0' && severity !== 'P1' && severity !== 'P2') fail(`${file}: severity 无效`)
  if (!Object.hasOwn(SOURCE_LABELS, source)) fail(`${file}: source 必须是 ${BUG_SOURCES.join('/')}`)
  if (parseIsoDate(opened) === null) fail(`${file}: opened 无效`)
  let mistakeClass: string | null = null
  let leverageLayer: string | null = null
  const feMatch = /```json\s+fix-evidence\s*\n([\s\S]*?)\n```/.exec(text)
  if (feMatch !== null) {
    try {
      const parsed: unknown = JSON.parse(feMatch[1])
      if (parsed && typeof parsed === 'object') {
        const rec = parsed as Record<string, unknown>
        if (typeof rec.mistakeClass === 'string' && rec.mistakeClass.trim() !== '') {
          mistakeClass = rec.mistakeClass.trim()
        }
        if (typeof rec.leverageLayer === 'string' && rec.leverageLayer.trim() !== '') {
          leverageLayer = rec.leverageLayer.trim()
        }
      }
    } catch {
      // Ignore malformed JSON here; backlog:verify enforces fix-evidence shape.
    }
  }
  if (mistakeClass === null) {
    const classSection = /##\s*牵出的失败类\s*\n+([^\n#]+)/.exec(text)
    const tokenMatch = classSection ? /\bmistakeClass[：:]\s*([a-z0-9]+(?:-[a-z0-9]+)*)/.exec(classSection[1]) : null
    if (tokenMatch !== null) mistakeClass = tokenMatch[1]
  }
  return {
    file,
    name: file.split('/').at(-1) ?? '',
    number: titleMatch[1],
    id: `BUG-${titleMatch[1]}`,
    title: titleMatch[2].trim(),
    status,
    severity,
    opened,
    source: source as BugSource,
    mistakeClass,
    leverageLayer,
  }
}

function loadCards(root: string, directory: string, { required = false } = {}): BugCardRecord[] {
  const dir = join(root, directory)
  if (!existsSync(dir)) {
    if (required) fail(`缺少 ${directory}`)
    return []
  }
  return readdirSync(dir)
    .filter((name) => /^BUG-\d{3,5}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(name))
    .sort()
    .map((name) => readCard(join(dir, name)))
}

function activeCards(root: string): BugCardRecord[] {
  return loadCards(root, ACTIVE_DIR)
}

function archivedCards(root: string): BugCardRecord[] {
  return ARCHIVED_DIRS.flatMap((directory) => loadCards(root, directory))
}

export function slugifyTitle(title: string): string {
  const slug = String(title)
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return slug === '' ? 'bug' : slug
}

function normalizedTitle(title: string): string {
  return String(title).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

export function titleSimilarity(left: string, right: string): number {
  const a = [...normalizedTitle(left)]
  const b = [...normalizedTitle(right)]
  if (a.length === 0 || b.length === 0) return 0
  const leftSet = new Set<string>()
  const rightSet = new Set<string>()
  for (let index = 0; index + 1 < a.length; index += 1) leftSet.add(a[index] + a[index + 1])
  for (let index = 0; index + 1 < b.length; index += 1) rightSet.add(b[index] + b[index + 1])
  if (leftSet.size === 0 || rightSet.size === 0) return normalizedTitle(left) === normalizedTitle(right) ? 1 : 0
  let intersection = 0
  for (const pair of leftSet) if (rightSet.has(pair)) intersection += 1
  return (2 * intersection) / (leftSet.size + rightSet.size)
}

function duplicateCandidates(title: string, cards: readonly BugCardRecord[]) {
  const exact: BugCardRecord[] = []
  const similar: Array<{ card: BugCardRecord; score: number }> = []
  for (const card of cards) {
    if (normalizedTitle(card.title) === normalizedTitle(title)) exact.push(card)
    else {
      const score = titleSimilarity(card.title, title)
      if (score >= 0.5) similar.push({ card, score })
    }
  }
  similar.sort((left, right) => right.score - left.score)
  return { exact, similar: similar.slice(0, 5) }
}

function sourceCounts(cards: readonly BugCardRecord[]): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(BUG_SOURCES.map((source) => [source, 0]))
  for (const card of cards) counts[card.source] = (counts[card.source] ?? 0) + 1
  return counts
}

function updateSourceCounts(text: string, counts: Readonly<Record<string, number>>): string {
  const lines = text.split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const match = /^\| (runtime|e2e|contract|audit|toolchain|gate) \|/.exec(line)
    if (match === null) continue
    const parts = line.split('|')
    const source = parts[1].trim()
    if (!/^\s*\d+\s*$/.test(parts.at(-2) ?? '')) continue
    parts[parts.length - 2] = ` ${counts[source] ?? 0} `
    lines[index] = parts.join('|')
  }
  return lines.join('\n')
}

/**
 * Refresh the generated active-bug table and source counts in bugs/README.md.
 * The table lives between the bug-index markers; the rest of the README stays
 * hand-written.
 */
export function refreshBugIndex(root = REPO_ROOT) {
  const readmePath = join(root, ACTIVE_DIR, 'README.md')
  if (!existsSync(readmePath)) fail(`缺少 ${ACTIVE_DIR}/README.md`)
  const cards = activeCards(root).sort((left, right) => Number(left.number) - Number(right.number))
  const rows = [
    '| 编号 | 严重级 | 来源 | 标题 | 状态 |',
    '|---|---|---|---|---|',
    ...cards.map((card) => `| [${card.id}](${card.name}) | ${card.severity} | ${card.source} | ${card.title.replaceAll('|', '\\|').replaceAll('<!--', '&lt;!--').replaceAll('-->', '--&gt;')} | ${card.status} |`),
  ].join('\n')
  let text = readFileSync(readmePath, 'utf8')
  const start = '<!-- bug-index:start -->'
  const end = '<!-- bug-index:end -->'
  const lines = text.split('\n')
  const startLine = lines.findIndex((line) => line.trim() === start)
  const endLine = lines.findIndex((line, index) => index > startLine && line.trim() === end)
  if (startLine === -1 || endLine === -1) fail('bugs/README.md 缺少 bug-index:start/end 标记')
  text = [...lines.slice(0, startLine + 1), rows, ...lines.slice(endLine)].join('\n')
  text = updateSourceCounts(text, sourceCounts(cards))
  writeFileSync(readmePath, text, 'utf8')
  return { count: cards.length, bySource: sourceCounts(cards) }
}

interface BugCreateOptions {
  readonly title?: string
  readonly severity?: string
  readonly source?: string
  readonly how?: string
  readonly symptom?: string
  readonly 'body-file'?: string
  readonly 'repro-file'?: string | readonly string[]
  readonly 'mistake-class'?: string
  readonly slug?: string
  readonly opened?: string
  readonly force?: boolean
}

interface BugArchiveOptions {
  readonly id?: string
  readonly to?: string
  readonly reason?: string
  readonly date?: string
}

function readBody(options: BugCreateOptions, severity: string, root = REPO_ROOT): string {
  const mistakeClass = typeof options['mistake-class'] === 'string' ? options['mistake-class'].trim() : ''
  if (mistakeClass !== '' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(mistakeClass)) {
    fail('--mistake-class 必须是 kebab-case（a-z0-9）')
  }
  if (mistakeClass !== '') {
    const tax = loadMistakeClassTaxonomy(root)
    if (tax && !tax.canonical.has(mistakeClass)) {
      fail(`--mistake-class="${mistakeClass}" 不在 ${MISTAKE_CLASSES_REL} canonical 列表内；可选：${[...tax.canonical].sort().join(', ')}`)
    }
  }
  const bodyFile = options['body-file']
  if (bodyFile !== undefined) {
    if (!existsSync(bodyFile)) fail(`body-file 不存在：${bodyFile}`)
    const body = readFileSync(bodyFile, 'utf8').replace(/\r\n?/g, '\n').trim()
    if (body === '') fail('body-file 不能为空')
    if (/^---\s*$/.test(body.split('\n')[0]) || /^#\s+BUG\b/i.test(body)) {
      fail('body-file 只放正文分节（从 ## 症状 开始），不要包含 frontmatter 或 BUG 标题')
    }
    if (!/^##\s+症状\s*$/m.test(body)) fail('body-file 必须包含非空的 ## 症状 节')
    if (/^##\s+抓法\s*$/m.test(body)) fail('body-file 不要包含 ## 抓法；抓法由 --how 生成')
    if (mistakeClass !== '' && !body.includes(`mistakeClass: ${mistakeClass}`)) {
      return `${body}\n\n## 牵出的失败类\n\nmistakeClass: ${mistakeClass}`
    }
    return body
  }
  const symptom = options.symptom
  if (typeof symptom !== 'string' || symptom.trim() === '') fail('需要 --symptom 或 --body-file')
  const classSection = mistakeClass !== '' ? `\n\n## 牵出的失败类\n\nmistakeClass: ${mistakeClass}` : ''
  return `## 症状\n\n${symptom.trim()}\n\n## 分诊与授权\n\n- 严重级：${severity} — 待补\n- 表面 / 边界：待补\n- DSH 不变量：待补\n- 触及面：待补\n- 授权：待补\n\n## 复现\n\n待补。${classSection}`
}

function asList(value: string | readonly string[] | undefined): readonly string[] {
  if (value === undefined) return []
  return Array.isArray(value) ? value : [value as string]
}

function createBugUnlocked(options: BugCreateOptions, root = REPO_ROOT) {
  const title = typeof options.title === 'string' ? options.title.trim() : ''
  if (title === '' || /[\r\n]/.test(title)) fail('--title 必须是非空单行字符串')
  const severity = options.severity
  if (severity !== 'P0' && severity !== 'P1' && severity !== 'P2') fail('--severity 必须是 P0/P1/P2')
  const source = options.source
  if (!BUG_SOURCES.includes(source ?? '')) fail(`--source 必须是 ${BUG_SOURCES.join('/')}`)
  const how = typeof options.how === 'string' ? options.how.trim() : ''
  if (how === '') fail('--how 必须写明怎么抓到（卡片 ## 抓法）')
  const slugInput = options.slug === undefined ? slugifyTitle(title) : String(options.slug).trim()
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugInput)) fail('--slug 必须是 kebab-case（a-z0-9）')
  const opened = options.opened ?? formatLocalDate(new Date())
  if (parseIsoDate(opened) === null) fail('--opened 必须是有效的 YYYY-MM-DD')
  const body = readBody(options, severity, root)
  const active = activeCards(root)
  const archived = archivedCards(root)
  const duplicates = duplicateCandidates(title, [...active, ...archived])
  if (duplicates.exact.some((card) => card.file.includes('/_archived/') === false) && options.force !== true) {
    fail(`可能重复：活跃卡 ${duplicates.exact.map((card) => card.id).join('、')} 的标题相同；确需新建用 --force`)
  }
  for (const card of duplicates.exact) {
    if (card.file.includes('/_archived/')) console.error(`注意：已归档卡 ${card.id} 标题相同；复发请在新卡引用它`)
  }
  for (const { card, score } of duplicates.similar) {
    console.error(`可能相关：${card.id}（标题相似度 ${score.toFixed(2)}）${card.title}`)
  }
  const mistakeClass = typeof options['mistake-class'] === 'string' ? options['mistake-class'].trim() : ''
  if (mistakeClass !== '') {
    const tax = loadMistakeClassTaxonomy(root)
    const canonical = normalizeMistakeClass(mistakeClass, tax)
    const prior = [...active, ...archived].filter((card) => card.mistakeClass !== null && normalizeMistakeClass(card.mistakeClass, tax) === canonical)
    if (prior.length >= 1) {
      console.error(`⚠️ 二次熔断触发：mistakeClass=${canonical} 已出现 ${prior.length} 次（${prior.map((c) => c.id).join('、')}）；禁止打第 3 个局部补丁，先写下隐含前提并升维至 L1/L2`)
    }
  }
  const reproInputs = asList(options['repro-file'])
  if (reproInputs.length > 0) {
    fail(`--repro-file 已退役（零 tests/repro/ 架构）：确定性缺陷请在所属测试文件添加 knownBug('<BUG-ID>', ...)；跨边界缺陷请在 ## 复现 写参数化探针命令`)
  }
  const id = nextBugId({ root })
  const cardPath = join(root, ACTIVE_DIR, `${id}-${slugInput}.md`)
  if (existsSync(cardPath)) fail(`卡片文件已存在：${cardPath}`)
  mkdirSync(join(root, ACTIVE_DIR), { recursive: true })
  const text = `---\nstatus: 排查中\nseverity: ${severity}\nopened: ${opened}\nsource: ${source}\n---\n\n# ${id}：${title}\n\n> 严重级别：${severity}｜发现：${opened}｜状态：排查中\n\n## 抓法\n\n${how}\n\n${body}\n`
  writeFileSync(cardPath, text, { encoding: 'utf8', flag: 'wx' })
  const index = refreshBugIndex(root)
  return { id, file: cardPath, source, severity, title, index }
}

function normalizeBugId(raw: unknown): string {
  const text = String(raw ?? '').trim().toUpperCase()
  const match = /^(?:BUG-)?(\d{3,5})$/.exec(text)
  if (match === null) fail(`BUG 编号无效：${String(raw ?? '')}（示例：BUG-129）`)
  return `BUG-${match[1]}`
}

function escapeTableCell(value: string): string {
  return String(value).replaceAll('|', '\\|').replaceAll('<!--', '&lt;!--').replaceAll('-->', '--&gt;')
}

function appendArchiveReadme(readmePath: string, entry: { id: string; name: string; summary: string; date: string; isSuspended: boolean }) {
  if (!existsSync(readmePath)) fail(`缺少归档索引：${readmePath}`)
  let text = readFileSync(readmePath, 'utf8').replace(/\r\n?/g, '\n')
  if (text.includes(`(${entry.name})`)) return
  const row = `| [${entry.id}](${entry.name}) | ${escapeTableCell(entry.summary)} | ${entry.date} |`
  const lines = text.split('\n')
  if (entry.isSuspended) {
    const emptyIdx = lines.findIndex((line) => /^\|\s*（空）\s*\|/.test(line.trim()))
    if (emptyIdx !== -1) {
      lines[emptyIdx] = row
      writeFileSync(readmePath, lines.join('\n'), 'utf8')
      return
    }
  }
  const trailingBlank = text.endsWith('\n') ? '' : '\n'
  writeFileSync(readmePath, `${text}${trailingBlank}${row}\n`, 'utf8')
}

function moveCardFile(root: string, fromRel: string, toRel: string) {
  const fromAbs = join(root, fromRel)
  const toAbs = join(root, toRel)
  mkdirSync(dirname(toAbs), { recursive: true })
  if (existsSync(join(root, '.git'))) {
    const tracked = spawnSync('git', ['ls-files', '--error-unmatch', fromRel], { cwd: root, encoding: 'utf8' })
    if (tracked.status === 0) {
      const mv = spawnSync('git', ['mv', fromRel, toRel], { cwd: root, encoding: 'utf8' })
      if (mv.status !== 0) fail(`git mv 失败：${mv.stderr || mv.stdout}`)
      return
    }
  }
  renameSync(fromAbs, toAbs)
}

function archiveBugUnlocked(options: BugArchiveOptions, root = REPO_ROOT) {
  const id = normalizeBugId(options.id)
  const targetKind = options.to ?? 'fixed'
  if (targetKind !== 'fixed' && targetKind !== 'suspended') {
    fail('--to 必须是 fixed 或 suspended')
  }
  const date = options.date ?? formatLocalDate(new Date())
  if (parseIsoDate(date) === null) fail('--date 必须是有效的 YYYY-MM-DD')
  const matches = activeCards(root).filter((card) => card.id === id)
  if (matches.length === 0) fail(`活跃区 _backlog/bugs/ 中未找到 ${id}`)
  if (matches.length > 1) fail(`活跃区存在多张 ${id} 卡片`)
  const card = matches[0]
  const expectedStatus = targetKind === 'fixed' ? '已修' : '待修'
  if (card.status !== expectedStatus) {
    fail(`${id} 当前状态为「${card.status}」，归档到 ${targetKind} 要求 frontmatter status 为「${expectedStatus}」`)
  }
  const reason = typeof options.reason === 'string' ? options.reason.trim() : ''
  if (targetKind === 'suspended' && reason === '') {
    fail(`归档到 suspended 必须提供 --reason`)
  }
  const knownRefs = scanKnownBugs(root).filter((ref) => ref.bugId === id)
  if (knownRefs.length > 0) {
    const locations = knownRefs.map((ref) => `${ref.file}:${ref.line}`).join(', ')
    fail(`${id} 仍有未转正的 knownBug()（${locations}），归档前请先转正为普通 test() 或移除`)
  }
  const cardText = readFileSync(card.file, 'utf8').replace(/\r\n?/g, '\n')
  if (targetKind === 'fixed') {
    if (!/```json\s+fix-evidence\s*\n/.test(cardText)) fail(`${id} 缺少 json fix-evidence 代码块，拒绝归档`)
    if (!/^(?:[-*]\s+)?审查[：:]\s*(?:通过|跳过)/m.test(cardText)) fail(`${id} 缺少「审查：通过/跳过」记录，拒绝归档`)
  }

  const targetDir = targetKind === 'fixed' ? FIXED_ARCHIVE_DIR : SUSPENDED_ARCHIVE_DIR
  const fromRel = `${ACTIVE_DIR}/${card.name}`
  const toRel = `${targetDir}/${card.name}`
  if (existsSync(join(root, toRel))) fail(`归档目标已存在：${toRel}`)
  const activeReadmePath = join(root, ACTIVE_DIR, 'README.md')
  const archiveReadmePath = join(root, targetDir, 'README.md')
  const originalCard = readFileSync(card.file)
  const originalActiveReadme = readFileSync(activeReadmePath)
  const originalArchiveReadme = existsSync(archiveReadmePath) ? readFileSync(archiveReadmePath) : null

  let moved = false
  try {
    moveCardFile(root, fromRel, toRel)
    moved = true
    appendArchiveReadme(archiveReadmePath, {
      id: card.id,
      name: card.name,
      summary: targetKind === 'fixed' ? card.title : reason,
      date,
      isSuspended: targetKind === 'suspended',
    })
    const index = refreshBugIndex(root)
    if (existsSync(join(root, '_backlog', 'AGENTS.md'))) {
      const check = verifyBacklog({ root })
      if (check.problems.length > 0) {
        fail(`归档后 backlog:verify 失败：\n${check.problems.join('\n')}`)
      }
    }
    return { id: card.id, from: fromRel, to: toRel, targetKind, index }
  } catch (error) {
    const rollbackProblems = rollbackArchive(root, {
      moved,
      fromRel,
      toRel,
      originalCard,
      activeReadmePath,
      originalActiveReadme,
      archiveReadmePath,
      originalArchiveReadme,
    })
    if (rollbackProblems.length > 0) {
      const original = error instanceof Error ? error.message : String(error)
      throw new Error(`${original}\n归档回滚失败：\n${rollbackProblems.join('\n')}`)
    }
    throw error
  }
}

function rollbackArchive(root: string, state: {
  moved: boolean
  fromRel: string
  toRel: string
  originalCard: Buffer
  activeReadmePath: string
  originalActiveReadme: Buffer
  archiveReadmePath: string
  originalArchiveReadme: Buffer | null
}): string[] {
  const problems: string[] = []
  if (state.moved) {
    try {
      moveCardFile(root, state.toRel, state.fromRel)
    } catch (error) {
      problems.push(`移回活跃卡失败：${error instanceof Error ? error.message : String(error)}`)
      try {
        mkdirSync(dirname(join(root, state.fromRel)), { recursive: true })
        writeFileSync(join(root, state.fromRel), state.originalCard)
        rmSync(join(root, state.toRel), { force: true })
      } catch (fallbackError) {
        problems.push(`恢复活跃卡失败：${fallbackError instanceof Error ? fallbackError.message : String(fallbackError)}`)
      }
    }
  }
  try {
    writeFileSync(state.activeReadmePath, state.originalActiveReadme)
  } catch (error) {
    problems.push(`恢复活跃索引失败：${error instanceof Error ? error.message : String(error)}`)
  }
  try {
    if (state.originalArchiveReadme === null) rmSync(state.archiveReadmePath, { force: true })
    else writeFileSync(state.archiveReadmePath, state.originalArchiveReadme)
  } catch (error) {
    problems.push(`恢复归档索引失败：${error instanceof Error ? error.message : String(error)}`)
  }
  return problems
}

export function archiveBug(options: BugArchiveOptions, root = REPO_ROOT) {
  const release = acquireBugLock(root)
  try {
    return archiveBugUnlocked(options, root)
  } finally {
    release()
  }
}

function acquireBugLock(root: string): () => void {
  const lockDir = join(root, ACTIVE_DIR, '.new.lock')
  const deadline = Date.now() + 10_000
  while (true) {
    try {
      mkdirSync(lockDir)
      return () => rmSync(lockDir, { recursive: true, force: true })
    } catch (error) {
      if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'EEXIST')) throw error
      if (Date.now() > deadline) fail(`等待 bug:new 锁超时：${lockDir}`)
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
    }
  }
}

export function createBug(options: BugCreateOptions, root = REPO_ROOT) {
  const release = acquireBugLock(root)
  try {
    return createBugUnlocked(options, root)
  } finally {
    release()
  }
}

export function bugStats(root = REPO_ROOT, { all = false } = {}) {
  const active = activeCards(root)
  const cards = all ? [...active, ...archivedCards(root)] : active
  const bySource = sourceCounts(cards)
  const bySeverity: Record<BugSeverity, number> = { P0: 0, P1: 0, P2: 0 }
  const byStatus: Record<string, number> = {}
  const byMistakeClass: Record<string, number> = {}
  const byLeverageLayer: Record<string, number> = { L1: 0, L2: 0, L3: 0, L4: 0, L5: 0 }
  const tax = loadMistakeClassTaxonomy(root)
  for (const card of cards) {
    bySeverity[card.severity] += 1
    byStatus[card.status] = (byStatus[card.status] ?? 0) + 1
    if (card.mistakeClass) {
      const normalized = normalizeMistakeClass(card.mistakeClass, tax)
      byMistakeClass[normalized] = (byMistakeClass[normalized] ?? 0) + 1
    }
    if (card.leverageLayer && Object.hasOwn(byLeverageLayer, card.leverageLayer)) {
      byLeverageLayer[card.leverageLayer] += 1
    }
  }
  const circuitBreakerTriggered = Object.entries(byMistakeClass)
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([mistakeClass, count]) => ({ mistakeClass, count }))
  const testArch = verifyTestArchitecture(root)
  return {
    scope: all ? 'active+archived' : 'active',
    total: cards.length,
    active: active.length,
    archived: all ? cards.length - active.length : undefined,
    bySource,
    sourceLabels: SOURCE_LABELS,
    bySeverity,
    byStatus,
    byMistakeClass,
    byLeverageLayer,
    circuitBreakerTriggered,
    reproHealth: {
      xfailCount: testArch.xfailCount,
      xfailBugIds: testArch.xfailBugIds,
      staleXfailBugIds: testArch.staleXfailBugIds,
      forbiddenReproDirs: testArch.forbiddenReproDirs,
    },
  }
}

function usage() {
  return `用法：
  node tools/governance/bugs.ts new --title <标题> --severity P0|P1|P2 --source ${BUG_SOURCES.join('|')} --how <怎么抓到> (--symptom <症状> | --body-file <正文.md>) [--mistake-class <kebab-case>] [--slug <slug>] [--opened YYYY-MM-DD] [--force]
  node tools/governance/bugs.ts archive <BUG-ID> [--to fixed|suspended] [--reason <迁入原因>] [--date YYYY-MM-DD]
  node tools/governance/bugs.ts index
  node tools/governance/bugs.ts stats [--all] [--json]
  --root <dir> 可指向另一个同构仓库根（测试用）；默认是当前仓库。

new 会分配下一个 BUG 编号、写入 frontmatter（含 source）、更新 bugs/README.md 索引和来源计数；若 --mistake-class 已有历史记录会输出二次熔断警告；
archive 校验无残留 knownBug()、移动卡片到归档目录、更新归档索引并刷新活跃索引；
--repro-file 已退役：确定性缺陷用所属测试文件的 knownBug()，跨边界缺陷在 ## 复现 写参数化探针命令；
同一活跃标题默认拒绝新建，标题相近的卡会打印提示。`
}

async function main(argv: readonly string[]): Promise<number> {
  const command = argv[0]
  if (!['new', 'archive', 'index', 'stats'].includes(command)) {
    console.error(usage())
    return 2
  }
  const parsed = parseArgs({
    args: argv.slice(1),
    options: {
      root: { type: 'string' },
      title: { type: 'string' },
      severity: { type: 'string' },
      source: { type: 'string' },
      how: { type: 'string' },
      symptom: { type: 'string' },
      'body-file': { type: 'string' },
      'repro-file': { type: 'string', multiple: true },
      'mistake-class': { type: 'string' },
      slug: { type: 'string' },
      opened: { type: 'string' },
      to: { type: 'string' },
      reason: { type: 'string' },
      date: { type: 'string' },
      force: { type: 'boolean' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    allowPositionals: command === 'archive',
  })
  const root = resolve(parsed.values.root ?? REPO_ROOT)
  if (command === 'new') {
    const result = createBug(parsed.values, root)
    console.log(`已创建 ${result.id}：${result.file}`)
    console.log(`索引：${result.index.count} 张活跃卡；来源计数 ${JSON.stringify(result.index.bySource)}`)
    return 0
  }
  if (command === 'archive') {
    const id = parsed.positionals[0]
    if (!id) fail('archive 需要 <BUG-ID>')
    const result = archiveBug({
      id,
      to: parsed.values.to,
      reason: parsed.values.reason,
      date: parsed.values.date,
    }, root)
    console.log(`已归档 ${result.id}：${result.from} → ${result.to}`)
    console.log(`索引：${result.index.count} 张活跃卡；来源计数 ${JSON.stringify(result.index.bySource)}`)
    return 0
  }
  if (command === 'index') {
    const result = refreshBugIndex(root)
    console.log(`已刷新 bugs/README.md：${result.count} 张活跃卡；来源计数 ${JSON.stringify(result.bySource)}`)
    return 0
  }
  const stats = bugStats(root, { all: parsed.values.all === true })
  if (parsed.values.json === true) console.log(JSON.stringify(stats, null, 2))
  else {
    console.log(`缺陷统计（${stats.scope}）：${stats.total} 张（活跃 ${stats.active}）`)
    console.log(`严重级：P0 ${stats.bySeverity.P0} / P1 ${stats.bySeverity.P1} / P2 ${stats.bySeverity.P2}`)
    console.log(`来源：${BUG_SOURCES.map((source) => `${source}=${stats.bySource[source]}`).join('，')}`)
    console.log(`状态：${Object.entries(stats.byStatus).map(([status, count]) => `${status}=${count}`).join('，') || '（无）'}`)
    console.log(`沉淀层分布：${Object.entries(stats.byLeverageLayer).map(([layer, count]) => `${layer}=${count}`).join('，')}`)
    console.log(`二次熔断（≥2 次）：${stats.circuitBreakerTriggered.map((item) => `${item.mistakeClass}(${item.count})`).join('，') || '（无）'}`)
    console.log(`复现负债：xfail=${stats.reproHealth.xfailCount}（过期 ${stats.reproHealth.staleXfailBugIds.length}），禁用 repro 目录=${stats.reproHealth.forbiddenReproDirs.length}`)
  }
  return 0
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
