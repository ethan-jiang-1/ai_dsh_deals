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
  const between = String.raw`(?:\s|/\*[\s\S]*?\*/|//[^\n]*\n)*`
  const pattern = (head: string) => new RegExp(`${head}['"]([^'"]+)['"]`, 'g')
  return [
    ...String(text).matchAll(pattern(`(?:from|import)${between}`)),
    ...String(text).matchAll(pattern(`\\bimport\\s*\\(${between}`)),
    ...String(text).matchAll(pattern(`\\brequire\\s*\\(${between}`)),
  ].map((match) => match[1])
}
