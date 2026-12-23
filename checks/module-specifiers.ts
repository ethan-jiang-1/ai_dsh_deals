/**
 * Extract literal module specifiers (including interpolated template literals,
 * `process.getBuiltinModule(...)`, and aliased `createRequire` calls) from
 * JavaScript/TypeScript source text. The boundary checker uses this to reject
 * undeclared runtime dependencies without parsing or executing the bundle.
 *
 * @param {string} text
 * @returns {string[]}
 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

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
      specs.push(value)
    }
  }

  // `process.getBuiltinModule(...)`, `process?.getBuiltinModule?.(...)`, `process['getBuiltinModule'](...)`
  const getBuiltinHead = `(?:\\bprocess${between}(?:\\?\\.|\\.)${between}getBuiltinModule|\\bprocess${between}\\[${between}['"\x60]getBuiltinModule['"\x60]${between}\\])(?:\\?\\.)?${between}\\(${between}${literal}`
  for (const match of source.matchAll(new RegExp(getBuiltinHead, 'g'))) {
    const value = match[1] ?? match[2] ?? match[3]
    if (value !== undefined) specs.push(value)
  }

  // Track `createRequire` aliases (import alias, namespace import, and local require factories).
  const createRequireNames = new Set<string>(['createRequire'])
  const moduleNamespaces = new Set<string>()
  for (const match of source.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*['"](?:node:)?module['"]/g)) {
    for (const part of match[1].split(',')) {
      const cleaned = part.trim().replace(/^type\s+/, '')
      const alias = /^createRequire\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/.exec(cleaned)
      if (alias) createRequireNames.add(alias[1])
    }
  }
  for (const match of source.matchAll(/\bimport\s*\*\s*as\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s*['"](?:node:)?module['"]/g)) {
    moduleNamespaces.add(match[1])
  }
  for (const match of source.matchAll(/\bimport\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*(?:,\s*\{[^}]*\})?\s*from\s*['"](?:node:)?module['"]/g)) {
    moduleNamespaces.add(match[1])
  }

  const factoryExprParts = [...createRequireNames].map((name) => `\\b${escapeRegExp(name)}`)
  for (const ns of moduleNamespaces) {
    factoryExprParts.push(`\\b${escapeRegExp(ns)}\\s*\\.\\s*createRequire`)
  }
  factoryExprParts.push(String.raw`(?:process(?:\?\.)?\.getBuiltinModule|require)\s*\(\s*['"\x60](?:node:)?module['"\x60]\s*\)\s*\.\s*createRequire`)
  const factoryUnion = `(?:${factoryExprParts.join('|')})`

  const requireAliases = new Set<string>()
  const aliasDeclRe = new RegExp(`\\b(?:const|let|var)\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*=\\s*${factoryUnion}\\s*\\([^)]*\\)`, 'g')
  for (const match of source.matchAll(aliasDeclRe)) {
    requireAliases.add(match[1])
  }
  // Propagate simple variable re-aliasing: `const r2 = req`
  let changed = true
  while (changed) {
    changed = false
    for (const alias of [...requireAliases]) {
      const copyRe = new RegExp(`\\b(?:const|let|var)\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*=\\s*${escapeRegExp(alias)}\\b`, 'g')
      for (const match of source.matchAll(copyRe)) {
        if (!requireAliases.has(match[1])) {
          requireAliases.add(match[1])
          changed = true
        }
      }
    }
  }

  for (const alias of requireAliases) {
    const callRe = new RegExp(`\\b${escapeRegExp(alias)}${between}\\(${between}${literal}`, 'g')
    for (const match of source.matchAll(callRe)) {
      const value = match[1] ?? match[2] ?? match[3]
      if (value !== undefined) specs.push(value)
    }
  }

  // Inline chained factory call: `createRequire(import.meta.url)('pkg')`
  const inlineFactoryRe = new RegExp(`${factoryUnion}${between}\\([^)]*\\)${between}\\(${between}${literal}`, 'g')
  for (const match of source.matchAll(inlineFactoryRe)) {
    const value = match[1] ?? match[2] ?? match[3]
    if (value !== undefined) specs.push(value)
  }

  return specs
}
