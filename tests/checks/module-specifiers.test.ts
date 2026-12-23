import test from 'node:test'
import assert from 'node:assert/strict'
import { moduleSpecifiers } from '../../checks/module-specifiers.ts'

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
