/**
 * TypeScript AST module specifier extractor for the zero-runtime-dependency
 * boundary gate. Handles static/type-only filtering, `import x = require()`,
 * aliased/globalThis `process`/`require`/`getBuiltinModule`, comma expressions,
 * `.call`/`.apply`, `node:process`, ternary/const dynamic `import()`, and
 * indirect/reassigned `createRequire` factories without false positives on
 * shadowed local parameters or string literals.
 */
import ts from 'typescript'

function unwrap(expr: ts.Expression): ts.Expression {
  let cur = expr
  while (true) {
    if (ts.isParenthesizedExpression(cur)) cur = cur.expression
    else if (ts.isAsExpression(cur)) cur = cur.expression
    else if (ts.isTypeAssertionExpression(cur)) cur = cur.expression
    else if (ts.isNonNullExpression(cur)) cur = cur.expression
    else if (ts.isSatisfiesExpression(cur)) cur = cur.expression
    else if (ts.isAwaitExpression(cur)) cur = cur.expression
    else if (ts.isBinaryExpression(cur) && cur.operatorToken.kind === ts.SyntaxKind.CommaToken) {
      cur = cur.right
    } else return cur
  }
}

function extractSpecifierLiterals(
  node: ts.Expression,
  sourceFile: ts.SourceFile,
  constStrings: ReadonlyMap<string, string>,
  depth = 0,
): string[] {
  if (depth > 8) return []
  const expr = unwrap(node)
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return [expr.text]
  }
  if (ts.isTemplateExpression(expr)) {
    const raw = expr.getText(sourceFile)
    return [raw.length >= 2 && raw.startsWith('`') && raw.endsWith('`') ? raw.slice(1, -1) : raw]
  }
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = extractSpecifierLiterals(expr.left, sourceFile, constStrings, depth + 1)
    const right = extractSpecifierLiterals(expr.right, sourceFile, constStrings, depth + 1)
    if (left.length > 0 && right.length > 0) {
      const out: string[] = []
      for (const l of left) for (const r of right) out.push(`${l}${r}`)
      return out
    }
    return []
  }
  if (ts.isConditionalExpression(expr)) {
    return [
      ...extractSpecifierLiterals(expr.whenTrue, sourceFile, constStrings, depth + 1),
      ...extractSpecifierLiterals(expr.whenFalse, sourceFile, constStrings, depth + 1),
    ]
  }
  if (ts.isIdentifier(expr) && constStrings.has(expr.text)) {
    return [constStrings.get(expr.text)!]
  }
  return []
}

function isModuleId(spec: string): boolean {
  return spec === 'module' || spec === 'node:module'
}

function isProcessModuleId(spec: string): boolean {
  return spec === 'process' || spec === 'node:process'
}

function isPropertyName(expr: ts.PropertyAccessExpression | ts.ElementAccessExpression, name: string): boolean {
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text === name
  const arg = expr.argumentExpression ? unwrap(expr.argumentExpression) : null
  return arg !== null && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) && arg.text === name
}

function isGlobalThisExpr(node: ts.Expression): boolean {
  const expr = unwrap(node)
  return ts.isIdentifier(expr) && expr.text === 'globalThis'
}

function isProcessExpr(node: ts.Expression, processAliases: ReadonlySet<string>): boolean {
  const expr = unwrap(node)
  if (ts.isIdentifier(expr)) return expr.text === 'process' || processAliases.has(expr.text)
  if (ts.isPropertyAccessExpression(expr) || ts.isElementAccessExpression(expr)) {
    return isPropertyName(expr, 'process') && isGlobalThisExpr(expr.expression)
  }
  return false
}

function isRequireExpr(node: ts.Expression, requireFns: ReadonlySet<string>): boolean {
  const expr = unwrap(node)
  if (ts.isIdentifier(expr)) return expr.text === 'require' || requireFns.has(expr.text)
  if (ts.isPropertyAccessExpression(expr) || ts.isElementAccessExpression(expr)) {
    if (isPropertyName(expr, 'require') && isGlobalThisExpr(expr.expression)) return true
    if (isPropertyName(expr, 'resolve') && isRequireExpr(expr.expression, requireFns)) return true
  }
  return false
}

function isGetBuiltinModuleExpr(
  node: ts.Expression,
  processAliases: ReadonlySet<string>,
  getBuiltinAliases: ReadonlySet<string>,
): boolean {
  const expr = unwrap(node)
  if (ts.isIdentifier(expr) && getBuiltinAliases.has(expr.text)) return true
  if (ts.isPropertyAccessExpression(expr) || ts.isElementAccessExpression(expr)) {
    if (isPropertyName(expr, 'getBuiltinModule') && isProcessExpr(expr.expression, processAliases)) return true
  }
  return false
}

function isDynamicImportOf(
  expr: ts.Expression,
  sourceFile: ts.SourceFile,
  constStrings: ReadonlyMap<string, string>,
  match: (spec: string) => boolean,
): boolean {
  const node = unwrap(expr)
  if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword || node.arguments.length < 1) {
    return false
  }
  const arg = node.arguments[0]
  if (!ts.isExpression(arg)) return false
  return extractSpecifierLiterals(arg, sourceFile, constStrings).some(match)
}

function isModuleLoaderCall(
  expr: ts.Expression,
  sourceFile: ts.SourceFile,
  constStrings: ReadonlyMap<string, string>,
  processAliases: ReadonlySet<string>,
  getBuiltinAliases: ReadonlySet<string>,
  requireFns: ReadonlySet<string>,
): boolean {
  const unwrapped = unwrap(expr)
  if (isDynamicImportOf(unwrapped, sourceFile, constStrings, isModuleId)) return true
  if (!ts.isCallExpression(unwrapped) || unwrapped.arguments.length < 1) return false
  const firstArg = unwrapped.arguments[0]
  if (!ts.isExpression(firstArg)) return false
  const specs = extractSpecifierLiterals(firstArg, sourceFile, constStrings)
  if (!specs.some(isModuleId)) return false
  const callee = unwrap(unwrapped.expression)
  return isRequireExpr(callee, requireFns) || isGetBuiltinModuleExpr(callee, processAliases, getBuiltinAliases)
}

function isModuleNamespaceExpr(
  expr: ts.Expression,
  sourceFile: ts.SourceFile,
  constStrings: ReadonlyMap<string, string>,
  moduleNamespaces: ReadonlySet<string>,
  processAliases: ReadonlySet<string>,
  getBuiltinAliases: ReadonlySet<string>,
  requireFns: ReadonlySet<string>,
): boolean {
  const target = unwrap(expr)
  if (ts.isIdentifier(target) && moduleNamespaces.has(target.text)) return true
  return isModuleLoaderCall(target, sourceFile, constStrings, processAliases, getBuiltinAliases, requireFns)
}

function isCreateRequireFactory(
  expr: ts.Expression,
  sourceFile: ts.SourceFile,
  constStrings: ReadonlyMap<string, string>,
  createRequireNames: ReadonlySet<string>,
  moduleNamespaces: ReadonlySet<string>,
  processAliases: ReadonlySet<string>,
  getBuiltinAliases: ReadonlySet<string>,
  requireFns: ReadonlySet<string>,
): boolean {
  const unwrapped = unwrap(expr)
  if (ts.isIdentifier(unwrapped) && createRequireNames.has(unwrapped.text)) return true
  if (ts.isPropertyAccessExpression(unwrapped) || ts.isElementAccessExpression(unwrapped)) {
    if (!isPropertyName(unwrapped, 'createRequire')) return false
    return isModuleNamespaceExpr(unwrapped.expression, sourceFile, constStrings, moduleNamespaces, processAliases, getBuiltinAliases, requireFns)
  }
  return false
}

function bindingPropertyName(element: ts.BindingElement): string | null {
  if (element.propertyName) {
    if (ts.isIdentifier(element.propertyName)) return element.propertyName.text
    if (ts.isStringLiteral(element.propertyName) || ts.isNoSubstitutionTemplateLiteral(element.propertyName)) {
      return element.propertyName.text
    }
    if (ts.isComputedPropertyName(element.propertyName)) {
      const inner = unwrap(element.propertyName.expression)
      if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) return inner.text
    }
    return null
  }
  return ts.isIdentifier(element.name) ? element.name.text : null
}

function isTypeOnlyImport(node: ts.ImportDeclaration): boolean {
  const clause = node.importClause
  if (!clause) return false
  if (clause.isTypeOnly) return true
  if (!clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
    return clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((el) => el.isTypeOnly)
  }
  return false
}

function isTypeOnlyExport(node: ts.ExportDeclaration): boolean {
  if (node.isTypeOnly) return true
  if (node.exportClause && ts.isNamedExports(node.exportClause)) {
    return node.exportClause.elements.length > 0 && node.exportClause.elements.every((el) => el.isTypeOnly)
  }
  return false
}

function collectShadowedParams(sf: ts.SourceFile): Set<string> {
  const shadowed = new Set<string>()
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node) && node.parameters) {
      for (const param of node.parameters) {
        if (ts.isIdentifier(param.name) && param.name.text === 'createRequire') {
          shadowed.add(param.name.text)
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return shadowed
}

function isCallOrApplyOf(
  callee: ts.Expression,
): { target: ts.Expression; method: 'call' | 'apply' } | null {
  if (ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) {
    if (isPropertyName(callee, 'call')) return { target: callee.expression, method: 'call' }
    if (isPropertyName(callee, 'apply')) return { target: callee.expression, method: 'apply' }
  }
  return null
}

export function moduleSpecifiers(text: string | unknown, filePath = 'source.ts'): string[] {
  const source = String(text)
  const isJsx = /\.(?:tsx|jsx)$/i.test(filePath)
  const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS)

  const constStrings = new Map<string, string>()
  const collectConsts = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const specs = extractSpecifierLiterals(node.initializer, sf, constStrings)
      if (specs.length === 1 && !ts.isConditionalExpression(unwrap(node.initializer))) {
        constStrings.set(node.name.text, specs[0])
      }
    }
    ts.forEachChild(node, collectConsts)
  }
  collectConsts(sf)

  const createRequireNames = new Set<string>()
  const moduleNamespaces = new Set<string>()
  const processAliases = new Set<string>()
  const getBuiltinAliases = new Set<string>()
  const requireAliases = new Set<string>()
  const requireContainers = new Map<string, Set<string>>()
  const shadowedCreateRequire = collectShadowedParams(sf)

  const registerAssignment = (target: ts.Node, initExpr: ts.Expression): boolean => {
    const init = unwrap(initExpr)
    let changed = false
    if (ts.isIdentifier(target)) {
      const name = target.text
      if (isProcessExpr(init, processAliases) && !processAliases.has(name)) {
        processAliases.add(name)
        changed = true
      }
      if (isGetBuiltinModuleExpr(init, processAliases, getBuiltinAliases) && !getBuiltinAliases.has(name)) {
        getBuiltinAliases.add(name)
        changed = true
      }
      if (isModuleNamespaceExpr(init, sf, constStrings, moduleNamespaces, processAliases, getBuiltinAliases, new Set(['require'])) && !moduleNamespaces.has(name)) {
        moduleNamespaces.add(name)
        changed = true
      }
      if (isCreateRequireFactory(init, sf, constStrings, createRequireNames, moduleNamespaces, processAliases, getBuiltinAliases, new Set(['require'])) && !createRequireNames.has(name)) {
        createRequireNames.add(name)
        changed = true
      }
      if (ts.isIdentifier(init) && requireAliases.has(init.text) && !requireAliases.has(name)) {
        requireAliases.add(name)
        changed = true
      }
      if (ts.isCallExpression(init) && isCreateRequireFactory(init.expression, sf, constStrings, createRequireNames, moduleNamespaces, processAliases, getBuiltinAliases, new Set(['require']))) {
        if (!requireAliases.has(name)) {
          requireAliases.add(name)
          changed = true
        }
      }
      if (ts.isObjectLiteralExpression(init)) {
        for (const prop of init.properties) {
          if (ts.isPropertyAssignment(prop)) {
            const propName = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : null
            if (!propName) continue
            const propInit = unwrap(prop.initializer)
            const isReqHandle = (ts.isIdentifier(propInit) && requireAliases.has(propInit.text))
              || (ts.isCallExpression(propInit) && isCreateRequireFactory(propInit.expression, sf, constStrings, createRequireNames, moduleNamespaces, processAliases, getBuiltinAliases, new Set(['require'])))
            if (isReqHandle) {
              let set = requireContainers.get(name)
              if (!set) {
                set = new Set()
                requireContainers.set(name, set)
              }
              if (!set.has(propName)) {
                set.add(propName)
                changed = true
              }
            }
          } else if (ts.isShorthandPropertyAssignment(prop) && requireAliases.has(prop.name.text)) {
            let set = requireContainers.get(name)
            if (!set) {
              set = new Set()
              requireContainers.set(name, set)
            }
            if (!set.has(prop.name.text)) {
              set.add(prop.name.text)
              changed = true
            }
          }
        }
      }
    } else if (ts.isObjectBindingPattern(target)) {
      if (isProcessExpr(init, processAliases)) {
        for (const el of target.elements) {
          if (bindingPropertyName(el) === 'getBuiltinModule' && ts.isIdentifier(el.name) && !getBuiltinAliases.has(el.name.text)) {
            getBuiltinAliases.add(el.name.text)
            changed = true
          }
        }
      }
      if (isModuleNamespaceExpr(init, sf, constStrings, moduleNamespaces, processAliases, getBuiltinAliases, new Set(['require']))) {
        for (const el of target.elements) {
          if (bindingPropertyName(el) === 'createRequire' && ts.isIdentifier(el.name) && !createRequireNames.has(el.name.text)) {
            createRequireNames.add(el.name.text)
            changed = true
          }
        }
      }
    }
    return changed
  }

  // Pass 1: collect static imports from module/node:module and process/node:process
  const collectImports = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && !isTypeOnlyImport(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text
      const clause = node.importClause
      if (clause) {
        if (isModuleId(spec)) {
          if (clause.name) moduleNamespaces.add(clause.name.text)
          const named = clause.namedBindings
          if (named && ts.isNamespaceImport(named)) {
            moduleNamespaces.add(named.name.text)
          } else if (named && ts.isNamedImports(named)) {
            for (const el of named.elements) {
              if (el.isTypeOnly) continue
              const imported = el.propertyName ? el.propertyName.text : el.name.text
              if (imported === 'createRequire') createRequireNames.add(el.name.text)
            }
          }
        } else if (isProcessModuleId(spec)) {
          if (clause.name) processAliases.add(clause.name.text)
          const named = clause.namedBindings
          if (named && ts.isNamespaceImport(named)) {
            processAliases.add(named.name.text)
          } else if (named && ts.isNamedImports(named)) {
            for (const el of named.elements) {
              if (el.isTypeOnly) continue
              const imported = el.propertyName ? el.propertyName.text : el.name.text
              if (imported === 'getBuiltinModule') getBuiltinAliases.add(el.name.text)
            }
          }
        }
      }
    }
    ts.forEachChild(node, collectImports)
  }
  collectImports(sf)

  // Pass 2: fixed-point propagation of aliases, let assignments, destructuring, and object containers
  for (let pass = 0; pass < 12; pass += 1) {
    let changed = false
    const propagate = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.initializer) {
        if (registerAssignment(node.name, node.initializer)) changed = true
      } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        if (registerAssignment(node.left, node.right)) changed = true
      }
      ts.forEachChild(node, propagate)
    }
    propagate(sf)
    if (!changed) break
  }

  // Pass 3: collect specifiers in three stable buckets matching existing contract tests:
  // 1) static import/export, import x = require(), dynamic import(), require(), require.resolve()
  // 2) process.getBuiltinModule(...) (including globalThis, aliases, destructured, .call)
  // 3) aliased/inline/wrapped createRequire(...)('pkg') calls (excluding shadowed local param)
  const bucketPrimary: string[] = []
  const bucketBuiltin: string[] = []
  const bucketCreateRequire: string[] = []
  const bareRequire = new Set<string>(['require'])

  const isCreateRequireHandle = (expr: ts.Expression): boolean => {
    const target = unwrap(expr)
    if (ts.isIdentifier(target) && requireAliases.has(target.text)) return true
    if (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) {
      const obj = unwrap(target.expression)
      if (ts.isIdentifier(obj) && requireContainers.has(obj.text)) {
        const props = requireContainers.get(obj.text)!
        if ([...props].some((p) => isPropertyName(target, p))) return true
      }
      if (isPropertyName(target, 'resolve') && isCreateRequireHandle(target.expression)) return true
    }
    if (ts.isCallExpression(target)) {
      const callee = unwrap(target.expression)
      if (ts.isIdentifier(callee) && shadowedCreateRequire.has(callee.text) && createRequireNames.size === 0) {
        return false
      }
      if (isCreateRequireFactory(callee, sf, constStrings, createRequireNames, moduleNamespaces, processAliases, getBuiltinAliases, bareRequire)) {
        return true
      }
    }
    return false
  }

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && !isTypeOnlyImport(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      bucketPrimary.push(node.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(node) && !isTypeOnlyExport(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      bucketPrimary.push(node.moduleSpecifier.text)
    } else if (
      ts.isImportEqualsDeclaration(node)
      && ts.isExternalModuleReference(node.moduleReference)
      && ts.isStringLiteral(node.moduleReference.expression)
    ) {
      bucketPrimary.push(node.moduleReference.expression.text)
    } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const rawCallee = unwrap(node.expression)
      const callApply = isCallOrApplyOf(rawCallee)
      const callee = callApply ? unwrap(callApply.target) : rawCallee
      const specArg = callApply
        ? (callApply.method === 'call' ? node.arguments[1] : (() => {
            const arr = node.arguments[1] ? unwrap(node.arguments[1]) : null
            return arr && ts.isArrayLiteralExpression(arr) && arr.elements.length > 0 ? arr.elements[0] : undefined
          })())
        : node.arguments[0]

      if (specArg && ts.isExpression(specArg)) {
        const specs = extractSpecifierLiterals(specArg, sf, constStrings)
        if (specs.length > 0) {
          if (!callApply && callee.kind === ts.SyntaxKind.ImportKeyword) {
            bucketPrimary.push(...specs)
          } else if (isRequireExpr(callee, bareRequire)) {
            bucketPrimary.push(...specs)
          } else if (isGetBuiltinModuleExpr(callee, processAliases, getBuiltinAliases)) {
            bucketBuiltin.push(...specs)
          } else if (isCreateRequireHandle(callee)) {
            bucketCreateRequire.push(...specs)
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)

  return [...bucketPrimary, ...bucketBuiltin, ...bucketCreateRequire]
}
