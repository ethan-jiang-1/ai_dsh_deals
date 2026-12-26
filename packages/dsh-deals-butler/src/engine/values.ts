/**
 * Scalar parsers for the human-facing data tables. Missing or ambiguous values
 * become `null` (unknown) and are reported upstream; they are never silently
 * turned into a business default.
 */

/**
 * @param {unknown} value
 * @returns {boolean | null} null means unknown / not stated
 */
export function parseBoolean(value: unknown): boolean | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (text === '是') return true
  if (text === '否') return false
  return null
}

/**
 * @param {unknown} value
 * @returns {string} trimmed text, empty for missing values
 */
export function text(value: unknown): string {
  if (value === undefined || value === null) return ''
  return String(value).trim()
}

/**
 * Strip a YAML inline comment from a plain scalar value. `#` only starts a
 * comment at the start of the value or after whitespace and outside quotes.
 */
export function stripYamlInlineComment(value: string): string {
  let quote = ''
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]
    if (quote === '"') {
      if (char === '\\' && index + 1 < value.length) {
        index += 1
        continue
      }
      if (char === '"') quote = ''
      continue
    }
    if (quote === "'") {
      if (char === "'" && value[index + 1] === "'") {
        index += 1
        continue
      }
      if (char === "'") quote = ''
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === '#' && (index === 0 || /\s/.test(value[index - 1]))) return value.slice(0, index).trimEnd()
  }
  return value.trimEnd()
}
