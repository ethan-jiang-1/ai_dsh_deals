/**
 * Dev skills, AGENTS.md required routing, and repository-wide Markdown
 * inline/reference-style link integrity. AGENTS size is not capped and ROADMAP
 * prose is not parsed; those were removed as bureaucratic locks (A2-3).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { parseDocument } from 'yaml'
import { DEFAULT_SKIPPED_DIRS, walkRepoFiles } from '../lib/shared-fs.ts'
import { ARCHIVED_MOVED_PATHS, isAllowedArchivedLegacyPath, stripFencedCode } from '../lib/shared-markdown.ts'
import { CLIENT_CONTRACT_RULE_IDS } from './client-contracts.ts'
import { INVARIANT_RULE_IDS } from './code-invariants.ts'

const REQUIRED_AGENTS = [
  'docs/AGENTS.md',
  'docs/design/AGENTS.md',
  '_backlog/AGENTS.md',
  'notes/AGENTS.md',
  'packages/dsh-deals-butler/AGENTS.md',
  'packages/dsh-deals-butler/src/engine/AGENTS.md',
  'packages/dsh-deals-butler/src/client/AGENTS.md',
  'packages/dsh-deals-butler/src/host/AGENTS.md',
  'packages/dsh-deals-butler/src/tools/AGENTS.md',
  'packages/dsh-deals-butler/presets/AGENTS.md',
  'packages/dsh-deals-butler/presets/deals/skills/AGENTS.md',
  'checks/AGENTS.md',
  'tests/AGENTS.md',
  'probes/AGENTS.md',
  'tools/AGENTS.md',
  'deals-workspace/AGENTS.md',
  '.agents/skills/AGENTS.md',
] as const
const ROOT_AGENTS_LINKS = [
  'docs/AGENTS.md',
  '_backlog/AGENTS.md',
  'notes/AGENTS.md',
  'packages/dsh-deals-butler/AGENTS.md',
  'checks/AGENTS.md',
  'tests/AGENTS.md',
  'probes/AGENTS.md',
  'tools/AGENTS.md',
  'deals-workspace/AGENTS.md',
  '.agents/skills/AGENTS.md',
  'docs/operations/AUTHORIZATION.md',
  'CHARTER.md',
] as const

function readText(file: string): string | null {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

function isDir(file: string): boolean {
  try {
    return statSync(file).isDirectory()
  } catch {
    return false
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function checkDevSkills(root: string, fail: (msg: string) => void): void {
  const skillsDir = join(root, '.agents', 'skills')
  if (!isDir(skillsDir)) return
  for (const entry of readdirSync(skillsDir, { withFileTypes: true })) {
    if (entry.name === 'README.md' || entry.name === 'AGENTS.md' || entry.name.startsWith('.')) continue
    if (entry.isFile()) {
      if (entry.name.endsWith('.md')) fail(`.agents/skills/${entry.name}: 开发技能必须是目录 <name>/SKILL.md`)
      continue
    }
    if (!entry.isDirectory()) continue
    const name = entry.name
    const file = join(skillsDir, name, 'SKILL.md')
    const text = readText(file)
    if (text === null) {
      fail(`.agents/skills/${name}/ 缺少 SKILL.md`)
      continue
    }
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]
    if (!frontmatter) {
      fail(`.agents/skills/${name}/SKILL.md 缺少 frontmatter`)
      continue
    }
    const document = parseDocument(frontmatter, { schema: 'core' })
    if (document.errors.length > 0) {
      fail(`.agents/skills/${name}/SKILL.md frontmatter 不是合法 YAML：${document.errors[0].message}`)
      continue
    }
    const fields: unknown = document.toJS()
    if (!isRecord(fields)) {
      fail(`.agents/skills/${name}/SKILL.md frontmatter 必须是映射`)
      continue
    }
    if (fields.name !== name) fail(`.agents/skills/${name}/SKILL.md 的 name 必须等于目录名`)
    if (typeof fields.description !== 'string' || fields.description.trim().length < 20) fail(`.agents/skills/${name}/SKILL.md 缺少清晰 description`)
    if (Buffer.byteLength(text, 'utf8') > 8192) fail(`.agents/skills/${name}/SKILL.md 超过 8 KiB，应拆分或压缩`)
  }
}

function checkAgents(root: string, fail: (msg: string) => void): void {
  for (const file of REQUIRED_AGENTS) {
    if (!existsSync(join(root, file))) fail(`缺少目录级 AGENTS：${file}`)
  }
  const text = readText(join(root, 'AGENTS.md'))
  if (text === null) {
    fail('缺少根 AGENTS.md')
    return
  }
  for (const link of ROOT_AGENTS_LINKS) {
    if (!text.includes(link)) fail(`AGENTS.md 没有路由到 ${link}`)
  }
}

function checkLinks(root: string, fail: (msg: string) => void): void {
  const files = walkRepoFiles(root, root, {
    skippedDirs: DEFAULT_SKIPPED_DIRS,
    predicate: (file) => file.endsWith('.md'),
  })
  for (const file of files) {
    const text = stripFencedCode(readText(file) ?? '').replace(/`[^`\n]*`/g, '')
    const relSource = relative(root, file).replaceAll('\\', '/')
    const checkDestination = (destination: string): void => {
      if (destination.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(destination)) return
      const clean = destination.split(/[?#]/)[0]
      if (clean === '') return
      // _dist is generated, gitignored, and absent in a fresh checkout. A
      // historical link to its README is valid only after build:dist; do not
      // make `pnpm check` require generated output before it can run.
      if (clean.split('/').includes('_dist')) return
      const target = resolve(dirname(file), clean)
      const relTarget = relative(root, target).replaceAll('\\', '/')
      // Historical archived cards/retros may reference retired tests/repro/ files
      // or pre-reorg flat checks/probes/tools paths; archived history is immutable.
      if (isAllowedArchivedLegacyPath(relSource, relTarget)) return
      if (!existsSync(target)) fail(`${relative(root, file)}: 本地链接不存在：${clean}`)
    }
    const pattern = /!?\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g
    let match: RegExpExecArray | null
    while ((match = pattern.exec(text)) !== null) {
      let destination = match[1]
      if (destination.startsWith('<') && destination.endsWith('>')) destination = destination.slice(1, -1)
      checkDestination(destination)
    }
    // Standard Markdown reference-style links use a definition line:
    //   [label]: ./destination.md "optional title"
    const definition = /^ {0,3}\[([^\]]+)\]:[ \t]*(?:<([^>\n]+)>|([^\s]+))(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*$/gm
    while ((match = definition.exec(text)) !== null) {
      checkDestination(match[2] ?? match[3])
    }
  }
}

function checkPackagesReadmeParity(root: string, fail: (msg: string) => void): void {
  const readme = readText(join(root, 'README.md'))
  const pkgsDir = join(root, 'packages')
  if (readme === null || !isDir(pkgsDir)) return
  for (const entry of readdirSync(pkgsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    if (!readme.includes(`packages/${entry.name}`)) {
      fail(`README.md 未提及工作区包 packages/${entry.name}`)
    }
  }
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const MOVED_PATH_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [...ARCHIVED_MOVED_PATHS].map((path) => [
  path,
  new RegExp(`(?<![A-Za-z0-9_./-])${escapeRegExp(path)}(?![A-Za-z0-9_./-])`),
])

function checkRuleEnforcerMapSync(root: string, fail: (msg: string) => void): void {
  const mapRel = 'docs/verification/RULE-ENFORCER-MAP.md'
  const mapText = readText(join(root, mapRel))
  if (mapText === null) return
  for (const ruleId of INVARIANT_RULE_IDS) {
    if (!mapText.includes(ruleId)) {
      fail(`${mapRel} 缺少 code-invariants 规则：${ruleId}`)
    }
  }
  for (const ruleId of CLIENT_CONTRACT_RULE_IDS) {
    if (!mapText.includes(ruleId)) {
      fail(`${mapRel} 缺少 client-contracts 规则：${ruleId}`)
    }
  }
  const classesRaw = readText(join(root, 'checks/rules/mistake-classes.json'))
  if (classesRaw === null) return
  try {
    const parsed = JSON.parse(classesRaw) as { effectiveFrom?: unknown }
    if (typeof parsed.effectiveFrom === 'string' && parsed.effectiveFrom.trim() !== '') {
      const expected = parsed.effectiveFrom.trim()
      const hit = /effectiveFrom:\s*(\d{4}-\d{2}-\d{2})/.exec(mapText)
      if (!hit || hit[1] !== expected) {
        fail(`${mapRel} 的 effectiveFrom（${hit ? hit[1] : '缺失'}）与 checks/rules/mistake-classes.json（${expected}）不一致`)
      }
    }
  } catch (error) {
    fail(`checks/rules/mistake-classes.json 解析失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

function checkActiveMovedPaths(root: string, fail: (msg: string) => void): void {
  const scanDirs = [join(root, 'notes', 'implemented'), join(root, 'docs')]
  for (const dir of scanDirs) {
    if (!isDir(dir)) continue
    const files = walkRepoFiles(root, dir, {
      skippedDirs: DEFAULT_SKIPPED_DIRS,
      predicate: (file) => file.endsWith('.md'),
    })
    for (const file of files) {
      const rel = relative(root, file).replaceAll('\\', '/')
      if (rel === 'docs/verification/VERIFICATION.md') continue
      const prose = stripFencedCode(readText(file) ?? '')
      for (const [movedPath, pattern] of MOVED_PATH_PATTERNS) {
        if (pattern.test(prose)) {
          fail(`${rel}: 引用了已搬迁的旧扁平路径 ${movedPath}（请更新为现行路径）`)
        }
      }
    }
  }
}

export function verifyDocsAndLinks(root: string): string[] {
  const problems: string[] = []
  const fail = (msg: string): void => { problems.push(msg) }
  checkDevSkills(root, fail)
  checkAgents(root, fail)
  checkPackagesReadmeParity(root, fail)
  checkRuleEnforcerMapSync(root, fail)
  checkActiveMovedPaths(root, fail)
  checkLinks(root, fail)
  return problems
}
