#!/usr/bin/env node
/**
 * AST-based code invariant gate (`typescript@5.9.3`, zero extra npm deps).
 * Enforces 6 structural invariants with AI-friendly fix guidance, per-file
 * "ratchet down only" ceilings (`checks/rules/code-invariants-ratchet.json`), and
 * three-lock exemptions (`// allow-<rule>: <reason> | expires: YYYY-MM-DD | owner: <owner>`).
 *
 * Uses AST node leading/trailing comment ranges (immune to regex/template/JSX
 * scanner desync) and enforces strict trailing vs standalone exemption scoping.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { walkTsFiles } from '../lib/shared-fs.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const RATCHET_REL = 'checks/rules/code-invariants-ratchet.json'

export const INVARIANT_RULE_IDS = [
  'no-new-explicit-any',
  'no-json-stringify-equality',
  'no-raw-fs-without-containment',
  'no-nullable-money-coercion',
  'no-plain-object-untrusted-dict',
  'no-raw-arg-in-error',
] as const

export type InvariantRuleId = (typeof INVARIANT_RULE_IDS)[number]
const RULE_ID_SET: ReadonlySet<string> = new Set(INVARIANT_RULE_IDS)

const RULE_GUIDANCE: Record<InvariantRuleId, string> = {
  'no-new-explicit-any': '改用精确域类型，或 unknown + src/engine/schema-boundary.ts 边界解析器（严禁新增显式 any 掏空 strict: true）',
  'no-json-stringify-equality': '改用规范化字段比较或 canonical key helper（禁止 JSON.stringify 判语义相等，防键序漂移 BUG-270）',
  'no-raw-fs-without-containment': '改用 src/engine/safe-path.ts 的 confineToDirectory/confineToDirectorySync 约束路径后再读写',
  'no-nullable-money-coercion': '改用 src/client/helpers.ts 的 formatWanOrMissing / safeIntOrNull（禁止将缺失金额/毛利静默强转为 0）',
  'no-plain-object-untrusted-dict': '改用 new Map() 或 Object.create(null) + Object.hasOwn（禁止裸 {} 动态键索引防 __proto__ 污染）',
  'no-raw-arg-in-error': '改用精确脱敏辅助函数（redactToken/redactSecret/sanitizeForLog/maskSecret）或仅输出长度/错误码，禁止在报错里直插原始参数/凭据',
}

const ZERO_TOLERANCE_RULES: ReadonlySet<InvariantRuleId> = new Set([
  'no-json-stringify-equality',
  'no-nullable-money-coercion',
])

const UNTRUSTED_DICT_FILES: ReadonlySet<string> = new Set([
  'packages/dsh-deals-butler/src/engine/guard-policy.ts',
  'packages/dsh-deals-butler/src/engine/connector-mapping.ts',
  'packages/dsh-deals-butler/src/engine/records.ts',
  'packages/dsh-deals-butler/src/engine/snapshot.ts',
  'packages/dsh-deals-butler/src/engine/remote-cache.ts',
  'packages/dsh-deals-butler/src/engine/data.ts',
  'packages/dsh-deals-butler/src/engine/l1.ts',
])

const RAW_ERROR_FILES: ReadonlySet<string> = new Set([
  'packages/dsh-deals-butler/src/engine/guard-policy.ts',
  'tools/deals/export-overlay.ts',
])

const MONEY_FORMATTERS: ReadonlySet<string> = new Set([
  'formatMoney',
  'formatPct',
  'formatWanFromCents',
  'formatWanOrMissing',
  'formatCents',
  'formatBps',
  'formatCentsBig',
  'formatBpsBig',
])

const ERROR_CTORS: ReadonlySet<string> = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'SyntaxError',
])

const APPROVED_SANITIZERS: ReadonlySet<string> = new Set([
  'redactToken',
  'redactSecret',
  'redactSecrets',
  'sanitizeForLog',
  'maskSecret',
])

const MONEY_IDENT_RE = /(?:Cents|Bps|Margin|Profit|Gap|Delta|Amount|Overdue|Received|Due|Days|daysLeft|Qty|Years|Price|daysBetween)\b/
const RAW_ARG_IDENT_RE = /(?:raw|arg|value|cred|token|secret|key|header|url|input|entry|flag)/i
const SAFE_META_PROP_RE = /^(?:length|size|code|type|kind|line|column|index|count)$/
const ALLOW_DIRECTIVE_RE = /\ballow-([a-z0-9-]+)\s*:(.*)$/
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MEANINGFUL_TOKEN_RE = /[\p{L}\p{N}]{2}/u

interface Finding {
  readonly rule: InvariantRuleId
  readonly file: string
  readonly line: number
  readonly detail: string
  readonly zeroTolerance?: boolean
}

interface RatchetConfig {
  readonly schema: number
  readonly rules: Partial<Record<InvariantRuleId, Record<string, number>>>
}

export interface CodeInvariantsReport {
  readonly problems: string[]
  readonly counts: Record<InvariantRuleId, number>
  readonly byFile: Record<InvariantRuleId, Record<string, number>>
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

function todayIso(): string {
  const override = process.env.CODE_INVARIANTS_TODAY
  if (override && isValidIsoDate(override)) return override
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

interface CommentRecord {
  readonly pos: number
  readonly end: number
  readonly line: number
  readonly standalone: boolean
  readonly text: string
}

/**
 * Extract genuine TS/JS comments from AST leading/trailing trivia only.
 * Unlike a raw `ts.createScanner`, this cannot be desynced by template tails,
 * regex literals containing `/*`, or JSX text nodes.
 */
function collectAstComments(sf: ts.SourceFile, source: string): CommentRecord[] {
  const seen = new Set<string>()
  const records: CommentRecord[] = []
  const sourceLines = source.split('\n')

  const recordRange = (range: ts.CommentRange) => {
    const key = `${range.pos}:${range.end}`
    if (seen.has(key)) return
    seen.add(key)
    const raw = source.slice(range.pos, range.end)
    const startPos = sf.getLineAndCharacterOfPosition(range.pos)
    const linePrefix = (sourceLines[startPos.line] ?? '').slice(0, startPos.character)
    const isStandaloneLine = linePrefix.trim() === ''
    const parts = raw.split('\n')
    for (let i = 0; i < parts.length; i += 1) {
      records.push({
        pos: range.pos,
        end: range.end,
        line: startPos.line + 1 + i,
        standalone: i === 0 ? isStandaloneLine : false,
        text: parts[i],
      })
    }
  }

  const visit = (node: ts.Node) => {
    if (node.kind !== ts.SyntaxKind.EndOfFileToken) {
      const leading = ts.getLeadingCommentRanges(source, node.getFullStart())
      if (leading) for (const r of leading) recordRange(r)
      const trailing = ts.getTrailingCommentRanges(source, node.getEnd())
      if (trailing) for (const r of trailing) recordRange(r)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  const eofLeading = ts.getLeadingCommentRanges(source, sf.getEnd())
  if (eofLeading) for (const r of eofLeading) recordRange(r)
  return records
}

function parseExemptions(
  sf: ts.SourceFile,
  fileRel: string,
  source: string,
  today: string,
  problems: string[],
): Map<string, Set<number>> {
  const exemptLines = new Map<string, Set<number>>()
  for (const comment of collectAstComments(sf, source)) {
    const match = ALLOW_DIRECTIVE_RE.exec(comment.text)
    if (!match) continue
    const ruleId = match[1]
    if (!RULE_ID_SET.has(ruleId)) continue
    const body = match[2].replace(/\*\/\s*$/, '').trim()
    const parts = body.split('|').map((part) => part.trim())
    const reason = parts[0] ?? ''
    const expiresPart = parts.find((part) => /^expires\s*:/i.test(part))
    const ownerPart = parts.find((part) => /^owner\s*:/i.test(part))
    const expires = expiresPart?.replace(/^expires\s*:\s*/i, '').trim() ?? ''
    const owner = ownerPart?.replace(/^owner\s*:\s*/i, '').trim() ?? ''
    const badReason = !reason || /^(?:expires|owner)\s*:/i.test(reason) || !MEANINGFUL_TOKEN_RE.test(reason)
    const badOwner = !owner || !MEANINGFUL_TOKEN_RE.test(owner)
    if (badReason || !expires || badOwner || !isValidIsoDate(expires)) {
      problems.push(`${fileRel}:${comment.line}: [${ruleId}] 三锁豁免格式非法（必须包含：原因 | expires: YYYY-MM-DD | owner: <审批人>）`)
      continue
    }
    if (expires < today) {
      problems.push(`${fileRel}:${comment.line}: [${ruleId}] 三锁豁免已过期（expires: ${expires} < ${today}），请修复或重新审批`)
      continue
    }
    let set = exemptLines.get(ruleId)
    if (!set) {
      set = new Set<number>()
      exemptLines.set(ruleId, set)
    }
    set.add(comment.line)
    // Only standalone comment lines exempt the immediately following line;
    // inline trailing comments only exempt their own line.
    if (comment.standalone) {
      set.add(comment.line + 1)
    }
  }
  return exemptLines
}

function lineOf(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
}

function unwrap(expr: ts.Expression): ts.Expression {
  let cur = expr
  while (
    ts.isParenthesizedExpression(cur)
    || ts.isAsExpression(cur)
    || ts.isTypeAssertionExpression(cur)
    || ts.isNonNullExpression(cur)
    || ts.isSatisfiesExpression(cur)
  ) {
    cur = cur.expression
  }
  return cur
}

function propNameOf(expr: ts.PropertyAccessExpression | ts.ElementAccessExpression): string | null {
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text
  const arg = expr.argumentExpression ? unwrap(expr.argumentExpression) : null
  if (arg !== null && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) return arg.text
  return null
}

function isJsonObjectExpr(expr: ts.Expression): boolean {
  const node = unwrap(expr)
  if (ts.isIdentifier(node) && node.text === 'JSON') return true
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    const obj = unwrap(node.expression)
    return ts.isIdentifier(obj) && obj.text === 'globalThis' && propNameOf(node) === 'JSON'
  }
  return false
}

function isJsonStringifyCall(expr: ts.Expression, jsonStringVars: ReadonlySet<string>): boolean {
  const node = unwrap(expr)
  if (ts.isIdentifier(node) && jsonStringVars.has(node.text)) return true
  if (!ts.isCallExpression(node)) return false
  const callee = unwrap(node.expression)
  if (ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) {
    return isJsonObjectExpr(callee.expression) && propNameOf(callee) === 'stringify'
  }
  return false
}

function isZeroLiteral(expr: ts.Expression, zeroVars: ReadonlySet<string> = new Set()): boolean {
  const node = unwrap(expr)
  if (ts.isNumericLiteral(node)) return Number(node.text) === 0
  if (ts.isBigIntLiteral(node)) return node.text === '0n' || node.text === '0'
  if (ts.isIdentifier(node) && zeroVars.has(node.text)) return true
  if (ts.isPrefixUnaryExpression(node) && (node.operator === ts.SyntaxKind.MinusToken || node.operator === ts.SyntaxKind.PlusToken)) {
    return isZeroLiteral(node.operand, zeroVars)
  }
  return false
}

function isNullOrUndefinedLiteral(expr: ts.Expression): boolean {
  const node = unwrap(expr)
  return node.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(node) && node.text === 'undefined')
}

function isNullishCheckExpr(expr: ts.Expression, negated: boolean): boolean {
  const node = unwrap(expr)
  if (!ts.isBinaryExpression(node)) return false
  const op = node.operatorToken.kind
  if (op === ts.SyntaxKind.BarBarToken) {
    return !negated && isNullishCheckExpr(node.left, false) && isNullishCheckExpr(node.right, false)
  }
  if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
    return negated && isNullishCheckExpr(node.left, true) && isNullishCheckExpr(node.right, true)
  }
  const hasNullishSide = isNullOrUndefinedLiteral(node.left) || isNullOrUndefinedLiteral(node.right)
  if (!hasNullishSide) return false
  if (negated) {
    return op === ts.SyntaxKind.ExclamationEqualsToken || op === ts.SyntaxKind.ExclamationEqualsEqualsToken
  }
  return op === ts.SyntaxKind.EqualsEqualsToken || op === ts.SyntaxKind.EqualsEqualsEqualsToken
}

function isNumericGuardExpr(expr: ts.Expression): { readonly matchesWhenTrue: boolean } | null {
  const node = unwrap(expr)
  if (ts.isCallExpression(node)) {
    const callee = unwrap(node.expression)
    if (
      ts.isPropertyAccessExpression(callee)
      && ts.isIdentifier(callee.expression)
      && callee.expression.text === 'Number'
      && (callee.name.text === 'isFinite' || callee.name.text === 'isInteger' || callee.name.text === 'isSafeInteger')
    ) {
      return { matchesWhenTrue: true }
    }
  }
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
    const inner = isNumericGuardExpr(node.operand)
    if (inner) return { matchesWhenTrue: !inner.matchesWhenTrue }
  }
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind
    const isEq = op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.EqualsEqualsToken
    const isNeq = op === ts.SyntaxKind.ExclamationEqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsToken
    if (isEq || isNeq) {
      const checkSide = (a: ts.Expression, b: ts.Expression): boolean => {
        const ua = unwrap(a)
        const ub = unwrap(b)
        return ts.isTypeOfExpression(ua)
          && ts.isStringLiteral(ub)
          && (ub.text === 'number' || ub.text === 'bigint')
      }
      if (checkSide(node.left, node.right) || checkSide(node.right, node.left)) {
        return { matchesWhenTrue: isEq }
      }
    }
  }
  return null
}

function isNullishZeroCoercion(expr: ts.Expression, zeroVars: ReadonlySet<string> = new Set()): ts.Expression | null {
  const node = unwrap(expr)
  if (
    ts.isBinaryExpression(node)
    && (
      node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
      || node.operatorToken.kind === ts.SyntaxKind.BarBarToken
      || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionEqualsToken
      || node.operatorToken.kind === ts.SyntaxKind.BarBarEqualsToken
    )
    && isZeroLiteral(node.right, zeroVars)
  ) {
    return node
  }
  if (ts.isConditionalExpression(node)) {
    const cond = unwrap(node.condition)
    if (isNullishCheckExpr(cond, false) && isZeroLiteral(node.whenTrue, zeroVars)) {
      return node
    }
    if (isNullishCheckExpr(cond, true) && isZeroLiteral(node.whenFalse, zeroVars)) {
      return node
    }
    const guard = isNumericGuardExpr(cond)
    if (guard) {
      if (guard.matchesWhenTrue && isZeroLiteral(node.whenFalse, zeroVars)) return node
      if (!guard.matchesWhenTrue && isZeroLiteral(node.whenTrue, zeroVars)) return node
    }
  }
  return null
}

function isMoneyFormatterCallee(expr: ts.Expression): string | null {
  const callee = unwrap(expr)
  if (ts.isIdentifier(callee) && MONEY_FORMATTERS.has(callee.text)) return callee.text
  if (ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) {
    const name = propNameOf(callee)
    if (name !== null && MONEY_FORMATTERS.has(name)) return name
  }
  return null
}

function isRawSensitiveExpr(expr: ts.Expression): boolean {
  const node = unwrap(expr)
  if (ts.isCallExpression(node)) {
    const callee = unwrap(node.expression)
    const fnName = ts.isIdentifier(callee)
      ? callee.text
      : (ts.isPropertyAccessExpression(callee) ? callee.name.text : '')
    if (APPROVED_SANITIZERS.has(fnName)) return false
    // Any other function call (including unknown `safe*`/`trim()`/`String()`) is tainted if any argument is tainted.
    if (ts.isPropertyAccessExpression(callee) && isRawSensitiveExpr(callee.expression)) return true
    return node.arguments.some((arg) => ts.isExpression(arg) && isRawSensitiveExpr(arg))
  }
  if (ts.isBinaryExpression(node)) {
    return isRawSensitiveExpr(node.left) || isRawSensitiveExpr(node.right)
  }
  if (ts.isTemplateExpression(node)) {
    return node.templateSpans.some((span) => isRawSensitiveExpr(span.expression))
  }
  if (ts.isConditionalExpression(node)) {
    return isRawSensitiveExpr(node.whenTrue) || isRawSensitiveExpr(node.whenFalse)
  }
  if (ts.isPropertyAccessExpression(node)) {
    if (SAFE_META_PROP_RE.test(node.name.text)) return false
    if (RAW_ARG_IDENT_RE.test(node.name.text)) return true
    return isRawSensitiveExpr(node.expression)
  }
  if (ts.isIdentifier(node)) return RAW_ARG_IDENT_RE.test(node.text)
  return false
}

function isStaticKeyExpr(expr: ts.Expression | undefined): boolean {
  if (!expr) return true
  const node = unwrap(expr)
  return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isNumericLiteral(node)
}

function scanFile(sf: ts.SourceFile, fileRel: string, findings: Finding[]): void {
  const inSrc = fileRel.startsWith('packages/dsh-deals-butler/src/')
  const inAnyScope = inSrc || fileRel.startsWith('checks/') || fileRel.startsWith('tools/')
  const inEngine = fileRel.startsWith('packages/dsh-deals-butler/src/engine/') && fileRel !== 'packages/dsh-deals-butler/src/engine/safe-path.ts'

  let hasFsImport = false
  let fsImportLine = 0
  let hasSafePathImport = false
  const jsonStringVars = new Set<string>()
  const zeroVars = new Set<string>()
  const plainObjVars = new Map<string, number>()
  const flaggedPlainDictVars = new Set<string>()
  const flaggedCoercions = new Set<ts.Node>()

  // Pre-pass for single-file aliases used by JSON.stringify equality, const-zero fallback, & plain object tracking
  const preVisit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const init = unwrap(node.initializer)
      const isConstDecl = ts.isVariableDeclarationList(node.parent)
        && (node.parent.flags & ts.NodeFlags.Const) !== 0
      if (isConstDecl && isZeroLiteral(init, zeroVars)) {
        zeroVars.add(node.name.text)
      }
      if (isJsonStringifyCall(init, jsonStringVars)) {
        jsonStringVars.add(node.name.text)
      }
      if (UNTRUSTED_DICT_FILES.has(fileRel)) {
        if (ts.isObjectLiteralExpression(init)) {
          plainObjVars.set(node.name.text, lineOf(sf, node))
        } else if (ts.isIdentifier(init) && plainObjVars.has(init.text)) {
          plainObjVars.set(node.name.text, plainObjVars.get(init.text)!)
        }
      }
    }
    ts.forEachChild(node, preVisit)
  }
  preVisit(sf)

  const recordPlainDict = (varName: string, node: ts.Node, detail: string) => {
    if (flaggedPlainDictVars.has(varName)) return
    flaggedPlainDictVars.add(varName)
    findings.push({
      rule: 'no-plain-object-untrusted-dict',
      file: fileRel,
      line: plainObjVars.get(varName) ?? lineOf(sf, node),
      detail,
    })
  }

  const visit = (node: ts.Node) => {
    // 1. no-new-explicit-any
    if (inAnyScope && node.kind === ts.SyntaxKind.AnyKeyword) {
      findings.push({
        rule: 'no-new-explicit-any',
        file: fileRel,
        line: lineOf(sf, node),
        detail: '显式 any',
      })
    }

    // 2. no-json-stringify-equality (direct, temp var, JSON['stringify'], globalThis, Object.is)
    if (inAnyScope) {
      if (
        ts.isBinaryExpression(node)
        && (
          node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsToken
        )
        && isJsonStringifyCall(node.left, jsonStringVars)
        && isJsonStringifyCall(node.right, jsonStringVars)
      ) {
        findings.push({
          rule: 'no-json-stringify-equality',
          file: fileRel,
          line: lineOf(sf, node),
          detail: 'JSON.stringify(...) ===/!== JSON.stringify(...)',
          zeroTolerance: true,
        })
      }
      if (
        ts.isCallExpression(node)
        && (ts.isPropertyAccessExpression(node.expression) || ts.isElementAccessExpression(node.expression))
        && ts.isIdentifier(unwrap(node.expression.expression))
        && unwrap(node.expression.expression).getText(sf) === 'Object'
        && propNameOf(node.expression) === 'is'
        && node.arguments.length >= 2
        && isJsonStringifyCall(node.arguments[0], jsonStringVars)
        && isJsonStringifyCall(node.arguments[1], jsonStringVars)
      ) {
        findings.push({
          rule: 'no-json-stringify-equality',
          file: fileRel,
          line: lineOf(sf, node),
          detail: 'Object.is(JSON.stringify(...), JSON.stringify(...))',
          zeroTolerance: true,
        })
      }
    }

    // 3. no-raw-fs-without-containment (static import/export, dynamic import, require, getBuiltinModule)
    if (inEngine) {
      const isFsSpec = (spec: string) => /^(?:node:)?fs(?:\/promises)?$/.test(spec)
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const spec = node.moduleSpecifier.text
        const clause = node.importClause
        const typeOnly = clause?.isTypeOnly === true
        if (!typeOnly && isFsSpec(spec)) {
          hasFsImport = true
          if (fsImportLine === 0) fsImportLine = lineOf(sf, node)
        }
        // Only count a real local `./safe-path.ts` import with at least one non-empty runtime binding.
        if (!typeOnly && spec === './safe-path.ts' && clause) {
          const hasRuntimeBinding = Boolean(clause.name)
            || (clause.namedBindings !== undefined && ts.isNamespaceImport(clause.namedBindings))
            || (clause.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings) && clause.namedBindings.elements.some((el) => !el.isTypeOnly))
          if (hasRuntimeBinding) hasSafePathImport = true
        }
      } else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && isFsSpec(node.moduleSpecifier.text)) {
        hasFsImport = true
        if (fsImportLine === 0) fsImportLine = lineOf(sf, node)
      } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
        const arg = unwrap(node.arguments[0])
        if (ts.isStringLiteral(arg) && isFsSpec(arg.text)) {
          const callee = unwrap(node.expression)
          if (
            callee.kind === ts.SyntaxKind.ImportKeyword
            || (ts.isIdentifier(callee) && callee.text === 'require')
            || ((ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) && propNameOf(callee) === 'getBuiltinModule')
          ) {
            hasFsImport = true
            if (fsImportLine === 0) fsImportLine = lineOf(sf, node)
          }
        }
      }
    }

    // 4. no-nullable-money-coercion (zero double-counting!)
    if (inSrc) {
      if (ts.isCallExpression(node)) {
        const fmtName = isMoneyFormatterCallee(node.expression)
        if (fmtName !== null) {
          for (const arg of node.arguments) {
            const coerced = isNullishZeroCoercion(arg, zeroVars)
            if (coerced !== null && !flaggedCoercions.has(coerced)) {
              flaggedCoercions.add(coerced)
              findings.push({
                rule: 'no-nullable-money-coercion',
                file: fileRel,
                line: lineOf(sf, coerced),
                detail: `${fmtName}(... ?? 0 / || 0 / == null ? 0)`,
                zeroTolerance: true,
              })
            }
          }
        }
      }
      if (ts.isExpression(node) && !flaggedCoercions.has(node)) {
        const coerced = isNullishZeroCoercion(node, zeroVars)
        if (coerced !== null && !flaggedCoercions.has(coerced)) {
          const leftText = ts.isBinaryExpression(coerced)
            ? coerced.left.getText(sf)
            : (ts.isConditionalExpression(coerced) ? coerced.condition.getText(sf) : '')
          if (MONEY_IDENT_RE.test(leftText)) {
            flaggedCoercions.add(coerced)
            findings.push({
              rule: 'no-nullable-money-coercion',
              file: fileRel,
              line: lineOf(sf, coerced),
              detail: leftText.slice(0, 60),
            })
          }
        }
      }
    }

    // 5. no-plain-object-untrusted-dict
    if (UNTRUSTED_DICT_FILES.has(fileRel)) {
      if (
        ts.isBinaryExpression(node)
        && (
          node.operatorToken.kind === ts.SyntaxKind.EqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionEqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.BarBarEqualsToken
        )
        && ts.isElementAccessExpression(node.left)
        && ts.isIdentifier(node.left.expression)
        && !isStaticKeyExpr(node.left.argumentExpression)
      ) {
        const varName = node.left.expression.text
        if (plainObjVars.has(varName)) {
          recordPlainDict(varName, node, `plain object ${varName} 使用动态键赋值`)
        }
      }
      if (ts.isCallExpression(node)) {
        const callee = unwrap(node.expression)
        if (ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) {
          const ownerName = unwrap(callee.expression).getText(sf)
          const method = propNameOf(callee)
          if (ownerName === 'Object' && method === 'assign' && node.arguments.length >= 2) {
            const target = unwrap(node.arguments[0])
            const srcObj = unwrap(node.arguments[1])
            const hasComputed = ts.isObjectLiteralExpression(srcObj) && srcObj.properties.some((p) => p.name && ts.isComputedPropertyName(p.name))
            if (ts.isIdentifier(target) && plainObjVars.has(target.text) && hasComputed) {
              recordPlainDict(target.text, node, `Object.assign(${target.text}, { [dynamic]: ... })`)
            }
          }
          if (ownerName === 'Reflect' && method === 'set' && node.arguments.length >= 2) {
            const target = unwrap(node.arguments[0])
            if (ts.isIdentifier(target) && plainObjVars.has(target.text) && !isStaticKeyExpr(node.arguments[1])) {
              recordPlainDict(target.text, node, `Reflect.set(${target.text}, dynamicKey, ...)`)
            }
          }
        }
      }
    }

    // 6. no-raw-arg-in-error
    if (RAW_ERROR_FILES.has(fileRel)) {
      const checkErrorArgs = (args: ts.NodeArray<ts.Expression> | undefined) => {
        if (!args || args.length === 0) return
        const msgArg = args[0]
        if (isRawSensitiveExpr(msgArg)) {
          findings.push({
            rule: 'no-raw-arg-in-error',
            file: fileRel,
            line: lineOf(sf, msgArg),
            detail: `Error 消息直插未脱敏表达式 ${msgArg.getText(sf).slice(0, 48)}`,
          })
        }
      }
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && ERROR_CTORS.has(node.expression.text)) {
        checkErrorArgs(node.arguments)
      } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ERROR_CTORS.has(node.expression.text)) {
        checkErrorArgs(node.arguments)
      }
    }

    ts.forEachChild(node, visit)
  }
  visit(sf)

  if (inEngine && hasFsImport && !hasSafePathImport) {
    findings.push({
      rule: 'no-raw-fs-without-containment',
      file: fileRel,
      line: fsImportLine || 1,
      detail: '导入 node:fs/fs 但未导入 ./safe-path.ts 的运行时绑定',
    })
  }
}

function loadRatchet(root: string): RatchetConfig | null {
  const path = join(root, RATCHET_REL)
  if (!existsSync(path)) return null
  const parsed = JSON.parse(readFileSync(path, 'utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${RATCHET_REL} 顶层必须是 JSON 对象`)
  }
  return {
    schema: Number(parsed.schema ?? 1),
    rules: parsed.rules && typeof parsed.rules === 'object' ? parsed.rules : {},
  }
}

function collectTargetFiles(root: string): string[] {
  const seen = new Set<string>()
  for (const dir of ['packages/dsh-deals-butler/src', 'checks', 'tools']) {
    const abs = join(root, dir)
    if (!existsSync(abs)) continue
    for (const file of walkTsFiles(root, abs)) {
      seen.add(file)
    }
  }
  return [...seen].sort()
}

export function verifyCodeInvariants(
  root: string = REPO_ROOT,
  options: { today?: string; ignoreRatchet?: boolean } = {},
): CodeInvariantsReport {
  const today = options.today ?? todayIso()
  const problems: string[] = []
  const counts = Object.fromEntries(INVARIANT_RULE_IDS.map((id) => [id, 0])) as Record<InvariantRuleId, number>
  const byFile = Object.fromEntries(INVARIANT_RULE_IDS.map((id) => [id, {}])) as Record<InvariantRuleId, Record<string, number>>

  let ratchet: RatchetConfig | null = null
  if (!options.ignoreRatchet) {
    try {
      ratchet = loadRatchet(root)
    } catch (error) {
      problems.push(`${RATCHET_REL} 解析失败：${error instanceof Error ? error.message : String(error)}`)
    }
    if (ratchet === null && problems.length === 0) {
      problems.push(`缺少 ${RATCHET_REL}；请运行 node checks/rules/code-invariants.ts --print-ratchet 生成基线`)
    }
  }

  for (const file of collectTargetFiles(root)) {
    const rel = relative(root, file).replaceAll('\\', '/')
    const source = readFileSync(file, 'utf8')
    const scriptKind = /\.(?:tsx|jsx)$/i.test(rel)
      ? ts.ScriptKind.TSX
      : ts.ScriptKind.TS
    const sf = ts.createSourceFile(rel, source, ts.ScriptTarget.Latest, true, scriptKind)
    const exempt = parseExemptions(sf, rel, source, today, problems)
    const findings: Finding[] = []
    scanFile(sf, rel, findings)

    const active = findings.filter((finding) => !exempt.get(finding.rule)?.has(finding.line))
    for (const finding of active) {
      counts[finding.rule] += 1
      byFile[finding.rule][finding.file] = (byFile[finding.rule][finding.file] ?? 0) + 1
      if (finding.zeroTolerance || ZERO_TOLERANCE_RULES.has(finding.rule)) {
        problems.push(`${finding.file}:${finding.line}: [${finding.rule}] ${finding.detail} — ${RULE_GUIDANCE[finding.rule]}`)
      }
    }
  }

  if (ratchet !== null) {
    for (const ruleId of INVARIANT_RULE_IDS) {
      const ceilings = ratchet.rules[ruleId] ?? {}
      if (ZERO_TOLERANCE_RULES.has(ruleId)) {
        const keys = Object.keys(ceilings)
        if (keys.length > 0) {
          problems.push(`${RATCHET_REL}: [${ruleId}] 零容忍规则禁止保留非空棘轮条目（发现 ${keys.length} 项） — ${RULE_GUIDANCE[ruleId]}`)
        }
        continue
      }
      const actualMap = byFile[ruleId]
      for (const [file, limit] of Object.entries(ceilings)) {
        const actual = actualMap[file] ?? 0
        if (actual > limit) {
          problems.push(`${file}: [${ruleId}] 违规数 ${actual} 超过棘轮上限 ${limit} — ${RULE_GUIDANCE[ruleId]}`)
        } else if (actual < limit) {
          problems.push(`${file}: [${ruleId}] 棘轮 stale：实际 ${actual} < 上限 ${limit} — 运行 node checks/rules/code-invariants.ts --print-ratchet 并提交收紧后的基线`)
        }
      }
      for (const [file, actual] of Object.entries(actualMap)) {
        if (Object.hasOwn(ceilings, file)) continue
        if (actual > 0) {
          problems.push(`${file}: [${ruleId}] 违规数 ${actual} 超过棘轮上限 0 — ${RULE_GUIDANCE[ruleId]}`)
        }
      }
    }
  }

  return { problems, counts, byFile }
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  if (process.argv.includes('--print-ratchet')) {
    const report = verifyCodeInvariants(REPO_ROOT, { ignoreRatchet: true })
    const rules: Record<string, Record<string, number>> = {}
    for (const ruleId of INVARIANT_RULE_IDS) {
      if (ZERO_TOLERANCE_RULES.has(ruleId)) continue
      const sortedEntries = Object.entries(report.byFile[ruleId]).sort(([a], [b]) => a.localeCompare(b))
      rules[ruleId] = Object.fromEntries(sortedEntries)
    }
    console.log(JSON.stringify({ schema: 1, rules }, null, 2))
  } else {
    const report = verifyCodeInvariants()
    if (report.problems.length > 0) {
      for (const problem of report.problems) console.error(`✗ ${problem}`)
      console.error(`code-invariants: ${report.problems.length} problem(s)`)
      process.exitCode = 1
    } else {
      const summary = INVARIANT_RULE_IDS.map((id) => `${id}=${report.counts[id]}`).join(', ')
      console.log(`code-invariants: ok — ${summary}`)
    }
  }
}
