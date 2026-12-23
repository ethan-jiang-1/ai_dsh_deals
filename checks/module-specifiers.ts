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
  const source = String(text)
  const between = String.raw`(?:\s|/\*[\s\S]*?\*/|//[^\n]*\n)*`
  const literal = String.raw`(?:'([^'\n]+)'|"([^"\n]+)"|\x60([^\x60]*)\x60)`
  const heads = [
    `(?:from|import)${between}${literal}`,
    `\\bimport${between}\\(${between}${literal}`,
    `\\brequire${between}\\(${between}${literal}`,
  ]
  const specs: string[] = []
  for (const head of heads) {
    for (const match of source.matchAll(new RegExp(head, 'g'))) {
      const value = match[1] ?? match[2] ?? match[3]
      if (value === undefined) continue
      // A template literal with `${...}` is a runtime-computed specifier, not
      // a statically known external module.
      if (match[3] !== undefined && value.includes('${')) continue
      specs.push(value)
    }
  }
  return specs
}
