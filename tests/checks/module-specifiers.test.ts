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

test('module specifier scan catches static template literals but skips interpolated templates', () => {
  assert.deepEqual(
    moduleSpecifiers([
      'const a = import(`left-pad`)',
      'const b = import(`prefix-${name}`)',
      'const c = await import(/* keep comment */ `package-d`)',
    ].join('\n')),
    ['left-pad', 'package-d'],
  )
  assert.deepEqual(moduleSpecifiers('const d = require(`node:path`)'), ['node:path'])
  assert.deepEqual(moduleSpecifiers('const e = require(`./local-${name}.ts`)'), [])
})
