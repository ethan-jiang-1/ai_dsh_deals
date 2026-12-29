#!/usr/bin/env node
/**
 * Zero-dependency TypeScript AST static contract gate for `src/client/`,
 * `tests/client/`, and `probes/` (Stage 3 L2 client parity with `code-invariants.ts`).
 *
 * Enforces 9 client contract rules:
 *   1. `no-phantom-dsh-client-api`: ban invented `setExpanded`, `sidebarRight.expanded`,
 *      `initializeDefault().value`, boolean `sidebarRight.openTab(..., { replaceTab })`,
 *      and `openResource` passing both `preferNewPane` and `destination`.
 *   2. `no-fake-dark-theme-selector`: ban `[data-theme="dark"]` / `setAttribute('data-theme', ...)`
 *      in `src/client/` and `probes/`, and ban theme mutation/CSS regexes in `tests/client/`
 *      (allowing negative-guard string checks such as `.includes('[data-theme="dark"]')`).
 *   3. `no-root-dbt-token-freeze`: ban defining `--dbt-*` custom properties inside `:root`.
 *   4. `no-undefined-dbt-class`: every literal `dbt-*` class used in `className` or
 *      `classList.*` in `src/client/*.ts` must be defined in `styles.ts`.
 *   5. `no-raw-clipboard-write`: ban direct `clipboard.writeText(...)` outside
 *      `interaction-primitives.ts`.
 *   6. `no-unguarded-enter-submit`: require `key === 'Enter'` checks in handlers to be
 *      guarded by `isImeEnter`, `isComposing`, or `keyCode === 229`.
 *   7. `no-unscoped-standalone-brand`: require standalone brand slots, `document.title`,
 *      favicon mutations, and boot `layout.selectPanel()` calls to be gated by
 *      `createStandaloneSlotController` / `shellMode === 'standalone'` (or live in
 *      `dsh-bridge.ts`).
 *   8. `no-client-chinese-reverse-translator`: ban CJK/`\u4e00` regexes and Chinese
 *      verdict/risk/health/label string comparisons, switch cases, and map keys in
 *      `src/client/` (recursive) outside `locales.ts`, `handoff-prompts.ts`, and `styles.ts`
 *      (allowing `connector-model.ts` `DEFAULT_SAMPLE_ROWS` CSV headers narrowly).
 *   9. `no-conditional-hook-call`: ban calling React/custom hooks inside conditionals,
 *      loops, `switch`, `try/catch`, or after conditional early `return`/`throw`
 *      (allowing only positive self-capability guards like `typeof X === 'function' ? X(...) : fallback`).
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { walkTsFiles } from '../lib/shared-fs.ts'

export const CLIENT_CONTRACT_RULE_IDS = [
  'no-phantom-dsh-client-api',
  'no-fake-dark-theme-selector',
  'no-root-dbt-token-freeze',
  'no-undefined-dbt-class',
  'no-raw-clipboard-write',
  'no-unguarded-enter-submit',
  'no-unscoped-standalone-brand',
  'no-client-chinese-reverse-translator',
  'no-conditional-hook-call',
  'no-unknown-icon-name',
  'no-unlabeled-icon-button',
] as const

export type ClientContractRuleId = (typeof CLIENT_CONTRACT_RULE_IDS)[number]

export interface ClientContractsReport {
  readonly problems: string[]
  readonly scanned: number
}

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const CLIENT_DIR_REL = 'packages/dsh-deals-butler/src/client'
const STYLES_REL = `${CLIENT_DIR_REL}/styles.ts`
const HELPERS_REL = `${CLIENT_DIR_REL}/helpers.ts`
const INTERACTION_PRIMITIVES_REL = `${CLIENT_DIR_REL}/interaction-primitives.ts`
const DSH_BRIDGE_REL = `${CLIENT_DIR_REL}/dsh-bridge.ts`
const CONNECTOR_MODEL_REL = `${CLIENT_DIR_REL}/connector-model.ts`
const CLIENT_CJK_ALLOWED_FILES: ReadonlySet<string> = new Set([
  `${CLIENT_DIR_REL}/locales.ts`,
  `${CLIENT_DIR_REL}/handoff-prompts.ts`,
  STYLES_REL,
])
const CJK_CHAR_RE = /[\u4e00-\u9fff]/
const CJK_ESCAPE_RE = /\\u(?:4e00|9fff|\{4e00\}|\{9fff\})|\\p\{(?:Script=)?Han\}/i
const STRING_COMPARE_OPS: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
])
const STRING_MATCH_METHODS: ReadonlySet<string> = new Set([
  'includes',
  'startsWith',
  'endsWith',
  'match',
  'search',
  'indexOf',
  'lastIndexOf',
  'replace',
  'replaceAll',
])
const STANDALONE_ONLY_SLOTS: ReadonlySet<string> = new Set([
  'sidebar.brand.mark',
  'sidebar.brand.name',
  'conversation.hero.brand.mark',
  'sidebar.right.tab.guide',
  'conversation.input.permission',
  'conversation.view',
])
const RIGHTBAR_RECEIVER_RE = /^(?:sr|rightbar|sidebarRight)$/i
const RIGHTBAR_RECEIVER_SUFFIX_RE = /(?:sidebarRight|rightbar)$/i
const DATA_THEME_ATTR_RE = /\[data-theme\b/i
const DATA_THEME_RE = /data-theme/i
const DBT_CLASS_DEF_RE = /\.(dbt-[a-z0-9_-]+)/g
const DBT_CLASS_TOKEN_RE = /^dbt-[a-z0-9_-]+$/
const CLASS_LIST_METHODS: ReadonlySet<string> = new Set(['add', 'remove', 'toggle', 'contains'])

function lineOf(sf: ts.SourceFile, pos: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
}

function stripJsComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '')
}

function parseTs(rel: string, text: string): ts.SourceFile {
  const kind = rel.endsWith('.tsx') || rel.endsWith('.jsx')
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS
  return ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, kind)
}

function propNameText(name: ts.PropertyName | undefined): string | null {
  if (!name) return null
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) {
    return name.text
  }
  return null
}

function extractCssChunksFromStyles(sf: ts.SourceFile): Array<{ readonly text: string; readonly startPos: number }> {
  const chunks: Array<{ readonly text: string; readonly startPos: number }> = []
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      chunks.push({ text: node.text, startPos: node.getStart(sf) })
      return
    }
    if (ts.isTemplateExpression(node)) {
      const parts = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)]
      chunks.push({ text: parts.join('/*expr*/'), startPos: node.getStart(sf) })
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return chunks
}

function collectDefinedDbtClasses(stylesText: string): Set<string> {
  const defined = new Set<string>()
  const sf = parseTs(STYLES_REL, stylesText)
  for (const chunk of extractCssChunksFromStyles(sf)) {
    const clean = stripCssComments(chunk.text)
    for (const match of clean.matchAll(DBT_CLASS_DEF_RE)) {
      if (match[1]) defined.add(match[1])
    }
  }
  return defined
}

function collectRegisteredIconNames(helpersText: string): Set<string> {
  const names = new Set<string>()
  const sf = parseTs(HELPERS_REL, helpersText)
  const visit = (node: ts.Node): void => {
    if (
      ts.isFunctionDeclaration(node)
      && node.name?.text === 'Icon'
      && node.body
    ) {
      const scanBody = (inner: ts.Node): void => {
        if (
          ts.isVariableDeclaration(inner)
          && ts.isIdentifier(inner.name)
          && inner.name.text === 'paths'
          && inner.initializer
          && ts.isObjectLiteralExpression(inner.initializer)
        ) {
          for (const prop of inner.initializer.properties) {
            const key = propNameText(prop.name)
            if (key) names.add(key)
          }
          return
        }
        ts.forEachChild(inner, scanBody)
      }
      scanBody(node.body)
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return names
}

function isElementCreateCall(node: ts.CallExpression): boolean {
  const callee = stripExprParens(node.expression)
  if (ts.isIdentifier(callee)) return callee.text === 'h' || callee.text === 'createElement'
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text === 'createElement'
  return false
}

function isIconCall(node: ts.Expression): boolean {
  const clean = stripExprParens(node)
  if (!ts.isCallExpression(clean) || !isElementCreateCall(clean)) return false
  const tag = clean.arguments[0]
  if (!tag) return false
  const cleanTag = stripExprParens(tag)
  return (ts.isIdentifier(cleanTag) && cleanTag.text === 'Icon')
    || (ts.isPropertyAccessExpression(cleanTag) && cleanTag.name.text === 'Icon')
}

function extractStringBranches(expr: ts.Expression, out: Array<{ readonly value: string; readonly pos: number }>): void {
  const clean = stripExprParens(expr)
  if (ts.isStringLiteral(clean) || ts.isNoSubstitutionTemplateLiteral(clean)) {
    out.push({ value: clean.text, pos: clean.getStart() })
    return
  }
  if (ts.isConditionalExpression(clean)) {
    extractStringBranches(clean.whenTrue, out)
    extractStringBranches(clean.whenFalse, out)
    return
  }
  if (ts.isBinaryExpression(clean)) {
    const op = clean.operatorToken.kind
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
      extractStringBranches(clean.left, out)
      extractStringBranches(clean.right, out)
    }
  }
}

function isEmptyElementArg(expr: ts.Expression): boolean {
  const clean = stripExprParens(expr)
  if (
    clean.kind === ts.SyntaxKind.NullKeyword
    || clean.kind === ts.SyntaxKind.FalseKeyword
    || clean.kind === ts.SyntaxKind.TrueKeyword
    || (ts.isIdentifier(clean) && clean.text === 'undefined')
  ) {
    return true
  }
  if ((ts.isStringLiteral(clean) || ts.isNoSubstitutionTemplateLiteral(clean)) && clean.text.trim() === '') {
    return true
  }
  return false
}

function checkRootDbtTokenFreeze(
  rel: string,
  sf: ts.SourceFile,
  fail: (ruleId: ClientContractRuleId, file: string, line: number, msg: string) => void,
): void {
  for (const chunk of extractCssChunksFromStyles(sf)) {
    const css = stripCssComments(chunk.text)
    const baseLine = lineOf(sf, chunk.startPos)
    const stack: Array<{ readonly selector: string; readonly line: number; body: string }> = []
    let pending = ''
    let curLine = baseLine
    let pendingStartLine = baseLine

    for (let i = 0; i < css.length; i += 1) {
      const ch = css[i]!
      if (ch === '\n') {
        curLine += 1
        pending += ch
        continue
      }
      if (ch === ';') {
        if (stack.length > 0) stack[stack.length - 1]!.body += `${pending};`
        pending = ''
        pendingStartLine = curLine
        continue
      }
      if (ch === '{') {
        const selector = pending.trim()
        stack.push({ selector, line: pendingStartLine, body: '' })
        pending = ''
        pendingStartLine = curLine
        continue
      }
      if (ch === '}') {
        const top = stack.pop()
        if (top) {
          top.body += pending
          if (/(?:^|[,\s>+~]):root(?=$|[\s,>+~.:#[])/.test(top.selector)) {
            const hit = /(--dbt-[a-z0-9-]+)\s*:/.exec(top.body)
            if (hit) {
              fail(
                'no-root-dbt-token-freeze',
                rel,
                top.line,
                `禁止在 :root 下冻结 ${hit[1]}（请定义在 body 上以跟随 DSH body[data-ds-dark-theme]）`,
              )
            }
          }
        }
        pending = ''
        pendingStartLine = curLine
        continue
      }
      if (pending.trim() === '' && ch.trim() !== '') pendingStartLine = curLine
      pending += ch
    }
  }
}

function isRightbarExpr(node: ts.Expression, isRightbarVar?: (name: string) => boolean): boolean {
  let cur: ts.Expression = node
  while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isNonNullExpression(cur)) {
    cur = cur.expression
  }
  if (ts.isIdentifier(cur)) {
    return RIGHTBAR_RECEIVER_RE.test(cur.text) || RIGHTBAR_RECEIVER_SUFFIX_RE.test(cur.text) || Boolean(isRightbarVar?.(cur.text))
  }
  if (ts.isPropertyAccessExpression(cur)) {
    return RIGHTBAR_RECEIVER_RE.test(cur.name.text) || RIGHTBAR_RECEIVER_SUFFIX_RE.test(cur.name.text)
  }
  if (
    ts.isCallExpression(cur)
    && ts.isPropertyAccessExpression(cur.expression)
    && cur.expression.name.text === 'get'
    && cur.arguments[0]
    && (ts.isStringLiteral(cur.arguments[0]) || ts.isNoSubstitutionTemplateLiteral(cur.arguments[0]))
    && cur.arguments[0].text === 'sidebarRight'
  ) {
    return true
  }
  if (ts.isBinaryExpression(cur) && (cur.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || cur.operatorToken.kind === ts.SyntaxKind.BarBarToken)) {
    return isRightbarExpr(cur.left, isRightbarVar) || isRightbarExpr(cur.right, isRightbarVar)
  }
  return false
}

function receiverContainsInitializeDefault(node: ts.Expression): boolean {
  let cur: ts.Expression = node
  while (
    ts.isParenthesizedExpression(cur)
    || ts.isAsExpression(cur)
    || ts.isNonNullExpression(cur)
    || ts.isAwaitExpression(cur)
  ) {
    cur = cur.expression
  }
  if (ts.isCallExpression(cur)) {
    const callee = cur.expression
    if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'initializeDefault') return true
    if (ts.isIdentifier(callee) && callee.text === 'initializeDefault') return true
  }
  return false
}

function isCallToSetOrRemoveDataTheme(node: ts.CallExpression): boolean {
  if (!ts.isPropertyAccessExpression(node.expression)) return false
  const method = node.expression.name.text
  if (method !== 'setAttribute' && method !== 'removeAttribute') return false
  const first = node.arguments[0]
  return Boolean(
    first
    && (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first))
    && first.text === 'data-theme',
  )
}

function hasObjectProp(obj: ts.ObjectLiteralExpression, key: string): ts.ObjectLiteralElementLike | null {
  for (const prop of obj.properties) {
    if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop) || ts.isMethodDeclaration(prop)) {
      if (propNameText(prop.name) === key) return prop
    }
  }
  return null
}

function isBooleanLiteral(expr: ts.Expression): boolean {
  return expr.kind === ts.SyntaxKind.TrueKeyword || expr.kind === ts.SyntaxKind.FalseKeyword
}

function collectClassTokensFromLiteral(raw: string, skipFirst: boolean, skipLast: boolean): string[] {
  const out: string[] = []
  const leadingSpace = /^\s/.test(raw)
  const trailingSpace = /\s$/.test(raw)
  const tokens = raw.split(/\s+/).filter(Boolean)
  for (let i = 0; i < tokens.length; i += 1) {
    if (skipFirst && i === 0 && !leadingSpace) continue
    if (skipLast && i === tokens.length - 1 && !trailingSpace) continue
    const token = tokens[i]!
    if (DBT_CLASS_TOKEN_RE.test(token)) out.push(token)
  }
  return out
}

function extractClassNamesFromExpr(expr: ts.Expression, out: Array<{ readonly cls: string; readonly pos: number }>): void {
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr)) {
    extractClassNamesFromExpr(expr.expression, out)
    return
  }
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    for (const cls of collectClassTokensFromLiteral(expr.text, false, false)) {
      out.push({ cls, pos: expr.getStart() })
    }
    return
  }
  if (ts.isTemplateExpression(expr)) {
    for (const cls of collectClassTokensFromLiteral(expr.head.text, false, true)) {
      out.push({ cls, pos: expr.head.getStart() })
    }
    for (const span of expr.templateSpans) {
      const isTail = ts.isTemplateTail(span.literal)
      for (const cls of collectClassTokensFromLiteral(span.literal.text, true, !isTail)) {
        out.push({ cls, pos: span.literal.getStart() })
      }
      extractClassNamesFromExpr(span.expression, out)
    }
    return
  }
  if (ts.isConditionalExpression(expr)) {
    extractClassNamesFromExpr(expr.whenTrue, out)
    extractClassNamesFromExpr(expr.whenFalse, out)
    return
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind
    if (
      op === ts.SyntaxKind.BarBarToken
      || op === ts.SyntaxKind.QuestionQuestionToken
      || op === ts.SyntaxKind.AmpersandAmpersandToken
      || op === ts.SyntaxKind.PlusToken
    ) {
      extractClassNamesFromExpr(expr.left, out)
      extractClassNamesFromExpr(expr.right, out)
    }
    return
  }
  if (ts.isCallExpression(expr) && ts.isPropertyAccessExpression(expr.expression) && expr.expression.name.text === 'join') {
    let target: ts.Expression = expr.expression.expression
    if (
      ts.isCallExpression(target)
      && ts.isPropertyAccessExpression(target.expression)
      && target.expression.name.text === 'filter'
    ) {
      target = target.expression.expression
    }
    if (ts.isArrayLiteralExpression(target)) {
      for (const item of target.elements) extractClassNamesFromExpr(item, out)
    }
  }
}

const IME_GUARD_RE = /\bisImeEnter\b|\bisComposing\b|\bkeyCode\s*===?\s*229\b|\b229\s*===?\s*\w*\.?keyCode\b/

function isShellModeComparison(expr: ts.Expression, opKind: ts.SyntaxKind): boolean {
  let cur = expr
  while (ts.isParenthesizedExpression(cur)) cur = cur.expression
  if (!ts.isBinaryExpression(cur)) return false
  if (cur.operatorToken.kind !== opKind) return false
  const isShellModeRef = (e: ts.Expression): boolean =>
    (ts.isIdentifier(e) && e.text === 'shellMode')
    || (ts.isPropertyAccessExpression(e) && e.name.text === 'shellMode')
  const isStandaloneLit = (e: ts.Expression): boolean =>
    (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) && e.text === 'standalone'
  return (isShellModeRef(cur.left) && isStandaloneLit(cur.right))
    || (isStandaloneLit(cur.left) && isShellModeRef(cur.right))
}

function isPositiveStandaloneGuard(expr: ts.Expression): boolean {
  let cur = expr
  while (ts.isParenthesizedExpression(cur)) cur = cur.expression
  if (isShellModeComparison(cur, ts.SyntaxKind.EqualsEqualsEqualsToken)) return true
  if (ts.isBinaryExpression(cur) && cur.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    return isPositiveStandaloneGuard(cur.left) || isPositiveStandaloneGuard(cur.right)
  }
  return false
}

function guaranteesStandaloneOnExit(expr: ts.Expression): boolean {
  let cur = expr
  while (ts.isParenthesizedExpression(cur)) cur = cur.expression
  if (isShellModeComparison(cur, ts.SyntaxKind.EqualsEqualsToken)) return false
  if (isShellModeComparison(cur, ts.SyntaxKind.ExclamationEqualsEqualsToken)) return true
  if (ts.isBinaryExpression(cur) && cur.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
    return guaranteesStandaloneOnExit(cur.left) || guaranteesStandaloneOnExit(cur.right)
  }
  return false
}

function isDirectReturnStatement(stmt: ts.Statement): boolean {
  if (ts.isReturnStatement(stmt)) return true
  if (ts.isBlock(stmt)) {
    return stmt.statements.some((inner) => ts.isReturnStatement(inner))
  }
  return false
}

function isFunctionBoundary(node: ts.Node): boolean {
  return ts.isArrowFunction(node)
    || ts.isFunctionExpression(node)
    || ts.isFunctionDeclaration(node)
    || ts.isMethodDeclaration(node)
}

function hasPrecedingImeEarlyReturn(node: ts.Node, sf: ts.SourceFile): boolean {
  let cur: ts.Node | undefined = node
  while (cur && !isFunctionBoundary(cur)) {
    const parent: ts.Node | undefined = cur.parent
    if (parent && ts.isBlock(parent)) {
      for (const stmt of parent.statements) {
        if (stmt.getStart(sf) >= cur.getStart(sf)) break
        if (
          ts.isIfStatement(stmt)
          && IME_GUARD_RE.test(stripJsComments(stmt.expression.getText(sf)))
          && isDirectReturnStatement(stmt.thenStatement)
        ) {
          return true
        }
      }
    }
    cur = parent
  }
  return false
}

function isEnterCheckGuarded(binNode: ts.BinaryExpression, sf: ts.SourceFile): boolean {
  // 1. Check controlling && chain (not ||)
  let exprCur: ts.Node = binNode
  while (exprCur.parent && ts.isParenthesizedExpression(exprCur.parent)) {
    exprCur = exprCur.parent
  }
  while (exprCur.parent && ts.isBinaryExpression(exprCur.parent)) {
    const parentBin = exprCur.parent
    if (parentBin.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      if (IME_GUARD_RE.test(stripJsComments(parentBin.getText(sf)))) return true
    }
    exprCur = parentBin
    while (exprCur.parent && ts.isParenthesizedExpression(exprCur.parent)) exprCur = exprCur.parent
  }

  // 2. Check enclosing IfStatement condition up to the function boundary
  let cur: ts.Node | undefined = binNode.parent
  while (cur && !isFunctionBoundary(cur)) {
    if (ts.isIfStatement(cur)) {
      if (
        cur.thenStatement.getStart(sf) <= binNode.getStart(sf)
        && binNode.getEnd() <= cur.thenStatement.getEnd()
        && IME_GUARD_RE.test(stripJsComments(cur.expression.getText(sf)))
      ) {
        return true
      }
    }
    cur = cur.parent
  }

  // 3. Check preceding early-return guard in enclosing block(s)
  return hasPrecedingImeEarlyReturn(binNode, sf)
}

function isStandaloneGuarded(node: ts.Node, sf: ts.SourceFile): boolean {
  let cur: ts.Node | undefined = node.parent
  while (cur) {
    if (
      ts.isCallExpression(cur)
      && ts.isIdentifier(cur.expression)
      && cur.expression.text === 'createStandaloneSlotController'
    ) {
      return true
    }
    if (ts.isIfStatement(cur)) {
      if (
        isPositiveStandaloneGuard(cur.expression)
        && cur.thenStatement.getStart(sf) <= node.getStart(sf)
        && node.getEnd() <= cur.thenStatement.getEnd()
      ) {
        return true
      }
      if (
        guaranteesStandaloneOnExit(cur.expression)
        && cur.elseStatement
        && cur.elseStatement.getStart(sf) <= node.getStart(sf)
        && node.getEnd() <= cur.elseStatement.getEnd()
      ) {
        return true
      }
    }
    if (ts.isBlock(cur)) {
      for (const stmt of cur.statements) {
        if (stmt.getStart(sf) >= node.getStart(sf)) break
        if (ts.isIfStatement(stmt) && guaranteesStandaloneOnExit(stmt.expression) && isDirectReturnStatement(stmt.thenStatement)) {
          return true
        }
      }
    }
    cur = cur.parent
  }
  return false
}

function isBootCallbackCall(call: ts.CallExpression): boolean {
  const callee = call.expression
  if (ts.isPropertyAccessExpression(callee)) {
    const method = callee.name.text
    if (method === 'effect' || method === 'then') return true
    if (method === 'inject') return true
  }
  if (ts.isIdentifier(callee) && callee.text === 'setTimeout') return true
  return false
}

function isInsideBootApplyDirect(node: ts.Node): boolean {
  let cur: ts.Node | undefined = node.parent
  while (cur) {
    if (isFunctionBoundary(cur)) {
      const name = ts.isFunctionDeclaration(cur) || ts.isMethodDeclaration(cur)
        ? propNameText(cur.name)
        : null
      if (name === 'apply') return true
      if (ts.isPropertyAssignment(cur.parent) && propNameText(cur.parent.name) === 'apply') return true
      if (name && /^[A-Z]/.test(name)) return false
      if (ts.isPropertyAssignment(cur.parent)) {
        const propName = propNameText(cur.parent.name)
        if (propName && /^(?:on[A-Z]|run|resolve|handle[A-Z])/.test(propName)) return false
      }
      if (ts.isCallExpression(cur.parent) && isBootCallbackCall(cur.parent)) {
        cur = cur.parent.parent
        continue
      }
      return false
    }
    cur = cur.parent
  }
  return true
}

function extractSlotNameFromCall(node: ts.CallExpression): string | null {
  if (!ts.isPropertyAccessExpression(node.expression)) return null
  const method = node.expression.name.text
  if (method !== 'register' && method !== 'inject') return null
  const receiver = node.expression.expression
  const isSlots = (ts.isPropertyAccessExpression(receiver) && receiver.name.text === 'slots')
    || (ts.isIdentifier(receiver) && receiver.text === 'slots')
  if (!isSlots) return null
  const first = node.arguments[0]
  if (!first) return null
  if (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first)) return first.text
  if (ts.isObjectLiteralExpression(first)) {
    const nameProp = hasObjectProp(first, 'name')
    if (nameProp && ts.isPropertyAssignment(nameProp)) {
      const init = nameProp.initializer
      if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) return init.text
    }
  }
  return null
}

function isClipboardProp(node: ts.Expression): boolean {
  let cur: ts.Expression = node
  while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isNonNullExpression(cur)) {
    cur = cur.expression
  }
  if (ts.isIdentifier(cur) && cur.text === 'clipboard') return true
  if (ts.isPropertyAccessExpression(cur) && cur.name.text === 'clipboard') return true
  return false
}

function isStaticStringWithCjk(node: ts.Expression | undefined): string | null {
  if (!node) return null
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return CJK_CHAR_RE.test(node.text) ? node.text : null
  }
  return null
}

function isInsideDefaultSampleRows(node: ts.Node): boolean {
  let cur: ts.Node | undefined = node.parent
  while (cur) {
    if (ts.isVariableDeclaration(cur) && ts.isIdentifier(cur.name) && cur.name.text === 'DEFAULT_SAMPLE_ROWS') {
      return true
    }
    cur = cur.parent
  }
  return false
}

function stripExprParens(expr: ts.Expression): ts.Expression {
  let cur = expr
  while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isNonNullExpression(cur)) cur = cur.expression
  return cur
}

const HOOK_RECEIVERS: ReadonlySet<string> = new Set(['React', 'hookReact', 'props', 'hooks', 'react'])

function hookCalleeSignature(node: ts.CallExpression): string | null {
  const expr = stripExprParens(node.expression)
  if (ts.isIdentifier(expr) && /^use[A-Z]\w*$/.test(expr.text)) return expr.text
  if (ts.isPropertyAccessExpression(expr) && /^use[A-Z]\w*$/.test(expr.name.text)) {
    const obj = stripExprParens(expr.expression)
    if (ts.isIdentifier(obj) && HOOK_RECEIVERS.has(obj.text)) {
      return `${obj.text}.${expr.name.text}`
    }
  }
  return null
}

function normalizedCalleeChain(expr: ts.Expression): string | null {
  const clean = stripExprParens(expr)
  if (ts.isIdentifier(clean)) return clean.text
  if (ts.isPropertyAccessExpression(clean)) {
    const base = normalizedCalleeChain(clean.expression)
    return base ? `${base}.${clean.name.text}` : null
  }
  return null
}

function isPositiveSelfCapabilityGuard(cond: ts.Expression, calleeText: string): boolean {
  const clean = stripExprParens(cond)
  if (normalizedCalleeChain(clean) === calleeText) return true
  if (
    ts.isBinaryExpression(clean)
    && (clean.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken || clean.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken)
  ) {
    const checkTypeof = (a: ts.Expression, b: ts.Expression): boolean => {
      const lhs = stripExprParens(a)
      const rhs = stripExprParens(b)
      return ts.isTypeOfExpression(lhs)
        && ts.isStringLiteral(rhs)
        && rhs.text === 'function'
        && normalizedCalleeChain(lhs.expression) === calleeText
    }
    if (checkTypeof(clean.left, clean.right) || checkTypeof(clean.right, clean.left)) return true
  }
  return false
}

function isNegativeSelfCapabilityGuard(cond: ts.Expression, calleeText: string): boolean {
  const clean = stripExprParens(cond)
  if (ts.isPrefixUnaryExpression(clean) && clean.operator === ts.SyntaxKind.ExclamationToken) {
    return normalizedCalleeChain(clean.operand) === calleeText
  }
  if (
    ts.isBinaryExpression(clean)
    && (clean.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken || clean.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsToken)
  ) {
    const checkTypeof = (a: ts.Expression, b: ts.Expression): boolean => {
      const lhs = stripExprParens(a)
      const rhs = stripExprParens(b)
      return ts.isTypeOfExpression(lhs)
        && ts.isStringLiteral(rhs)
        && rhs.text === 'function'
        && normalizedCalleeChain(lhs.expression) === calleeText
    }
    if (checkTypeof(clean.left, clean.right) || checkTypeof(clean.right, clean.left)) return true
  }
  return false
}

type BranchGuard =
  | { readonly kind: 'capability'; readonly expr: ts.Expression; readonly negated: boolean }
  | { readonly kind: 'negated-exit'; readonly expr: ts.Expression }
  | { readonly kind: 'unconditional-ban' }

function statementHasEarlyExit(node: ts.Node): boolean {
  let found = false
  const walk = (n: ts.Node): void => {
    if (found) return
    if (
      ts.isFunctionDeclaration(n)
      || ts.isFunctionExpression(n)
      || ts.isArrowFunction(n)
      || ts.isMethodDeclaration(n)
      || ts.isClassDeclaration(n)
    ) {
      return
    }
    if (
      ts.isReturnStatement(n)
      || ts.isThrowStatement(n)
      || ts.isContinueStatement(n)
      || ts.isBreakStatement(n)
    ) {
      found = true
      return
    }
    ts.forEachChild(n, walk)
  }
  walk(node)
  return found
}

function isUnconditionalExitStmt(stmt: ts.Statement): boolean {
  if (ts.isReturnStatement(stmt) || ts.isThrowStatement(stmt)) return true
  if (ts.isBlock(stmt) && stmt.statements.length > 0) {
    const last = stmt.statements[stmt.statements.length - 1]
    return ts.isReturnStatement(last) || ts.isThrowStatement(last)
  }
  return false
}

function checkConditionalHookCalls(rel: string, sf: ts.SourceFile, fail: (ruleId: ClientContractRuleId, rel: string, line: number, message: string) => void): void {
  const banGuard: BranchGuard = { kind: 'unconditional-ban' }

  const visit = (node: ts.Node, branchGuards: readonly BranchGuard[]): void => {
    if (ts.isCallExpression(node)) {
      const sig = hookCalleeSignature(node)
      if (sig !== null && branchGuards.length > 0) {
        const allPositiveSelfGuards = branchGuards.every((g) => {
          if (g.kind === 'capability') return !g.negated && isPositiveSelfCapabilityGuard(g.expr, sig)
          if (g.kind === 'negated-exit') return isNegativeSelfCapabilityGuard(g.expr, sig)
          return false
        })
        if (!allPositiveSelfGuards) {
          fail(
            'no-conditional-hook-call',
            rel,
            lineOf(sf, node.getStart(sf)),
            `禁止在条件、循环、try/catch 或提前 return 之后调用 Hook \`${sig}()\`（违反 React Rules of Hooks，请提升到组件顶层无条件调用）`,
          )
        }
      }
    }
    if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node)) {
      if (ts.isFunctionDeclaration(node) && node.body) visit(node.body, [])
      else if (ts.isFunctionExpression(node) && node.body) visit(node.body, [])
      else if (ts.isArrowFunction(node)) visit(node.body, [])
      else if (ts.isMethodDeclaration(node) && node.body) visit(node.body, [])
      return
    }
    if (ts.isBlock(node)) {
      let guards: readonly BranchGuard[] = branchGuards
      for (const stmt of node.statements) {
        visit(stmt, guards)
        if ((ts.isIfStatement(stmt) || ts.isSwitchStatement(stmt)) && statementHasEarlyExit(stmt)) {
          if (ts.isIfStatement(stmt) && !stmt.elseStatement && isUnconditionalExitStmt(stmt.thenStatement)) {
            guards = [...guards, { kind: 'negated-exit', expr: stmt.expression }]
          } else {
            guards = [...guards, banGuard]
          }
        }
      }
      return
    }
    if (ts.isConditionalExpression(node)) {
      visit(node.condition, branchGuards)
      visit(node.whenTrue, [...branchGuards, { kind: 'capability', expr: node.condition, negated: false }])
      visit(node.whenFalse, [...branchGuards, { kind: 'capability', expr: node.condition, negated: true }])
      return
    }
    if (ts.isIfStatement(node)) {
      visit(node.expression, branchGuards)
      visit(node.thenStatement, [...branchGuards, { kind: 'capability', expr: node.expression, negated: false }])
      if (node.elseStatement) {
        visit(node.elseStatement, [...branchGuards, { kind: 'capability', expr: node.expression, negated: true }])
      }
      return
    }
    if (ts.isBinaryExpression(node)) {
      const kind = node.operatorToken.kind
      if (kind === ts.SyntaxKind.AmpersandAmpersandToken) {
        visit(node.left, branchGuards)
        visit(node.right, [...branchGuards, { kind: 'capability', expr: node.left, negated: false }])
        return
      }
      if (kind === ts.SyntaxKind.BarBarToken || kind === ts.SyntaxKind.QuestionQuestionToken) {
        visit(node.left, branchGuards)
        visit(node.right, [...branchGuards, { kind: 'capability', expr: node.left, negated: true }])
        return
      }
    }
    if (ts.isForStatement(node)) {
      if (node.initializer) visit(node.initializer, branchGuards)
      if (node.condition) visit(node.condition, branchGuards)
      if (node.incrementor) visit(node.incrementor, [...branchGuards, banGuard])
      visit(node.statement, [...branchGuards, banGuard])
      return
    }
    if (ts.isForInStatement(node) || ts.isForOfStatement(node)) {
      visit(node.expression, branchGuards)
      visit(node.statement, [...branchGuards, banGuard])
      return
    }
    if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
      visit(node.expression, branchGuards)
      visit(node.statement, [...branchGuards, banGuard])
      return
    }
    if (ts.isSwitchStatement(node)) {
      visit(node.expression, branchGuards)
      visit(node.caseBlock, [...branchGuards, banGuard])
      return
    }
    if (ts.isTryStatement(node)) {
      visit(node.tryBlock, [...branchGuards, banGuard])
      if (node.catchClause) visit(node.catchClause, [...branchGuards, banGuard])
      if (node.finallyBlock) visit(node.finallyBlock, [...branchGuards, banGuard])
      return
    }
    ts.forEachChild(node, (child) => visit(child, branchGuards))
  }
  visit(sf, [])
}

export function verifyClientContracts(
  root: string = REPO_ROOT,
  options: { readonly files?: readonly string[] } = {},
): ClientContractsReport {
  const problems: string[] = []
  const fail = (ruleId: ClientContractRuleId, rel: string, line: number, message: string): void => {
    problems.push(`${rel}:${line}: [${ruleId}] ${message}`)
  }

  const clientAbs = join(root, CLIENT_DIR_REL)
  const testClientAbs = join(root, 'tests', 'client')
  const probesAbs = join(root, 'probes')
  const stylesAbs = join(root, STYLES_REL)
  const definedDbtClasses = existsSync(stylesAbs)
    ? collectDefinedDbtClasses(readFileSync(stylesAbs, 'utf8'))
    : new Set<string>()
  const helpersAbs = join(root, HELPERS_REL)
  const registeredIconNames = existsSync(helpersAbs)
    ? collectRegisteredIconNames(readFileSync(helpersAbs, 'utf8'))
    : new Set<string>()

  const allFiles = options.files !== undefined
    ? [...new Set(options.files.map((rel) => resolve(root, rel)).filter((abs) => existsSync(abs)))].sort()
    : [
        ...new Set([
          ...(existsSync(clientAbs) ? walkTsFiles(root, clientAbs) : []),
          ...(existsSync(testClientAbs) ? walkTsFiles(root, testClientAbs) : []),
          ...(existsSync(probesAbs) ? walkTsFiles(root, probesAbs) : []),
        ]),
      ].sort()
  for (const abs of allFiles) {
    const rel = relative(root, abs).replaceAll('\\', '/')
    const text = readFileSync(abs, 'utf8')
    const sf = parseTs(rel, text)
    const isClient = rel.startsWith(`${CLIENT_DIR_REL}/`)
    const isTestClient = rel.startsWith('tests/client/')
    const isProbe = rel.startsWith('probes/')
    const isStyles = rel === STYLES_REL
    const isPrimitives = rel === INTERACTION_PRIMITIVES_REL
    const isBridge = rel === DSH_BRIDGE_REL
    const isConnectorModel = rel === CONNECTOR_MODEL_REL
    const checkChineseReverseTranslator = isClient && !CLIENT_CJK_ALLOWED_FILES.has(rel)

    if (isClient) {
      checkRootDbtTokenFreeze(rel, sf, fail)
      checkConditionalHookCalls(rel, sf, fail)
    }

    interface LexicalScope {
      readonly initDefaultVars: Set<string>
      readonly rightbarVars: Set<string>
      readonly openResourceBadOpts: Set<string>
    }
    const scopes: LexicalScope[] = [{ initDefaultVars: new Set(), rightbarVars: new Set(), openResourceBadOpts: new Set() }]
    const currentScope = (): LexicalScope => scopes[scopes.length - 1]!
    const hasInScopes = (pick: (s: LexicalScope) => Set<string>, name: string): boolean => {
      for (let i = scopes.length - 1; i >= 0; i -= 1) {
        if (pick(scopes[i]!).has(name)) return true
      }
      return false
    }
    const isInitDefaultVar = (name: string): boolean => hasInScopes((s) => s.initDefaultVars, name)
    const isRightbarVar = (name: string): boolean => hasInScopes((s) => s.rightbarVars, name)
    const isOpenResourceBadOptVar = (name: string): boolean => hasInScopes((s) => s.openResourceBadOpts, name)
    const isKeyDotKeyEnter = (node: ts.BinaryExpression): boolean => {
      const op = node.operatorToken.kind
      if (op !== ts.SyntaxKind.EqualsEqualsEqualsToken && op !== ts.SyntaxKind.EqualsEqualsToken) {
        return false
      }
      const isKeyAccess = (e: ts.Expression): boolean =>
        (ts.isPropertyAccessExpression(e) && e.name.text === 'key')
        || (ts.isElementAccessExpression(e)
          && ts.isStringLiteral(e.argumentExpression)
          && e.argumentExpression.text === 'key')
      const isEnterLiteral = (e: ts.Expression): boolean =>
        (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) && e.text === 'Enter'
      return (isKeyAccess(node.left) && isEnterLiteral(node.right))
        || (isEnterLiteral(node.left) && isKeyAccess(node.right))
    }

    const visit = (node: ts.Node): void => {
      const pushesScope = ts.isBlock(node) || isFunctionBoundary(node)
      if (pushesScope) {
        scopes.push({ initDefaultVars: new Set(), rightbarVars: new Set(), openResourceBadOpts: new Set() })
      }
      try {
        if (isClient || isTestClient) {
          if (ts.isPropertyAccessExpression(node) && node.name.text === 'setExpanded') {
            fail('no-phantom-dsh-client-api', rel, lineOf(sf, node.getStart(sf)), '虚构 DSH API `setExpanded` 不存在，请改用 `isExpanded()` + `toggleExpanded()`')
          } else if ((ts.isPropertyAssignment(node) || ts.isMethodDeclaration(node) || ts.isPropertySignature(node)) && propNameText(node.name) === 'setExpanded') {
            fail('no-phantom-dsh-client-api', rel, lineOf(sf, node.getStart(sf)), '禁止声明或 mock 虚构 DSH API `setExpanded`')
          }

          if (ts.isPropertyAccessExpression(node) && node.name.text === 'expanded') {
            if (isRightbarExpr(node.expression, isRightbarVar)) {
              fail('no-phantom-dsh-client-api', rel, lineOf(sf, node.getStart(sf)), '虚构 DSH API `sidebarRight.expanded` 不存在，请改用 `isExpanded()`')
            } else if (ts.isPropertyAccessExpression(node.parent) && node.parent.name.text === 'getSnapshot') {
              fail('no-phantom-dsh-client-api', rel, lineOf(sf, node.getStart(sf)), '虚构 DSH API `expanded.getSnapshot` 不存在，请改用 `isExpanded()`')
            }
          }
          if (
            isTestClient
            && ts.isPropertyAssignment(node)
            && propNameText(node.name) === 'expanded'
            && ts.isObjectLiteralExpression(node.initializer)
            && hasObjectProp(node.initializer, 'getSnapshot')
          ) {
            fail('no-phantom-dsh-client-api', rel, lineOf(sf, node.getStart(sf)), '禁止 mock 虚构 DSH API `expanded.getSnapshot`')
          }

          if (ts.isVariableDeclaration(node) && node.initializer) {
            if (ts.isIdentifier(node.name)) {
              if (receiverContainsInitializeDefault(node.initializer)) {
                currentScope().initDefaultVars.add(node.name.text)
              }
              if (isRightbarExpr(node.initializer, isRightbarVar)) {
                currentScope().rightbarVars.add(node.name.text)
              }
              let initExpr: ts.Expression = node.initializer
              while (ts.isParenthesizedExpression(initExpr) || ts.isAsExpression(initExpr)) initExpr = initExpr.expression
              if (
                ts.isObjectLiteralExpression(initExpr)
                && hasObjectProp(initExpr, 'preferNewPane')
                && hasObjectProp(initExpr, 'destination')
              ) {
                currentScope().openResourceBadOpts.add(node.name.text)
              }
            } else if (ts.isObjectBindingPattern(node.name) && isRightbarExpr(node.initializer, isRightbarVar)) {
              for (const el of node.name.elements) {
                const key = el.propertyName ? propNameText(el.propertyName) : (ts.isIdentifier(el.name) ? el.name.text : null)
                if (key === 'expanded' || key === 'setExpanded') {
                  fail('no-phantom-dsh-client-api', rel, lineOf(sf, el.getStart(sf)), `虚构 DSH API \`sidebarRight.${key}\` 不存在，请改用 \`isExpanded()\` / \`toggleExpanded()\``)
                }
              }
            }
          }

          if (ts.isPropertyAccessExpression(node) && node.name.text === 'value') {
            if (receiverContainsInitializeDefault(node.expression)) {
              fail('no-phantom-dsh-client-api', rel, lineOf(sf, node.getStart(sf)), '`workspaces.initializeDefault()` 返回 `WorkspaceView | undefined`，没有 `.value` 包装')
            } else if (ts.isIdentifier(node.expression) && isInitDefaultVar(node.expression.text)) {
              fail('no-phantom-dsh-client-api', rel, lineOf(sf, node.getStart(sf)), '`workspaces.initializeDefault()` 返回 `WorkspaceView | undefined`，禁止读取 `.value`')
            }
          }
          if (
            ts.isCallExpression(node)
            && ts.isPropertyAccessExpression(node.expression)
            && node.expression.name.text === 'then'
            && receiverContainsInitializeDefault(node.expression.expression)
          ) {
            const cb = node.arguments[0]
            if (cb && (ts.isArrowFunction(cb) || ts.isFunctionExpression(cb)) && cb.parameters[0] && ts.isIdentifier(cb.parameters[0].name)) {
              // Visit callback manually with parameter name recorded in its own inner scope.
              const paramName = cb.parameters[0].name.text
              scopes.push({ initDefaultVars: new Set([paramName]), rightbarVars: new Set(), openResourceBadOpts: new Set() })
              try {
                ts.forEachChild(cb, visit)
              } finally {
                scopes.pop()
              }
              return
            }
          }

          if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
            const method = node.expression.name.text
            if (method === 'openTab' && isRightbarExpr(node.expression.expression, isRightbarVar)) {
              const optsArg = node.arguments[1]
              if (optsArg && ts.isObjectLiteralExpression(optsArg)) {
                const replaceProp = hasObjectProp(optsArg, 'replaceTab')
                if (replaceProp && ts.isPropertyAssignment(replaceProp) && isBooleanLiteral(replaceProp.initializer)) {
                  fail('no-phantom-dsh-client-api', rel, lineOf(sf, replaceProp.getStart(sf)), '`sidebarRight.openTab` 的 `replaceTab` 必须是 string TabId，不能传 boolean')
                }
              }
            }
            if (method === 'openResource') {
              const optsArg = node.arguments[1]
              if (optsArg && ts.isObjectLiteralExpression(optsArg) && hasObjectProp(optsArg, 'preferNewPane') && hasObjectProp(optsArg, 'destination')) {
                fail('no-phantom-dsh-client-api', rel, lineOf(sf, optsArg.getStart(sf)), '`openResource` 同时传入 `preferNewPane` 与 `destination` 时，DSH 会丢弃 `preferNewPane`')
              } else if (optsArg && ts.isIdentifier(optsArg) && isOpenResourceBadOptVar(optsArg.text)) {
                fail('no-phantom-dsh-client-api', rel, lineOf(sf, optsArg.getStart(sf)), '`openResource` 传入了同时包含 `preferNewPane` 与 `destination` 的选项对象')
              }
            }
          }
        }

        if (isClient || isProbe) {
          if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && DATA_THEME_ATTR_RE.test(node.text)) {
            fail('no-fake-dark-theme-selector', rel, lineOf(sf, node.getStart(sf)), '禁止假暗色选择器 `[data-theme=...]`，请使用真实 DSH `body[data-ds-dark-theme]`')
          } else if (ts.isTemplateExpression(node)) {
            const chunks = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)]
            if (chunks.some((c) => DATA_THEME_ATTR_RE.test(c))) {
              fail('no-fake-dark-theme-selector', rel, lineOf(sf, node.getStart(sf)), '禁止假暗色选择器 `[data-theme=...]`，请使用真实 DSH `body[data-ds-dark-theme]`')
            }
          } else if (ts.isRegularExpressionLiteral(node) && DATA_THEME_RE.test(node.text)) {
            fail('no-fake-dark-theme-selector', rel, lineOf(sf, node.getStart(sf)), '禁止假暗色正则匹配 `data-theme`，请匹配真实 DSH `body[data-ds-dark-theme]`')
          } else if (ts.isCallExpression(node) && isCallToSetOrRemoveDataTheme(node)) {
            fail('no-fake-dark-theme-selector', rel, lineOf(sf, node.getStart(sf)), '禁止人工注入/移除 `data-theme`，请依赖真实 DSH `body[data-ds-dark-theme]`')
          } else if (
            ts.isPropertyAccessExpression(node)
            && node.name.text === 'theme'
            && ts.isPropertyAccessExpression(node.expression)
            && node.expression.name.text === 'dataset'
          ) {
            fail('no-fake-dark-theme-selector', rel, lineOf(sf, node.getStart(sf)), '禁止使用假 `dataset.theme`，请依赖真实 DSH `body[data-ds-dark-theme]`')
          }
        } else if (isTestClient) {
          if (ts.isCallExpression(node) && isCallToSetOrRemoveDataTheme(node)) {
            fail('no-fake-dark-theme-selector', rel, lineOf(sf, node.getStart(sf)), '测试禁止注入假 `data-theme` 属性，请断言真实 `body[data-ds-dark-theme]`')
          } else if (ts.isRegularExpressionLiteral(node) && DATA_THEME_RE.test(node.text)) {
            fail('no-fake-dark-theme-selector', rel, lineOf(sf, node.getStart(sf)), '测试禁止用正则锁死假 `data-theme` 选择器，请断言真实 `body[data-ds-dark-theme]`')
          }
        }

        if (isClient && !isStyles && definedDbtClasses.size > 0) {
          if (ts.isPropertyAssignment(node) && propNameText(node.name) === 'className') {
            const found: Array<{ readonly cls: string; readonly pos: number }> = []
            extractClassNamesFromExpr(node.initializer, found)
            for (const item of found) {
              if (!definedDbtClasses.has(item.cls)) {
                fail('no-undefined-dbt-class', rel, lineOf(sf, item.pos), `className 引用了 styles.ts 未定义的类名 "${item.cls}"`)
              }
            }
          } else if (
            ts.isCallExpression(node)
            && ts.isPropertyAccessExpression(node.expression)
            && CLASS_LIST_METHODS.has(node.expression.name.text)
            && ts.isPropertyAccessExpression(node.expression.expression)
            && node.expression.expression.name.text === 'classList'
          ) {
            for (const arg of node.arguments) {
              const found: Array<{ readonly cls: string; readonly pos: number }> = []
              extractClassNamesFromExpr(arg, found)
              for (const item of found) {
                if (!definedDbtClasses.has(item.cls)) {
                  fail('no-undefined-dbt-class', rel, lineOf(sf, item.pos), `classList 引用了 styles.ts 未定义的类名 "${item.cls}"`)
                }
              }
            }
          }
        }

        if (isClient && !isPrimitives) {
          if (
            ts.isCallExpression(node)
            && (
              (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'writeText' && isClipboardProp(node.expression.expression))
              || (ts.isElementAccessExpression(node.expression)
                && (ts.isStringLiteral(node.expression.argumentExpression) || ts.isNoSubstitutionTemplateLiteral(node.expression.argumentExpression))
                && node.expression.argumentExpression.text === 'writeText'
                && isClipboardProp(node.expression.expression))
            )
          ) {
            fail('no-raw-clipboard-write', rel, lineOf(sf, node.getStart(sf)), '禁止直接调用 `clipboard.writeText`，请统一走 `copyTextWithFeedback()`')
          } else if (
            ts.isVariableDeclaration(node)
            && ts.isObjectBindingPattern(node.name)
            && node.initializer
            && isClipboardProp(node.initializer)
          ) {
            for (const el of node.name.elements) {
              const key = el.propertyName ? propNameText(el.propertyName) : (ts.isIdentifier(el.name) ? el.name.text : null)
              if (key === 'writeText') {
                fail('no-raw-clipboard-write', rel, lineOf(sf, el.getStart(sf)), '禁止解构 `clipboard.writeText`，请统一走 `copyTextWithFeedback()`')
              }
            }
          }

          if (ts.isBinaryExpression(node) && isKeyDotKeyEnter(node)) {
            if (!isEnterCheckGuarded(node, sf)) {
              fail('no-unguarded-enter-submit', rel, lineOf(sf, node.getStart(sf)), 'Enter 提交判定必须经过 `isImeEnter(ev)` 或 `isComposing` 守卫（防中文输入法误提交）')
            }
          } else if (
            ts.isSwitchStatement(node)
            && ((ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'key')
              || (ts.isElementAccessExpression(node.expression)
                && ts.isStringLiteral(node.expression.argumentExpression)
                && node.expression.argumentExpression.text === 'key'))
            && !hasPrecedingImeEarlyReturn(node, sf)
          ) {
            for (const clause of node.caseBlock.clauses) {
              if (
                ts.isCaseClause(clause)
                && (ts.isStringLiteral(clause.expression) || ts.isNoSubstitutionTemplateLiteral(clause.expression))
                && clause.expression.text === 'Enter'
              ) {
                const bodyText = stripJsComments(clause.statements.map((s) => s.getText(sf)).join('\n'))
                if (!IME_GUARD_RE.test(bodyText)) {
                  fail('no-unguarded-enter-submit', rel, lineOf(sf, clause.getStart(sf)), 'switch(ev.key) 的 case "Enter" 必须经过 `isImeEnter(ev)` 或 `isComposing` 守卫')
                }
              }
            }
          }
        }

        if (isClient) {
          if (ts.isCallExpression(node)) {
            if (isElementCreateCall(node) && node.arguments.length >= 2) {
              const firstArg = stripExprParens(node.arguments[0]!)
              const propsArg = stripExprParens(node.arguments[1]!)
              if (registeredIconNames.size > 0 && ts.isIdentifier(firstArg) && firstArg.text === 'Icon' && ts.isObjectLiteralExpression(propsArg)) {
                const nameProp = hasObjectProp(propsArg, 'name')
                if (nameProp && ts.isPropertyAssignment(nameProp)) {
                  const branches: Array<{ readonly value: string; readonly pos: number }> = []
                  extractStringBranches(nameProp.initializer, branches)
                  for (const branch of branches) {
                    if (!registeredIconNames.has(branch.value)) {
                      fail('no-unknown-icon-name', rel, lineOf(sf, branch.pos), `Icon name "${branch.value}" 未在 helpers.ts paths 注册（会导致空白 SVG）`)
                    }
                  }
                }
              }
              if (
                (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg))
                && firstArg.text === 'button'
                && ts.isObjectLiteralExpression(propsArg)
                && !propsArg.properties.some((prop) => ts.isSpreadAssignment(prop))
              ) {
                const children = node.arguments.slice(2)
                if (
                  children.length > 0
                  && children.some((child) => isIconCall(child))
                  && children.every((child) => isIconCall(child) || isEmptyElementArg(child))
                ) {
                  const labelProp = hasObjectProp(propsArg, 'aria-label')
                    ?? hasObjectProp(propsArg, 'aria-labelledby')
                    ?? hasObjectProp(propsArg, 'title')
                  const isEmptyLabel = !labelProp
                    || (ts.isPropertyAssignment(labelProp) && (
                      labelProp.initializer.kind === ts.SyntaxKind.UndefinedKeyword
                      || (ts.isIdentifier(labelProp.initializer) && labelProp.initializer.text === 'undefined')
                      || ((ts.isStringLiteral(labelProp.initializer) || ts.isNoSubstitutionTemplateLiteral(labelProp.initializer)) && labelProp.initializer.text.trim() === '')
                    ))
                  if (isEmptyLabel) {
                    fail('no-unlabeled-icon-button', rel, lineOf(sf, node.getStart(sf)), '纯图标 <button> 缺少有效 aria-label 或 tooltip/title，无法被读屏或鼠标悬停识别')
                  }
                }
              }
            }
            const slotName = extractSlotNameFromCall(node)
            if (slotName !== null && STANDALONE_ONLY_SLOTS.has(slotName) && !isStandaloneGuarded(node, sf)) {
              fail('no-unscoped-standalone-brand', rel, lineOf(sf, node.getStart(sf)), `槽位 "${slotName}" 仅允许在 standalone 模式下经 createStandaloneSlotController 或 shellMode === 'standalone' 守卫注册`)
            }
            if (
              !isBridge
              && ts.isPropertyAccessExpression(node.expression)
              && node.expression.name.text === 'selectPanel'
              && ts.isPropertyAccessExpression(node.expression.expression)
              && node.expression.expression.name.text === 'layout'
              && isInsideBootApplyDirect(node)
              && !isStandaloneGuarded(node, sf)
            ) {
              fail('no-unscoped-standalone-brand', rel, lineOf(sf, node.getStart(sf)), '启动期 `layout.selectPanel()` 必须统一收口在 `dsh-bridge.ts` 的 `createMainViewPersistenceController` 内')
            }
            if (
              ts.isPropertyAccessExpression(node.expression)
              && (node.expression.name.text === 'querySelector' || node.expression.name.text === 'querySelectorAll')
              && node.arguments[0]
              && (ts.isStringLiteral(node.arguments[0]) || ts.isNoSubstitutionTemplateLiteral(node.arguments[0]))
              && node.arguments[0].text.includes('link[rel="icon"]')
              && !isStandaloneGuarded(node, sf)
            ) {
              fail('no-unscoped-standalone-brand', rel, lineOf(sf, node.getStart(sf)), '修改 favicon (`link[rel="icon"]`) 必须受 standalone 守卫约束')
            }
          }

          if (
            ts.isBinaryExpression(node)
            && node.operatorToken.kind === ts.SyntaxKind.EqualsToken
            && ts.isPropertyAccessExpression(node.left)
            && node.left.name.text === 'title'
            && ts.isIdentifier(node.left.expression)
            && node.left.expression.text === 'document'
            && !isStandaloneGuarded(node, sf)
          ) {
            fail('no-unscoped-standalone-brand', rel, lineOf(sf, node.getStart(sf)), '修改 `document.title` 必须受 standalone 守卫约束')
          }
        }

        if (checkChineseReverseTranslator) {
          if (ts.isRegularExpressionLiteral(node) && (CJK_CHAR_RE.test(node.text) || CJK_ESCAPE_RE.test(node.text))) {
            fail(
              'no-client-chinese-reverse-translator',
              rel,
              lineOf(sf, node.getStart(sf)),
              `禁止在非 locale 客户端文件中使用中文/\\u4e00 正则反译：${node.text}`,
            )
          } else if (
            (ts.isNewExpression(node) || ts.isCallExpression(node))
            && ts.isIdentifier(node.expression)
            && node.expression.text === 'RegExp'
            && node.arguments?.[0]
            && (ts.isStringLiteral(node.arguments[0]) || ts.isNoSubstitutionTemplateLiteral(node.arguments[0]) || ts.isTemplateExpression(node.arguments[0]))
            && (() => {
              const arg0 = node.arguments[0]
              const sample = ts.isTemplateExpression(arg0)
                ? [arg0.head.text, ...arg0.templateSpans.map((s) => s.literal.text)].join('')
                : arg0.text
              return CJK_CHAR_RE.test(sample) || CJK_ESCAPE_RE.test(sample)
            })()
          ) {
            fail(
              'no-client-chinese-reverse-translator',
              rel,
              lineOf(sf, node.getStart(sf)),
              '禁止在非 locale 客户端文件中构造中文/\\u4e00 RegExp',
            )
          } else if (ts.isBinaryExpression(node) && STRING_COMPARE_OPS.has(node.operatorToken.kind)) {
            const hit = isStaticStringWithCjk(node.left) ?? isStaticStringWithCjk(node.right)
            if (hit !== null) {
              fail(
                'no-client-chinese-reverse-translator',
                rel,
                lineOf(sf, node.getStart(sf)),
                `禁止在非 locale 客户端文件中比较中文字符串 "${hit}"（请改读结构化 *Code/*Message 字段）`,
              )
            }
          } else if (
            ts.isCallExpression(node)
            && ts.isPropertyAccessExpression(node.expression)
            && STRING_MATCH_METHODS.has(node.expression.name.text)
          ) {
            const hit = isStaticStringWithCjk(node.arguments[0])
            if (hit !== null) {
              fail(
                'no-client-chinese-reverse-translator',
                rel,
                lineOf(sf, node.getStart(sf)),
                `禁止在非 locale 客户端文件中调用 .${node.expression.name.text}("${hit}")（请改读结构化 *Code 字段）`,
              )
            }
          } else if (ts.isCaseClause(node)) {
            const hit = isStaticStringWithCjk(node.expression)
            if (hit !== null) {
              fail(
                'no-client-chinese-reverse-translator',
                rel,
                lineOf(sf, node.getStart(sf)),
                `禁止在非 locale 客户端文件中 switch 匹配中文字符串 "${hit}"（请改读结构化 *Code 字段）`,
              )
            }
          } else if (
            ts.isPropertyAssignment(node)
            && ts.isStringLiteral(node.name)
            && CJK_CHAR_RE.test(node.name.text)
            && !(isConnectorModel && isInsideDefaultSampleRows(node))
          ) {
            fail(
              'no-client-chinese-reverse-translator',
              rel,
              lineOf(sf, node.getStart(sf)),
              `禁止在非 locale 客户端文件中使用中文对象键 "${node.name.text}"（请改用英文 code 键）`,
            )
          }
        }

        ts.forEachChild(node, visit)
      } finally {
        if (pushesScope) scopes.pop()
      }
    }
    visit(sf)
  }

  return { problems, scanned: allFiles.length }
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  const report = verifyClientContracts(REPO_ROOT)
  if (report.problems.length > 0) {
    for (const message of report.problems) console.error(`✗ ${message}`)
    console.error(`client-contracts: ${report.problems.length} problem(s)`)
    process.exitCode = 1
  } else {
    console.log(`client-contracts: ok — ${CLIENT_CONTRACT_RULE_IDS.length} rule(s), ${report.scanned} file(s)`)
  }
}
