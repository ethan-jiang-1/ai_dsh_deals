#!/usr/bin/env node
/**
 * Bug-channel helper: create a card, regenerate the active-bug index, and
 * summarize source/severity counts for postmortems.
 *
 *   pnpm bug:new --title "..." --severity P1 --source e2e \
 *     --how "how it was caught" --symptom "what happened" [--slug ...]
 *   pnpm bug:new ... --body-file /tmp/card-body.md
 *   pnpm bug:index
 *   pnpm bug:stats [--all] [--json]
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { BUG_SOURCES, nextBugId } from '../checks/backlog.ts'
import { formatLocalDate, parseIsoDate } from '../packages/dsh-deals-butler/src/engine/dates.ts'

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const ACTIVE_DIR = '_backlog/bugs'
const REPRO_DIR = 'tests/repro'
const ARCHIVED_DIRS = ['_backlog/_archived/fixed_bugs', '_backlog/_archived/suspended_bugs']
const ACTIVE_STATES = new Set(['排查中', '修复就绪', '修复落地', '等人拍板'])
const SOURCE_LABELS = Object.freeze({
  runtime: '运行态报障',
  e2e: '端到端测试',
  contract: '合同定向探索',
  audit: '验收/流程审计',
  toolchain: '工具链自测',
  gate: '既有门禁',
})

function fail(message: any) {
  throw new Error(message)
}

function parseFrontmatter(text: any) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text.replace(/\r\n?/g, '\n'))
  if (match === null) return null
  const fields = new Map()
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':')
    if (colon === -1) continue
    fields.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim())
  }
  return fields
}

function readCard(file: any) {
  const text = readFileSync(file, 'utf8').replace(/\r\n?/g, '\n')
  const fields = parseFrontmatter(text)
  if (fields === null) fail(`${file}: 缺少 frontmatter`)
  const titleMatch = /^#\s+BUG-(\d{3,5})[：:]\s*(.+)$/m.exec(text)
  if (titleMatch === null) fail(`${file}: 缺少「# BUG-<NNN>：标题」`)
  const status = fields!.get('status') ?? ''
  const severity = fields!.get('severity') ?? ''
  const opened = fields!.get('opened') ?? ''
  const source = fields!.get('source') ?? ''
  if (!['P0', 'P1', 'P2'].includes(severity)) fail(`${file}: severity 无效`)
  if (!(SOURCE_LABELS as any)[source]) fail(`${file}: source 必须是 ${BUG_SOURCES.join('/')}`)
  if (parseIsoDate(opened) === null) fail(`${file}: opened 无效`)
  return {
    file,
    name: file.split('/').at(-1) ?? '',
    number: titleMatch![1],
    id: `BUG-${titleMatch![1]}`,
    title: titleMatch![2].trim(),
    status,
    severity,
    opened,
    source,
  }
}

function loadCards(root: any, directory: any, { required = false } = {}) {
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

function activeCards(root: any) {
  return loadCards(root, ACTIVE_DIR)
}

function archivedCards(root: any) {
  return ARCHIVED_DIRS.flatMap((directory) => loadCards(root, directory))
}

export function slugifyTitle(title: any) {
  const slug = String(title)
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return slug === '' ? 'bug' : slug
}

function normalizedTitle(title: any) {
  return String(title).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

export function titleSimilarity(left: any, right: any) {
  const a = [...normalizedTitle(left)]
  const b = [...normalizedTitle(right)]
  if (a.length === 0 || b.length === 0) return 0
  const leftSet = new Set()
  const rightSet = new Set()
  for (let index = 0; index + 1 < a.length; index += 1) leftSet.add(a[index] + a[index + 1])
  for (let index = 0; index + 1 < b.length; index += 1) rightSet.add(b[index] + b[index + 1])
  if (leftSet.size === 0 || rightSet.size === 0) return normalizedTitle(left) === normalizedTitle(right) ? 1 : 0
  let intersection = 0
  for (const pair of leftSet) if (rightSet.has(pair)) intersection += 1
  return (2 * intersection) / (leftSet.size + rightSet.size)
}

function duplicateCandidates(title: any, cards: any) {
  const exact = []
  const similar = []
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

function sourceCounts(cards: any) {
  const counts = Object.fromEntries(BUG_SOURCES.map((source) => [source, 0]))
  for (const card of cards) counts[card.source] = (counts[card.source] ?? 0) + 1
  return counts
}

function updateSourceCounts(text: any, counts: any) {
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

function readBody(options: any, severity: any) {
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
    return body
  }
  const symptom = options.symptom
  if (typeof symptom !== 'string' || symptom.trim() === '') fail('需要 --symptom 或 --body-file')
  return `## 症状\n\n${symptom.trim()}\n\n## 分诊与授权\n\n- 严重级：${severity} — 待补\n- 表面 / 边界：待补\n- DSH 不变量：待补\n- 触及面：待补\n- 授权：待补\n\n## 复现\n\n待补。`
}

function asList(value: any) {
  if (value === undefined) return []
  return Array.isArray(value) ? value : [value]
}

function createBugUnlocked(options: any, root = REPO_ROOT) {
  const title = typeof options.title === 'string' ? options.title.trim() : ''
  if (title === '' || /[\r\n]/.test(title)) fail('--title 必须是非空单行字符串')
  const severity = options.severity
  if (!['P0', 'P1', 'P2'].includes(severity ?? '')) fail('--severity 必须是 P0/P1/P2')
  const source = options.source
  if (!BUG_SOURCES.includes(source ?? '')) fail(`--source 必须是 ${BUG_SOURCES.join('/')}`)
  const how = typeof options.how === 'string' ? options.how.trim() : ''
  if (how === '') fail('--how 必须写明怎么抓到（卡片 ## 抓法）')
  const slugInput = options.slug === undefined ? slugifyTitle(title) : String(options.slug).trim()
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugInput)) fail('--slug 必须是 kebab-case（a-z0-9）')
  const opened = options.opened ?? formatLocalDate(new Date())
  if (parseIsoDate(opened) === null) fail('--opened 必须是有效的 YYYY-MM-DD')
  const body = readBody(options, severity)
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
  const id = nextBugId({ root })
  const cardPath = join(root, ACTIVE_DIR, `${id}-${slugInput}.md`)
  if (existsSync(cardPath)) fail(`卡片文件已存在：${cardPath}`)
  const usedReproNames = new Set<string>()
  const reproFiles = asList(options['repro-file']).map((input) => {
    const source = resolve(String(input))
    if (!existsSync(source) || !statSync(source).isFile()) fail(`--repro-file 不存在或不是文件：${input}`)
    return { source, name: safeReproFileName(basename(source), usedReproNames), label: basename(source) }
  })
  mkdirSync(join(root, ACTIVE_DIR), { recursive: true })
  const reproSection = reproFiles.length === 0
    ? ''
    : `\n\n## 复现文件\n\n${reproFiles.map((file) => `- [${file.label}](../../tests/repro/${id}/${file.name})`).join('\n')}`
  const text = `---\nstatus: 排查中\nseverity: ${severity}\nopened: ${opened}\nsource: ${source}\n---\n\n# ${id}：${title}\n\n> 严重级别：${severity}｜发现：${opened}｜状态：排查中\n\n## 抓法\n\n${how}\n\n${body}${reproSection}\n`
  writeFileSync(cardPath, text, { encoding: 'utf8', flag: 'wx' })
  if (reproFiles.length > 0) {
    const reproDir = join(root, REPRO_DIR, id)
    mkdirSync(reproDir, { recursive: true })
    for (const file of reproFiles) copyFileSync(file.source, join(reproDir, file.name))
  }
  const index = refreshBugIndex(root)
  return { id, file: cardPath, source, severity, title, index }
}

function safeReproFileName(name: string, used: Set<string>) {
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot).replace(/[^A-Za-z0-9._-]/g, '') : ''
  const cleaned = stem.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'repro'
  let candidate = `${cleaned}${extension}`
  let index = 2
  while (used.has(candidate)) {
    candidate = `${cleaned}-${index}${extension}`
    index += 1
  }
  used.add(candidate)
  return candidate
}

function acquireBugLock(root: any) {
  const lockDir = join(root, ACTIVE_DIR, '.new.lock')
  const deadline = Date.now() + 10_000
  while (true) {
    try {
      mkdirSync(lockDir)
      return () => rmSync(lockDir, { recursive: true, force: true })
    } catch (error) {
      if (!(error && typeof error === 'object' && (error as any).code === 'EEXIST')) throw error
      if (Date.now() > deadline) fail(`等待 bug:new 锁超时：${lockDir}`)
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
    }
  }
}

export function createBug(options: any, root = REPO_ROOT) {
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
  const bySeverity = { P0: 0, P1: 0, P2: 0 }
  const byStatus = {}
  for (const card of cards) {
    ;(bySeverity as any)[card.severity] += (1 as any)
    ;(byStatus as any)[card.status] = ((byStatus as any)[card.status] ?? 0) + 1
  }
  return {
    scope: all ? 'active+archived' : 'active',
    total: cards.length,
    active: active.length,
    archived: all ? cards.length - active.length : undefined,
    bySource,
    sourceLabels: SOURCE_LABELS,
    bySeverity,
    byStatus,
  }
}

function usage() {
  return `用法：
  node tools/bugs.ts new --title <标题> --severity P0|P1|P2 --source ${BUG_SOURCES.join('|')} --how <怎么抓到> (--symptom <症状> | --body-file <正文.md>) [--repro-file <复现脚本>]... [--slug <slug>] [--opened YYYY-MM-DD] [--force]
  node tools/bugs.ts index
  node tools/bugs.ts stats [--all] [--json]
  --root <dir> 可指向另一个同构仓库根（测试用）；默认是当前仓库。

new 会分配下一个 BUG 编号、写入 frontmatter（含 source）、更新 bugs/README.md 索引和来源计数；
--repro-file 会把临时复现脚本复制到 tests/repro/<BUG-ID>/ 并在卡内建立链接，避免只留在 /tmp；
同一活跃标题默认拒绝新建，标题相近的卡会打印提示。`
}

async function main(argv: any) {
  const command = argv[0]
  if (!['new', 'index', 'stats'].includes(command)) {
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
      slug: { type: 'string' },
      opened: { type: 'string' },
      force: { type: 'boolean' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
    },
    allowPositionals: false,
  })
  const root = resolve(parsed.values.root ?? REPO_ROOT)
  if (command === 'new') {
    const result = createBug(parsed.values, root)
    console.log(`已创建 ${result.id}：${result.file}`)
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
  }
  return 0
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
