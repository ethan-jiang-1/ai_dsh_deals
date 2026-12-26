import test from 'node:test'
import assert from 'node:assert/strict'
import { moduleSpecifiers } from '../../checks/lib/module-specifiers.ts'

test('module specifier scan catches static, side-effect, dynamic import, and require forms', () => {
  const source = [
    "import 'side-effect'",
    "import { value } from 'package-a'",
    "export { other } from './local.ts'",
    "const dynamic = import('package-b')",
    "const computed = import(dynamicName)",
    "const commonjs = require('package-c')",
    "const builtin = require('node:fs')",
  ].join('\n')
  assert.deepEqual(moduleSpecifiers(source), [
    'side-effect',
    'package-a',
    './local.ts',
    'package-b',
    'package-c',
    'node:fs',
  ])
})

test('module specifier scan catches static and interpolated template literals', () => {
  assert.deepEqual(
    moduleSpecifiers([
      'const a = import(`left-pad`)',
      'const b = import(`prefix-${name}`)',
      'const c = await import(/* keep comment */ `package-d`)',
      'const f = import(`left-${""}pad`)',
    ].join('\n')),
    ['left-pad', 'prefix-${name}', 'package-d', 'left-${""}pad'],
  )
  assert.deepEqual(moduleSpecifiers('const d = require(`node:path`)'), ['node:path'])
  assert.deepEqual(moduleSpecifiers('const e = require(`./local-${name}.ts`)'), ['./local-${name}.ts'])
})

test('BUG-305: module specifier scan catches process.getBuiltinModule and aliased createRequire', () => {
  assert.deepEqual(
    moduleSpecifiers([
      "const cp = process.getBuiltinModule('child_process')",
      "const fs = process.getBuiltinModule?.('node:fs')",
      "const path = process['getBuiltinModule']('node:path')",
      "import { createRequire } from 'node:module'",
      'const req = createRequire(import.meta.url)',
      "const left = req('left-pad')",
      "import { createRequire as cr } from 'node:module'",
      'const req2 = cr(import.meta.url)',
      "const other = req2('other-pkg')",
      "const inline = createRequire(import.meta.url)('inline-pkg')",
    ].join('\n')),
    [
      'node:module',
      'node:module',
      'child_process',
      'node:fs',
      'node:path',
      'left-pad',
      'other-pkg',
      'inline-pkg',
    ],
  )
  assert.deepEqual(
    moduleSpecifiers("function handler(req: any) { return req('not-a-require') }"),
    [],
  )
})

test('AST module specifier scan catches destructured getBuiltinModule, string concat, parenthesized imports, and ignores strings', () => {
  const source = [
    'const { getBuiltinModule } = process',
    "const fsMod = getBuiltinModule('node:fs')",
    "const concat = import('left-' + 'pad')",
    "const paren = import(('evil-pkg'))",
    "const quoted = \"import 'not-a-dep'\"",
  ].join('\n')
  const specs = moduleSpecifiers(source)
  assert.ok(specs.includes('node:fs'), `expected node:fs in ${JSON.stringify(specs)}`)
  assert.ok(specs.includes('left-pad'), `expected left-pad in ${JSON.stringify(specs)}`)
  assert.ok(specs.includes('evil-pkg'), `expected evil-pkg in ${JSON.stringify(specs)}`)
  assert.equal(specs.includes('not-a-dep'), false, `string literal should not be parsed as import: ${JSON.stringify(specs)}`)
})

test('generic arrow <T> in .ts file does not hide subsequent node:fs import', () => {
  const source = [
    'const id = <T>(x: T): T => x',
    "import { readFileSync } from 'node:fs'",
    'export const out = id(readFileSync)',
  ].join('\n')
  assert.deepEqual(moduleSpecifiers(source, 'sample.ts'), ['node:fs'])
})

test('interrogate regression: catches globalThis/aliased process, import=require, node:process, indirect createRequire, and ignores shadowed param or import type', () => {
  assert.deepEqual(
    moduleSpecifiers("import type { Foo } from 'external-types'\nimport { type Bar } from 'ext-type-only'\nfunction f(createRequire: any) { return createRequire('x')('not-a-pkg') }"),
    [],
  )
  const bypassed = [
    "globalThis.process.getBuiltinModule('node:fs');",
    "const p = process; p.getBuiltinModule('node:path');",
    "const g = process.getBuiltinModule; g('node:os');",
    "(0, require)('left-pad');",
    "globalThis.require('evil-a');",
    "require.call(null, 'evil-b');",
    "import x = require('evil-c');",
    "const dyn = 'evil-d'; import(dyn);",
    "import(true ? 'evil-e' : 'evil-f');",
    "import { createRequire as cr } from 'node:module'; const f = cr; const o = { r: f(import.meta.url) }; o.r('evil-g');",
    "let req2: any; req2 = f(import.meta.url); req2.resolve('evil-h');",
    "import { getBuiltinModule as gbm } from 'node:process'; gbm('node:module').createRequire(import.meta.url)('evil-i');",
  ].join('\n')
  const specs = moduleSpecifiers(bypassed)
  for (const expected of ['node:fs', 'node:path', 'node:os', 'left-pad', 'evil-a', 'evil-b', 'evil-c', 'evil-d', 'evil-e', 'evil-f', 'evil-g', 'evil-h', 'evil-i']) {
    assert.ok(specs.includes(expected), `expected ${expected} in ${JSON.stringify(specs)}`)
  }
})
