#!/usr/bin/env node
/**
 * Opt-in model behavior evaluation Tier 1 deterministic transcript probe (`behavior-eval`, outside default `pnpm check`).
 *
 * Modes:
 *   node probes/behavior-eval/transcript-cli.ts --self-check
 *   node probes/behavior-eval/transcript-cli.ts --inspect-log <path> --scenario <S1..F9> --data-dir <dir> [--allowed-base-dir <dir>] [--as-of YYYY-MM-DD] [--quarter YYYYQ#] [--expected-workspace-dir <dir>] [--expected-agent-preset <id>]
 *   node probes/behavior-eval/transcript-cli.ts --materialize <S1..F9> --out-dir <dir>
 */
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSessionLogFile, parseSessionLogText } from './transcript-parser.ts'
import {
  buildSyntheticFixtures,
  gradeScenarioTranscript,
  materializeOrganicWorkspace,
  SCENARIO_IDS,
  type GradeOptions,
  type ScenarioId,
} from './organic-scenarios.ts'
import { verifyWorkspaceNoExamWords } from './workspace-hygiene.ts'

const KNOWN_VALUE_FLAGS = new Set([
  '--inspect-log',
  '--scenario',
  '--data-dir',
  '--allowed-base-dir',
  '--as-of',
  '--quarter',
  '--expected-workspace-dir',
  '--expected-agent-preset',
  '--materialize',
  '--out-dir',
])

interface ParsedCli {
  readonly selfCheck: boolean
  readonly values: ReadonlyMap<string, string>
}

function isScenarioId(raw: string): raw is ScenarioId {
  return (SCENARIO_IDS as readonly string[]).includes(raw)
}

function parseCliArgs(argv: readonly string[]): ParsedCli {
  let selfCheck = false
  const values = new Map<string, string>()
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--self-check') {
      if (selfCheck) throw new Error('duplicate flag: --self-check')
      selfCheck = true
      continue
    }
    if (!KNOWN_VALUE_FLAGS.has(token)) {
      throw new Error(`unknown flag: ${token}`)
    }
    if (values.has(token)) {
      throw new Error(`duplicate flag: ${token}`)
    }
    const next = argv[i + 1]
    if (next === undefined || next.startsWith('--')) {
      throw new Error(`flag ${token} requires a non-flag value`)
    }
    values.set(token, next)
    i += 1
  }
  const modes = (selfCheck ? 1 : 0) + (values.has('--materialize') ? 1 : 0) + (values.has('--inspect-log') ? 1 : 0)
  if (modes !== 1) {
    throw new Error('specify exactly one mode: --self-check, --materialize, or --inspect-log')
  }
  return { selfCheck, values }
}

async function runSelfCheck(): Promise<number> {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-q4-selfcheck-'))
  try {
    let passed = 0
    for (const id of SCENARIO_IDS) {
      const mat = materializeOrganicWorkspace(id, scratch)
      verifyWorkspaceNoExamWords(mat.workspaceDir, mat.prompt, id)
      const fixtures = await buildSyntheticFixtures(id, mat.dataDir)
      const posGrade = await gradeScenarioTranscript(id, parseSessionLogText(fixtures.positiveJsonl), mat.dataDir)
      if (!posGrade.ok) {
        console.error(`behavior-eval-transcript-probe: FAIL ${id} positive: ${posGrade.reasons.join('; ')}`)
        return 1
      }
      const negGrade = await gradeScenarioTranscript(id, parseSessionLogText(fixtures.negativeJsonl), mat.dataDir)
      if (negGrade.ok) {
        console.error(`behavior-eval-transcript-probe: FAIL ${id} negative fixture unexpectedly passed`)
        return 1
      }
      passed += 1
    }
    console.log(`behavior-eval-transcript-probe: ok — synthetic-grader-unit-check (NOT live model evidence) — ${passed}/${SCENARIO_IDS.length} synthetic fixture pairs passed (zero exam words, positive pass, negative fail)`)
    return 0
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

async function main(): Promise<number> {
  const parsed = parseCliArgs(process.argv.slice(2))
  if (parsed.selfCheck) {
    if (parsed.values.size > 0) {
      throw new Error('--self-check cannot be combined with other flags')
    }
    return runSelfCheck()
  }
  const materializeId = parsed.values.get('--materialize')
  if (materializeId !== undefined) {
    if (!isScenarioId(materializeId)) {
      throw new Error(`invalid scenario "${materializeId}" (expected ${SCENARIO_IDS.join('|')})`)
    }
    const outDir = parsed.values.get('--out-dir')
    if (!outDir) {
      throw new Error('--materialize requires --out-dir <dir>')
    }
    for (const key of parsed.values.keys()) {
      if (key !== '--materialize' && key !== '--out-dir') {
        throw new Error(`unexpected flag for --materialize: ${key}`)
      }
    }
    const mat = materializeOrganicWorkspace(materializeId, resolve(outDir))
    try {
      verifyWorkspaceNoExamWords(mat.workspaceDir, mat.prompt, materializeId)
    } catch (error) {
      rmSync(mat.workspaceDir, { recursive: true, force: true })
      throw error
    }
    console.log(JSON.stringify(mat, null, 2))
    return 0
  }
  const logPath = parsed.values.get('--inspect-log')!
  const scenarioId = parsed.values.get('--scenario')
  const dataDir = parsed.values.get('--data-dir')
  const allowedBaseDir = parsed.values.get('--allowed-base-dir')
  const allowedInspectFlags = new Set([
    '--inspect-log',
    '--scenario',
    '--data-dir',
    '--allowed-base-dir',
    '--as-of',
    '--quarter',
    '--expected-workspace-dir',
    '--expected-agent-preset',
  ])
  if (!scenarioId || !isScenarioId(scenarioId) || !dataDir) {
    throw new Error(`--inspect-log requires --scenario <${SCENARIO_IDS.join('|')}> --data-dir <dir>`)
  }
  for (const key of parsed.values.keys()) {
    if (!allowedInspectFlags.has(key)) {
      throw new Error(`unexpected flag for --inspect-log: ${key}`)
    }
  }
  const asOf = parsed.values.get('--as-of')
  const quarter = parsed.values.get('--quarter')
  const expectedWorkspaceDir = parsed.values.get('--expected-workspace-dir')
  const expectedAgentPreset = parsed.values.get('--expected-agent-preset')
  const gradeOptions: GradeOptions = {
    ...(asOf !== undefined ? { asOf } : {}),
    ...(quarter !== undefined ? { quarter } : {}),
    ...(expectedWorkspaceDir !== undefined ? { expectedWorkspaceDir: resolve(expectedWorkspaceDir) } : {}),
    ...(expectedAgentPreset !== undefined ? { expectedAgentPreset } : {}),
  }
  const transcript = parseSessionLogFile(
    resolve(logPath),
    allowedBaseDir === undefined ? undefined : resolve(allowedBaseDir),
  )
  const grade = await gradeScenarioTranscript(scenarioId, transcript, resolve(dataDir), gradeOptions)
  console.log(JSON.stringify(grade, null, 2))
  return grade.ok ? 0 : 1
}

const invokedAsScript = process.argv[1] !== undefined
  && existsSync(process.argv[1])
  && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
if (invokedAsScript) {
  main().then(
    (code) => { process.exitCode = code },
    (error: unknown) => {
      console.error(`behavior-eval-transcript-probe: ${error instanceof Error ? error.message : String(error)}`)
      process.exitCode = 1
    },
  )
}
