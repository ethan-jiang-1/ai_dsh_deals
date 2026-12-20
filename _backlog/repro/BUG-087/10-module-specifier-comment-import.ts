#!/usr/bin/env node
/**
 * 10 — moduleSpecifiers() uses plain regexes that require the quote directly
 * after `import(`; a normal comment inside a literal dynamic import
 * (`import(/* chunk *​/ 'node:child_process')`) is a runtime import that the
 * dependency-boundary gate never sees. `checks/verify.ts` (checkEdges) stays
 * green although the bundle now imports an undeclared Node builtin.
 *
 * exit 1 = bug reproduced.
 */
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeFixture, verify } from './repro-common.ts'

const root = makeFixture('10-module-specifier-comment')
const target = join(root, 'packages', 'dsh-deals-butler', 'src', 'engine', 'risks.ts')
appendFileSync(target, [
  '',
  'export async function hiddenDynamicImport(): Promise<unknown> {',
  "  return import(/* literal but annotated */ 'node:child_process')",
  '}',
  '',
].join('\n'))

const mod = await import(pathToFileURL(join(root, 'checks', 'module-specifiers.ts')).href)
const found: string[] = mod.moduleSpecifiers(readFileSync(target, 'utf8'))
console.log('moduleSpecifiers() sees child_process:', found.some((s: string) => s.includes('child_process')))
console.log('moduleSpecifiers() output tail:', JSON.stringify(found.slice(-3)))
const v = verify(root)
console.log(`verify exit: ${v.status}; ${(v.stdout + v.stderr).trim().split('\n').slice(-1)[0]}`)

if (!found.some((s: string) => s.includes('child_process')) && v.status === 0) {
  console.error('REPRO 10: a literal dynamic import with an inline comment is invisible to moduleSpecifiers and verify stays green')
  console.error('REPRO RESULT: exit 1 — bug reproduced (module specifier gate false negative)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
