import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const WORKSPACE = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))

function captureGuards(workspace = WORKSPACE) {
  const guards: any[] = []
  const ctx = {
    tools: {
      register() {
        return () => {}
      },
      guard(guard: any) {
        guards.push(guard)
        return () => {}
      },
    },
    workingDirectory: {
      async ensure() {
        return workspace
      },
      get() {
        return workspace
      },
    },
  }
  registerTools(ctx, {})
  return guards
}

function execution(name: any, args: any, session = {}) {
  return { name, arguments: args, agent: { session } }
}

test('the preset registers one read-boundary guard and permits workspace reads', () => {
  const guards = captureGuards()
  assert.equal(guards.length, 1, 'the preset must install exactly one deterministic read guard')
  const guard = guards[0]
  assert.equal(guard(execution('read', { file_path: '生意管家/规则.json' })), undefined)
  assert.equal(guard(execution('glob', { pattern: '**/*.md' })), undefined)
  assert.equal(guard(execution('grep', { pattern: '目标', path: '生意管家' })), undefined)
})

test('the guard rejects absolute, parent-traversal and most filesystem mutations', () => {
  const guard = captureGuards()[0]
  assert.match(guard(execution('read', { file_path: '../README.md' })), /工作区/)
  assert.match(guard(execution('read', { file_path: '/etc/passwd' })), /工作区/)
  assert.match(guard(execution('glob', { pattern: '*', path: '..' })), /工作区/)
  assert.match(guard(execution('grep', { pattern: 'token', path: '/tmp' })), /工作区/)
  for (const name of ['write', 'edit', 'apply_patch']) {
    assert.match(guard(execution(name, {})), /只读/, `${name} must be denied even if a composition enables it`)
  }
})

test('the guard rejects a symlink that points outside the session workspace', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-read-guard-'))
  const workspace = join(root, 'workspace')
  const outside = join(root, 'outside')
  try {
    mkdirSync(workspace, { recursive: true })
    mkdirSync(outside, { recursive: true })
    writeFileSync(join(outside, 'secret.txt'), 'not allowed\n')
    symlinkSync(join(outside, 'secret.txt'), join(workspace, 'leak.txt'))
    const guard = captureGuards(workspace)[0]
    assert.match(guard(execution('read', { file_path: 'leak.txt' })), /工作区/)
    assert.match(guard(execution('grep', { pattern: 'not allowed', path: 'leak.txt' })), /工作区/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the guard denies reads when no session workspace can be resolved', () => {
  const guard = captureGuards()[0]
  assert.match(guard({ name: 'read', arguments: { file_path: 'anything' } }), /工作区/)
})
