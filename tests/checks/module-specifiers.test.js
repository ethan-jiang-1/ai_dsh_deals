import test from 'node:test'
import assert from 'node:assert/strict'
import { moduleSpecifiers } from '../../checks/module-specifiers.mjs'

test('module specifier scan catches static, side-effect, dynamic import, and require forms', () => {
  const source = [
    "import 'side-effect'",
    "import { value } from 'package-a'",
    "export { other } from './local.js'",
    "const dynamic = import('package-b')",
    "const computed = import(dynamicName)",
    "const commonjs = require('package-c')",
    "const builtin = require('node:fs')",
  ].join('\n')
  assert.deepEqual(moduleSpecifiers(source), [
    'side-effect',
    'package-a',
    './local.js',
    'package-b',
    'package-c',
    'node:fs',
  ])
})
