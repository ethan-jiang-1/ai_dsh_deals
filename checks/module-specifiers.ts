/**
 * Extract literal module specifiers from JavaScript source text. The boundary
 * checker uses this to reject undeclared runtime dependencies without parsing
 * or executing the bundle. This is a text scan, not an AST; strings and
 * comments can still produce false positives, so keep source examples clean.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function moduleSpecifiers(text: any) {
  return [
    ...String(text).matchAll(/(?:from|import)\s*['"]([^'"]+)['"]/g),
    ...String(text).matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g),
    ...String(text).matchAll(/\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g),
  ].map((match) => match[1])
}
