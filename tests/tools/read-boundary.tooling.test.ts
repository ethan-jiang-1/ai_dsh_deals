import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createReadBoundaryGuard, registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { ChildRolePolicyStore } from '../../packages/dsh-deals-butler/src/engine/workflow/runner.ts'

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

test('BUG-268: read/read_image/glob/grep fail closed on missing/non-string/escaping pattern, glob, brace, and backslash paths', () => {
  const guard = captureGuards()[0]
  const denied: Array<[string, any]> = [
    ['read', { file_path: null }],
    ['read', {}],
    ['read', { path: '/etc/passwd' }],
    ['read', { file_path: '生意管家/规则.json', path: '/etc/passwd' }],
    ['read', { file_path: 'a\\..\\..\\etc\\passwd' }],
    ['read', { file_path: '~/secret' }],
    ['read', { file_path: 'ok.txt\u0000.md' }],
    ['read_image', { path: '/etc/passwd' }],
    ['read_image', { file_path: 123 }],
    ['glob', { pattern: '/etc/*' }],
    ['glob', { pattern: '../../etc/*' }],
    ['glob', { pattern: '~/docs/*' }],
    ['glob', { pattern: 'a\\..\\..\\etc\\*' }],
    ['glob', { pattern: '*', path: null }],
    ['glob', { pattern: '*', path: 123 }],
    ['glob', { pattern: '../../../*', path: '.' }],
    ['glob', { pattern: '*', path: '{ok.txt,/etc/passwd}' }],
    ['glob', { pattern: '{ok.txt,/etc/passwd}', path: '.' }],
    ['glob', { pattern: 'dir/{a,../b}/*.md', path: '.' }],
    ['grep', { pattern: 'SECRET' }],
    ['grep', { pattern: 'SECRET', path: null }],
    ['grep', { pattern: 'SECRET', path: 123 }],
    ['grep', { pattern: 'SECRET', path: '.', glob: '/etc/passwd' }],
    ['grep', { pattern: 'SECRET', path: '.', glob: '../../etc/passwd' }],
    ['grep', { pattern: 'SECRET', path: '.', glob: '{a.txt,../b.txt}' }],
    ['grep', { pattern: 'SECRET', path: 'a\\..\\..\\etc\\passwd' }],
  ]
  for (const [tool, args] of denied) {
    const reason = guard(execution(tool, args))
    assert.equal(typeof reason, 'string', `${tool}(${JSON.stringify(args)}) must be denied`)
  }

  // Legitimate workspace calls stay allowed
  const allowed: Array<[string, any]> = [
    ['read', { file_path: 'README.md' }],
    ['read', { file_path: '生意管家/规则.json' }],
    ['glob', { pattern: '**/*.csv', path: '.' }],
    ['glob', { pattern: '**/*.md' }],
    ['glob', { pattern: '生意管家/{销售,报价}/*.csv', path: '.' }],
    ['grep', { pattern: 'foo', path: '生意管家' }],
    ['grep', { pattern: 'foo', path: '.', glob: '*.{csv,md}' }],
  ]
  for (const [tool, args] of allowed) {
    assert.equal(guard(execution(tool, args)), undefined, `${tool}(${JSON.stringify(args)}) should remain allowed`)
  }
})

test('Wave 2 teeth: subagent glob blocks symlinked subdir escape, missing path, Windows drive, and brace cap', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-subagent-glob-'))
  const workspace = join(root, 'workspace')
  const dataDir = join(workspace, '生意管家')
  const rawDir = join(dataDir, '原始资料')
  const outside = join(root, 'outside')
  try {
    mkdirSync(rawDir, { recursive: true })
    mkdirSync(outside, { recursive: true })
    writeFileSync(join(outside, 'secret.md'), 'classified\n')
    symlinkSync(outside, join(rawDir, 'escape_link'))

    const policyStore = new ChildRolePolicyStore()
    policyStore.set('child-glob-1', {
      roleId: 'evidence-collector',
      allowedTools: ['glob', 'read'],
      allowedEvidenceScopes: ['原始资料/'],
      dataDir,
    })
    const guard = createReadBoundaryGuard({
      workingDirectory: { get: () => workspace, ensure: async () => workspace },
    }, { dataDir }, policyStore)
    const childSession = { id: 'child-glob-1', header: { origin: 'subagent' } }

    const symlinkGlob = guard(execution('glob', { path: '生意管家/原始资料', pattern: 'escape_link/*.md' }, childSession))
    assert.equal(typeof symlinkGlob, 'string', 'subagent glob following symlinked subdir outside workspace must be denied')
    assert.match(symlinkGlob ?? '', /越出允许范围/)

    const missingPath = guard(execution('glob', { pattern: '*.md' }, childSession))
    assert.equal(typeof missingPath, 'string', 'subagent glob without explicit path must be denied')

    const winDrive = guard(execution('read', { file_path: 'C:/secret.txt' }, childSession))
    assert.equal(typeof winDrive, 'string', 'Windows drive path must be denied')

    const braceBomb = guard(execution('glob', { path: '生意管家/原始资料', pattern: '{a,b}{c,d}{e,f}{g,h}{i,j}{k,l}{m,n}.md' }, childSession))
    assert.equal(typeof braceBomb, 'string', 'brace expansion above cap must be denied')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
