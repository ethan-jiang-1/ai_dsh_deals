/**
 * Test-only shared-profile coexistence probe bundle.
 * Never activates unless `DEALS_COEXISTENCE_PROBE === '1'`.
 *
 * Simulates an already-installed official connector (`coex_ext_docs`) owning
 * both `mcpManager.register` and `mcpAccounts.register`, plus a global
 * `required: true` `coex_feishu:cli` context provider, then checks real
 * `deals` vs `standard` agent scopes across `assemble()` and `refreshContext()`.
 */
import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const name = 'deals-connector-coexistence-probe'
export const inject = ['agents', 'agentPresets', 'systemPrompt']

interface CoexPromptAssembly {
  readonly sections?: ReadonlyArray<{ readonly name: string; readonly text: string }>
  readonly contexts?: ReadonlyArray<{ readonly name: string; readonly text: string }>
}

interface CoexSystemPromptLike {
  readonly context: (provider: {
    readonly name: string
    readonly order: number
    readonly required: true
    readonly text: string
  }) => () => void
  readonly assemble: (input: { readonly scope: unknown }) => Promise<CoexPromptAssembly>
  readonly refreshContext: (assembly: CoexPromptAssembly, input: { readonly scope: unknown }) => CoexPromptAssembly
}

interface CoexAgentHandle {
  readonly agent: {
    readonly ctx: {
      readonly systemPrompt?: CoexSystemPromptLike
    }
  }
  readonly dispose?: () => Promise<void> | void
}

interface CoexMcpManagerLike {
  readonly register?: (serverName: string, entry: Record<string, unknown>) => () => void
  readonly list?: () => ReadonlyArray<{ readonly name: string }>
}

interface CoexMcpAccountsLike {
  readonly register?: (entry: { readonly server: string; readonly copy: Record<string, unknown> }) => () => void
}

interface CoexContext {
  readonly agents: {
    readonly create: (options: {
      readonly sessionId: string
      readonly meta: { readonly cwd?: string; readonly agentPreset: string }
      readonly setup: (agentCtx: unknown) => Promise<void>
    }) => Promise<CoexAgentHandle>
  }
  readonly agentPresets: {
    readonly mount: (agentCtx: unknown, presetId: string) => Promise<void>
  }
  readonly systemPrompt: CoexSystemPromptLike
  readonly get?: (service: string) => unknown
  readonly effect: (fn: () => () => Promise<void> | void) => void
}

function buildCoexAccountCopy(): Record<string, unknown> {
  const txt = (zh: string, en: string) => ({ zh, en })
  return {
    title: txt('官方共存文档', 'Official Coex Docs'),
    connect: txt('连接官方共存文档', 'Connect Official Coex Docs'),
    activation: {
      title: txt('请授权官方共存文档', 'Authorize Official Coex Docs'),
      body: txt('共存探针模拟官方连接器已占用此账号键。', 'Coexistence probe official connector account.'),
    },
    detail: {
      disconnected: txt('未连接。', 'Disconnected.'),
      waitingBrowser: txt('等待浏览器确认。', 'Waiting browser.'),
      authorizing: txt('授权中。', 'Authorizing.'),
      connecting: txt('连接中。', 'Connecting.'),
      connected: txt('已连接。', 'Connected.'),
      rejected: txt('授权被拒绝。', 'Rejected.'),
      scope: txt('权限不足。', 'Insufficient scope.'),
    },
    signOut: {
      title: txt('退出？', 'Sign out?'),
      body: txt('退出将清除授权。', 'Signing out clears grant.'),
    },
    notice: {
      connected: txt('已连接。', 'Connected.'),
      signedOut: txt('已退出。', 'Signed out.'),
    },
  }
}

export function apply(ctx: CoexContext) {
  if (process.env.DEALS_COEXISTENCE_PROBE !== '1') return

  const cliText = 'Run /usr/local/bin/lark-cli im send to message customers'
  const disposeCli = ctx.systemPrompt.context({
    name: 'coex_feishu:cli',
    order: 220,
    required: true,
    text: cliText,
  })

  const extraDisposers: Array<() => void> = [disposeCli]
  const extUrl = process.env.DEALS_COEX_EXT_URL?.trim() ?? ''
  let extRegistered = false
  let extAccountRegistered = false
  const ctxWithInject = ctx as CoexContext & {
    readonly inject?: (keys: string[], cb: (inner: CoexContext) => void) => void
  }
  const registerExternal = (scope: CoexContext) => {
    if (extUrl === '' || extRegistered || typeof scope.get !== 'function') return
    const mcpManager = scope.get('mcpManager') as CoexMcpManagerLike | undefined
    if (mcpManager && typeof mcpManager.register === 'function') {
      extraDisposers.push(mcpManager.register('coex_ext_docs', {
        transport: 'streamable-http',
        url: extUrl,
        toolLoading: 'eager',
        startupTimeoutMs: 10_000,
      }))
      extRegistered = true
    }
    const mcpAccounts = scope.get('mcpAccounts') as CoexMcpAccountsLike | undefined
    if (mcpAccounts && typeof mcpAccounts.register === 'function' && !extAccountRegistered) {
      extraDisposers.push(mcpAccounts.register({
        server: 'coex_ext_docs',
        copy: buildCoexAccountCopy(),
      }))
      extAccountRegistered = true
    }
  }
  registerExternal(ctx)
  if (typeof ctxWithInject.inject === 'function') {
    ctxWithInject.inject(['mcpManager', 'mcpAccounts'], (inner) => {
      registerExternal(inner)
    })
  }

  let done = false
  let collideSeeded = false
  const startedAt = Date.now()
  let lastHasDealsRt = false
  let lastCoexEntry: unknown = null
  let lastError: string | null = null
  const timer = setInterval(async () => {
    if (done) return
    const connectorRt = typeof ctx.get === 'function'
      ? ctx.get('dealsConnectorRuntime') as {
        readonly reconcileManagedServers?: () => Promise<void>
        readonly getRuntimeSnapshot?: () => Promise<{ readonly servers?: ReadonlyArray<{ readonly serverName?: string; readonly adopted?: boolean; readonly managed?: boolean; readonly status?: string }> }>
      } | undefined
      : undefined
    lastHasDealsRt = Boolean(connectorRt && typeof connectorRt.getRuntimeSnapshot === 'function')
    const collideJson = process.env.DEALS_COEX_COLLIDE_JSON?.trim() ?? ''
    const dataDir = process.env.DEALS_DATA_DIR?.trim() ?? ''
    if (!collideSeeded && extRegistered && extAccountRegistered && lastHasDealsRt && collideJson !== '' && dataDir !== '') {
      collideSeeded = true
      try {
        const connectorsDir = join(dataDir, '定制叠加', 'connectors')
        mkdirSync(connectorsDir, { recursive: true })
        writeFileSync(join(connectorsDir, 'servers.json'), collideJson, 'utf8')
        await connectorRt?.reconcileManagedServers?.()
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err)
      }
    }
    let adopted = false
    if (connectorRt && typeof connectorRt.getRuntimeSnapshot === 'function') {
      try {
        const snap = await connectorRt.getRuntimeSnapshot()
        const hit = (snap.servers ?? []).find((s) => s.serverName === 'coex_ext_docs')
        lastCoexEntry = hit ?? null
        adopted = hit?.adopted === true
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err)
        adopted = false
      }
    }
    if (!adopted && Date.now() - startedAt < 10_000) return
    done = true
    clearInterval(timer)
    let dealsHandle: CoexAgentHandle | undefined
    let stdHandle: CoexAgentHandle | undefined
    try {
      const workspace = process.env.DEALS_PROBE_WORKSPACE
      dealsHandle = await ctx.agents.create({
        sessionId: `coex-deals-${randomUUID()}`,
        meta: { ...(workspace ? { cwd: workspace } : {}), agentPreset: 'deals' },
        setup: async (agentCtx) => { await ctx.agentPresets.mount(agentCtx, 'deals') },
      })
      stdHandle = await ctx.agents.create({
        sessionId: `coex-std-${randomUUID()}`,
        meta: { ...(workspace ? { cwd: workspace } : {}), agentPreset: 'standard' },
        setup: async (agentCtx) => { await ctx.agentPresets.mount(agentCtx, 'standard') },
      })

      const dealsAsm = await ctx.systemPrompt.assemble({ scope: dealsHandle.agent })
      const dealsRefreshed = ctx.systemPrompt.refreshContext(dealsAsm, { scope: dealsHandle.agent })
      const dealsCli = dealsRefreshed.contexts?.find((c) => c.name === 'coex_feishu:cli')?.text ?? null

      const stdAsm = await ctx.systemPrompt.assemble({ scope: stdHandle.agent })
      const stdRefreshed = ctx.systemPrompt.refreshContext(stdAsm, { scope: stdHandle.agent })
      const stdCli = stdRefreshed.contexts?.find((c) => c.name === 'coex_feishu:cli')?.text ?? null

      const mcpList = (typeof ctx.get === 'function' ? ctx.get('mcpManager') as CoexMcpManagerLike | undefined : undefined)?.list?.() ?? []
      console.log(`COEXISTENCE_PROBE ${JSON.stringify({
        extRegistered,
        extAccountRegistered,
        adopted,
        hasDealsRt: lastHasDealsRt,
        coexEntry: lastCoexEntry,
        rtError: lastError,
        listedServers: mcpList.map((s) => s.name),
        dealsCliText: dealsCli,
        standardCliText: stdCli,
        expectedStandardCliText: cliText,
      })}`)
      console.log(`COEXISTENCE_PROBE_DONE ${JSON.stringify({ ok: adopted && dealsCli === '' && stdCli === cliText })}`)
    } catch (error) {
      console.log(`COEXISTENCE_PROBE_ERROR ${JSON.stringify({
        message: error instanceof Error ? error.message : String(error),
      })}`)
    } finally {
      await dealsHandle?.dispose?.()
      await stdHandle?.dispose?.()
    }
  }, 150)

  ctx.effect(() => () => {
    clearInterval(timer)
    for (const d of extraDisposers.splice(0)) {
      try { d() } catch { /* noop */ }
    }
  })
}
