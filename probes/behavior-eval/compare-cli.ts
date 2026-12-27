#!/usr/bin/env node
/**
 * Opt-in model behavior evaluation explicitness comparison CLI (`behavior-eval`: implicit baseline vs explicit 6+1 blueprints).
 *
 * Modes:
 *   node probes/behavior-eval/compare-cli.ts --self-check
 *   node probes/behavior-eval/compare-cli.ts --compare-logs <baseline.jsonl> <explicit.jsonl> --case <caseId>
 *   node probes/behavior-eval/compare-cli.ts --live [--inherit-default-model]
 *
 * Without live credentials/flag, remote LLM evaluation is honestly reported as
 * `liveModelStatus: "unverified"`.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  COMPARISON_CASE_IDS,
  evaluateComparisonCase,
  getComparisonCaseSpec,
  runComparisonSelfCheck,
  transcriptToComparisonRecord,
  type ComparisonCaseId,
  type ComparisonMode,
} from './archetype-comparison-core.ts'
import { parseSessionLogFile } from './transcript-parser.ts'
import {
  assertCrossVendorJudge,
  buildBlindComparisonPacket,
  classifyAbOutcome,
  createPreRegistrationTemplate,
  resolveSwapOrderVote,
  runSwappedBlindAb,
  type PositionalJudgeVote,
} from './blind-ab-protocol.ts'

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
      throw new Error(`无效 --mode: "${String(next ?? '')}"（允许 superiority | non-inferiority）`)
    }
    if (token.startsWith('--mode=')) {
      const value = token.slice('--mode='.length)
      if (value === 'superiority' || value === 'non-inferiority') return value
      throw new Error(`无效 --mode: "${value}"（允许 superiority | non-inferiority）`)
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
  throw new Error(`judge command emitted invalid vote: ${trimmed.slice(0, 120)}`)
}

function main(): number {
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
    const protocolOk = swapTie === 'tie'
      && swapWin === 'B'
      && outcomeInconclusive === 'inconclusive'
      && outcomePromote === 'promote'
      && !blindPacket.lengthBias.flagged
      && crossVendor.crossVendor === true
      && stubConsistent.winner === 'A'
      && stubFlipped.winner === 'tie'
    const full = {
      ...report,
      ok: report.ok && protocolOk,
      tier2ProtocolSelfCheck: {
        ok: protocolOk,
        preReg,
        lengthBias: blindPacket.lengthBias,
        stubConsistent,
        stubFlipped,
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
          throw new Error(`judge command exited ${String(exec.status)}: ${(exec.stderr || exec.stdout).slice(0, 200)}`)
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
      console.error(error instanceof Error ? error.message : String(error))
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
    if (!argv.includes('--inherit-default-model')) {
      console.log(JSON.stringify({
        ok: false,
        mode: 'live-skipped',
        liveModelStatus: 'unverified',
        reason: '未提供 --inherit-default-model（默认绝不读取 ~/.dsh 凭据）；请配合真实凭据显式启动或使用 --compare-logs / --blind-ab 对录制会话复核。',
      }, null, 2))
      return 2
    }
    console.log(JSON.stringify({
      ok: false,
      mode: 'live-pending-credentials',
      liveModelStatus: 'unverified',
      reason: '实时远端 LLM 双盲对比尚未在本机执行；请使用 probes/behavior-eval/live-runner.ts 录制 baseline 与 explicit 会话日志后，用 --compare-logs 与 --blind-ab 复核指标。',
    }, null, 2))
    return 2
  }

  console.error('请指定 --self-check、--blind-ab、--compare-logs 或 --live')
  return 1
}

process.exitCode = main()
