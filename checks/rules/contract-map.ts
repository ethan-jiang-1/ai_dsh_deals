import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripFencedCode } from '../lib/shared-markdown.ts'

const MAP = join('docs', 'verification', 'CONTRACT-TEST-MAP.md')
const CONTRACTS = ['docs/design/DATA-CONTRACT.md', 'docs/design/EVIDENCE.md', 'docs/design/ARCHITECTURE.md', 'docs/operations/OPERATIONS.md']
const CLAUSE_ID = /^[A-Z]{2}-\d{2}$/
const LINK = /\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g
const COMMAND_LINE = /^(?:node --test\s+\S|pnpm \S|npm run \S|npx \S)/

interface ParsedLink {
  readonly destination: string
  readonly path: string
  readonly fragment: string
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

function sectionOf(text: string, heading: string): string | null {
  const lines = text.split('\n')
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`)
  if (start === -1) return null
  let end = lines.findIndex((line, index) => index > start && /^##\s+/.test(line))
  if (end === -1) end = lines.length
  return lines.slice(start + 1, end).join('\n')
}

function cellsOf(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim())
}

function linksOf(text: string): ParsedLink[] {
  return [...text.matchAll(LINK)].map((match) => {
    let destination = match[1]
    if (destination.startsWith('<') && destination.endsWith('>')) destination = destination.slice(1, -1)
    const hash = destination.indexOf('#')
    return {
      destination,
      path: hash === -1 ? destination : destination.slice(0, hash),
      fragment: hash === -1 ? '' : destination.slice(hash + 1),
    }
  })
}

function slugify(text: string): string {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-')
}

function anchorsOf(text: string): Set<string> {
  const anchors = new Set<string>()
  for (const match of stripFencedCode(text).matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    anchors.add(slugify(match[1]))
  }
  return anchors
}

function resolveLink(mapFile: string, link: ParsedLink): string | null {
  const clean = link.path.split(/[?#]/)[0]
  return clean === '' ? null : resolve(dirname(mapFile), clean)
}

function relativePath(root: string, target: string): string {
  return relative(root, target).split(sep).join('/')
}

function isFile(target: string): boolean {
  try {
    return statSync(target).isFile()
  } catch {
    return false
  }
}

function commandLinesOf(cell: string): string[] {
  return String(cell).split('\n').map((line) => line.trim()).filter((line) => COMMAND_LINE.test(line))
}

/**
 * Every clause row must point at a real contract heading, name machine
 * evidence (or say why it is uncovered), and the four contract files must
 * match the fingerprints recorded in the map. This proves the trace is live
 * and has the right shape; it does not prove the assertion is semantically
 * sufficient.
 */
export function verifyContractTestMap(root: string) {
  const mapFile = join(root, MAP)
  const problems: string[] = []
  if (!existsSync(mapFile)) return { rows: 0, problems: [`缺少 ${MAP}`] }
  const text = readFileSync(mapFile, 'utf8')
  const ledger = sectionOf(text, '条款账')
  if (ledger === null) return { rows: 0, problems: [`${MAP}: 缺少 ## 条款账`] }

  const contractAnchors = new Map<string, Set<string>>()
  for (const contract of CONTRACTS) {
    const file = join(root, contract)
    if (!existsSync(file)) {
      problems.push(`${MAP}: 合同文件不存在：${contract}`)
      continue
    }
    contractAnchors.set(contract, anchorsOf(readFileSync(file, 'utf8')))
  }

  let scripts: Set<string> | null | undefined
  const loadScripts = () => {
    if (scripts !== undefined) return scripts
    const pkgFile = join(root, 'package.json')
    if (!existsSync(pkgFile)) {
      scripts = null
      return scripts
    }
    try {
      const parsed = JSON.parse(readFileSync(pkgFile, 'utf8'))
      const table = parsed !== null && typeof parsed === 'object' && parsed.scripts !== null && typeof parsed.scripts === 'object'
        ? parsed.scripts
        : {}
      scripts = new Set(Object.keys(table))
    } catch {
      scripts = null
    }
    return scripts
  }

function globToRegExp(pattern: string): RegExp {
  const normalized = pattern.replaceAll('\\', '/').replace(/^\.\//, '')
  let out = '^'
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i]
    if (ch === '*') {
      if (normalized[i + 1] === '*') {
        if (normalized[i + 2] === '/') {
          out += '(?:.*/)?'
          i += 2
        } else {
          out += '.*'
          i += 1
        }
      } else {
        out += '[^/]*'
      }
    } else if (ch === '?') {
      out += '[^/]'
    } else {
      out += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }
  }
  out += '$'
  return new RegExp(out)
}

function globMatchesAny(root: string, rawPattern: string): boolean {
  const matcher = globToRegExp(rawPattern)
  const prefix = rawPattern.replaceAll('\\', '/').replace(/^\.\//, '').split(/[*?]/)[0]
  const startDir = prefix.includes('/') ? join(root, prefix.slice(0, prefix.lastIndexOf('/'))) : root
  if (!existsSync(startDir)) return false
  const walk = (dir: string): boolean => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return false
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const full = join(dir, entry.name)
      const rel = relativePath(root, full)
      if (entry.isDirectory()) {
        if (walk(full)) return true
      } else if (entry.isFile() && matcher.test(rel)) {
        return true
      }
    }
    return false
  }
  return walk(startDir)
}

const checkCommands = (label: string, cell: string): string[] => {
    const commandProblems: string[] = []
    for (const commandLine of commandLinesOf(cell)) {
      const subcommands = commandLine.split(/\s*(?:&&|\|\||;|\|)\s*/).map((part: string) => part.trim())
      if (subcommands.some((part: string) => part === '')) {
        commandProblems.push(`${MAP}: ${label} 的复跑命令存在空子命令段：${commandLine}`)
        continue
      }
      for (const command of subcommands) {
        const rawTokens = command.split(/\s+/)
        let envIdx = 0
        while (envIdx < rawTokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(rawTokens[envIdx])) envIdx += 1
        const tokens = rawTokens.slice(envIdx)
        if (tokens.length === 0) continue
        if (tokens[0] === 'node' && tokens[1] === '--test') {
          for (const raw of tokens.slice(2)) {
            if (raw.startsWith('-')) continue
            const target = raw.replace(/^['"]|['"]$/g, '')
            if (target === '' || target.includes('=')) continue
            if (target.includes('*') || target.includes('?')) {
              if (!globMatchesAny(root, target)) {
                commandProblems.push(`${MAP}: ${label} 的复跑命令 node --test glob 未匹配到任何文件：${target}`)
              }
              continue
            }
            if (!existsSync(join(root, target))) {
              commandProblems.push(`${MAP}: ${label} 的复跑命令 node --test 目标不存在：${target}`)
            }
          }
          continue
        }
        if (tokens[0] === 'pnpm') {
          let index = 1
          while (index < tokens.length && tokens[index].startsWith('-')) index += 1
          if (tokens[index] === 'run') index += 1
          const name = tokens[index]
          if (name === undefined) continue
          if (name === 'exec') {
            const execTarget = tokens[index + 1] === '--' ? tokens[index + 2] : tokens[index + 1]
            if (execTarget === undefined) {
              commandProblems.push(`${MAP}: ${label} 的复跑命令 pnpm exec 缺少可执行目标：${command}`)
            } else if (execTarget.startsWith('.') || execTarget.includes('/')) {
              if (!existsSync(join(root, execTarget))) {
                commandProblems.push(`${MAP}: ${label} 的复跑命令 pnpm exec 目标不存在：${execTarget}`)
              }
            } else if (!existsSync(join(root, 'node_modules', '.bin', execTarget))) {
              commandProblems.push(`${MAP}: ${label} 的复跑命令 pnpm exec 找不到可执行文件：${execTarget}`)
            }
            continue
          }
          if (name === 'dlx') {
            commandProblems.push(`${MAP}: ${label} 的复跑命令不得使用未验证的 pnpm dlx：${command}`)
            continue
          }
          const available = loadScripts()
          if (available === null) commandProblems.push(`${MAP}: ${label} 的复跑命令无法核对：缺少 package.json scripts（${command}）`)
          else if (!available.has(name)) commandProblems.push(`${MAP}: ${label} 的复跑命令引用了不存在的 pnpm script：${name}`)
          continue
        }
        if (tokens[0] === 'npm' && tokens[1] === 'run') {
          const name = tokens[2]
          if (name === undefined) continue
          const available = loadScripts()
          if (available === null) commandProblems.push(`${MAP}: ${label} 的复跑命令无法核对：缺少 package.json scripts（${command}）`)
          else if (!available.has(name)) commandProblems.push(`${MAP}: ${label} 的复跑命令引用了不存在的 npm script：${name}`)
          continue
        }
        if (tokens[0] === 'npx') {
          let index = 1
          while (index < tokens.length && tokens[index].startsWith('-')) index += 1
          const name = tokens[index]
          if (name === undefined) continue
          if (!existsSync(join(root, 'node_modules', '.bin', name))) {
            commandProblems.push(`${MAP}: ${label} 的复跑命令 npx 找不到可执行文件：${name}`)
          }
        }
      }
    }
    return commandProblems
  }

  const ids = new Set<string>()
  const covered = new Set<string>()
  let rows = 0
  for (const line of ledger.split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const cells = cellsOf(line)
    if (cells[0] === '条款' || /^[-:]+$/.test(cells[0])) continue
    const id = cells[0]
    if (cells.length < 5 || !CLAUSE_ID.test(id)) {
      problems.push(`${MAP}: 条款账有无法解析的行（需要 5 列和 [A-Z]{2}-NN 条款 ID）：${line.slice(0, 80)}`)
      continue
    }
    rows += 1
    if (ids.has(id)) problems.push(`${MAP}: 条款 ID 重复：${id}`)
    ids.add(id)
    if (cells[2].trim() === '') problems.push(`${MAP}: ${id} 的「必须成立的行为」不能为空`)

    const anchorLinks = linksOf(cells[1])
    const contractLinks = anchorLinks.filter((link) => {
      const target = resolveLink(mapFile, link)
      return target !== null && CONTRACTS.includes(relativePath(root, target))
    })
    if (contractLinks.length === 0) {
      problems.push(`${MAP}: ${id} 的合同 anchor 必须链接到四份合同之一：${cells[1]}`)
    } else {
      for (const link of contractLinks) {
        const target = resolveLink(mapFile, link)
        if (target === null) continue
        const contract = relativePath(root, target)
        covered.add(contract)
        if (link.fragment === '') {
          problems.push(`${MAP}: ${id} 的合同 anchor 需要 # 标题锚点：${link.destination}`)
          continue
        }
        let fragment = link.fragment
        try {
          fragment = decodeURIComponent(fragment)
        } catch {
          // A malformed escape is still compared literally below.
        }
        const anchors = contractAnchors.get(contract)
        if (anchors !== undefined && !anchors.has(slugify(fragment))) {
          problems.push(`${MAP}: ${id} 的合同 anchor 在 ${contract} 找不到标题：${link.destination}`)
        }
      }
    }

    const evidenceLinks = linksOf(cells[3]).filter((link) => {
      const target = resolveLink(mapFile, link)
      if (target === null) return false
      const rel = relativePath(root, target)
      return /^tests\/.*\.test\.ts$/.test(rel) || /^probes\/.+\.ts$/.test(rel) || /^checks\/.+\.ts$/.test(rel)
    })
    const hasCommand = commandLinesOf(cells[3]).length > 0
    const uncoveredReason = (cells[4] ?? '').trim()
    const uncovered = cells[3].includes('未覆盖') && uncoveredReason !== '' && !/^[\s\-—–_.,:;!?/\\|]+$/.test(uncoveredReason)
    if (evidenceLinks.length === 0 && !hasCommand && !uncovered) {
      problems.push(`${MAP}: ${id} 需要 tests/probes/checks 断言链接、复跑命令，或「未覆盖 + 原因」`)
    }
    problems.push(...checkCommands(id, cells[3]))
    for (const link of [...anchorLinks, ...linksOf(cells[3])]) {
      const target = resolveLink(mapFile, link)
      if (target !== null && !existsSync(target)) {
        problems.push(`${MAP}: ${id} 的追踪目标不存在：${relativePath(root, target)}`)
      } else if (target !== null && !isFile(target)) {
        problems.push(`${MAP}: ${id} 的追踪目标不是文件：${relativePath(root, target)}`)
      }
    }
  }

  if (rows < 12) problems.push(`${MAP}: 只有 ${rows} 条条款行，至少需要 12 条`)
  for (const contract of CONTRACTS) {
    if (!covered.has(contract)) problems.push(`${MAP}: 没有覆盖 ${contract}`)
  }

  const boundary = sectionOf(text, '边界输入台账')
  if (boundary === null) {
    problems.push(`${MAP}: 缺少 ## 边界输入台账`)
  } else {
    const boundaryRows = boundary.split('\n')
      .filter((line) => line.trim().startsWith('|'))
      .map(cellsOf)
      .filter((cells) => cells.length >= 4 && cells[0] !== '边界类' && !/^[-:]+$/.test(cells[0]))
    if (boundaryRows.length < 6) problems.push(`${MAP}: 边界输入台账只有 ${boundaryRows.length} 行，至少需要 6 行`)
    for (const cells of boundaryRows) {
      if (cells[2].trim() === '') problems.push(`${MAP}: 边界台账「${cells[0]}」的「应有结果」不能为空`)
      const evidence = linksOf(cells[3]).filter((link) => {
        const target = resolveLink(mapFile, link)
        if (target === null) return false
        const rel = relativePath(root, target)
        return /^tests\/.*\.test\.ts$/.test(rel) || /^probes\/.+\.ts$/.test(rel) || /^checks\/.+\.ts$/.test(rel)
      })
      if (evidence.length === 0 && commandLinesOf(cells[3]).length === 0) {
        problems.push(`${MAP}: 边界台账「${cells[0]}」需要 tests/probes/checks 断言链接或复跑命令`)
      }
      problems.push(...checkCommands(`边界台账「${cells[0]}」`, cells[3]))
      for (const link of linksOf(cells[3])) {
        const target = resolveLink(mapFile, link)
        if (target === null) continue
        if (!existsSync(target)) problems.push(`${MAP}: 边界台账「${cells[0]}」的追踪目标不存在：${relativePath(root, target)}`)
        else if (!isFile(target)) problems.push(`${MAP}: 边界台账「${cells[0]}」的追踪目标不是文件：${relativePath(root, target)}`)
      }
    }
  }

  const fingerprintMatch = /```json\s+contract-map-fingerprints\s*\n([\s\S]*?)\n```/.exec(text)
  if (fingerprintMatch === null) {
    problems.push(`${MAP}: 缺少 json contract-map-fingerprints 合同指纹块`)
  } else {
    try {
      const recorded = JSON.parse(fingerprintMatch[1])
      for (const contract of CONTRACTS) {
        const file = join(root, contract)
        if (!existsSync(file)) continue
        const actual = sha256(readFileSync(file, 'utf8'))
        if (recorded[contract] !== actual) {
          problems.push(`${MAP}: 合同指纹不匹配：${contract} 已变更；同步条款账并更新合同指纹`)
        }
      }
    } catch (error) {
      problems.push(`${MAP}: 合同指纹不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return { rows, problems }
}

function printFingerprints() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
  const value: Record<string, string | null> = {}
  for (const contract of CONTRACTS) {
    const file = join(root, contract)
    value[contract] = existsSync(file) ? sha256(readFileSync(file, 'utf8')) : null
  }
  console.log(JSON.stringify(value, null, 2))
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--print-fingerprints')) printFingerprints()
  else {
    const result = verifyContractTestMap(resolve(dirname(fileURLToPath(import.meta.url)), '../..'))
    for (const problem of result.problems) console.error(`✗ ${problem}`)
    console.log(`contract-map: ${result.rows} clause row(s), ${result.problems.length} problem(s)`)
    if (result.problems.length > 0) process.exitCode = 1
  }
}
