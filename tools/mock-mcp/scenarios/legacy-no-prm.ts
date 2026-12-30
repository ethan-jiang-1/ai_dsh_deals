/**
 * Legacy MCP OAuth scenario (`legacy-no-prm`): omits `resource_metadata` in
 * `401 WWW-Authenticate` and returns 404 on RFC 9728 PRM so discovery exercises
 * the origin RFC 8414 fallback path cleanly.
 */
import type { MockMcpScenarioProvider, MockMcpServerOptions } from '../lib/mcp-core.ts'
import { createOAuthDocsScenario } from './oauth-docs.ts'

export function createLegacyNoPrmScenario(ctx: {
  readonly getBaseUrl: () => string
  readonly options: MockMcpServerOptions
}): MockMcpScenarioProvider {
  const base = createOAuthDocsScenario({
    ...ctx,
    disablePrm: true,
    supportedScopes: ['docs:read', 'docs:audit'],
    serverInfoName: 'deals-sim-legacy-no-prm-mcp',
  })
  return {
    ...base,
    schema: 'legacy-no-prm',
  }
}
