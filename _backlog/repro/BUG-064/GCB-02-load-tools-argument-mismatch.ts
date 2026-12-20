/**
 * GCB-02: evaluateGuardDecision validates `mcp__<server>__load_tools` using
 * `arguments.names`, but DSH 0.3.0-rc.4's MCP loader declares and reads
 * `arguments.tools` (array, required). Every legitimate on-demand load is
 * therefore denied ("参数不明确"), while a call can carry a dummy `names`
 * field (the DSH parameter schema is an *open* object root) to pass the guard.
 *
 * Run from repo root: node runtime/hunt/guard-config-boundary/GCB-02-load-tools-argument-mismatch.ts
 * Exit 1 = the guard rejects the real DSH argv and accepts the wrong field.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { evaluateGuardDecision, generateGuardPolicyJson } from '../../../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

function dshRoot(): string {
  const which = spawnSync('which', ['dsh'], { encoding: 'utf8' })
  if (which.status !== 0) throw new Error('dsh not on PATH')
  return dirname(dirname(realpathSync(which.stdout.trim())))
}

const root = dshRoot()
const src = readFileSync(join(root, 'node_modules', '@deepseek-ai', 'dsh-mcp-client', 'src', 'tool-loading.ts'), 'utf8')
const compiled = readFileSync(join(root, 'node_modules', '@deepseek-ai', 'dsh-mcp-client', 'lib', 'index.js'), 'utf8')
const dshUsesTools = /parameters:\s*\{\s*tools:/.test(src) && /parameters:\s*\{\s*tools:/.test(compiled) && /this\.load\(args\.tools/.test(src)
console.log('DSH source declares load_tools required params.tools:', dshUsesTools)
console.log('DSH source has args.tools execution:', /this\.load\(args\.tools, exec\.agent\)/.test(compiled))

const allowedName = 'mcp__kingdee__erp_query_receivables'
const policy = { allowedMcpTools: [allowedName], allowedMcpResourceServers: [] }
const generatorOk = generateGuardPolicyJson(policy).ok
const realArg = { tools: ['erp_query_receivables'] }
const wrongArg = { names: ['erp_query_receivables'] }
const realDecision = evaluateGuardDecision('mcp__kingdee__load_tools', realArg, policy)
const wrongDecision = evaluateGuardDecision('mcp__kingdee__load_tools', wrongArg, policy)
console.log('generateGuardPolicyJson accepts the read-only tool:', generatorOk)
console.log('real DSH-shaped call {tools:[...]} decision:', JSON.stringify(realDecision))
console.log('non-DSH field {names:[...]} decision:', JSON.stringify(wrongDecision))

if (dshUsesTools && generatorOk && typeof realDecision === 'string' && wrongDecision === null) {
  console.error('REPRO GCB-02: guard uses arguments.names, DSH 0.3.0-rc.4 requires arguments.tools; every real load_tools call is denied and the wrong field passes')
  process.exitCode = 1
} else {
  console.log('NOT REPRODUCED under this environment')
}
