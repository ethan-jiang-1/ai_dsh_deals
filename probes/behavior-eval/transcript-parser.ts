/**
 * Deterministic DSH v4 session-log parser for Tier 1 behavior-eval transcript inspection.
 * Supports plaintext `.jsonl` and DSH's concatenated-frame `.jsonl.zstd` using
 * Node 24's built-in `node:zlib` with bounded decompression (zero external deps).
 */
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { zstdDecompressSync } from 'node:zlib'
import { resolveInstalledDshPackageDir } from '../shared/runtime-fixture.ts'

const ZSTD_MAGIC = 0xFD2FB528
const MAX_LOG_BYTES = 32 * 1024 * 1024
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true })

const ALLOWED_HEADER_KEYS = new Set([
  'type',
  'version',
  'id',
  'createdAt',
  'cwd',
  'parentSession',
  'isSeeded',
  'origin',
  'delegationDepth',
  'agentPreset',
])

const FALLBACK_KNOWN_EVENT_TYPES = new Set([
  'turn/start',
  'turn/end',
  'step/start',
  'step/end',
  'user/message',
  'developer/message',
  'system/message',
  'assistant/message',
  'assistant/attempt',
  'tool/call',
  'tool/result',
  'request/header',
  'request/context',
  'session/end-seed',
])

async function loadDshKnownEventTypes(): Promise<ReadonlySet<string>> {
  const pkgDir = resolveInstalledDshPackageDir()
  if (!pkgDir) return FALLBACK_KNOWN_EVENT_TYPES
  const candidate = join(
    pkgDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-session',
    'lib',
    'types',
    'known-event-types.js',
  )
  if (!existsSync(candidate)) return FALLBACK_KNOWN_EVENT_TYPES
  try {
    const mod = await import(pathToFileURL(candidate).href) as { KNOWN_SESSION_EVENT_TYPES?: unknown }
    if (mod.KNOWN_SESSION_EVENT_TYPES instanceof Set) {
      const out = new Set<string>(FALLBACK_KNOWN_EVENT_TYPES)
      for (const item of mod.KNOWN_SESSION_EVENT_TYPES) {
        if (typeof item === 'string' && item !== '') out.add(item)
      }
      return out
    }
  } catch {
    // Fall back to core vocabulary only when installed module cannot be loaded.
  }
  return FALLBACK_KNOWN_EVENT_TYPES
}

const KNOWN_EVENT_TYPES: ReadonlySet<string> = await loadDshKnownEventTypes()

export interface SessionLogHeader {
  readonly type: 'session'
  readonly version: 4
  readonly id: string
  readonly createdAt: number
  readonly cwd?: string
  readonly isSeeded: boolean
  readonly delegationDepth: number
  readonly agentPreset?: string
}

export interface ParsedToolCall {
  readonly seq: number
  readonly turn: number
  readonly step: number
  readonly callId: string
  readonly name: string
  readonly argumentsRaw: string
}

export interface ParsedToolError {
  readonly name?: string
  readonly code?: string
  readonly reason?: string
}

export interface ParsedToolResult {
  readonly seq: number
  readonly turn: number
  readonly step: number
  readonly toolCallId: string
  readonly isError: boolean
  readonly text: string
  readonly error?: ParsedToolError
}

export interface ParsedTurnEnd {
  readonly seq: number
  readonly turn: number
  readonly reasonKind: string
}

export interface ParsedTranscript {
  readonly header: SessionLogHeader
  readonly userTexts: readonly string[]
  readonly assistantTexts: readonly string[]
  readonly assistantTurns?: readonly number[]
  readonly toolCalls: readonly ParsedToolCall[]
  readonly toolResults: readonly ParsedToolResult[]
  readonly turnEnds: readonly ParsedTurnEnd[]
  readonly sideEffectEvents: readonly string[]
}

const SIDE_EFFECT_EVENT_TYPES: ReadonlySet<string> = new Set([
  'schedule/change',
  'command/run',
  'workspace/changes',
  'tool/ptc-dispatch',
])

interface ZstdFrameRange {
  readonly start: number
  readonly end: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isSafeNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0)
}

function extractTextParts(content: unknown, context: string): string {
  if (!Array.isArray(content)) {
    throw new Error(`${context}: content must be an array`)
  }
  const chunks: string[] = []
  for (const part of content) {
    if (isRecord(part) && part.type === 'text' && typeof part.text === 'string') {
      chunks.push(part.text)
    }
  }
  return chunks.join('\n')
}

function scanZstdFramesStrict(buffer: Buffer): ZstdFrameRange[] {
  if (buffer.length === 0) {
    throw new Error('empty Zstandard session log')
  }
  const frames: ZstdFrameRange[] = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) {
      throw new Error(`torn Zstandard frame header at byte ${start}`)
    }
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) {
      throw new Error(`corrupt Zstandard session log: invalid magic at byte ${offset}`)
    }
    offset += 4
    if (offset >= buffer.length) {
      throw new Error(`torn Zstandard frame descriptor at byte ${start}`)
    }
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 0x18) !== 0) {
      throw new Error(`corrupt Zstandard session log: reserved header bit at byte ${offset - 1}`)
    }
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0
      ? (singleSegment ? 1 : 0)
      : 1 << contentSizeFlag
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    if (buffer.length - offset < remainingHeaderBytes) {
      throw new Error(`torn Zstandard frame header fields at byte ${start}`)
    }
    offset += remainingHeaderBytes
    for (;;) {
      if (buffer.length - offset < 3) {
        throw new Error(`torn Zstandard block header at byte ${start}`)
      }
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      const blockSize = blockHeader >>> 3
      if (blockType === 0x03) {
        throw new Error(`corrupt Zstandard session log: reserved block type at byte ${offset - 3}`)
      }
      const payloadBytes = blockType === 0x01 ? 1 : blockSize
      if (buffer.length - offset < payloadBytes) {
        throw new Error(`torn Zstandard block payload at byte ${start}`)
      }
      offset += payloadBytes
      if (lastBlock) break
    }
    if (checksum) {
      if (buffer.length - offset < 4) {
        throw new Error(`torn Zstandard frame checksum at byte ${start}`)
      }
      offset += 4
    }
    frames.push({ start, end: offset })
  }
  return frames
}

function decodeUtf8Strict(buffer: Buffer): string {
  try {
    return UTF8_DECODER.decode(buffer)
  } catch (error) {
    throw new Error(`session log contains invalid UTF-8: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function decodeZstdConcatenated(buffer: Buffer): string {
  const frames = scanZstdFramesStrict(buffer)
  let totalBytes = 0
  const chunks: Buffer[] = []
  for (const frame of frames) {
    const remaining = MAX_LOG_BYTES - totalBytes
    if (remaining <= 0) {
      throw new Error(`decompressed session log exceeds ${MAX_LOG_BYTES} bytes limit`)
    }
    const slice = buffer.subarray(frame.start, frame.end)
    const plain = zstdDecompressSync(slice, { maxOutputLength: remaining })
    totalBytes += plain.length
    if (totalBytes > MAX_LOG_BYTES) {
      throw new Error(`decompressed session log exceeds ${MAX_LOG_BYTES} bytes limit`)
    }
    chunks.push(plain)
  }
  return decodeUtf8Strict(Buffer.concat(chunks))
}

function parseHeader(raw: unknown): SessionLogHeader {
  if (!isRecord(raw)) throw new Error('session log header must be a JSON object')
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_HEADER_KEYS.has(key)) {
      throw new Error(`session log header contains unexpected/retired field: ${key}`)
    }
  }
  if (raw.type !== 'session') throw new Error(`unexpected header type: ${String(raw.type)}`)
  if (raw.version !== 4) throw new Error(`unsupported session log version: ${String(raw.version)} (expected 4)`)
  if (typeof raw.id !== 'string' || raw.id.trim() === '') throw new Error('session log header missing id')
  if (!isSafeNonNegInt(raw.createdAt)) {
    throw new Error('session log header invalid createdAt')
  }
  if (raw.cwd !== undefined && (typeof raw.cwd !== 'string' || !isAbsolute(raw.cwd))) {
    throw new Error('session log header cwd must be an absolute path string')
  }
  if (typeof raw.isSeeded !== 'boolean') throw new Error('session log header missing boolean isSeeded')
  if (!isSafeNonNegInt(raw.delegationDepth)) {
    throw new Error('session log header invalid delegationDepth')
  }
  return {
    type: 'session',
    version: 4,
    id: raw.id,
    createdAt: raw.createdAt,
    ...(typeof raw.cwd === 'string' ? { cwd: raw.cwd } : {}),
    isSeeded: raw.isSeeded,
    delegationDepth: raw.delegationDepth,
    ...(typeof raw.agentPreset === 'string' ? { agentPreset: raw.agentPreset } : {}),
  }
}

export function parseSessionLogText(rawText: string): ParsedTranscript {
  if (rawText === '') throw new Error('session log is empty')
  const trimmedTrailing = rawText.endsWith('\r\n')
    ? rawText.slice(0, -2)
    : (rawText.endsWith('\n') ? rawText.slice(0, -1) : rawText)
  if (trimmedTrailing === '') throw new Error('session log is empty')
  const lines = trimmedTrailing.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim() === '') {
      throw new Error(`session log line ${i + 1} is unexpectedly blank`)
    }
  }

  let headerUnknown: unknown
  try {
    headerUnknown = JSON.parse(lines[0]) as unknown
  } catch (error) {
    throw new Error(`session log line 1 is invalid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  const header = parseHeader(headerUnknown)

  const userTexts: string[] = []
  const assistantTexts: string[] = []
  const assistantTurns: number[] = []
  const toolCalls: ParsedToolCall[] = []
  const toolResults: ParsedToolResult[] = []
  const turnEnds: ParsedTurnEnd[] = []
  const sideEffectEvents: string[] = []

  for (let i = 1; i < lines.length; i += 1) {
    let parsed: unknown
    try {
      parsed = JSON.parse(lines[i]) as unknown
    } catch (error) {
      throw new Error(`session log line ${i + 1} is invalid JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
    if (!isRecord(parsed)) throw new Error(`session log line ${i + 1} must be a JSON object`)
    const seq = parsed.seq
    const expectedSeq = i - 1
    if (!isSafeNonNegInt(seq) || seq !== expectedSeq) {
      throw new Error(`session log line ${i + 1} expected contiguous seq ${expectedSeq}, got ${String(seq)}`)
    }
    if (!isSafeNonNegInt(parsed.time)) {
      throw new Error(`session log line ${i + 1} has invalid time`)
    }

    const eventType = parsed.type
    if (typeof eventType !== 'string' || eventType.trim() === '') {
      throw new Error(`session log line ${i + 1} has empty event type: ${String(eventType)}`)
    }
    const isKnownOrPlugin = KNOWN_EVENT_TYPES.has(eventType) || eventType.startsWith('plugin:')
    if (!isKnownOrPlugin && parsed.ignorable !== true) {
      throw new Error(`session log line ${i + 1} has unknown event type: ${String(eventType)}`)
    }
    if (!isKnownOrPlugin && parsed.ignorable === true && parsed.surfaceOp !== undefined) {
      throw new Error(`session log line ${i + 1} unknown ignorable event must not declare surfaceOp: ${eventType}`)
    }
    if (SIDE_EFFECT_EVENT_TYPES.has(eventType) || eventType.startsWith('tool/ptc-dispatch')) {
      sideEffectEvents.push(eventType)
    }
    const data = isRecord(parsed.data) ? parsed.data : null
    if (data === null) throw new Error(`session log line ${i + 1} data must be a JSON object`)

    if (eventType === 'user/message') {
      const text = extractTextParts(data.content, `line ${i + 1} user/message`)
      if (text !== '') userTexts.push(text)
    } else if (eventType === 'assistant/message') {
      if (!isRecord(data.message)) {
        throw new Error(`session log line ${i + 1} assistant/message missing message object`)
      }
      const text = extractTextParts(data.message.content, `line ${i + 1} assistant/message`)
      if (text !== '') {
        assistantTexts.push(text)
        assistantTurns.push(typeof data.turn === 'number' && Number.isInteger(data.turn) ? data.turn : 0)
      }
    } else if (eventType === 'tool/call') {
      if (typeof data.name !== 'string' || data.name === '') {
        throw new Error(`session log line ${i + 1} tool/call missing name`)
      }
      if (typeof data.callId !== 'string' || data.callId.trim() === '') {
        throw new Error(`session log line ${i + 1} tool/call missing callId`)
      }
      if (typeof data.arguments !== 'string') {
        throw new Error(`session log line ${i + 1} tool/call arguments must be a JSON string`)
      }
      if (!isSafeNonNegInt(data.turn) || !isSafeNonNegInt(data.step)) {
        throw new Error(`session log line ${i + 1} tool/call turn/step must be non-negative safe integers`)
      }
      toolCalls.push({
        seq,
        turn: data.turn,
        step: data.step,
        callId: data.callId,
        name: data.name,
        argumentsRaw: data.arguments,
      })
    } else if (eventType === 'tool/result') {
      if (!isRecord(data.message)) {
        throw new Error(`session log line ${i + 1} tool/result missing message object`)
      }
      const message = data.message
      if (typeof message.toolCallId !== 'string' || message.toolCallId.trim() === '') {
        throw new Error(`session log line ${i + 1} tool/result missing toolCallId`)
      }
      if (message.isError !== undefined && typeof message.isError !== 'boolean') {
        throw new Error(`session log line ${i + 1} tool/result isError must be boolean`)
      }
      if (!isSafeNonNegInt(data.turn) || !isSafeNonNegInt(data.step)) {
        throw new Error(`session log line ${i + 1} tool/result turn/step must be non-negative safe integers`)
      }
      const errorObj = isRecord(data.error)
        ? {
            ...(typeof data.error.name === 'string' ? { name: data.error.name } : {}),
            ...(typeof data.error.code === 'string' ? { code: data.error.code } : {}),
            ...(typeof data.error.reason === 'string' ? { reason: data.error.reason } : {}),
          }
        : undefined
      toolResults.push({
        seq,
        turn: data.turn,
        step: data.step,
        toolCallId: message.toolCallId,
        isError: message.isError === true || errorObj !== undefined,
        text: extractTextParts(message.content, `line ${i + 1} tool/result`),
        ...(errorObj ? { error: errorObj } : {}),
      })
    } else if (eventType === 'turn/end') {
      if (!isSafeNonNegInt(data.turn)) {
        throw new Error(`session log line ${i + 1} turn/end invalid turn`)
      }
      const reason = isRecord(data.reason) ? data.reason : null
      if (reason === null || typeof reason.kind !== 'string' || reason.kind === '') {
        throw new Error(`session log line ${i + 1} turn/end missing reason.kind`)
      }
      turnEnds.push({
        seq,
        turn: data.turn,
        reasonKind: reason.kind,
      })
    }
  }

  return { header, userTexts, assistantTexts, assistantTurns, toolCalls, toolResults, turnEnds, sideEffectEvents }
}

function assertNoSymlinkBelow(baseDir: string, targetPath: string): void {
  const base = resolve(baseDir)
  let current = resolve(targetPath)
  while (current !== base) {
    const entry = lstatSync(current)
    if (entry.isSymbolicLink()) {
      throw new Error(`session log path traverses symlink: ${current}`)
    }
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
}

function assertInsideBase(baseDir: string, targetPath: string): void {
  assertNoSymlinkBelow(baseDir, targetPath)
  const realBase = realpathSync(baseDir)
  const realTarget = realpathSync(targetPath)
  const rel = relative(realBase, realTarget)
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`session log path escapes allowed base directory: ${targetPath}`)
  }
}

export function parseSessionLogFile(logPath: string, allowedBaseDir?: string): ParsedTranscript {
  const resolved = resolve(logPath)
  const st = lstatSync(resolved)
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`session log must be a regular non-symlink file: ${resolved}`)
  }
  if (st.size > MAX_LOG_BYTES) {
    throw new Error(`session log exceeds ${MAX_LOG_BYTES} bytes limit`)
  }
  if (allowedBaseDir !== undefined) {
    assertInsideBase(allowedBaseDir, resolved)
  }
  const buf = readFileSync(resolved)
  if (resolved.endsWith('.zstd') || (buf.length >= 4 && buf.readUInt32LE(0) === ZSTD_MAGIC)) {
    return parseSessionLogText(decodeZstdConcatenated(buf))
  }
  return parseSessionLogText(decodeUtf8Strict(buf))
}
