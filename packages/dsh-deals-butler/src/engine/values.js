/**
 * Scalar parsers for the human-facing data tables. Missing or ambiguous values
 * become `null` (unknown) and are reported upstream; they are never silently
 * turned into a business default.
 */

/**
 * @param {unknown} value
 * @returns {boolean | null} null means unknown / not stated
 */
export function parseBoolean(value) {
  if (typeof value === 'boolean') return value
  if (typeof value !== 'string') return null
  const text = value.trim().toLowerCase()
  if (['是', 'true', 'yes', 'y', '1'].includes(text)) return true
  if (['否', 'false', 'no', 'n', '0'].includes(text)) return false
  return null
}

/**
 * @param {unknown} value
 * @returns {string} trimmed text, empty for missing values
 */
export function text(value) {
  if (value === undefined || value === null) return ''
  return String(value).trim()
}
