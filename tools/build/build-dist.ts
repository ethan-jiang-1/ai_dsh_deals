#!/usr/bin/env node
/**
 * Stage the publishable DSH bundle under _dist/.
 *
 * It copies the files declared in the bundle package.json `files` field, packs
 * the staged bundle into an npm-style .tgz, writes SHA256SUMS, and generates
 * _dist/README.md from tools/build/dist-readme.template. This is a local staging
 * step; it never publishes to npm or a registry.
 */
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

interface RegistryEntry {
  readonly dir?: unknown
}

interface ArchetypeRegistry {
  readonly entries?: unknown
}

const ARCHETYPE_TOP_LEVEL_FILES = [
  'archetypes/MAP.md',
  'archetypes/registry.json',
  'archetypes/stages.json',
  'archetypes/_shared/schemas/blueprint.schema.json',
  'archetypes/_shared/schemas/override.schema.json',
  'archetypes/_shared/schemas/workflow.schema.json',
  'archetypes/_shared/schemas/workflow-override.schema.json',
  'archetypes/_shared/roles/INDEX.md',
  'archetypes/_shared/roles/host-economics-gate.md',
  'archetypes/_shared/roles/evidence-collector.md',
  'archetypes/_shared/roles/unknowns-triager.md',
] as const

const ARCHETYPE_ENTRY_FILES = [
  'blueprint.json',
  'economics.json',
  'experience.json',
  'workflows.json',
  'SKILL.md',
] as const

function collectRelativeRegularFiles(baseDir: string, relRoot: string, out: Set<string>): void {
  const absDir = join(baseDir, relRoot)
  if (!existsSync(absDir)) return
  const stDir = lstatSync(absDir)
  if (stDir.isSymbolicLink() || !stDir.isDirectory()) return
  for (const entry of readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === '.DS_Store' || entry.name === 'node_modules' || entry.name === '.git') continue
    const childRel = `${relRoot}/${entry.name}`
    const childAbs = join(baseDir, childRel)
    const st = lstatSync(childAbs)
    if (st.isSymbolicLink()) continue
    if (st.isDirectory()) collectRelativeRegularFiles(baseDir, childRel, out)
    else if (st.isFile()) out.add(`archetypes/${childRel}`)
  }
}

/**
 * Derive the required packaged files under `archetypes/` directly from
 * `registry.json` plus dynamic discovery of Locality-First `workflows/` and
 * `_shared/{roles,workflows}/` directories so build-dist and dist-smoke share
 * a single source of truth without hardcoding per-workflow paths.
 */
export function listRequiredArchetypeDistFiles(sourceArchetypesDir: string): string[] {
  const registryPath = join(sourceArchetypesDir, 'registry.json')
  if (!existsSync(registryPath)) {
    throw new Error(`缺少 archetypes/registry.json：${registryPath}`)
  }
  const parsed: unknown = JSON.parse(readFileSync(registryPath, 'utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`archetypes/registry.json 顶层必须是对象：${registryPath}`)
  }
  const entries = (parsed as ArchetypeRegistry).entries
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error(`archetypes/registry.json 缺少非空 entries 数组：${registryPath}`)
  }
  const required = new Set<string>(ARCHETYPE_TOP_LEVEL_FILES)
  collectRelativeRegularFiles(sourceArchetypesDir, '_shared/roles', required)
  collectRelativeRegularFiles(sourceArchetypesDir, '_shared/workflows', required)
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('archetypes/registry.json 含非法 entry')
    }
    const dir = (raw as RegistryEntry).dir
    if (typeof dir !== 'string' || dir.trim() === '' || dir.includes('/') || dir.includes('\\') || dir === '..') {
      throw new Error(`archetypes/registry.json 含非法 dir 字段：${String(dir)}`)
    }
    for (const file of ARCHETYPE_ENTRY_FILES) {
      required.add(`archetypes/${dir}/${file}`)
    }
    collectRelativeRegularFiles(sourceArchetypesDir, `${dir}/workflows`, required)
  }
  return [...required].sort()
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const source = join(repoRoot, 'packages', 'dsh-deals-butler')
const dist = join(repoRoot, '_dist')
const target = join(dist, 'dsh-deals-butler')
const templateFile = join(repoRoot, 'tools', 'build', 'dist-readme.template')
function fail(message: string): never {
  throw new Error(message)
}

function walk(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.DS_Store' || entry.name === '.git') continue
    const child = join(dir, entry.name)
    const st = lstatSync(child)
    if (st.isSymbolicLink()) fail(`拒绝打包符号链接：${relative(repoRoot, child)}`)
    if (st.isDirectory()) walk(child, found)
    else if (st.isFile()) found.push(child)
    else fail(`不支持的非常规文件类型：${relative(repoRoot, child)}`)
  }
  return found
}

function countMarkdown(dir: string, skip: ReadonlySet<string>): number {
  if (!existsSync(dir)) return 0
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && !skip.has(entry.name))
    .length
}

function countNotes(): number {
  return walk(join(repoRoot, 'notes'), [])
    .filter((file) => file.endsWith('.md'))
    .filter((file) => !['AGENTS.md', 'README.md'].includes(basename(file)))
    .length
}

function countIssues() {
  const skip = new Set(['README.md'])
  return {
    active: countMarkdown(join(repoRoot, '_backlog', 'issues'), skip),
    archived: countMarkdown(join(repoRoot, '_backlog', '_archived', 'settled_issues'), skip),
  }
}

function assertContainedRelative(baseDir: string, rawEntry: string, label: string): string {
  const trimmed = String(rawEntry ?? '').trim()
  if (trimmed === '' || trimmed.startsWith('/') || trimmed.startsWith('\\') || /^[A-Za-z]:/.test(trimmed)) {
    fail(`${label} 路径必须为包内相对路径：${rawEntry}`)
  }
  const base = resolve(baseDir)
  const resolved = resolve(base, rawEntry)
  if (resolved === base || !resolved.startsWith(`${base}${sep}`)) {
    fail(`${label} 路径越界（拒绝访问包目录外）：${rawEntry}`)
  }
  return resolved
}

function copyPackage() {
  if (!existsSync(source)) fail('缺少 packages/dsh-deals-butler')
  if (!existsSync(join(source, 'lib', 'host', 'index.js'))) fail('缺少 lib 构建产物；先运行 pnpm build')
  const manifest = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'))
  const entries = Array.isArray(manifest.files) ? manifest.files : []
  if (entries.length === 0) fail('package.json 的 files 为空，无法确定发布内容')
  const excluded = entries
    .filter((entry: unknown): entry is string => typeof entry === 'string' && entry.startsWith('!'))
    .map((entry: string) => {
      const rel = entry.slice(1)
      assertContainedRelative(source, rel, 'package.json files 排除项')
      assertContainedRelative(target, rel, 'package.json files 排除项')
      return rel
    })
  const excludedSet = new Set(excluded.map((entry: string) => entry.split('/').join(sep)))
  mkdirSync(target, { recursive: true })
  const manifestPath = join(source, 'package.json')
  if (lstatSync(manifestPath).isSymbolicLink()) fail('拒绝打包符号链接：package.json')
  copyFileSync(manifestPath, join(target, 'package.json'))
  for (const entry of entries) {
    if (typeof entry !== 'string') fail(`package.json files 条目必须是字符串：${String(entry)}`)
    if (entry.startsWith('!')) continue
    if (entry === 'locale/*.json') {
      const localeDir = join(source, 'locale')
      if (lstatSync(localeDir).isSymbolicLink()) fail('拒绝打包符号链接：locale')
      mkdirSync(join(target, 'locale'), { recursive: true })
      for (const name of readdirSync(localeDir)) {
        if (!name.endsWith('.json')) continue
        const fromLocale = join(localeDir, name)
        const stLocale = lstatSync(fromLocale)
        if (stLocale.isSymbolicLink()) fail(`拒绝打包符号链接：locale/${name}`)
        if (!stLocale.isFile()) fail(`locale 条目不是常规文件：locale/${name}`)
        copyFileSync(fromLocale, join(target, 'locale', name))
      }
      continue
    }
    if (entry.includes('*')) fail(`build-dist 不支持 files 模式：${entry}`)
    const from = assertContainedRelative(source, entry, 'package.json files')
    if (!existsSync(from)) fail(`package.json files 指向不存在：${entry}`)
    const fromStat = lstatSync(from)
    if (fromStat.isSymbolicLink()) fail(`拒绝打包符号链接：${entry}`)
    const to = assertContainedRelative(target, entry, 'package.json files')
    if (fromStat.isDirectory()) {
      cpSync(from, to, {
        recursive: true,
        filter: (candidate) => {
          const rel = relative(source, candidate)
          const parts = rel.split(sep)
          if (parts.includes('node_modules') || parts.includes('.DS_Store') || parts.includes('.git')) return false
          if (excludedSet.has(rel)) return false
          if (lstatSync(candidate).isSymbolicLink()) fail(`拒绝打包符号链接：${rel}`)
          return true
        },
      })
    } else if (fromStat.isFile()) {
      mkdirSync(dirname(to), { recursive: true })
      copyFileSync(from, to)
    } else {
      fail(`不支持的非常规文件类型：${entry}`)
    }
  }
  for (const entry of excluded) {
    const to = assertContainedRelative(target, entry, 'package.json files 排除项')
    if (existsSync(to)) rmSync(to, { recursive: true, force: true })
  }
  return manifest
}

interface PackageManifest {
  readonly name?: unknown
  readonly version?: unknown
  readonly files?: unknown
}

function createTarball(manifest: PackageManifest) {
  if (typeof manifest.name !== 'string' || typeof manifest.version !== 'string') {
    fail('package.json 缺少 name/version，无法命名 TGZ')
  }
  const shortName = manifest.name.replace(/^@[^/]+\//, '')
  const name = `${shortName}-${manifest.version}.tgz`
  const path = join(dist, name)
  const stageRoot = mkdtempSync(join(tmpdir(), 'deals-dist-tar-'))
  try {
    cpSync(target, join(stageRoot, 'package'), { recursive: true })
    const result = spawnSync('tar', ['-czf', path, '-C', stageRoot, 'package'], { encoding: 'utf8' })
    if (result.error) fail(`无法启动 tar：${result.error.message}`)
    if (result.status !== 0) fail(`tar 失败（exit ${result.status}）：${(result.stderr || '').trim()}`)
  } finally {
    rmSync(stageRoot, { recursive: true, force: true })
  }
  return { name, path }
}

function writeChecksums(tgz: { readonly name: string; readonly path: string }, stagedFiles: readonly string[]) {
  const files = [...stagedFiles, tgz.path].sort()
  const lines = files.map((file) => {
    const relativePath = relative(dist, file).split(sep).join('/')
    const digest = createHash('sha256').update(readFileSync(file)).digest('hex')
    return `${digest}  ${relativePath}`
  })
  writeFileSync(join(dist, 'SHA256SUMS'), `${lines.join('\n')}\n`)
  return lines.length
}

function writeReadme(manifest: PackageManifest, tgz: { readonly name: string; readonly path: string }) {
  if (!existsSync(templateFile)) fail('缺少 tools/build/dist-readme.template')
  const issues = countIssues()
  const replacements = {
    __BUILD_DATE__: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
    __VERSION__: typeof manifest.version === 'string' ? manifest.version : 'unknown',
    __TGZ_NAME__: tgz.name,
    __NOTES_COUNT__: String(countNotes()),
    __ISSUES_TOTAL__: String(issues.active + issues.archived),
    __ISSUES_ACTIVE__: String(issues.active),
    __ISSUES_ARCHIVED__: String(issues.archived),
    __BUGS_COUNT__: String(countMarkdown(join(repoRoot, '_backlog', 'bugs'), new Set(['README.md']))),
    __METHODS_COUNT__: String(countMarkdown(join(repoRoot, '_backlog', 'methods'), new Set(['README.md']))),
  }
  let text = readFileSync(templateFile, 'utf8')
  for (const [key, value] of Object.entries(replacements)) text = text.replaceAll(key, value)
  if (/__[A-Z_]+__/.test(text)) fail('README 模板还有未替换的占位符')
  writeFileSync(join(dist, 'README.md'), text)
}

function verifyTarball(tgzPath: string): void {
  if (!existsSync(tgzPath) || lstatSync(tgzPath).size <= 0) {
    fail(`生成的 TGZ 不存在或为空：${tgzPath}`)
  }
  const listing = spawnSync('tar', ['-tzf', tgzPath], { encoding: 'utf8' })
  if (listing.error) fail(`无法校验 TGZ 内容：${listing.error.message}`)
  if (listing.status !== 0) fail(`tar -tzf 失败（exit ${listing.status}）：${(listing.stderr || '').trim()}`)
  const entries = (listing.stdout || '').split('\n').map((s) => s.trim()).filter(Boolean)
  if (entries.length === 0) fail('TGZ 条目为空')
  const normalized = new Set(entries.map((e) => e.replace(/^\.\//, '')))
  for (const required of ['package/package.json', 'package/lib/host/index.js', 'package/lib/client/index.js', 'package/lib/tools/index.js']) {
    if (!normalized.has(required)) fail(`TGZ 缺少必需运行时文件：${required}`)
  }
  const archDir = join(source, 'archetypes')
  if (existsSync(join(archDir, 'registry.json'))) {
    for (const rel of listRequiredArchetypeDistFiles(archDir)) {
      const expected = `package/${rel}`
      if (!normalized.has(expected)) fail(`TGZ 缺少必需 archetypes 文件：${expected}`)
    }
  }
  const leakedAgentDocs = entries.filter((e) => /(^|\/)AGENTS\.md$/i.test(e))
  if (leakedAgentDocs.length > 0) {
    fail(`TGZ 禁止包含内部 AGENTS.md 文档：${leakedAgentDocs.join(', ')}`)
  }
}

function main() {
  if (resolve(dist) !== join(repoRoot, '_dist')) fail('拒绝写入非 _dist 目录')
  if (!dist.startsWith(`${repoRoot}${sep}`)) fail('拒绝写入仓库外目录')
  const build = spawnSync(process.execPath, [join(repoRoot, 'tools', 'build', 'build-plugin.ts')], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: 'pipe',
  })
  if (build.status !== 0) {
    fail(`重新构建 lib 失败：${build.stderr || build.stdout || `exit ${build.status}`}`)
  }
  rmSync(dist, { recursive: true, force: true })
  mkdirSync(dist, { recursive: true })
  const manifest = copyPackage()
  const stagedFiles = walk(target)
  if (stagedFiles.length === 0) fail('staged 包目录为空，拒绝打包')
  const tgz = createTarball(manifest)
  verifyTarball(tgz.path)
  const count = writeChecksums(tgz, stagedFiles)
  if (count !== stagedFiles.length + 1) fail(`SHA256SUMS 条目数不一致：${count} !== ${stagedFiles.length + 1}`)
  const sums = readFileSync(join(dist, 'SHA256SUMS'), 'utf8').trim().split('\n').filter(Boolean)
  for (const line of sums) {
    const match = /^([0-9a-f]{64})  (.+)$/.exec(line)
    if (!match) fail(`SHA256SUMS 格式非法：${line}`)
    const itemPath = assertContainedRelative(dist, match[2], 'SHA256SUMS')
    if (!existsSync(itemPath) || lstatSync(itemPath).isSymbolicLink()) {
      fail(`SHA256SUMS 目标不存在或为符号链接：${match[2]}`)
    }
    const actualDigest = createHash('sha256').update(readFileSync(itemPath)).digest('hex')
    if (actualDigest !== match[1]) {
      fail(`SHA256SUMS 摘要不匹配：${match[2]} (expected ${match[1]}, got ${actualDigest})`)
    }
  }
  writeReadme(manifest, tgz)
  console.log(`build-dist: ok — staged ${count} files under _dist (dsh-deals-butler/, ${tgz.name}, README.md, SHA256SUMS)`)
}

function isInvokedAsScript(): boolean {
  if (!process.argv[1]) return false
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  }
}

if (isInvokedAsScript()) {
  try {
    main()
  } catch (error) {
    console.error(`build-dist: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
