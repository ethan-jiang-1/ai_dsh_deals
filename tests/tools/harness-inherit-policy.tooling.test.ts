import test from 'node:test'
import assert from 'node:assert/strict'
import { shouldInheritDefaultModel } from '../../tools/harness/inherit-policy.ts'

test('model inheritance defaults on only for the repository default home and stays opt-in for custom homes', () => {
  assert.equal(shouldInheritDefaultModel({ explicitFlag: false, noInheritFlag: false }), false)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: false, noInheritFlag: false, defaultHome: false }), false)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: false, noInheritFlag: false, defaultHome: true }), true)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: false, noInheritFlag: true, defaultHome: true }), false)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: false, noInheritFlag: false, defaultHome: true, envValue: '0' }), false)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: true, noInheritFlag: false }), true)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: false, noInheritFlag: false, envValue: '1' }), true)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: false, noInheritFlag: false, envValue: '0' }), false)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: true, noInheritFlag: false, envValue: '0' }), false)
  assert.equal(shouldInheritDefaultModel({ explicitFlag: true, noInheritFlag: true, envValue: '1' }), false)
})
