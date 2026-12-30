#!/usr/bin/env node
/**
 * Unified zero-dependency Simulated Enterprise MCP & OAuth Server (`pnpm mcp:sim`).
 *
 * Scenarios:
 * - `cn-erp` (default): Chinese ERP/CRM Streamable-HTTP MCP (none / bearer-ref)
 * - `en-saas`: Heterogeneous 2-page cursor-paginated English SaaS MCP
 * - `oauth-docs`: Hosted OAuth 2.1 MCP (RFC 9728/8414/7591, PKCE S256, refresh rotation)
 * - `cli-office`: Track 2 CLI office bridge wrapped in standard Loopback OAuth 2.1 MCP
 */
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import {
  startMockMcpCore,
  type MockFailKind,
  type MockMcpAdversarialModes,
  type MockMcpSchema,
  type MockMcpServerHandle,
  type MockMcpServerOptions,
  type MockMcpStats,
} from './lib/mcp-core.ts'
import { createCnErpScenario } from './scenarios/cn-erp.ts'
import { createEnSaasScenario } from './scenarios/en-saas.ts'
import { createOAuthDocsScenario } from './scenarios/oauth-docs.ts'
import { createCliOfficeScenario } from './scenarios/cli-office.ts'
import { createEnterpriseOidcScenario } from './scenarios/enterprise-oidc.ts'
import { createLegacyNoPrmScenario } from './scenarios/legacy-no-prm.ts'

export type {
  MockFailKind,
  MockMcpAdversarialModes,
  MockMcpSchema,
  MockMcpServerHandle,
  MockMcpServerOptions,
  MockMcpStats,
}

export async function startMockMcpServer(options: MockMcpServerOptions = {}): Promise<MockMcpServerHandle> {
  const chosen = options.scenario ?? options.schema ?? 'cn-erp'
  return startMockMcpCore(options, (ctx) => {
    if (chosen === 'en-saas') return createEnSaasScenario()
    if (chosen === 'oauth-docs') return createOAuthDocsScenario(ctx)
    if (chosen === 'cli-office') return createCliOfficeScenario(ctx)
    if (chosen === 'enterprise-oidc') return createEnterpriseOidcScenario(ctx)
    if (chosen === 'legacy-no-prm') return createLegacyNoPrmScenario(ctx)
    return createCnErpScenario()
  })
}

function normalizeScenarioName(raw: string): MockMcpSchema | null {
  if (raw === 'enterprise-prereg-oidc') return 'enterprise-oidc'
  if (
    raw === 'cn-erp'
    || raw === 'en-saas'
    || raw === 'oauth-docs'
    || raw === 'cli-office'
    || raw === 'enterprise-oidc'
    || raw === 'legacy-no-prm'
  ) return raw
  return null
}

function parseCliArgs(argv: readonly string[]): MockMcpServerOptions {
  const opts: MockMcpServerOptions = {
    host: '127.0.0.1',
    port: 4310,
    schema: 'cn-erp',
    failModes: {},
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!
    const next = () => argv[i + 1]
    if (arg === '--port' && next()) {
      opts.port = Number.parseInt(next()!, 10)
      i += 1
    } else if (arg === '--host' && next()) {
      opts.host = next()!
      i += 1
    } else if ((arg === '--schema' || arg === '--scenario') && next()) {
      const normalized = normalizeScenarioName(next()!)
      if (normalized) {
        opts.schema = normalized
        opts.scenario = normalized
      }
      i += 1
    } else if (arg === '--auth-port' && next()) {
      opts.authPort = Number.parseInt(next()!, 10)
      i += 1
    } else if (arg === '--client-id' && next()) {
      opts.preRegisteredClientId = next()!
      i += 1
    } else if (arg === '--oidc-only') {
      opts.oidcOnly = true
    } else if (arg === '--no-dcr') {
      opts.disableDcr = true
    } else if (arg === '--no-prm') {
      opts.disablePrm = true
    } else if (arg === '--omit-iss') {
      opts.omitIss = true
    } else if (arg === '--non-rotating-refresh') {
      opts.nonRotatingRefresh = true
    } else if (arg === '--require-token' && next()) {
      opts.requireToken = next()!
      i += 1
    } else if (arg === '--token-header' && next()) {
      opts.tokenHeader = next()!
      i += 1
    } else if (arg === '--token-ttl-ms' && next()) {
      opts.tokenTtlMs = Number.parseInt(next()!, 10)
      i += 1
    } else if (arg === '--bad-iss') {
      opts.badIss = true
    } else if (arg === '--redirect-302') {
      opts.redirect302 = true
    } else if (arg === '--inject-instructions') {
      opts.injectInstructions = true
    } else if (arg === '--rug-pull-after' && next()) {
      opts.rugPullAfter = Number.parseInt(next()!, 10)
      i += 1
    } else if (arg === '--fail-mode' && next()) {
      const pair = next()!
      i += 1
      const [domain, kind] = pair.split('=')
      if (
        (domain === 'opportunities' || domain === 'contracts' || domain === 'receivables' || domain === 'quotes' || domain === 'l1')
        && (kind === 'timeout' || kind === '500' || kind === 'oversized' || kind === 'traversal' || kind === 'frontmatter-inject' || kind === 'csv-formula')
      ) {
        opts.failModes = { ...opts.failModes, [domain]: kind }
      }
    } else if (arg === '--foreign-currency') {
      opts.foreignCurrency = true
    } else if (arg === '--bad-unit') {
      opts.badUnit = true
    } else if (arg === '--return-image') {
      opts.returnImage = true
    } else if (arg === '--return-error-injection') {
      opts.returnErrorInjection = true
    }
  }
  return opts
}

const invokedAsScript = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedAsScript) {
  const opts = parseCliArgs(process.argv.slice(2))
  const handle = await startMockMcpServer(opts)
  console.log(`[mock-mcp] listening on ${handle.url} (schema=${handle.schema})`)
  if (handle.authBaseUrl) {
    console.log(`[mock-mcp] split-origin IdP: ${handle.authBaseUrl}/tenants/acme/v2.0 | pre-registered clientId=${opts.preRegisteredClientId ?? 'ent-crm-public-app'}`)
  }
  console.log(`[mock-mcp] health: ${handle.baseUrl}/health | stats: ${handle.baseUrl}/admin/stats`)
  const shutdown = async () => {
    await handle.close()
    process.exit(0)
  }
  process.on('SIGINT', () => { void shutdown() })
  process.on('SIGTERM', () => { void shutdown() })
}
