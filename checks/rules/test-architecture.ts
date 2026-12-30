/**
 * Single source of truth for Test & Performance Architecture 3.0 gates:
 * - Zero retired temporary repro directories (`tests/repro`, `_backlog/repro`, `_backlog/bugs/_repro`).
 * - Every `knownBug('BUG-NNN', ...)` / `evaluateKnownBug('BUG-NNN', ...)` call
 *   imported or re-exported from `tests/helpers/xfail.ts` must bind to an active
 *   bug card in `_backlog/bugs/` (zero false positives on unrelated local functions).
 * - Uses TypeScript AST (`typescript@5.9.3`) with fixed-point tracking across
 *   re-exports (`export * as ns`), namespace property re-exports, local alias
 *   chains, `.js`→`.ts` specifiers, `?query` stripping, object wrappers, `let`
 *   reassignment, `Reflect.apply`, `.bind`, `.then()`, `(await import())[...]`,
 *   optional chaining, `.call`/`.apply`, type assertions, and static template/concat IDs.
 * - No new batch-named test files (`bugfix`, `hunt`, `repro`, `vN`); grandfathered legacy files stay intact.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { moduleSpecifiers } from '../lib/module-specifiers.ts'
import { GENERATED_LIB_RE, isGeneratedLibPath, walkTsFiles } from '../lib/shared-fs.ts'

export { GENERATED_LIB_RE, isGeneratedLibPath }

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const ANY_CACHE_MAX = 2048
const anyCountCache = new Map<string, { readonly source: string; readonly count: number }>()

export const FORBIDDEN_REPRO_DIRS = Object.freeze([
  'tests/repro',
  'tests/helpers/hunt2',
  '_backlog/repro',
  '_backlog/bugs/_repro',
] as const)

export interface ThreeLockLegacyExemption {
  readonly reason: string
  readonly expires: string
  readonly owner: string
}

// All legacy batch-named test files were migrated to domain names in Wave 2 (2026-12-28).
export const LEGACY_BATCH_NAMED_TEST_FILES: Readonly<Record<string, ThreeLockLegacyExemption>> = {}

function todayLocalIso(): string {
  const override = process.env.CODE_INVARIANTS_TODAY
  if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return override
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export const BATCH_TEST_NAME_RE = /(?:^|-)(?:bugfix|hunt\d*|repro|v\d+|wave\d+|w\d+|phase\d+|hardening|seven-gaps|regressions?)(?:-|\.)/

export const LEGACY_REGRESSION_TEST_FILES: ReadonlySet<string> = new Set([
  'tests/checks/backlog-and-gate-regressions.contract.test.ts',
  'tests/checks/doc-and-link-regressions.contract.test.ts',
  'tests/client/panel-and-drawer-regressions.client.test.ts',
  'tests/engine/archetype-audit-regressions.contract.test.ts',
  'tests/engine/board-and-quote-regressions.contract.test.ts',
  'tests/engine/deal-core-regressions.contract.test.ts',
  'tests/engine/ledger-edge-regressions.contract.test.ts',
  'tests/engine/parser-edge-regressions.contract.test.ts',
  'tests/host/host-boundary-regressions.host.test.ts',
  'tests/host/host-route-regressions.host.test.ts',
  'tests/tools/deal-tools-regressions.tooling.test.ts',
  'tests/tools/readonly-guard-regressions.tooling.test.ts',
  'tests/tools/tool-guard-regressions.tooling.test.ts',
])

/** Downward-only ratchet baselines (lowered in Wave 1B from 1734 / 21; V10 lowered explicit any from 1580 to 1575). */
export const MAX_TESTS_EXPLICIT_ANY = 1575
export const MAX_CLIENT_HOOKS_TEST_FILES = 12

const ACTIVE_BUG_FILE_RE = /^BUG-(\d{3,5})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
const BUG_ID_RE = /^BUG-\d{3,5}$/
const KNOWN_BUG_CORE_EXPORTS = new Set(['knownBug', 'evaluateKnownBug'])
const XFAIL_REL_PATH = 'tests/helpers/xfail.ts'
const XFAIL_SPECIFIER_RE = /xfail(?:\.[cm]?[jt]s)?$/

export interface KnownBugRef {
  readonly bugId: string
  readonly file: string
  readonly line: number
}

export interface TestArchitectureReport {
  readonly problems: string[]
  readonly xfailCount: number
  readonly xfailBugIds: string[]
  readonly staleXfailBugIds: string[]
  readonly forbiddenReproDirs: string[]
}

function readActiveBugIds(root: string): Set<string> {
  const dir = join(root, '_backlog', 'bugs')
  const ids = new Set<string>()
  if (!existsSync(dir)) return ids
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    const match = ACTIVE_BUG_FILE_RE.exec(entry.name)
    if (match !== null) ids.add(`BUG-${match[1]}`)
  }
  return ids
}

interface KnownBugCall {
  readonly bugId: string | null
  readonly file: string
  readonly line: number
}

interface XfailFileInfo {
  readonly file: string
  readonly rel: string
  readonly sf: ts.SourceFile
  readonly constStrings: Map<string, string>
}

interface ExportShape {
  readonly direct: Set<string>
  readonly namespaces: Map<string, Set<string>>
}

function unwrap(expr: ts.Expression): ts.Expression {
  let cur = expr
  while (true) {
    if (ts.isParenthesizedExpression(cur)) cur = cur.expression
    else if (ts.isAsExpression(cur)) cur = cur.expression
    else if (ts.isTypeAssertionExpression(cur)) cur = cur.expression
    else if (ts.isNonNullExpression(cur)) cur = cur.expression
    else if (ts.isSatisfiesExpression(cur)) cur = cur.expression
    else if (ts.isAwaitExpression(cur)) cur = cur.expression
    else if (ts.isBinaryExpression(cur) && cur.operatorToken.kind === ts.SyntaxKind.CommaToken) cur = cur.right
    else return cur
  }
}

function evalStaticString(expr: ts.Expression, constStrings: ReadonlyMap<string, string>, depth = 0): string | null {
  if (depth > 8) return null
  const node = unwrap(expr)
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  if (ts.isTemplateExpression(node)) {
    let acc = node.head.text
    for (const span of node.templateSpans) {
      const part = evalStaticString(span.expression, constStrings, depth + 1)
      if (part === null) return null
      acc += part + span.literal.text
    }
    return acc
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = evalStaticString(node.left, constStrings, depth + 1)
    const right = evalStaticString(node.right, constStrings, depth + 1)
    if (left !== null && right !== null) return `${left}${right}`
    return null
  }
  if (ts.isIdentifier(node) && constStrings.has(node.text)) {
    return constStrings.get(node.text) ?? null
  }
  return null
}

function resolveBugId(expr: ts.Expression | undefined, constStrings: ReadonlyMap<string, string>): string | null {
  if (!expr) return null
  const value = evalStaticString(expr, constStrings)
  if (value !== null && BUG_ID_RE.test(value)) return value
  return null
}

function bindingPropertyName(element: ts.BindingElement, constStrings: ReadonlyMap<string, string>): string | null {
  if (element.propertyName) {
    if (ts.isIdentifier(element.propertyName)) return element.propertyName.text
    if (ts.isStringLiteral(element.propertyName) || ts.isNoSubstitutionTemplateLiteral(element.propertyName)) {
      return element.propertyName.text
    }
    if (ts.isComputedPropertyName(element.propertyName)) {
      return evalStaticString(element.propertyName.expression, constStrings)
    }
    return null
  }
  return ts.isIdentifier(element.name) ? element.name.text : null
}

function propertyAccessName(
  expr: ts.PropertyAccessExpression | ts.ElementAccessExpression,
  constStrings: ReadonlyMap<string, string>,
): string | null {
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text
  if (!expr.argumentExpression) return null
  return evalStaticString(expr.argumentExpression, constStrings)
}

function dynamicImportSpecifier(expr: ts.Expression, constStrings: ReadonlyMap<string, string>): string | null {
  const node = unwrap(expr)
  if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword || node.arguments.length < 1) {
    return null
  }
  const arg = node.arguments[0]
  return ts.isExpression(arg) ? evalStaticString(arg, constStrings) : null
}

function stripSpecQuery(spec: string): string {
  return spec.split(/[?#]/, 1)[0]
}

function resolveRelativeModule(fromFile: string, rawSpec: string, root: string): string | null {
  const spec = stripSpecQuery(rawSpec)
  if (!spec.startsWith('.')) return null
  const base = resolve(dirname(fromFile), spec)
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
  for (const candidate of candidates) {
    if (existsSync(candidate)) return relative(root, candidate).replaceAll('\\', '/')
  }
  return relative(root, base).replaceAll('\\', '/')
}

function collectConstStrings(sf: ts.SourceFile): Map<string, string> {
  const map = new Map<string, string>()
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const value = evalStaticString(node.initializer, map)
      if (value !== null) map.set(node.name.text, value)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return map
}

function collectKnownBugBindings(
  info: XfailFileInfo,
  root: string,
  exportsByRel: Map<string, ExportShape>,
): {
  directNames: Set<string>
  namespaces: Map<string, Set<string>>
  boundBugIds: Map<string, ts.Expression | undefined>
  callAliases: Set<string>
} {
  const directNames = new Set<string>()
  const namespaces = new Map<string, Set<string>>()
  const boundBugIds = new Map<string, ts.Expression | undefined>()
  const callAliases = new Set<string>()

  const resolveExports = (rawSpec: string): ExportShape | null => {
    const spec = stripSpecQuery(rawSpec)
    const resolved = resolveRelativeModule(info.file, spec, root)
    if (resolved !== null && exportsByRel.has(resolved)) return exportsByRel.get(resolved)!
    if (XFAIL_SPECIFIER_RE.test(spec)) return { direct: new Set(KNOWN_BUG_CORE_EXPORTS), namespaces: new Map() }
    return null
  }

  const isTarget = (expr: ts.Expression): boolean => {
    const node = unwrap(expr)
    if (ts.isIdentifier(node)) return directNames.has(node.text)
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const obj = unwrap(node.expression)
      const prop = propertyAccessName(node, info.constStrings)
      if (ts.isIdentifier(obj) && prop !== null && namespaces.get(obj.text)?.has(prop)) return true
      const dynSpec = dynamicImportSpecifier(obj, info.constStrings)
      if (dynSpec !== null && prop !== null) {
        const exp = resolveExports(dynSpec)
        if (exp?.direct.has(prop)) return true
      }
    }
    return false
  }

  const walkImports = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const src = resolveExports(node.moduleSpecifier.text)
      if (src && node.importClause) {
        if (node.importClause.name && src.direct.has('default')) {
          directNames.add(node.importClause.name.text)
        }
        const named = node.importClause.namedBindings
        if (named && ts.isNamespaceImport(named)) {
          const members = new Set<string>([...src.direct, ...src.namespaces.keys()])
          if (members.size > 0) namespaces.set(named.name.text, members)
        } else if (named && ts.isNamedImports(named)) {
          for (const el of named.elements) {
            const imported = el.propertyName ? el.propertyName.text : el.name.text
            if (src.direct.has(imported)) directNames.add(el.name.text)
            if (src.namespaces.has(imported)) namespaces.set(el.name.text, new Set(src.namespaces.get(imported)!))
          }
        }
      }
    }
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const dynSpec = dynamicImportSpecifier(node.initializer, info.constStrings)
      if (dynSpec !== null) {
        const src = resolveExports(dynSpec)
        if (src) {
          if (ts.isIdentifier(node.name)) {
            const members = new Set<string>([...src.direct, ...src.namespaces.keys()])
            if (members.size > 0) namespaces.set(node.name.text, members)
          } else if (ts.isObjectBindingPattern(node.name)) {
            for (const el of node.name.elements) {
              const prop = bindingPropertyName(el, info.constStrings)
              if (prop !== null && src.direct.has(prop) && ts.isIdentifier(el.name)) {
                directNames.add(el.name.text)
              }
              if (prop !== null && src.namespaces.has(prop) && ts.isIdentifier(el.name)) {
                namespaces.set(el.name.text, new Set(src.namespaces.get(prop)!))
              }
            }
          }
        }
      }
    }
    ts.forEachChild(node, walkImports)
  }
  walkImports(info.sf)

  // Track ambient `knownBug`/`evaluateKnownBug` calls (used by legacy fixtures and
  // direct references) UNLESS the file declares a local unrelated binding with that name.
  const localDeclared = new Set<string>()
  const findLocalDecls = (node: ts.Node) => {
    if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name && KNOWN_BUG_CORE_EXPORTS.has(node.name.text)) {
      localDeclared.add(node.name.text)
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && KNOWN_BUG_CORE_EXPORTS.has(node.name.text)) {
      localDeclared.add(node.name.text)
    }
    ts.forEachChild(node, findLocalDecls)
  }
  findLocalDecls(info.sf)
  for (const name of KNOWN_BUG_CORE_EXPORTS) {
    if (!localDeclared.has(name)) directNames.add(name)
  }

  const handleAssign = (lhs: ts.Node, rhs: ts.Expression): boolean => {
    const init = unwrap(rhs)
    let changed = false
    if (ts.isIdentifier(lhs)) {
      const name = lhs.text
      if (isTarget(init) && !directNames.has(name)) {
        directNames.add(name)
        changed = true
      }
      if (ts.isIdentifier(init) && namespaces.has(init.text) && !namespaces.has(name)) {
        namespaces.set(name, new Set(namespaces.get(init.text)!))
        changed = true
      }
      if (ts.isObjectLiteralExpression(init)) {
        let ns = namespaces.get(name)
        for (const prop of init.properties) {
          if (ts.isShorthandPropertyAssignment(prop) && directNames.has(prop.name.text)) {
            if (!ns) { ns = new Set(); namespaces.set(name, ns) }
            if (!ns.has(prop.name.text)) { ns.add(prop.name.text); changed = true }
          } else if (ts.isPropertyAssignment(prop)) {
            const key = ts.isIdentifier(prop.name) ? prop.name.text
              : (ts.isStringLiteral(prop.name) || ts.isNoSubstitutionTemplateLiteral(prop.name) ? prop.name.text : null)
            if (key !== null && isTarget(prop.initializer)) {
              if (!ns) { ns = new Set(); namespaces.set(name, ns) }
              if (!ns.has(key)) { ns.add(key); changed = true }
            }
          }
        }
      }
      if (ts.isCallExpression(init)) {
        const callee = unwrap(init.expression)
        if (ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) {
          const method = propertyAccessName(callee, info.constStrings)
          if (method === 'bind' && isTarget(callee.expression)) {
            const boundArg = init.arguments[1]
            if (boundArg && ts.isExpression(boundArg) && !boundBugIds.has(name)) {
              boundBugIds.set(name, boundArg)
              changed = true
            } else if (!boundArg && !directNames.has(name)) {
              directNames.add(name)
              changed = true
            }
          }
          if (method === 'bind' && (ts.isPropertyAccessExpression(callee.expression) || ts.isElementAccessExpression(callee.expression))) {
            const innerMethod = propertyAccessName(callee.expression, info.constStrings)
            if (innerMethod === 'call' && isTarget(callee.expression.expression) && !callAliases.has(name)) {
              callAliases.add(name)
              changed = true
            }
          }
        }
      }
      // Track arrow wrapper forwarding args via Reflect.apply(knownBug, null, args) or knownBug(...)
      if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
        const body = init.body
        let forwardsKnownBug = false
        const scanBody = (n: ts.Node) => {
          if (ts.isCallExpression(n)) {
            const c = unwrap(n.expression)
            if (isTarget(c)) forwardsKnownBug = true
            if ((ts.isPropertyAccessExpression(c) || ts.isElementAccessExpression(c))
              && ts.isIdentifier(unwrap(c.expression)) && unwrap(c.expression).getText(info.sf) === 'Reflect'
              && propertyAccessName(c, info.constStrings) === 'apply'
              && n.arguments[0] && ts.isExpression(n.arguments[0]) && isTarget(n.arguments[0])) {
              forwardsKnownBug = true
            }
          }
          ts.forEachChild(n, scanBody)
        }
        scanBody(body)
        if (forwardsKnownBug && !directNames.has(name)) {
          directNames.add(name)
          changed = true
        }
      }
    } else if (ts.isObjectBindingPattern(lhs)) {
      if (ts.isIdentifier(init) && namespaces.has(init.text)) {
        const props = namespaces.get(init.text)!
        for (const el of lhs.elements) {
          const prop = bindingPropertyName(el, info.constStrings)
          if (prop !== null && props.has(prop) && ts.isIdentifier(el.name) && !directNames.has(el.name.text)) {
            directNames.add(el.name.text)
            changed = true
          }
        }
      }
    }
    return changed
  }

  for (let pass = 0; pass < 12; pass += 1) {
    let changed = false
    const walkAliases = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.initializer) {
        if (handleAssign(node.name, node.initializer)) changed = true
      } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        if (handleAssign(node.left, node.right)) changed = true
      }
      ts.forEachChild(node, walkAliases)
    }
    walkAliases(info.sf)
    if (!changed) break
  }

  return { directNames, namespaces, boundBugIds, callAliases }
}

function buildXfailExportGraph(files: XfailFileInfo[], root: string): Map<string, ExportShape> {
  const exportsByRel = new Map<string, ExportShape>([
    [XFAIL_REL_PATH, { direct: new Set(KNOWN_BUG_CORE_EXPORTS), namespaces: new Map() }],
  ])
  const ensureShape = (rel: string): ExportShape => {
    let s = exportsByRel.get(rel)
    if (!s) {
      s = { direct: new Set(), namespaces: new Map() }
      exportsByRel.set(rel, s)
    }
    return s
  }
  const sourceExports = (fromFile: string, rawSpec: string): ExportShape | null => {
    const spec = stripSpecQuery(rawSpec)
    const resolved = resolveRelativeModule(fromFile, spec, root)
    if (resolved !== null && exportsByRel.has(resolved)) return exportsByRel.get(resolved)!
    if (XFAIL_SPECIFIER_RE.test(spec)) return { direct: new Set(KNOWN_BUG_CORE_EXPORTS), namespaces: new Map() }
    return null
  }

  for (let pass = 0; pass < 16; pass += 1) {
    let changed = false
    for (const info of files) {
      if (info.rel === XFAIL_REL_PATH) continue
      const bindings = collectKnownBugBindings(info, root, exportsByRel)
      const out = ensureShape(info.rel)

      for (const stmt of info.sf.statements) {
        if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
          const src = sourceExports(info.file, stmt.moduleSpecifier.text)
          if (!src) continue
          if (!stmt.exportClause) {
            for (const name of src.direct) if (!out.direct.has(name)) { out.direct.add(name); changed = true }
            for (const [k, v] of src.namespaces) if (!out.namespaces.has(k)) { out.namespaces.set(k, new Set(v)); changed = true }
          } else if (ts.isNamespaceExport(stmt.exportClause)) {
            const members = new Set<string>([...src.direct, ...src.namespaces.keys()])
            if (members.size > 0 && !out.namespaces.has(stmt.exportClause.name.text)) {
              out.namespaces.set(stmt.exportClause.name.text, members)
              changed = true
            }
          } else if (ts.isNamedExports(stmt.exportClause)) {
            for (const el of stmt.exportClause.elements) {
              const imported = el.propertyName ? el.propertyName.text : el.name.text
              if (src.direct.has(imported) && !out.direct.has(el.name.text)) {
                out.direct.add(el.name.text)
                changed = true
              }
              if (src.namespaces.has(imported) && !out.namespaces.has(el.name.text)) {
                out.namespaces.set(el.name.text, new Set(src.namespaces.get(imported)!))
                changed = true
              }
            }
          }
        } else if (ts.isExportDeclaration(stmt) && !stmt.moduleSpecifier && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
          for (const el of stmt.exportClause.elements) {
            const local = el.propertyName ? el.propertyName.text : el.name.text
            if (bindings.directNames.has(local) && !out.direct.has(el.name.text)) {
              out.direct.add(el.name.text)
              changed = true
            }
            if (bindings.namespaces.has(local) && !out.namespaces.has(el.name.text)) {
              out.namespaces.set(el.name.text, new Set(bindings.namespaces.get(local)!))
              changed = true
            }
          }
        } else if (ts.isVariableStatement(stmt) && stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
          for (const decl of stmt.declarationList.declarations) {
            if (!ts.isIdentifier(decl.name)) continue
            const name = decl.name.text
            if (bindings.directNames.has(name) && !out.direct.has(name)) {
              out.direct.add(name)
              changed = true
            }
            if (bindings.namespaces.has(name) && !out.namespaces.has(name)) {
              out.namespaces.set(name, new Set(bindings.namespaces.get(name)!))
              changed = true
            }
          }
        } else if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
          const expr = unwrap(stmt.expression)
          if (ts.isIdentifier(expr) && bindings.directNames.has(expr.text) && !out.direct.has('default')) {
            out.direct.add('default')
            changed = true
          }
        }
      }
    }
    if (!changed) break
  }
  return exportsByRel
}

function scanKnownBugCalls(root: string = REPO_ROOT): KnownBugCall[] {
  const rawEntries: Array<{ file: string; rel: string; raw: string }> = []
  const byRel = new Map<string, { file: string; rel: string; raw: string }>()
  for (const sub of ['tests', 'probes']) {
    const base = join(root, sub)
    for (const file of walkTsFiles(root, base)) {
      const rel = relative(root, file).replaceAll('\\', '/')
      const raw = readFileSync(file, 'utf8')
      const entry = { file, rel, raw }
      rawEntries.push(entry)
      byRel.set(rel, entry)
    }
  }
  // Cheap text pre-filter: only AST-parse files that mention knownBug/evaluateKnownBug/xfail
  // or transitively import/re-export a candidate file. Cuts xfail=0 runs from ~228 parses to 0-1.
  const XFAIL_TEXT_SEED_RE = /\b(?:knownBug|evaluateKnownBug|xfail)\b/
  const REL_SPEC_RE = /['"]([^'"]*\.?\.\/[^'"]+)['"]/g
  const candidates = new Set<string>()
  for (const entry of rawEntries) {
    if (entry.rel === XFAIL_REL_PATH || XFAIL_TEXT_SEED_RE.test(entry.raw)) {
      candidates.add(entry.rel)
    }
  }
  const hasRealCandidate = [...candidates].some((rel) => rel !== XFAIL_REL_PATH)
  if (!hasRealCandidate) return []
  while (true) {
    let added = false
    for (const entry of rawEntries) {
      if (candidates.has(entry.rel)) continue
      for (const match of entry.raw.matchAll(REL_SPEC_RE)) {
        const resolved = resolveRelativeModule(entry.file, match[1], root)
        if (resolved !== null && candidates.has(resolved)) {
          candidates.add(entry.rel)
          added = true
          break
        }
      }
    }
    if (!added) break
  }
  const files: XfailFileInfo[] = []
  for (const rel of candidates) {
    const entry = byRel.get(rel)
    if (!entry) continue
    const sf = ts.createSourceFile(entry.file, entry.raw, ts.ScriptTarget.Latest, true, /\.(?:tsx|jsx)$/i.test(entry.file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    files.push({ file: entry.file, rel: entry.rel, sf, constStrings: collectConstStrings(sf) })
  }
  const exportsByRel = buildXfailExportGraph(files, root)
  const refs: KnownBugCall[] = []

  const resolveExports = (fromFile: string, rawSpec: string): ExportShape | null => {
    const spec = stripSpecQuery(rawSpec)
    const resolved = resolveRelativeModule(fromFile, spec, root)
    if (resolved !== null && exportsByRel.has(resolved)) return exportsByRel.get(resolved)!
    if (XFAIL_SPECIFIER_RE.test(spec)) return { direct: new Set(KNOWN_BUG_CORE_EXPORTS), namespaces: new Map() }
    return null
  }

  for (const info of files) {
    if (info.rel === XFAIL_REL_PATH) continue
    const bindings = collectKnownBugBindings(info, root, exportsByRel)
    const isDirectOrMemberTarget = (expr: ts.Expression): boolean => {
      const node = unwrap(expr)
      if (ts.isIdentifier(node)) return bindings.directNames.has(node.text)
      if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
        const obj = unwrap(node.expression)
        const prop = propertyAccessName(node, info.constStrings)
        if (ts.isIdentifier(obj) && prop !== null && bindings.namespaces.get(obj.text)?.has(prop)) return true
        const dynSpec = dynamicImportSpecifier(obj, info.constStrings)
        if (dynSpec !== null && prop !== null) {
          const exp = resolveExports(info.file, dynSpec)
          if (exp?.direct.has(prop)) return true
        }
      }
      return false
    }

    const record = (node: ts.Node, bugIdExpr: ts.Expression | undefined) => {
      const line = info.sf.getLineAndCharacterOfPosition(node.getStart(info.sf)).line + 1
      refs.push({
        bugId: resolveBugId(bugIdExpr, info.constStrings),
        file: info.rel,
        line,
      })
    }

    const visit = (node: ts.Node) => {
      // Handle `import('.../xfail.ts').then(m => m.knownBug('BUG-025', ...))`
      if (
        ts.isCallExpression(node)
        && (ts.isPropertyAccessExpression(node.expression) || ts.isElementAccessExpression(node.expression))
        && propertyAccessName(node.expression, info.constStrings) === 'then'
      ) {
        const dynSpec = dynamicImportSpecifier(node.expression.expression, info.constStrings)
        const exp = dynSpec ? resolveExports(info.file, dynSpec) : null
        const cb = node.arguments[0] ? unwrap(node.arguments[0]) : null
        if (exp && cb && (ts.isArrowFunction(cb) || ts.isFunctionExpression(cb)) && cb.parameters[0] && ts.isIdentifier(cb.parameters[0].name)) {
          const paramName = cb.parameters[0].name.text
          const members = new Set<string>([...exp.direct, ...exp.namespaces.keys()])
          const prev = bindings.namespaces.get(paramName)
          bindings.namespaces.set(paramName, members)
          visit(cb.body)
          if (prev) bindings.namespaces.set(paramName, prev)
          else bindings.namespaces.delete(paramName)
          return
        }
      }

      if (ts.isCallExpression(node)) {
        const callee = unwrap(node.expression)
        if (ts.isIdentifier(callee) && bindings.boundBugIds.has(callee.text)) {
          record(node, bindings.boundBugIds.get(callee.text))
        } else if (ts.isIdentifier(callee) && bindings.callAliases.has(callee.text)) {
          record(node, node.arguments[1])
        } else if (isDirectOrMemberTarget(callee)) {
          record(node, node.arguments[0])
        } else if (ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) {
          const method = propertyAccessName(callee, info.constStrings)
          if (method === 'apply' && ts.isIdentifier(unwrap(callee.expression)) && unwrap(callee.expression).getText(info.sf) === 'Reflect') {
            if (node.arguments[0] && ts.isExpression(node.arguments[0]) && isDirectOrMemberTarget(node.arguments[0])) {
              const argsArr = node.arguments[2] ? unwrap(node.arguments[2]) : null
              const first = argsArr && ts.isArrayLiteralExpression(argsArr) && argsArr.elements.length > 0 && ts.isExpression(argsArr.elements[0])
                ? argsArr.elements[0]
                : undefined
              record(node, first)
            }
          } else if ((method === 'call' || method === 'apply') && isDirectOrMemberTarget(callee.expression)) {
            if (method === 'call') {
              record(node, node.arguments[1])
            } else if (node.arguments[1]) {
              const arr = unwrap(node.arguments[1])
              const first = ts.isArrayLiteralExpression(arr) && arr.elements.length > 0 && ts.isExpression(arr.elements[0])
                ? arr.elements[0]
                : undefined
              record(node, first)
            }
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(info.sf)
  }
  return refs
}

export function scanKnownBugs(root: string = REPO_ROOT): KnownBugRef[] {
  return scanKnownBugCalls(root)
    .filter((call): call is KnownBugRef => call.bugId !== null)
}

export function verifyTestArchitecture(root: string = REPO_ROOT): TestArchitectureReport {
  const problems: string[] = []
  const forbiddenReproDirs: string[] = []

  for (const dir of FORBIDDEN_REPRO_DIRS) {
    if (existsSync(join(root, dir))) {
      forbiddenReproDirs.push(dir)
      problems.push(`禁止保留临时复现目录：${dir}（改用所属测试层的 knownBug() 或参数化探针）`)
    }
  }

  const activeIds = readActiveBugIds(root)
  const refs = scanKnownBugCalls(root)
  const xfailBugIdSet = new Set<string>()
  const staleBugIdSet = new Set<string>()

  for (const ref of refs) {
    if (ref.bugId === null) {
      problems.push(`${ref.file}:${ref.line}: knownBug() 的缺陷 ID 无法静态解析（需写成字面量或同文件 const 字面量）`)
      continue
    }
    xfailBugIdSet.add(ref.bugId)
    if (!activeIds.has(ref.bugId)) {
      staleBugIdSet.add(ref.bugId)
      problems.push(`${ref.file}:${ref.line}: knownBug('${ref.bugId}') 对应的缺陷卡不在活跃区（_backlog/bugs/），请转正为普通 test() 或删除`)
    }
  }

  const today = todayLocalIso()
  for (const [exemptRel, meta] of Object.entries(LEGACY_BATCH_NAMED_TEST_FILES)) {
    if (!meta.reason.trim() || !meta.owner.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(meta.expires)) {
      problems.push(`LEGACY_BATCH_NAMED_TEST_FILES['${exemptRel}'] 缺少有效三锁（reason/expires/owner）`)
    } else if (meta.expires < today) {
      problems.push(`LEGACY_BATCH_NAMED_TEST_FILES['${exemptRel}'] 三锁豁免已过期（${meta.expires} < ${today}）`)
    }
    if (root === REPO_ROOT && !existsSync(join(root, exemptRel))) {
      problems.push(`LEGACY_BATCH_NAMED_TEST_FILES['${exemptRel}'] 文件已不存在，请删除过期豁免`)
    }
  }

  let testsExplicitAny = 0
  const anyCountsByFile = new Map<string, number>()
  const clientHooksRel = 'tests/helpers/client-hooks.ts'
  const testImportGraph = new Map<string, readonly string[]>()
  const testRels: string[] = []
  for (const file of walkTsFiles(root, join(root, 'tests'))) {
    const rel = relative(root, file).replaceAll('\\', '/')
    const source = readFileSync(file, 'utf8')
    if (/\bany\b/.test(source)) {
      let fileAnyCount: number
      const cached = anyCountCache.get(file)
      if (cached && cached.source === source) {
        fileAnyCount = cached.count
      } else {
        const scriptKind = /\.(?:tsx|jsx)$/i.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
        const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKind)
        fileAnyCount = 0
        const countAny = (node: ts.Node) => {
          if (node.kind === ts.SyntaxKind.AnyKeyword) fileAnyCount += 1
          ts.forEachChild(node, countAny)
        }
        countAny(sf)
        if (anyCountCache.size >= ANY_CACHE_MAX) anyCountCache.clear()
        anyCountCache.set(file, { source, count: fileAnyCount })
      }
      testsExplicitAny += fileAnyCount
      if (fileAnyCount > 0) anyCountsByFile.set(rel, fileAnyCount)
    }
    const deps: string[] = []
    if (source.includes('client-hooks') || rel.startsWith('tests/helpers/') || rel.endsWith('.test.ts')) {
      for (const spec of moduleSpecifiers(source, file)) {
        const resolved = resolveRelativeModule(file, spec, root)
        if (resolved !== null && resolved.startsWith('tests/')) deps.push(resolved)
      }
    }
    testImportGraph.set(rel, deps)
    if (!rel.endsWith('.test.ts')) continue
    testRels.push(rel)
    if (Object.hasOwn(LEGACY_BATCH_NAMED_TEST_FILES, rel) || LEGACY_REGRESSION_TEST_FILES.has(rel)) continue
    const name = basename(rel)
    if (BATCH_TEST_NAME_RE.test(name)) {
      problems.push(`新测试文件禁止按历史批次命名（bugfix/hunt/repro/vN/regressions），请归入被测模块或不变量族：${rel}`)
    }
  }
  // Propagate client-hooks.ts dependency transitively across tests/helpers/* wrappers.
  const tainted = new Set<string>([clientHooksRel])
  let taintedChanged = true
  while (taintedChanged) {
    taintedChanged = false
    for (const [rel, deps] of testImportGraph) {
      if (tainted.has(rel)) continue
      if (deps.some((d) => tainted.has(d))) {
        tainted.add(rel)
        taintedChanged = true
      }
    }
  }
  const clientHooksTestFiles = testRels.filter((rel) => tainted.has(rel)).length
  const anyRatchetPath = join(root, 'checks', 'rules', 'tests-explicit-any-ratchet.json')
  if (existsSync(anyRatchetPath)) {
    try {
      const parsed = JSON.parse(readFileSync(anyRatchetPath, 'utf8')) as { schema?: unknown; files?: unknown }
      if (!parsed || parsed.schema !== 1 || !parsed.files || typeof parsed.files !== 'object' || Array.isArray(parsed.files)) {
        problems.push('checks/rules/tests-explicit-any-ratchet.json: [tests-explicit-any-ratchet] 基线文件格式非法（需 schema: 1 与 files 对象）')
      } else {
        const baselines = parsed.files as Record<string, unknown>
        for (const [rel, count] of [...anyCountsByFile.entries()].sort(([a], [b]) => a.localeCompare(b))) {
          const rawMax = Object.hasOwn(baselines, rel) ? baselines[rel] : 0
          const max = typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 0 ? rawMax : 0
          if (count > max) {
            problems.push(
              max === 0
                ? `${rel}: [tests-explicit-any-ratchet] 新测试文件禁止引入显式 any（发现 ${count} 处，请改用精确类型或 unknown 边界）`
                : `${rel}: [tests-explicit-any-ratchet] 测试文件显式 any 计数 ${count} 超过按文件冻结上限 ${max}（只降不升）`,
            )
          }
        }
      }
    } catch (error) {
      problems.push(`checks/rules/tests-explicit-any-ratchet.json: [tests-explicit-any-ratchet] 解析失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (testsExplicitAny > MAX_TESTS_EXPLICIT_ANY) {
    problems.push(`tests/: [tests-explicit-any-ratchet] tests/ 显式 any 计数 ${testsExplicitAny} 超过冻结基线 ${MAX_TESTS_EXPLICIT_ANY}（只降不升）`)
  }
  if (clientHooksTestFiles > MAX_CLIENT_HOOKS_TEST_FILES) {
    problems.push(`tests/: [client-hooks-ratchet] 引用假 Hook client-hooks.ts 的测试文件数 ${clientHooksTestFiles} 超过冻结基线 ${MAX_CLIENT_HOOKS_TEST_FILES}（禁止新增，改用真 React SSR 或纯 store Seam）`)
  }

  // no-raw-sleep-in-probes: ban timers/promises, sleep(), and delay Promises in probes/ except probes/shared/wait-for.ts.
  const probesDir = join(root, 'probes')
  if (existsSync(probesDir)) {
    for (const file of walkTsFiles(root, probesDir)) {
      const rel = relative(root, file).replaceAll('\\', '/')
      if (rel === 'probes/shared/wait-for.ts') continue
      const source = readFileSync(file, 'utf8')
      if (!/(?:timers\/promises|sleep|setTimeout|\\u)/.test(source)) continue
      const sf = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)
      const flagSleep = (node: ts.Node, detail: string) => {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
        problems.push(`${rel}:${line}: [no-raw-sleep-in-probes] ${detail}；请改用 probes/shared/wait-for.ts 的 waitFor / waitForDom / waitForFrames`)
      }
      const visitProbe = (node: ts.Node) => {
        if (
          ts.isImportDeclaration(node)
          && ts.isStringLiteral(node.moduleSpecifier)
          && (node.moduleSpecifier.text === 'node:timers/promises' || node.moduleSpecifier.text === 'timers/promises')
        ) {
          flagSleep(node, `禁止直接导入 ${node.moduleSpecifier.text}`)
        }
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'sleep') {
          flagSleep(node, '禁止直接调用 sleep()')
        }
        if (
          ts.isNewExpression(node)
          && ts.isIdentifier(node.expression)
          && node.expression.text === 'Promise'
          && node.arguments
          && node.arguments.length >= 1
        ) {
          const executor = unwrap(node.arguments[0])
          if ((ts.isArrowFunction(executor) || ts.isFunctionExpression(executor)) && executor.parameters.length >= 1) {
            const resolveParam = executor.parameters[0].name
            const resolveName = ts.isIdentifier(resolveParam) ? resolveParam.text : null
            if (resolveName && ts.isCallExpression(executor.body) && ts.isIdentifier(executor.body.expression) && executor.body.expression.text === 'setTimeout') {
              const firstArg = executor.body.arguments[0]
              const secondArg = executor.body.arguments[1]
              const resolvesDirectly = firstArg && ts.isIdentifier(firstArg) && firstArg.text === resolveName
              const isNonZeroDelay = secondArg !== undefined && !(ts.isNumericLiteral(secondArg) && Number(secondArg.text) === 0)
              if (resolvesDirectly && isNonZeroDelay) {
                flagSleep(node, '禁止用 new Promise((r) => setTimeout(r, ms)) 固定延时')
              }
            }
          }
        }
        ts.forEachChild(node, visitProbe)
      }
      visitProbe(sf)
    }
  }

  return {
    problems,
    xfailCount: refs.length,
    xfailBugIds: [...xfailBugIdSet].sort(),
    staleXfailBugIds: [...staleBugIdSet].sort(),
    forbiddenReproDirs,
  }
}
