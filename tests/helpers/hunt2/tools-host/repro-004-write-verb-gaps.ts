/**
 * Repro: 写动作动词分类器仍漏掉常见可变工具名（mark_deal_won / complete_task /
 * enable_user / disable_user / accept_offer / renew_contract / confirm_order / claim_lead）。
 *
 * ARCHITECTURE.md:175 承诺「单调默认拒绝写工具、写动作动词（含 +20 副作用动词、add、
 * 前缀与紧凑无分隔形式）」。这些名字 isWriteVerbToolName=false，
 * generateGuardPolicyJson 返回 ok=true，admin 白名单后可 evaluateGuardDecision=null（放行）。
 * 这是 BUG-068/114 同类的新动词残留（修复时仍未补 mark/complete/enable/disable/accept/renew/confirm/claim）。
 *
 * Run: node runtime/hunt2/tools-host/repro-004-write-verb-gaps.ts
 * exit 1 = bug 存在（基线 HEAD 5fef2c2）。
 */
import assert from 'node:assert/strict'
import {
  evaluateGuardDecision,
  generateGuardPolicyJson,
  isWriteVerbToolName,
  normalizeGuardPolicy,
} from '../../../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

const VECTORS = [
  'mcp__crm__mark_deal_won',
  'mcp__crm__complete_task',
  'mcp__crm__enable_user',
  'mcp__crm__disable_user',
  'mcp__crm__accept_offer',
  'mcp__crm__renew_contract',
  'mcp__crm__confirm_order',
  'mcp__crm__claim_lead',
] as const

const missed: string[] = []
for (const name of VECTORS) {
  const tool = name.slice('mcp__crm__'.length)
  if (isWriteVerbToolName(tool)) continue
  const policy = { allowedMcpTools: [name] }
  const generated = generateGuardPolicyJson(policy as any)
  const decision = evaluateGuardDecision(name, {}, normalizeGuardPolicy(policy))
  if (generated.ok && decision === null) missed.push(`${name} (generator ok, evaluate allow)`)
}

assert.deepEqual(
  missed,
  [],
  `写动作动词仍被漏判、可写入白名单并获放行：\n  ${missed.join('\n  ')}`,
)
console.log('ok: write-verb classifier blocks all mutation vectors')
