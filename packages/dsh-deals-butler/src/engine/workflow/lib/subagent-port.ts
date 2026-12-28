/**
 * SDK-style `SubagentRunnerPort` with two real adapters:
 * 1. `createDshSubagentRunnerPort` (production DSH `ctx.subagents` + `ChildRolePolicyStore`)
 * 2. `createInMemorySubagentRunnerPort` (deterministic fast fake for tests/evals)
 */
import { randomBytes } from 'node:crypto'

let globalSpawnSeq = 0

export interface ChildRolePolicy {
  readonly roleId: string
  readonly allowedTools: readonly string[]
  readonly allowedEvidenceScopes: readonly string[]
  readonly dataDir: string
}

export class ChildRolePolicyStore {
  private readonly policies = new Map<string, ChildRolePolicy>()
  private readonly maxEntries: number

  constructor(maxEntries = 512) {
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
      throw new Error('ChildRolePolicyStore maxEntries must be a positive integer')
    }
    this.maxEntries = maxEntries
  }

  set(childId: string, policy: ChildRolePolicy): void {
    if (this.policies.has(childId)) this.policies.delete(childId)
    this.policies.set(childId, policy)
    while (this.policies.size > this.maxEntries) {
      const oldest = this.policies.keys().next().value
      if (oldest === undefined) break
      this.policies.delete(oldest)
    }
  }

  get(childId: string): ChildRolePolicy | undefined {
    const policy = this.policies.get(childId)
    if (policy === undefined) return undefined
    this.policies.delete(childId)
    this.policies.set(childId, policy)
    return policy
  }

  has(childId: string): boolean {
    return this.policies.has(childId)
  }

  delete(childId: string): boolean {
    return this.policies.delete(childId)
  }

  get size(): number {
    return this.policies.size
  }
}

export interface SubagentActivationLike {
  readonly childId: string
  readonly name: string
  readonly result: Promise<{
    readonly output?: readonly unknown[]
    readonly structured?: unknown
    readonly diagnostic?: string
    readonly stopReason: string
  }>
  dispose(): Promise<void>
}

export interface SubagentsServiceLike {
  getProvider?(name: string): { readonly name: string; readonly continuable?: boolean } | undefined
  capacityOf?(caller: unknown): { readonly running: number; readonly limit: number }
  startActivation(spec: {
    readonly provider: string
    readonly label: string
    readonly name: string
    readonly childId: string
    readonly prompt: Array<{ readonly type: 'text'; readonly text: string }>
    readonly outputSchema?: Readonly<Record<string, unknown>>
    readonly maxDepth: number
    readonly parent: unknown
    readonly cwd: string
    readonly signal: AbortSignal
    readonly delivery: 'caller'
  }): Promise<SubagentActivationLike>
}

export interface SubagentRunRequest {
  readonly stepId: string
  readonly roleId: string
  readonly label: string
  readonly name: string
  readonly childId: string
  readonly promptText: string
  readonly outputSchema?: Readonly<Record<string, unknown>>
  readonly allowedTools: readonly string[]
  readonly allowedEvidenceScopes: readonly string[]
  readonly retryDiffs: readonly string[]
  readonly signal: AbortSignal
}

export interface SubagentRunResult {
  readonly output?: readonly unknown[]
  readonly structured?: unknown
  readonly diagnostic?: string
  readonly stopReason: string
}

export interface SubagentRunHandle {
  readonly childId: string
  readonly name: string
  readonly result: Promise<SubagentRunResult>
  dispose(): Promise<void>
}

export interface SubagentRunnerPort {
  capacity?(): { readonly running: number; readonly limit: number } | undefined
  start(request: SubagentRunRequest): Promise<SubagentRunHandle>
}

export function mintSubagentName(roleId: string, attempt: number, seq?: number): string {
  const effectiveSeq = seq ?? (++globalSpawnSeq)
  const nonce = randomBytes(2).toString('hex')
  const slug = roleId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'role'
  const prefix = `w${Math.max(1, Math.floor(effectiveSeq))}-${nonce}-`
  const suffix = `-a${Math.max(0, Math.floor(attempt))}`
  const room = Math.max(1, 32 - prefix.length - suffix.length)
  const trimmedSlug = slug.slice(0, room).replace(/-+$/g, '') || 'r'
  const candidate = `${prefix}${trimmedSlug}${suffix}`
  return candidate === 'lead' ? `w${effectiveSeq}-${nonce}-role-a${attempt}`.slice(0, 32) : candidate.slice(0, 32)
}

/**
 * Adapter 1 (production): binds DSH `ctx.subagents` with `ChildRolePolicyStore`
 * and retains child policies after `dispose()` for continuable children (BUG-377).
 */
export function createDshSubagentRunnerPort(
  subagents: SubagentsServiceLike,
  options: {
    readonly parentAgent: unknown
    readonly policyStore: ChildRolePolicyStore
    readonly dataDir: string
  },
): SubagentRunnerPort {
  return {
    capacity(): { readonly running: number; readonly limit: number } | undefined {
      if (typeof subagents.capacityOf !== 'function') return undefined
      return subagents.capacityOf(options.parentAgent)
    },
    async start(request: SubagentRunRequest): Promise<SubagentRunHandle> {
      options.policyStore.set(request.childId, {
        roleId: request.roleId,
        allowedTools: request.allowedTools,
        allowedEvidenceScopes: request.allowedEvidenceScopes,
        dataDir: options.dataDir,
      })
      const activation = await subagents.startActivation({
        provider: 'spawn',
        label: request.label,
        name: request.name,
        childId: request.childId,
        prompt: [{ type: 'text', text: request.promptText }],
        ...(request.outputSchema ? { outputSchema: request.outputSchema } : {}),
        maxDepth: 1,
        parent: options.parentAgent,
        cwd: options.dataDir,
        signal: request.signal,
        delivery: 'caller',
      })
      return {
        childId: activation.childId,
        name: activation.name,
        result: activation.result,
        // BUG-377: DSH spawn children are continuable; do not delete child policy on dispose().
        dispose: () => activation.dispose(),
      }
    },
  }
}

export interface InMemorySubagentRunnerPort extends SubagentRunnerPort {
  readonly calls: readonly SubagentRunRequest[]
  readonly disposedChildIds: readonly string[]
}

/** Adapter 2 (tests/evals): deterministic in-memory fake implementing `SubagentRunnerPort`. */
export function createInMemorySubagentRunnerPort(
  handler: (request: SubagentRunRequest) => SubagentRunResult | Promise<SubagentRunResult>,
  options: { readonly capacity?: { readonly running: number; readonly limit: number } } = {},
): InMemorySubagentRunnerPort {
  const calls: SubagentRunRequest[] = []
  const disposedChildIds: string[] = []
  return {
    calls,
    disposedChildIds,
    capacity: () => options.capacity,
    async start(request: SubagentRunRequest): Promise<SubagentRunHandle> {
      calls.push(request)
      const outcome = await handler(request)
      return {
        childId: request.childId,
        name: request.name,
        result: Promise.resolve(outcome),
        dispose: async () => { disposedChildIds.push(request.childId) },
      }
    },
  }
}
