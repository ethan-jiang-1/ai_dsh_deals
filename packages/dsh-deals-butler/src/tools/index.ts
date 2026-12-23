import { registerTools, type DealsToolsConfig, type DealsToolsContext } from './tooling.ts'

export const name = 'deals-tools'
export const inject = ['tools', 'workingDirectory']

/**
 * Preset-scoped tool plugin. The tools register only in the 生意管家 agent
 * composition, so they do not appear in unrelated sessions.
 */
export function apply(ctx: DealsToolsContext, config: DealsToolsConfig = {}) {
  registerTools(ctx, config)
}
