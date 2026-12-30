#!/usr/bin/env node
/**
 * AST-based code invariant gate (`typescript@5.9.3`, zero extra npm deps).
 * Enforces structural invariants with AI-friendly fix guidance, per-file
 * "ratchet down only" three-lock ceilings (`checks/rules/code-invariants-ratchet.json`,
 * `schema: 2`), and three-lock exemptions
 * (`// allow-<rule>: <reason> | expires: YYYY-MM-DD | owner: <owner>`).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { walkTsFiles } from '../lib/shared-fs.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const RATCHET_REL = 'checks/rules/code-invariants-ratchet.json'
const DEFAULT_RATCHET_EXPIRES = '2027-01-31'
const DEFAULT_RATCHET_OWNER = '@deals-owner'

export const INVARIANT_RULE_IDS = [
  'no-new-explicit-any',
  'no-json-stringify-equality',
  'no-raw-fs-without-containment',
  'no-nullable-money-coercion',
  'no-plain-object-untrusted-dict',
  'no-raw-arg-in-error',
  'no-ts-suppression',
  'no-double-cast-unknown',
  'no-float-money-math',
  'no-raw-escape-keydown',
  'no-silent-catch-in-host-tools',
  'no-discarded-wait-for-selector',
  'no-jsdoc-type-tags',
  'no-dangling-bug-ref',
] as const

export type InvariantRuleId = (typeof INVARIANT_RULE_IDS)[number]
const RULE_ID_SET: ReadonlySet<string> = new Set(INVARIANT_RULE_IDS)

const RULE_GUIDANCE: Record<InvariantRuleId, string> = {
  'no-new-explicit-any': '改用精确域类型，或 unknown + src/engine/schema-boundary.ts 边界解析器（严禁新增显式 any 掏空 strict: true）',
  'no-json-stringify-equality': '改用规范化字段比较或 canonical key helper（禁止 JSON.stringify 判语义相等，防键序漂移 BUG-270）',
  'no-raw-fs-without-containment': '改用 src/engine/safe-path.ts 的 confineToDirectory*/assertDirectoryExists/assertNonSymlinkDirSync/realpathInside*/assertPathInside/isPathInside 在执行 fs I/O 的同一作用域约束路径参数',
  'no-nullable-money-coercion': '改用 src/client/helpers.ts 的 formatWanOrMissing / safeIntOrNull（禁止将缺失金额/毛利静默强转为 0）',
  'no-plain-object-untrusted-dict': '改用 new Map() 或 Object.create(null) + Object.hasOwn（禁止裸 {} 动态键索引防 __proto__ 污染）',
  'no-raw-arg-in-error': '改用精确脱敏辅助函数（redactToken/redactSecret/redactErrorText/sanitizeForLog/maskSecret）或仅输出长度/错误码，禁止在报错里直插原始参数/凭据',
  'no-ts-suppression': '禁止 @ts-ignore / @ts-expect-error / @ts-nocheck；改用精确类型、type guard 或 schema-boundary.ts 解析器',
  'no-double-cast-unknown': '禁止 `as unknown as` 双重强制转换；改用窄化 type guard、泛型接口或运行时校验',
  'no-float-money-math': '禁止在引擎对金额/费率执行浮点乘除或 parseFloat；改用 BigInt/整数分/基点与 src/engine/money.ts',
  'no-raw-escape-keydown': '禁止在 dialog-focus-trap.ts 之外手写 Escape keydown 监听；改用 src/client/dialog-focus-trap.ts 的 registerStackedDialog / handleStackedDialogKeyDown',
  'no-silent-catch-in-host-tools': 'src/host/ 与 src/tools/ 严禁任何空/纯注释 catch 及 .catch(() => {})；src/engine/ 与 src/client/ 严禁无原因说明的空 catch {}；改用 ctx.logger.warn、结构化错误返回、显式 ENOENT 分支或说明忽略原因',
  'no-discarded-wait-for-selector': '禁止丢弃 waitFor*/withDeadline(...).catch(...) 返回值；改用布尔接收并断言/记录（BUG-518）',
  'no-jsdoc-type-tags': '禁止在 .ts JSDoc 中写 @param/@returns/@type/@typedef {type} 第二类型源；直接以 TypeScript 签名作为唯一类型事实源，注释仅解释反直觉不变量或边界原因',
  'no-dangling-bug-ref': '源码注释中的 BUG-NNN 外键必须指向 _backlog/bugs/ 或 _backlog/_archived/fixed_bugs/ 中真实存在的缺陷卡；勿编造或拼错编号',
}

const ZERO_TOLERANCE_RULES: ReadonlySet<InvariantRuleId> = new Set([
  'no-new-explicit-any',
  'no-json-stringify-equality',
  'no-raw-fs-without-containment',
  'no-nullable-money-coercion',
  'no-plain-object-untrusted-dict',
  'no-raw-arg-in-error',
  'no-ts-suppression',
  'no-double-cast-unknown',
  'no-float-money-math',
  'no-raw-escape-keydown',
  'no-silent-catch-in-host-tools',
  'no-discarded-wait-for-selector',
  'no-jsdoc-type-tags',
  'no-dangling-bug-ref',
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
  'redactErrorText',
  'sanitizeForLog',
  'maskSecret',
])

const RAW_FS_IO_CALLS: ReadonlySet<string> = new Set([
  'readFile', 'readFileSync',
  'writeFile', 'writeFileSync',
  'appendFile', 'appendFileSync',
  'open', 'openSync',
  'stat', 'statSync',
  'lstat', 'lstatSync',
  'readdir', 'readdirSync',
  'mkdir', 'mkdirSync',
  'unlink', 'unlinkSync',
  'rm', 'rmSync',
  'rename', 'renameSync',
  'copyFile', 'copyFileSync',
  'cp', 'cpSync',
  'link', 'linkSync',
  'symlink', 'symlinkSync',
  'createReadStream', 'createWriteStream',
])

const TWO_PATH_FS_CALLS: ReadonlySet<string> = new Set([
  'rename', 'renameSync',
  'copyFile', 'copyFileSync',
  'cp', 'cpSync',
  'link', 'linkSync',
  'symlink', 'symlinkSync',
])

const HOST_JSON_RESPONSE_FNS: ReadonlySet<string> = new Set([
  'jsonResponse',
  'sendNodeJson',
])

const CONTAINMENT_HELPERS: ReadonlySet<string> = new Set([
  'confineToDirectory',
  'confineToDirectorySync',
  'assertDirectoryExists',
  'assertNonSymlinkDirSync',
  'assertPathInside',
  'realpathInside',
  'realpathInsideSync',
  'readSafeContainedFile',
  'readSafeContainedFileSync',
  'readConfinedFile',
  'readConfinedFileSync',
  'resolveSafeSubpath',
  'resolveSafeSubpathSync',
  'resolveSafeDataDir',
  'isPathInside',
])

const MONEY_IDENT_RE = /(?:Cents|Bps|Margin|Profit|Gap|Delta|Amount|Overdue|Received|Due|Days|daysLeft|Qty|Years|Price|daysBetween|Cash|Cost|Revenue|Fee|Rate|Pct|Subtotal|Balance|Funding|Deposit|Advance|Retention|Warranty|Discount|Rebate)(?!Count\b|Size\b|Ms\b|Index\b|Length\b|Port\b|Timeout\b)\b/i
const MONEY_FLOAT_IDENT_RE = /(?:Cents|Bps|Margin|Profit|Gap|Delta|Amount|Overdue|Received|Due|Price|Cash|Cost|Revenue|Fee|Rate|Pct|Subtotal|Balance|Funding|Deposit|Advance|Retention|Warranty|Discount|Rebate)/i
const RAW_ARG_IDENT_RE = /(?:raw|arg|value|cred|token|secret|key|header|url|input|entry|flag|password|passwd|cookie|auth|authorization|bearer|pem|credential)/i
const SAFE_META_PROP_RE = /^(?:length|size|code|type|kind|line|column|index|count)$/
const ALLOW_DIRECTIVE_RE = /\ballow-([a-z0-9-]+)\s*:(.*)$/
const TS_SUPPRESSION_RE = /@ts-(?:ignore|expect-error|nocheck)\b/
const JSDOC_TYPE_TAG_RE = /@(?:param|returns?|type|typedef)\s*\{/
const BUG_REF_GLOBAL_RE = /\bBUG-\d+\b/g
const BUG_CARD_ID_RE = /^(BUG-\d+)(?:-[^.]+)?\.md$/
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_EXEMPTION_DAYS = 180
const MEANINGFUL_TOKEN_RE = /[\p{L}\p{N}]{2}/u

interface Finding {
  readonly rule: InvariantRuleId
  readonly file: string
  readonly line: number
  readonly detail: string
  readonly zeroTolerance?: boolean
}

export interface RatchetEntry {
  readonly max: number
  readonly reason: string
  readonly expires: string
  readonly owner: string
}

interface RatchetConfig {
  readonly schema: number
  readonly rules: Partial<Record<InvariantRuleId, Record<string, RatchetEntry>>>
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
  readonly isJsDoc: boolean
  readonly text: string
}

function collectAstComments(sf: ts.SourceFile, source: string): CommentRecord[] {
  const seen = new Set<string>()
  const records: CommentRecord[] = []
  const sourceLines = source.split('\n')

  const recordRange = (range: ts.CommentRange) => {
    const key = `${range.pos}:${range.end}`
    if (seen.has(key)) return
    seen.add(key)
    const raw = source.slice(range.pos, range.end)
    const isJsDoc = range.kind === ts.SyntaxKind.MultiLineCommentTrivia && raw.startsWith('/**')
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
        isJsDoc,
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
  comments: readonly CommentRecord[],
  fileRel: string,
  today: string,
  problems: string[],
): Map<string, Set<number>> {
  const exemptLines = new Map<string, Set<number>>()
  for (const comment of comments) {
    const match = ALLOW_DIRECTIVE_RE.exec(comment.text)
    if (!match) continue
    const ruleId = match[1]
    if (!RULE_ID_SET.has(ruleId)) continue
    if (ZERO_TOLERANCE_RULES.has(ruleId as InvariantRuleId)) {
      problems.push(`${fileRel}:${comment.line}: [${ruleId}] 零容忍规则禁止使用内联 allow 豁免（请直接修复违规）`)
      continue
    }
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
    const expiresMs = Date.parse(`${expires}T00:00:00Z`)
    const todayMs = Date.parse(`${today}T00:00:00Z`)
    if (expiresMs - todayMs > MAX_EXEMPTION_DAYS * 86_400_000) {
      problems.push(`${fileRel}:${comment.line}: [${ruleId}] 三锁豁免有效期超过 ${MAX_EXEMPTION_DAYS} 天上限（expires: ${expires}）`)
      continue
    }
    let set = exemptLines.get(ruleId)
    if (!set) {
      set = new Set<number>()
      exemptLines.set(ruleId, set)
    }
    set.add(comment.line)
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

function isNonIntegerFloatLiteral(expr: ts.Expression): boolean {
  const node = unwrap(expr)
  if (ts.isNumericLiteral(node)) {
    const val = Number(node.text)
    return Number.isFinite(val) && !Number.isInteger(val)
  }
  if (ts.isPrefixUnaryExpression(node) && (node.operator === ts.SyntaxKind.MinusToken || node.operator === ts.SyntaxKind.PlusToken)) {
    return isNonIntegerFloatLiteral(node.operand)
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

function isMoneyIdentText(text: string): boolean {
  if (/(?:Count|Size|Ms|Index|Length|Port|Timeout)\b/.test(text)) return false
  return MONEY_IDENT_RE.test(text)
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

function isFunctionLike(node: ts.Node): node is ts.FunctionLikeDeclarationBase {
  return ts.isFunctionDeclaration(node)
    || ts.isFunctionExpression(node)
    || ts.isArrowFunction(node)
    || ts.isMethodDeclaration(node)
    || ts.isGetAccessorDeclaration(node)
    || ts.isSetAccessorDeclaration(node)
    || ts.isConstructorDeclaration(node)
}

function hasZeroAssignmentToIdent(stmt: ts.Statement, identName: string, zeroVars: ReadonlySet<string>): boolean {
  const check = (s: ts.Statement): boolean => {
    if (ts.isExpressionStatement(s)) {
      const expr = unwrap(s.expression)
      if (
        ts.isBinaryExpression(expr)
        && expr.operatorToken.kind === ts.SyntaxKind.EqualsToken
        && unwrap(expr.left).getText() === identName
        && isZeroLiteral(expr.right, zeroVars)
      ) {
        return true
      }
    }
    if (ts.isBlock(s)) return s.statements.some(check)
    return false
  }
  return check(stmt)
}

function extractGuardTargetIdent(cond: ts.Expression, sf: ts.SourceFile): string | null {
  const node = unwrap(cond)
  if (ts.isBinaryExpression(node)) {
    if (isNullOrUndefinedLiteral(node.right)) return unwrap(node.left).getText(sf)
    if (isNullOrUndefinedLiteral(node.left)) return unwrap(node.right).getText(sf)
  }
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
    const inner = unwrap(node.operand)
    if (ts.isCallExpression(inner) && inner.arguments.length >= 1) {
      const callee = unwrap(inner.expression)
      if (
        ts.isPropertyAccessExpression(callee)
        && ts.isIdentifier(callee.expression)
        && callee.expression.text === 'Number'
        && (callee.name.text === 'isFinite' || callee.name.text === 'isInteger' || callee.name.text === 'isSafeInteger')
      ) {
        return unwrap(inner.arguments[0]).getText(sf)
      }
    }
  }
  return null
}

function collectConfinedParamNames(
  fn: ts.FunctionLikeDeclarationBase,
  confinedPathTypeAliases: ReadonlySet<string>,
): Set<string> {
  const names = new Set<string>()
  if (confinedPathTypeAliases.size === 0) return names
  const refsConfined = (typeNode: ts.TypeNode | undefined): boolean => {
    if (!typeNode) return false
    let matched = false
    const checkType = (node: ts.Node): void => {
      if (matched) return
      if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && confinedPathTypeAliases.has(node.typeName.text)) {
        matched = true
        return
      }
      ts.forEachChild(node, checkType)
    }
    checkType(typeNode)
    return matched
  }
  for (const p of fn.parameters) {
    if (ts.isIdentifier(p.name) && refsConfined(p.type)) names.add(p.name.text)
  }
  return names
}

function collectConfinedReturnProps(
  sf: ts.SourceFile,
  confinedPathTypeAliases: ReadonlySet<string>,
): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>()
  if (confinedPathTypeAliases.size === 0) return result
  const refsConfined = (typeNode: ts.TypeNode | undefined): boolean => {
    if (!typeNode) return false
    let matched = false
    const checkType = (node: ts.Node): void => {
      if (matched) return
      if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && confinedPathTypeAliases.has(node.typeName.text)) {
        matched = true
        return
      }
      ts.forEachChild(node, checkType)
    }
    checkType(typeNode)
    return matched
  }
  const collectProps = (typeNode: ts.TypeNode, props: Set<string>): void => {
    if (ts.isTypeReferenceNode(typeNode) && ts.isIdentifier(typeNode.typeName) && typeNode.typeName.text === 'Promise' && typeNode.typeArguments?.[0]) {
      collectProps(typeNode.typeArguments[0], props)
      return
    }
    if (ts.isUnionTypeNode(typeNode) || ts.isIntersectionTypeNode(typeNode)) {
      for (const member of typeNode.types) collectProps(member, props)
      return
    }
    if (ts.isTypeLiteralNode(typeNode)) {
      for (const member of typeNode.members) {
        if (ts.isPropertySignature(member) && member.name && ts.isIdentifier(member.name) && refsConfined(member.type)) {
          props.add(member.name.text)
        }
      }
    }
  }
  const walk = (node: ts.Node): void => {
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && node.name && ts.isIdentifier(node.name) && node.type) {
      const props = new Set<string>()
      if (refsConfined(node.type)) {
        props.add('__self__')
      }
      collectProps(node.type, props)
      if (props.size > 0) result.set(node.name.text, props)
    }
    ts.forEachChild(node, walk)
  }
  walk(sf)
  return result
}

function unwrapAwaitAndParens(expr: ts.Expression): ts.Expression {
  let cur = unwrap(expr)
  while (ts.isAwaitExpression(cur)) {
    cur = unwrap(cur.expression)
  }
  return cur
}

function isContainmentHelperCall(expr: ts.Expression): boolean {
  const node = unwrapAwaitAndParens(expr)
  if (!ts.isCallExpression(node)) return false
  const callee = unwrap(node.expression)
  if (ts.isIdentifier(callee)) return CONTAINMENT_HELPERS.has(callee.text)
  if (ts.isPropertyAccessExpression(callee)) return CONTAINMENT_HELPERS.has(callee.name.text)
  return false
}

function isIsPathInsideCall(expr: ts.Expression): ts.CallExpression | null {
  const node = unwrap(expr)
  if (!ts.isCallExpression(node)) return null
  const callee = unwrap(node.expression)
  const name = ts.isIdentifier(callee) ? callee.text : (ts.isPropertyAccessExpression(callee) ? callee.name.text : '')
  return name === 'isPathInside' && node.arguments.length >= 2 ? node : null
}

function extractPositivePathGuards(expr: ts.Expression, sf: ts.SourceFile): string[] {
  const node = unwrap(expr)
  const insideCall = isIsPathInsideCall(node)
  if (insideCall) return [unwrap(insideCall.arguments[1]).getText(sf)]
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    return [...extractPositivePathGuards(node.left, sf), ...extractPositivePathGuards(node.right, sf)]
  }
  return []
}

function extractNegativePathGuards(expr: ts.Expression, sf: ts.SourceFile): string[] {
  const node = unwrap(expr)
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
    const insideCall = isIsPathInsideCall(node.operand)
    if (insideCall) return [unwrap(insideCall.arguments[1]).getText(sf)]
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
    return [...extractNegativePathGuards(node.left, sf), ...extractNegativePathGuards(node.right, sf)]
  }
  return []
}

function statementAlwaysExits(stmt: ts.Statement): boolean {
  if (ts.isReturnStatement(stmt) || ts.isThrowStatement(stmt) || ts.isContinueStatement(stmt) || ts.isBreakStatement(stmt)) {
    return true
  }
  if (ts.isBlock(stmt)) {
    return stmt.statements.some((s) => statementAlwaysExits(s))
  }
  if (ts.isIfStatement(stmt) && stmt.elseStatement) {
    return statementAlwaysExits(stmt.thenStatement) && statementAlwaysExits(stmt.elseStatement)
  }
  return false
}

function isBigIntTypeNode(typeNode: ts.TypeNode | undefined): boolean {
  return typeNode !== undefined && typeNode.kind === ts.SyntaxKind.BigIntKeyword
}

function isNumberTypeNode(typeNode: ts.TypeNode | undefined): boolean {
  return typeNode !== undefined && typeNode.kind === ts.SyntaxKind.NumberKeyword
}

function isMathRoundingCall(node: ts.Node): boolean {
  let cur = node.parent
  while (cur && (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur))) {
    cur = cur.parent
  }
  if (!cur || !ts.isCallExpression(cur)) return false
  const callee = unwrap(cur.expression)
  return ts.isPropertyAccessExpression(callee)
    && ts.isIdentifier(callee.expression)
    && callee.expression.text === 'Math'
    && (callee.name.text === 'round' || callee.name.text === 'floor' || callee.name.text === 'ceil' || callee.name.text === 'trunc')
}

function collectValidBugIds(root: string): ReadonlySet<string> | null {
  const backlogDir = join(root, '_backlog')
  if (!existsSync(backlogDir)) return null
  const ids = new Set<string>()
  for (const dir of [join(backlogDir, 'bugs'), join(backlogDir, '_archived', 'fixed_bugs')]) {
    if (!existsSync(dir)) continue
    for (const entry of readdirSync(dir)) {
      const match = BUG_CARD_ID_RE.exec(entry)
      if (match) ids.add(match[1])
    }
  }
  return ids
}

function scanFile(
  sf: ts.SourceFile,
  source: string,
  fileRel: string,
  comments: readonly CommentRecord[],
  findings: Finding[],
  validBugIds: ReadonlySet<string> | null,
): void {
  const inPkgSrc = /^packages\/[^/]+\/src\//.test(fileRel)
  const inBugRefScope = inPkgSrc || fileRel.startsWith('tools/') || fileRel.startsWith('probes/')
  const inEngine = /^packages\/[^/]+\/src\/engine\//.test(fileRel) && !fileRel.endsWith('/src/engine/safe-path.ts')
  const inClient = /^packages\/[^/]+\/src\/client\//.test(fileRel)
  const inHost = /^packages\/[^/]+\/src\/host\//.test(fileRel)
  const inHostOrTools = /^packages\/[^/]+\/src\/(?:host|tools)\//.test(fileRel)
  const inAnyScope = inPkgSrc || fileRel.startsWith('checks/') || fileRel.startsWith('tools/') || fileRel.startsWith('probes/')
  const inUntrustedDictScope = /^packages\/[^/]+\/src\/(?:engine|host|tools)\//.test(fileRel)
    || fileRel.startsWith('packages/dsh-deals-companion-template/src/')
  const inErrorScope = inPkgSrc || fileRel.startsWith('tools/')
  const inEscapeScope = inClient && fileRel !== 'packages/dsh-deals-butler/src/client/dialog-focus-trap.ts'
  const inFsScope = inPkgSrc && !fileRel.endsWith('/src/engine/safe-path.ts')

  // 7. no-ts-suppression (AST comments only — ignores string literals)
  for (const comment of comments) {
    if (TS_SUPPRESSION_RE.test(comment.text)) {
      findings.push({
        rule: 'no-ts-suppression',
        file: fileRel,
        line: comment.line,
        detail: `禁止 TS 抑制注释：${comment.text.trim().slice(0, 60)}`,
        zeroTolerance: true,
      })
    }
  }

  // 13. no-jsdoc-type-tags (JSDoc AST comments only — ignores line comments and string literals)
  for (const comment of comments) {
    if (comment.isJsDoc && JSDOC_TYPE_TAG_RE.test(comment.text)) {
      findings.push({
        rule: 'no-jsdoc-type-tags',
        file: fileRel,
        line: comment.line,
        detail: `禁止 .ts JSDoc 影子类型标注：${comment.text.trim().slice(0, 60)}`,
        zeroTolerance: true,
      })
    }
  }

  // 14. no-dangling-bug-ref (packages/*/src/, tools/, probes/ AST comments only)
  if (inBugRefScope && validBugIds !== null) {
    for (const comment of comments) {
      const seenIds = new Set<string>()
      for (const match of comment.text.matchAll(BUG_REF_GLOBAL_RE)) {
        const id = match[0]
        if (seenIds.has(id)) continue
        seenIds.add(id)
        if (!validBugIds.has(id)) {
          findings.push({
            rule: 'no-dangling-bug-ref',
            file: fileRel,
            line: comment.line,
            detail: `悬空或不存在的缺陷外键：${id}`,
            zeroTolerance: true,
          })
        }
      }
    }
  }

  let hasFsImport = false
  let fsImportLine = 0
  let hasSafePathImport = false
  const confinedPathTypeAliases = new Set<string>()
  const fsImportedNames = new Set<string>()
  const fsNamespaceNames = new Set<string>()
  const fsPromisesAliasNames = new Set<string>()
  const jsonStringVars = new Set<string>()
  const zeroVars = new Set<string>()
  const floatVars = new Set<string>()
  const flaggedPlainDictKeys = new Set<string>()
  const flaggedCoercions = new Set<ts.Node>()
  const parentScope = new Map<ts.Node | 'module', ts.Node | 'module'>()
  const scopeStack: Array<ts.Node | 'module'> = ['module']
  const scopePlainObjVars = new Map<ts.Node | 'module', Map<string, number>>()
  const scopeBigIntVars = new Map<ts.Node | 'module', Set<string>>()
  const scopeBigIntObjProps = new Map<ts.Node | 'module', Map<string, Set<string>>>()
  const scopeNumberVars = new Map<ts.Node | 'module', Set<string>>()
  const scopeConfinedVars = new Map<ts.Node | 'module', Set<string>>()
  const scopeTaintedConfinedVars = new Map<ts.Node | 'module', Set<string>>()
  const scopeConfinedObjVars = new Map<ts.Node | 'module', Map<string, Set<string>>>()
  const guardPathStack: Array<Set<string>> = []
  const blockGuardStack: Array<Set<string>> = []
  const confinedReturnProps = new Map<string, Set<string>>()
  const fnRawFsCalls: Array<{ scope: ts.Node | 'module'; line: number; name: string; confined: boolean }> = []

  const getOrCreateSet = <K, V>(map: Map<K, Set<V>>, key: K): Set<V> => {
    let set = map.get(key)
    if (!set) {
      set = new Set<V>()
      map.set(key, set)
    }
    return set
  }

  const getOrCreateMap = <K, MK, MV>(map: Map<K, Map<MK, MV>>, key: K): Map<MK, MV> => {
    let inner = map.get(key)
    if (!inner) {
      inner = new Map<MK, MV>()
      map.set(key, inner)
    }
    return inner
  }

  const isFsSpec = (spec: string) => /^(?:node:)?fs(?:\/promises)?$/.test(spec)

  // Pre-pass for imports, const-zero aliases, JSON.stringify vars, and ConfinedPath return contracts
  const preVisit = (node: ts.Node) => {
    if (inFsScope) {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const spec = node.moduleSpecifier.text
        const clause = node.importClause
        const typeOnly = clause?.isTypeOnly === true
        if (!typeOnly && isFsSpec(spec)) {
          hasFsImport = true
          if (fsImportLine === 0) fsImportLine = lineOf(sf, node)
          const bindings = clause?.namedBindings
          if (bindings && ts.isNamedImports(bindings)) {
            for (const el of bindings.elements) {
              if (el.isTypeOnly) continue
              const orig = el.propertyName ? el.propertyName.text : el.name.text
              if (orig === 'promises') fsNamespaceNames.add(el.name.text)
              else if (RAW_FS_IO_CALLS.has(orig)) fsImportedNames.add(el.name.text)
            }
          } else if (bindings && ts.isNamespaceImport(bindings)) {
            fsNamespaceNames.add(bindings.name.text)
          }
          if (clause?.name) fsNamespaceNames.add(clause.name.text)
        }
        if (/(?:^|\/)safe-path\.ts$/.test(spec) && clause) {
          if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
            for (const el of clause.namedBindings.elements) {
              const orig = el.propertyName ? el.propertyName.text : el.name.text
              if (orig === 'ConfinedPath') confinedPathTypeAliases.add(el.name.text)
            }
          }
          if (!typeOnly) {
            const hasRuntimeBinding = Boolean(clause.name)
              || (clause.namedBindings !== undefined && ts.isNamespaceImport(clause.namedBindings))
              || (clause.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings) && clause.namedBindings.elements.some((el) => !el.isTypeOnly))
            if (hasRuntimeBinding) hasSafePathImport = true
          }
        }
      } else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && isFsSpec(node.moduleSpecifier.text)) {
        hasFsImport = true
        if (fsImportLine === 0) fsImportLine = lineOf(sf, node)
      }
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const init = unwrap(node.initializer)
      const isConstDecl = ts.isVariableDeclarationList(node.parent)
        && (node.parent.flags & ts.NodeFlags.Const) !== 0
      if (isConstDecl && isZeroLiteral(init, zeroVars)) {
        zeroVars.add(node.name.text)
      }
      if (isConstDecl && (isNonIntegerFloatLiteral(init) || (ts.isIdentifier(init) && floatVars.has(init.text)))) {
        floatVars.add(node.name.text)
      }
      if (isJsonStringifyCall(init, jsonStringVars)) {
        jsonStringVars.add(node.name.text)
      }
      if (
        inFsScope
        && ts.isPropertyAccessExpression(init)
        && ts.isIdentifier(init.expression)
        && fsNamespaceNames.has(init.expression.text)
        && init.name.text === 'promises'
      ) {
        fsPromisesAliasNames.add(node.name.text)
      }
    }
    ts.forEachChild(node, preVisit)
  }
  preVisit(sf)
  if (inFsScope) {
    for (const [k, v] of collectConfinedReturnProps(sf, confinedPathTypeAliases)) {
      confinedReturnProps.set(k, v)
    }
    // Track local aliases and destructured bindings of raw fs I/O helpers (`const r = readFileSync`,
    // `const rf = fs.promises.readFile`, `const { readFileSync: r } = fs`).
    const isFsPromisesExpr = (expr: ts.Expression): boolean => {
      const u = unwrap(expr)
      if (ts.isIdentifier(u)) return fsPromisesAliasNames.has(u.text)
      return ts.isPropertyAccessExpression(u)
        && ts.isIdentifier(u.expression)
        && fsNamespaceNames.has(u.expression.text)
        && u.name.text === 'promises'
    }
    const isFsNamespaceOrPromisesExpr = (expr: ts.Expression): boolean => {
      const u = unwrap(expr)
      return (ts.isIdentifier(u) && fsNamespaceNames.has(u.text)) || isFsPromisesExpr(u)
    }
    const collectFsAliases = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.initializer) {
        const init = unwrap(node.initializer)
        if (ts.isIdentifier(node.name)) {
          if (ts.isIdentifier(init) && fsImportedNames.has(init.text)) {
            fsImportedNames.add(node.name.text)
          } else if (ts.isPropertyAccessExpression(init) && RAW_FS_IO_CALLS.has(init.name.text) && isFsNamespaceOrPromisesExpr(init.expression)) {
            fsImportedNames.add(node.name.text)
          }
        } else if (ts.isObjectBindingPattern(node.name) && isFsNamespaceOrPromisesExpr(init)) {
          for (const el of node.name.elements) {
            if (!ts.isIdentifier(el.name)) continue
            const orig = el.propertyName
              ? (ts.isIdentifier(el.propertyName) ? el.propertyName.text : (ts.isStringLiteral(el.propertyName) ? el.propertyName.text : ''))
              : el.name.text
            if (RAW_FS_IO_CALLS.has(orig)) fsImportedNames.add(el.name.text)
          }
        }
      }
      ts.forEachChild(node, collectFsAliases)
    }
    collectFsAliases(sf)
  }

  const lookupPlainObjLine = (scope: ts.Node | 'module', varName: string): number | null => {
    let cur: ts.Node | 'module' | undefined = scope
    while (cur !== undefined) {
      const line = scopePlainObjVars.get(cur)?.get(varName)
      if (line !== undefined) return line
      if (cur === 'module') break
      cur = parentScope.get(cur)
    }
    return null
  }

  const isInScopeSet = (map: Map<ts.Node | 'module', Set<string>>, scope: ts.Node | 'module', name: string): boolean => {
    let cur: ts.Node | 'module' | undefined = scope
    while (cur !== undefined) {
      if (map.get(cur)?.has(name)) return true
      if (cur === 'module') break
      cur = parentScope.get(cur)
    }
    return false
  }

  const isConfinedObjProp = (scope: ts.Node | 'module', objName: string, propName: string): boolean => {
    let cur: ts.Node | 'module' | undefined = scope
    while (cur !== undefined) {
      const props = scopeConfinedObjVars.get(cur)?.get(objName)
      if (props?.has(propName)) return true
      if (cur === 'module') break
      cur = parentScope.get(cur)
    }
    return false
  }

  const isGuardActive = (text: string): boolean => {
    for (const s of guardPathStack) {
      if (s.has(text)) return true
    }
    for (const s of blockGuardStack) {
      if (s.has(text)) return true
    }
    return false
  }

  const isConfinedArgExpr = (scope: ts.Node | 'module', expr: ts.Expression): boolean => {
    const node = unwrapAwaitAndParens(expr)
    if (isContainmentHelperCall(node)) return true
    if (ts.isCallExpression(node)) {
      const callee = unwrap(node.expression)
      const fnName = ts.isIdentifier(callee) ? callee.text : (ts.isPropertyAccessExpression(callee) ? callee.name.text : '')
      if (confinedReturnProps.get(fnName)?.has('__self__')) return true
    }
    const text = node.getText(sf)
    if (isGuardActive(text)) return true
    if (ts.isIdentifier(node)) {
      return isInScopeSet(scopeConfinedVars, scope, node.text) && !isInScopeSet(scopeTaintedConfinedVars, scope, node.text)
    }
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      return isConfinedObjProp(scope, node.expression.text, node.name.text)
    }
    return false
  }

  const isBigIntObjProp = (scope: ts.Node | 'module', objName: string, propName: string): boolean => {
    let cur: ts.Node | 'module' | undefined = scope
    while (cur !== undefined) {
      if (scopeBigIntObjProps.get(cur)?.get(objName)?.has(propName)) return true
      if (cur === 'module') break
      cur = parentScope.get(cur)
    }
    return false
  }

  const isBigIntExpr = (scope: ts.Node | 'module', expr: ts.Expression): boolean => {
    const node = unwrap(expr)
    if (ts.isBigIntLiteral(node)) return true
    if (ts.isCallExpression(node) && ts.isIdentifier(unwrap(node.expression)) && unwrap(node.expression).getText(sf) === 'BigInt') return true
    if (ts.isIdentifier(node)) return isInScopeSet(scopeBigIntVars, scope, node.text)
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      return isBigIntObjProp(scope, node.expression.text, node.name.text)
    }
    if (ts.isBinaryExpression(node)) return isBigIntExpr(scope, node.left) && isBigIntExpr(scope, node.right)
    if (ts.isPrefixUnaryExpression(node)) return isBigIntExpr(scope, node.operand)
    return false
  }

  const isNumberExpr = (scope: ts.Node | 'module', expr: ts.Expression): boolean => {
    const node = unwrap(expr)
    if (ts.isNumericLiteral(node)) return true
    if (ts.isCallExpression(node)) {
      const callee = unwrap(node.expression)
      if (ts.isIdentifier(callee) && (callee.text === 'Number' || callee.text === 'parseInt' || callee.text === 'parseFloat')) return true
    }
    if (ts.isIdentifier(node)) return isInScopeSet(scopeNumberVars, scope, node.text)
    if (ts.isPrefixUnaryExpression(node)) return isNumberExpr(scope, node.operand)
    return false
  }

  const recordPlainDict = (scope: ts.Node | 'module', varName: string, node: ts.Node, line: number, detail: string) => {
    const key = `${line}:${varName}`
    if (flaggedPlainDictKeys.has(key)) return
    flaggedPlainDictKeys.add(key)
    findings.push({
      rule: 'no-plain-object-untrusted-dict',
      file: fileRel,
      line,
      detail,
    })
  }

  // First per-scope pre-pass for confined variable tainting so out-of-order reassignments cannot launder
  const collectTaintedVars = (node: ts.Node, scope: ts.Node | 'module'): void => {
    const nextScope = isFunctionLike(node) ? node : scope
    if (isFunctionLike(node)) parentScope.set(node, scope)
    if (inFsScope && ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(node.left)) {
      const rhs = unwrapAwaitAndParens(node.right)
      const isCallToConfinedFn = ts.isCallExpression(rhs)
        && ts.isIdentifier(unwrap(rhs.expression))
        && confinedReturnProps.get(unwrap(rhs.expression).getText(sf))?.has('__self__') === true
      const isSafeAssign = isContainmentHelperCall(rhs) || isCallToConfinedFn
      if (!isSafeAssign) {
        getOrCreateSet(scopeTaintedConfinedVars, nextScope).add(node.left.text)
      }
    }
    ts.forEachChild(node, (child) => collectTaintedVars(child, nextScope))
  }
  collectTaintedVars(sf, 'module')

  const visit = (node: ts.Node) => {
    const pushedFn = isFunctionLike(node)
    if (pushedFn) {
      parentScope.set(node, scopeStack[scopeStack.length - 1])
      scopeStack.push(node)
      if (inFsScope) {
        for (const pName of collectConfinedParamNames(node, confinedPathTypeAliases)) {
          getOrCreateSet(scopeConfinedVars, node).add(pName)
        }
      }
      if (inEngine) {
        for (const p of node.parameters) {
          if (!ts.isIdentifier(p.name)) continue
          if (isBigIntTypeNode(p.type)) getOrCreateSet(scopeBigIntVars, node).add(p.name.text)
          if (isNumberTypeNode(p.type)) getOrCreateSet(scopeNumberVars, node).add(p.name.text)
          if (p.type && ts.isTypeLiteralNode(p.type)) {
            const bigProps = new Set<string>()
            for (const member of p.type.members) {
              if (ts.isPropertySignature(member) && member.name && ts.isIdentifier(member.name) && isBigIntTypeNode(member.type)) {
                bigProps.add(member.name.text)
              }
            }
            if (bigProps.size > 0) getOrCreateMap(scopeBigIntObjProps, node).set(p.name.text, bigProps)
          }
        }
      }
    }
    const currentScope = scopeStack[scopeStack.length - 1]

    // Track per-scope variable declarations for plain-dict, confined paths, and numeric types
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const varName = node.name.text
      const init = node.initializer ? unwrapAwaitAndParens(node.initializer) : undefined
      if (inUntrustedDictScope && init) {
        if (ts.isObjectLiteralExpression(init)) {
          getOrCreateMap(scopePlainObjVars, currentScope).set(varName, lineOf(sf, node))
        } else if (ts.isIdentifier(init)) {
          const prevLine = lookupPlainObjLine(currentScope, init.text)
          if (prevLine !== null) getOrCreateMap(scopePlainObjVars, currentScope).set(varName, prevLine)
        }
      }
      if (inFsScope && init) {
        if (isConfinedArgExpr(currentScope, init)) {
          getOrCreateSet(scopeConfinedVars, currentScope).add(varName)
        } else if (ts.isCallExpression(init)) {
          const callee = unwrap(init.expression)
          const fnName = ts.isIdentifier(callee) ? callee.text : (ts.isPropertyAccessExpression(callee) ? callee.name.text : '')
          const props = confinedReturnProps.get(fnName)
          if (props) {
            if (props.has('__self__')) getOrCreateSet(scopeConfinedVars, currentScope).add(varName)
            const objProps = new Set([...props].filter((p) => p !== '__self__'))
            if (objProps.size > 0) getOrCreateMap(scopeConfinedObjVars, currentScope).set(varName, objProps)
          }
        }
      }
      if (inEngine) {
        if (isBigIntTypeNode(node.type) || (init && isBigIntExpr(currentScope, init))) {
          getOrCreateSet(scopeBigIntVars, currentScope).add(varName)
        } else if (isNumberTypeNode(node.type) || (init && isNumberExpr(currentScope, init))) {
          getOrCreateSet(scopeNumberVars, currentScope).add(varName)
        }
      }
    }

    if (inFsScope && ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(node.left)) {
      const rhs = unwrapAwaitAndParens(node.right)
      if (isContainmentHelperCall(rhs)) {
        getOrCreateSet(scopeConfinedVars, currentScope).add(node.left.text)
      } else if (ts.isCallExpression(rhs)) {
        const callee = unwrap(rhs.expression)
        const fnName = ts.isIdentifier(callee) ? callee.text : (ts.isPropertyAccessExpression(callee) ? callee.name.text : '')
        const props = confinedReturnProps.get(fnName)
        if (props?.has('__self__')) getOrCreateSet(scopeConfinedVars, currentScope).add(node.left.text)
        if (props) {
          const objProps = new Set([...props].filter((p) => p !== '__self__'))
          if (objProps.size > 0) getOrCreateMap(scopeConfinedObjVars, currentScope).set(node.left.text, objProps)
        }
      }
    }

    // Block/branch/short-circuit guards apply during child traversal at the end of visit()
    // so every AST rule still inspects the statement/expression node itself first.

    // 1. no-new-explicit-any
    if (inAnyScope && node.kind === ts.SyntaxKind.AnyKeyword) {
      findings.push({
        rule: 'no-new-explicit-any',
        file: fileRel,
        line: lineOf(sf, node),
        detail: '显式 any',
      })
    }

    // 2. no-json-stringify-equality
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

    // 3. no-raw-fs-without-containment (argument-level containment tracking)
    if (inFsScope && ts.isCallExpression(node)) {
      const arg0 = node.arguments[0] ? unwrap(node.arguments[0]) : null
      const callee = unwrap(node.expression)
      if (arg0 && ts.isStringLiteral(arg0) && isFsSpec(arg0.text)) {
        if (
          callee.kind === ts.SyntaxKind.ImportKeyword
          || (ts.isIdentifier(callee) && callee.text === 'require')
          || ((ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) && propNameOf(callee) === 'getBuiltinModule')
        ) {
          hasFsImport = true
          if (fsImportLine === 0) fsImportLine = lineOf(sf, node)
        }
      }
      let matchedFsOp: { display: string; op: string } | null = null
      if (ts.isIdentifier(callee) && fsImportedNames.has(callee.text)) {
        matchedFsOp = { display: callee.text, op: callee.text }
      } else if (ts.isPropertyAccessExpression(callee) && RAW_FS_IO_CALLS.has(callee.name.text)) {
        if (
          ts.isIdentifier(callee.expression)
          && (fsNamespaceNames.has(callee.expression.text) || fsPromisesAliasNames.has(callee.expression.text))
        ) {
          matchedFsOp = { display: `${callee.expression.text}.${callee.name.text}`, op: callee.name.text }
        } else if (
          ts.isPropertyAccessExpression(callee.expression)
          && ts.isIdentifier(callee.expression.expression)
          && fsNamespaceNames.has(callee.expression.expression.text)
          && callee.expression.name.text === 'promises'
        ) {
          matchedFsOp = { display: `${callee.expression.expression.text}.promises.${callee.name.text}`, op: callee.name.text }
        }
      }
      if (matchedFsOp !== null) {
        const arg0Confined = node.arguments[0] !== undefined && isConfinedArgExpr(currentScope, node.arguments[0])
        const arg1Confined = !TWO_PATH_FS_CALLS.has(matchedFsOp.op)
          || (node.arguments[1] !== undefined && isConfinedArgExpr(currentScope, node.arguments[1]))
        fnRawFsCalls.push({
          scope: currentScope,
          line: lineOf(sf, node),
          name: matchedFsOp.display,
          confined: arg0Confined && arg1Confined,
        })
      }
    }

    // 4. no-nullable-money-coercion
    if (inPkgSrc) {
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
        // Number(x ?? 0) or Math.max(0, x ?? 0)
        const callee = unwrap(node.expression)
        const isNumberWrap = ts.isIdentifier(callee) && callee.text === 'Number' && node.arguments.length === 1
        const isMathZeroClamp = ts.isPropertyAccessExpression(callee)
          && ts.isIdentifier(callee.expression)
          && callee.expression.text === 'Math'
          && callee.name.text === 'max'
          && node.arguments.length >= 2
          && isZeroLiteral(node.arguments[0], zeroVars)
        if (isNumberWrap || isMathZeroClamp) {
          const targetArg = isNumberWrap ? node.arguments[0] : node.arguments[1]
          const coerced = isNullishZeroCoercion(targetArg, zeroVars)
          if (coerced !== null && !flaggedCoercions.has(coerced)) {
            const leftText = ts.isBinaryExpression(coerced)
              ? coerced.left.getText(sf)
              : (ts.isConditionalExpression(coerced) ? coerced.condition.getText(sf) : '')
            if (isMoneyIdentText(leftText)) {
              flaggedCoercions.add(coerced)
              findings.push({
                rule: 'no-nullable-money-coercion',
                file: fileRel,
                line: lineOf(sf, coerced),
                detail: `${isNumberWrap ? 'Number' : 'Math.max(0,'}(${leftText.slice(0, 48)})`,
                zeroTolerance: true,
              })
            }
          }
        }
      }
      // Unary +(money ?? 0)
      if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.PlusToken) {
        const coerced = isNullishZeroCoercion(node.operand, zeroVars)
        if (coerced !== null && !flaggedCoercions.has(coerced)) {
          const leftText = ts.isBinaryExpression(coerced)
            ? coerced.left.getText(sf)
            : (ts.isConditionalExpression(coerced) ? coerced.condition.getText(sf) : '')
          if (isMoneyIdentText(leftText)) {
            flaggedCoercions.add(coerced)
            findings.push({
              rule: 'no-nullable-money-coercion',
              file: fileRel,
              line: lineOf(sf, coerced),
              detail: `+(${leftText.slice(0, 48)})`,
              zeroTolerance: true,
            })
          }
        }
      }
      // IfStatement: if (x == null) x = 0; if (!Number.isFinite(x)) x = 0
      if (ts.isIfStatement(node)) {
        const isNullishBranch = isNullishCheckExpr(node.expression, false)
          || isNumericGuardExpr(node.expression)?.matchesWhenTrue === false
        if (isNullishBranch) {
          const identText = extractGuardTargetIdent(node.expression, sf)
          if (identText && isMoneyIdentText(identText) && hasZeroAssignmentToIdent(node.thenStatement, identText, zeroVars)) {
            findings.push({
              rule: 'no-nullable-money-coercion',
              file: fileRel,
              line: lineOf(sf, node),
              detail: `if (${identText} null/non-finite) ${identText} = 0`,
              zeroTolerance: true,
            })
          }
        }
      }
      if (ts.isExpression(node) && !flaggedCoercions.has(node)) {
        const coerced = isNullishZeroCoercion(node, zeroVars)
        if (coerced !== null && !flaggedCoercions.has(coerced)) {
          const leftText = ts.isBinaryExpression(coerced)
            ? coerced.left.getText(sf)
            : (ts.isConditionalExpression(coerced) ? coerced.condition.getText(sf) : '')
          if (isMoneyIdentText(leftText)) {
            flaggedCoercions.add(coerced)
            findings.push({
              rule: 'no-nullable-money-coercion',
              file: fileRel,
              line: lineOf(sf, coerced),
              detail: leftText.slice(0, 60),
              zeroTolerance: true,
            })
          }
        }
      }
    }

    // 5. no-plain-object-untrusted-dict
    if (inUntrustedDictScope) {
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
        const declLine = lookupPlainObjLine(currentScope, varName)
        if (declLine !== null) {
          recordPlainDict(currentScope, varName, node, declLine, `plain object ${varName} 使用动态键赋值`)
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
            if (ts.isIdentifier(target) && hasComputed) {
              const declLine = lookupPlainObjLine(currentScope, target.text)
              if (declLine !== null) {
                recordPlainDict(currentScope, target.text, node, declLine, `Object.assign(${target.text}, { [dynamic]: ... })`)
              }
            }
          }
          if (ownerName === 'Reflect' && method === 'set' && node.arguments.length >= 2) {
            const target = unwrap(node.arguments[0])
            if (ts.isIdentifier(target) && !isStaticKeyExpr(node.arguments[1])) {
              const declLine = lookupPlainObjLine(currentScope, target.text)
              if (declLine !== null) {
                recordPlainDict(currentScope, target.text, node, declLine, `Reflect.set(${target.text}, dynamicKey, ...)`)
              }
            }
          }
        }
      }
    }

    // 6. no-raw-arg-in-error
    if (inErrorScope) {
      const checkErrorArgs = (args: ts.NodeArray<ts.Expression> | undefined) => {
        if (!args || args.length === 0) return
        const msgArg = args[0]
        if (isRawSensitiveExpr(msgArg)) {
          findings.push({
            rule: 'no-raw-arg-in-error',
            file: fileRel,
            line: lineOf(sf, msgArg),
            detail: `Error 消息直插未脱敏表达式 ${msgArg.getText(sf).slice(0, 48)}`,
            zeroTolerance: true,
          })
        }
      }
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && ERROR_CTORS.has(node.expression.text)) {
        checkErrorArgs(node.arguments)
      } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ERROR_CTORS.has(node.expression.text)) {
        checkErrorArgs(node.arguments)
      } else if (inHost && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && HOST_JSON_RESPONSE_FNS.has(node.expression.text)) {
        for (const arg of node.arguments) {
          const obj = unwrap(arg)
          if (!ts.isObjectLiteralExpression(obj)) continue
          for (const prop of obj.properties) {
            if (!ts.isPropertyAssignment(prop)) continue
            const propKey = ts.isIdentifier(prop.name) ? prop.name.text : (ts.isStringLiteral(prop.name) ? prop.name.text : '')
            if ((propKey === 'message' || propKey === 'error') && isRawSensitiveExpr(prop.initializer)) {
              findings.push({
                rule: 'no-raw-arg-in-error',
                file: fileRel,
                line: lineOf(sf, prop.initializer),
                detail: `${node.expression.text} ${propKey} 直插未脱敏表达式 ${prop.initializer.getText(sf).slice(0, 48)}`,
                zeroTolerance: true,
              })
            }
          }
        }
      }
    }

    // 8. no-double-cast-unknown (also bans `as never` and chained `as A as B`)
    if (inPkgSrc && ts.isAsExpression(node)) {
      const inner = node.expression
      if (
        node.type.kind === ts.SyntaxKind.NeverKeyword
        || ts.isAsExpression(inner)
      ) {
        findings.push({
          rule: 'no-double-cast-unknown',
          file: fileRel,
          line: lineOf(sf, node),
          detail: node.getText(sf).slice(0, 60),
          zeroTolerance: true,
        })
      }
    }

    // 9. no-float-money-math
    if (inEngine) {
      if (
        ts.isBinaryExpression(node)
        && (node.operatorToken.kind === ts.SyntaxKind.AsteriskToken || node.operatorToken.kind === ts.SyntaxKind.SlashToken)
      ) {
        const isFloatOperand = (expr: ts.Expression): boolean => {
          const inner = unwrap(expr)
          return isNonIntegerFloatLiteral(inner) || (ts.isIdentifier(inner) && floatVars.has(inner.text))
        }
        const leftIsFloat = isFloatOperand(node.left)
        const rightIsFloat = isFloatOperand(node.right)
        const flaggedFloatLit = (leftIsFloat || rightIsFloat)
          && MONEY_FLOAT_IDENT_RE.test((leftIsFloat ? node.right : node.left).getText(sf))
        const leftText = node.left.getText(sf)
        const rightText = node.right.getText(sf)
        const leftUnwrapped = unwrap(node.left)
        const rightUnwrapped = unwrap(node.right)
        const isPropAccessDiv = ts.isPropertyAccessExpression(leftUnwrapped) || ts.isPropertyAccessExpression(rightUnwrapped)
        const isNonBigIntMoneyDiv = node.operatorToken.kind === ts.SyntaxKind.SlashToken
          && (MONEY_FLOAT_IDENT_RE.test(leftText) || MONEY_FLOAT_IDENT_RE.test(rightText))
          && !isBigIntExpr(currentScope, node.left)
          && !isBigIntExpr(currentScope, node.right)
          && (isNumberExpr(currentScope, node.left) || isNumberExpr(currentScope, node.right) || isMathRoundingCall(node) || isPropAccessDiv)
        if (flaggedFloatLit || isNonBigIntMoneyDiv) {
          findings.push({
            rule: 'no-float-money-math',
            file: fileRel,
            line: lineOf(sf, node),
            detail: node.getText(sf).slice(0, 60),
            zeroTolerance: true,
          })
        }
      }
      if (ts.isCallExpression(node)) {
        const callee = unwrap(node.expression)
        const isParseFloat = (ts.isIdentifier(callee) && callee.text === 'parseFloat')
          || (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && callee.expression.text === 'Number' && callee.name.text === 'parseFloat')
        if (isParseFloat && node.arguments.length >= 1 && MONEY_FLOAT_IDENT_RE.test(node.arguments[0].getText(sf))) {
          findings.push({
            rule: 'no-float-money-math',
            file: fileRel,
            line: lineOf(sf, node),
            detail: node.getText(sf).slice(0, 60),
            zeroTolerance: true,
          })
        }
      }
    }

    // 10. no-raw-escape-keydown
    if (inEscapeScope) {
      const isEscapeLiteral = (expr: ts.Expression): boolean => {
        const inner = unwrap(expr)
        return (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) && inner.text === 'Escape'
      }
      if (ts.isCallExpression(node)) {
        const callee = unwrap(node.expression)
        if (
          ts.isPropertyAccessExpression(callee)
          && callee.name.text === 'addEventListener'
          && node.arguments.length >= 2
        ) {
          const evArg = unwrap(node.arguments[0])
          if ((ts.isStringLiteral(evArg) || ts.isNoSubstitutionTemplateLiteral(evArg)) && evArg.text === 'keydown') {
            const handlerText = node.arguments[1].getText(sf)
            if (/'Escape'|"Escape"|`Escape`/.test(handlerText)) {
              findings.push({
                rule: 'no-raw-escape-keydown',
                file: fileRel,
                line: lineOf(sf, node),
                detail: "手写 keydown 'Escape' 监听",
                zeroTolerance: true,
              })
            }
          }
        }
      }
      if (
        ts.isBinaryExpression(node)
        && (
          node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsToken
        )
        && (isEscapeLiteral(node.left) || isEscapeLiteral(node.right))
      ) {
        findings.push({
          rule: 'no-raw-escape-keydown',
          file: fileRel,
          line: lineOf(sf, node),
          detail: "客户端手写 'Escape' 按键比较（请改用 dialog-focus-trap.ts）",
          zeroTolerance: true,
        })
      }
      if (ts.isCaseClause(node) && isEscapeLiteral(node.expression)) {
        findings.push({
          rule: 'no-raw-escape-keydown',
          file: fileRel,
          line: lineOf(sf, node),
          detail: "客户端手写 case 'Escape'（请改用 dialog-focus-trap.ts）",
          zeroTolerance: true,
        })
      }
    }

    // 11. no-silent-catch-in-host-tools (zero empty/comment-only catch & .catch(() => {}) in host/tools;
    // zero unexplained empty catch {} with no inner comment in engine/client)
    if (inPkgSrc && ts.isCatchClause(node) && node.block.statements.length === 0) {
      const innerText = source.slice(node.block.getStart(sf) + 1, node.block.getEnd() - 1).trim()
      if (inHostOrTools || innerText === '') {
        findings.push({
          rule: 'no-silent-catch-in-host-tools',
          file: fileRel,
          line: lineOf(sf, node),
          detail: inHostOrTools ? '空 catch 块静默吞错' : '未说明原因的空 catch 块静默吞错',
          zeroTolerance: true,
        })
      }
    } else if (inHostOrTools && ts.isCallExpression(node) && node.arguments.length >= 1) {
      const callee = unwrap(node.expression)
      if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'catch') {
        const handler = unwrap(node.arguments[0])
        if (
          (ts.isArrowFunction(handler) || ts.isFunctionExpression(handler))
          && ts.isBlock(handler.body)
          && handler.body.statements.length === 0
        ) {
          findings.push({
            rule: 'no-silent-catch-in-host-tools',
            file: fileRel,
            line: lineOf(sf, node),
            detail: '空 .catch(() => {}) 静默吞错',
            zeroTolerance: true,
          })
        }
      }
    }

    // 12. no-discarded-wait-for-selector (probes/)
    if (fileRel.startsWith('probes/') && ts.isExpressionStatement(node)) {
      let expr: ts.Expression = unwrap(node.expression)
      while (ts.isAwaitExpression(expr)) expr = unwrap(expr.expression)
      if (ts.isCallExpression(expr)) {
        const catchCallee = unwrap(expr.expression)
        if (ts.isPropertyAccessExpression(catchCallee) && catchCallee.name.text === 'catch') {
          const inner = unwrap(catchCallee.expression)
          if (ts.isCallExpression(inner)) {
            const innerCallee = unwrap(inner.expression)
            const calleeName = ts.isPropertyAccessExpression(innerCallee)
              ? innerCallee.name.text
              : ts.isIdentifier(innerCallee) ? innerCallee.text : ''
            if (calleeName.startsWith('waitFor') || calleeName === 'withDeadline') {
              findings.push({
                rule: 'no-discarded-wait-for-selector',
                file: fileRel,
                line: lineOf(sf, node),
                detail: `丢弃了 ${calleeName}(...).catch(...) 的返回值`,
                zeroTolerance: true,
              })
            }
          }
        }
      }
    }

    if (inFsScope && ts.isBlock(node)) {
      const addedBlockGuards = new Set<string>()
      blockGuardStack.push(addedBlockGuards)
      for (const stmt of node.statements) {
        visit(stmt)
        if (ts.isIfStatement(stmt) && !stmt.elseStatement && statementAlwaysExits(stmt.thenStatement)) {
          for (const g of extractNegativePathGuards(stmt.expression, sf)) {
            addedBlockGuards.add(g)
          }
        }
      }
      blockGuardStack.pop()
    } else if (inFsScope && ts.isIfStatement(node)) {
      const posGuards = extractPositivePathGuards(node.expression, sf)
      const negGuards = extractNegativePathGuards(node.expression, sf)
      visit(node.expression)
      if (posGuards.length > 0) {
        guardPathStack.push(new Set(posGuards))
        visit(node.thenStatement)
        guardPathStack.pop()
      } else {
        visit(node.thenStatement)
      }
      if (node.elseStatement) {
        if (negGuards.length > 0) {
          guardPathStack.push(new Set(negGuards))
          visit(node.elseStatement)
          guardPathStack.pop()
        } else {
          visit(node.elseStatement)
        }
      }
    } else if (inFsScope && ts.isConditionalExpression(node)) {
      const posGuards = extractPositivePathGuards(node.condition, sf)
      const negGuards = extractNegativePathGuards(node.condition, sf)
      visit(node.condition)
      if (posGuards.length > 0) {
        guardPathStack.push(new Set(posGuards))
        visit(node.whenTrue)
        guardPathStack.pop()
      } else {
        visit(node.whenTrue)
      }
      if (negGuards.length > 0) {
        guardPathStack.push(new Set(negGuards))
        visit(node.whenFalse)
        guardPathStack.pop()
      } else {
        visit(node.whenFalse)
      }
    } else if (inFsScope && ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      const posGuards = extractPositivePathGuards(node.left, sf)
      visit(node.left)
      if (posGuards.length > 0) {
        guardPathStack.push(new Set(posGuards))
        visit(node.right)
        guardPathStack.pop()
      } else {
        visit(node.right)
      }
    } else {
      ts.forEachChild(node, visit)
    }
    if (pushedFn) scopeStack.pop()
  }
  visit(sf)

  if (inFsScope && hasFsImport) {
    if (!hasSafePathImport) {
      findings.push({
        rule: 'no-raw-fs-without-containment',
        file: fileRel,
        line: fsImportLine || 1,
        detail: '导入 node:fs/fs 但未导入 safe-path.ts 的运行时绑定',
        zeroTolerance: true,
      })
    } else {
      for (const c of fnRawFsCalls) {
        if (c.confined) continue
        findings.push({
          rule: 'no-raw-fs-without-containment',
          file: fileRel,
          line: c.line,
          detail: `调用 ${c.name}() 的路径参数未在同一作用域内经 safe-path.ts 约束（confineToDirectory*/assertDirectoryExists/assertNonSymlinkDirSync/realpathInside*/assertPathInside/isPathInside 或 ConfinedPath 形参）`,
          zeroTolerance: true,
        })
      }
    }
  }
}

function isValidRatchetEntry(raw: unknown): raw is RatchetEntry {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const e = raw as Record<string, unknown>
  return typeof e.max === 'number'
    && Number.isInteger(e.max)
    && e.max >= 0
    && typeof e.reason === 'string'
    && MEANINGFUL_TOKEN_RE.test(e.reason)
    && typeof e.expires === 'string'
    && isValidIsoDate(e.expires)
    && typeof e.owner === 'string'
    && MEANINGFUL_TOKEN_RE.test(e.owner)
}

function loadRatchet(root: string): { config: RatchetConfig | null; problems: string[] } {
  const path = join(root, RATCHET_REL)
  if (!existsSync(path)) return { config: null, problems: [] }
  const parsed = JSON.parse(readFileSync(path, 'utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${RATCHET_REL} 顶层必须是 JSON 对象`)
  }
  const problems: string[] = []
  const schema = Number((parsed as Record<string, unknown>).schema)
  if (schema !== 2) {
    problems.push(`${RATCHET_REL} 必须使用 schema: 2（三锁对象：{ max, reason, expires, owner }），当前为 ${String((parsed as Record<string, unknown>).schema)}`)
  }
  const rawRules = (parsed as Record<string, unknown>).rules
  const rules: Partial<Record<InvariantRuleId, Record<string, RatchetEntry>>> = {}
  if (rawRules && typeof rawRules === 'object' && !Array.isArray(rawRules)) {
    for (const [ruleId, entries] of Object.entries(rawRules as Record<string, unknown>)) {
      if (!RULE_ID_SET.has(ruleId)) continue
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
        problems.push(`${RATCHET_REL}: [${ruleId}] 必须是对象映射`)
        continue
      }
      const typedEntries: Record<string, RatchetEntry> = {}
      for (const [file, entry] of Object.entries(entries as Record<string, unknown>)) {
        if (!isValidRatchetEntry(entry)) {
          problems.push(`${RATCHET_REL}: [${ruleId}] ${file} 缺少有效三锁字段（需 { max: int>=0, reason, expires: YYYY-MM-DD, owner }）`)
          continue
        }
        typedEntries[file] = entry
      }
      rules[ruleId as InvariantRuleId] = typedEntries
    }
  }
  return { config: { schema, rules }, problems }
}

function collectTargetFiles(root: string): string[] {
  const seen = new Set<string>()
  for (const dir of [
    'packages/dsh-deals-butler/src',
    'packages/dsh-deals-companion-template/src',
    'checks',
    'tools',
    'probes',
  ]) {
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
  options: { today?: string; ignoreRatchet?: boolean; readonly files?: readonly string[] } = {},
): CodeInvariantsReport {
  const today = options.today ?? todayIso()
  const problems: string[] = []
  const counts = Object.fromEntries(INVARIANT_RULE_IDS.map((id) => [id, 0])) as Record<InvariantRuleId, number>
  const byFile = Object.fromEntries(INVARIANT_RULE_IDS.map((id) => [id, {}])) as Record<InvariantRuleId, Record<string, number>>

  let ratchet: RatchetConfig | null = null
  if (!options.ignoreRatchet) {
    try {
      const loaded = loadRatchet(root)
      ratchet = loaded.config
      problems.push(...loaded.problems)
    } catch (error) {
      problems.push(`${RATCHET_REL} 解析失败：${error instanceof Error ? error.message : String(error)}`)
    }
    // Missing ratchet file is the expected steady state once every rule is zero-tolerance.
    // If a ratchet file IS reintroduced, loadRatchet + the loop below reject any non-empty entry.
  }

  const validBugIds = collectValidBugIds(root)
  const targetFiles = options.files !== undefined
    ? [...new Set(options.files.map((rel) => resolve(root, rel)).filter((abs) => existsSync(abs)))].sort()
    : collectTargetFiles(root)
  const scannedRelSet = options.files !== undefined
    ? new Set(targetFiles.map((file) => relative(root, file).replaceAll('\\', '/')))
    : null
  for (const file of targetFiles) {
    const rel = relative(root, file).replaceAll('\\', '/')
    const source = readFileSync(file, 'utf8')
    const scriptKind = /\.(?:tsx|jsx)$/i.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    const sf = ts.createSourceFile(rel, source, ts.ScriptTarget.Latest, true, scriptKind)
    const comments = collectAstComments(sf, source)
    const exempt = parseExemptions(comments, rel, today, problems)
    const findings: Finding[] = []
    scanFile(sf, source, rel, comments, findings, validBugIds)

    const active = findings.filter(
      (finding) => finding.zeroTolerance || ZERO_TOLERANCE_RULES.has(finding.rule) || !exempt.get(finding.rule)?.has(finding.line),
    )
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
      for (const [file, entry] of Object.entries(ceilings)) {
        if (scannedRelSet !== null && !scannedRelSet.has(file)) continue
        if (entry.expires < today) {
          problems.push(`${file}: [${ruleId}] 棘轮条目已过期（expires: ${entry.expires} < ${today}，owner: ${entry.owner}） — 请清零或重审`)
        }
        if (entry.max === 0) {
          problems.push(`${file}: [${ruleId}] 棘轮 stale：上限为 0 的条目应删除 — 运行 node checks/rules/code-invariants.ts --print-ratchet`)
          continue
        }
        const actual = actualMap[file] ?? 0
        if (actual > entry.max) {
          problems.push(`${file}: [${ruleId}] 违规数 ${actual} 超过棘轮上限 ${entry.max} — ${RULE_GUIDANCE[ruleId]}`)
        } else if (actual < entry.max) {
          problems.push(`${file}: [${ruleId}] 棘轮 stale：实际 ${actual} < 上限 ${entry.max} — 运行 node checks/rules/code-invariants.ts --print-ratchet 并提交收紧后的基线`)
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
    const rules: Record<string, Record<string, RatchetEntry>> = {}
    for (const ruleId of INVARIANT_RULE_IDS) {
      if (ZERO_TOLERANCE_RULES.has(ruleId)) continue
      const sortedEntries = Object.entries(report.byFile[ruleId])
        .filter(([, count]) => count > 0)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([file, count]) => [
          file,
          {
            max: count,
            reason: ruleId === 'no-new-explicit-any'
              ? 'legacy pre-hardening explicit any baseline (down-only ratchet)'
              : 'legacy baseline pending remediation (down-only ratchet)',
            expires: DEFAULT_RATCHET_EXPIRES,
            owner: DEFAULT_RATCHET_OWNER,
          },
        ] as const)
      rules[ruleId] = Object.fromEntries(sortedEntries)
    }
    console.log(JSON.stringify({ schema: 2, rules }, null, 2))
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