#!/usr/bin/env node
/**
 * Read-only summary for the V0.1 manual acceptance record.
 *
 * The user supplies a JSON array explicitly with --input. This tool never
 * reads a default data directory, writes a file, records a click, or calls a
 * network. V0.1 stores no local acceptance ledger by itself.
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const FEEDBACK_VALUES = Object.freeze(['采纳', '未采纳', '未反馈'])
export const CONFIDENCE_VALUES = Object.freeze(['已证实', '推断', '缺失'])

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

type FeedbackValue = (typeof FEEDBACK_VALUES)[number]
type ConfidenceValue = (typeof CONFIDENCE_VALUES)[number]

/** Validate and summarize an array of manually supplied acceptance records. */
export function summarizeRecords(records: unknown) {
  if (!Array.isArray(records)) throw new Error('输入必须是 JSON 数组')
  const feedback: Record<FeedbackValue, number> = { 采纳: 0, 未采纳: 0, 未反馈: 0 }
  const confidence: Record<ConfidenceValue, number> = { 已证实: 0, 推断: 0, 缺失: 0 }
  const invalid: Array<{ index: number; id: string | null; reasons: string[] }> = []
  let valid = 0
  let evidenceRefs = 0
  let actualPresent = 0
  let actualMissing = 0
  for (const [index, rawRecord] of records.entries()) {
    const reasons: string[] = []
    if (rawRecord === null || typeof rawRecord !== 'object' || Array.isArray(rawRecord)) {
      invalid.push({ index, id: null, reasons: ['记录不是对象'] })
      continue
    }
    const record = rawRecord as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id : ''
    if (!isNonEmptyString(record.id)) reasons.push('id 必须是非空字符串')
    if (!isNonEmptyString(record.subject)) reasons.push('subject 必须是非空字符串')
    if (!isNonEmptyString(record.judgment)) reasons.push('judgment 必须是非空字符串')
    if (typeof record.confidence !== 'string' || !CONFIDENCE_VALUES.includes(record.confidence as ConfidenceValue)) {
      reasons.push(`confidence 必须是 ${CONFIDENCE_VALUES.join('/')}`)
    }
    if (!Array.isArray(record.evidence) || record.evidence.length === 0
      || record.evidence.some((item: unknown) => !isNonEmptyString(item))) {
      reasons.push('evidence 必须是至少一条非空引用')
    }
    if (typeof record.feedback !== 'string' || !FEEDBACK_VALUES.includes(record.feedback as FeedbackValue)) {
      reasons.push(`feedback 必须是 ${FEEDBACK_VALUES.join('/')}`)
    }
    if (typeof record.actualResult !== 'string') reasons.push('actualResult 必须是字符串（未出结果可写空字符串或「待补」）')
    if (record.recordedAt !== undefined && !isValidDate(record.recordedAt)) reasons.push('recordedAt 必须是 YYYY-MM-DD')
    if (record.recordedBy !== undefined && !isNonEmptyString(record.recordedBy)) reasons.push('recordedBy 必须是非空字符串')
    if (reasons.length > 0) {
      invalid.push({ index, id, reasons })
      continue
    }
    valid += 1
    feedback[record.feedback as FeedbackValue] += 1
    confidence[record.confidence as ConfidenceValue] += 1
    evidenceRefs += (record.evidence as unknown[]).length
    const actual = (record.actualResult as string).trim()
    if (actual === '' || actual === '待补') actualMissing += 1
    else actualPresent += 1
  }
  const decided = feedback.采纳 + feedback.未采纳
  return {
    total: records.length,
    valid,
    invalid,
    feedback,
    adoptionRateBps: decided === 0 ? null : Math.round((feedback.采纳 * 10000) / decided),
    confidence,
    actualResult: { present: actualPresent, missing: actualMissing },
    evidenceRefs,
    note: 'V0.1 只统计显式提供的人工记录；不自动记录点击/采纳，不读取默认数据目录，不写文件。',
  }
}

function usage() {
  return '用法：node tools/governance/metrics.ts --input <records.json> [--json]\nrecords.json 是人工填写的验收记录数组；工具只读、显式输入、无默认路径。'
}

async function main(argv: readonly string[]) {
  let input
  let json = false
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--json') {
      json = true
      continue
    }
    if (arg === '--input') {
      input = argv[index + 1]
      index += 1
      continue
    }
    if (arg.startsWith('--input=')) {
      input = arg.slice('--input='.length)
      continue
    }
    throw new Error(`未知参数（长度 ${String(arg ?? '').length}）\n${usage()}`)
  }
  if (!isNonEmptyString(input)) throw new Error(usage())
  const file = resolve(input)
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    throw new Error(`无法读取 ${file}：${error instanceof Error ? error.message : String(error)}`)
  }
  let records
  try {
    records = JSON.parse(text)
  } catch (error) {
    throw new Error(`不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
  }
  const summary = summarizeRecords(records)
  if (json) {
    console.log(JSON.stringify(summary, null, 2))
    return
  }
  console.log(`验收记录：有效 ${summary.valid} / 总计 ${summary.total}；无效 ${summary.invalid.length}`)
  console.log(`反馈：采纳 ${summary.feedback.采纳}，未采纳 ${summary.feedback.未采纳}，未反馈 ${summary.feedback.未反馈}；采纳率 ${summary.adoptionRateBps === null ? '（无可判定样本）' : `${summary.adoptionRateBps} bps`}（仅 采纳/(采纳+未采纳)）`)
  console.log(`置信度：已证实 ${summary.confidence.已证实}，推断 ${summary.confidence.推断}，缺失 ${summary.confidence.缺失}`)
  console.log(`实际结果：已填 ${summary.actualResult.present}，待补 ${summary.actualResult.missing}；证据引用 ${summary.evidenceRefs} 条`)
  if (summary.invalid.length > 0) {
    console.log('无效记录：')
    for (const item of summary.invalid) {
      console.log(`- 第 ${item.index + 1} 条${item.id ? `（${item.id}）` : ''}：${item.reasons.join('；')}`)
    }
  }
  console.log(summary.note)
}

const entry = process.argv[1] === undefined ? '' : resolve(process.argv[1])
if (entry === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
