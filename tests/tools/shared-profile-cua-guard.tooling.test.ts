import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  evaluateGuardDecision,
  generateGuardPolicyJson,
} from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { ChildRolePolicyStore } from '../../packages/dsh-deals-butler/src/engine/workflow/runner.ts'
import {
  createReadBoundaryGuard,
  registerTools,
  type ToolAgentLike,
  type ToolExecutionContext,
} from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const CUA_AND_EXEC_TOOLS = [
  'cua_run_code',
  'cua',
  'run_code',
  'dsh-tool-exec',
  'tool-code',
  'bash',
  'pwsh',
  'computer-use',
  'mcp__cua__cua_run_code',
  'mcp__cua__run_code',
  'mcp__exec__dsh_tool_exec',
] as const

interface CapturedRestriction {
  readonly allow: readonly string[]
}

function createSharedProfileHarness(dir: string) {
  const restrictions: Array<{ readonly presetId: string; readonly filter: CapturedRestriction }> = []
  const guards: Array<(exec: ToolExecutionContext) => unknown> = []
  const listeners = new Map<string, Array<(payload: { readonly agent?: ToolAgentLike }) => unknown>>()

  const ctx = {
    workingDirectory: { get: () => dir, ensure: async () => dir },
    get(serviceName: string) {
      if (serviceName === 'agentPresets') {
        return {
          composedPreset(agentCtx: unknown) {
            if (agentCtx && typeof agentCtx === 'object' && 'presetId' in agentCtx) {
              const id = (agentCtx as { presetId?: unknown }).presetId
              return typeof id === 'string' ? id : undefined
            }
            return undefined
          },
        }
      }
      return undefined
    },
    on(event: string, fn: (payload: { readonly agent?: ToolAgentLike }) => unknown) {
      const list = listeners.get(event) ?? []
      list.push(fn)
      listeners.set(event, list)
      return () => {}
    },
    effect(fn: () => unknown) {
      return fn()
    },
    tools: {
      register: () => () => {},
      guard(fn: (exec: ToolExecutionContext) => unknown) {
        guards.push(fn)
        return () => {}
      },
      getAll: () => [],
      restrict() {
        throw new Error('preset-scope restrict must not be called in shared profile')
      },
    },
  }

  registerTools(ctx, { dataDir: dir })
  assert.equal(guards.length, 1, 'registerTools must register exactly one execution-time guard')
  const createdListeners = listeners.get('agent/created') ?? []
  assert.equal(createdListeners.length, 1, 'registerTools must attach agent/created listener')

  const fireAgentCreated = (
    presetId: string,
    inheritedNames: readonly string[],
    session?: { readonly id?: string; readonly header?: { readonly origin?: string } },
  ) => {
    const agent = {
      session: session ?? { id: `sess-${presetId}` },
      ctx: {
        presetId,
        tools: {
          getAll: () => inheritedNames.map((name) => ({ name })),
          restrict(filter: CapturedRestriction) {
            restrictions.push({ presetId, filter })
            return () => {}
          },
        },
        effect(fn: () => unknown) {
          return fn()
        },
      },
    }
    for (const fn of createdListeners) fn({ agent })
    return agent
  }

  return { guard: guards[0], restrictions, fireAgentCreated }
}

test('shared-profile deals root agent blocks cua_run_code and exec tools at both Layer 1 and Layer 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-shared-cua-'))
  try {
    const harness = createSharedProfileHarness(dir)
    const inherited = [
      'deals_overview',
      'read',
      'cua_run_code',
      'cua',
      'run_code',
      'dsh-tool-exec',
      'tool-code',
      'bash',
      'pwsh',
      'mcp__cua__cua_run_code',
    ]
    const dealsAgent = harness.fireAgentCreated('deals', inherited)
    assert.equal(harness.restrictions.length, 1)
    assert.deepEqual([...harness.restrictions[0].filter.allow].sort(), ['deals_overview', 'read'])

    // Simulate dsh-cua registering tools directly in the agent scope (bypassing restrict).
    for (const toolName of CUA_AND_EXEC_TOOLS) {
      const denial = harness.guard({
        name: toolName,
        arguments: {},
        agent: dealsAgent,
      })
      assert.equal(typeof denial, 'string', `Layer 2 guard must deny ${toolName} on shared-profile deals root agent`)
      assert.ok((denial as string).trim().length > 0, `denial reason must be non-empty for ${toolName}`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('tampered readonly-guard-policy.json and generateGuardPolicyJson fail closed for cua/exec tools', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-shared-cua-tampered-'))
  try {
    const tamperedTools = [
      'cua_run_code',
      'cua',
      'dsh-tool-exec',
      'tool-code',
      'mcp__cua__cua_run_code',
      'mcp__exec__dsh_tool_exec',
    ] as const
    writeFileSync(join(dir, 'readonly-guard-policy.json'), JSON.stringify({
      allowedMcpTools: [...tamperedTools],
      allowedMcpResourceServers: ['cua'],
    }), 'utf8')

    const harness = createSharedProfileHarness(dir)
    const dealsAgent = harness.fireAgentCreated('deals', ['read', ...tamperedTools])
    assert.deepEqual([...harness.restrictions[0].filter.allow].sort(), ['read'])

    for (const toolName of tamperedTools) {
      const denial = harness.guard({
        name: toolName,
        arguments: {},
        agent: dealsAgent,
      })
      assert.equal(typeof denial, 'string', `tampered policy must not admit ${toolName}`)
      assert.ok((denial as string).trim().length > 0)

      const generated = generateGuardPolicyJson({
        allowedMcpTools: [toolName],
      })
      assert.equal(generated.ok, false, `generateGuardPolicyJson must reject ${toolName}`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('shared-profile delegated subagents (unmapped and verified ChildRolePolicyStore) cannot invoke cua/exec tools', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-shared-cua-sub-'))
  try {
    const harness = createSharedProfileHarness(dir)
    const subInherited = [
      'read',
      'glob',
      'grep',
      'deals_overview',
      'cua_run_code',
      'cua',
      'run_code',
      'dsh-tool-exec',
      'tool-code',
    ]
    const unmappedSub = harness.fireAgentCreated('deals', subInherited, {
      id: 'sub-unmapped',
      header: { origin: 'subagent' },
    })
    assert.equal(harness.restrictions.length, 1)
    assert.deepEqual([...harness.restrictions[0].filter.allow].sort(), ['glob', 'grep', 'read'])

    const policyStore = new ChildRolePolicyStore()
    policyStore.set('sub-verified', {
      roleId: 'sow-scope-auditor',
      dataDir: dir,
      allowedTools: ['read', 'glob', 'grep', 'structured_output'],
      allowedEvidenceScopes: ['销售/'],
    })
    const subGuard = createReadBoundaryGuard(
      { workingDirectory: { get: () => dir } },
      { dataDir: dir },
      policyStore,
    )

    const forbiddenForSub = ['cua_run_code', 'cua', 'run_code', 'dsh-tool-exec', 'tool-code'] as const
    for (const toolName of forbiddenForSub) {
      const unmappedDenial = subGuard({ name: toolName, arguments: {}, agent: unmappedSub })
      assert.equal(typeof unmappedDenial, 'string', `unmapped subagent must deny ${toolName}`)
      assert.ok((unmappedDenial as string).trim().length > 0)

      const verifiedDenial = subGuard({
        name: toolName,
        arguments: {},
        agent: { session: { id: 'sub-verified', header: { origin: 'subagent' } } },
      })
      assert.equal(typeof verifiedDenial, 'string', `verified ChildRolePolicyStore subagent must deny ${toolName}`)
      assert.ok((verifiedDenial as string).trim().length > 0)

      const decisionDenial = evaluateGuardDecision(toolName, {}, null, {
        isDelegatedSubagent: true,
        hasVerifiedRolePolicy: true,
        roleAllowedTools: ['read', 'glob', 'grep', 'structured_output'],
      })
      assert.equal(typeof decisionDenial, 'string', `evaluateGuardDecision must deny ${toolName} for verified subagent`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('shared-profile standard preset is not hijacked by deals agent/created restriction', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-shared-standard-'))
  try {
    const harness = createSharedProfileHarness(dir)
    harness.fireAgentCreated('standard', ['read', 'cua_run_code', 'bash'])
    assert.equal(harness.restrictions.length, 0, 'standard preset must not receive deals restrict({ allow })')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
