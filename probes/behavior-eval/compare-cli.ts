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
import { readFileSync } from 'node:fs'
import {
  COMPARISON_CASE_IDS,
  evaluateComparisonCase,
  getComparisonCaseSpec,
  parseSimpleLogToComparisonRecord,
  runComparisonSelfCheck,
  type ComparisonCaseId,
} from './archetype-comparison-core.ts'
import {
  assertCrossVendorJudge,
  buildBlindComparisonPacket,
  classifyAbOutcome,
  createPreRegistrationTemplate,
  resolveSwapOrderVote,
} from './blind-ab-protocol.ts'

function isCaseId(raw: string): raw is ComparisonCaseId {
  return (COMPARISON_CASE_IDS as readonly string[]).includes(raw)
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
    const protocolOk = swapTie === 'tie'
      && swapWin === 'B'
      && outcomeInconclusive === 'inconclusive'
      && outcomePromote === 'promote'
      && !blindPacket.lengthBias.flagged
      && crossVendor.crossVendor === true
    const full = { ...report, ok: report.ok && protocolOk, tier2ProtocolSelfCheck: { ok: protocolOk, preReg, lengthBias: blindPacket.lengthBias } }
    console.log(JSON.stringify(full, null, 2))
    return full.ok ? 0 : 1
  }

  if (argv.includes('--compare-logs')) {
    const idx = argv.indexOf('--compare-logs')
    const baseFile = argv[idx + 1]
    const expFile = argv[idx + 2]
    const caseIdx = argv.indexOf('--case')
    const caseIdRaw = caseIdx >= 0 ? argv[caseIdx + 1] : ''
    if (!baseFile || !expFile || !isCaseId(caseIdRaw)) {
      console.error(`用法: --compare-logs <baseline.jsonl> <explicit.jsonl> --case <${COMPARISON_CASE_IDS.join('|')}>`)
      return 1
    }
    const spec = getComparisonCaseSpec(caseIdRaw)
    const baseRec = parseSimpleLogToComparisonRecord(readFileSync(baseFile, 'utf8'), spec.archetypeId)
    const expRec = parseSimpleLogToComparisonRecord(readFileSync(expFile, 'utf8'), spec.archetypeId)
    const result = evaluateComparisonCase(caseIdRaw, baseRec, expRec)
    console.log(JSON.stringify({ mode: 'offline-log-compare', liveModelStatus: 'recorded-log', result }, null, 2))
    return result.improved ? 0 : 1
  }

  if (argv.includes('--live')) {
    if (!argv.includes('--inherit-default-model')) {
      console.log(JSON.stringify({
        ok: true,
        mode: 'live-skipped',
        liveModelStatus: 'unverified',
        reason: '未提供 --inherit-default-model（默认绝不读取 ~/.dsh 凭据）；请配合真实凭据显式启动或使用 --compare-logs 对录制会话打分。',
      }, null, 2))
      return 0
    }
    console.log(JSON.stringify({
      ok: true,
      mode: 'live-pending-credentials',
      liveModelStatus: 'unverified',
      reason: '实时远端 LLM 双盲对比尚未在本机执行；请使用 probes/behavior-eval/live-runner.ts 录制 baseline 与 explicit 会话日志后，用 --compare-logs 复核指标。',
    }, null, 2))
    return 0
  }

  console.error('请指定 --self-check、--compare-logs 或 --live')
  return 1
}

process.exitCode = main()
