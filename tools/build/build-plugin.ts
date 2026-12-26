#!/usr/bin/env node
/**
 * Build `@local/dsh-deals-butler` without adding any runtime npm dependencies:
 * 1. Compile host/tools/engine modules via `tsc -p packages/dsh-deals-butler/tsconfig.build.json`.
 * 2. Bundle `src/client/index.ts` and any relative TS helper modules it imports
 *    (including zero-dependency `src/engine/*-core.ts` modules) into a single
 *    classic-script `lib/client/index.js` loaded by `window.__ModuleLoader__.load`.
 *    Only `react` may be requested from the host module loader.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

interface TsNode {
  pos?: number
  end?: number
  name?: TsNode
  moduleSpecifier?: TsNode
  importClause?: { isTypeOnly?: boolean }
  isTypeOnly?: boolean
  expression?: TsNode
  arguments?: readonly TsNode[]
  parameters?: readonly TsNode[]
  body?: TsNode & { pos?: number; end?: number; getStart?: (sf?: TsNode) => number }
  initializer?: TsNode
  text?: string
  getStart?: (sf?: TsNode) => number
}

interface TsApi {
  ScriptTarget: { ES2022: number }
  ScriptKind: { JS: number }
  ModuleKind: { CommonJS: number }
  DiagnosticCategory: { Error: number }
  transpileModule(
    source: string,
    options: Record<string, unknown>,
  ): { outputText: string; diagnostics?: { category: number; messageText: unknown }[] }
  createSourceFile(fileName: string, sourceText: string, languageVersion: number, setParentNodes?: boolean, scriptKind?: number): TsNode
  isImportDeclaration(node: TsNode): boolean
  isExportDeclaration(node: TsNode): boolean
  isStringLiteral(node: TsNode): boolean
  isNoSubstitutionTemplateLiteral(node: TsNode): boolean
  isCallExpression(node: TsNode): boolean
  isIdentifier(node: TsNode): boolean
  isMethodDeclaration(node: TsNode): boolean
  isPropertyAssignment(node: TsNode): boolean
  isFunctionExpression(node: TsNode): boolean
  isArrowFunction(node: TsNode): boolean
  isBlock(node: TsNode): boolean
  isObjectLiteralExpression(node: TsNode): boolean
  forEachChild(node: TsNode, cb: (child: TsNode) => void): void
}

const require = createRequire(import.meta.url)
const ts = require('typescript') as TsApi

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const BUNDLE_DIR = join(REPO_ROOT, 'packages', 'dsh-deals-butler')
const SRC_DIR = join(BUNDLE_DIR, 'src')
const CLIENT_ENTRY = join(SRC_DIR, 'client', 'index.ts')
const LIB_DIR = join(BUNDLE_DIR, 'lib')
const CLIENT_OUT_DIR = join(LIB_DIR, 'client')
const CLIENT_OUT = join(CLIENT_OUT_DIR, 'index.js')
const ALLOWED_EXTERNAL = new Set(['react'])

const GENERATED_LIB_SUBDIRS = ['host', 'engine', 'tools'] as const
const GENERATED_ARTIFACT_SUFFIXES = ['.js', '.js.map', '.d.ts', '.d.ts.map']

function cleanStaleArtifactsInDir(dir: string): void {
  const entries = readdirSync(dir)
  for (const name of entries) {
    const child = join(dir, name)
    const st = lstatSync(child)
    if (st.isSymbolicLink()) {
      throw new Error(`build-plugin: refusing symlink inside generated lib directory: ${relative(REPO_ROOT, child)}`)
    }
    if (st.isDirectory()) {
      cleanStaleArtifactsInDir(child)
      if (readdirSync(child).length === 0) rmSync(child, { recursive: true, force: true })
      continue
    }
    if (st.isFile() && GENERATED_ARTIFACT_SUFFIXES.some((suffix) => name.endsWith(suffix))) {
      rmSync(child, { force: true })
    }
  }
}

function cleanGeneratedLibDirs(): void {
  const libRoot = resolve(LIB_DIR)
  if (!existsSync(libRoot)) return
  if (lstatSync(libRoot).isSymbolicLink()) {
    throw new Error(`build-plugin: refusing to clean symlinked lib directory: ${libRoot}`)
  }
  for (const sub of GENERATED_LIB_SUBDIRS) {
    const targetDir = resolve(libRoot, sub)
    if (targetDir !== join(libRoot, sub) || !targetDir.startsWith(`${libRoot}${sep}`)) {
      throw new Error(`build-plugin: refusing to clean path outside lib/: ${targetDir}`)
    }
    if (!existsSync(targetDir)) continue
    if (lstatSync(targetDir).isSymbolicLink()) {
      throw new Error(`build-plugin: refusing to clean symlinked subdirectory: ${targetDir}`)
    }
    cleanStaleArtifactsInDir(targetDir)
  }
}

function runTsc(): void {
  const tscBin = join(REPO_ROOT, 'node_modules', 'typescript', 'bin', 'tsc')
  const result = spawnSync(
    process.execPath,
    [tscBin, '-p', join(BUNDLE_DIR, 'tsconfig.build.json')],
    { cwd: REPO_ROOT, encoding: 'utf8', stdio: 'inherit' },
  )
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

function collectRuntimeImports(filePath: string, sourceText: string): string[] {
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.ES2022)
  const specs: string[] = []
  const visit = (node: TsNode): void => {
    if (ts.isImportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!node.importClause?.isTypeOnly && typeof node.moduleSpecifier.text === 'string') {
        specs.push(node.moduleSpecifier.text)
      }
      return
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!node.isTypeOnly && typeof node.moduleSpecifier.text === 'string') {
        specs.push(node.moduleSpecifier.text)
      }
      return
    }
    if (
      ts.isCallExpression(node)
      && node.expression
      && ts.isIdentifier(node.expression)
      && node.expression.text === 'require'
      && node.arguments
      && node.arguments.length === 1
      && ts.isStringLiteral(node.arguments[0])
      && typeof node.arguments[0].text === 'string'
    ) {
      specs.push(node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return specs
}

function assertInsideSrcDir(absPath: string, label: string): string {
  const lst = lstatSync(absPath)
  if (lst.isSymbolicLink()) {
    throw new Error(`Client bundle refuses symlinked source ${label}: ${relative(REPO_ROOT, absPath)}`)
  }
  const realSrc = realpathSync(SRC_DIR)
  const realTarget = realpathSync(absPath)
  if (realTarget !== realSrc && !realTarget.startsWith(`${realSrc}${sep}`)) {
    throw new Error(`Client bundle refuses source escaping src/: ${label} -> ${realTarget}`)
  }
  return realTarget
}

function resolveLocalModule(fromFile: string, specifier: string): string {
  const base = resolve(dirname(fromFile), specifier)
  const candidates = [
    base,
    `${base}.ts`,
    base.replace(/\.js$/, '.ts'),
    join(base, 'index.ts'),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate) && candidate.endsWith('.ts')) {
      return assertInsideSrcDir(candidate, specifier)
    }
  }
  throw new Error(`Client bundle: cannot resolve relative import "${specifier}" from ${relative(REPO_ROOT, fromFile)}`)
}

function moduleKey(absPath: string): string {
  return `./${relative(SRC_DIR, absPath).split(sep).join('/')}`
}

function transpileCommonJs(absPath: string, sourceText: string): string {
  const result = ts.transpileModule(sourceText, {
    fileName: absPath,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      strict: true,
      esModuleInterop: true,
      verbatimModuleSyntax: false,
      rewriteRelativeImportExtensions: false,
    },
  })
  const errors = (result.diagnostics ?? []).filter((d) => d.category === ts.DiagnosticCategory.Error)
  if (errors.length > 0) {
    throw new Error(`Client bundle compile error in ${relative(REPO_ROOT, absPath)}: ${JSON.stringify(errors)}`)
  }
  return result.outputText.trim()
}

function rewriteRequires(code: string, fromFile: string, helperCall: string): string {
  const sf = ts.createSourceFile(fromFile, code, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS)
  const replacements: Array<{ start: number; end: number; text: string }> = []
  const visit = (node: TsNode): void => {
    if (
      ts.isCallExpression(node)
      && node.expression
      && ts.isIdentifier(node.expression)
      && node.expression.text === 'require'
      && node.arguments
      && node.arguments.length === 1
    ) {
      const arg = node.arguments[0]
      if ((ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) && typeof arg.text === 'string') {
        const spec = arg.text
        if (!spec.startsWith('.')) {
          if (!ALLOWED_EXTERNAL.has(spec)) {
            throw new Error(`Client bundle forbids external require("${spec}") in ${relative(REPO_ROOT, fromFile)}`)
          }
        } else {
          const target = resolveLocalModule(fromFile, spec)
          const argStart = arg.getStart?.(sf) ?? arg.pos ?? 0
          const argEnd = arg.end ?? argStart
          const nodeStart = node.getStart?.(sf) ?? node.pos ?? 0
          const nodeEnd = node.end ?? nodeStart
          const rawArg = code.slice(argStart, argEnd)
          const quote = rawArg[0] === "'" || rawArg[0] === '"' ? rawArg[0] : '"'
          replacements.push({
            start: nodeStart,
            end: nodeEnd,
            text: `${helperCall}(${quote}${moduleKey(target)}${quote})`,
          })
          return
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  if (replacements.length === 0) return code
  let out = code
  replacements.sort((a, b) => b.start - a.start)
  for (const r of replacements) {
    out = out.slice(0, r.start) + r.text + out.slice(r.end)
  }
  return out
}

function collectGraph(entry: string): { order: string[]; sources: Map<string, string> } {
  const visited = new Set<string>()
  const order: string[] = []
  const sources = new Map<string, string>()

  const visit = (file: string): void => {
    if (visited.has(file)) return
    visited.add(file)
    const text = readFileSync(file, 'utf8')
    sources.set(file, text)
    const specs = collectRuntimeImports(file, text)
    for (const spec of specs) {
      if (spec.startsWith('node:')) {
        throw new Error(`Client bundle cannot include Node built-in "${spec}" (imported from ${relative(REPO_ROOT, file)})`)
      }
      if (!spec.startsWith('.')) {
        if (!ALLOWED_EXTERNAL.has(spec)) {
          throw new Error(`Client bundle forbids external import "${spec}" (imported from ${relative(REPO_ROOT, file)})`)
        }
        continue
      }
      visit(resolveLocalModule(file, spec))
    }
    order.push(file)
  }

  visit(entry)
  return { order, sources }
}

function injectHostRequireCaptureAst(fileName: string, entryJs: string): string {
  const sf = ts.createSourceFile(fileName, entryJs, ts.ScriptTarget.ES2022, true)
  const insertions: Array<{ pos: number; text: string }> = []
  const visit = (node: TsNode): void => {
    if (
      ts.isCallExpression(node)
      && node.arguments
      && node.arguments.length >= 1
      && ts.isObjectLiteralExpression(node.arguments[0])
      && node.expression?.text === undefined
    ) {
      const exprText = typeof node.expression?.pos === 'number' && typeof node.expression?.end === 'number'
        ? entryJs.slice(node.expression.pos, node.expression.end).trim()
        : ''
      if (exprText.endsWith('__ModuleLoader__.load')) {
        ts.forEachChild(node.arguments[0], (prop) => {
          const propName = prop.name?.text ?? ''
          if (propName !== 'factory') return
          let fnNode: TsNode | undefined
          if (ts.isMethodDeclaration(prop)) fnNode = prop
          else if (ts.isPropertyAssignment(prop) && prop.initializer && (ts.isFunctionExpression(prop.initializer) || ts.isArrowFunction(prop.initializer))) {
            fnNode = prop.initializer
          }
          if (!fnNode || !fnNode.body || !ts.isBlock(fnNode.body)) return
          const firstParam = fnNode.parameters?.[0]
          const paramName = firstParam?.name?.text
          if (!paramName || paramName !== 'require') return
          const bodyStart = typeof fnNode.body.pos === 'number' ? fnNode.body.pos : -1
          if (bodyStart < 0) return
          const openBrace = entryJs.indexOf('{', bodyStart)
          if (openBrace >= 0) {
            insertions.push({ pos: openBrace + 1, text: `\n    __dealsHostRequire = ${paramName};` })
          }
        })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  if (insertions.length === 0) {
    throw new Error('build-plugin: failed to locate AST __ModuleLoader__.load({ factory(require) { ... } }) capture target in client entry')
  }
  insertions.sort((a, b) => b.pos - a.pos)
  let out = entryJs
  for (const ins of insertions) {
    out = `${out.slice(0, ins.pos)}${ins.text}${out.slice(ins.pos)}`
  }
  return out
}

function assertSafeClientOutputPaths(): void {
  if (existsSync(LIB_DIR) && lstatSync(LIB_DIR).isSymbolicLink()) {
    throw new Error(`build-plugin: refusing symlinked lib directory: ${LIB_DIR}`)
  }
  try {
    const dirStat = lstatSync(CLIENT_OUT_DIR)
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      throw new Error(`build-plugin: refusing symlinked or non-directory lib/client: ${CLIENT_OUT_DIR}`)
    }
  } catch (error) {
    if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
      throw error
    }
  }
  try {
    const outStat = lstatSync(CLIENT_OUT)
    if (outStat.isSymbolicLink() || !outStat.isFile()) {
      throw new Error(`build-plugin: refusing symlinked or non-file lib/client/index.js: ${CLIENT_OUT}`)
    }
  } catch (error) {
    if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
      throw error
    }
  }
}

function cleanStaleClientFiles(): void {
  if (!existsSync(CLIENT_OUT_DIR)) return
  for (const name of readdirSync(CLIENT_OUT_DIR)) {
    if (name === 'index.js' || !name.endsWith('.js')) continue
    const child = join(CLIENT_OUT_DIR, name)
    if (lstatSync(child).isSymbolicLink()) {
      throw new Error(`build-plugin: refusing symlink inside lib/client: ${child}`)
    }
    rmSync(child, { force: true })
  }
}

function buildClientBundle(): void {
  assertSafeClientOutputPaths()
  assertInsideSrcDir(CLIENT_ENTRY, 'src/client/index.ts')
  const entrySource = readFileSync(CLIENT_ENTRY, 'utf8')
  const entryImports = collectRuntimeImports(CLIENT_ENTRY, entrySource)
  const hasModuleImports = entryImports.some((spec) => spec.startsWith('.'))

  if (!hasModuleImports) {
    cleanStaleClientFiles()
    if (!existsSync(CLIENT_OUT)) {
      throw new Error('build-plugin: client entry has no relative imports and lib/client/index.js is missing')
    }
    return
  }

  const { order, sources } = collectGraph(CLIENT_ENTRY)
  const helpers = order.filter((file) => file !== CLIENT_ENTRY)
  const helperBlocks = helpers.map((file) => {
    const key = moduleKey(file)
    const js = rewriteRequires(transpileCommonJs(file, sources.get(file)!), file, 'require')
    return `  ${JSON.stringify(key)}: function(exports, require, module) {\n${js}\n  }`
  })

  // Note: TypeScript emits top-level `const x_1 = require('./...')` when the entry uses ES imports.
  // Because those top-level requires run BEFORE `factory(require)` is invoked, helper modules must
  // be pure (zero top-level host `require('react')` calls outside functions), OR receive the host
  // require captured when `factory(require)` executes. We wire lazy forwarding via `__dealsHostRequire`
  // using TypeScript AST (immune to comments and template literals).
  const entryRaw = transpileCommonJs(CLIENT_ENTRY, entrySource)
  const entryWithHostCapture = injectHostRequireCaptureAst(CLIENT_ENTRY, entryRaw)
  const safeEntryJs = rewriteRequires(entryWithHostCapture, CLIENT_ENTRY, '__dealsRequire')

  const finalOutput = [
    '// GENERATED by tools/build/build-plugin.ts — do not edit by hand.',
    '(function () {',
    '"use strict";',
    'var __dealsHostRequire = null;',
    'var __dealsMods = {};',
    'var __dealsDefs = {',
    helperBlocks.join(',\n'),
    '};',
    'function __dealsRequire(id) {',
    '  if (Object.prototype.hasOwnProperty.call(__dealsDefs, id)) {',
    '    if (!Object.prototype.hasOwnProperty.call(__dealsMods, id)) {',
    '      var m = { exports: {} };',
    '      __dealsMods[id] = m;',
    '      __dealsDefs[id](m.exports, __dealsRequire, m);',
    '    }',
    '    return __dealsMods[id].exports;',
    '  }',
    '  if (id === "react" && typeof __dealsHostRequire === "function") return __dealsHostRequire(id);',
    '  throw new Error("unexpected bundled client module: " + id);',
    '}',
    'var __dealsEntryMod = { exports: {} };',
    '(function (exports, module) {',
    safeEntryJs,
    '})(__dealsEntryMod.exports, __dealsEntryMod);',
    '})();',
    '',
  ].join('\n')

  new vm.Script(finalOutput, { filename: 'lib/client/index.js' })
  assertSafeClientOutputPaths()
  mkdirSync(CLIENT_OUT_DIR, { recursive: true })
  writeFileSync(CLIENT_OUT, finalOutput, 'utf8')
  cleanStaleClientFiles()
  console.log(`build-plugin: bundled lib/client/index.js (${helpers.length} helper module(s), ${Buffer.byteLength(finalOutput)} bytes)`)
}

cleanGeneratedLibDirs()
runTsc()
buildClientBundle()
