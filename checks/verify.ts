#!/usr/bin/env node
/**
 * Repository checks that do not need a running DSH profile: bundle manifest and
 * exports, skills/locales/icon, client syntax, module boundaries, local
 * Markdown links, and backlog structure. Semantics and engine behavior are
 * covered by `pnpm test`; installation is verified separately after install.
 */
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseDocument } from 'yaml'
import { verifyAgentNotes } from './agent-notes.ts'
import { verifyBacklog } from './backlog.ts'
import { verifyCodeInvariants } from './code-invariants.ts'
import { verifyContractTestMap } from './contract-map.ts'
import { verifyTrackedHygiene } from './hygiene.ts'
import { verifyL4Evidence } from './l4-evidence.ts'
import { verifyPrivateHostPaths } from './private-paths.ts'
import { moduleSpecifiers } from './module-specifiers.ts'
import { DEFAULT_SKIPPED_DIRS, walkRepoFiles } from './shared-fs.ts'
import { stripFencedCode } from './shared-markdown.ts'
import { verifyTestArchitecture } from './test-architecture.ts'
import { verifyCurrentVerification } from './verification-current.ts'
import type { DealAnalyzeInput } from '../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'

const EXPECTED_ARCHETYPE_SLUGS = [
  '01-fixed-delivery',
  '02-trade-epc',
  '03-recurring-saas',
  '04-time-material',
  '05-milestone-mfg',
  '06a-composite',
  '06b-general-fallback',
] as const

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BUNDLE = join(ROOT, 'packages', 'dsh-deals-butler')
const problems: string[] = []
const YAML_JS_TAG = { tag: 'tag:yaml.org,2002:js', resolve: (value: any) => value }
const AGENTS_MAX_LINES = 70
const AGENTS_MAX_BYTES = 8 * 1024
const AGENTS_SUBDIR_MAX_LINES = 80
const AGENTS_SUBDIR_MAX_BYTES = 8 * 1024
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
]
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
]

function fail(message: any) {
  problems.push(message)
}

function read(file: any) {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

function isDir(file: any) {
  try {
    return statSync(file).isDirectory()
  } catch {
    return false
  }
}

function jsonFile(file: any) {
  const raw = read(file)
  if (raw === null) {
    fail(`缺少文件：${relative(ROOT, file)}`)
    return null
  }
  try {
    return JSON.parse(raw)
  } catch (error) {
    fail(`${relative(ROOT, file)} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

function parseYamlPatch(relativeFile: any) {
  const text = read(join(ROOT, relativeFile))
  if (text === null) {
    fail(`缺少 YAML patch：${relativeFile}`)
    return null
  }
  const document = parseDocument(text, { schema: 'core', customTags: [YAML_JS_TAG] })
  if (document.errors.length > 0) {
    const error = document.errors[0]
    const position = error.linePos?.[0] ? `（${error.linePos[0].line}:${error.linePos[0].col}）` : ''
    fail(`${relativeFile} YAML 解析失败${position}：${error.message}`)
    return null
  }
  if (document.warnings.length > 0) {
    fail(`${relativeFile} YAML 警告：${document.warnings[0].message}`)
    return null
  }
  let value
  try {
    value = document.toJS()
  } catch (error) {
    fail(`${relativeFile} YAML 转值失败：${error instanceof Error ? error.message : String(error)}`)
    return null
  }
  if (!Array.isArray(value)) {
    fail(`${relativeFile} 顶层必须是 YAML 数组`)
    return null
  }
  return value
}

function insertedEntry(patch: any, id: any) {
  for (const row of patch ?? []) {
    if (row === null || typeof row !== 'object' || !Array.isArray(row.insert)) continue
    const found = row.insert.find((entry: any) => entry?.id === id)
    if (found !== undefined) return found
  }
  return null
}

function presetPlugin(config: any, id: any) {
  return Array.isArray(config?.plugins) ? config.plugins.find((plugin: any) => plugin?.id === id) : undefined
}

function validateBundlePatches(manifest: any) {
  const patchValue = manifest.dsh?.bundle?.patch
  const patchList = Array.isArray(patchValue) ? patchValue : typeof patchValue === 'string' ? [patchValue] : []
  const normalized = patchList.map((entry) => String(entry).replace(/^\.\//, ''))
  if (!normalized.includes('cordis.patch.yml')) fail('bundle patch 缺少 cordis.patch.yml')
  if (!normalized.includes('presets/deals.patch.yml')) fail('bundle patch 缺少 presets/deals.patch.yml')

  const parsed = new Map()
  for (const entry of normalized) {
    const value = parseYamlPatch(`packages/dsh-deals-butler/${entry}`)
    if (value !== null) parsed.set(entry, value)
  }

  const hostPatch = parsed.get('cordis.patch.yml')
  if (hostPatch !== undefined) {
    const hostRow = insertedEntry(hostPatch, 'deals-butler')
    if (hostRow === null) fail('cordis.patch.yml 缺少插入行 deals-butler')
    else {
      if (hostRow.name !== '@local/dsh-deals-butler') fail('cordis.patch.yml 的 deals-butler 行必须指向 @local/dsh-deals-butler')
      if (hostRow.config === null || typeof hostRow.config !== 'object' || Array.isArray(hostRow.config)) {
        fail('cordis.patch.yml 的 deals-butler 行 config 必须是对象')
      }
    }
  }

  const presetPatch = parsed.get('presets/deals.patch.yml')
  if (presetPatch === undefined) return
  const preset = insertedEntry(presetPatch, 'preset-deals')
  if (preset === null) {
    fail('presets/deals.patch.yml 缺少插入行 preset-deals')
    return
  }
  if (preset.name !== '@deepseek-ai/dsh-agent-preset') fail('preset-deals 行必须使用 @deepseek-ai/dsh-agent-preset')
  const config = preset.config
  if (config === null || typeof config !== 'object') {
    fail('preset-deals 缺少 config 对象')
    return
  }
  if (config.id !== 'deals') fail('preset-deals.config.id 必须是 deals')
  if (config.name !== '生意管家') fail('preset-deals.config.name 必须是 生意管家')
  if (typeof config.description !== 'string' || config.description.trim() === '') fail('preset-deals.config.description 不能为空')
  if (!Number.isInteger(config.order)) fail('preset-deals.config.order 必须是整数')
  if (!Array.isArray(config.plugins)) {
    fail('preset-deals.config.plugins 必须是数组')
    return
  }
  const plugins = config.plugins
  const ids = plugins.map((plugin: any) => plugin?.id)
  if (new Set(ids).size !== ids.length) fail('preset-deals.config.plugins 存在重复的插件 id')
  for (const required of ['persona', 'time-context', 'tool-fs', 'tool-fs-search', 'skill-filesystem', 'tool-skill', 'tool-schedule', 'tool-ask-user', 'deals-tools', 'compaction']) {
    if (presetPlugin(config, required) === undefined) fail(`preset-deals 缺少子插件 ${required}`)
  }
  const persona = presetPlugin(config, 'persona')
  if (persona !== undefined && (typeof persona.config?.prefix !== 'string' || persona.config.prefix.trim() === '')) {
    fail('preset-deals 的 persona 缺少 prefix')
  }
  const toolFs = presetPlugin(config, 'tool-fs')
  if (toolFs !== undefined) {
    if (toolFs.name !== '@deepseek-ai/dsh-tool-fs') fail('preset-deals 的 tool-fs 名称不正确')
    const toolConfig = toolFs.config ?? {}
    if (toolConfig.read !== true || toolConfig.readImage !== false || toolConfig.write !== false || toolConfig.edit !== false || toolConfig.applyPatch !== false) {
      fail('preset-deals 的 tool-fs 必须保持只读配置（read true；readImage/write/edit/applyPatch false）')
    }
  }
  const skillFilesystem = presetPlugin(config, 'skill-filesystem')
  if (skillFilesystem !== undefined) {
    if (skillFilesystem.name !== '@deepseek-ai/dsh-skill-filesystem') fail('preset-deals 的 skill-filesystem 名称不正确')
    const skillConfig = skillFilesystem.config ?? {}
    if (skillConfig.includeDefaultRoots !== false) fail('preset-deals 的 skill-filesystem 必须 includeDefaultRoots: false')
    const dirs = skillConfig.customSkillDirs
    if (!Array.isArray(dirs) || dirs.length !== 1 || typeof dirs[0] !== 'string'
      || !dirs[0].includes('@local/dsh-deals-butler/package.json')
      || !dirs[0].includes('presets/deals/skills')) {
      fail('preset-deals 的 skill-filesystem 必须只指向已安装包内的 presets/deals/skills')
    }
  }
  const dealsTools = presetPlugin(config, 'deals-tools')
  if (dealsTools !== undefined && dealsTools.name !== '@local/dsh-deals-butler/tools') {
    fail('preset-deals 的 deals-tools 必须指向 @local/dsh-deals-butler/tools')
  }
  const compaction = presetPlugin(config, 'compaction')
  if (compaction !== undefined) {
    if (compaction.name !== 'cordis:group' || compaction.group !== true) fail('preset-deals 的 compaction 必须是隔离 group')
    if (compaction.isolate?.compaction !== true || compaction.isolate?.toolResultPruner !== true) {
      fail('preset-deals 的 compaction 必须隔离 compaction 与 toolResultPruner')
    }
    if (!Array.isArray(compaction.config) || compaction.config.length === 0) fail('preset-deals 的 compaction 缺少子插件列表')
  }
  const disallowed = plugins.filter((plugin: any) => /(?:tool-shell|tool-exec|tool-code|cua[_-]run[_-]code|bash|write-file|edit-file|apply-patch)/i.test(`${plugin?.id ?? ''} ${plugin?.name ?? ''}`))
  if (disallowed.length > 0) fail(`preset-deals 不应挂载写文件或 shell 工具：${disallowed.map((plugin: any) => plugin.name).join('、')}`)
  const instructions = plugins.filter((plugin: any) => /agent-instructions/.test(`${plugin?.id ?? ''} ${plugin?.name ?? ''}`))
  if (instructions.length > 0) fail('preset-deals 不得启用 agent-instructions：工作区 AGENTS.md/CLAUDE.md 不能成为角色指令')
}

function walk(dir: any, predicate: any, found: any[] = []) {
  const results = walkRepoFiles(ROOT, dir, {
    skippedDirs: DEFAULT_SKIPPED_DIRS,
    predicate: (file) => predicate(file),
  })
  found.push(...results)
  return found
}

function checkManifest() {
  const manifest = jsonFile(join(BUNDLE, 'package.json'))
  if (manifest === null) return
  if (!/^@local\/[a-z0-9-]+$/.test(manifest.name ?? '')) fail('bundle package name 必须是 @local/<kebab-case>')
  if (manifest.type !== 'module') fail('bundle 必须是 type: module')
  if (typeof manifest.main !== 'string' || manifest.main.trim() === '') fail('bundle 必须声明 main')
  if (typeof manifest.engines?.dsh !== 'string' || manifest.engines.dsh === '') fail('bundle 必须声明 engines.dsh')
  if (typeof manifest.engines?.node !== 'string' || manifest.engines.node === '') fail('bundle 必须声明 engines.node')
  const patchValue = manifest.dsh?.bundle?.patch
  const patchList = Array.isArray(patchValue) ? patchValue : typeof patchValue === 'string' ? [patchValue] : []
  if (patchList.length === 0) fail('bundle 必须声明 dsh.bundle.patch')
  for (const entry of patchList) {
    if (!existsSync(join(BUNDLE, entry))) fail(`dsh.bundle.patch 指向不存在的文件：${entry}`)
  }
  if (manifest.dsh?.client?.platform !== 'web') fail('bundle 必须声明 dsh.client.platform = web')
  for (const dependency of [
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-layout',
    '@deepseek-ai/dsh-client-ui-sidebar',
    '@deepseek-ai/dsh-client-ui-commands',
    '@deepseek-ai/dsh-client-ui-action-cards',
  ]) {
    if (!manifest.dsh?.client?.inject?.includes(dependency)) fail(`dsh.client.inject 缺少 ${dependency}`)
  }
  const validateExportTarget = (subpath: string, target: unknown) => {
    if (typeof target === 'string') {
      if (target.includes('*')) return
      const resolved = resolve(BUNDLE, target)
      const rel = relative(BUNDLE, resolved)
      if (rel === '..' || rel.startsWith('../') || rel.startsWith('..\\') || isAbsolute(rel)) {
        fail(`exports['${subpath}'] 指向包目录之外：${target}`)
        return
      }
      if (target.startsWith('./lib/') && target.endsWith('.js')) {
        const source = resolve(BUNDLE, 'src', target.slice('./lib/'.length).replace(/\.js$/, '.ts'))
        if (!existsSync(source)) fail(`exports['${subpath}'] 对应的 TypeScript 源文件不存在：${relative(BUNDLE, source)}`)
      } else if (!existsSync(resolved)) {
        fail(`exports['${subpath}'] 指向不存在的文件：${target}`)
      }
      return
    }
    if (Array.isArray(target)) {
      target.forEach((item, index) => validateExportTarget(`${subpath}[${index}]`, item))
      return
    }
    if (target !== null && typeof target === 'object') {
      for (const [condition, nested] of Object.entries(target)) {
        validateExportTarget(`${subpath}.${condition}`, nested)
      }
    }
  }
  for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
    validateExportTarget(subpath, target)
  }
  for (const required of ['.', './client', './tools']) {
    const value = manifest.exports?.[required]
    const present = (typeof value === 'string' && value !== '') || (value !== null && typeof value === 'object')
    if (!present) {
      fail(`bundle exports 缺少 ${required}`)
    }
  }
  if (manifest.main.startsWith('./lib/') && manifest.main.endsWith('.js')) {
    const source = resolve(BUNDLE, 'src', manifest.main.slice('./lib/'.length).replace(/\.js$/, '.ts'))
    if (!existsSync(source)) fail(`main 对应的 TypeScript 源文件不存在：${relative(BUNDLE, source)}`)
  } else if (!existsSync(resolve(BUNDLE, manifest.main))) {
    fail(`bundle main 指向不存在的文件：${manifest.main}`)
  }
  for (const required of [
    'cordis.patch.yml',
    'icon.svg',
    'README.md',
    'src/host/index.ts',
    'src/tools/index.ts',
    'src/client/index.ts',
    'src/engine',
    'presets/deals.patch.yml',
    'presets/deals/skills',
    'locale',
  ]) {
    if (!existsSync(join(BUNDLE, required))) fail(`bundle 缺少 ${required}`)
  }
  for (const entry of manifest.files ?? []) {
    if (typeof entry === 'string' && entry.includes('*')) {
      if (entry !== 'locale/*.json') {
        fail(`manifest.files 禁止除 locale/*.json 外的通配符：${entry}`)
      }
      continue
    }
    if (typeof entry === 'string' && entry.startsWith('!')) {
      if (!existsSync(join(BUNDLE, entry.slice(1)))) fail(`manifest.files 排除条目不指向存在的文件：${entry}`)
      continue
    }
    if (entry === 'lib') {
      if (!existsSync(join(BUNDLE, 'tsconfig.build.json'))) fail('bundle 声明了 lib 构建产物，但缺少 tsconfig.build.json')
      continue
    }
    if (!existsSync(join(BUNDLE, entry))) fail(`manifest.files 指向不存在的条目：${entry}`)
  }
  const files = Array.isArray(manifest.files) ? manifest.files.map(String) : []
  if (!files.some((entry: string) => entry === 'presets' || entry.startsWith('presets/'))) fail('manifest.files 必须包含 presets')
  if (!files.some((entry: string) => entry === 'archetypes')) fail('manifest.files 必须包含纯目录 archetypes')
  if (!files.some((entry: string) => entry === 'locale' || entry.startsWith('locale/'))) fail('manifest.files 必须包含 locale')
  if (!files.some((entry: string) => entry === 'cordis.patch.yml' || entry === './cordis.patch.yml')) fail('manifest.files 必须包含 cordis.patch.yml')
  validateBundlePatches(manifest)
  const icon = join(BUNDLE, 'icon.svg')
  if (existsSync(icon)) {
    const size = statSync(icon).size
    const svg = read(icon) ?? ''
    if (size > 256 * 1024) fail('icon.svg 超过 256 KiB')
    if (!svg.includes('<svg') || !svg.includes('</svg>')) fail('icon.svg 不是完整 SVG')
    if (/<script|onload=|onerror=|<foreignObject/i.test(svg)) fail('icon.svg 含有不允许的脚本/外链元素')
  }
}

function checkLocales() {
  const en = jsonFile(join(BUNDLE, 'locale/en.json'))
  const zh = jsonFile(join(BUNDLE, 'locale/zh.json'))
  if (en === null || zh === null) return
  if (typeof en.meta?.title !== 'string' || en.meta.title === '') fail('locale/en.json 缺少 meta.title')
  if (typeof en.meta?.description !== 'string' || en.meta.description === '') fail('locale/en.json 缺少 meta.description')
  if (typeof zh.meta?.title !== 'string' || zh.meta.title === '') fail('locale/zh.json 缺少 meta.title')
  if (typeof zh.meta?.description !== 'string' || zh.meta.description === '') fail('locale/zh.json 缺少 meta.description')
  if (en.meta?.title === zh.meta?.title) fail('en/zh 的 meta.title 不应相同')
}

function checkSkills() {
  const skillsDir = join(BUNDLE, 'presets', 'deals', 'skills')
  const required = ['deals-weekly', 'deals-health-triage', 'deals-quote-negotiation', 'deals-data-contract']
  if (!isDir(skillsDir)) {
    fail('缺少 preset 技能目录 presets/deals/skills')
    return
  }
  const actual = readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  for (const name of required) {
    if (!actual.includes(name)) fail(`缺少 skill：${name}`)
  }
  for (const name of actual) {
    const file = join(skillsDir, name, 'SKILL.md')
    const text = read(file)
    if (text === null) {
      fail(`${name}/ 缺少 SKILL.md`)
      continue
    }
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]
    if (!frontmatter) {
      fail(`${name}/SKILL.md 缺少 frontmatter`)
      continue
    }
    const document = parseDocument(frontmatter, { schema: 'core' })
    if (document.errors.length > 0) {
      fail(`${name}/SKILL.md frontmatter 不是合法 YAML：${document.errors[0].message}`)
      continue
    }
    const fields = document.toJS()
    if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) {
      fail(`${name}/SKILL.md frontmatter 必须是映射`)
      continue
    }
    if (fields.name !== name) fail(`${name}/SKILL.md 的 name 必须等于目录名`)
    if (typeof fields.description !== 'string' || fields.description.trim().length < 20) fail(`${name}/SKILL.md 缺少清晰 description`)
    if (Buffer.byteLength(text, 'utf8') > 8192) fail(`${name}/SKILL.md 超过 8 KiB，应拆分或压缩`)
  }
}

function checkDevSkills() {
  const skillsDir = join(ROOT, '.agents', 'skills')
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
    const text = read(file)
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
    const fields = document.toJS()
    if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) {
      fail(`.agents/skills/${name}/SKILL.md frontmatter 必须是映射`)
      continue
    }
    if (fields.name !== name) fail(`.agents/skills/${name}/SKILL.md 的 name 必须等于目录名`)
    if (typeof fields.description !== 'string' || fields.description.trim().length < 20) fail(`.agents/skills/${name}/SKILL.md 缺少清晰 description`)
    if (Buffer.byteLength(text, 'utf8') > 8192) fail(`.agents/skills/${name}/SKILL.md 超过 8 KiB，应拆分或压缩`)
  }
}

function lineCount(text: any) {
  const normalized = text.replace(/\r\n?/g, '\n')
  return normalized.endsWith('\n') ? normalized.split('\n').length - 1 : normalized.split('\n').length
}

function checkAgents() {
  for (const file of REQUIRED_AGENTS) {
    if (!existsSync(join(ROOT, file))) fail(`缺少目录级 AGENTS：${file}`)
  }
  const text = read(join(ROOT, 'AGENTS.md'))
  if (text === null) return
  const lines = lineCount(text)
  const bytes = Buffer.byteLength(text, 'utf8')
  if (lines > AGENTS_MAX_LINES) fail(`AGENTS.md 有 ${lines} 行，超过上限 ${AGENTS_MAX_LINES}；把细节分流到目录级 AGENTS.md/README`)
  if (bytes > AGENTS_MAX_BYTES) fail(`AGENTS.md 有 ${bytes} 字节，超过上限 ${AGENTS_MAX_BYTES}；把细节分流到目录级 AGENTS.md/README`)
  for (const link of ROOT_AGENTS_LINKS) {
    if (!text.includes(link)) fail(`AGENTS.md 没有路由到 ${link}`)
  }
  for (const file of walk(ROOT, (candidate: any) => candidate.endsWith('AGENTS.md'), [])) {
    const rel = relative(ROOT, file)
    if (rel === 'AGENTS.md') continue
    const content = read(file) ?? ''
    const fileLines = lineCount(content)
    const fileBytes = Buffer.byteLength(content, 'utf8')
    if (fileLines > AGENTS_SUBDIR_MAX_LINES) fail(`${rel} 有 ${fileLines} 行，超过目录级 AGENTS 上限 ${AGENTS_SUBDIR_MAX_LINES}`)
    if (fileBytes > AGENTS_SUBDIR_MAX_BYTES) fail(`${rel} 有 ${fileBytes} 字节，超过目录级 AGENTS 上限 ${AGENTS_SUBDIR_MAX_BYTES}`)
  }
}

function checkEdges() {
  const entries = walk(BUNDLE, (file: any) => /\.[cm]?tsx?$/.test(file), [])
  for (const file of entries) {
    const text = read(file) ?? ''
    const relativeFile = relative(ROOT, file).replaceAll('\\', '/')
    const isClient = relativeFile.startsWith('packages/dsh-deals-butler/src/client/')
    // Client code gets React from the page's shared module table under this id.
    const allowed = isClient ? new Set(['react']) : new Set()
    const specs = moduleSpecifiers(text, file)
    for (const spec of specs) {
      if (spec.includes('${')) {
        fail(`${relativeFile} 引用了动态模板模块路径（无法静态验证）：${spec}`)
        continue
      }
      if (spec.startsWith('.')) continue
      if (spec.startsWith('node:')) {
        if (isClient) fail(`${relativeFile} 的 client 代码不得引用 Node 内置模块：${spec}`)
        continue
      }
      if (allowed.has(spec)) continue
      fail(`${relativeFile} 引用了未声明的外部模块：${spec}`)
    }
  }
  const client = read(join(BUNDLE, 'src', 'client', 'index.ts')) ?? ''
  if (!client.includes("ctx.slots.inject('main'")) fail('client 入口没有注册 main 面板')
  if (!client.includes("ctx.slots.inject('sidebar.panellist'")) fail('client 入口没有注册侧栏入口')
  if (/require\(['"]@deepseek-ai\//.test(client)) fail('client 入口不得直接 require Harness Client 包')
  if (/<script|onload=|onerror=/.test(client)) fail('client 入口不得注入脚本')
  if (/window\.__ModuleLoader__\.load/.test(client) === false) fail('client 入口缺少模块加载入口')
}

function checkTypeScriptOnly() {
  const sourceDirs = ['packages', 'tests', 'checks', 'tools', 'probes', 'benchmarks']
  for (const dir of sourceDirs) {
    const abs = join(ROOT, dir)
    if (!existsSync(abs)) continue
    for (const file of walk(abs, (candidate: any) => /\.(?:js|mjs|cjs|jsx)$/.test(candidate), [])) {
      fail(`项目只接受 TypeScript 源文件；发现遗留 JavaScript：${relative(ROOT, file)}`)
    }
  }
  for (const file of ['tsconfig.json', 'packages/dsh-deals-butler/tsconfig.build.json']) {
    if (!existsSync(join(ROOT, file))) fail(`缺少 TypeScript 配置：${file}`)
  }
}

// Legacy tests were written before the repo adopted typed test filenames. Keep
// them addressable for historical cards and evidence; every new test file must
// carry a type segment so `tests/**/*.<type>.test.ts` can select a test asset
// class (mirroring DSH's .client.spec.ts / .host.spec.ts / .e2e.ts split while
// keeping this Node repo's node:test `.test.ts` entrypoint).
const LEGACY_UNTYPED_TEST_FILES = new Set([
  'tests/checks/agent-notes.test.ts',
  'tests/checks/backlog.test.ts',
  'tests/checks/development-charter.test.ts',
  'tests/checks/hygiene.test.ts',
  'tests/checks/module-specifiers.test.ts',
  'tests/checks/weekly-rhythm.test.ts',
  'tests/client/client-module.test.ts',
  'tests/client/view-render.test.ts',
  'tests/engine/csv.test.ts',
  'tests/engine/hardening.test.ts',
  'tests/engine/health.test.ts',
  'tests/engine/home.test.ts',
  'tests/engine/l1.test.ts',
  'tests/engine/money.test.ts',
  'tests/engine/overview.test.ts',
  'tests/engine/quote.test.ts',
  'tests/engine/rules.test.ts',
  'tests/engine/snapshot.test.ts',
  'tests/engine/xlsx.test.ts',
  'tests/host/host-route.test.ts',
  'tests/tools/harness.test.ts',
  'tests/tools/metrics.test.ts',
  'tests/tools/tooling.test.ts',
])
const TYPED_TEST_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:unit|contract|client|host|e2e|tooling)\.test\.ts$/

function checkTestNaming() {
  for (const file of walk(join(ROOT, 'tests'), (candidate: any) => /\.[cm]?tsx?$/.test(candidate), [])) {
    const relativeFile = relative(ROOT, file).replaceAll('\\', '/')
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
    if (LEGACY_UNTYPED_TEST_FILES.has(relativeFile)) continue
    const name = relativeFile.split('/').at(-1) ?? relativeFile
    if (!TYPED_TEST_FILE.test(name)) {
      fail(`tests 新文件名必须是 <subject>.<type>.test.ts（type=unit/contract/client/host/e2e/tooling）：${relativeFile}`)
    }
  }
}

function checkLayout() {
  for (const file of [
    'README.md',
    'AGENTS.md',
    'docs/GLOSSARY.md',
    'package.json',
    'checks/README.md',
    'checks/hygiene.ts',
    'tests/README.md',
    'probes/README.md',
    'probes/harness-smoke.ts',
    'probes/page-smoke.ts',
    'probes/harness-preset-probe/package.json',
    'probes/harness-preset-probe/cordis.patch.yml',
    'probes/harness-preset-probe/index.ts',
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
    if (!existsSync(join(ROOT, file))) fail(`布局缺少 ${file}`)
  }
  for (const dir of ['packages', 'deals-workspace', 'docs', 'notes', '_backlog', 'checks', 'tests', 'probes', 'tools', 'runtime', '.agents/skills']) {
    if (!isDir(join(ROOT, dir))) fail(`布局缺少目录 ${dir}/`)
  }
  for (const legacy of ['packages/dsh-deals-butler/index.js', 'packages/dsh-deals-butler/client.js', 'packages/dsh-deals-butler/tools.js', 'packages/dsh-deals-butler/skills', 'examples', 'scripts', 'docs/PRODUCT.md', 'docs/ARCHITECTURE.md', 'docs/DATA-CONTRACT.md', 'docs/EVIDENCE.md', 'docs/OPERATIONS.md', 'docs/ROADMAP.md', 'docs/VERIFICATION.md', 'GLOSSARY.md', 'tests/repro', '_backlog/repro', '_backlog/bugs/_repro']) {
    if (existsSync(join(ROOT, legacy))) fail(`已迁移的旧路径不应保留：${legacy}`)
  }
}

function checkDocsAndData() {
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
    if (!existsSync(join(ROOT, file))) fail(`缺少文档：${file}`)
  }
  if (existsSync(join(ROOT, 'docs', 'adr'))) fail('docs/adr 已迁移为 notes；不要保留两套决定记录')
  for (const file of [
    'packages/dsh-deals-butler/presets/deals/skills',
  ]) {
    if (!existsSync(join(ROOT, file))) fail(`缺少包内 harness 结构：${file}`)
  }
  const dataRoot = join(ROOT, 'deals-workspace', '生意管家')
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

function stripFences(text: any) {
  return stripFencedCode(String(text))
}

function activeWaitingIssueCount() {
  const issuesDir = join(ROOT, '_backlog', 'issues')
  if (!isDir(issuesDir)) return null
  let count = 0
  for (const entry of readdirSync(issuesDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name === 'README.md') continue
    const text = read(join(issuesDir, entry.name)) ?? ''
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]
    if (frontmatter !== undefined && /^status:\s*"?待落地"?\s*$/m.test(frontmatter)) count += 1
  }
  return count
}

function checkRoadmapPhase() {
  const roadmap = read(join(ROOT, 'docs', 'product', 'ROADMAP.md'))
  if (roadmap === null) return
  const lines = roadmap.split(/\r?\n/)
  const start = lines.findIndex((line) => /^## 当前阶段\s*$/.test(line))
  if (start === -1) {
    fail('docs/product/ROADMAP.md 缺少 ## 当前阶段')
    return
  }
  let end = lines.findIndex((line, index) => index > start && /^## /.test(line))
  if (end === -1) end = lines.length
  const section = lines.slice(start + 1, end).join('\n')
  const match = /活跃 backlog 中 `待落地` 卡为 (\d+) 张/.exec(section)
  const actual = activeWaitingIssueCount()
  if (match === null) {
    fail('docs/product/ROADMAP.md 的当前阶段缺少“活跃 backlog 中 `待落地` 卡为 N 张”标记')
    return
  }
  if (actual === null) {
    fail('无法读取 _backlog/issues/ 来核对 ROADMAP 当前阶段')
    return
  }
  if (Number(match[1]) !== actual) {
    fail(`docs/product/ROADMAP.md 当前阶段写待落地卡 ${match[1]} 张，但 active issue 中有 ${actual} 张`)
  }
}

function checkLinks() {
  const files = walk(ROOT, (file: any) => file.endsWith('.md'), [])
  for (const file of files) {
    const text = stripFences(read(file) ?? '').replace(/`[^`\n]*`/g, '')
    const relSource = relative(ROOT, file).replaceAll('\\', '/')
    const checkDestination = (destination: string) => {
      if (destination.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(destination)) return
      const clean = destination.split(/[?#]/)[0]
      if (clean === '') return
      // _dist is generated, gitignored, and absent in a fresh checkout. A
      // historical link to its README is valid only after build:dist; do not
      // make `pnpm check` require generated output before it can run.
      if (clean.split('/').includes('_dist')) return
      const target = resolve(dirname(file), clean)
      const relTarget = relative(ROOT, target).replaceAll('\\', '/')
      // Historical archived cards/retros may reference retired tests/repro/ files;
      // archived history is immutable. Non-archived files must never link there.
      if (relSource.startsWith('_backlog/_archived/') && (relTarget === 'tests/repro' || relTarget.startsWith('tests/repro/'))) return
      if (!existsSync(target)) fail(`${relative(ROOT, file)}: 本地链接不存在：${clean}`)
    }
    const pattern = /!?\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g
    let match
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

function walkRejectSymlinks(dir: string) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    const lst = lstatSync(abs)
    if (lst.isSymbolicLink()) {
      fail(`archetypes/ 禁止符号链接：${relative(ROOT, abs)}`)
      continue
    }
    if (lst.isDirectory()) walkRejectSymlinks(abs)
  }
}

async function checkArchetypes() {
  const archRoot = join(BUNDLE, 'archetypes')
  if (!isDir(archRoot)) {
    fail('缺少随包声明式目录 packages/dsh-deals-butler/archetypes')
    return
  }
  walkRejectSymlinks(archRoot)
  const mapText = read(join(archRoot, 'MAP.md'))
  if (mapText === null || mapText.trim().length < 20) {
    fail('archetypes/MAP.md 缺失或内容为空')
  }
  const registry = jsonFile(join(archRoot, 'registry.json'))
  const stages = jsonFile(join(archRoot, 'stages.json'))
  if (!registry || !Array.isArray(registry.entries)) {
    fail('archetypes/registry.json 非法或缺少 entries 数组')
    return
  }
  if (!stages || !Array.isArray(stages.stages) || stages.stages.length !== 5) {
    fail('archetypes/stages.json 非法或缺少 5 个标准阶段')
  }
  for (const schemaName of ['blueprint.schema.json', 'override.schema.json', 'workflow.schema.json', 'workflow-override.schema.json']) {
    const parsed = jsonFile(join(archRoot, '_shared', 'schemas', schemaName))
    if (!parsed || typeof parsed !== 'object') {
      fail(`archetypes/_shared/schemas/${schemaName} 缺失或非法`)
    }
  }
  const sharedRolesDir = join(archRoot, '_shared', 'roles')
  if (!isDir(sharedRolesDir) || lstatSync(sharedRolesDir).isSymbolicLink()) {
    fail('archetypes/_shared/roles/ 目录缺失或为符号链接')
  } else {
    const realArchRoot = realpathSync(archRoot)
    const realSharedRoles = realpathSync(sharedRolesDir)
    if (!realSharedRoles.startsWith(`${realArchRoot}${sep}`)) {
      fail('archetypes/_shared/roles/ 越出 archetypes 根目录')
    }
    for (const reqRole of ['INDEX.md', 'host-economics-gate.md', 'evidence-collector.md', 'unknowns-triager.md']) {
      if (!existsSync(join(sharedRolesDir, reqRole))) {
        fail(`archetypes/_shared/roles/${reqRole} 缺失`)
      }
    }
    for (const f of readdirSync(sharedRolesDir).filter((n) => n.endsWith('.md')).sort()) {
      const absRole = join(sharedRolesDir, f)
      if (lstatSync(absRole).isSymbolicLink() || !realpathSync(absRole).startsWith(`${realArchRoot}${sep}`)) {
        fail(`archetypes/_shared/roles/${f} 为符号链接或越界`)
        continue
      }
      const content = read(absRole)
      if (content !== null && Buffer.byteLength(content, 'utf8') > 4096) {
        fail(`archetypes/_shared/roles/${f} 超过 4096 字节上限`)
      }
    }
  }
  const seenWfIds = new Set<string>()
  const wfApplicableArchetypes = new Map<string, readonly string[]>()
  const validateWfSubdir = (
    wfParent: string,
    baseArchRoot: string,
    wfValidator?: (raw: unknown) => { ok: boolean; issues: ReadonlyArray<{ jsonPath: string; message: string }> },
    roleMaxBytes = 4096,
    wfMaxBytes = 4096,
    fallbackArchRoot?: string,
    idSet: Set<string> = seenWfIds,
  ) => {
    if (!isDir(wfParent)) return
    for (const wfName of readdirSync(wfParent).sort()) {
      const wfDir = join(wfParent, wfName)
      if (!isDir(wfDir)) continue
      const wfJson = jsonFile(join(wfDir, 'workflow.json'))
      if (!wfJson || typeof wfJson !== 'object' || typeof wfJson.id !== 'string' || !wfJson.id.trim()) {
        fail(`archetypes 工作流声明缺失或缺少 id：${relative(ROOT, wfDir)}`)
        continue
      }
      if (idSet.has(wfJson.id) || (idSet !== seenWfIds && seenWfIds.has(wfJson.id))) {
        fail(`archetypes 工作流 id 重复：${wfJson.id}`)
      }
      idSet.add(wfJson.id)
      if (Array.isArray(wfJson.applicableArchetypes)) {
        wfApplicableArchetypes.set(
          wfJson.id,
          wfJson.applicableArchetypes.filter((id: unknown): id is string => typeof id === 'string'),
        )
      }
      const wfSkill = read(join(wfDir, 'SKILL.md'))
      if (wfSkill !== null && Buffer.byteLength(wfSkill, 'utf8') > 6144) {
        fail(`${relative(ROOT, join(wfDir, 'SKILL.md'))} 超过 6 KiB 内联上限`)
      }
      if (wfJson.schemaVersion !== undefined && wfJson.schemaVersion !== '2.0.0' && wfJson.schemaVersion !== '1.0.0') {
        fail(`${relative(ROOT, join(wfDir, 'workflow.json'))} schemaVersion 不受支持：${String(wfJson.schemaVersion)}（应为 2.0.0 或 legacy 1.0.0）`)
      }
      if (wfJson.schemaVersion === '2.0.0' && wfValidator) {
        const vRes = wfValidator(wfJson)
        if (!vRes.ok) {
          for (const iss of vRes.issues) {
            fail(`${relative(ROOT, join(wfDir, 'workflow.json'))} ${iss.jsonPath}: ${iss.message}`)
          }
        }
        const wfMdPath = join(wfDir, 'WORKFLOW.md')
        const wfMd = read(wfMdPath)
        if (wfMd === null) {
          fail(`${relative(ROOT, wfDir)} 缺少 WORKFLOW.md`)
        } else {
          if (Buffer.byteLength(wfMd, 'utf8') > wfMaxBytes) {
            fail(`${relative(ROOT, wfMdPath)} 超过 ${wfMaxBytes} 字节上限`)
          }
          if (Array.isArray(wfJson.steps)) {
            for (const step of wfJson.steps) {
              if (!step || typeof step !== 'object') continue
              const sId = String((step as { stepId?: unknown }).stepId ?? '')
              const rId = String((step as { roleId?: unknown }).roleId ?? '')
              if (sId && !wfMd.includes(sId)) {
                fail(`${relative(ROOT, wfMdPath)} 未提及 stepId：${sId}`)
              }
              if (rId && !wfMd.includes(rId)) {
                fail(`${relative(ROOT, wfMdPath)} 未提及 roleId：${rId}`)
              }
            }
          }
        }
        if (Array.isArray(wfJson.steps)) {
          for (const step of wfJson.steps) {
            if (!step || typeof step !== 'object') continue
            const pRef = typeof (step as { promptRef?: unknown }).promptRef === 'string' ? (step as { promptRef: string }).promptRef : undefined
            const rRef = typeof (step as { roleRef?: unknown }).roleRef === 'string' ? (step as { roleRef: string }).roleRef : undefined
            if (pRef) {
              const abs = join(wfDir, pRef)
              const realWfDir = realpathSync(wfDir)
              if (!existsSync(abs) || lstatSync(abs).isSymbolicLink()) {
                fail(`${relative(ROOT, join(wfDir, 'workflow.json'))} promptRef 指向缺失或符号链接文件：${pRef}`)
              } else {
                const realAbs = realpathSync(abs)
                if (!realAbs.startsWith(`${realWfDir}${sep}`)) {
                  fail(`${relative(ROOT, join(wfDir, 'workflow.json'))} promptRef 经父目录符号链接越界：${pRef}`)
                }
                const txt = read(realAbs)
                if (txt !== null && Buffer.byteLength(txt, 'utf8') > roleMaxBytes) {
                  fail(`${relative(ROOT, abs)} 超过 ${roleMaxBytes} 字节上限`)
                }
              }
            }
            if (rRef) {
              const primary = join(baseArchRoot, rRef)
              const fallback = fallbackArchRoot ? join(fallbackArchRoot, rRef) : undefined
              const abs = existsSync(primary) ? primary : (fallback && existsSync(fallback) ? fallback : null)
              const allowedRoot = abs === primary ? realpathSync(baseArchRoot) : (fallbackArchRoot ? realpathSync(fallbackArchRoot) : '')
              if (!abs || lstatSync(abs).isSymbolicLink()) {
                fail(`${relative(ROOT, join(wfDir, 'workflow.json'))} roleRef 指向缺失或符号链接文件：${rRef}`)
              } else {
                const realAbs = realpathSync(abs)
                if (!allowedRoot || !realAbs.startsWith(`${allowedRoot}${sep}`)) {
                  fail(`${relative(ROOT, join(wfDir, 'workflow.json'))} roleRef 经父目录符号链接越界：${rRef}`)
                }
                const txt = read(realAbs)
                if (txt !== null && Buffer.byteLength(txt, 'utf8') > roleMaxBytes) {
                  fail(`${relative(ROOT, abs)} 超过 ${roleMaxBytes} 字节上限`)
                }
              }
            }
          }
        }
      }
    }
  }

  if (problems.some((p) => p.includes('未声明的外部模块') || p.includes('client 代码不得引用'))) {
    return
  }
  let declarativeEvalMod: typeof import('../packages/dsh-deals-butler/src/engine/declarative-eval.ts') | null = null
  let blueprintLoaderMod: typeof import('../packages/dsh-deals-butler/src/engine/blueprint-loader.ts') | null = null
  let dealEconMod: typeof import('../packages/dsh-deals-butler/src/engine/deal-economics-core.ts') | null = null
  let rulesCoreMod: typeof import('../packages/dsh-deals-butler/src/engine/rules-core.ts') | null = null
  let workflowGateMod: typeof import('../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts') | null = null
  try {
    declarativeEvalMod = await import('../packages/dsh-deals-butler/src/engine/declarative-eval.ts')
    blueprintLoaderMod = await import('../packages/dsh-deals-butler/src/engine/blueprint-loader.ts')
    dealEconMod = await import('../packages/dsh-deals-butler/src/engine/deal-economics-core.ts')
    rulesCoreMod = await import('../packages/dsh-deals-butler/src/engine/rules-core.ts')
    workflowGateMod = await import('../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts')
  } catch (error) {
    fail(`archetypes 动态加载评估器失败：${error instanceof Error ? error.message : String(error)}`)
    return
  }
  const { ARCHETYPE_DIR_SLUGS, ARCHETYPE_THRESHOLD_LIMITS, evaluateDealWithBlueprint, validateBuiltinClauseCatalogEntry } = declarativeEvalMod
  const { loadArchetypeBlueprints } = blueprintLoaderMod
  const { KERNEL_ALERT_DEFAULTS, evaluateDealEconomics } = dealEconMod
  const { DEFAULT_RULES } = rulesCoreMod
  const { MAX_ROLE_MD_BYTES, MAX_WORKFLOW_MD_BYTES, validateMultiRoleWorkflowSpec } = workflowGateMod
  validateWfSubdir(join(archRoot, '_shared', 'workflows'), archRoot, validateMultiRoleWorkflowSpec, MAX_ROLE_MD_BYTES, MAX_WORKFLOW_MD_BYTES)

  const expectedSlugs = Object.values(ARCHETYPE_DIR_SLUGS)
  if (expectedSlugs.length !== EXPECTED_ARCHETYPE_SLUGS.length || expectedSlugs.some((s, i) => s !== EXPECTED_ARCHETYPE_SLUGS[i])) {
    fail(`archetypes 目录清单与 EXPECTED_ARCHETYPE_SLUGS 不一致`)
  }
  const entryIdBySlug = new Map<string, string>()
  for (const e of registry.entries) {
    if (e && typeof e === 'object' && 'dir' in e && 'id' in e) {
      entryIdBySlug.set(String((e as { dir?: unknown }).dir ?? ''), String((e as { id?: unknown }).id ?? ''))
    }
  }
  for (const slug of expectedSlugs) {
    if (!entryIdBySlug.has(slug)) {
      fail(`archetypes/registry.json 缺少单型目录：${slug}`)
    }
    if (mapText !== null && !mapText.includes(slug)) {
      fail(`archetypes/MAP.md 未索引单型目录：${slug}`)
    }
    const slugDir = join(archRoot, slug)
    if (!isDir(slugDir)) {
      fail(`archetypes/${slug}/ 目录缺失`)
      continue
    }
    validateWfSubdir(join(slugDir, 'workflows'), archRoot, validateMultiRoleWorkflowSpec, MAX_ROLE_MD_BYTES, MAX_WORKFLOW_MD_BYTES)
    const bpObj = jsonFile(join(slugDir, 'blueprint.json'))
    const econObj = jsonFile(join(slugDir, 'economics.json'))
    const expObj = jsonFile(join(slugDir, 'experience.json'))
    const wfObj = jsonFile(join(slugDir, 'workflows.json'))
    for (const [jsonName, obj] of [['blueprint.json', bpObj], ['economics.json', econObj], ['experience.json', expObj], ['workflows.json', wfObj]] as const) {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        fail(`archetypes/${slug}/${jsonName} 缺失或不是 JSON 对象`)
      }
    }
    if (bpObj && entryIdBySlug.has(slug) && bpObj.id !== entryIdBySlug.get(slug)) {
      fail(`archetypes/${slug}/blueprint.json 的 id（${String(bpObj.id)}）与 registry.json 不一致`)
    }
    if (expObj && Array.isArray(expObj.clauseRules)) {
      for (const rawClause of expObj.clauseRules) {
        const validated = validateBuiltinClauseCatalogEntry(rawClause, `archetypes/${slug}/experience.json`)
        if (!validated.value) {
          fail(validated.warning ?? `archetypes/${slug}/experience.json 包含非法 clauseRule`)
        }
      }
    }
    const skillText = read(join(slugDir, 'SKILL.md'))
    if (skillText === null) {
      fail(`archetypes/${slug}/SKILL.md 缺失`)
    } else {
      if (Buffer.byteLength(skillText, 'utf8') > 6144) {
        fail(`archetypes/${slug}/SKILL.md 超过 6 KiB 内联上限（避免运行期静默截断）`)
      }
      const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(skillText)?.[1]
      if (!frontmatter) {
        fail(`archetypes/${slug}/SKILL.md 缺少 YAML frontmatter`)
      } else {
        const doc = parseDocument(frontmatter, { schema: 'core' })
        if (doc.errors.length > 0) {
          fail(`archetypes/${slug}/SKILL.md frontmatter 非法：${doc.errors[0].message}`)
        }
      }
    }
  }
  const loadedBase = await loadArchetypeBlueprints(join(ROOT, '__nonexistent_layer1_check__'))
  const bpById = new Map(loadedBase.blueprints.map((b) => [b.id, b]))
  const kernelClauseSource = `${read(join(BUNDLE, 'src', 'engine', 'deal-economics-core.ts')) ?? ''}\n${read(join(BUNDLE, 'src', 'engine', 'quote-core.ts')) ?? ''}`
  const builtinCatalogIds = new Set<string>()
  for (const bp of loadedBase.blueprints) {
    for (const rule of bp.clauseRules.filter((c) => c.origin === 'builtin')) {
      builtinCatalogIds.add(rule.id)
      const kernelKey = rule.id.startsWith('fixed.') ? rule.id.slice(6) : rule.id
      if (!kernelClauseSource.includes(`key: '${kernelKey}'`)) {
        fail(`archetypes/${bp.slug}/experience.json 内置条款目录 ${rule.id} 在内核中找不到对应 key: '${kernelKey}'`)
      }
    }
  }
  const collectExampleThresholdDrift = (
    deal: unknown,
    topBlueprint: { readonly defaultThresholds: Readonly<Record<string, number>> },
    blueprintById: ReadonlyMap<string, { readonly defaultThresholds: Readonly<Record<string, number>> }>,
  ): string[] => {
    const drifts: string[] = []
    const isRecord = (v: unknown): v is Record<string, unknown> =>
      typeof v === 'object' && v !== null && !Array.isArray(v)
    const walk = (
      node: unknown,
      bp: { readonly defaultThresholds: Readonly<Record<string, number>> } | undefined,
      path: string,
    ): void => {
      if (Array.isArray(node)) {
        node.forEach((item, idx) => walk(item, bp, `${path}[${idx}]`))
        return
      }
      if (!isRecord(node)) return
      for (const [key, value] of Object.entries(node)) {
        if (typeof value === 'number' && bp && Object.hasOwn(bp.defaultThresholds, key) && bp.defaultThresholds[key] !== value) {
          drifts.push(`${path}.${key}=${value} ≠ 蓝图默认 ${bp.defaultThresholds[key]}`)
          continue
        }
        if (Array.isArray(value)) {
          value.forEach((item, idx) => {
            const childBp = key === 'subPackages' && isRecord(item) && typeof item.archetypeId === 'string'
              ? blueprintById.get(item.archetypeId)
              : bp
            walk(item, childBp, `${path}.${key}[${idx}]`)
          })
        } else if (isRecord(value)) {
          walk(value, bp, `${path}.${key}`)
        }
      }
    }
    walk(deal, topBlueprint, 'sampleDeal')
    return drifts
  }
  for (const bp of loadedBase.blueprints) {
    const econKeys = Object.keys(bp.defaultThresholds).sort()
    const limitKeys = Object.keys(ARCHETYPE_THRESHOLD_LIMITS[bp.id] ?? {}).sort()
    if (econKeys.length !== limitKeys.length || econKeys.some((k, i) => k !== limitKeys[i])) {
      fail(`archetypes/${bp.slug}/economics.json 阈值键集合与 ARCHETYPE_THRESHOLD_LIMITS[${bp.id}] 不一致：json=[${econKeys.join(',')}] limits=[${limitKeys.join(',')}]`)
    }
    if (bp.id === 'fixed-delivery') {
      for (const k of ['floorMarginBps', 'targetMarginBps', 'maxStandardWarrantyYears', 'minAdvanceRatioBps', 'fundingDaysAlert'] as const) {
        if (bp.defaultThresholds[k] !== DEFAULT_RULES.quote[k]) {
          fail(`archetypes/${bp.slug}/economics.json 默认阈值 ${k}=${String(bp.defaultThresholds[k])} 与内核默认 ${String(DEFAULT_RULES.quote[k])} 漂移`)
        }
      }
    } else if (bp.id === 'trade-epc') {
      if (bp.defaultThresholds.cashTrapAlertDays !== KERNEL_ALERT_DEFAULTS.cashTrapAlertDays) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 cashTrapAlertDays=${String(bp.defaultThresholds.cashTrapAlertDays)} 与内核默认 ${KERNEL_ALERT_DEFAULTS.cashTrapAlertDays} 漂移`)
      }
      if (bp.defaultThresholds.logisticsVatRateBps !== 600) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 logisticsVatRateBps=${String(bp.defaultThresholds.logisticsVatRateBps)} 与内核默认 600 漂移`)
      }
      if (bp.defaultThresholds.retentionExtraDays !== 60) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 retentionExtraDays=${String(bp.defaultThresholds.retentionExtraDays)} 与内核默认 60 漂移`)
      }
    } else if (bp.id === 'recurring-saas') {
      if (bp.defaultThresholds.discountAlertBps !== KERNEL_ALERT_DEFAULTS.discountAlertBps) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 discountAlertBps=${String(bp.defaultThresholds.discountAlertBps)} 与内核默认 ${KERNEL_ALERT_DEFAULTS.discountAlertBps} 漂移`)
      }
    } else if (bp.id === 'time-material') {
      if (bp.defaultThresholds.billingAlertDays !== KERNEL_ALERT_DEFAULTS.billingAlertDays) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 billingAlertDays=${String(bp.defaultThresholds.billingAlertDays)} 与内核默认 ${KERNEL_ALERT_DEFAULTS.billingAlertDays} 漂移`)
      }
    } else if (bp.id === 'milestone-mfg') {
      if (bp.defaultThresholds.scrapAlertBps !== KERNEL_ALERT_DEFAULTS.scrapAlertBps) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 scrapAlertBps=${String(bp.defaultThresholds.scrapAlertBps)} 与内核默认 ${KERNEL_ALERT_DEFAULTS.scrapAlertBps} 漂移`)
      }
    }
  }
  for (const slug of expectedSlugs) {
    const slugDir = join(archRoot, slug)
    const wfObj = jsonFile(join(slugDir, 'workflows.json'))
    if (wfObj && wfObj.slots && typeof wfObj.slots === 'object') {
      const archetypeId = typeof wfObj.archetypeId === 'string' ? wfObj.archetypeId : ''
      for (const list of Object.values(wfObj.slots)) {
        if (!Array.isArray(list)) continue
        for (const wfId of list) {
          if (typeof wfId !== 'string') continue
          if (!seenWfIds.has(wfId)) {
            fail(`archetypes/${slug}/workflows.json 引用了未注册的工作流：${wfId}`)
            continue
          }
          const applicable = wfApplicableArchetypes.get(wfId)
          if (archetypeId !== '' && applicable !== undefined && !applicable.includes(archetypeId)) {
            fail(`archetypes/${slug}/workflows.json 挂接的 ${wfId} 不适用于 ${archetypeId}（applicableArchetypes=[${applicable.join(', ')}]）`)
          }
        }
      }
    }
    const examplesDir = join(slugDir, 'examples')
    if (!isDir(examplesDir)) {
      fail(`archetypes/${slug}/examples/ 目录缺失`)
      continue
    }
    const exFiles = readdirSync(examplesDir).filter((n) => n.endsWith('.json')).sort()
    if (exFiles.length === 0) {
      fail(`archetypes/${slug}/examples/ 至少需要 1 个回归样例`)
      continue
    }
    for (const exFile of exFiles) {
      const ex = jsonFile(join(examplesDir, exFile))
      if (!ex || typeof ex !== 'object' || !ex.sampleDeal) {
        fail(`archetypes/${slug}/examples/${exFile} 缺少 sampleDeal`)
        continue
      }
      try {
        const deal = ex.sampleDeal as DealAnalyzeInput
        const bp = bpById.get(deal.archetypeId)
        if (!bp) {
          fail(`archetypes/${slug}/examples/${exFile} 缺少对应蓝图：${deal.archetypeId}`)
          continue
        }
        for (const drift of collectExampleThresholdDrift(deal, bp, bpById)) {
          fail(`archetypes/${slug}/examples/${exFile} 样例内联阈值与蓝图默认漂移：${drift}`)
        }
        const evaluated = evaluateDealWithBlueprint(deal, bp, {}).result
        for (const clause of evaluated.clauses) {
          if (!builtinCatalogIds.has(clause.key)) {
            fail(`archetypes/${slug}/examples/${exFile} 内核产出条款 ${clause.key} 未登记在 experience.json 内置条款目录`)
          }
        }
        const direct = evaluateDealEconomics(deal, {})
        if (evaluated.verdict !== ex.expectedVerdict) {
          fail(`archetypes/${slug}/examples/${exFile} expectedVerdict 漂移：期望 ${String(ex.expectedVerdict)}，实际 ${evaluated.verdict}`)
        }
        if (evaluated.netProfitCents.toString() !== String(ex.expectedNetProfitCents)) {
          fail(`archetypes/${slug}/examples/${exFile} expectedNetProfitCents 漂移：期望 ${String(ex.expectedNetProfitCents)}，实际 ${evaluated.netProfitCents.toString()}`)
        }
        if (evaluated.verdict !== direct.verdict || evaluated.netProfitCents !== direct.netProfitCents) {
          fail(`archetypes/${slug}/examples/${exFile} 蓝图结果与内核直调不一致`)
        }
        const bpClauses = evaluated.clauses.map((c) => c.key)
        const directClauses = direct.clauses.map((c) => c.key)
        if (bpClauses.length !== directClauses.length || bpClauses.some((k, i) => k !== directClauses[i])) {
          fail(`archetypes/${slug}/examples/${exFile} 蓝图条款与内核直调不一致：bp=[${bpClauses.join(',')}] direct=[${directClauses.join(',')}]`)
        }
      } catch (error) {
        fail(`archetypes/${slug}/examples/${exFile} 引擎回归失败：${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  const companionArchRoot = join(ROOT, 'packages', 'dsh-deals-companion-template', 'archetypes')
  if (isDir(companionArchRoot)) {
    const companionWfIds = new Set<string>()
    validateWfSubdir(
      join(companionArchRoot, '_shared', 'workflows'),
      companionArchRoot,
      validateMultiRoleWorkflowSpec,
      MAX_ROLE_MD_BYTES,
      MAX_WORKFLOW_MD_BYTES,
      archRoot,
      companionWfIds,
    )
    for (const slug of expectedSlugs) {
      validateWfSubdir(
        join(companionArchRoot, slug, 'workflows'),
        companionArchRoot,
        validateMultiRoleWorkflowSpec,
        MAX_ROLE_MD_BYTES,
        MAX_WORKFLOW_MD_BYTES,
        archRoot,
        companionWfIds,
      )
    }
  }
}

function checkPhase2NativeAndCompanion() {
  const hostText = read(join(BUNDLE, 'src', 'host', 'index.ts')) ?? ''
  if (!hostText.includes("'dealsArchetypes'") || !hostText.includes('createArchetypeRegistry')) {
    fail('packages/dsh-deals-butler/src/host/index.ts 必须提供 dealsArchetypes 服务')
  }
  if (!hostText.includes('DEALS_ACTION_CARD_ACTION') || !hostText.includes('dealsActionCardDetailsSchema')) {
    fail('packages/dsh-deals-butler/src/host/index.ts 必须注册 DEALS_ACTION_CARD_ACTION 确认卡')
  }

  for (const srcRoot of [join(BUNDLE, 'src'), join(ROOT, 'packages', 'dsh-deals-companion-template', 'src')]) {
    if (!isDir(srcRoot)) continue
    for (const file of walk(srcRoot, (candidate: string) => /\.[cm]?tsx?$/.test(candidate), [])) {
      const text = read(file) ?? ''
      const rel = relative(ROOT, file).replaceAll('\\', '/')
      for (const spec of moduleSpecifiers(text, file)) {
        if (spec === 'zod' || spec.startsWith('zod/')) {
          fail(`${rel} 禁止引入外部 zod 依赖（请用鸭子类型 safeParse）`)
        }
        if (
          (rel.endsWith('/src/engine/action-card-contract.ts')
            || rel.endsWith('/src/engine/workflow-gate-core.ts')
            || rel.endsWith('/src/engine/workflow-audit-core.ts')
            || rel.endsWith('/src/client/deal-command-ui.ts')
            || rel.endsWith('/src/client/action-card-view.ts'))
          && spec.startsWith('node:')
        ) {
          fail(`${rel} 是浏览器安全模块，不得引入 Node 内置模块：${spec}`)
        }
      }
    }
  }

  const companionDir = join(ROOT, 'packages', 'dsh-deals-companion-template')
  if (!existsSync(companionDir) || lstatSync(companionDir).isSymbolicLink() || !isDir(companionDir)) {
    fail('缺少或非法 Layer 2 伴生 Bundle 模板目录 packages/dsh-deals-companion-template')
    return
  }
  const compManifest = jsonFile(join(companionDir, 'package.json'))
  if (compManifest) {
    if (compManifest.private !== true) fail('伴生模板 package.json 必须设置 private: true')
    if (compManifest.type !== 'module') fail('伴生模板 package.json 必须是 type: module')
    if (compManifest.dependencies && Object.keys(compManifest.dependencies).length > 0) {
      fail('伴生模板不得声明运行时 npm dependencies')
    }
    const rawPatch = compManifest.dsh?.bundle?.patch
    const patchArr = Array.isArray(rawPatch) ? rawPatch : typeof rawPatch === 'string' ? [rawPatch] : []
    if (patchArr.length === 0) {
      fail('伴生模板必须声明 dsh.bundle.patch（字符串或数组）')
    }
    for (const patchEntry of patchArr) {
      if (typeof patchEntry !== 'string' || patchEntry.trim() === '' || !existsSync(join(companionDir, patchEntry))) {
        fail(`伴生模板 dsh.bundle.patch 指向不存在文件：${String(patchEntry)}`)
      }
    }
    if (typeof compManifest.main === 'string' && compManifest.main.startsWith('./lib/')) {
      const tsSrc = join(companionDir, 'src', compManifest.main.slice('./lib/'.length).replace(/\.js$/, '.ts'))
      if (!existsSync(tsSrc)) fail(`伴生模板 main 缺少对应 TS 源文件：${relative(ROOT, tsSrc)}`)
    }
  }
  const forbiddenOverrideIds = new Set(['preset-deals', 'deals-butler', 'deals-tools', 'action-cards'])
  const compPatch = parseYamlPatch('packages/dsh-deals-companion-template/cordis.patch.yml')
  if (compPatch) {
    for (const row of compPatch) {
      if (!row || typeof row !== 'object') continue
      const candidates = Array.isArray(row.insert) ? row.insert : [row]
      for (const entry of candidates) {
        if (entry && typeof entry === 'object' && (forbiddenOverrideIds.has(String(entry.id ?? '')) || entry.name === '@deepseek-ai/dsh-agent-preset')) {
          fail('伴生模板 cordis.patch.yml 不得覆盖 preset-deals/deals-butler/deals-tools/action-cards 或注入 @deepseek-ai/dsh-agent-preset')
        }
      }
    }
    const row = insertedEntry(compPatch, 'deals-companion-template')
    if (!row) fail('伴生模板 cordis.patch.yml 缺少 deals-companion-template 插入行')
  }
  const compSrcDir = join(companionDir, 'src')
  if (!isDir(compSrcDir)) {
    fail('伴生模板缺少 src/ 目录')
  } else {
    for (const file of walk(compSrcDir, (candidate: string) => /\.[cm]?tsx?$/.test(candidate), [])) {
      const text = read(file) ?? ''
      const rel = relative(ROOT, file).replaceAll('\\', '/')
      for (const spec of moduleSpecifiers(text, file)) {
        if (spec.startsWith('.') || spec.startsWith('node:')) continue
        fail(`${rel} 引用了未声明的外部运行时模块：${spec}`)
      }
    }
  }
  // Reject symlinks anywhere inside the companion template directory.
  const stack = [companionDir]
  while (stack.length > 0) {
    const cur = stack.pop()!
    for (const entry of readdirSync(cur, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'lib') continue
      const full = join(cur, entry.name)
      const st = lstatSync(full)
      if (st.isSymbolicLink()) fail(`伴生模板禁止符号链接：${relative(ROOT, full)}`)
      else if (st.isDirectory()) stack.push(full)
    }
  }
}

checkManifest()
checkLocales()
checkSkills()
checkDevSkills()
checkAgents()
checkEdges()
checkTypeScriptOnly()
checkTestNaming()
checkDocsAndData()
checkRoadmapPhase()
checkLinks()
checkLayout()
checkPhase2NativeAndCompanion()
await checkArchetypes()

const backlog = verifyBacklog({ root: ROOT })
problems.push(...backlog.problems)
const notes = verifyAgentNotes(ROOT)
problems.push(...notes.errors)
const hygiene = verifyTrackedHygiene({ root: ROOT })
problems.push(...hygiene.problems)
const privateHostPaths = verifyPrivateHostPaths(ROOT)
problems.push(...privateHostPaths.problems)
const l4Evidence = verifyL4Evidence(ROOT)
problems.push(...l4Evidence.problems)
const trace = verifyContractTestMap(ROOT)
problems.push(...trace.problems)
const testArch = verifyTestArchitecture(ROOT)
problems.push(...testArch.problems)
const codeInvariants = verifyCodeInvariants(ROOT)
problems.push(...codeInvariants.problems)
const currentVerification = verifyCurrentVerification(ROOT, {
  bugs: backlog.summary.bugs,
  notes: notes.notes.length,
  issues: backlog.summary.issues,
  methods: backlog.summary.methods,
  contractRows: trace.rows,
  xfail: testArch.xfailCount,
})
problems.push(...currentVerification.problems)

if (problems.length > 0) {
  for (const message of problems) console.error(`✗ ${message}`)
  console.error(`verify: ${problems.length} problem(s)`)
  process.exitCode = 1
} else {
  console.log(`verify: ok — layout, bundle, YAML patches, preset, skills, docs, links, Agent Notes, backlog, contract trace, test-arch, code-invariants (${notes.notes.length} notes, ${backlog.summary.issues} issues, ${backlog.summary.bugs} bugs, ${backlog.summary.methods} methods, ${trace.rows} contract rows, xfail ${testArch.xfailCount}, repro-dirs ${testArch.forbiddenReproDirs.length}, any ${codeInvariants.counts['no-new-explicit-any']})`)
}
