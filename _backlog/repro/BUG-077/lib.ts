// Shared helpers for tools/host/evidence hunt probes.
import { cpSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const REPO = '/Users/bowhead/ai_dsh_deals'
export const DEMO = join(REPO, 'deals-workspace', '生意管家')
export const WORKSPACE = join(REPO, 'deals-workspace')

export function tempCopy(prefix: string): { root: string; data: string; workspace: string; cleanup: () => void } {
  const root = mkdtempSync(join(tmpdir(), `${prefix}-`))
  const workspace = join(root, 'ws')
  mkdirSync(workspace, { recursive: true })
  const data = join(workspace, '生意管家')
  cpSync(DEMO, data, { recursive: true })
  return { root, data, workspace, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

export function collectEvidence(value: any, found: any[] = []): any[] {
  if (Array.isArray(value)) {
    for (const item of value) collectEvidence(item, found)
    return found
  }
  if (value === null || typeof value !== 'object') return found
  if (typeof value.kind === 'string' && typeof value.file === 'string'
    && typeof value.excerpt === 'string' && typeof value.verified === 'boolean') {
    found.push(value)
  }
  for (const child of Object.values(value)) collectEvidence(child, found)
  return found
}

export async function collectTools(config: any, workspace: string) {
  const { registerTools } = await import(`${REPO}/packages/dsh-deals-butler/src/tools/tooling.ts`)
  const tools = new Map<string, any>()
  const ctx = {
    tools: {
      register(tool: any) { tools.set(tool.name, tool); return () => tools.delete(tool.name) },
      guard() { return () => {} },
    },
    workingDirectory: {
      async ensure() { return workspace },
      get() { return workspace },
    },
  }
  registerTools(ctx, config)
  return tools
}
