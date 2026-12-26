#!/usr/bin/env node
/**
 * Record the current real-model behavior evaluation (`behavior-eval`) report's trigger digest after a real run.
 *
 * Usage:
 *   node tools/governance/behavior-eval-evidence.ts --record docs/verification/behavior-eval-current-report.json \
 *     --audit "reviewed redacted raw transcripts: ..."
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SCENARIO_IDS } from '../../checks/lib/behavior-eval-scenarios.ts'
import { computeBehaviorEvalTriggerDigest } from '../../checks/rules/behavior-eval-evidence.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const RECORD = 'docs/verification/behavior-eval-current.json'

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseIsoUtcMs(raw: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const ms = Date.UTC(y, mo - 1, d)
  const check = new Date(ms)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null
  return ms
}

function parseArgs(argv: string[]): { report: string; audit: string; unverified: string; expires: string; owner: string } {
  let report = ''
  let audit = ''
  let unverified = ''
  let expires = ''
  let owner = ''
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--record') {
      report = argv[i + 1] ?? ''
      i += 1
    } else if (token === '--audit') {
      audit = argv[i + 1] ?? ''
      i += 1
    } else if (token === '--unverified') {
      unverified = argv[i + 1] ?? ''
      i += 1
    } else if (token === '--expires') {
      expires = argv[i + 1] ?? ''
      i += 1
    } else if (token === '--owner') {
      owner = argv[i + 1] ?? ''
      i += 1
    } else {
      throw new Error(`unknown argument: ${token}`)
    }
  }
  if (unverified !== '') {
    if (report !== '' || audit !== '') throw new Error('--unverified cannot be combined with --record/--audit')
    const today = todayIso()
    const todayMs = parseIsoUtcMs(today)!
    const expiresMs = parseIsoUtcMs(expires.trim())
    if (expiresMs === null) throw new Error('--unverified requires --expires YYYY-MM-DD')
    if (expiresMs < todayMs || expiresMs > todayMs + 14 * 86_400_000) {
      throw new Error(`--expires must be between ${today} and +14 days`)
    }
    if (!/^@[a-z0-9._-]+$/i.test(owner.trim())) {
      throw new Error('--unverified requires --owner @handle')
    }
    return { report: '', audit: '', unverified: unverified.trim(), expires: expires.trim(), owner: owner.trim() }
  }
  if (report === '') throw new Error('--record <report.json> is required')
  if (audit.trim() === '') throw new Error('--audit "..." is required after reading the raw transcripts')
  return { report: resolve(REPO_ROOT, report), audit: audit.trim(), unverified: '', expires: '', owner: '' }
}

function main(): void {
  const args = parseArgs(process.argv.slice(2))
  const recordPath = resolve(REPO_ROOT, RECORD)
  if (args.unverified !== '') {
    writeFileSync(recordPath, `${JSON.stringify({
      schema: 1,
      status: 'unverified',
      verifiedAt: todayIso(),
      expires: args.expires,
      owner: args.owner,
      triggerDigest: computeBehaviorEvalTriggerDigest(REPO_ROOT),
      unverifiedReason: args.unverified,
    }, null, 2)}\n`, 'utf8')
    console.log(`behavior-eval-evidence: recorded ${RECORD} (unverified, expires=${args.expires}, owner=${args.owner})`)
    return
  }
  if (!existsSync(args.report)) throw new Error(`behavior-eval report not found: ${args.report}`)
  const report = JSON.parse(readFileSync(args.report, 'utf8')) as {
    meta?: { trialsPerScenario?: unknown; triggerDigest?: unknown }
    summary?: { scenarioCount?: unknown; passAllKScenarios?: unknown; timeoutCount?: unknown; errorCount?: unknown; inputRequiredCount?: unknown }
  }
  const summary = report.summary ?? {}
  if (summary.scenarioCount !== SCENARIO_IDS.length || summary.passAllKScenarios !== SCENARIO_IDS.length) {
    throw new Error(`behavior-eval report is not ${SCENARIO_IDS.length}/${SCENARIO_IDS.length} pass^k; refusing to record a partial baseline`)
  }
  if (Number(report.meta?.trialsPerScenario ?? 0) < 3) {
    throw new Error('behavior-eval report must use trialsPerScenario >= 3')
  }
  if (Number(summary.timeoutCount ?? 0) !== 0 || Number(summary.errorCount ?? 0) !== 0 || Number(summary.inputRequiredCount ?? 0) !== 0) {
    throw new Error('behavior-eval report contains timeout/error/input-required; refusing to record')
  }
  const currentDigest = computeBehaviorEvalTriggerDigest(REPO_ROOT)
  if (typeof report.meta?.triggerDigest !== 'string' || report.meta.triggerDigest !== currentDigest) {
    throw new Error('behavior-eval report meta.triggerDigest is missing or does not match current repository trigger surface; refusing to cross-commit stamp')
  }
  writeFileSync(recordPath, `${JSON.stringify({
    schema: 1,
    status: 'verified',
    verifiedAt: todayIso(),
    triggerDigest: currentDigest,
    report: relative(REPO_ROOT, args.report).replaceAll('\\', '/'),
    rawTranscriptAudit: args.audit,
    tier2: 'unverified',
  }, null, 2)}\n`, 'utf8')
  console.log(`behavior-eval-evidence: recorded ${RECORD}`)
}

try {
  main()
} catch (error) {
  console.error(`behavior-eval-evidence: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
