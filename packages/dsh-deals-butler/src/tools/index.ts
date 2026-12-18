import { registerTools } from './tooling.ts'

export const name = 'deals-tools'
export const inject = ['tools', 'workingDirectory']

/**
 * Preset-scoped tool plugin. The tools register only in the 生意管家 agent
 * composition, so they do not appear in unrelated sessions.
 *
 * @param {any} ctx
 * @param {{ dataDir?: string }} [config]
 */
export function apply(ctx: any, config = {}) {
  registerTools(ctx, config)
}
