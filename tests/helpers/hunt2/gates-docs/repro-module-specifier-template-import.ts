#!/usr/bin/env node
/**
 * repro-module-specifier-template-import.ts — BUG candidate (gates-docs, round 2)
 *
 * AGENTS hard constraint 4: "运行时零外部 npm 包。Host 只用 Node 内置/相对导入".
 * checks/verify.ts checkEdges() enforces it with moduleSpecifiers(), a text
 * regex that only accepts a quoted literal after `import(`/`require(`.
 *
 * A statically-known template-literal specifier (e.g. `await import(`left-pad`)`)
 * is not literally a quote and is not seen. Mutation run for the record (in a
 * /tmp copy): appending
 *   const leaked = await import(`left-pad`)
 * to packages/dsh-deals-butler/src/engine/risks.ts and running
 *   node checks/verify.ts
 * prints `verify: ok` (exit 0). `pnpm build` would then produce a host bundle
 * that requires a dependency no package.json declares.
 *
 * Exit 1 while the scanner misses the template-literal specifier; 0 after fix.
 */
import assert from 'node:assert/strict'
import { moduleSpecifiers } from '../../../../checks/lib/module-specifiers.ts'

const templateLiteral = 'export async function leak() { return import(`left-pad`) }\n'
const specs = moduleSpecifiers(templateLiteral)
assert.ok(
  specs.includes('left-pad'),
  `module-specifier-template-import: moduleSpecifiers() returned [${specs.join(', ')}] for a static template-literal dynamic import of an undeclared npm package; verify's host/client dependency gate stays green for it`,
)

console.log('ok: template-literal module specifier is scanned')
