#!/usr/bin/env node
/**
 * Repository checks that do not need a running DSH profile: bundle manifest and
 * exports, skills/locales/icon, client syntax, module boundaries, local
 * Markdown links, and backlog structure. Semantics and engine behavior are
 * covered by `pnpm test`; installation is verified separately after install.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseDocument } from 'yaml'
import { verifyAgentNotes } from './agent-notes.ts'
import { verifyBacklog } from './backlog.ts'
import { verifyContractTestMap } from './contract-map.ts'
import { verifyTrackedHygiene } from './hygiene.ts'
import { moduleSpecifiers } from './module-specifiers.ts'
import { isGeneratedLibPath, verifyTestArchitecture } from './test-architecture.ts'
import { verifyCurrentVerification } from './verification-current.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BUNDLE = join(ROOT, 'packages', 'dsh-deals-butler')
const problems = []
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
  if (!isDir(dir)) return found
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    // _dist is a generated release artifact (and gitignored); it must not enter the gate.
    if (entry.name === '_dist') continue
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.harness' || entry.name === '.pnpm-store' || entry.name === 'runtime') continue
    const child = join(dir, entry.name)
    const rel = relative(ROOT, child).replaceAll('\\', '/')
    if (entry.isDirectory() && isGeneratedLibPath(rel)) continue
    if (entry.isDirectory()) walk(child, predicate, found)
    else if (predicate(child)) found.push((child as any))
  }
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
  for (const dependency of ['@deepseek-ai/dsh-client-locale', '@deepseek-ai/dsh-client-ui-layout', '@deepseek-ai/dsh-client-ui-sidebar']) {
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
    if (entry.includes('*')) continue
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
    const specs = moduleSpecifiers(text)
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
  const output = []
  let fence = null
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (fence !== null) {
      if (new RegExp(`^ {0,3}${fence.char}{${fence.length},}[ \\t]*$`).test(line)) fence = null
      continue
    }
    const opened = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (opened !== null) {
      fence = { char: opened[1][0], length: opened[1].length }
      continue
    }
    output.push(line)
  }
  return output.join('\n')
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

const backlog = verifyBacklog({ root: ROOT })
problems.push(...backlog.problems)
const notes = verifyAgentNotes(ROOT)
problems.push(...notes.errors)
const hygiene = verifyTrackedHygiene({ root: ROOT })
problems.push(...hygiene.problems)
const trace = verifyContractTestMap(ROOT)
problems.push(...trace.problems)
const testArch = verifyTestArchitecture(ROOT)
problems.push(...testArch.problems)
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
  console.log(`verify: ok — layout, bundle, YAML patches, preset, skills, docs, links, Agent Notes, backlog, contract trace, test-arch (${notes.notes.length} notes, ${backlog.summary.issues} issues, ${backlog.summary.bugs} bugs, ${backlog.summary.methods} methods, ${trace.rows} contract rows, xfail ${testArch.xfailCount}, repro-dirs ${testArch.forbiddenReproDirs.length})`)
}
