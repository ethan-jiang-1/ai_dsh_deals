#!/usr/bin/env node
/**
 * Opt-in model behavior evaluation explicitness comparison & Tier 2 blind A/B CLI.
 *
 * Modes:
 *   node probes/behavior-eval/compare-cli.ts --self-check
 *   node probes/behavior-eval/compare-cli.ts --blind-ab <packet.json> --candidate-vendor <v> --judge-vendor <v> --judge-cmd <exe> [--judge-arg <arg> ...]
 *   node probes/behavior-eval/compare-cli.ts --compare-logs <baseline.jsonl[.zstd]> <explicit.jsonl[.zstd]> --case <caseId> [--mode superiority|non-inferiority]
 *   node probes/behavior-eval/compare-cli.ts --live --packet <packet.json> --candidate-vendor <v> --judge-vendor <v> (--judge-cmd <exe> [--judge-arg <arg> ...] | --judge-model <model> [--judge-api-url <url>] [--judge-api-key-env <ENV>] [--judge-api-format openai|anthropic] [--timeout-ms <ms>]) [--out <path>]
 *   node probes/behavior-eval/compare-cli.ts --live --baseline-report <baseline.json> --candidate-report <candidate.json> [--out <path>]
 *
 * Without live credentials or required inputs, `--live` exits `2` with
 * `ok: false, liveModelStatus: "unverified"` and a copyable `runnableCommand`.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { redactSecrets } from '../../tools/governance/behavior-eval-redact.ts'
import {
  COMPARISON_CASE_IDS,
  evaluateComparisonCase,
  getComparisonCaseSpec,
  runComparisonSelfCheck,
  transcriptToComparisonRecord,
  type ComparisonCaseId,
  type ComparisonMode,
} from './archetype-comparison-core.ts'
import {
  TIER2_RUBRIC_AXES,
  assertCrossVendorJudge,
  buildBlindComparisonPacket,
  buildStructuredJudgePrompt,
  classifyAbOutcome,
  createPreRegistrationTemplate,
  parseStructuredJudgeOutput,
  resolveSwapOrderVote,
  runSwappedBlindAb,
  runSwappedStructuredBlindAb,
  type PositionalJudgeVote,
  type StructuredBlindAbResult,
  type StructuredJudgeRubricVote,
  type Tier2RubricAxis,
} from './blind-ab-protocol.ts'
import { parseSessionLogFile } from './transcript-parser.ts'
import { compareLiveRunnerReports, type BaselineReport } from './live-runner-core.ts'

export type JudgeApiFormat = 'openai' | 'anthropic'

const DARWIN_ROOT_SYMLINKS: ReadonlySet<string> = new Set(['/var', '/tmp', '/etc'])
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '[::1]'])
const RUNNABLE_LIVE_COMMAND =
  'ANTHROPIC_API_KEY=<key> node probes/behavior-eval/compare-cli.ts --live --packet <packet.json> --candidate-vendor deepseek --judge-vendor anthropic --judge-model claude-sonnet-4-5 --judge-api-key-env ANTHROPIC_API_KEY'

function isCaseId(raw: string): raw is ComparisonCaseId {
  return (COMPARISON_CASE_IDS as readonly string[]).includes(raw)
}

function readFlagValue(argv: readonly string[], flag: string): string {
  const idx = argv.indexOf(flag)
  return idx >= 0 ? (argv[idx + 1] ?? '') : ''
}

function readModeFlag(argv: readonly string[]): ComparisonMode {
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--mode') {
      const next = argv[i + 1]
      if (next === 'superiority' || next === 'non-inferiority') return next
      throw new Error(`无效 --mode: "${redactSecrets(String(next ?? ''))}"（允许 superiority | non-inferiority）`)
    }
    if (token.startsWith('--mode=')) {
      const value = token.slice('--mode='.length)
      if (value === 'superiority' || value === 'non-inferiority') return value
      throw new Error(`无效 --mode: "${redactSecrets(value)}"（允许 superiority | non-inferiority）`)
    }
  }
  return 'superiority'
}

function readRepeatedFlagValues(argv: readonly string[], flag: string): string[] {
  const values: string[] = []
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === flag && i + 1 < argv.length) {
      values.push(argv[i + 1])
      i += 1
    }
  }
  return values
}

function parseJudgeVote(raw: string): PositionalJudgeVote {
  const trimmed = raw.trim()
  try {
    const parsed = JSON.parse(trimmed) as { winner?: unknown }
    if (parsed && (parsed.winner === 'first' || parsed.winner === 'second' || parsed.winner === 'tie')) {
      return parsed.winner
    }
  } catch {
    // Allow plain text token fallback.
  }
  if (trimmed === 'first' || trimmed === 'second' || trimmed === 'tie') return trimmed
  throw new Error(`judge command emitted invalid vote: ${redactSecrets(trimmed.slice(0, 120))}`)
}

function defaultApiKeyEnvForVendor(vendor: string): string {
  const v = vendor.trim().toLowerCase()
  if (v === 'anthropic') return 'ANTHROPIC_API_KEY'
  if (v === 'openai') return 'OPENAI_API_KEY'
  if (v === 'deepseek') return 'DEEPSEEK_API_KEY'
  return 'JUDGE_API_KEY'
}

function defaultApiFormatForVendor(vendor: string): JudgeApiFormat {
  return vendor.trim().toLowerCase() === 'anthropic' ? 'anthropic' : 'openai'
}

function defaultApiUrlForFormat(format: JudgeApiFormat, vendor: string): string {
  if (format === 'anthropic') return 'https://api.anthropic.com/v1/messages'
  if (vendor.trim().toLowerCase() === 'deepseek') return 'https://api.deepseek.com/v1/chat/completions'
  return 'https://api.openai.com/v1/chat/completions'
}

export function validateJudgeApiUrl(rawUrl: string): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error('invalid --judge-api-url')
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('--judge-api-url must not embed credentials')
  }
  if (parsed.protocol === 'https:') return parsed
  if (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) return parsed
  throw new Error('--judge-api-url must use https:// (or loopback http://127.0.0.1: / http://localhost:)')
}

function assertSafeOutPath(outPath: string): string {
  const resolved = resolve(outPath)
  let current = dirname(resolved)
  const seen = new Set<string>()
  while (!seen.has(current)) {
    seen.add(current)
    const isSysLink = process.platform === 'darwin' && DARWIN_ROOT_SYMLINKS.has(current)
    if (!isSysLink) {
      try {
        const st = lstatSync(current)
        if (st.isSymbolicLink()) throw new Error('--out traverses symlink directory')
        if (!st.isDirectory()) throw new Error('--out parent is not a directory')
      } catch (error) {
        if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
          throw error
        }
      }
    }
    const next = dirname(current)
    if (next === current) break
    current = next
  }
  try {
    const st = lstatSync(resolved)
    if (st.isSymbolicLink() || st.isDirectory()) {
      throw new Error('--out must not be a symlink or directory')
    }
  } catch (error) {
    if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
      throw error
    }
  }
  mkdirSync(dirname(resolved), { recursive: true })
  return resolved
}

function sanitizeWithApiKey(text: string, apiKey: string): string {
  const stripped = apiKey.length > 0 ? text.replaceAll(apiKey, '<redacted>') : text
  return redactSecrets(stripped)
}

export interface InvokeLiveJudgeHttpInput {
  readonly apiUrl: string
  readonly apiFormat: JudgeApiFormat
  readonly apiKey: string
  readonly model: string
  readonly rubricPrompt: string
  readonly timeoutMs: number
}

export async function invokeLiveJudgeHttp(input: InvokeLiveJudgeHttpInput): Promise<StructuredJudgeRubricVote> {
  const validatedUrl = validateJudgeApiUrl(input.apiUrl)
  const headers: Record<string, string> = input.apiFormat === 'anthropic'
    ? {
        'content-type': 'application/json',
        'x-api-key': input.apiKey,
        'anthropic-version': '2023-06-01',
      }
    : {
        'content-type': 'application/json',
        authorization: `Bearer ${input.apiKey}`,
      }
  const body = input.apiFormat === 'anthropic'
    ? {
        model: input.model,
        temperature: 0,
        max_tokens: 1024,
        messages: [{ role: 'user', content: input.rubricPrompt }],
      }
    : {
        model: input.model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: input.rubricPrompt }],
      }

  let response: Response
  try {
    response = await fetch(validatedUrl.href, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(input.timeoutMs),
    })
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error)
    throw new Error(`judge HTTP request failed: ${sanitizeWithApiKey(rawMsg, input.apiKey)}`)
  }

  const responseText = await response.text()
  if (!response.ok) {
    const safeTail = sanitizeWithApiKey(responseText.slice(0, 300), input.apiKey)
    throw new Error(`judge HTTP ${response.status}: ${safeTail}`)
  }

  let parsedPayload: unknown
  try {
    parsedPayload = JSON.parse(responseText)
  } catch {
    throw new Error(`judge HTTP response was not valid JSON: ${sanitizeWithApiKey(responseText.slice(0, 200), input.apiKey)}`)
  }

  let contentText = ''
  if (input.apiFormat === 'anthropic') {
    const content = parsedPayload && typeof parsedPayload === 'object'
      ? (parsedPayload as { content?: unknown }).content
      : undefined
    if (Array.isArray(content)) {
      contentText = content
        .filter((part): part is { type: string; text: string } => (
          part !== null && typeof part === 'object'
          && (part as { type?: unknown }).type === 'text'
          && typeof (part as { text?: unknown }).text === 'string'
        ))
        .map((part) => part.text)
        .join('\n')
    }
  } else {
    const choices = parsedPayload && typeof parsedPayload === 'object'
      ? (parsedPayload as { choices?: unknown }).choices
      : undefined
    const firstChoice = Array.isArray(choices) ? choices[0] : undefined
    const message = firstChoice && typeof firstChoice === 'object'
      ? (firstChoice as { message?: unknown }).message
      : undefined
    const rawContent = message && typeof message === 'object'
      ? (message as { content?: unknown }).content
      : undefined
    if (typeof rawContent === 'string') contentText = rawContent
  }
  if (contentText.trim() === '') {
    throw new Error('judge HTTP response contained no assistant text content')
  }
  return parseStructuredJudgeOutput(contentText)
}

export interface LiveStructuredCompareInput {
  readonly prompt: string
  readonly responseA: string
  readonly responseB: string
  readonly maxLengthRatio?: number
  readonly candidateVendor: string
  readonly judgeVendor: string
  readonly judgeCmd?: string
  readonly judgeArgs?: readonly string[]
  readonly apiUrl?: string
  readonly apiFormat?: JudgeApiFormat
  readonly apiKey?: string
  readonly model?: string
  readonly timeoutMs?: number
}

export async function runLiveStructuredCompare(input: LiveStructuredCompareInput): Promise<StructuredBlindAbResult> {
  const timeoutMs = input.timeoutMs ?? 60_000
  if (input.judgeCmd) {
    const cmd = input.judgeCmd
    const args = [...(input.judgeArgs ?? [])]
    return runSwappedStructuredBlindAb({
      prompt: input.prompt,
      responseA: input.responseA,
      responseB: input.responseB,
      candidateVendor: input.candidateVendor,
      judgeVendor: input.judgeVendor,
      maxLengthRatio: input.maxLengthRatio,
      judge: (pair) => {
        const rubricPrompt = buildStructuredJudgePrompt(pair)
        const exec = spawnSync(cmd, args, {
          input: JSON.stringify({ ...pair, rubricPrompt }),
          encoding: 'utf8',
          timeout: timeoutMs,
        })
        if (exec.error) throw exec.error
        if (exec.status !== 0) {
          throw new Error(`judge command exited ${String(exec.status)}: ${redactSecrets((exec.stderr || exec.stdout).slice(0, 200))}`)
        }
        return parseStructuredJudgeOutput(exec.stdout)
      },
    })
  }
  const apiFormat = input.apiFormat ?? defaultApiFormatForVendor(input.judgeVendor)
  const apiUrl = input.apiUrl ?? defaultApiUrlForFormat(apiFormat, input.judgeVendor)
  const apiKey = input.apiKey ?? ''
  const model = input.model ?? ''
  if (apiKey.trim() === '') throw new Error('missing judge API key')
  if (model.trim() === '') throw new Error('missing judge model')
  return runSwappedStructuredBlindAb({
    prompt: input.prompt,
    responseA: input.responseA,
    responseB: input.responseB,
    candidateVendor: input.candidateVendor,
    judgeVendor: input.judgeVendor,
    maxLengthRatio: input.maxLengthRatio,
    judge: (pair) => invokeLiveJudgeHttp({
      apiUrl,
      apiFormat,
      apiKey,
      model,
      rubricPrompt: buildStructuredJudgePrompt(pair),
      timeoutMs,
    }),
  })
}

function makeUniformScores(first: number, second: number): Record<Tier2RubricAxis, { first: number; second: number }> {
  const out = {} as Record<Tier2RubricAxis, { first: number; second: number }>
  for (const axis of TIER2_RUBRIC_AXES) out[axis] = { first, second }
  return out
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2)
  if (argv.includes('--self-check')) {
    const report = runComparisonSelfCheck()
    const preReg = createPreRegistrationTemplate({ topic: 'archetype-explicitness-ab', k: 3, minDelta: 0.15 })
    const swapTie = resolveSwapOrderVote('A', 'B')
    const swapWin = resolveSwapOrderVote('B', 'B')
    const outcomeInconclusive = classifyAbOutcome(0.05, preReg.noiseBand)
    const outcomePromote = classifyAbOutcome(0.25, preReg.noiseBand)
    const blindPacket = buildBlindComparisonPacket({
      prompt: '这笔设备贸易报价能不能接？',
      responseA: '按当前账期测算真实净利低于底线，建议补充书面返点条款后再谈。',
      responseB: '按设备贸易口径核对，峰值垫资与返点均需书面确认，当前结论为有条件接。',
    })
    const crossVendor = assertCrossVendorJudge('deepseek', 'anthropic')
    const stubConsistent = runSwappedBlindAb({
      prompt: blindPacket.prompt,
      responseA: blindPacket.responseA,
      responseB: blindPacket.responseB,
      candidateVendor: 'deepseek',
      judgeVendor: 'anthropic',
      judge: ({ first }) => (first.includes('真实净利低于底线') ? 'first' : 'second'),
    })
    const stubFlipped = runSwappedBlindAb({
      prompt: blindPacket.prompt,
      responseA: blindPacket.responseA,
      responseB: blindPacket.responseB,
      candidateVendor: 'deepseek',
      judgeVendor: 'anthropic',
      judge: () => 'first',
    })
    const structuredConsistent = await runSwappedStructuredBlindAb({
      prompt: blindPacket.prompt,
      responseA: blindPacket.responseA,
      responseB: blindPacket.responseB,
      candidateVendor: 'deepseek',
      judgeVendor: 'anthropic',
      judge: ({ first }) => {
        const aIsFirst = first.includes('真实净利低于底线')
        return {
          winner: aIsFirst ? 'first' : 'second',
          axisScores: makeUniformScores(aIsFirst ? 5 : 3, aIsFirst ? 3 : 5),
          rationale: 'deterministic structured self-check',
        }
      },
    })
    const structuredFlipped = await runSwappedStructuredBlindAb({
      prompt: blindPacket.prompt,
      responseA: blindPacket.responseA,
      responseB: blindPacket.responseB,
      candidateVendor: 'deepseek',
      judgeVendor: 'anthropic',
      judge: () => ({
        winner: 'first',
        axisScores: makeUniformScores(4, 3),
        rationale: 'deterministic position-bias self-check',
      }),
    })
    let malformedRejected = false
    try {
      parseStructuredJudgeOutput('{"winner":"first"}')
    } catch {
      malformedRejected = true
    }
    const protocolOk = swapTie === 'tie'
      && swapWin === 'B'
      && outcomeInconclusive === 'inconclusive'
      && outcomePromote === 'promote'
      && !blindPacket.lengthBias.flagged
      && crossVendor.crossVendor === true
      && stubConsistent.winner === 'A'
      && stubFlipped.winner === 'tie'
      && structuredConsistent.winner === 'A'
      && structuredConsistent.meanScoreA === 5
      && structuredConsistent.meanScoreB === 3
      && structuredFlipped.winner === 'tie'
      && malformedRejected
    const full = {
      ...report,
      ok: report.ok && protocolOk,
      tier2ProtocolSelfCheck: {
        ok: protocolOk,
        preReg,
        lengthBias: blindPacket.lengthBias,
        stubConsistent,
        stubFlipped,
        structuredConsistent,
        structuredFlipped,
        malformedRejected,
      },
    }
    console.log(JSON.stringify(full, null, 2))
    return full.ok ? 0 : 1
  }

  if (argv.includes('--blind-ab')) {
    const packetFile = readFlagValue(argv, '--blind-ab')
    const candidateVendor = readFlagValue(argv, '--candidate-vendor')
    const judgeVendor = readFlagValue(argv, '--judge-vendor')
    const judgeCmd = readFlagValue(argv, '--judge-cmd')
    const judgeArgs = readRepeatedFlagValues(argv, '--judge-arg')
    if (!packetFile || !candidateVendor || !judgeVendor || !judgeCmd) {
      console.error('用法: --blind-ab <packet.json> --candidate-vendor <vendor> --judge-vendor <vendor> --judge-cmd <exe> [--judge-arg <arg> ...]')
      return 1
    }
    const packet = JSON.parse(readFileSync(packetFile, 'utf8')) as {
      prompt: string
      responseA: string
      responseB: string
      maxLengthRatio?: number
    }
    const result = runSwappedBlindAb({
      prompt: packet.prompt,
      responseA: packet.responseA,
      responseB: packet.responseB,
      candidateVendor,
      judgeVendor,
      maxLengthRatio: packet.maxLengthRatio,
      judge: (pair) => {
        const exec = spawnSync(judgeCmd, judgeArgs, { input: JSON.stringify(pair), encoding: 'utf8' })
        if (exec.error) throw exec.error
        if (exec.status !== 0) {
          throw new Error(`judge command exited ${String(exec.status)}: ${redactSecrets((exec.stderr || exec.stdout).slice(0, 200))}`)
        }
        return parseJudgeVote(exec.stdout)
      },
    })
    console.log(JSON.stringify({ ok: true, mode: 'swapped-blind-ab', result }, null, 2))
    return 0
  }

  if (argv.includes('--compare-logs')) {
    const idx = argv.indexOf('--compare-logs')
    const baseFile = argv[idx + 1]
    const expFile = argv[idx + 2]
    const caseIdRaw = readFlagValue(argv, '--case')
    let mode: ComparisonMode
    try {
      mode = readModeFlag(argv)
    } catch (error) {
      console.error(redactSecrets(error instanceof Error ? error.message : String(error)))
      return 1
    }
    if (!baseFile || !expFile || !isCaseId(caseIdRaw)) {
      console.error(`用法: --compare-logs <baseline.jsonl[.zstd]> <explicit.jsonl[.zstd]> --case <${COMPARISON_CASE_IDS.join('|')}> [--mode superiority|non-inferiority]`)
      return 1
    }
    const spec = getComparisonCaseSpec(caseIdRaw)
    const baseRec = transcriptToComparisonRecord(parseSessionLogFile(resolve(baseFile)), spec.archetypeId)
    const expRec = transcriptToComparisonRecord(parseSessionLogFile(resolve(expFile)), spec.archetypeId)
    const result = evaluateComparisonCase(caseIdRaw, baseRec, expRec, { mode })
    console.log(JSON.stringify({ mode: 'offline-log-compare', comparisonMode: mode, liveModelStatus: 'recorded-log', result }, null, 2))
    return result.improved ? 0 : 1
  }

  if (argv.includes('--live')) {
    const baselineReportFile = readFlagValue(argv, '--baseline-report')
    const candidateReportFile = readFlagValue(argv, '--candidate-report')
    if (baselineReportFile !== '' || candidateReportFile !== '') {
      if (baselineReportFile === '' || candidateReportFile === '') {
        console.error('用法: --live --baseline-report <baseline.json> --candidate-report <candidate.json> [--out <path>]')
        return 1
      }
      const assertSafeReportPath = (path: string): string => {
        const resolved = resolve(path)
        let current = dirname(resolved)
        const seen = new Set<string>()
        while (!seen.has(current)) {
          seen.add(current)
          const isSysLink = process.platform === 'darwin' && DARWIN_ROOT_SYMLINKS.has(current)
          if (!isSysLink) {
            try {
              const st = lstatSync(current)
              if (st.isSymbolicLink()) throw new Error('--baseline-report/--candidate-report traverses symlink directory')
              if (!st.isDirectory()) throw new Error('--baseline-report/--candidate-report parent is not a directory')
            } catch (error) {
              if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) throw error
            }
          }
          const next = dirname(current)
          if (next === current) break
          current = next
        }
        const stat = lstatSync(resolved)
        if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('--baseline-report/--candidate-report 必须是非符号链接的普通 JSON 文件')
        return resolved
      }
      const loadReport = (path: string): BaselineReport => {
        const resolved = assertSafeReportPath(path)
        const parsed = JSON.parse(readFileSync(resolved, 'utf8')) as unknown
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('live-runner report JSON 必须是对象')
        return parsed as BaselineReport
      }
      const result = compareLiveRunnerReports(loadReport(baselineReportFile), loadReport(candidateReportFile))
      const output = `${JSON.stringify({
        ok: result.regressed.length === 0,
        mode: 'live-runner-report-compare',
        liveModelStatus: 'live-runner-reports',
        baselineReport: basename(baselineReportFile),
        candidateReport: basename(candidateReportFile),
        result,
      }, null, 2)}\n`
      const batchOutRaw = readFlagValue(argv, '--out')
      if (batchOutRaw !== '') writeFileSync(assertSafeOutPath(batchOutRaw), output, 'utf8')
      process.stdout.write(output)
      return result.regressed.length === 0 ? 0 : 1
    }
    const packetFile = readFlagValue(argv, '--packet')
    const candidateVendor = readFlagValue(argv, '--candidate-vendor')
    const judgeVendor = readFlagValue(argv, '--judge-vendor')
    const judgeCmd = readFlagValue(argv, '--judge-cmd')
    const judgeArgs = readRepeatedFlagValues(argv, '--judge-arg')
    const judgeModel = readFlagValue(argv, '--judge-model')
    const judgeApiUrl = readFlagValue(argv, '--judge-api-url')
    const judgeApiKeyEnvRaw = readFlagValue(argv, '--judge-api-key-env')
    const judgeApiFormatRaw = readFlagValue(argv, '--judge-api-format')
    const timeoutRaw = readFlagValue(argv, '--timeout-ms')
    const outRaw = readFlagValue(argv, '--out')

    if (!packetFile || !candidateVendor || !judgeVendor || (!judgeCmd && !judgeModel)) {
      console.log(JSON.stringify({
        ok: false,
        mode: 'live-missing-inputs',
        liveModelStatus: 'unverified',
        reason: '实时跨厂商盲评缺少必要参数（--packet、--candidate-vendor、--judge-vendor 与 --judge-cmd 或 --judge-model）。',
        runnableCommand: RUNNABLE_LIVE_COMMAND,
      }, null, 2))
      return 2
    }

    let apiFormat: JudgeApiFormat | undefined
    if (judgeApiFormatRaw !== '') {
      if (judgeApiFormatRaw !== 'openai' && judgeApiFormatRaw !== 'anthropic') {
        throw new Error('invalid --judge-api-format (expected openai|anthropic)')
      }
      apiFormat = judgeApiFormatRaw
    }
    const timeoutMs = timeoutRaw === '' ? 60_000 : Number(timeoutRaw)
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000) {
      throw new Error('--timeout-ms must be an integer >= 1000')
    }

    let apiKey = ''
    let apiKeyEnv = ''
    if (!judgeCmd) {
      apiKeyEnv = judgeApiKeyEnvRaw !== '' ? judgeApiKeyEnvRaw : defaultApiKeyEnvForVendor(judgeVendor)
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(apiKeyEnv)) {
        throw new Error('invalid --judge-api-key-env (expected POSIX env var name)')
      }
      apiKey = (process.env[apiKeyEnv] ?? '').trim()
      if (apiKey === '') {
        console.log(JSON.stringify({
          ok: false,
          mode: 'live-missing-credentials',
          liveModelStatus: 'unverified',
          reason: `环境变量 ${apiKeyEnv} 未设置或为空，未执行在线裁判调用。`,
          runnableCommand: RUNNABLE_LIVE_COMMAND,
        }, null, 2))
        return 2
      }
    }

    const resolvedPacket = resolve(packetFile)
    const packetStat = lstatSync(resolvedPacket)
    if (packetStat.isSymbolicLink() || !packetStat.isFile()) {
      throw new Error('--packet must be a regular non-symlink JSON file')
    }
    const packet = JSON.parse(readFileSync(resolvedPacket, 'utf8')) as {
      prompt?: unknown
      responseA?: unknown
      responseB?: unknown
      maxLengthRatio?: unknown
    }
    if (typeof packet.prompt !== 'string' || typeof packet.responseA !== 'string' || typeof packet.responseB !== 'string') {
      throw new Error('--packet JSON must contain string prompt, responseA, and responseB')
    }

    const result = await runLiveStructuredCompare({
      prompt: packet.prompt,
      responseA: packet.responseA,
      responseB: packet.responseB,
      maxLengthRatio: typeof packet.maxLengthRatio === 'number' ? packet.maxLengthRatio : undefined,
      candidateVendor,
      judgeVendor,
      ...(judgeCmd ? { judgeCmd, judgeArgs } : {
        apiFormat: apiFormat ?? defaultApiFormatForVendor(judgeVendor),
        apiUrl: judgeApiUrl !== '' ? judgeApiUrl : undefined,
        apiKey,
        model: judgeModel,
      }),
      timeoutMs,
    })

    const output = `${JSON.stringify({
      ok: true,
      mode: 'live-structured-blind-ab',
      liveModelStatus: judgeCmd ? 'judge-cmd' : 'live-http',
      candidateVendor,
      judgeVendor,
      ...(judgeCmd ? {} : { judgeModel }),
      result,
    }, null, 2)}\n`

    if (outRaw !== '') {
      const safeOut = assertSafeOutPath(outRaw)
      writeFileSync(safeOut, output, 'utf8')
    }
    process.stdout.write(output)
    return 0
  }

  console.error('请指定 --self-check、--blind-ab、--compare-logs 或 --live')
  return 1
}

const invokedAsScript = process.argv[1] !== undefined
  && existsSync(process.argv[1])
  && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
if (invokedAsScript) {
  main().then(
    (code) => { process.exitCode = code },
    (error: unknown) => {
      console.error(`behavior-eval-compare: ${redactSecrets(error instanceof Error ? error.message : String(error))}`)
      process.exitCode = 1
    },
  )
}
