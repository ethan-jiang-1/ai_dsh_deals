/**
 * Bundle manifest, Cordis YAML patches, preset isolation, locales, skills,
 * module import edges, and Layer 2 companion template checks.
 */
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { parseDocument } from 'yaml'
import { moduleSpecifiers } from '../lib/module-specifiers.ts'
import { DEFAULT_SKIPPED_DIRS, walkRepoFiles } from '../lib/shared-fs.ts'
import { resolveInstalledDshPackageDir } from '../../tools/harness/dsh-install.ts'
import ts from 'typescript'
import { assertNoExamWords } from '../../probes/behavior-eval/exam-words.ts'

const YAML_JS_TAG = { tag: 'tag:yaml.org,2002:js', resolve: (value: unknown) => value }

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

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

function readJsonRecord(root: string, file: string, fail: (msg: string) => void): JsonRecord | null {
  const raw = readText(file)
  if (raw === null) {
    fail(`缺少文件：${relative(root, file)}`)
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) {
      fail(`${relative(root, file)} 顶层必须是 JSON 对象`)
      return null
    }
    return parsed
  } catch (error) {
    fail(`${relative(root, file)} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

function parseYamlPatch(root: string, relativeFile: string, fail: (msg: string) => void): unknown[] | null {
  const text = readText(join(root, relativeFile))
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
  let value: unknown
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

function insertedEntry(patch: readonly unknown[], id: string): JsonRecord | null {
  for (const row of patch) {
    if (!isRecord(row) || !Array.isArray(row.insert)) continue
    const found = row.insert.find((entry) => isRecord(entry) && entry.id === id)
    if (isRecord(found)) return found
  }
  return null
}

function presetPlugin(config: JsonRecord, id: string): JsonRecord | undefined {
  if (!Array.isArray(config.plugins)) return undefined
  const found = config.plugins.find((plugin) => isRecord(plugin) && plugin.id === id)
  return isRecord(found) ? found : undefined
}

function validateBundlePatches(root: string, manifest: JsonRecord, fail: (msg: string) => void): void {
  const dsh = isRecord(manifest.dsh) ? manifest.dsh : null
  const bundle = dsh && isRecord(dsh.bundle) ? dsh.bundle : null
  const patchValue = bundle?.patch
  const patchList = Array.isArray(patchValue) ? patchValue : typeof patchValue === 'string' ? [patchValue] : []
  const normalized = patchList.map((entry) => String(entry).replace(/^\.\//, ''))
  if (!normalized.includes('cordis.patch.yml')) fail('bundle patch 缺少 cordis.patch.yml')
  if (!normalized.includes('presets/deals.patch.yml')) fail('bundle patch 缺少 presets/deals.patch.yml')

  const parsed = new Map<string, unknown[]>()
  for (const entry of normalized) {
    const value = parseYamlPatch(root, `packages/dsh-deals-butler/${entry}`, fail)
    if (value !== null) parsed.set(entry, value)
  }

  const hostPatch = parsed.get('cordis.patch.yml')
  if (hostPatch !== undefined) {
    const hostRow = insertedEntry(hostPatch, 'deals-butler')
    if (hostRow === null) fail('cordis.patch.yml 缺少插入行 deals-butler')
    else {
      if (hostRow.name !== '@local/dsh-deals-butler') fail('cordis.patch.yml 的 deals-butler 行必须指向 @local/dsh-deals-butler')
      if (!isRecord(hostRow.config)) {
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
  if (!isRecord(config)) {
    fail('preset-deals 缺少 config 对象')
    return
  }
  if (config.id !== 'deals') fail('preset-deals.config.id 必须是 deals')
  if (config.name !== '生意管家') fail('preset-deals.config.name 必须是 生意管家')
  if (typeof config.description !== 'string' || config.description.trim() === '') fail('preset-deals.config.description 不能为空')
  else {
    try {
      assertNoExamWords(config.description, 'presets/deals.patch.yml config.description')
    } catch (error) {
      fail(`deals.patch.yml description 含模型可见考场词：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (!Number.isInteger(config.order)) fail('preset-deals.config.order 必须是整数')
  if (!Array.isArray(config.plugins)) {
    fail('preset-deals.config.plugins 必须是数组')
    return
  }
  const plugins = config.plugins.filter(isRecord)
  const ids = config.plugins.map((plugin) => (isRecord(plugin) ? plugin.id : undefined))
  if (new Set(ids).size !== ids.length) fail('preset-deals.config.plugins 存在重复的插件 id')
  for (const required of ['persona', 'time-context', 'tool-fs', 'tool-fs-search', 'skill-filesystem', 'tool-skill', 'tool-schedule', 'tool-ask-user', 'deals-tools', 'compaction']) {
    if (presetPlugin(config, required) === undefined) fail(`preset-deals 缺少子插件 ${required}`)
  }
  const persona = presetPlugin(config, 'persona')
  if (persona !== undefined) {
    const pConfig = isRecord(persona.config) ? persona.config : null
    if (typeof pConfig?.prefix !== 'string' || pConfig.prefix.trim() === '') {
      fail('preset-deals 的 persona 缺少 prefix')
    } else {
      try {
        assertNoExamWords(pConfig.prefix, 'presets/deals.patch.yml persona.config.prefix')
      } catch (error) {
        fail(`deals.patch.yml persona.config.prefix 含模型可见考场词：${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  const toolFs = presetPlugin(config, 'tool-fs')
  if (toolFs !== undefined) {
    if (toolFs.name !== '@deepseek-ai/dsh-tool-fs') fail('preset-deals 的 tool-fs 名称不正确')
    const toolConfig = isRecord(toolFs.config) ? toolFs.config : {}
    if (toolConfig.read !== true || toolConfig.readImage !== false || toolConfig.write !== false || toolConfig.edit !== false || toolConfig.applyPatch !== false) {
      fail('preset-deals 的 tool-fs 必须保持只读配置（read true；readImage/write/edit/applyPatch false）')
    }
  }
  const skillFilesystem = presetPlugin(config, 'skill-filesystem')
  if (skillFilesystem !== undefined) {
    if (skillFilesystem.name !== '@deepseek-ai/dsh-skill-filesystem') fail('preset-deals 的 skill-filesystem 名称不正确')
    const skillConfig = isRecord(skillFilesystem.config) ? skillFilesystem.config : {}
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
    const isolate = isRecord(compaction.isolate) ? compaction.isolate : null
    if (compaction.name !== 'cordis:group' || compaction.group !== true) fail('preset-deals 的 compaction 必须是隔离 group')
    if (isolate?.compaction !== true || isolate?.toolResultPruner !== true) {
      fail('preset-deals 的 compaction 必须隔离 compaction 与 toolResultPruner')
    }
    if (!Array.isArray(compaction.config) || compaction.config.length === 0) fail('preset-deals 的 compaction 缺少子插件列表')
  }
  const disallowed = plugins.filter((plugin) => /(?:tool-shell|tool-exec|tool-code|cua[_-]run[_-]code|bash|write-file|edit-file|apply-patch)/i.test(`${String(plugin.id ?? '')} ${String(plugin.name ?? '')}`))
  if (disallowed.length > 0) fail(`preset-deals 不应挂载写文件或 shell 工具：${disallowed.map((plugin) => String(plugin.name ?? '')).join('、')}`)
  const instructions = plugins.filter((plugin) => /agent-instructions/.test(`${String(plugin.id ?? '')} ${String(plugin.name ?? '')}`))
  if (instructions.length > 0) fail('preset-deals 不得启用 agent-instructions：工作区 AGENTS.md/CLAUDE.md 不能成为角色指令')
}

function checkManifest(root: string, bundleDir: string, fail: (msg: string) => void): void {
  const manifest = readJsonRecord(root, join(bundleDir, 'package.json'), fail)
  if (manifest === null) return
  if (typeof manifest.name !== 'string' || !/^@local\/[a-z0-9-]+$/.test(manifest.name)) fail('bundle package name 必须是 @local/<kebab-case>')
  if (manifest.type !== 'module') fail('bundle 必须是 type: module')
  if (typeof manifest.main !== 'string' || manifest.main.trim() === '') fail('bundle 必须声明 main')
  const engines = isRecord(manifest.engines) ? manifest.engines : null
  if (typeof engines?.dsh !== 'string' || engines.dsh === '') fail('bundle 必须声明 engines.dsh')
  if (typeof engines?.node !== 'string' || engines.node === '') fail('bundle 必须声明 engines.node')
  const dsh = isRecord(manifest.dsh) ? manifest.dsh : null
  const bundle = dsh && isRecord(dsh.bundle) ? dsh.bundle : null
  const patchValue = bundle?.patch
  const patchList = Array.isArray(patchValue) ? patchValue : typeof patchValue === 'string' ? [patchValue] : []
  if (patchList.length === 0) fail('bundle 必须声明 dsh.bundle.patch')
  for (const entry of patchList) {
    if (!existsSync(join(bundleDir, String(entry)))) fail(`dsh.bundle.patch 指向不存在的文件：${String(entry)}`)
  }
  const client = dsh && isRecord(dsh.client) ? dsh.client : null
  if (client?.platform !== 'web') fail('bundle 必须声明 dsh.client.platform = web')
  const injectList = Array.isArray(client?.inject) ? client.inject : []
  for (const dependency of [
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-layout',
    '@deepseek-ai/dsh-client-ui-sidebar',
    '@deepseek-ai/dsh-client-ui-commands',
    '@deepseek-ai/dsh-client-ui-action-cards',
  ]) {
    if (!injectList.includes(dependency)) fail(`dsh.client.inject 缺少 ${dependency}`)
  }
  const validateExportTarget = (subpath: string, target: unknown): void => {
    if (typeof target === 'string') {
      if (target.includes('*')) return
      const resolved = resolve(bundleDir, target)
      const rel = relative(bundleDir, resolved)
      if (rel === '..' || rel.startsWith('../') || rel.startsWith('..\\') || isAbsolute(rel)) {
        fail(`exports['${subpath}'] 指向包目录之外：${target}`)
        return
      }
      if (target.startsWith('./lib/') && target.endsWith('.js')) {
        const source = resolve(bundleDir, 'src', target.slice('./lib/'.length).replace(/\.js$/, '.ts'))
        if (!existsSync(source)) fail(`exports['${subpath}'] 对应的 TypeScript 源文件不存在：${relative(bundleDir, source)}`)
      } else if (!existsSync(resolved)) {
        fail(`exports['${subpath}'] 指向不存在的文件：${target}`)
      }
      return
    }
    if (Array.isArray(target)) {
      target.forEach((item, index) => validateExportTarget(`${subpath}[${index}]`, item))
      return
    }
    if (isRecord(target)) {
      for (const [condition, nested] of Object.entries(target)) {
        validateExportTarget(`${subpath}.${condition}`, nested)
      }
    }
  }
  const exportsObj = isRecord(manifest.exports) ? manifest.exports : {}
  for (const [subpath, target] of Object.entries(exportsObj)) {
    validateExportTarget(subpath, target)
  }
  for (const patchEntry of patchList) {
    const cleanPatch = String(patchEntry).replace(/^\.\//, '')
    const exportKey = `./${cleanPatch}`
    if (!Object.hasOwn(exportsObj, exportKey)) {
      fail(`bundle exports 缺少 dsh.bundle.patch 声明条目 ${exportKey}`)
    }
  }
  const dshDir = resolveInstalledDshPackageDir()
  for (const dep of injectList) {
    if (typeof dep !== 'string' || !/^@[a-z0-9-]+\/[a-z0-9-]+$/.test(dep)) {
      fail(`dsh.client.inject 包含非法包名：${String(dep)}`)
      continue
    }
    if (dshDir !== null && !existsSync(join(dshDir, 'node_modules', ...dep.split('/'), 'package.json'))) {
      fail(`dsh.client.inject 声明的包在已安装 DSH 中不存在：${dep}`)
    }
  }
  for (const required of ['.', './client', './tools']) {
    const value = exportsObj[required]
    const present = (typeof value === 'string' && value !== '') || isRecord(value) || (Array.isArray(value) && value.length > 0)
    if (!present) fail(`bundle exports 缺少 ${required}`)
  }
  if (typeof manifest.main === 'string') {
    if (manifest.main.startsWith('./lib/') && manifest.main.endsWith('.js')) {
      const source = resolve(bundleDir, 'src', manifest.main.slice('./lib/'.length).replace(/\.js$/, '.ts'))
      if (!existsSync(source)) fail(`main 对应的 TypeScript 源文件不存在：${relative(bundleDir, source)}`)
    } else if (!existsSync(resolve(bundleDir, manifest.main))) {
      fail(`bundle main 指向不存在的文件：${manifest.main}`)
    }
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
    if (!existsSync(join(bundleDir, required))) fail(`bundle 缺少 ${required}`)
  }
  const manifestFiles = Array.isArray(manifest.files) ? manifest.files : []
  for (const entry of manifestFiles) {
    if (typeof entry === 'string' && entry.includes('*')) {
      if (entry !== 'locale/*.json') fail(`manifest.files 禁止除 locale/*.json 外的通配符：${entry}`)
      continue
    }
    if (typeof entry === 'string' && entry.startsWith('!')) {
      if (!existsSync(join(bundleDir, entry.slice(1)))) fail(`manifest.files 排除条目不指向存在的文件：${entry}`)
      continue
    }
    if (entry === 'lib') {
      if (!existsSync(join(bundleDir, 'tsconfig.build.json'))) fail('bundle 声明了 lib 构建产物，但缺少 tsconfig.build.json')
      continue
    }
    if (!existsSync(join(bundleDir, String(entry)))) fail(`manifest.files 指向不存在的条目：${String(entry)}`)
  }
  const files = manifestFiles.map(String)
  if (!files.some((entry) => entry === 'presets' || entry.startsWith('presets/'))) fail('manifest.files 必须包含 presets')
  if (!files.some((entry) => entry === 'archetypes')) fail('manifest.files 必须包含纯目录 archetypes')
  if (!files.some((entry) => entry === 'locale' || entry.startsWith('locale/'))) fail('manifest.files 必须包含 locale')
  if (!files.some((entry) => entry === 'cordis.patch.yml' || entry === './cordis.patch.yml')) fail('manifest.files 必须包含 cordis.patch.yml')
  validateBundlePatches(root, manifest, fail)
  const icon = join(bundleDir, 'icon.svg')
  if (existsSync(icon)) {
    const size = statSync(icon).size
    const svg = readText(icon) ?? ''
    if (size > 256 * 1024) fail('icon.svg 超过 256 KiB')
    if (!svg.includes('<svg') || !svg.includes('</svg>')) fail('icon.svg 不是完整 SVG')
    if (/<script|onload=|onerror=|<foreignObject/i.test(svg)) fail('icon.svg 含有不允许的脚本/外链元素')
  }
}

function checkLocales(root: string, bundleDir: string, fail: (msg: string) => void): void {
  const en = readJsonRecord(root, join(bundleDir, 'locale/en.json'), fail)
  const zh = readJsonRecord(root, join(bundleDir, 'locale/zh.json'), fail)
  if (en === null || zh === null) return
  const enMeta = isRecord(en.meta) ? en.meta : null
  const zhMeta = isRecord(zh.meta) ? zh.meta : null
  if (typeof enMeta?.title !== 'string' || enMeta.title === '') fail('locale/en.json 缺少 meta.title')
  if (typeof enMeta?.description !== 'string' || enMeta.description === '') fail('locale/en.json 缺少 meta.description')
  if (typeof zhMeta?.title !== 'string' || zhMeta.title === '') fail('locale/zh.json 缺少 meta.title')
  if (typeof zhMeta?.description !== 'string' || zhMeta.description === '') fail('locale/zh.json 缺少 meta.description')
  if (enMeta?.title === zhMeta?.title) fail('en/zh 的 meta.title 不应相同')
}

function checkSkills(bundleDir: string, fail: (msg: string) => void): void {
  const skillsDir = join(bundleDir, 'presets', 'deals', 'skills')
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
    const text = readText(file)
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
    const fields: unknown = document.toJS()
    if (!isRecord(fields)) {
      fail(`${name}/SKILL.md frontmatter 必须是映射`)
      continue
    }
    if (fields.name !== name) fail(`${name}/SKILL.md 的 name 必须等于目录名`)
    if (typeof fields.description !== 'string' || fields.description.trim().length < 20) fail(`${name}/SKILL.md 缺少清晰 description`)
    if (Buffer.byteLength(text, 'utf8') > 8192) fail(`${name}/SKILL.md 超过 8 KiB，应拆分或压缩`)
    try {
      assertNoExamWords(text, `presets/deals/skills/${name}/SKILL.md`)
    } catch (error) {
      fail(`skill 含模型可见考场词（请改用业务词；复用 probes/behavior-eval/exam-words.ts assertNoExamWords）：${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

function checkEdges(
  root: string,
  bundleDir: string,
  fail: (msg: string) => void,
  getSpecs: (file: string, text: string) => string[],
): void {
  const entries = walkRepoFiles(root, bundleDir, {
    skippedDirs: DEFAULT_SKIPPED_DIRS,
    predicate: (file) => /\.[cm]?tsx?$/.test(file),
  })
  for (const file of entries) {
    const text = readText(file) ?? ''
    const relativeFile = relative(root, file).replaceAll('\\', '/')
    const isClient = relativeFile.startsWith('packages/dsh-deals-butler/src/client/')
    // Client code gets React from the page's shared module table under this id.
    const allowed = isClient ? new Set(['react']) : new Set<string>()
    const specs = getSpecs(file, text)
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
  const client = readText(join(bundleDir, 'src', 'client', 'index.ts')) ?? ''
  if (!/\bctx\.slots(?:\?\.|\.)inject(?:\?\.)?\(\s*['"]main['"]/.test(client)) fail('client 入口没有注册 main 面板')
  if (!/\bctx\.slots(?:\?\.|\.)inject(?:\?\.)?\(\s*['"]sidebar\.panellist['"]/.test(client)) fail('client 入口没有注册侧栏入口')
  if (/require\(['"]@deepseek-ai\//.test(client)) fail('client 入口不得直接 require Harness Client 包')
  if (/<script|onload=|onerror=/.test(client)) fail('client 入口不得注入脚本')
  if (/window\.__ModuleLoader__\.load/.test(client) === false) fail('client 入口缺少模块加载入口')
}

function checkPhase2NativeAndCompanion(
  root: string,
  bundleDir: string,
  fail: (msg: string) => void,
  getSpecs: (file: string, text: string) => string[],
): void {
  const hostText = readText(join(bundleDir, 'src', 'host', 'index.ts')) ?? ''
  if (!hostText.includes("'dealsArchetypes'") || !hostText.includes('createArchetypeRegistry')) {
    fail('packages/dsh-deals-butler/src/host/index.ts 必须提供 dealsArchetypes 服务')
  }
  if (!hostText.includes('DEALS_ACTION_CARD_ACTION') || !hostText.includes('dealsActionCardDetailsSchema')) {
    fail('packages/dsh-deals-butler/src/host/index.ts 必须注册 DEALS_ACTION_CARD_ACTION 确认卡')
  }

  for (const srcRoot of [join(bundleDir, 'src'), join(root, 'packages', 'dsh-deals-companion-template', 'src')]) {
    if (!isDir(srcRoot)) continue
    const files = walkRepoFiles(root, srcRoot, {
      skippedDirs: DEFAULT_SKIPPED_DIRS,
      predicate: (candidate) => /\.[cm]?tsx?$/.test(candidate),
    })
    for (const file of files) {
      const text = readText(file) ?? ''
      const rel = relative(root, file).replaceAll('\\', '/')
      for (const spec of getSpecs(file, text)) {
        if (spec === 'zod' || spec.startsWith('zod/')) {
          fail(`${rel} 禁止引入外部 zod 依赖（请用鸭子类型 safeParse）`)
        }
        if (
          (rel.endsWith('/src/engine/action-card-contract.ts')
            || rel.endsWith('/src/engine/i18n-codes.ts')
            || rel.endsWith('/src/engine/ledger/contract.ts')
            || rel.endsWith('/src/engine/workflow/contract.ts')
            || rel.endsWith('/src/engine/deal-clause-text.ts')
            || rel.endsWith('/src/engine/workflow-audit-core.ts')
            || rel.endsWith('/src/client/session-store/index.ts')
            || rel.endsWith('/src/client/deal-command-ui.ts')
            || rel.endsWith('/src/client/action-card-view.ts'))
          && spec.startsWith('node:')
        ) {
          fail(`${rel} 是浏览器安全模块，不得引入 Node 内置模块：${spec}`)
        }
      }
    }
  }

  const companionDir = join(root, 'packages', 'dsh-deals-companion-template')
  if (!existsSync(companionDir) || lstatSync(companionDir).isSymbolicLink() || !isDir(companionDir)) {
    fail('缺少或非法 Layer 2 伴生 Bundle 模板目录 packages/dsh-deals-companion-template')
    return
  }
  const compManifest = readJsonRecord(root, join(companionDir, 'package.json'), fail)
  if (compManifest) {
    if (compManifest.private !== true) fail('伴生模板 package.json 必须设置 private: true')
    if (compManifest.type !== 'module') fail('伴生模板 package.json 必须是 type: module')
    if (typeof compManifest.license !== 'string' || compManifest.license.trim() === '') {
      fail('伴生模板 package.json 必须声明 license')
    }
    const compScripts = isRecord(compManifest.scripts) ? compManifest.scripts : null
    if (typeof compScripts?.prepack !== 'string' || compScripts.prepack.trim() === '') {
      fail('伴生模板 package.json 必须声明 scripts.prepack 构建钩子')
    }
    const compEngines = isRecord(compManifest.engines) ? compManifest.engines : null
    if (typeof compEngines?.dsh !== 'string' || compEngines.dsh.trim() === '') {
      fail('伴生模板 package.json 必须声明 engines.dsh')
    }
    if (typeof compEngines?.node !== 'string' || compEngines.node.trim() === '') {
      fail('伴生模板 package.json 必须声明 engines.node')
    }
    if (!Array.isArray(compManifest.files) || compManifest.files.length === 0) {
      fail('伴生模板 package.json 必须声明 files 数组')
    } else {
      const compFiles = new Set(compManifest.files.map((item) => String(item)))
      if (!compFiles.has('lib')) fail('伴生模板 package.json files 必须包含 "lib"')
      if (!compFiles.has('cordis.patch.yml')) fail('伴生模板 package.json files 必须包含 "cordis.patch.yml"')
    }
    if (!isRecord(compManifest.exports) || !Object.hasOwn(compManifest.exports, '.')) {
      fail('伴生模板 package.json 必须声明 exports["."]')
    }
    if (compManifest.dependencies !== undefined && (!isRecord(compManifest.dependencies) || Object.keys(compManifest.dependencies).length > 0)) {
      fail('伴生模板不得声明运行时 npm dependencies')
    }
    const compDsh = isRecord(compManifest.dsh) ? compManifest.dsh : null
    const compBundle = compDsh && isRecord(compDsh.bundle) ? compDsh.bundle : null
    const rawPatch = compBundle?.patch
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
      if (!existsSync(tsSrc)) fail(`伴生模板 main 缺少对应 TS 源文件：${relative(root, tsSrc)}`)
    }
  }
  const forbiddenOverrideIds = new Set(['preset-deals', 'deals-butler', 'deals-tools', 'action-cards'])
  const compPatch = parseYamlPatch(root, 'packages/dsh-deals-companion-template/cordis.patch.yml', fail)
  if (compPatch) {
    for (const row of compPatch) {
      if (!isRecord(row)) continue
      const candidates = Array.isArray(row.insert) ? row.insert : [row]
      for (const entry of candidates) {
        if (isRecord(entry) && (forbiddenOverrideIds.has(String(entry.id ?? '')) || entry.name === '@deepseek-ai/dsh-agent-preset')) {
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
    const compFiles = walkRepoFiles(root, compSrcDir, {
      skippedDirs: DEFAULT_SKIPPED_DIRS,
      predicate: (candidate) => /\.[cm]?tsx?$/.test(candidate),
    })
    for (const file of compFiles) {
      const text = readText(file) ?? ''
      const rel = relative(root, file).replaceAll('\\', '/')
      for (const spec of getSpecs(file, text)) {
        if (spec.startsWith('.') || spec.startsWith('node:')) continue
        fail(`${rel} 引用了未声明的外部运行时模块：${spec}`)
      }
    }
  }
  // Reject symlinks anywhere inside the companion template directory.
  const stack = [companionDir]
  while (stack.length > 0) {
    const cur = stack.pop()
    if (!cur) break
    for (const entry of readdirSync(cur, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'lib') continue
      const full = join(cur, entry.name)
      const st = lstatSync(full)
      if (st.isSymbolicLink()) fail(`伴生模板禁止符号链接：${relative(root, full)}`)
      else if (st.isDirectory()) stack.push(full)
    }
  }
}

function staticStringValue(expr: ts.Expression): string | null {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text
  }
  if (ts.isTemplateExpression(expr)) {
    return [expr.head.text, ...expr.templateSpans.map((span) => span.literal.text)].join('')
  }
  if (
    ts.isCallExpression(expr)
    && ts.isPropertyAccessExpression(expr.expression)
    && expr.expression.name.text === 'join'
    && ts.isArrayLiteralExpression(expr.expression.expression)
  ) {
    const sep = expr.arguments[0] ? (staticStringValue(expr.arguments[0]) ?? '') : ','
    const parts: string[] = []
    for (const el of expr.expression.expression.elements) {
      if (ts.isSpreadElement(el)) continue
      const part = staticStringValue(el)
      if (part !== null) parts.push(part)
    }
    return parts.join(sep)
  }
  return null
}

function extractStaticStringConstants(source: string, fileName: string, names: ReadonlySet<string>): Array<readonly [string, string]> {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const out: Array<readonly [string, string]> = []
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && names.has(node.name.text) && node.initializer) {
      const val = staticStringValue(node.initializer)
      if (val !== null) out.push([node.name.text, val])
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

function collectStringLiteralsInSubtree(root: ts.Node, out: string[]): void {
  const walk = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      out.push(node.text)
      return
    }
    if (ts.isTemplateExpression(node)) {
      out.push(node.head.text)
      for (const span of node.templateSpans) {
        walk(span.expression)
        out.push(span.literal.text)
      }
      return
    }
    ts.forEachChild(node, walk)
  }
  walk(root)
}

function checkExtractedText(text: string, label: string, fail: (msg: string) => void): void {
  try {
    assertNoExamWords(text, label)
  } catch (error) {
    fail(`模型可见常量含考场词：${error instanceof Error ? error.message : String(error)}`)
  }
}

function extractReadToolDescriptions(source: string, fileName: string): { readonly count: number; readonly items: Array<readonly [string, string]> } {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  let count = 0
  const items: Array<readonly [string, string]> = []

  const collectPropDescriptions = (obj: ts.ObjectLiteralExpression, prefix: string): void => {
    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) continue
      const key = ts.isIdentifier(prop.name) ? prop.name.text : (ts.isStringLiteral(prop.name) ? prop.name.text : '')
      if (key === 'description') {
        const texts: string[] = []
        collectStringLiteralsInSubtree(prop.initializer, texts)
        for (const t of texts) items.push([`${prefix}.description`, t])
      } else if (ts.isObjectLiteralExpression(prop.initializer)) {
        collectPropDescriptions(prop.initializer, `${prefix}.${key}`)
      }
    }
  }

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node)
      && ts.isIdentifier(node.expression)
      && node.expression.text === 'readTool'
      && node.arguments.length >= 1
      && ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      count += 1
      const obj = node.arguments[0]
      let toolName = `readTool#${count}`
      for (const prop of obj.properties) {
        if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name) && prop.name.text === 'name' && ts.isStringLiteral(prop.initializer)) {
          toolName = prop.initializer.text
        }
      }
      for (const prop of obj.properties) {
        if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) continue
        if (prop.name.text === 'description') {
          const texts: string[] = []
          collectStringLiteralsInSubtree(prop.initializer, texts)
          for (const t of texts) items.push([`${toolName}.description`, t])
        } else if (prop.name.text === 'parameters' && ts.isObjectLiteralExpression(prop.initializer)) {
          collectPropDescriptions(prop.initializer, `${toolName}.parameters`)
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return { count, items }
}

function extractStatusGuidanceStrings(source: string, fileName: string): string[] {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const out: string[] = []
  const visit = (node: ts.Node): void => {
    if (
      (ts.isPropertyAssignment(node) || ts.isVariableDeclaration(node))
      && ((ts.isIdentifier(node.name) && node.name.text === 'statusGuidance') || (ts.isStringLiteral(node.name) && node.name.text === 'statusGuidance'))
      && node.initializer
    ) {
      collectStringLiteralsInSubtree(node.initializer, out)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

function extractNamedFunctionStrings(
  source: string,
  fileName: string,
  matchFn: (name: string, isExported: boolean) => boolean,
): { readonly fnCount: number; readonly items: Array<readonly [string, string]> } {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  let fnCount = 0
  const items: Array<readonly [string, string]> = []
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) {
      const isExported = Boolean(node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
      if (matchFn(node.name.text, isExported)) {
        fnCount += 1
        const texts: string[] = []
        collectStringLiteralsInSubtree(node.body, texts)
        for (const t of texts) items.push([node.name.text, t])
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return { fnCount, items }
}

function checkModelVisibleToolConstants(bundleDir: string, fail: (msg: string) => void): void {
  const targets: ReadonlyArray<{ readonly rel: string; readonly names: ReadonlySet<string> }> = [
    { rel: 'src/tools/deal-command.ts', names: new Set(['OPAQUE_CARD_DESC', 'CARD_SKILL_BODY']) },
    { rel: 'src/tools/archetype-skill-provider.ts', names: new Set(['OPAQUE_RESOURCE_DESC']) },
    { rel: 'src/tools/tooling.ts', names: new Set(['SUBAGENT_PERSONA_PREFIX']) },
  ]
  for (const target of targets) {
    const abs = join(bundleDir, target.rel)
    const source = readText(abs)
    if (source === null) {
      fail(`缺少模型可见常量文件：${target.rel}`)
      continue
    }
    const extracted = extractStaticStringConstants(source, target.rel, target.names)
    const foundNames = new Set(extracted.map(([name]) => name))
    for (const requiredName of target.names) {
      if (!foundNames.has(requiredName)) {
        fail(`模型可见常量缺失或已重命名：${target.rel} ${requiredName}`)
      }
    }
    for (const [name, text] of extracted) {
      checkExtractedText(text, `${target.rel} ${name}`, fail)
    }
  }

  const toolingSrc = readText(join(bundleDir, 'src/tools/tooling.ts'))
  if (toolingSrc !== null) {
    const tools = extractReadToolDescriptions(toolingSrc, 'src/tools/tooling.ts')
    if (tools.count < 8) {
      fail(`src/tools/tooling.ts 仅解析到 ${tools.count} 个 readTool 声明（预期 >= 8）`)
    }
    for (const [label, text] of tools.items) {
      checkExtractedText(text, `src/tools/tooling.ts ${label}`, fail)
    }
  }

  const hostSrc = readText(join(bundleDir, 'src/host/index.ts'))
  if (hostSrc === null) {
    fail('缺少模型可见文案文件：src/host/index.ts')
  } else {
    const guidance = extractStatusGuidanceStrings(hostSrc, 'src/host/index.ts')
    if (guidance.length < 1) {
      fail('src/host/index.ts 未找到 statusGuidance 模型可见提示文案')
    }
    for (const text of guidance) {
      checkExtractedText(text, 'src/host/index.ts statusGuidance', fail)
    }
  }

  const rolePromptSrc = readText(join(bundleDir, 'src/engine/workflow/lib/role-prompt.ts'))
  if (rolePromptSrc === null) {
    fail('缺少模型可见提示文件：src/engine/workflow/lib/role-prompt.ts')
  } else {
    const promptRes = extractNamedFunctionStrings(rolePromptSrc, 'src/engine/workflow/lib/role-prompt.ts', (name) => name === 'buildRoleTaskPrompt')
    if (promptRes.fnCount < 1) {
      fail('src/engine/workflow/lib/role-prompt.ts 未找到 buildRoleTaskPrompt 函数')
    }
    for (const [name, text] of promptRes.items) {
      checkExtractedText(text, `src/engine/workflow/lib/role-prompt.ts ${name}`, fail)
    }
  }

  const clauseTextSrc = readText(join(bundleDir, 'src/engine/deal-clause-text.ts'))
  if (clauseTextSrc === null) {
    fail('缺少模型可见条款文案文件：src/engine/deal-clause-text.ts')
  } else {
    const clauseRes = extractNamedFunctionStrings(
      clauseTextSrc,
      'src/engine/deal-clause-text.ts',
      (name, isExported) => isExported && (name === 'formatDealClauseZh' || name === 'buildDealMustNegotiateText'),
    )
    if (clauseRes.fnCount < 2) {
      fail(`src/engine/deal-clause-text.ts 仅解析到 ${clauseRes.fnCount} 个导出文案函数（预期 >= 2）`)
    }
    for (const [name, text] of clauseRes.items) {
      checkExtractedText(text, `src/engine/deal-clause-text.ts ${name}`, fail)
    }
  }

  const renderSrc = readText(join(bundleDir, 'src/tools/render.ts'))
  if (renderSrc === null) {
    fail('缺少模型可见渲染文件：src/tools/render.ts')
  } else {
    const renderRes = extractNamedFunctionStrings(
      renderSrc,
      'src/tools/render.ts',
      (name, isExported) => isExported && (name.startsWith('render') || name === 'buildDealMustNegotiateText'),
    )
    if (renderRes.fnCount < 8) {
      fail(`src/tools/render.ts 仅解析到 ${renderRes.fnCount} 个导出 render*/buildDealMustNegotiateText 函数（预期 >= 8）`)
    }
    for (const [name, text] of renderRes.items) {
      checkExtractedText(text, `src/tools/render.ts ${name}`, fail)
    }
  }
}

export function verifyBundle(root: string): string[] {
  const problems: string[] = []
  const fail = (msg: string): void => { problems.push(msg) }
  const specCache = new Map<string, string[]>()
  const getSpecs = (file: string, text: string): string[] => {
    const cached = specCache.get(file)
    if (cached !== undefined) return cached
    const specs = moduleSpecifiers(text, file)
    specCache.set(file, specs)
    return specs
  }
  const bundleDir = join(root, 'packages', 'dsh-deals-butler')
  checkManifest(root, bundleDir, fail)
  checkLocales(root, bundleDir, fail)
  checkSkills(bundleDir, fail)
  checkEdges(root, bundleDir, fail, getSpecs)
  checkPhase2NativeAndCompanion(root, bundleDir, fail, getSpecs)
  checkModelVisibleToolConstants(bundleDir, fail)
  return problems
}
