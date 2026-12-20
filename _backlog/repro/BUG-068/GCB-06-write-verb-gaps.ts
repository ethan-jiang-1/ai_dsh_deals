/**
 * GCB-06: the monotonic write-verb denylist misses ordinary destructive MCP
 * verbs (`move_file`, `rename_file`, `copy_file`, `upload_file`, `append_file`,
 * `save_file`) and unseparated forms (`deletefile`, `delete2`). Both the policy
 * generator and the execution guard accept them when they are listed, so the
 * "deny write verbs even if misconfigured into the allowlist" promise does not
 * hold for these standard write actions.
 *
 * Run from repo root: node runtime/hunt/guard-config-boundary/GCB-06-write-verb-gaps.ts
 * Exit 1 = a write action passes both policy validation and the guard when allowlisted.
 */
import {
  evaluateGuardDecision, generateGuardPolicyJson, isWriteVerbToolName,
} from '../../../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

const candidates = [
  'mcp__fs__move_file',
  'mcp__fs__rename_file',
  'mcp__fs__copy_file',
  'mcp__fs__upload_file',
  'mcp__fs__append_file',
  'mcp__fs__save_file',
  'mcp__fs__deletefile',
  'mcp__fs__delete2',
]
const bypassed: string[] = []
for (const name of candidates) {
  const policy = { allowedMcpTools: [name] }
  const generated = generateGuardPolicyJson(policy)
  const decision = evaluateGuardDecision(name, {}, policy)
  console.log(`${name}: isWriteVerb=${isWriteVerbToolName(name)} generatorOk=${generated.ok} guardDecision=${decision === null ? 'ALLOW' : 'DENY'}`)
  if (generated.ok && decision === null) bypassed.push(name)
}
if (bypassed.length > 0) {
  console.error('REPRO GCB-06: write-action MCP tools accepted by both policy generator and guard:', bypassed.join(', '))
  process.exitCode = 1
} else {
  console.log('NOT REPRODUCED under this environment')
}
