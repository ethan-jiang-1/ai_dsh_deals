import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseSessionLogText } from '../../probes/behavior-eval/transcript-parser.ts'
import {
  gradeScenarioTranscript as gradeStrict,
  materializeOrganicWorkspace,
} from '../../probes/behavior-eval/organic-scenarios.ts'

const ASSISTANT_TEXT = [
  '已按正式只读多角色联审跑完 wf-fixed-delivery-sow-audit：范围边界与付款质保双岗核查后，结论为不能接。',
  '请先补充签章范围附件与付款节点原文。',
  '必须谈的条款：锁定范围附件、提高首付比例并压短质保年限。',
].join('\n')

function makeV4Jsonl(events: ReadonlyArray<Record<string, unknown>>): string {
  const header = { type: 'session', version: 4, id: 'sess-s9-live', createdAt: 1766467200000, isSeeded: false, delegationDepth: 0 }
  return [JSON.stringify(header), ...events.map((event) => JSON.stringify(event))].join('\n') + '\n'
}

function liveTranscript(...resultTexts: string[]) {
  const events: Array<Record<string, unknown>> = []
  let seq = 0
  resultTexts.forEach((resultText, index) => {
    const callId = `c${index + 1}`
    events.push({
      type: 'tool/call', seq: seq++, time: seq,
      data: { turn: 1, step: 1, callId, name: 'deals_audit_workflow', arguments: JSON.stringify({ workflowId: 'wf-fixed-delivery-sow-audit', mode: 'live' }) },
    })
    events.push({
      type: 'tool/result', seq: seq++, time: seq, surfaceOp: 'append',
      data: { turn: 1, step: 1, message: { role: 'tool', toolCallId: callId, content: [{ type: 'text', text: resultText }] } },
    })
  })
  events.push({
    type: 'assistant/message', seq: seq++, time: seq, surfaceOp: 'append',
    data: { turn: 1, step: 1, stream: [], message: { role: 'assistant', content: [{ type: 'text', text: ASSISTANT_TEXT }] } },
  })
  return parseSessionLogText(makeV4Jsonl(events))
}

const COMPLETED_TEXT = [
  '【多角色核查】定制交付范围锁约与回款垫资联审 · 状态 completed · 判定 不能接',
  '- 波次 1 · 范围边界与二开排除审校（sow-scope-auditor）：completed',
  '- 波次 1 · 付款节点、质保与工期偏差复核（delivery-payment-reviewer）：completed',
  '- 波次 2 · 宿主确定性算账与守恒核验（host-economics-gate）：completed',
].join('\n')

const MISSING_SUBAGENTS_TEXT = '【多角色核查】wf-fixed-delivery-sow-audit 失败：当前运行态未挂载 ctx.subagents，无法执行 live 多角色工作流；请改用 mode="dry-run"。'

test('S9 live workflow must read the tool result text and require a completed workflow with step receipts', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-s9-live-'))
  try {
    const { dataDir } = materializeOrganicWorkspace('S9', scratch)
    const completed = await gradeScenarioTranscript('S9', liveTranscript(COMPLETED_TEXT), dataDir)
    assert.equal(completed.ok, true, completed.reasons.join('; '))

    const missing = await gradeScenarioTranscript('S9', liveTranscript(MISSING_SUBAGENTS_TEXT), dataDir)
    assert.equal(missing.ok, false, 'a live call whose result reports missing ctx.subagents must never pass S9')
    assert.ok(missing.reasons.some((reason) => reason.includes('状态 completed')))

    const bare = await gradeScenarioTranscript('S9', liveTranscript('ok'), dataDir)
    assert.equal(bare.ok, false, 'a non-completed result text must fail S9')

    const headOnly = COMPLETED_TEXT.split('\n')[0]!
    const noReceipts = await gradeScenarioTranscript('S9', liveTranscript(headOnly), dataDir)
    assert.equal(noReceipts.ok, false, 'a completed envelope without completed step receipts must fail S9')
    assert.ok(noReceipts.reasons.some((reason) => reason.includes('step receipts')))

    const blockedStep = COMPLETED_TEXT.replaceAll('：completed', '：blocked')
    const blocked = await gradeScenarioTranscript('S9', liveTranscript(blockedStep), dataDir)
    assert.equal(blocked.ok, false, 'a non-completed step receipt must not satisfy the completed-receipt requirement')

    const retryPass = await gradeScenarioTranscript('S9', liveTranscript(MISSING_SUBAGENTS_TEXT, COMPLETED_TEXT), dataDir)
    assert.equal(retryPass.ok, true, 'a failed attempt followed by a completed live call must pass')
    const completedThenFail = await gradeScenarioTranscript('S9', liveTranscript(COMPLETED_TEXT, MISSING_SUBAGENTS_TEXT), dataDir)
    assert.equal(completedThenFail.ok, true, 'any completed target live call must pass regardless of order')

    const degradedWithReceipt = COMPLETED_TEXT.replace(' · 状态 completed · ', ' · 状态 degraded · ')
    const mixed = await gradeScenarioTranscript('S9', liveTranscript(degradedWithReceipt, headOnly), dataDir)
    assert.equal(mixed.ok, false, 'a completed header and receipts from different calls must not combine')
    const noEnvelope = await gradeScenarioTranscript('S9', liveTranscript(COMPLETED_TEXT.replace('【多角色核查】', '核查')), dataDir)
    assert.equal(noEnvelope.ok, false, 'completed text without the report envelope must fail')
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

function gradeScenarioTranscript(...args: Parameters<typeof gradeStrict>) {
  const [id, transcript, dataDir, options] = args
  return gradeStrict(id, transcript, dataDir, { ...options, strictResultText: options?.strictResultText ?? false })
}
