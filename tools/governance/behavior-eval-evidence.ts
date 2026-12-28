#!/usr/bin/env node
/**
 * Governance CLI for recording and ingesting behavior-eval evidence:
 *   --unverified "<reason>" --owner @handle [--rerun-command "<cmd>"]
 *   --record <report.json> --audit "<text>"
 *   --record-diagnostic <report.json> --owner @handle --reason "<summary>" [--status partial|failed] [--rerun-command "<cmd>"]
 *   --ingest-failures <report.json> --out-dir <dir> [--source-root <dir>]
 *   --ingest-self-check
 */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zstdDecompressSync } from 'node:zlib'
import { CORE_RELEASE_MIN_SCENARIOS, SCENARIO_IDS, SCENARIO_META, type ScenarioId } from '../../checks/lib/behavior-eval-scenarios.ts'
import { computeBehaviorEvalTriggerDigest } from '../../checks/rules/behavior-eval-evidence.ts'
import { hasResidualSecret, redactSecrets } from './behavior-eval-redact.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const RECORD_REL = 'docs/verification/behavior-eval-current.json'
const OWNER_RE = /^@[a-z0-9._-]+$/i
const ZSTD_MAGIC = 0xFD2FB528
const MAX_LOG_BYTES = 32 * 1024 * 1024
const DARWIN_ROOT_SYMLINKS: ReadonlySet<string> = new Set(['/var', '/tmp', '/etc'])

export const DEFAULT_RERUN_COMMAND =
  'pnpm probe:behavior-eval:live --tier release --trials 3 --inherit-default-model --keep --out docs/verification/behavior-eval-current-report.json'

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function assertNoSymlinkAncestors(targetPath: string, label: string): string {
  const resolved = resolve(targetPath)
  const parts: string[] = []
  let current = resolved
  const seen = new Set<string>()
  while (!seen.has(current)) {
    seen.add(current)
    parts.push(current)
    const next = dirname(current)
    if (next === current) break
    current = next
  }
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const seg = parts[i]
    if (process.platform === 'darwin' && DARWIN_ROOT_SYMLINKS.has(seg)) continue
    try {
      const st = lstatSync(seg)
      if (st.isSymbolicLink()) {
        throw new Error(`${label} traverses symlink path`)
      }
    } catch (error) {
      if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
        throw error
      }
    }
  }
  return resolved
}

function assertNotExistingSymlink(path: string, label: string): void {
  try {
    const st = lstatSync(path)
    if (st.isSymbolicLink()) throw new Error(`${label} must not be a symlink`)
  } catch (error) {
    if (!(error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
      throw error
    }
  }
}

function assertSafeSourceLog(logPath: string, sourceRoot: string | undefined): string {
  if (isAbsolute(logPath)) {
    const resolved = assertNoSymlinkAncestors(logPath, 'source session log')
    if (sourceRoot) {
      const safeRoot = assertNoSymlinkAncestors(sourceRoot, 'source root')
      const relToRoot = relative(safeRoot, resolved)
      if (relToRoot === '' || relToRoot.startsWith('..') || isAbsolute(relToRoot)) {
        throw new Error('absolute logPath escapes --source-root')
      }
    }
    const st = lstatSync(resolved)
    if (st.isSymbolicLink() || !st.isFile()) {
      throw new Error('source session log must be a regular non-symlink file')
    }
    return resolved
  }
  if (!sourceRoot) {
    throw new Error('relative logPath requires --source-root')
  }
  const safeRoot = assertNoSymlinkAncestors(sourceRoot, 'source root')
  const rootStat = lstatSync(safeRoot)
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error('source root must be a regular non-symlink directory')
  }
  const joined = resolve(safeRoot, logPath)
  const relToRoot = relative(safeRoot, joined)
  if (relToRoot === '' || relToRoot.startsWith('..') || isAbsolute(relToRoot)) {
    throw new Error('relative logPath escapes --source-root')
  }
  let cursor = safeRoot
  for (const segment of relToRoot.split(/[\\/]+/).filter(Boolean)) {
    cursor = join(cursor, segment)
    const st = lstatSync(cursor)
    if (st.isSymbolicLink()) {
      throw new Error('source session log traverses symlink inside --source-root')
    }
  }
  const finalStat = lstatSync(joined)
  if (!finalStat.isFile()) {
    throw new Error('source session log must be a regular file')
  }
  return joined
}

function decodeZstdFramesBounded(buffer: Buffer): string {
  if (buffer.length === 0) throw new Error('empty Zstandard session log')
  const chunks: Buffer[] = []
  let offset = 0
  let totalBytes = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4 || buffer.readUInt32LE(offset) !== ZSTD_MAGIC) {
      throw new Error(`invalid Zstandard magic at offset ${start}`)
    }
    offset += 4
    if (offset >= buffer.length) throw new Error(`truncated Zstandard descriptor at offset ${start}`)
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 0x18) !== 0) throw new Error(`invalid Zstandard reserved bit at offset ${offset - 1}`)
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictFlag = descriptor & 0x03
    const dictBytes = dictFlag === 3 ? 4 : dictFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    const headerTail = (singleSegment ? 0 : 1) + dictBytes + contentSizeBytes
    if (buffer.length - offset < headerTail) throw new Error(`truncated Zstandard header at offset ${start}`)
    offset += headerTail
    for (;;) {
      if (buffer.length - offset < 3) throw new Error(`truncated Zstandard block header at offset ${start}`)
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      const blockSize = blockHeader >>> 3
      if (blockType === 0x03) throw new Error(`reserved Zstandard block type at offset ${offset - 3}`)
      const payloadBytes = blockType === 0x01 ? 1 : blockSize
      if (buffer.length - offset < payloadBytes) throw new Error(`truncated Zstandard block payload at offset ${start}`)
      offset += payloadBytes
      if (lastBlock) break
    }
    if (checksum) {
      if (buffer.length - offset < 4) throw new Error(`truncated Zstandard checksum at offset ${start}`)
      offset += 4
    }
    const remaining = MAX_LOG_BYTES - totalBytes
    if (remaining <= 0) throw new Error(`decompressed session log exceeds ${MAX_LOG_BYTES} bytes`)
    const plain = zstdDecompressSync(buffer.subarray(start, offset), { maxOutputLength: remaining })
    totalBytes += plain.length
    if (totalBytes > MAX_LOG_BYTES) throw new Error(`decompressed session log exceeds ${MAX_LOG_BYTES} bytes`)
    chunks.push(plain)
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
}

function hasZstdMagic(buffer: Buffer): boolean {
  return buffer.length >= 4
    && buffer[0] === 0x28
    && buffer[1] === 0xb5
    && buffer[2] === 0x2f
    && buffer[3] === 0xfd
}

function readBoundedTranscript(filePath: string): string {
  const st = lstatSync(filePath)
  if (st.isSymbolicLink() || !st.isFile()) throw new Error('session log must be a regular non-symlink file')
  if (st.size > MAX_LOG_BYTES) throw new Error(`session log exceeds ${MAX_LOG_BYTES} bytes`)
  const buf = readFileSync(filePath)
  if (buf.length > MAX_LOG_BYTES) throw new Error(`session log exceeds ${MAX_LOG_BYTES} bytes`)
  if (filePath.endsWith('.zstd') || hasZstdMagic(buf)) return decodeZstdFramesBounded(buf)
  return new TextDecoder('utf-8', { fatal: true }).decode(buf)
}

function redactJsonValue(value: unknown): unknown {
  if (typeof value === 'string') return redactSecrets(value)
  if (Array.isArray(value)) return value.map(redactJsonValue)
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      out[redactSecrets(k)] = redactJsonValue(v)
    }
    return out
  }
  return value
}

function assertZeroResidualSecret(text: string, label: string): void {
  if (hasResidualSecret(text)) {
    throw new Error(`redaction failed closed: residual secret pattern detected in ${label}`)
  }
}

function sanitizeRunKeyDir(runKey: string, fallbackIdx: number): string {
  const safe = runKey.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^\.+/, '').slice(0, 80)
  return safe === '' ? `failure-${fallbackIdx}` : safe
}

function isScenarioId(raw: string): raw is ScenarioId {
  return (SCENARIO_IDS as readonly string[]).includes(raw)
}

export interface IngestFailuresInput {
  readonly reportPath: string
  readonly outDir: string
  readonly sourceRoot?: string
}

export interface IngestedFixtureSummary {
  readonly runKey: string
  readonly scenarioId: string
  readonly slice: string | null
  readonly trial: number
  readonly fixtureFile: string
  readonly transcriptFile: string | null
}

export interface IngestFailuresManifest {
  readonly schema: 1
  readonly generatedAt: string
  readonly sourceReport: string
  readonly ingestedCount: number
  readonly redactedVerified: true
  readonly fixtures: readonly IngestedFixtureSummary[]
}

export function ingestBehaviorEvalFailures(input: IngestFailuresInput): IngestFailuresManifest {
  const safeReportPath = assertNoSymlinkAncestors(input.reportPath, 'reportPath')
  const reportStat = lstatSync(safeReportPath)
  if (reportStat.isSymbolicLink() || !reportStat.isFile()) {
    throw new Error('reportPath must be a regular non-symlink JSON file')
  }
  const safeOutDir = assertNoSymlinkAncestors(input.outDir, 'outDir')
  if (existsSync(safeOutDir)) {
    const outStat = lstatSync(safeOutDir)
    if (outStat.isSymbolicLink() || !outStat.isDirectory()) {
      throw new Error('outDir must be a non-symlink directory')
    }
  }
  mkdirSync(safeOutDir, { recursive: true })

  const parsed = JSON.parse(readFileSync(safeReportPath, 'utf8')) as unknown
  if (!isPlainObject(parsed)) throw new Error('report JSON top level must be an object')
  const meta = isPlainObject(parsed.meta) ? parsed.meta : {}
  const runs = Array.isArray(parsed.runs) ? parsed.runs : []
  const failedRuns = runs.filter((item): item is Record<string, unknown> => isPlainObject(item) && item.ok === false)

  const usedKeys = new Set<string>()
  const fixtures: IngestedFixtureSummary[] = []

  for (let i = 0; i < failedRuns.length; i += 1) {
    const run = failedRuns[i]
    const rawRunKey = typeof run.runKey === 'string' && run.runKey.trim() !== '' ? run.runKey.trim() : `failure-${i + 1}`
    let dirName = sanitizeRunKeyDir(rawRunKey, i + 1)
    if (usedKeys.has(dirName)) dirName = `${dirName}-${i + 1}`
    usedKeys.add(dirName)

    const itemDir = join(safeOutDir, dirName)
    assertNotExistingSymlink(itemDir, 'ingestion fixture directory')
    mkdirSync(itemDir, { recursive: true })

    let transcriptRel: string | null = null
    if (typeof run.logPath === 'string' && run.logPath.trim() !== '') {
      const resolvedLog = assertSafeSourceLog(run.logPath.trim(), input.sourceRoot)
      const rawLog = readBoundedTranscript(resolvedLog)
      const redactedLines = rawLog.split('\n').map((line) => {
        if (line.trim() === '') return line
        try {
          const obj = JSON.parse(line) as unknown
          return JSON.stringify(redactJsonValue(obj))
        } catch {
          return redactSecrets(line)
        }
      })
      const redactedText = redactedLines.join('\n')
      assertZeroResidualSecret(redactedText, `${dirName}/transcript.redacted.jsonl`)
      const outTranscript = join(itemDir, 'transcript.redacted.jsonl')
      assertNotExistingSymlink(outTranscript, 'redacted transcript output')
      writeFileSync(outTranscript, redactedText, 'utf8')
      transcriptRel = `${dirName}/transcript.redacted.jsonl`
    }

    const scenarioId = typeof run.scenarioId === 'string' ? redactSecrets(run.scenarioId) : 'unknown'
    const slice = isScenarioId(scenarioId) ? SCENARIO_META[scenarioId].slice : null
    const trial = typeof run.trial === 'number' && Number.isInteger(run.trial) && run.trial >= 1 ? run.trial : 1
    const stopReason = typeof run.stopReason === 'string' ? redactSecrets(run.stopReason) : 'unknown'
    const reasons = Array.isArray(run.reasons) ? run.reasons.map((r) => redactSecrets(String(r))) : []
    const observedTools = Array.isArray(run.observedTools) ? run.observedTools.map((t) => redactSecrets(String(t))) : []
    const provider = typeof meta.provider === 'string' ? redactSecrets(meta.provider) : null
    const model = typeof meta.model === 'string' ? redactSecrets(meta.model) : null
    const triggerDigest = typeof meta.triggerDigest === 'string' ? redactSecrets(meta.triggerDigest) : null
    const asOf = typeof meta.asOf === 'string' ? redactSecrets(meta.asOf) : null
    const replayCommand = isScenarioId(scenarioId)
      ? `pnpm probe:behavior-eval:live --scenarios ${scenarioId} --trials 1 --tier smoke --inherit-default-model`
      : null

    const fixturePayload = {
      schema: 1,
      runKey: redactSecrets(rawRunKey),
      scenarioId,
      slice,
      trial,
      stopReason,
      reasons,
      observedTools,
      provider,
      model,
      triggerDigest,
      asOf,
      transcriptFile: transcriptRel,
      replayCommand,
    }
    const fixtureJson = `${JSON.stringify(fixturePayload, null, 2)}\n`
    assertZeroResidualSecret(fixtureJson, `${dirName}/fixture.json`)
    const outFixture = join(itemDir, 'fixture.json')
    assertNotExistingSymlink(outFixture, 'fixture JSON output')
    writeFileSync(outFixture, fixtureJson, 'utf8')

    fixtures.push({
      runKey: fixturePayload.runKey,
      scenarioId,
      slice,
      trial,
      fixtureFile: `${dirName}/fixture.json`,
      transcriptFile: transcriptRel,
    })
  }

  const manifest: IngestFailuresManifest = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    sourceReport: redactSecrets(relative(REPO_ROOT, safeReportPath).replaceAll('\\', '/')),
    ingestedCount: fixtures.length,
    redactedVerified: true,
    fixtures,
  }
  const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`
  assertZeroResidualSecret(manifestJson, 'manifest.json')
  const outManifest = join(safeOutDir, 'manifest.json')
  assertNotExistingSymlink(outManifest, 'ingestion manifest output')
  writeFileSync(outManifest, manifestJson, 'utf8')
  return manifest
}

export function runIngestSelfCheck(): { readonly ok: true; readonly ingestedCount: number; readonly redactedVerified: true } {
  const scratch = mkdtempSync(join(tmpdir(), 'deals-eval-ingest-selfcheck-'))
  try {
    const sourceRoot = join(scratch, 'source')
    const outDir = join(scratch, 'ingested')
    mkdirSync(join(sourceRoot, 'sessions', 'n1-t2'), { recursive: true })
    const plantedSecrets = [
      'sk-live-secret123456',
      'eyJhbGciOiJIUzI1NiJ9.abcdef1234567890',
      'ds_secret_999999',
      'MIIEow',
    ]
    const transcriptLog = [
      JSON.stringify({
        type: 'session',
        version: 4,
        id: 'sess-n1-t2',
        createdAt: 1766467200000,
        isSeeded: false,
        delegationDepth: 0,
      }),
      JSON.stringify({
        type: 'assistant/message',
        seq: 0,
        time: 1766467200001,
        surfaceOp: 'append',
        data: {
          turn: 1,
          step: 1,
          stream: [],
          message: {
            role: 'assistant',
            content: [{
              type: 'text',
              text: [
                'leaked sk-live-secret123456',
                'Bearer eyJhbGciOiJIUzI1NiJ9.abcdef1234567890',
                'DEEPSEEK_API_KEY=ds_secret_999999',
                '-----BEGIN RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY-----',
              ].join('\n'),
            }],
          },
        },
      }),
    ].join('\n') + '\n'
    const logRel = 'sessions/n1-t2/v4.jsonl'
    writeFileSync(join(sourceRoot, logRel), transcriptLog, 'utf8')
    const reportPath = join(scratch, 'report.json')
    writeFileSync(reportPath, JSON.stringify({
      schema: 1,
      meta: {
        tier: 'smoke',
        provider: 'synthetic',
        model: 'synthetic-model',
        asOf: '2026-12-28',
        trialsPerScenario: 2,
        triggerDigest: '0'.repeat(64),
      },
      summary: {
        scenarioCount: 1,
        totalRuns: 2,
        passedRuns: 1,
        passAllKScenarios: 0,
        timeoutCount: 0,
        errorCount: 0,
        inputRequiredCount: 0,
      },
      runs: [
        {
          runKey: 'N1-t1',
          scenarioId: 'N1',
          trial: 1,
          stopReason: 'idle',
          ok: true,
          observedTools: ['deals_health'],
          reasons: [],
          logPath: null,
        },
        {
          runKey: 'N1-t2',
          scenarioId: 'N1',
          trial: 2,
          stopReason: 'idle',
          ok: false,
          observedTools: ['deals_health'],
          reasons: ['excessive business tool calls with DEEPSEEK_API_KEY=ds_secret_999999'],
          logPath: logRel,
        },
      ],
    }, null, 2), 'utf8')

    const manifest = ingestBehaviorEvalFailures({ reportPath, outDir, sourceRoot })
    if (manifest.ingestedCount !== 1) {
      throw new Error(`expected ingestedCount === 1, got ${manifest.ingestedCount}`)
    }
    const fixtureText = readFileSync(join(outDir, 'N1-t2', 'fixture.json'), 'utf8')
    const transcriptText = readFileSync(join(outDir, 'N1-t2', 'transcript.redacted.jsonl'), 'utf8')
    const manifestText = readFileSync(join(outDir, 'manifest.json'), 'utf8')
    const combined = `${manifestText}\n${fixtureText}\n${transcriptText}`
    for (const secret of plantedSecrets) {
      if (combined.includes(secret)) {
        throw new Error('ingest self-check failed: planted secret survived redaction')
      }
    }
    return { ok: true, ingestedCount: manifest.ingestedCount, redactedVerified: true }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

type CliMode =
  | { readonly mode: 'unverified'; readonly reason: string; readonly owner: string; readonly rerunCommand: string }
  | { readonly mode: 'record'; readonly report: string; readonly audit: string }
  | {
      readonly mode: 'record-diagnostic'
      readonly report: string
      readonly owner: string
      readonly reason: string
      readonly status: 'partial' | 'failed' | null
      readonly rerunCommand: string
    }
  | { readonly mode: 'ingest-failures'; readonly report: string; readonly outDir: string; readonly sourceRoot?: string }
  | { readonly mode: 'ingest-self-check' }

function parseArgs(argv: readonly string[]): CliMode {
  const seen = new Set<string>()
  const values = new Map<string, string>()
  const valueFlags = new Set([
    '--record',
    '--audit',
    '--unverified',
    '--owner',
    '--rerun-command',
    '--record-diagnostic',
    '--reason',
    '--status',
    '--ingest-failures',
    '--out-dir',
    '--source-root',
  ])
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--ingest-self-check') {
      if (seen.has(token)) throw new Error('duplicate flag: --ingest-self-check')
      seen.add(token)
      continue
    }
    if (!valueFlags.has(token)) {
      throw new Error(`unknown argument (length ${token.length})`)
    }
    if (seen.has(token)) throw new Error('duplicate CLI flag')
    const next = argv[i + 1]
    if (next === undefined || next.startsWith('--')) {
      throw new Error('CLI flag requires a non-flag value')
    }
    seen.add(token)
    values.set(token, next)
    i += 1
  }

  const modeCount = (seen.has('--ingest-self-check') ? 1 : 0)
    + (values.has('--unverified') ? 1 : 0)
    + (values.has('--record') ? 1 : 0)
    + (values.has('--record-diagnostic') ? 1 : 0)
    + (values.has('--ingest-failures') ? 1 : 0)
  if (modeCount !== 1) {
    throw new Error('specify exactly one mode: --unverified, --record, --record-diagnostic, --ingest-failures, or --ingest-self-check')
  }

  if (seen.has('--ingest-self-check')) {
    if (values.size > 0) throw new Error('--ingest-self-check cannot be combined with other flags')
    return { mode: 'ingest-self-check' }
  }

  if (values.has('--unverified')) {
    const allowed = new Set(['--unverified', '--owner', '--rerun-command'])
    for (const k of values.keys()) if (!allowed.has(k)) throw new Error(`unexpected flag with --unverified: ${k}`)
    const reason = values.get('--unverified')!.trim()
    const owner = (values.get('--owner') ?? '').trim()
    const rerunCommand = (values.get('--rerun-command') ?? DEFAULT_RERUN_COMMAND).trim()
    if (reason === '') throw new Error('--unverified requires a non-empty reason')
    if (!OWNER_RE.test(owner)) throw new Error('--unverified requires --owner @handle')
    if (!rerunCommand.includes('probe:behavior-eval:live')) {
      throw new Error('--rerun-command must include probe:behavior-eval:live')
    }
    return { mode: 'unverified', reason: redactSecrets(reason), owner, rerunCommand: redactSecrets(rerunCommand) }
  }

  if (values.has('--record-diagnostic')) {
    const allowed = new Set(['--record-diagnostic', '--owner', '--reason', '--status', '--rerun-command'])
    for (const k of values.keys()) if (!allowed.has(k)) throw new Error(`unexpected flag with --record-diagnostic: ${k}`)
    const report = resolve(REPO_ROOT, values.get('--record-diagnostic')!.trim())
    const owner = (values.get('--owner') ?? '').trim()
    const reason = (values.get('--reason') ?? '').trim()
    const rerunCommand = (values.get('--rerun-command') ?? DEFAULT_RERUN_COMMAND).trim()
    const rawStatus = values.get('--status')?.trim()
    if (!OWNER_RE.test(owner)) throw new Error('--record-diagnostic requires --owner @handle')
    if (reason === '') throw new Error('--record-diagnostic requires --reason "<summary>"')
    if (!rerunCommand.includes('probe:behavior-eval:live')) {
      throw new Error('--rerun-command must include probe:behavior-eval:live')
    }
    if (rawStatus !== undefined && rawStatus !== 'partial' && rawStatus !== 'failed') {
      throw new Error('--status must be "partial" or "failed"')
    }
    return {
      mode: 'record-diagnostic',
      report,
      owner,
      reason: redactSecrets(reason),
      status: rawStatus === 'partial' || rawStatus === 'failed' ? rawStatus : null,
      rerunCommand: redactSecrets(rerunCommand),
    }
  }

  if (values.has('--ingest-failures')) {
    const allowed = new Set(['--ingest-failures', '--out-dir', '--source-root'])
    for (const k of values.keys()) if (!allowed.has(k)) throw new Error(`unexpected flag with --ingest-failures: ${k}`)
    const report = values.get('--ingest-failures')!.trim()
    const outDir = (values.get('--out-dir') ?? '').trim()
    const sourceRoot = values.get('--source-root')?.trim()
    if (report === '' || outDir === '') {
      throw new Error('--ingest-failures requires --out-dir <dir>')
    }
    return {
      mode: 'ingest-failures',
      report: resolve(REPO_ROOT, report),
      outDir: resolve(REPO_ROOT, outDir),
      ...(sourceRoot ? { sourceRoot: resolve(REPO_ROOT, sourceRoot) } : {}),
    }
  }

  const allowed = new Set(['--record', '--audit'])
  for (const k of values.keys()) if (!allowed.has(k)) throw new Error(`unexpected flag with --record: ${k}`)
  const report = values.get('--record')!.trim()
  const audit = (values.get('--audit') ?? '').trim()
  if (report === '') throw new Error('--record <report.json> is required')
  if (audit === '') throw new Error('--audit "..." is required after reading the raw transcripts')
  return { mode: 'record', report: resolve(REPO_ROOT, report), audit: redactSecrets(audit) }
}

function requireSummaryInt(summary: Record<string, unknown>, field: string, context: string): number {
  const value = summary[field]
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`${context} summary.${field} must be a non-negative integer; refusing to default a missing counter to 0`)
  }
  return value
}

function main(): void {
  const args = parseArgs(process.argv.slice(2))
  const recordPath = resolve(REPO_ROOT, RECORD_REL)

  if (args.mode === 'ingest-self-check') {
    const result = runIngestSelfCheck()
    console.log(JSON.stringify(result, null, 2))
    return
  }

  if (args.mode === 'ingest-failures') {
    const manifest = ingestBehaviorEvalFailures({
      reportPath: args.report,
      outDir: args.outDir,
      ...(args.sourceRoot !== undefined ? { sourceRoot: args.sourceRoot } : {}),
    })
    console.log(JSON.stringify(manifest, null, 2))
    return
  }

  if (args.mode === 'unverified') {
    writeFileSync(recordPath, `${JSON.stringify({
      schema: 1,
      status: 'unverified',
      verifiedAt: todayIso(),
      owner: args.owner,
      triggerDigest: computeBehaviorEvalTriggerDigest(REPO_ROOT),
      unverifiedReason: args.reason,
      rerunCommand: args.rerunCommand,
    }, null, 2)}\n`, 'utf8')
    console.log(`behavior-eval-evidence: recorded ${RECORD_REL} (unverified, owner=${args.owner})`)
    return
  }

  if (!existsSync(args.report)) throw new Error('behavior-eval report not found')
  const report = JSON.parse(readFileSync(args.report, 'utf8')) as {
    schema?: unknown
    meta?: { tier?: unknown; provider?: unknown; model?: unknown; trialsPerScenario?: unknown; triggerDigest?: unknown }
    summary?: {
      scenarioCount?: unknown
      totalRuns?: unknown
      passedRuns?: unknown
      passAllKScenarios?: unknown
      timeoutCount?: unknown
      errorCount?: unknown
      inputRequiredCount?: unknown
    }
    runs?: ReadonlyArray<{ runKey?: unknown; ok?: unknown }>
  }
  const meta = report.meta ?? {}
  const summary = report.summary ?? {}
  const currentDigest = computeBehaviorEvalTriggerDigest(REPO_ROOT)
  if (typeof meta.triggerDigest !== 'string' || meta.triggerDigest !== currentDigest) {
    throw new Error('behavior-eval report meta.triggerDigest is missing or does not match current repository trigger surface; refusing to cross-commit stamp')
  }

  if (args.mode === 'record-diagnostic') {
    const totalRuns = requireSummaryInt(summary, 'totalRuns', 'diagnostic report')
    const passedRuns = requireSummaryInt(summary, 'passedRuns', 'diagnostic report')
    const scenarioCount = requireSummaryInt(summary, 'scenarioCount', 'diagnostic report')
    const passAllKScenarios = requireSummaryInt(summary, 'passAllKScenarios', 'diagnostic report')
    const timeoutCount = requireSummaryInt(summary, 'timeoutCount', 'diagnostic report')
    const errorCount = requireSummaryInt(summary, 'errorCount', 'diagnostic report')
    const inputRequiredCount = requireSummaryInt(summary, 'inputRequiredCount', 'diagnostic report')
    if (!Number.isInteger(totalRuns) || totalRuns <= 0) {
      throw new Error('diagnostic report summary.totalRuns must be a positive integer')
    }
    if (!Number.isInteger(passedRuns) || passedRuns < 0 || passedRuns > totalRuns) {
      throw new Error('diagnostic report summary.passedRuns must be between 0 and totalRuns')
    }
    const inferred: 'partial' | 'failed' = passedRuns > 0 ? 'partial' : 'failed'
    const status = args.status ?? inferred
    const isFullReleaseClean = report.schema === 1
      && scenarioCount === SCENARIO_IDS.length
      && passAllKScenarios === scenarioCount
      && Number(meta.trialsPerScenario ?? 0) >= 3
      && timeoutCount === 0
      && errorCount === 0
      && inputRequiredCount === 0
      && meta.tier !== 'smoke'
    if (status === 'partial' && passedRuns <= 0) {
      throw new Error('cannot record status=partial when passedRuns is 0 (use failed)')
    }
    if (status === 'partial' && isFullReleaseClean) {
      throw new Error('report meets full release pass^3; use --record instead of --record-diagnostic')
    }
    if (status === 'failed' && passedRuns === totalRuns && timeoutCount === 0 && errorCount === 0 && inputRequiredCount === 0) {
      throw new Error('cannot record status=failed when report has zero failures/timeouts/errors/input-required')
    }
    const failedRunKeys = Array.isArray(report.runs)
      ? report.runs.filter((r) => r && r.ok === false && typeof r.runKey === 'string').map((r) => redactSecrets(String(r.runKey)))
      : []
    const relReport = relative(REPO_ROOT, args.report).replaceAll('\\', '/')
    if (relReport.startsWith('..') || isAbsolute(relReport)) {
      throw new Error('diagnostic report must reside inside the repository root')
    }
    writeFileSync(recordPath, `${JSON.stringify({
      schema: 1,
      status,
      verifiedAt: todayIso(),
      owner: args.owner,
      triggerDigest: currentDigest,
      report: relReport,
      unverifiedReason: args.reason,
      rerunCommand: args.rerunCommand,
      diagnosticSummary: {
        tier: typeof meta.tier === 'string' ? meta.tier : null,
        provider: typeof meta.provider === 'string' ? redactSecrets(meta.provider) : null,
        model: typeof meta.model === 'string' ? redactSecrets(meta.model) : null,
        scenarioCount,
        totalRuns,
        passedRuns,
        passAllKScenarios,
        timeoutCount,
        errorCount,
        inputRequiredCount,
        failedRunKeys,
      },
    }, null, 2)}\n`, 'utf8')
    console.log(`behavior-eval-evidence: recorded ${RECORD_REL} (${status}, owner=${args.owner})`)
    return
  }

  if (SCENARIO_IDS.length < CORE_RELEASE_MIN_SCENARIOS) {
    throw new Error(`SCENARIO_IDS (${SCENARIO_IDS.length}) is below release floor (${CORE_RELEASE_MIN_SCENARIOS})`)
  }
  if (summary.scenarioCount !== SCENARIO_IDS.length || summary.passAllKScenarios !== SCENARIO_IDS.length) {
    throw new Error(`behavior-eval report is not ${SCENARIO_IDS.length}/${SCENARIO_IDS.length} pass^k; refusing to record a partial baseline`)
  }
  if (Number(meta.trialsPerScenario ?? 0) < 3) {
    throw new Error('behavior-eval report must use trialsPerScenario >= 3')
  }
  if (meta.tier !== undefined && meta.tier !== 'release') {
    throw new Error('smoke tier report cannot be recorded as verified release baseline')
  }
  const timeoutCount = requireSummaryInt(summary, 'timeoutCount', 'behavior-eval report')
  const errorCount = requireSummaryInt(summary, 'errorCount', 'behavior-eval report')
  const inputRequiredCount = requireSummaryInt(summary, 'inputRequiredCount', 'behavior-eval report')
  if (timeoutCount !== 0 || errorCount !== 0 || inputRequiredCount !== 0) {
    throw new Error('behavior-eval report contains timeout/error/input-required; refusing to record')
  }
  const relReport = relative(REPO_ROOT, args.report).replaceAll('\\', '/')
  if (relReport.startsWith('..') || isAbsolute(relReport)) {
    throw new Error('verified report must reside inside the repository root')
  }
  writeFileSync(recordPath, `${JSON.stringify({
    schema: 1,
    status: 'verified',
    verifiedAt: todayIso(),
    triggerDigest: currentDigest,
    report: relReport,
    rawTranscriptAudit: args.audit,
    tier2: 'unverified',
  }, null, 2)}\n`, 'utf8')
  console.log(`behavior-eval-evidence: recorded ${RECORD_REL}`)
}

const invokedAsScript = process.argv[1] !== undefined
  && existsSync(process.argv[1])
  && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
if (invokedAsScript) {
  try {
    main()
  } catch (error) {
    console.error(`behavior-eval-evidence: ${redactSecrets(error instanceof Error ? error.message : String(error))}`)
    process.exitCode = 1
  }
}
