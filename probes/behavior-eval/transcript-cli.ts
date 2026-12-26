#!/usr/bin/env node
/**
 * Opt-in model behavior evaluation Tier 1 deterministic transcript probe (`behavior-eval`, outside default `pnpm check`).
 *
 * Modes:
 *   node probes/behavior-eval/transcript-cli.ts --self-check
 *   node probes/behavior-eval/transcript-cli.ts --inspect-log <path> --scenario <S1..N2> --data-dir <dir> [--allowed-base-dir <dir>]
 *   node probes/behavior-eval/transcript-cli.ts --materialize <S1..N2> --out-dir <dir>
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, relative, resolve } from 'node:path'
import { parseSessionLogFile, parseSessionLogText } from './transcript-parser.ts'
import {
  assertNoExamWords,
  buildSyntheticFixtures,
  gradeScenarioTranscript,
  materializeOrganicWorkspace,
  SCENARIO_IDS,
  type ScenarioId,
} from './organic-scenarios.ts'

const BINARY_EXTS = new Set(['.xlsx', '.xls', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.zip', '.zstd'])
const KNOWN_VALUE_FLAGS = new Set(['--inspect-log', '--scenario', '--data-dir', '--allowed-base-dir', '--materialize', '--out-dir'])

interface ParsedCli {
  readonly selfCheck: boolean
  readonly values: ReadonlyMap<string, string>
}

function isScenarioId(raw: string): raw is ScenarioId {
  return (SCENARIO_IDS as readonly string[]).includes(raw)
}

function collectFilesStrict(root: string): string[] {
  const out: string[] = []
  const stack = [root]
  while (stack.length > 0) {
    const dir = stack.pop()!
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isSymbolicLink()) {
        throw new Error(`symlink forbidden inside organic workspace: ${relative(root, full)}`)
      }
      if (entry.isDirectory()) stack.push(full)
      else if (entry.isFile()) out.push(full)
      else throw new Error(`unsupported non-regular entry in organic workspace: ${relative(root, full)}`)
    }
  }
  return out
}

function verifyWorkspaceNoExamWords(workspaceDir: string, prompt: string, labelPrefix: string): void {
  assertNoExamWords(prompt, `prompt:${labelPrefix}`)
  assertNoExamWords(workspaceDir, `workspaceDir:${labelPrefix}`)
  for (const file of collectFilesStrict(workspaceDir)) {
    const rel = relative(workspaceDir, file)
    assertNoExamWords(rel, `path:${labelPrefix}:${rel}`)
    if (!BINARY_EXTS.has(extname(file).toLowerCase())) {
      assertNoExamWords(readFileSync(file, 'utf8'), `content:${labelPrefix}:${rel}`)
    }
  }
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
    console.log(`behavior-eval-transcript-probe: ok — ${passed}/${SCENARIO_IDS.length} organic scenarios verified (zero exam words, positive pass, negative fail)`)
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
  if (!scenarioId || !isScenarioId(scenarioId) || !dataDir) {
    throw new Error(`--inspect-log requires --scenario <${SCENARIO_IDS.join('|')}> --data-dir <dir>`)
  }
  for (const key of parsed.values.keys()) {
    if (key !== '--inspect-log' && key !== '--scenario' && key !== '--data-dir' && key !== '--allowed-base-dir') {
      throw new Error(`unexpected flag for --inspect-log: ${key}`)
    }
  }
  const transcript = parseSessionLogFile(
    resolve(logPath),
    allowedBaseDir === undefined ? undefined : resolve(allowedBaseDir),
  )
  const grade = await gradeScenarioTranscript(scenarioId, transcript, resolve(dataDir))
  console.log(JSON.stringify(grade, null, 2))
  return grade.ok ? 0 : 1
}

main().then(
  (code) => { process.exitCode = code },
  (error: unknown) => {
    console.error(`behavior-eval-transcript-probe: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  },
)
