/**
 * Scalar parsers for the human-facing data tables. Missing or ambiguous values
 * become `null` (unknown) and are reported upstream; they are never silently
 * turned into a business default.
 */

/**
 * @param {unknown} value
 * @returns {boolean | null} null means unknown / not stated
 */
export function parseBoolean(value: any) {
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
export function text(value: any) {
  if (value === undefined || value === null) return ''
  return String(value).trim()
}
