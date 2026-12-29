#!/usr/bin/env node
/**
 * Lightweight single-role `SubagentRunnerPort` evaluation CLI.
 *
 * Exercises one workflow role step (entry gate, role markdown hygiene, tool &
 * evidence-scope isolation, and exit output schema) directly via
 * `SubagentRunnerPort` without starting the 27-scenario boss session suite.
 *
 * Modes:
 *   node probes/behavior-eval/single-role-cli.ts --self-check
 *   node probes/behavior-eval/single-role-cli.ts --workflow <wf-id> --role <role-id> [--data-dir <dir>] [--quote-id <id> | --deal-json <file>] --fixture-output <file>
 *   node probes/behavior-eval/single-role-cli.ts --workflow <wf-id> --role <role-id> [--data-dir <dir>] [--quote-id <id> | --deal-json <file>] --live --provider <id> --model <id> [--api-key-env <ENV>]
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadArchetypeBlueprints } from '../../packages/dsh-deals-butler/src/engine/policy/loader.ts'
import { runQuotes } from '../../packages/dsh-deals-butler/src/engine/quote.ts'
import {
  ChildRolePolicyStore,
  createInMemorySubagentRunnerPort,
  isEvidencePathAllowedByScopes,
  mintSubagentName,
} from '../../packages/dsh-deals-butler/src/engine/workflow/runner.ts'
import { validateDshSubsetValue } from '../../packages/dsh-deals-butler/src/engine/workflow/schema.ts'
import { SUBAGENT_FORBIDDEN_TOOLS } from '../../packages/dsh-deals-butler/src/engine/workflow/waves.ts'
import { assertNoExamWords } from './exam-words.ts'
import { resolveApiKeyEnvName } from './live-runner-core.ts'

const FORBIDDEN_SET: ReadonlySet<string> = new Set(SUBAGENT_FORBIDDEN_TOOLS)
const DEFAULT_DATA_DIR = 'deals-workspace/生意管家'

export interface SingleRoleEvalOptions {
  readonly workflowId: string
  readonly roleId: string
  readonly dataDir: string
  readonly asOf?: string
  readonly quoteId?: string
  readonly dealInput?: unknown
  readonly fixtureOutput?: unknown
}

export interface SingleRoleEvalResult {
  readonly ok: boolean
  readonly mode: 'fixture' | 'unverified'
  readonly workflowId: string
  readonly roleId: string
  readonly stepId: string
  readonly evidenceScopeIsolated: boolean
  readonly allowedTools: readonly string[]
  readonly allowedEvidenceScopes: readonly string[]
  readonly reasons: readonly string[]
}

export async function runSingleRoleEval(options: SingleRoleEvalOptions): Promise<SingleRoleEvalResult> {
  const dataDir = resolve(options.dataDir)
  const asOf = options.asOf ?? '2026-12-18'
  const loaded = await loadArchetypeBlueprints(dataDir)
  const wf = loaded.workflows.find((item) => item.id === options.workflowId)
  if (!wf || !wf.v2) {
    throw new Error(`workflow "${options.workflowId}" not found or not a v2 multi-role workflow`)
  }
  const step = wf.v2.steps.find((s) => s.roleId === options.roleId)
  if (!step) {
    throw new Error(`role "${options.roleId}" not found in workflow "${options.workflowId}"`)
  }
  const roleMd = wf.roleMarkdownById?.[options.roleId] ?? ''
  if (roleMd.trim() === '') {
    throw new Error(`missing role markdown for "${options.roleId}" in workflow "${options.workflowId}"`)
  }
  assertNoExamWords(roleMd, `${options.workflowId}:${options.roleId}`)

  let dealInput: unknown = options.dealInput
  if (options.quoteId !== undefined) {
    if (!wf.applicableArchetypes.includes('fixed-delivery')) {
      throw new Error(`quoteId is only valid for fixed-delivery workflows; "${options.workflowId}" applies to ${wf.applicableArchetypes.join(', ')}`)
    }
    const qView = await runQuotes(dataDir, { asOf, quoteId: options.quoteId })
    const quote = qView.quotes.find((q) => q.quoteId === options.quoteId)
    if (!quote) throw new Error(`quote "${options.quoteId}" not found under ${options.dataDir}`)
    dealInput = {
      dealId: quote.quoteId,
      title: quote.project || quote.quoteId,
      customer: quote.customer || '',
      archetypeId: 'fixed-delivery',
      fixedDelivery: { quoteInput: quote.inputs },
      unknowns: quote.unknowns,
      evidence: quote.evidence,
    }
  }

  const allowedTools = [...(step.allowedTools ?? ['read', 'glob', 'grep', 'structured_output'])]
  const forbiddenLeaks = allowedTools.filter((name) => FORBIDDEN_SET.has(name))
  const reasons: string[] = []
  if (forbiddenLeaks.length > 0) {
    reasons.push(`forbidden tools configured on role: ${forbiddenLeaks.join(', ')}`)
  }

  const allowedEvidenceScopes = [...(step.allowedEvidenceScopes ?? ['原始资料/'])]
  const escapesOutside = isEvidencePathAllowedByScopes(resolve(dataDir, '..', 'outside.md'), dataDir, allowedEvidenceScopes)
  const evidenceScopeIsolated = !escapesOutside
  if (!evidenceScopeIsolated) {
    reasons.push('allowedEvidenceScopes failed to confine path outside dataDir')
  }

  const policyStore = new ChildRolePolicyStore()
  const childId = `single-role-${options.roleId}`
  policyStore.set(childId, {
    roleId: options.roleId,
    allowedTools,
    allowedEvidenceScopes,
    dataDir,
  })

  const runnerPort = createInMemorySubagentRunnerPort(async () => ({
    structured: options.fixtureOutput,
    stopReason: 'completed',
  }))
  const handle = await runnerPort.start({
    stepId: step.stepId,
    roleId: options.roleId,
    label: `${wf.title} / ${options.roleId}`,
    name: mintSubagentName(options.roleId, 0, 1),
    childId,
    promptText: `${roleMd}\n\n${JSON.stringify(dealInput ?? {})}`,
    ...(step.outputSchema ? { outputSchema: step.outputSchema } : {}),
    allowedTools,
    allowedEvidenceScopes,
    retryDiffs: [],
    signal: new AbortController().signal,
  })
  const outcome = await handle.result
  await handle.dispose()

  if (step.outputSchema) {
    const schemaErrors = validateDshSubsetValue(
      step.outputSchema as Readonly<Record<string, unknown>>,
      outcome.structured,
      `${options.roleId}.output`,
    )
    reasons.push(...schemaErrors)
  }

  return {
    ok: reasons.length === 0,
    mode: 'fixture',
    workflowId: wf.id,
    roleId: options.roleId,
    stepId: step.stepId,
    evidenceScopeIsolated,
    allowedTools,
    allowedEvidenceScopes,
    reasons,
  }
}

function parseSingleRoleArgs(argv: readonly string[]): { readonly selfCheck: boolean; readonly live: boolean; readonly values: ReadonlyMap<string, string> } {
  const known = new Set(['--workflow', '--role', '--data-dir', '--as-of', '--quote-id', '--deal-json', '--fixture-output', '--provider', '--model', '--api-key-env'])
  let selfCheck = false
  let live = false
  const values = new Map<string, string>()
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i]!
    if (tok === '--self-check') { selfCheck = true; continue }
    if (tok === '--live') { live = true; continue }
    if (!known.has(tok)) throw new Error(`unknown flag: ${tok}`)
    const next = argv[i + 1]
    if (next === undefined || next.startsWith('--')) throw new Error(`flag ${tok} requires a value`)
    values.set(tok, next)
    i += 1
  }
  return { selfCheck, live, values }
}

function shellQuotePosix(arg: string): string {
  return `'${arg.replaceAll("'", "'\\''")}'`
}

function assertCleanModelToken(raw: string, label: string): string {
  const trimmed = raw.trim()
  if (trimmed === '' || /[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new Error(`invalid ${label}: must be non-empty without whitespace or control characters`)
  }
  return trimmed
}

async function main(): Promise<number> {
  const parsed = parseSingleRoleArgs(process.argv.slice(2))
  if (parsed.selfCheck) {
    const res = await runSingleRoleEval({
      workflowId: 'wf-fixed-delivery-sow-audit',
      roleId: 'sow-scope-auditor',
      dataDir: DEFAULT_DATA_DIR,
      quoteId: 'BJ-2026-1201',
      fixtureOutput: {
        scopeLockEvidenceFound: false,
        freeCustomDevExcluded: false,
        evidenceRefs: [],
        missingDocs: ['签章范围附件'],
      },
    })
    if (!res.ok) {
      console.error(`single-role-cli: FAIL ${res.reasons.join('; ')}`)
      return 1
    }
    console.log(`single-role-cli: ok — synthetic-single-role-check (NOT live model evidence) — ${res.workflowId}:${res.roleId}`)
    return 0
  }

  const workflowId = parsed.values.get('--workflow')
  const roleId = parsed.values.get('--role')
  if (!workflowId || !roleId) {
    throw new Error('--workflow and --role are required')
  }
  const dataDir = parsed.values.get('--data-dir') ?? DEFAULT_DATA_DIR
  const quoteId = parsed.values.get('--quote-id')
  const dealJsonPath = parsed.values.get('--deal-json')
  if (quoteId && dealJsonPath) throw new Error('--quote-id and --deal-json are mutually exclusive')

  if (parsed.live) {
    const provider = assertCleanModelToken(parsed.values.get('--provider') ?? '', '--provider')
    const model = assertCleanModelToken(parsed.values.get('--model') ?? '', '--model')
    const apiKeyEnv = resolveApiKeyEnvName(provider, parsed.values.get('--api-key-env') ?? null)
    const hasKey = typeof process.env[apiKeyEnv] === 'string' && process.env[apiKeyEnv]!.trim() !== ''
    const runnableCommand = `node probes/behavior-eval/live-runner.ts --scenarios S9 --trials 1 --tier smoke --provider ${shellQuotePosix(provider)} --model ${shellQuotePosix(model)} --api-key-env ${shellQuotePosix(apiKeyEnv)}`
    if (!hasKey) {
      console.log(JSON.stringify({
        status: 'unverified',
        reason: `blocked: env var ${apiKeyEnv} is unset (zero read/write to ~/.dsh)`,
        workflowId,
        roleId,
        provider,
        model,
        apiKeyEnv,
        runnableCommand,
      }, null, 2))
      return 2
    }
    console.log(JSON.stringify({
      status: 'unverified',
      reason: `env var ${apiKeyEnv} is set; standalone single-role live DSH session execution is routed through live-runner.ts`,
      workflowId,
      roleId,
      provider,
      model,
      apiKeyEnv,
      runnableCommand,
    }, null, 2))
    return 2
  }

  const fixturePath = parsed.values.get('--fixture-output')
  if (!fixturePath) throw new Error('specify --fixture-output <file>, --live, or --self-check')
  const out = await runSingleRoleEval({
    workflowId,
    roleId,
    dataDir,
    asOf: parsed.values.get('--as-of'),
    quoteId,
    dealInput: dealJsonPath ? JSON.parse(readFileSync(resolve(dealJsonPath), 'utf8')) : undefined,
    fixtureOutput: JSON.parse(readFileSync(resolve(fixturePath), 'utf8')),
  })
  console.log(JSON.stringify(out, null, 2))
  return out.ok ? 0 : 1
}

const invokedAsScript = process.argv[1] !== undefined
  && existsSync(process.argv[1])
  && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
if (invokedAsScript) {
  main().then(
    (code) => { process.exitCode = code },
    (error: unknown) => {
      console.error(`single-role-cli: ${error instanceof Error ? error.message : String(error)}`)
      process.exitCode = 1
    },
  )
}
