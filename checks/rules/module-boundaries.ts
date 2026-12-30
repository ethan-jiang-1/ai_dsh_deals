#!/usr/bin/env node
/**
 * Zero-dependency TypeScript AST module boundary gate.
 *
 * Enforces ten structural rules deterministically (replacing prose-only rules
 * and avoiding external tools like `dependency-cruiser` or `.cjs` configs):
 *   1. `no-circular-imports`: zero runtime or type-only relative import cycles.
 *   2. `no-star-reexport-barrel`: zero `export * from '...'` barrels in `src/`.
 *   3. `layer-direction-boundary`: strict one-way layer DAG inside `src/`
 *      (`engine -> engine`; `client -> client|engine`; `host -> host|engine`;
 *      `tools -> tools|engine`).
 *   4. `client-transitive-browser-safety`: starting from `src/client/index.ts`,
 *      no runtime edge may transitively reach Node built-ins (`node:*` or bare
 *      `isBuiltin(spec)`, including indirect `require`/`createRequire`/
 *      `import()`/`getBuiltinModule`) or `src/host/` / `src/tools/`. Type-only
 *      `import type` edges remain permitted.
 *   5. `tools-no-probe-import`: `tools/` may never import from `probes/`.
 *   6. `package-src-containment`: files inside `packages/<pkg>/src/` may only
 *      import relative targets inside their own `packages/<pkg>/src/`.
 *   7. `tests-folder-is-private`: non-test code (`packages/`, `checks/`,
 *      `tools/`, `probes/`, `benchmarks/`) may never import from `tests/`.
 *   8. `deep-module-entrypoint-boundary`: once a domain folder adopts a private
 *      `lib/` subtree (`packages/<pkg>/src/<layer>/<domain>/lib/**`), external
 *      non-test modules outside `<domain>/` may only import its top-level
 *      public entrypoint files (never `<domain>/lib/**`).
 *   9. `deep-module-tests-through-entrypoints`: `tests/` files may not import
 *      deep into any `packages/<pkg>/src/<layer>/<domain>/lib/**` private file.
 *  10. `ai-first-file-length-budget`: non-declaration `.ts` files inside any
 *      deep-module `lib/` subtree must stay <= 800 lines (split by Divergent
 *      Change into cohesive 200-600 line files).
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { moduleSpecifiers } from '../lib/module-specifiers.ts'
import { walkTsFiles } from '../lib/shared-fs.ts'

interface RawParsedSpecifiers {
  readonly specifiers: readonly { readonly spec: string; readonly typeOnly: boolean; readonly line: number }[]
  readonly starBarrels: readonly { readonly spec: string; readonly line: number }[]
}

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const RAW_PARSE_CACHE_MAX = 2048
const rawParseCache = new Map<string, RawParsedSpecifiers>()
const SCAN_ROOTS = [
  'packages/dsh-deals-butler/src',
  'packages/dsh-deals-companion-template/src',
  'checks',
  'tools',
  'probes',
  'benchmarks',
] as const

const SRC_PREFIX = 'packages/dsh-deals-butler/src/'
const CLIENT_ENTRY_REL = 'packages/dsh-deals-butler/src/client/index.ts'
const DEEP_MODULE_LIB_RE = /^(packages\/[^/]+\/src\/(?:engine|client|host|tools)\/[^/]+)\/lib\/.+$/
const DEEP_MODULE_LIB_MAX_LINES = 800

function deepModuleLibDomainOf(rel: string): string | null {
  const match = DEEP_MODULE_LIB_RE.exec(rel)
  return match ? match[1] : null
}

function sourceLineCount(text: string): number {
  const normalized = text.replace(/\r\n?/g, '\n')
  if (normalized.length === 0) return 0
  return normalized.endsWith('\n') ? normalized.split('\n').length - 1 : normalized.split('\n').length
}

type SrcLayer = 'engine' | 'client' | 'host' | 'tools'

const ALLOWED_LAYER_TARGETS: Readonly<Record<SrcLayer, ReadonlySet<SrcLayer>>> = {
  engine: new Set(['engine']),
  client: new Set(['client', 'engine']),
  host: new Set(['host', 'engine']),
  tools: new Set(['tools', 'engine']),
}

interface ModuleEdge {
  readonly to: string
  readonly typeOnly: boolean
  readonly line: number
}

interface ParsedModule {
  readonly rel: string
  readonly abs: string
  readonly source: string
  readonly edges: readonly ModuleEdge[]
  readonly starBarrels: readonly { readonly spec: string; readonly line: number }[]
}

export interface DomainExportMetrics {
  readonly files: number
  readonly slots: number
  readonly unique: number
  readonly duplicateExtraSlots: number
}

export interface ModuleBoundariesReport {
  readonly problems: string[]
  readonly cycleCount: number
  readonly clientRuntimeModules: number
  readonly entryExportWidths: Readonly<Record<string, number>>
  readonly domainExports: Readonly<Record<string, DomainExportMetrics>>
}

/**
 * Domain-level public export ratchet covering ALL top-level `.ts` entrypoints
 * inside each deep-module domain (blocks B2-6-style file-sharding Goodharting).
 */
const DOMAIN_EXPORT_BASELINES: Readonly<Record<string, { readonly maxUnique: number; readonly maxDupExtra: number }>> = {
  'packages/dsh-deals-butler/src/engine/workflow': { maxUnique: 70, maxDupExtra: 0 },
  'packages/dsh-deals-butler/src/engine/policy': { maxUnique: 54, maxDupExtra: 0 },
  'packages/dsh-deals-butler/src/engine/ledger': { maxUnique: 69, maxDupExtra: 0 },
  'packages/dsh-deals-butler/src/engine/connectors': { maxUnique: 57, maxDupExtra: 0 },
  'packages/dsh-deals-butler/src/client/session-store': { maxUnique: 19, maxDupExtra: 0 },
}

function collectBindingNames(name: ts.BindingName, out: string[]): void {
  if (ts.isIdentifier(name)) {
    out.push(name.text)
    return
  }
  for (const el of name.elements) {
    if (ts.isOmittedExpression(el)) continue
    collectBindingNames(el.name, out)
  }
}

function collectExportedNames(root: string, rel: string): string[] {
  const abs = join(root, rel)
  if (!existsSync(abs)) return []
  const sf = ts.createSourceFile(abs, readFileSync(abs, 'utf8'), ts.ScriptTarget.Latest, true)
  const names: string[] = []
  for (const statement of sf.statements) {
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const el of statement.exportClause.elements) names.push(el.name.text)
    } else if (ts.isExportAssignment(statement)) {
      names.push('default')
    } else {
      const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined
      if (!modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue
      if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)) {
        names.push('default')
      } else if (ts.isVariableStatement(statement)) {
        for (const decl of statement.declarationList.declarations) collectBindingNames(decl.name, names)
      } else if ('name' in statement) {
        const nameNode = (statement as { readonly name?: unknown }).name
        if (nameNode && ts.isIdentifier(nameNode as ts.Node)) names.push((nameNode as ts.Identifier).text)
      }
    }
  }
  return names
}

function stripSpecQuery(spec: string): string {
  return spec.split(/[?#]/, 1)[0]
}

function resolveRelativeTarget(fromAbs: string, rawSpec: string, root: string): string | null {
  const spec = stripSpecQuery(rawSpec)
  if (!spec.startsWith('.')) return null
  const base = resolve(dirname(fromAbs), spec)
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.mts`,
    `${base}.cts`,
    `${base}.tsx`,
    base.replace(/\.js$/, '.ts'),
    base.replace(/\.mjs$/, '.mts'),
    base.replace(/\.cjs$/, '.cts'),
    join(base, 'index.ts'),
  ]
  const realRoot = existsSync(root) ? realpathSync(root) : root
  for (const candidate of candidates) {
    if (existsSync(candidate) && !candidate.endsWith('.d.ts')) {
      const realCandidate = realpathSync(candidate)
      const relReal = relative(realRoot, realCandidate).replaceAll('\\', '/')
      if (relReal !== '' && !relReal.startsWith('..')) return relReal
      return relative(root, candidate).replaceAll('\\', '/')
    }
  }
  return null
}

function packageSrcPrefixOf(rel: string): string | null {
  const match = /^(packages\/[^/]+\/src\/)/.exec(rel)
  return match ? match[1] : null
}

function srcLayerOf(rel: string): SrcLayer | null {
  if (!rel.startsWith(SRC_PREFIX)) return null
  const seg = rel.slice(SRC_PREFIX.length).split('/', 1)[0]
  if (seg === 'engine' || seg === 'client' || seg === 'host' || seg === 'tools') return seg
  return null
}

function isTypeOnlyImportDecl(node: ts.ImportDeclaration): boolean {
  const clause = node.importClause
  if (!clause) return false
  if (clause.isTypeOnly) return true
  if (!clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
    return clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((el) => el.isTypeOnly)
  }
  return false
}

function isTypeOnlyExportDecl(node: ts.ExportDeclaration): boolean {
  if (node.isTypeOnly) return true
  if (node.exportClause && ts.isNamedExports(node.exportClause)) {
    return node.exportClause.elements.length > 0 && node.exportClause.elements.every((el) => el.isTypeOnly)
  }
  return false
}

function lineOf(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
}

function unwrap(expr: ts.Expression): ts.Expression {
  let cur = expr
  while (true) {
    if (ts.isParenthesizedExpression(cur)) cur = cur.expression
    else if (ts.isAsExpression(cur)) cur = cur.expression
    else if (ts.isTypeAssertionExpression(cur)) cur = cur.expression
    else if (ts.isNonNullExpression(cur)) cur = cur.expression
    else if (ts.isSatisfiesExpression(cur)) cur = cur.expression
    else return cur
  }
}

function parseRawSpecifiers(source: string, isJsx: boolean): RawParsedSpecifiers {
  // Filesystem-independent cache keyed strictly by (source, isJsx); target resolution runs fresh.
  const cacheKey = `${isJsx ? 1 : 0}\0${source}`
  const cached = rawParseCache.get(cacheKey)
  if (cached) return cached
  const sf = ts.createSourceFile(isJsx ? 'mod.tsx' : 'mod.ts', source, ts.ScriptTarget.Latest, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const specifiers: { spec: string; typeOnly: boolean; line: number }[] = []
  const starBarrels: { spec: string; line: number }[] = []

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text
      if (spec.startsWith('.')) specifiers.push({ spec, typeOnly: isTypeOnlyImportDecl(node), line: lineOf(sf, node) })
      return
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text
      if (!node.exportClause) starBarrels.push({ spec, line: lineOf(sf, node) })
      if (spec.startsWith('.')) specifiers.push({ spec, typeOnly: isTypeOnlyExportDecl(node), line: lineOf(sf, node) })
      return
    }
    if (
      ts.isImportEqualsDeclaration(node)
      && ts.isExternalModuleReference(node.moduleReference)
      && ts.isStringLiteral(node.moduleReference.expression)
    ) {
      const spec = node.moduleReference.expression.text
      if (spec.startsWith('.')) specifiers.push({ spec, typeOnly: node.isTypeOnly, line: lineOf(sf, node) })
      return
    }
    if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const callee = unwrap(node.expression)
      const isDynImport = callee.kind === ts.SyntaxKind.ImportKeyword
      const isRequire = ts.isIdentifier(callee) && callee.text === 'require'
      if (isDynImport || isRequire) {
        const arg = unwrap(node.arguments[0])
        if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
          if (arg.text.startsWith('.')) specifiers.push({ spec: arg.text, typeOnly: false, line: lineOf(sf, node) })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  const raw: RawParsedSpecifiers = { specifiers, starBarrels }
  if (rawParseCache.size >= RAW_PARSE_CACHE_MAX) rawParseCache.clear()
  rawParseCache.set(cacheKey, raw)
  return raw
}

function parseModule(root: string, abs: string): ParsedModule {
  const rel = relative(root, abs).replaceAll('\\', '/')
  const source = readFileSync(abs, 'utf8')
  const isJsx = /\.[cm]?tsx$/i.test(abs)
  const raw = parseRawSpecifiers(source, isJsx)
  const edges: ModuleEdge[] = []
  for (const s of raw.specifiers) {
    const target = resolveRelativeTarget(abs, s.spec, root)
    if (target !== null) edges.push({ to: target, typeOnly: s.typeOnly, line: s.line })
  }
  const starBarrels = rel.startsWith(SRC_PREFIX) ? raw.starBarrels : []
  return { rel, abs, source, edges, starBarrels }
}

function canonicalCycleKey(cycle: readonly string[]): string {
  const ring = cycle.slice(0, -1)
  if (ring.length === 0) return ''
  let best = ring.join(' -> ')
  for (let i = 1; i < ring.length; i += 1) {
    const rotated = [...ring.slice(i), ...ring.slice(0, i)].join(' -> ')
    if (rotated < best) best = rotated
  }
  return best
}

function findCycles(modules: ReadonlyMap<string, ParsedModule>): string[][] {
  const state = new Map<string, 1 | 2>()
  const stack: string[] = []
  const seenKeys = new Set<string>()
  const cycles: string[][] = []

  const dfs = (node: string): void => {
    state.set(node, 1)
    stack.push(node)
    const mod = modules.get(node)
    if (mod) {
      for (const edge of mod.edges) {
        if (!modules.has(edge.to)) continue
        const targetState = state.get(edge.to)
        if (targetState === 1) {
          const idx = stack.indexOf(edge.to)
          const cycle = [...stack.slice(idx), edge.to]
          const key = canonicalCycleKey(cycle)
          if (!seenKeys.has(key)) {
            seenKeys.add(key)
            cycles.push(cycle)
          }
        } else if (targetState === undefined) {
          dfs(edge.to)
        }
      }
    }
    stack.pop()
    state.set(node, 2)
  }

  for (const rel of [...modules.keys()].sort()) {
    if (state.get(rel) === undefined) dfs(rel)
  }
  return cycles
}

function isRuntimeCycle(cycle: readonly string[], modules: ReadonlyMap<string, ParsedModule>): boolean {
  for (let i = 0; i < cycle.length - 1; i += 1) {
    const fromMod = modules.get(cycle[i])
    const to = cycle[i + 1]
    if (!fromMod?.edges.some((e) => e.to === to && !e.typeOnly)) return false
  }
  return true
}

export function verifyModuleBoundaries(root: string = REPO_ROOT): ModuleBoundariesReport {
  const modules = new Map<string, ParsedModule>()
  for (const sub of SCAN_ROOTS) {
    const startDir = join(root, sub)
    if (!existsSync(startDir)) continue
    for (const abs of walkTsFiles(root, startDir)) {
      if (abs.endsWith('.d.ts')) continue
      const parsed = parseModule(root, abs)
      modules.set(parsed.rel, parsed)
    }
  }

  const problems: string[] = []

  // Rule 1: no-circular-imports (both runtime and type-only cycles)
  const cycles = findCycles(modules)
  for (const cycle of cycles) {
    const kind = isRuntimeCycle(cycle, modules) ? 'runtime' : 'type'
    problems.push(
      `[no-circular-imports] 发现 ${kind} 循环依赖：${cycle.join(' -> ')}（请抽出纯契约叶模块或最小结构接口打破环）`,
    )
  }

  // Rule 2: no-star-reexport-barrel
  // Rule 3: layer-direction-boundary
  // Rule 5: tools-no-probe-import
  // Rule 6: package-src-containment
  // Rule 7: tests-folder-is-private
  for (const mod of modules.values()) {
    for (const barrel of mod.starBarrels) {
      problems.push(
        `${mod.rel}:${barrel.line}: [no-star-reexport-barrel] 禁止在 src/ 使用 \`export * from '${barrel.spec}'\` 巨型 Barrel（请改用显式具名 re-export）`,
      )
    }
    const fromLayer = srcLayerOf(mod.rel)
    const fromPkgSrc = packageSrcPrefixOf(mod.rel)
    for (const edge of mod.edges) {
      if (fromPkgSrc !== null && !edge.to.startsWith(fromPkgSrc)) {
        problems.push(
          `${mod.rel}:${edge.line}: [package-src-containment] 包源码禁止通过相对路径逃出 ${fromPkgSrc}（目标 ${edge.to}）`,
        )
      }
      if (fromLayer !== null) {
        const toLayer = srcLayerOf(edge.to)
        if (toLayer !== null && !ALLOWED_LAYER_TARGETS[fromLayer].has(toLayer)) {
          problems.push(
            `${mod.rel}:${edge.line}: [layer-direction-boundary] 非法跨层依赖 ${fromLayer} -> ${toLayer}（目标 ${edge.to}；engine 禁引 tools/host/client，client/host/tools 仅允许各自层与 engine）`,
          )
        }
      }
      if (mod.rel.startsWith('tools/') && edge.to.startsWith('probes/')) {
        problems.push(
          `${mod.rel}:${edge.line}: [tools-no-probe-import] tools/ 禁止单向反向依赖 probes/（目标 ${edge.to}；共享常量/契约请下沉到 checks/ 或 tools/）`,
        )
      }
      if (edge.to.startsWith('tests/')) {
        problems.push(
          `${mod.rel}:${edge.line}: [tests-folder-is-private] 非测试代码禁止引用 tests/ 目录（目标 ${edge.to}；共享测试夹具构造器请放到 tools/test/）`,
        )
      }
      // Rule 8: deep-module-entrypoint-boundary
      const targetDomain = deepModuleLibDomainOf(edge.to)
      if (targetDomain !== null && !mod.rel.startsWith(`${targetDomain}/`)) {
        problems.push(
          `${mod.rel}:${edge.line}: [deep-module-entrypoint-boundary] 禁止绕过深模块公开入口深引私有实现 ${edge.to}（请改从 ${targetDomain}/index.ts 或该域根目录公开入口导入）`,
        )
      }
    }
    // Rule 10: ai-first-file-length-budget (private deep-module lib/ files)
    if (deepModuleLibDomainOf(mod.rel) !== null) {
      const lines = sourceLineCount(mod.source)
      if (lines > DEEP_MODULE_LIB_MAX_LINES) {
        problems.push(
          `${mod.rel}: [ai-first-file-length-budget] 深模块私有文件有 ${lines} 行，超过 AI-First 上限 ${DEEP_MODULE_LIB_MAX_LINES}（按 Divergent Change 拆为 200-600 行高内聚私有文件）`,
        )
      }
    }
  }

  // Rule 9: deep-module-tests-through-entrypoints
  const testsRoot = join(root, 'tests')
  if (existsSync(testsRoot)) {
    for (const abs of walkTsFiles(root, testsRoot)) {
      if (abs.endsWith('.d.ts')) continue
      const parsed = parseModule(root, abs)
      for (const edge of parsed.edges) {
        const targetDomain = deepModuleLibDomainOf(edge.to)
        if (targetDomain !== null) {
          problems.push(
            `${parsed.rel}:${edge.line}: [deep-module-tests-through-entrypoints] 测试必须穿过深模块公开入口（目标 ${edge.to}；请改从 ${targetDomain}/index.ts 导入，The interface is the test surface）`,
          )
        }
      }
    }
  }

  // Rule 4: client-transitive-browser-safety (runtime edges from all browser-safe entrypoints)
  const browserSafeRoots = [
    CLIENT_ENTRY_REL,
    'packages/dsh-deals-butler/src/client/session-store/index.ts',
    'packages/dsh-deals-butler/src/engine/i18n-codes.ts',
    'packages/dsh-deals-butler/src/engine/ledger/contract.ts',
    'packages/dsh-deals-butler/src/engine/policy/index.ts',
    'packages/dsh-deals-butler/src/engine/policy/types.ts',
    'packages/dsh-deals-butler/src/engine/policy/values.ts',
    'packages/dsh-deals-butler/src/engine/workflow/contract.ts',
    'packages/dsh-deals-butler/src/engine/workflow/gates.ts',
    'packages/dsh-deals-butler/src/engine/workflow/override.ts',
    'packages/dsh-deals-butler/src/engine/workflow/runtime.ts',
    'packages/dsh-deals-butler/src/engine/workflow/schema.ts',
    'packages/dsh-deals-butler/src/engine/workflow/waves.ts',
    'packages/dsh-deals-butler/src/engine/deal-clause-text.ts',
  ]
  const visited = new Set<string>()
  const reportedLeaks = new Set<string>()
  let clientRuntimeModules = 0
  const walkClientRuntime = (rel: string, chain: readonly string[]): void => {
    if (visited.has(rel)) return
    visited.add(rel)
    const mod = modules.get(rel)
    if (!mod) return

    for (const spec of moduleSpecifiers(mod.source, mod.abs)) {
      if (spec.startsWith('node:') || isBuiltin(spec)) {
        const key = `node:${rel}:${spec}`
        if (!reportedLeaks.has(key)) {
          reportedLeaks.add(key)
          problems.push(
            `${rel}: [client-transitive-browser-safety] client/浏览器安全运行时链路引入 Node 内置模块 "${spec}"（路径：${chain.join(' -> ')}；请改用 import type 或将纯计算拆到无 Node 依赖叶模块）`,
          )
        }
      }
    }

    for (const edge of mod.edges) {
      if (edge.typeOnly) continue
      const targetLayer = srcLayerOf(edge.to)
      if (targetLayer === 'host' || targetLayer === 'tools') {
        const key = `layer:${rel}:${edge.to}`
        if (!reportedLeaks.has(key)) {
          reportedLeaks.add(key)
          problems.push(
            `${rel}:${edge.line}: [client-transitive-browser-safety] client/浏览器安全运行时链路越界引用 ${edge.to}（路径：${[...chain, edge.to].join(' -> ')}）`,
          )
        }
        continue
      }
      if (modules.has(edge.to)) {
        walkClientRuntime(edge.to, [...chain, edge.to])
      }
    }
  }
  if (modules.has(CLIENT_ENTRY_REL)) {
    walkClientRuntime(CLIENT_ENTRY_REL, [CLIENT_ENTRY_REL])
    clientRuntimeModules = visited.size
  }
  for (const extraRoot of browserSafeRoots.slice(1)) {
    if (modules.has(extraRoot)) walkClientRuntime(extraRoot, [extraRoot])
  }

  const discoveredDeepDomains = new Set<string>()
  for (const mod of modules.values()) {
    const dom = deepModuleLibDomainOf(mod.rel)
    if (dom !== null) discoveredDeepDomains.add(dom)
  }
  for (const dom of [...discoveredDeepDomains].sort()) {
    if (!Object.hasOwn(DOMAIN_EXPORT_BASELINES, dom)) {
      problems.push(
        `${dom}: [export-width-ratchet-unregistered] 深模块目录含 lib/ 子树但未在 checks/rules/module-boundaries.ts 的 DOMAIN_EXPORT_BASELINES 登记导出基线`,
      )
    }
  }

  const entryExportWidths: Record<string, number> = {}
  const domainExports: Record<string, DomainExportMetrics> = {}
  for (const [domainRel, baseline] of Object.entries(DOMAIN_EXPORT_BASELINES)) {
    const absDir = join(root, domainRel)
    if (!existsSync(absDir)) continue
    const topLevelFiles = readdirSync(absDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts'))
      .map((entry) => entry.name)
      .sort()
    const seen = new Map<string, number>()
    let slots = 0
    for (const fileName of topLevelFiles) {
      const entryRel = `${domainRel}/${fileName}`
      const names = collectExportedNames(root, entryRel)
      entryExportWidths[entryRel] = names.length
      slots += names.length
      for (const name of names) seen.set(name, (seen.get(name) ?? 0) + 1)
    }
    const unique = seen.size
    const duplicateExtraSlots = slots - unique
    domainExports[domainRel] = { files: topLevelFiles.length, slots, unique, duplicateExtraSlots }
    if (unique > baseline.maxUnique) {
      problems.push(
        `${domainRel}: [export-width-ratchet] 域内全部 ${topLevelFiles.length} 个公开入口唯一导出 ${unique} 符号，超过基线 ${baseline.maxUnique}（按域收敛，不得靠拆分文件新增导出）`,
      )
    }
    if (duplicateExtraSlots > baseline.maxDupExtra) {
      problems.push(
        `${domainRel}: [duplicate-domain-reexport] 域内同符号重复导出多出 ${duplicateExtraSlots} 槽（总槽 ${slots} vs 唯一 ${unique}），超过基线 ${baseline.maxDupExtra}（禁止跨兄弟子入口重复 re-export）`,
      )
    }
  }

  return {
    problems,
    cycleCount: cycles.length,
    clientRuntimeModules,
    entryExportWidths,
    domainExports,
  }
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  const report = verifyModuleBoundaries(REPO_ROOT)
  if (report.problems.length > 0) {
    for (const message of report.problems) console.error(`✗ ${message}`)
    console.error(`module-boundaries: ${report.problems.length} problem(s)`)
    process.exitCode = 1
  } else {
    console.log(`module-boundaries: ok — ${report.cycleCount} cycle(s), ${report.clientRuntimeModules} client runtime module(s)`)
  }
}
